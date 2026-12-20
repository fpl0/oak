import { expect, test } from "bun:test";
import type { Exercise, GradeResult } from "@oak/api";
import { DEFAULT_PROFILE } from "@oak/drills";
import { gradeTaps } from "@oak/pitch";
import { answerFeedback, shapeOf, summaryOf, viewFor } from "./feedback.ts";
import { howTo } from "./how-to.ts";

const echo = { kind: "tap", mode: "echo", cue: { countInBars: 1, click: true } } as Exercise;

function feedback(missed: number, extra: number) {
  // Four aligned taps that pick up speed, followed by disjoint hits and taps.
  const grade = gradeTaps(
    [0, 0.48, 0.96, 1.44, ...Array.from({ length: extra }, (_, i) => 2.4 + i)],
    [0, 0.5, 1, 1.5, ...Array.from({ length: missed }, (_, i) => 2 + i)],
    { tempo: "locked", windowMs: 80, forgiveOffset: false, passF1: 0.9, passTiming: 0.9 },
    DEFAULT_PROFILE,
  );
  expect(grade.pass).toBe(false);
  if (!missed && !extra) expect(grade.diagnostics.some((d) => d.id === "tap.rushing")).toBe(true);
  const result: GradeResult = {
    exerciseId: "qa/echo",
    exerciseVersion: 1,
    attemptNo: 1,
    firstAttempt: true,
    mode: "lesson",
    status: "fail",
    score: grade.score,
    adjustedScore: grade.score,
    dims: grade.dims,
    diagnostics: grade.diagnostics,
    constraints: [],
    messages: [],
    assist: { rung: 0, tutorHints: 0, extraReplays: 0, revealed: false },
  };
  const pad = answerFeedback({ result, checking: false, rung: 0, spec: { ui: "tap" }, reveal: null });
  const summary = summaryOf(
    viewFor(result, 0, false, () => ""),
    result,
    shapeOf(echo),
  );
  return { pad, summary };
}

test("a missed hit and an extra tap have separate counts, and a drift warning adds no taps", () => {
  for (const [missed, extra, text] of [
    [3, 4, "3 missed hits and 4 extra taps."],
    [1, 0, "1 missed hit."],
    [0, 1, "1 extra tap."],
  ] as const) {
    const { pad, summary } = feedback(missed, extra);
    expect(pad).toMatchObject({ state: "wrong", message: text });
    expect(summary).toContain(text);
    expect(summary).not.toMatch(/tap along|parts differ/);
  }
  const drift = feedback(0, 0);
  expect(drift.pad).toMatchObject({ state: "wrong", message: "Check the timing of your taps." });
  expect(drift.summary).not.toMatch(/\d+ taps?/);
});

test("tap echo instructions distinguish the count-in and pulse from the pattern to copy", () => {
  const how = howTo(echo);
  expect(how).toContain("4 count-in clicks");
  expect(how).toContain("steady");
  expect(how).toContain("Space");
  expect(how).toContain("Check");
});
