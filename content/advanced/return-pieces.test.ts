// The three transfer studies are separate from the learner's editor. Read the
// heard pitches and times, so a change to the code cannot silently change the task.
import { expect, test } from "bun:test";
import type { LessonDef } from "@oak/content-kit";
import { evalHeadless, type HeadlessEvent } from "@oak/grader/testing";
import waves from "./A1/L01/lesson.ts";
import register from "./A2/L01/lesson.ts";
import texture from "./A2/L06/lesson.ts";
import walk from "./J3/L04/lesson.ts";
import seven from "./R2/L02/lesson.ts";

async function piece(lesson: LessonDef) {
  const step = lesson.steps.at(-1);
  if (!step?.example || step.exercise?.kind !== "code-make") throw Error(lesson.id);
  const { code, bars } = step.example;
  expect(bars).toBe(8);
  expect(step.exercise.bars[1]).toBe(bars);
  expect(code).not.toBe(step.exercise.code.starter);
  return (await evalHeadless(code, bars)).events;
}

const line = (events: HeadlessEvent[], track: string, from: number, to: number) =>
  events.filter((e) => e.track === track && e.onset >= from && e.onset < to);
const pitches = (events: HeadlessEvent[]) => events.map((e) => e.midi);
const cycles = (fraction: string) => {
  const [numerator = 0, denominator = 1] = fraction.split("/").map(Number);
  return numerator / denominator;
};
const shape = (events: HeadlessEvent[], offset: number) =>
  events.map((e) => [e.onset - offset, cycles(e.end) - e.onset, e.midi, e.s, e.value.gain]);

test("in seven, keep 3+2+2 through two bars of bass alone and change just the last answer", async () => {
  const notes = await piece(seven);
  for (const bar of [0, 1, 2, 3, 6, 7]) {
    const eighths = (track: string) =>
      line(notes, track, bar, bar + 1).map((e) => Math.round((e.onset - bar) * 7));
    expect(eighths("drums")).toEqual([0, 3, 5]);
    expect(eighths("bass")).toEqual([0, 3, 5]);
  }
  expect(notes.filter((e) => e.onset >= 4 && e.onset < 6).map((e) => e.track)).toEqual(
    Array(10).fill("bass"),
  );
  expect(pitches(line(notes, "mel", 0, 1))).toEqual(pitches(line(notes, "mel", 6, 7)));
  expect(pitches(line(notes, "mel", 1, 2)).at(-1)).toBe(64);
  expect(pitches(line(notes, "mel", 7, 8)).at(-1)).toBe(69);
  expect(line(notes, "mel", 7, 8).at(-1)?.end).toBe("55/7");
});

test("in G, two calls leave two two-bar gaps over uninterrupted walking quarters", async () => {
  const notes = await piece(walk);
  const bass = line(notes, "bass", 0, 8);
  expect(bass.map((e) => e.onset)).toEqual(Array.from({ length: 32 }, (_, i) => i / 4));
  for (const [i, downbeat] of [33, 38, 35, 38, 33, 38, 35, 38].entries()) {
    expect(bass[4 * i]?.midi).toBe(downbeat);
    const previous = bass[(4 * i + 31) % 32]?.midi;
    if (previous == null) throw Error("missing lead-in");
    expect([1, 2]).toContain(Math.abs(downbeat - previous));
  }
  expect(line(notes, "mel", 2, 4)).toHaveLength(0);
  expect(line(notes, "mel", 6, 8)).toHaveLength(0);
  const first = pitches(line(notes, "mel", 0, 2));
  const second = pitches(line(notes, "mel", 4, 6));
  expect(first.slice(0, 3)).toEqual([72, 76, 79]);
  expect(second.slice(0, 3)).toEqual(first.slice(0, 3));
  expect(first.at(-1)).not.toBe(second.at(-1));
});

test("two older melodies join and repeat intact while the kick and snare recast the groove", async () => {
  const notes = await piece(texture);
  const starter = async (lesson: LessonDef) => {
    const ex = lesson.steps.at(-1)?.exercise;
    if (ex?.kind !== "code-make") throw Error(lesson.id);
    return (await evalHeadless(ex.code.starter, 4)).events;
  };
  expect(pitches(line(notes, "mel", 0, 2))).toEqual(pitches(line(await starter(waves), "mel", 0, 2)));
  expect(pitches(line(notes, "mel", 2, 4))).toEqual(
    pitches(line(await starter(register), "mel", 2, 4)).map((p) => Number(p) + 12),
  );
  for (const name of ["mel", "bass"])
    expect(shape(line(notes, name, 0, 4), 0)).toEqual(shape(line(notes, name, 4, 8), 4));
  expect(line(notes, "snare", 0, 1).map((e) => e.onset)).toEqual([0.5]);
  expect(line(notes, "snare", 4, 5).map((e) => e.onset)).toEqual([4.25, 4.75]);
  expect(line(notes, "kick", 4, 5).map((e) => e.onset)).toEqual([4, 4.375, 4.5]);
});
