import type { Direction } from "../nav.ts";
import type { TreeLayout } from "./layout.ts";

/** Teaching order for Home/End and directional tie-breaking: walkthroughs follow leaves. */
export function treeFocusNodes(
  layout: Pick<TreeLayout, "nodes"> & Partial<Pick<TreeLayout, "walkthroughs">>,
) {
  return [
    ...layout.nodes,
    ...(layout.walkthroughs ?? []).map((w) => ({
      id: w.id,
      cx: w.x,
      cy: w.y,
      x: w.x - 24,
      y: w.y - 24,
      w: 48,
      h: 48,
    })),
  ];
}

/** Nearest centre in a 90-degree directional cone. Ties use the teaching rank, then the stable ID. */
export function treeNeighbour(
  layout: Pick<TreeLayout, "nodes" | "byId"> & Partial<Pick<TreeLayout, "walkthroughs">>,
  id: string,
  direction: Direction,
): string | null {
  const nodes = treeFocusNodes(layout);
  const from = nodes.find((n) => n.id === id);
  if (!from) return nodes[0]?.id ?? null;
  const horizontal = direction === "left" || direction === "right";
  const sign = direction === "left" || direction === "up" ? -1 : 1;
  let best: string | null = null;
  let distance = Number.POSITIVE_INFINITY;
  for (const to of nodes) {
    const dx = to.cx - from.cx;
    const dy = to.cy - from.cy;
    const along = (horizontal ? dx : dy) * sign;
    const across = Math.abs(horizontal ? dy : dx);
    if (along <= 0 || across > along) continue;
    const d = dx * dx + dy * dy;
    if (d < distance) {
      distance = d;
      best = to.id;
    }
  }
  return best;
}
