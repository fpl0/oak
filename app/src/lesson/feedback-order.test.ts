import { expect, test } from "bun:test";
import type { Exercise, GradeResult } from "@oak/api";
import type { AnswerSpec } from "../answers/types.ts";
import { answerFeedback, issueLines, shapeOf, summaryOf, viewFor } from "./feedback.ts";

const blocks = [..."abcde"].map((id) => ({ id, text: id, audition: id }));
const spec: AnswerSpec = { ui: "order", assemble: "bar-seq", blocks, distractors: [] };
const shape = shapeOf({ kind: "parsons", assemble: "bar-seq", blocks } as Exercise);

function show(diagnostics: GradeResult["diagnostics"], answer: AnswerSpec = spec) {
  const result: GradeResult = {
    exerciseId: "ordering",
    exerciseVersion: 1,
    attemptNo: 1,
    firstAttempt: true,
    mode: "lesson",
    status: "fail",
    score: 0.6,
    adjustedScore: 0.6,
    constraints: [],
    assist: { rung: 0, tutorHints: 0, extraReplays: 0, revealed: false },
    dims: { order: { score: 0.6, weight: 1 } },
    diagnostics,
    messages: [],
  };
  const pad = answerFeedback({ result, checking: false, rung: 0, spec: answer, reveal: null });
  const view = (rung: 0 | 2) => viewFor(result, rung, false, () => "hidden fix");
  return {
    pad,
    summary: summaryOf(view(0), result, shape),
    early: issueLines(view(0), shape),
    detail: issueLines(view(2), shape),
  };
}

test("the ordering pad and verdict point to the same positions, with keyboard advice before a reveal", () => {
  const { pad, summary, early, detail } = show(
    [4, 5].map((slot) => ({
      id: "parsons.swap",
      severity: "error",
      params: {},
      where: { slot },
    })),
  );
  expect(pad).toMatchObject({
    state: "wrong",
    marks: [
      { part: 3, ok: false },
      { part: 4, ok: false },
    ],
  });
  expect(pad).toMatchObject({ message: expect.stringContaining("press P") });
  expect(summary).toMatch(/bars 4 and 5/i);
  expect(summary).toContain("Alt+↑");
  expect(summary).toContain("Alt+↓");
  expect(summary).not.toMatch(/hidden fix|check the question|answer 4/i);
  expect(early).toEqual([]);
  expect(detail.map((d) => d.where)).toEqual(["Bar 4", "Bar 5"]);
  expect(detail.every((d) => d.fix === null)).toBe(true);
});

test("the keyboard cue is accurate when blocks include a silent option", () => {
  const { pad } = show([{ id: "parsons.swap", severity: "error", params: {} }], {
    ...spec,
    distractors: [{ id: "other", text: "silent" }],
  });
  expect(pad).toMatchObject({ message: expect.stringContaining("sequence") });
});

test("ambiguous repairs advise reordering without inventing a position", () => {
  const { pad, summary } = show([{ id: "parsons.swap", severity: "error", params: {} }]);
  expect(pad).toMatchObject({ state: "wrong", marks: [] });
  expect(summary).toContain("Alt+↑");
  expect(summary).not.toMatch(/\d|marked|highlighted|check the question/i);
});

test("missing and unwanted blocks get the right keyboard actions", () => {
  const missing = { id: "parsons.missing", severity: "error", params: { n: 1 } } as const;
  const short = show([missing]);
  expect(short.summary).toContain("Alt+→");
  const unwanted = show([
    missing,
    {
      id: "parsons.distractor",
      severity: "error",
      params: {},
      where: { slot: 2 },
    },
  ]);
  expect(unwanted.summary).toContain("Backspace");
  expect(unwanted.summary).toContain("Alt+→");
  expect(unwanted.pad).toMatchObject({ marks: [{ part: 1, ok: false }] });
});
