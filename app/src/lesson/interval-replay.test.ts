import { expect, test } from "bun:test";
import type { Answer, Degree } from "@oak/api";
import type { AudioPlan } from "@oak/drills";
import { degreeSemitones } from "@oak/theory";
import { earAfterAnswer } from "../drills/listen.ts";
import { answerPlan, comparePlan, intervalReview, keyOfTrial, notesPlan } from "../drills/plans.ts";
import { degreeReplay } from "./degree-replay.ts";
import { familyTrial, NEUTRAL_PROFILE } from "./grading.ts";

const notes = (plan: AudioPlan | undefined) => plan?.events.map((e) => Number(e.value.note)) ?? [];
test("a fifth against an octave starts on the same G and stays inside it", () => {
  const octave = notesPlan([55, 67]);
  const key = { tonic: "G", mode: "major" } as const;
  expect(notes(degreeReplay(octave, key, ["1", "5"], { interval: true })?.compare)).toEqual([55, 62, 55, 67]);
  expect(notes(degreeReplay(notesPlan([55, 62]), key, ["1", "1"], { interval: true })?.compare)).toEqual([
    55, 67, 55, 62,
  ]);
  expect(notes(degreeReplay(notesPlan([67, 55]), key, ["5", "1"], { interval: true })?.compare)).toEqual([
    62, 55, 67, 55,
  ]);
  expect(notes(degreeReplay(octave, key, ["1", "5"])?.compare)).toEqual([55, 74, 55, 67]);
});

test("in-key pairs keep the real register and direction in Practice and lessons, including octave answers", () => {
  for (const level of [1, 2, 3, 4, 5]) {
    const intervals = new Set<number>();
    for (let i = 0; i < 80; i++) {
      const t = familyTrial("fam.int.in-key", level, null, 3442 + i, NEUTRAL_PROFILE);
      const { alone, walk } = earAfterAnswer(t);
      const key = keyOfTrial(t);
      if (!alone || !key) throw Error("missing interval");
      const [a, b] = notes(alone.plan) as [number, number];
      const distance = Math.abs(a - b);
      intervals.add(distance);
      const expected = (t.expected as Answer).degrees as [Degree, Degree];
      const options = { interval: true };
      expect(degreeReplay(alone.plan, key, expected, options)).toBeNull();
      if (level <= 2) {
        const path = notes(walk?.plan);
        expect(path[0]).toBe(a);
        expect(path.at(-1)).toBe(b);
        expect(notes(answerPlan(t))).toEqual([a, b, ...path]);
        const degree = Number(level === 1 ? expected[1] : expected[0]);
        expect(path).toHaveLength(degree === 1 ? 8 : degree);
        for (let j = 1; j < path.length; j++)
          expect(level === 1 ? [1, 2] : [-1, -2]).toContain(Number(path[j]) - Number(path[j - 1]));
      } else {
        expect(walk?.label).toBe("Hear each down to do");
        const path = notes(walk?.plan);
        const split = Number(expected[0]);
        expect(path.length).toBe(split + Number(expected[1]));
        for (const [i, line] of [path.slice(0, split), path.slice(split)].entries()) {
          expect(line[0]).toBe(i === 0 ? a : b);
          expect((line[0] ?? 0) - (line.at(-1) ?? 0)).toBe(degreeSemitones(expected[i] as Degree));
          for (let j = 1; j < line.length; j++)
            expect([1, 2]).toContain(Number(line[j - 1]) - Number(line[j]));
        }
        expect(notes(answerPlan(t))).toEqual([a, b, ...path]);
      }
      const wrong: [Degree, Degree] =
        level === 2 ? [distance === 12 ? "5" : "1", "1"] : [expected[0], distance === 12 ? "5" : expected[0]];
      if (distance === 12 && level !== 2 && expected[0] === "5") wrong[1] = "2";
      const submitted = degreeReplay(alone.plan, key, wrong, options);
      const practice = comparePlan(t, { answer: { degrees: wrong }, taps: null }, null);
      if (!submitted || !practice) throw Error(JSON.stringify([level, a, b, wrong]));
      const [x, y] = notes(submitted.yours) as [number, number];
      expect(Math.abs(x - y)).toBeLessThanOrEqual(12);
      expect(Math.sign(y - x)).toBe(Math.sign(b - a));
      expect((y - x + 12) % 12).toBe((degreeSemitones(wrong[1]) - degreeSemitones(wrong[0]) + 12) % 12);
      if (level === 2) expect(y).toBe(b);
      else expect(x).toBe(a);
      expect(notes(practice).slice(-4)).toEqual([x, y, a, b]);
      expect(practice.events.at(-1)?.at === practice.events.at(-2)?.at).toBe(level === 5);
    }
    expect(intervals.has(12)).toBeTrue();
  }
});

test("every guided interval path keeps the sound of the note it starts from", () => {
  for (const level of [1, 2, 3, 4, 5]) {
    for (let i = 0; i < 21; i++) {
      const t = familyTrial("fam.int.in-key", level, `i${2 + (i % 7)}`, 15 + i, NEUTRAL_PROFILE);
      const { alone, walk } = earAfterAnswer(t);
      if (!walk || !alone) throw Error("Missing interval walk");
      const source = alone.plan.events[0]?.value.s;
      if (!source) throw Error("Missing pair instrument");
      expect(walk.plan.preload).toEqual([source]);
      for (const note of answerPlan(t).events) expect(note.value.s).toBe(source);
      expect(walk.plan.events.every((e) => Number(e.value.release) > 0)).toBe(true);
      const review = intervalReview(t);
      const size = t.params.generic as string;
      expect(review?.description).toContain(size);
      expect(review?.description).toContain(level === 5 ? "together" : level % 2 ? "higher" : "lower");
      expect(walk.lines.map((l) => l.label)).toEqual(
        level <= 2
          ? ["Steps between"]
          : level === 5
            ? ["Lower note", "Higher note"]
            : ["First note", "Second note"],
      );
      expect(walk.lines.flatMap((l) => l.plan.events.map((e) => ({ ...e, at: e.at + l.at })))).toEqual(
        walk.plan.events,
      );
      if (t.category === "i8") expect(review?.description).toContain("same degree");
      else if (level > 2) {
        const [a, b] = walk.lines.map((l) => l.plan.events.at(-1)?.value.note);
        expect(review?.description.includes("do an octave apart")).toBe(a !== b);
      }
    }
  }
});
