import { expect, test } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { OAK_ANCHORS, OAK_WALKTHROUGH_UNITS } from "../../../../content/oak.layout.ts";
import { SAMPLE_WALKTHROUGH } from "../../../../content/walkthroughs/_sample/def.ts";
import { placementUnit } from "../../../../content/walkthroughs/derive.ts";
import { TREE_COLOURS } from "../../ui/theme/palette.ts";
import { overlaps } from "../layout.ts";
import { fixtureGraph } from "./fixtures.ts";
import { layoutIllustratedOak } from "./layout.ts";
import { TreeDrawing } from "./TreeDrawing.tsx";

test("walkthrough at U05 leaves every leaf, acorn and B-side untouched and has its own space", () => {
  // The authored table: the sample and the pilot, each at the unit its tools place it.
  const sampleTools = SAMPLE_WALKTHROUGH.steps.flatMap((step) => step.toolsUsed);
  expect(OAK_WALKTHROUGH_UNITS).toEqual({
    "wt.sample": placementUnit(sampleTools),
    "wt.switch-angel-trance-again": "A2",
  });
  const before = layoutIllustratedOak(fixtureGraph, {});
  const after = layoutIllustratedOak(fixtureGraph, { "wt.test": "U05" });
  expect(after.nodes).toEqual(before.nodes);
  expect(after.acorns).toEqual(before.acorns);
  expect(after.fallen).toEqual(before.fallen);
  expect(after.branches).toEqual(before.branches);
  expect(after.walkthroughs).toHaveLength(1);
  const at = after.walkthroughs[0];
  if (!at) throw new Error("Expected a walkthrough slot");
  expect(at.id).toBe("wt.test");
  const anchor = OAK_ANCHORS.U05;
  if (!anchor) throw new Error("Expected U05 anchor");
  expect(Math.hypot(at.x - anchor.start[0], at.y - anchor.start[1])).toBeLessThan(150);
  const box = { x: at.x - 24, y: at.y - 24, w: 48, h: 48 };
  const occupied = [
    ...before.nodes,
    ...before.acorns.map((a) => ({ x: a.x - 16, y: a.y - 12, w: 32, h: 32 })),
    ...before.fallen.map((a) => ({ x: a.x - 14, y: a.y - 14, w: 28, h: 28 })),
  ];
  expect(occupied.some((other) => overlaps(box, other))).toBe(false);
  expect(layoutIllustratedOak(fixtureGraph, { "wt.test": "U05" })).toEqual(after);
});

test("slots alone draw nothing; visible walkthroughs use the same reel geometry in both themes", () => {
  const layout = layoutIllustratedOak(fixtureGraph, { "wt.test": "U05" });
  const draw = (theme: "paper" | "bark", visible = false, scene = layout) =>
    renderToStaticMarkup(
      createElement(
        "svg",
        null,
        createElement(TreeDrawing, {
          layout: scene,
          theme,
          states: new Map(),
          walkthroughs: visible ? [{ id: "wt.test", title: "A loop" }] : [],
        }),
      ),
    );
  expect(draw("paper")).not.toContain('data-walkthrough="wt.test"');
  const reels: string[] = [];
  for (const theme of ["paper", "bark"] as const) {
    expect(draw(theme)).toBe(draw(theme, false, layoutIllustratedOak(fixtureGraph)));
    const markup = draw(theme, true);
    expect(markup).toContain('data-walkthrough="wt.test"');
    const reel = markup.match(/<g data-glyph="open-reel".*?<\/g>/)?.[0];
    expect(reel).toBeDefined();
    expect(reel).toContain(`stroke="${TREE_COLOURS[theme].leaf.practising}"`);
    reels.push((reel ?? "").replace(TREE_COLOURS[theme].leaf.practising, "LEAF"));
  }
  expect(reels[0]).toBe(reels[1]);
});
