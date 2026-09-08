// Thin wrapper: try Supabase online; if offline (or fails with network error), queue it.
// Returns { ok, queued, error }. `queued: true` means user should still see success
// with an "অফলাইন — নেট এলে সিঙ্ক" message.

import { supabase } from "@/integrations/supabase/client";
import { queueInsert, queueUpdate, queueDelete } from "./offline-queue";
import { guardWrite } from "./historical-mode";

type Result = { ok: true; queued: boolean } | { ok: false; error: string };

function isNetErr(msg: string): boolean {
  const m = msg.toLowerCase();
  return (
    m.includes("failed to fetch") ||
    m.includes("network") ||
    m.includes("timeout") ||
    m.includes("load failed")
  );
}

const isOnline = () => typeof navigator === "undefined" || navigator.onLine;

export async function insertOrQueue(
  table: string,
  values: Record<string, unknown> | Record<string, unknown>[],
  opts?: { invalidate?: string[] },
): Promise<Result> {
  const blocked = guardWrite(table, values);
  if (blocked) return { ok: false, error: blocked };
  if (!isOnline()) {
    const rows = Array.isArray(values) ? values : [values];
    for (const row of rows) await queueInsert(table, row, opts);
    return { ok: true, queued: true };
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error } = await supabase.from(table as any).insert(values as any);
    if (error) {
      if (isNetErr(error.message)) {
        const rows = Array.isArray(values) ? values : [values];
        for (const row of rows) await queueInsert(table, row, opts);
        return { ok: true, queued: true };
      }
      return { ok: false, error: error.message };
    }
    return { ok: true, queued: false };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    const rows = Array.isArray(values) ? values : [values];
    for (const row of rows) await queueInsert(table, row, opts);
    return { ok: true, queued: true };
  }
}

export async function updateOrQueue(
  table: string,
  match: Record<string, unknown>,
  values: Record<string, unknown>,
  opts?: { invalidate?: string[] },
): Promise<Result> {
  const blocked = guardWrite(table, values);
  if (blocked) return { ok: false, error: blocked };
  if (!isOnline()) {
    await queueUpdate(table, match, values, opts);
    return { ok: true, queued: true };
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let q = supabase.from(table as any).update(values as any);
    for (const [k, v] of Object.entries(match)) q = q.eq(k, v);
    const { error } = await q;
    if (error) {
      if (isNetErr(error.message)) {
        await queueUpdate(table, match, values, opts);
        return { ok: true, queued: true };
      }
      return { ok: false, error: error.message };
    }
    return { ok: true, queued: false };
  } catch (e) {
    await queueUpdate(table, match, values, opts);
    return { ok: true, queued: true };
  }
}

export async function deleteOrQueue(
  table: string,
  match: Record<string, unknown>,
  opts?: { invalidate?: string[] },
): Promise<Result> {
  const blocked = guardWrite(table);
  if (blocked) return { ok: false, error: blocked };
  if (!isOnline()) {
    await queueDelete(table, match, opts);
    return { ok: true, queued: true };
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let q = supabase.from(table as any).delete();
    for (const [k, v] of Object.entries(match)) q = q.eq(k, v);
    const { error } = await q;
    if (error) {
      if (isNetErr(error.message)) {
        await queueDelete(table, match, opts);
        return { ok: true, queued: true };
      }
      return { ok: false, error: error.message };
    }
    return { ok: true, queued: false };
  } catch {
    await queueDelete(table, match, opts);
    return { ok: true, queued: true };
  }
}

import { toast as sonnerToast } from "sonner";

export function offlineToast(_t: typeof sonnerToast, onlineMsg: string, queued: boolean) {
  if (queued) {
    sonnerToast.success(onlineMsg, { description: "অফলাইন — নেট এলে অটো সিঙ্ক হবে" });
  } else {
    sonnerToast.success(onlineMsg);
  }
}
