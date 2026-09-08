// Offline write queue — persists pending Supabase mutations in IndexedDB.
// When the browser is offline, mutations are queued locally. When back online,
// they auto-flush in FIFO order. On success, the corresponding query cache is
// invalidated so UI reflects server-truth.
//
// Limitations (documented for the team):
// - Optimistic UI is the caller's responsibility (update cache before enqueue).
// - No conflict resolution — "last write wins" on the server.
// - Local-only `temp_id` (client uuid) is used until the server assigns one.
// - Only Supabase Data API operations are queued (insert/update/delete).

import { get, set, del, keys } from "idb-keyval";
import { supabase } from "@/integrations/supabase/client";
import { QueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

export type QueuedOp =
  | {
      id: string;
      ts: number;
      kind: "insert";
      table: string;
      values: Record<string, unknown>;
      invalidate?: string[];
    }
  | {
      id: string;
      ts: number;
      kind: "update";
      table: string;
      match: Record<string, unknown>;
      values: Record<string, unknown>;
      invalidate?: string[];
    }
  | {
      id: string;
      ts: number;
      kind: "delete";
      table: string;
      match: Record<string, unknown>;
      invalidate?: string[];
    };

const KEY_PREFIX = "bidyanidhi-offline-queue::";
const listeners = new Set<() => void>();
let flushing = false;

function opKey(id: string) {
  return `${KEY_PREFIX}${id}`;
}

function makeId() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

async function listOps(): Promise<QueuedOp[]> {
  const allKeys = await keys();
  const ours = allKeys.filter(
    (k): k is string => typeof k === "string" && k.startsWith(KEY_PREFIX),
  );
  const ops = await Promise.all(ours.map((k) => get<QueuedOp>(k)));
  return ops.filter((o): o is QueuedOp => !!o).sort((a, b) => a.ts - b.ts);
}

export async function pendingCount(): Promise<number> {
  const allKeys = await keys();
  return allKeys.filter((k) => typeof k === "string" && k.startsWith(KEY_PREFIX)).length;
}

export function subscribeQueue(cb: () => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

function notify() {
  listeners.forEach((l) => {
    try {
      l();
    } catch {}
  });
}

async function saveOp(op: QueuedOp): Promise<string> {
  await set(opKey(op.id), op);
  notify();
  return op.id;
}

export async function queueInsert(
  table: string,
  values: Record<string, unknown>,
  opts?: { invalidate?: string[] },
): Promise<string> {
  return saveOp({
    id: makeId(),
    ts: Date.now(),
    kind: "insert",
    table,
    values,
    invalidate: opts?.invalidate,
  });
}

export async function queueUpdate(
  table: string,
  match: Record<string, unknown>,
  values: Record<string, unknown>,
  opts?: { invalidate?: string[] },
): Promise<string> {
  return saveOp({
    id: makeId(),
    ts: Date.now(),
    kind: "update",
    table,
    match,
    values,
    invalidate: opts?.invalidate,
  });
}

export async function queueDelete(
  table: string,
  match: Record<string, unknown>,
  opts?: { invalidate?: string[] },
): Promise<string> {
  return saveOp({
    id: makeId(),
    ts: Date.now(),
    kind: "delete",
    table,
    match,
    invalidate: opts?.invalidate,
  });
}

async function runOp(
  op: QueuedOp,
): Promise<{ ok: true } | { ok: false; retriable: boolean; message: string }> {
  try {
    if (op.kind === "insert") {
      const { error } = await supabase.from(op.table as never).insert(op.values as never);
      if (error)
        return { ok: false, retriable: isNetworkErr(error.message), message: error.message };
    } else if (op.kind === "update") {
      let q = supabase.from(op.table as never).update(op.values as never);
      for (const [k, v] of Object.entries(op.match)) q = q.eq(k, v as never);
      const { error } = await q;
      if (error)
        return { ok: false, retriable: isNetworkErr(error.message), message: error.message };
    } else {
      let q = supabase.from(op.table as never).delete();
      for (const [k, v] of Object.entries(op.match)) q = q.eq(k, v as never);
      const { error } = await q;
      if (error)
        return { ok: false, retriable: isNetworkErr(error.message), message: error.message };
    }
    return { ok: true };
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : String(e);
    return { ok: false, retriable: true, message: msg };
  }
}

function isNetworkErr(msg: string): boolean {
  const m = msg.toLowerCase();
  return m.includes("fetch") || m.includes("network") || m.includes("timeout");
}

export async function flushQueue(
  queryClient?: QueryClient,
): Promise<{ succeeded: number; failed: number }> {
  if (flushing) return { succeeded: 0, failed: 0 };
  if (typeof navigator !== "undefined" && !navigator.onLine) return { succeeded: 0, failed: 0 };
  flushing = true;
  let succeeded = 0;
  let failed = 0;
  try {
    const ops = await listOps();
    for (const op of ops) {
      const res = await runOp(op);
      if (res.ok) {
        await del(opKey(op.id));
        succeeded++;
        if (queryClient && op.invalidate?.length) {
          for (const key of op.invalidate) {
            queryClient.invalidateQueries({ queryKey: [key] });
          }
        }
      } else if (res.retriable) {
        // Stop the loop — leave this and later ops queued for the next flush.
        break;
      } else {
        // Non-retriable (RLS denial, bad data): drop it so it doesn't wedge the queue.
        console.error("[offline-queue] dropping op", op, res.message);
        await del(opKey(op.id));
        failed++;
        toast.error("অফলাইন এন্ট্রি সেভ ব্যর্থ", { description: res.message });
      }
    }
    if (succeeded > 0) {
      toast.success(`${succeeded}টি অফলাইন এন্ট্রি সিঙ্ক হয়েছে`);
    }
    notify();
  } finally {
    flushing = false;
  }
  return { succeeded, failed };
}

let wired = false;
export function wireQueueAutoFlush(queryClient: QueryClient) {
  if (wired || typeof window === "undefined") return;
  wired = true;
  const trigger = () => {
    void flushQueue(queryClient);
  };
  window.addEventListener("online", trigger);
  // Try once on load in case there are leftovers from a previous session.
  setTimeout(trigger, 800);
}
