import { beforeAll, expect, test } from "bun:test";
import type { GradeResult } from "@oak/api";
import { evaluateForGrading, initRealm, normalize, runMatcher } from "@oak/grader";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { FeedbackPanel, viewOf } from "../workbench/FeedbackPanel.tsx";
import { summaryText } from "../workbench/feedback.ts";
import { HighlightBus } from "../workbench/highlight-bus.ts";
import { issueLines, summaryOf, viewFor } from "./feedback.ts";

beforeAll(async () => {
  await initRealm({ toolbox: [], lockdown: false });
});

async function play(code: string) {
  const res = await evaluateForGrading(code, {
    mode: "lesson",
    bars: 1,
    meter: "4/4",
    lint: { profile: "graded", unlocked: new Set(), allowPreview: false, meter: "4/4", key: null },
  });
  if (!res.ok) throw Error(res.error.message);
  return normalize(res, { meter: "4/4" });
}

async function compare(a: string, b: string): Promise<GradeResult> {
  const result = runMatcher(
    { m: "events", pitch: "absolute", rhythm: "onsets", durations: false, sound: "drum-role" },
    await play(a),
    await play(b),
    { meter: "4/4" },
  );
  return {
    dims: result.dims,
    diagnostics: result.diagnostics,
    score: result.score,
    ...(result.overlay ? { overlay: result.overlay } : {}),
    status: result.score === 1 ? "pass" : "fail",
    exerciseId: "qa/drums",
    exerciseVersion: 1,
    attemptNo: 1,
    firstAttempt: true,
    mode: "lesson",
    adjustedScore: result.score,
    constraints: [],
    messages: [],
    assist: { rung: 0, tutorHints: 0, extraReplays: 0, revealed: false },
  };
}

function panel(result: GradeResult, rung: 0 | 2 = 0) {
  return renderToStaticMarkup(createElement(FeedbackPanel, { result, rung, bus: new HighlightBus() }));
}

test("a regular subdivision in another part cannot mask a shifted drum hit in the feedback", async () => {
  const base = 'hats: s("hh*8")\nclaps: s("cp ~ cp ~")\n';
  const a = `${base}kick: s("~ bd [~ bd] ~")`;
  const b = `${base}kick: s("~ bd [bd ~] ~")`;
  for (const result of [await compare(a, b), await compare(b, a)]) {
    expect(result.score).toBeCloseTo(11 / 12);
    expect(result.dims.pitch).toBeUndefined();
    expect(result.dims.rhythm).toMatchObject({ score: result.score, n: 12 });
    const view = viewFor(result, 0, false, () => "hidden answer");
    const summary = summaryOf(view, result);
    expect(summary).toBe(summaryText(viewOf(result, 0, {})));
    expect(summary).toMatch(/kick.*bar 1.*3&.*halfway.*beat 3/i);
    expect(summary).not.toMatch(/extra|missing|earlier|later|hidden answer|notes differ/);
    expect(view.ghosts).toEqual([]);
    expect(issueLines(view).every((i) => !i.what && !i.fix)).toBe(true);
    const html = panel(result);
    expect(html).toContain("✗ Rhythm 11/12");
    expect(html).not.toContain("Pitch");
    expect(html).not.toMatch(/extra hit|missing here/);
    expect(panel(result, 2)).toContain("A hit is missing here.");
    const words = issueLines(viewFor(result, 2, false, () => "hidden answer")).map((i) => i.what);
    expect(words).toContain("A hit is missing here.");
    expect(words).toContain("There’s an extra hit here.");
  }
});

test("a tuned drum stays percussion and a real pitch slip still reports pitch", async () => {
  const drums = await compare('note("a3 ~").s("bd")', 'note("~ a3").s("bd")');
  expect(drums.dims.pitch).toBeUndefined();
  expect(drums.diagnostics.map((d) => d.id).sort()).toEqual(["rhythm.extra", "rhythm.missing"]);
  const tune = await compare('note("a3 b3").s("piano")', 'note("a3 d4").s("piano")');
  expect(tune.dims.pitch?.score).toBe(0.5);
  expect(tune.dims.rhythm?.score).toBe(1);
  expect(summaryText(viewOf(tune, 0, {}))).toContain("1 note differs");
});

test("a different sound on the same count gets a sound cue and an extra hit never reads as full marks", async () => {
  const sound = await compare('s("sd hh")', 's("bd hh")');
  expect(summaryText(viewOf(sound, 0, {}))).toMatch(/sound.*beat 1/i);
  expect(panel(sound)).toContain("✗ Sounds 1/2");
  expect(panel(sound)).not.toMatch(/Pitch|✗ Rhythm/);
  const extra = await compare('s("sd hh")', 's("sd hh, bd ~")');
  expect(summaryText(viewOf(extra, 0, {}))).toMatch(/hit/i);
  expect(panel(extra)).not.toMatch(/2\/2|Pitch/);
  const right = await compare('s("sd hh")', 's("sd hh")');
  expect(panel(right)).toContain("✓ Rhythm");
  expect(panel(right)).not.toContain("Pitch");
});
