// A starter can fail the rubric while already supplying almost every note.
// Check what a new learner actually hears before writing the missing music.
import { expect, test } from "bun:test";
import type { LessonDef } from "@oak/content-kit";
import { evalHeadless } from "@oak/grader/testing";
import solo from "../advanced/J1/L03/lesson.ts";
import push from "../advanced/R1/L01/lesson.ts";
import seven from "../advanced/R2/L02/lesson.ts";
import phrases from "../core/U03/L11/lesson.ts";
import answer from "../core/U07/L06/lesson.ts";
import riff from "../core/U14/L02/lesson.ts";
import { unitSongs } from "../unit-songs/index.ts";

async function starter(lesson: LessonDef) {
  const step = lesson.steps.at(-1);
  const ex = step?.exercise;
  if (ex?.kind !== "code-make") throw new Error(`Missing Make in ${lesson.id}`);
  const plan = unitSongs.flatMap((s) => s.plan).find((s) => s.lesson === lesson.id);
  if (lesson.id === "R2.L02") expect(plan?.kind).toBe("side");
  else {
    if (plan?.kind !== "take") throw new Error(`Missing song take in ${lesson.id}`);
    expect(plan.startFrom).toBe("oak");
    expect(step?.ui.band).toBeTruthy();
  }
  const { events } = await evalHeadless(ex.code.starter, 8);
  const starts = (track: string) => events.filter((e) => e.track === track).map((e) => e.onset);
  return {
    starts,
    bars: (track: string) => [...new Set(starts(track).map((o) => Math.floor(o) + 1))],
  };
}

test("the melody workshops hand over both endings in U03 and the entire reply in U07", async () => {
  expect((await starter(phrases)).bars("mel")).toEqual([1, 2, 3]);
  expect((await starter(answer)).bars("mel")).toEqual([1, 2, 3, 4]);
});

test("the rock backing leaves the guitar free and the jazz solo gives only the home chord", async () => {
  const verse = await starter(riff);
  expect(verse.starts("gtr")).toEqual([]);
  const trio = await starter(solo);
  for (const track of ["bass", "chords"]) {
    expect(verse.bars(track)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(trio.bars(track)).toEqual([1, 5]);
  }
});

test("the learner writes both bass rhythms over a steady subdivision", async () => {
  for (const [lesson, steps] of [
    [push, 16],
    [seven, 7],
  ] as const) {
    const groove = await starter(lesson);
    expect(groove.starts("bass")).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    expect(groove.starts("hats").map((o) => Math.round(o * steps))).toEqual(
      Array.from({ length: 8 * steps }, (_, i) => i),
    );
  }
});
