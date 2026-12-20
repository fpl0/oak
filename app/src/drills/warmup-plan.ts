// The same ordered slots drive Today, the session header and independent Practice.
// This module stays independent of drill generation so Today can use it directly.
import type { WarmupItem } from "@oak/api";

/** Server order, with the anchor (the easy win) moved to the front when it is not there already. */
export function warmupOrder(items: readonly WarmupItem[]): WarmupItem[] {
  // Older saved plans omitted the listening family. Recover it from the
  // preceding set in planner order, before moving the easy opener.
  const out = items.map((item, index) => {
    const prior = items[index - 1];
    if (item.kind !== "listen" || item.familyId || !prior) return item;
    if (prior.kind === "composite-set") return { ...item, familyId: prior.members[0] ?? null, level: 1 };
    return { ...item, familyId: prior.familyId, level: prior.level };
  });
  const anchor = out.findIndex((i) => i.kind === "anchor");
  if (anchor <= 0) return out;
  const [a] = out.splice(anchor, 1);
  out.unshift(a as WarmupItem);
  return out;
}

/** Standalone listening breaks are slots in the stored plan. A preview is part of its set. */
export function warmupPosition(items: readonly WarmupItem[], index: number) {
  const count = (rows: readonly WarmupItem[]) => rows.filter((item) => item.kind !== "listen").length;
  const total = count(items);
  const completed = count(items.slice(0, index));
  const position = items[index]?.kind === "listen" ? null : Math.min(completed + 1, total);
  return { completed, total, position };
}
