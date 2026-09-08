// Member photos — stored ONLY in IndexedDB (per device).
// NOT synced to Supabase — saves cloud storage. Each device keeps its own copy.
// Compressed to ~256px JPEG (~30-60KB) before saving.

import { get, set, del, keys } from "idb-keyval";

const PREFIX = "bidyanidhi-member-photo::";
const MAX_SIZE = 256; // px
const QUALITY = 0.75;

function keyFor(memberId: string) {
  return `${PREFIX}${memberId}`;
}

const listeners = new Set<() => void>();
export function subscribePhotos(cb: () => void) {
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

/** Compress a File/Blob into a small JPEG data URL. */
export async function compressImage(file: File | Blob): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const ratio = Math.min(1, MAX_SIZE / Math.max(bitmap.width, bitmap.height));
  const w = Math.round(bitmap.width * ratio);
  const h = Math.round(bitmap.height * ratio);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas 2d unsupported");
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close?.();
  return canvas.toDataURL("image/jpeg", QUALITY);
}

export async function saveMemberPhoto(memberId: string, file: File | Blob): Promise<string> {
  const dataUrl = await compressImage(file);
  await set(keyFor(memberId), dataUrl);
  notify();
  return dataUrl;
}

export async function getMemberPhoto(memberId: string): Promise<string | undefined> {
  return get<string>(keyFor(memberId));
}

export async function deleteMemberPhoto(memberId: string): Promise<void> {
  await del(keyFor(memberId));
  notify();
}

/** Load all photos for the given member ids. Returns a map. */
export async function loadMemberPhotos(ids: string[]): Promise<Record<string, string>> {
  const entries = await Promise.all(
    ids.map(async (id) => [id, await get<string>(keyFor(id))] as const),
  );
  const out: Record<string, string> = {};
  for (const [id, url] of entries) if (url) out[id] = url;
  return out;
}

/** Total bytes used by member photos in IndexedDB (approximate). */
export async function photoStorageBytes(): Promise<{ count: number; bytes: number }> {
  const allKeys = await keys();
  const ours = allKeys.filter((k): k is string => typeof k === "string" && k.startsWith(PREFIX));
  let bytes = 0;
  for (const k of ours) {
    const v = await get<string>(k);
    if (v) bytes += v.length;
  }
  return { count: ours.length, bytes };
}
