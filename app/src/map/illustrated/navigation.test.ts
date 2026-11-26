import { expect, test } from "bun:test";
import { fixtureGraph } from "./fixtures.ts";
import { layoutIllustratedOak } from "./layout.ts";
import { treeFocusNodes, treeNeighbour } from "./navigation.ts";

test("roving order keeps leaves first and appends walkthroughs", () => {
  const layout = layoutIllustratedOak(fixtureGraph, { "wt.test": "U05" });
  expect(treeFocusNodes(layout).map((n) => n.id)).toEqual([...layout.nodes.map((n) => n.id), "wt.test"]);
});

test("arrows reach every leaf and walkthrough from every starting point", () => {
  const layout = layoutIllustratedOak(fixtureGraph, { "wt.test": "U05" });
  for (const from of treeFocusNodes(layout)) {
    const seen = new Set([from.id]);
    const queue = [from.id];
    while (queue.length) {
      const id = queue.shift();
      if (!id) break;
      for (const direction of ["left", "right", "up", "down"] as const) {
        const next = treeNeighbour(layout, id, direction);
        if (next && !seen.has(next)) {
          seen.add(next);
          queue.push(next);
        }
      }
    }
    expect(seen.size, from.id).toBe(layout.nodes.length + 1);
  }
});
