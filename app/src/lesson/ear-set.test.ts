import { expect, test } from "bun:test";
import type { StepDef, StepState } from "@oak/api";
import { canContinue, continueLabel, earProgress, type StepProgress, stepDone } from "./model.ts";

const step = { kind: "ear", exercise: { kind: "identify" }, graded: true, earTrials: 6 } as StepDef;
function progress(answered: number, currentAnswered = true, passed = true): StepProgress {
  const state = {
    passed,
    attempts: currentAnswered ? 2 : 0,
    seriesNo: 11,
    rung: 0,
    earSet: { answered, currentAnswered, firstCorrect: Math.floor(answered / 2) },
  } as StepState;
  return { state, result: null, done: false, disputed: false };
}

test("a pass opens the next question, keeping the step active through reload and retries", () => {
  const p = progress(1);
  expect(canContinue(step, p)).toBe(false);
  expect(stepDone(step, p)).toBe(false);
  expect(earProgress(step, p)?.next).toBe(true);
  expect(earProgress(step, progress(1, false))?.next).toBe(false);
  expect(earProgress(step, progress(1, false))?.number).toBe(2);
  expect(earProgress(step, progress(1, true, false))?.next).toBe(true);
  expect(canContinue(step, progress(6))).toBe(true);
  expect(stepDone(step, progress(6))).toBe(true);
  expect(earProgress(step, progress(6))?.next).toBe(false);
  expect(canContinue(step, progress(6, true, false))).toBe(false);
});
test("prior progress, dispute, unavailable input and reveal paths remain open", () => {
  const p = progress(2);
  if (!p.state) throw new Error("Missing step state");
  for (const extra of [
    { reviewing: true },
    { disputed: true },
    { unavailable: true },
    { done: true },
    { state: { ...p.state, rung: 4 as const } },
  ])
    expect(canContinue(step, { ...p, ...extra })).toBe(true);
});
test("the optional exercise keeps Skip until the end of the sequence", () => {
  const optional = { ...step, graded: false };
  const p = progress(2);
  expect(canContinue(optional, p)).toBe(true);
  expect(continueLabel(optional, p)).toBe("Skip");
  expect(continueLabel(optional, progress(6))).toBe("Continue");
});
test("revisiting a legacy/partial completed ear step hides stale question progress while a completed set stays complete", () => {
  const partial = { ...progress(1, true, true), reviewing: true };
  expect(earProgress(step, partial)).toBeNull();
  expect(canContinue(step, partial)).toBe(true);
  expect(stepDone(step, partial)).toBe(true);

  const completed = { ...progress(6, true, true), reviewing: true };
  expect(earProgress(step, completed)).toMatchObject({
    complete: true,
    number: 6,
    total: 6,
    next: false,
    required: false,
  });
});
