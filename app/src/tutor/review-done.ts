// Review revisions the learner ticked "Mark done" (ux §6.5). Shared pub/sub store backed by localStorage so
// BriefPanel (ReviewCard) and TutorPanel (ReviewView) stay in sync without overwriting stale state.
import { useCallback, useSyncExternalStore } from "react";

/** Where a review's "Mark done" ticks are kept (ux §6.5): this browser, per review entry. A private window or blocked
 * storage simply starts with nothing ticked. */
const DONE_PREFIX = "oak.review-done.";
const DONE_KEY = (id: string) => `${DONE_PREFIX}${id}`;
const EMPTY: readonly number[] = Object.freeze([]);

type Listener = () => void;
const listeners = new Map<string, Set<Listener>>();
const cache = new Map<string, { raw: string | null; value: readonly number[]; localOnly: boolean }>();

function parseDone(raw: string | null): readonly number[] {
  if (!raw) return EMPTY;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return EMPTY;
    const list = parsed.filter((x): x is number => Number.isInteger(x));
    return list.length === 0 ? EMPTY : list;
  } catch {
    return EMPTY;
  }
}

function readRaw(id: string): { ok: true; raw: string | null } | { ok: false } {
  try {
    if (typeof localStorage === "undefined") return { ok: false };
    return { ok: true, raw: localStorage.getItem(DONE_KEY(id)) };
  } catch {
    return { ok: false };
  }
}

function snapshot(id: string): readonly number[] {
  const cached = cache.get(id);
  if (cached?.localOnly) return cached.value;
  const res = readRaw(id);
  if (!res.ok) return cached ? cached.value : EMPTY;
  if (cached && cached.raw === res.raw) return cached.value;
  const value = parseDone(res.raw);
  cache.set(id, { raw: res.raw, value, localOnly: false });
  return value;
}

function emit(id: string): void {
  const set = listeners.get(id);
  if (!set) return;
  for (const fn of [...set]) fn();
}

let storageListening = false;
function ensureStorageListener(): void {
  if (storageListening || typeof window === "undefined" || typeof window.addEventListener !== "function") {
    return;
  }
  storageListening = true;
  window.addEventListener("storage", (e: StorageEvent) => {
    if (e.key === null) {
      cache.clear();
      for (const id of [...listeners.keys()]) emit(id);
      return;
    }
    if (!e.key.startsWith(DONE_PREFIX)) return;
    const id = e.key.slice(DONE_PREFIX.length);
    cache.delete(id);
    emit(id);
  });
}

export function readDone(id: string): number[] {
  const cached = cache.get(id);
  if (cached?.localOnly) return [...cached.value];
  const res = readRaw(id);
  if (!res.ok) return cached ? [...cached.value] : [];
  return [...parseDone(res.raw)];
}

export function writeDone(id: string, done: readonly number[]): void {
  const next = [...done];
  const raw = next.length === 0 ? null : JSON.stringify(next);
  let wrote = false;
  try {
    if (typeof localStorage !== "undefined") {
      if (raw === null) localStorage.removeItem(DONE_KEY(id));
      else localStorage.setItem(DONE_KEY(id), raw);
      wrote = true;
    }
  } catch {
    // Storage is a convenience here: the tick still shows for this visit.
  }
  cache.set(id, { raw, value: next.length === 0 ? EMPTY : next, localOnly: !wrote });
  emit(id);
}

export function toggleDone(id: string, index: number): readonly number[] {
  const current = snapshot(id);
  const next = current.includes(index)
    ? current.filter((x) => x !== index)
    : [...current, index].sort((a, b) => a - b);
  writeDone(id, next);
  return next;
}

/** Migrates any "Mark done" ticks recorded on a live turn review to its settled timeline entry id. */
export function migrateDone(fromId: string, toId: string): void {
  if (!fromId || !toId || fromId === toId) return;
  const from = readDone(fromId);
  if (from.length === 0) return;
  const merged = [...new Set([...readDone(toId), ...from])].sort((a, b) => a - b);
  writeDone(toId, merged);
  writeDone(fromId, []);
}

function subscribeDone(id: string, listener: Listener): () => void {
  ensureStorageListener();
  let set = listeners.get(id);
  if (!set) {
    set = new Set();
    listeners.set(id, set);
  }
  set.add(listener);
  return () => {
    set.delete(listener);
    if (set.size === 0) listeners.delete(id);
  };
}

export function useReviewDone(id: string | undefined): {
  done: readonly number[];
  toggle: (index: number) => void;
} {
  const subscribe = useCallback(
    (onStoreChange: () => void) => (id ? subscribeDone(id, onStoreChange) : () => {}),
    [id],
  );
  const getSnapshot = useCallback(() => (id ? snapshot(id) : EMPTY), [id]);
  const getServerSnapshot = useCallback(() => EMPTY, []);
  const done = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const toggle = useCallback(
    (index: number) => {
      if (!id) return;
      toggleDone(id, index);
    },
    [id],
  );
  return { done, toggle };
}
