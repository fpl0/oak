import { expect, test } from "bun:test";
import type { Exercise, Trial } from "@oak/api";
import { createRegistry, FAMILIES, gradeTrial } from "@oak/drills";
import { gradeExercise } from "@oak/grader";
import { readsAs } from "../answers/normalize.ts";
import { intervalSpelling, spellingComparison } from "../drills/interval-spelling.ts";
import { categoryLabel, gradeDrillTrial, trialAnswerOf } from "../drills/model.ts";
import { reviewRows } from "./checkpoint/debrief.ts";
import { familyResponse } from "./checkpoint/model.ts";
import { shapeOf, summaryOf, viewFor } from "./feedback.ts";
import { familyTrial, gradeStep, NEUTRAL_PROFILE } from "./grading.ts";

const id = "fam.int.spell";
const family = createRegistry(FAMILIES, []).family(id);
const profile = NEUTRAL_PROFILE;
const ui = { ui: "text", normalize: "note" } as const;
const prompt = (root: string, interval: string, note: string, direction = "above"): Trial => {
  const trial = familyTrial(id, 1, "above-pm", 55, profile);
  return {
    ...trial,
    params: { ...trial.params, root, interval, direction },
    expected: { text: [note] },
  };
};
const exercise = (trial: Trial): Exercise => ({
  id: "qa",
  version: 1,
  role: "check",
  prompt: "Spell the interval.",
  kind: "identify",
  skills: [],
  hints: null,
  tests: [],
  stimulus: { src: "generator", family: id, level: trial.level },
  cue: trial.cue,
  answer: ui,
  correct: {},
});
const guided = (trial: Trial, value: string) =>
  gradeStep(
    {
      grade: gradeExercise,
      evaluate: async () => {
        throw new Error("No authored audio lookup expected");
      },
    },
    {
      ownerId: "U04.L02",
      key: { tonic: "C", mode: "major" },
      meter: "4/4",
      bpm: 92,
      profile,
      allowPreview: false,
      unlocked: new Set(),
    },
    exercise(trial),
    { answer: { text: [value] } },
    { trial, params: {}, attemptNo: 1, rung: 0, extraReplays: 0 },
  );
const practice = (trial: Trial, value: string) => {
  const answer = trialAnswerOf(trial, ui, value);
  if (!answer) throw new Error("Missing spelling answer");
  return gradeDrillTrial(family, trial, { answer, rtMs: 1800, replays: 0 }, profile);
};
const checkpoint = (trial: Trial, value: string) =>
  gradeTrial(
    family,
    trial,
    familyResponse({ answer: { text: [value] } }, 1800, 0, 0, trial.expected, trial),
    profile,
  );
const up = prompt("D", "M3", "F#");
const down = prompt("G", "M6", "Bb", "below");

test("the spelling preview, guided check, practice and checkpoint use the same pitch-class notation", async () => {
  for (const [trial, aliases] of [
    [up, ["F#", "f♯", "f #", "F-sharp", "F SHARP 4", "F♯3"]],
    [down, ["bb", "B♭", "b flat", "B-FLAT", "B b", "Bb3"]],
    [prompt("B", "P8", "B"), ["b", "B♮", "b natural", "B 4"]],
    [prompt("G#", "M7", "F##"), ["F##", "Fx", "F♯♯", "F𝄪"]],
    [prompt("Eb", "d7", "Dbb"), ["Dbb", "D♭♭", "D𝄫"]],
  ] as const) {
    for (const value of aliases) {
      expect(readsAs("note", value).state).toBe("ok");
      expect(practice(trial, value).correct).toBe(true);
      expect(checkpoint(trial, value).correct).toBe(true);
      expect((await guided(trial, value)).status).toBe("pass");
    }
  }
  expect(readsAs("note", "D𝄫")).toMatchObject({ display: "D♭♭", spoken: "D double flat" });
});

test("a same-sounding wrong letter retains the existing partial credit policy and never passes", async () => {
  for (const value of ["Gb", "g flat", "G♭4", "G-flat"]) {
    const result = await guided(up, value);
    expect(result).toMatchObject({ status: "fail", score: 0.5 });
    expect(result.diagnostics[0]).toMatchObject({
      id: "spell.enharmonic",
      params: { context: "this interval" },
    });
    expect(practice(up, value)).toMatchObject({ correct: false, credit: 0 });
    expect(checkpoint(up, value)).toMatchObject({ correct: false, credit: 0 });
  }
  for (const value of ["F", "F natural", "F##", "F# A", "F#4 or Gb", "F# b", "sharp"]) {
    expect((await guided(up, value)).status).toBe("fail");
    expect(practice(up, value).correct).toBe(false);
    expect(checkpoint(up, value).correct).toBe(false);
  }
});

test("guided retries distinguish a matching sound from a matching letter without leaking the spelling", async () => {
  const verdict = async (value: string) => {
    const result = await guided(up, value);
    const view = viewFor(result, 0, false, () => "hidden answer");
    const text = summaryOf(view, result, shapeOf(exercise(up)));
    expect(text).not.toMatch(/marked|staff|hidden answer|F[#♯]|\bF\b/);
    return text;
  };
  expect(await verdict("g flat")).toMatch(/pitch.*right.*letter.*both ends/i);
  expect(await verdict("f natural")).toMatch(/letter.*right.*half steps/i);
  expect(await verdict("G#")).toMatch(/count.*letters.*half steps/i);
  expect(await verdict("F# A")).toMatch(/one note/i);
});

test("practice and submitted checkpoint review explain distance, direction, quality and spelling", () => {
  for (const cat of family.def.categories)
    expect(categoryLabel(cat.id, family.def.generator)).not.toBe(cat.id);
  expect(intervalSpelling(up, practice(up, "G flat").confusion?.[1])).toMatch(
    /pitch.*right.*up 3 letters.*major 3rd.*4 half steps.*F♯/,
  );
  expect(intervalSpelling(down, "B")).toMatch(
    /letter.*right.*lower.*down 6 letters.*major 6th.*9 half steps.*B♭/i,
  );
  expect(intervalSpelling(prompt("D", "P8", "D"))).toMatch(/8 letters.*octave.*12 half steps/);
  expect(intervalSpelling(prompt("A", "m2", "Bb"))).toMatch(/minor 2nd.*1 half step\b/);
  expect(intervalSpelling({ ...up, family: "fam.int.in-key" })).toBeNull();
  expect(intervalSpelling({ ...up, params: {} })).toBeNull();
  const [row] = reviewRows(
    [{ idx: 0, step: { title: "Test" }, exercise: exercise(up), trial: up }],
    [],
    [{ idx: 0, score: 0, skipped: false, response: { answer: { text: ["g-flat"] } }, result: null }],
    null,
  );
  expect(row?.next).toBe(intervalSpelling(up, "g-flat"));
  expect(row?.next).toMatch(/pitch.*right/);
});

test("the optional comparison follows a correct spelling only, after both qualities are introduced", () => {
  const correct = { result: practice(up, "F sharp"), revealed: false };
  expect(spellingComparison(up, undefined, true)).toBeNull();
  expect(spellingComparison(up, correct, false)).toBeNull();
  expect(spellingComparison(up, { ...correct, revealed: true }, true)).toBeNull();
  expect(spellingComparison(up, { ...correct, result: practice(up, "Gb") }, true)).toBeNull();
  expect(spellingComparison(prompt("F", "P5", "C"), correct, true)).toBeNull();
  expect(spellingComparison(prompt("B", "d5", "F"), correct, true)).toBeNull();
  expect(spellingComparison({ ...up, family: "fam.int.in-key" }, correct, true)).toBeNull();
  for (const [trial, notes] of [
    [up, [62, 65, 62, 66]],
    [down, [67, 59, 67, 58]],
    [prompt("Eb", "m2", "Fb"), [63, 64, 63, 65]],
    [prompt("B#", "m7", "A#", "above"), [72, 82, 72, 83]],
  ] as const) {
    const example = spellingComparison(trial, correct, true);
    if (!example) throw new Error("Missing quality comparison");
    const events = example.plan.events;
    expect(example.description).toMatch(/minor.*half step.*major.*half step/i);
    expect(events.map((e) => e.value.note)).toEqual([...notes]);
    expect(new Set(events.map((e) => [e.value.s, e.value.gain, e.value.release, e.dur].join())).size).toBe(1);
    const [a, b, c, d] = events;
    if (!a || !b || !c || !d) throw new Error("Missing model notes");
    expect(b.at - a.at).toBeCloseTo(d.at - c.at);
    for (const [idx, e] of events.entries()) {
      expect(e.value.release).toBeGreaterThan(0);
      expect(e.at + e.dur + Number(e.value.release)).toBeLessThan(
        events[idx + 1]?.at ?? example.plan.durationSec,
      );
    }
  }
});
