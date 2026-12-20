import { expect, test } from "bun:test";
import type { Degree, Exercise, Trial } from "@oak/api";
import { degreeSemitones } from "@oak/theory";
import { answerPlan, trialTonicMidi } from "../../drills/plans.ts";
import { familyTrial, NEUTRAL_PROFILE } from "../grading.ts";
import { degreeComparison, reviewRows } from "./debrief.ts";

const fact = {
  id: "qa",
  kind: "fact",
  version: 1,
  role: "checkpoint",
  skills: [],
  prompt: "Read the two parts.",
  hints: null,
  tests: [],
  spelling: "strict",
  order: "set",
  answer: {
    ui: "choice",
    layout: "audio-cards",
    options: [
      { id: "a", label: "One", audio: 'note("f4 a4")', audioBars: 2, thumb: "staff" },
      { id: "b", label: "Two", audio: 'note("c4 d4")', thumb: "roll" },
    ],
  },
  correct: { choice: ["a"] },
} satisfies Exercise;
const publicRow = (exercise: Exercise) =>
  reviewRows([{ idx: 0, step: { title: "Question" }, exercise, trial: null }], [], [], null, {
    tonic: "G",
    mode: "major",
  })[0];
test("review retains public options, bars, key and declared notation without exposing hidden stimulus code", () => {
  const source = publicRow(fact)?.source;
  expect(source?.keySpec.tonic).toBe("G");
  expect(source?.cards?.find((c) => c.id === "a")?.audioBars).toBe(2);
  expect(source?.cards?.find((c) => c.id === "b")?.thumb).toBe("roll");
  const left = { ...fact, answer: { ui: "text" as const, normalize: "free" as const } };
  const stimulus = { src: "code" as const, code: 'note("e4")', bars: 1, showCode: false };
  expect(publicRow({ ...left, stimulus })?.source).toBeUndefined();
  for (const [flag, view] of [
    ["showStaff", "staff"],
    ["showRoll", "roll"],
    ["showLeadSheet", "lead"],
  ] as const) {
    const active = publicRow({ ...left, meter: "3/4", stimulus: { ...stimulus, [flag]: true } })?.source;
    expect(active?.music).toEqual({ view, bars: 1, code: stimulus.code });
    expect(active?.meter).toBe("3/4");
    expect(active?.shownCode).toBeUndefined();
  }
  expect(publicRow({ ...left, stimulus: { ...stimulus, showCode: true } })?.source?.shownCode).toBe(
    stimulus.code,
  );
});

function degreeRow(trial: Trial, picked: Degree, score = 0, skipped = false) {
  const exercise: Exercise = {
    ...fact,
    answer: { ui: "degree-pad", set: ["1", "2", "3", "4", "5", "6", "7"], syllables: false },
  };
  const row = reviewRows(
    [{ idx: 0, step: { title: "Listen" }, exercise, trial }],
    [],
    [{ idx: 0, score, skipped, result: null, response: { answer: { degrees: [picked] } } }],
    null,
  )[0];
  if (!row) throw new Error("Missing synthetic result");
  return row;
}

test("a missed functional degree compares my choice then the target in its register, leaving the original replay intact", () => {
  for (const [mode, category, mine] of [
    ["major", "deg.6", "3"],
    ["major", "deg.7", "2"],
    ["minor", "deg.b3", "5"],
  ] as const) {
    const trial = familyTrial(`fam.deg.fet-${mode}`, 4, category, 431, NEUTRAL_PROFILE);
    const replay = answerPlan(trial);
    const target = trial.expected.degrees?.[0];
    const root = trialTonicMidi(trial);
    if (!target || root === null) throw new Error("A keyed trial is required");
    const comparison = degreeComparison(degreeRow(trial, mine));
    const notes = comparison?.plan.events.map((e) => e.value.note) ?? [];
    expect(comparison?.label).toContain(`my ${mine}`);
    const targetPath = replay.events.slice(1).map((e) => e.value.note);
    expect(notes.slice(-targetPath.length)).toEqual(targetPath);
    expect(notes.slice(0, -targetPath.length)).toContain(root + degreeSemitones(mine));
    expect(notes.at(-targetPath.length)).toBe(root + degreeSemitones(target));
    expect(answerPlan(trial)).toEqual(replay);
    expect(degreeComparison(degreeRow(trial, mine, 0, true))).toBeNull();
    expect(degreeComparison(degreeRow(trial, target, 1))).toBeNull();
    expect(degreeComparison(degreeRow(trial, "bad" as Degree))).toBeNull();
  }
});
