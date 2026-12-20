import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import type { LessonDef, Trial } from "@oak/api";
import { FAMILIES, trialAudio } from "@oak/drills";
import pitch from "../../../content/core/U02/L03/lesson.ts";
import leading from "../../../content/core/U03/L04/lesson.ts";
import moves from "../../../content/core/U03/L05/lesson.ts";
import scale from "../../../content/core/U03/L08/lesson.ts";
import majorMinor from "../../../content/core/U05/L02/lesson.ts";
import fourQualities from "../../../content/core/U05/L03/lesson.ts";
import minor from "../../../content/core/U10/L04/lesson.ts";
import blues from "../../../content/core/U11/L06/lesson.ts";
import sevenths from "../../../content/core/U12/L04/lesson.ts";
import syncopation from "../../../content/core/U13/L02/lesson.ts";
import { parseMdx } from "../../../content/lib/mdx.ts";
import { earAfterAnswer } from "../drills/listen.ts";
import { answerTakes, NEUTRAL_PROFILE, openCategories, stimulusTrial } from "./grading.ts";

function setFor(def: LessonDef) {
  const step = def.steps.find((s) => s.earTrials !== undefined);
  const ex = step?.exercise;
  const count = step?.earTrials;
  if (!count || !ex || !("stimulus" in ex) || ex.stimulus?.src !== "generator")
    throw new Error(`Missing set in ${def.id}`);
  const family = ex.stimulus.family;
  const open = openCategories(family, def.id, (id) => id < def.id);
  const draw = (series: number, saved?: number | null, length = count): Trial => {
    const trial = stimulusTrial(ex, def.id, series, NEUTRAL_PROFILE, open, length, saved);
    if (!trial || !answerTakes(ex, trial)) throw new Error(`Unanswerable draw in ${def.id}`);
    return trial;
  };
  const batch = (index = 0) => Array.from({ length: count }, (_, i) => draw(i + index * count));
  return { batch, draw, ex, open, family };
}

test("a short set includes the lesson's new categories, with full coverage when there is room", () => {
  const { family, batch } = setFor(leading);
  const introduced = FAMILIES.find((f) => f.id === family)?.categories.filter(
    (c) => c.unlockAt === leading.id,
  );
  expect(introduced?.length).toBe(2);
  for (const index of [0, 1, 2]) {
    const categories = new Set(batch(index).map((t) => t.category));
    expect(introduced?.every((c) => categories.has(c.id))).toBe(true);
    expect(
      new Set(
        setFor(scale)
          .batch(index)
          .map((t) => t.category),
      ).size,
    ).toBe(7);
  }
});

test("binary questions are mixed without a mechanical alternation", () => {
  const { batch } = setFor(pitch);
  for (const index of [0, 1, 2]) {
    const questions = batch(index).map((t) => t.category);
    expect(new Set(questions).size).toBe(2);
    expect(questions.some((c, i) => c === questions[i - 1])).toBe(true);
    expect(questions.some((c, i) => c === questions[i - 1] && c === questions[i - 2])).toBe(false);
  }
});

test("introductory triads use the root, third, fifth and octave in both the chord and its broken replay", () => {
  for (const def of [majorMinor, fourQualities]) {
    const { batch, draw } = setFor(def);
    for (const index of [0, 1, 2]) {
      const trials = batch(index);
      expect(new Set(trials.map((t) => t.category)).size).toBe(def === fourQualities ? 4 : 2);
      for (const [i, t] of trials.entries()) {
        const { stimulus } = trialAudio(t);
        const notes = stimulus.events.map((e) => Number(e.value.note)).sort((a, b) => a - b);
        const root = Number(notes[0]);
        const third = ["min", "dim"].includes(t.category) ? 3 : 4;
        const fifth = t.category === "dim" ? 6 : t.category === "aug" ? 8 : 7;
        expect(t.params.inversion).toBe(0);
        expect(t.params.rootPc).toBe(root % 12);
        expect(stimulus.events.every((e) => e.at === 0)).toBe(true);
        expect(notes.map((n) => n - root)).toEqual([0, third, fifth, 12]);
        const { alone } = earAfterAnswer(t);
        expect(alone?.label).toBe("Hear each note");
        expect(alone?.plan.events.map((e) => e.value.note)).toEqual(notes);
        expect(alone?.plan.events.map((e) => e.value.s)).toEqual(stimulus.events.map((e) => e.value.s));
        expect(alone?.plan.events.every((e, k, events) => k === 0 || e.at > Number(events[k - 1]?.at))).toBe(
          true,
        );
        expect(trialAudio(draw(index * trials.length + i, t.seed)).stimulus).toEqual(stimulus);
      }
    }
  }
});

test("the four-quality listening advice compares the first and third sounds, skipping the upper octave", () => {
  const { ex } = setFor(fourQualities);
  const mdx = readFileSync(new URL("../../../content/core/U05/L03/lesson.mdx", import.meta.url), "utf8");
  const advice = parseMdx(mdx).text.S5 ?? "";
  expect(advice).toMatch(/first and third sounds/i);
  expect(advice).toMatch(/octave/i);
  expect(advice).toContain("Hear each note");
  expect(advice).toContain("Compare the 5th");
  for (const rung of ex.hints ?? []) {
    if (rung !== "auto") expect(rung.text).not.toMatch(/lowest and the highest|end a song/i);
  }
});

test("key changes where the lesson asks for hearing the same pull in changing keys", () => {
  const keys = setFor(moves)
    .batch()
    .map((t) => JSON.stringify(t.params.key));
  expect(keys.some((k, i) => k === keys[i - 1])).toBe(false);
  expect(new Set(keys).size).toBeGreaterThan(2);
});

test("the blues form comparison stays on six bars and the two forms taught in this lesson", () => {
  const { batch } = setFor(blues);
  for (const index of [0, 1, 2]) {
    const trials = batch(index);
    expect(new Set(trials.map((t) => t.category)).size).toBe(2);
    for (const t of trials) {
      expect(t.params.bars).toBe(6);
      expect(t.params.options).toHaveLength(2);
      expect(t.params.markedBar).toBeUndefined();
    }
  }
});

test("stored seeds replay the same music and grade across reloads, including earlier single draws", () => {
  for (const def of [leading, minor, blues, sevenths, syncopation]) {
    const { ex, open, draw, batch } = setFor(def);
    for (const [i, t] of batch().entries()) {
      expect(t.seed).toBe(draw(i).seed);
      const restored = draw(i, t.seed, 4);
      expect(restored.code === t.code && restored.category === t.category).toBe(true);
      expect(JSON.stringify(restored.expected) === JSON.stringify(t.expected)).toBe(true);
      const legacy = stimulusTrial(ex, def.id, i, NEUTRAL_PROFILE, open);
      if (!legacy) throw new Error("Missing legacy draw");
      expect(draw(i, null).seed).toBe(legacy.seed);
    }
  }
});
