// Regressions for the sounds and musical choices behind the paired examples.
import { expect, test } from "bun:test";
import type { LessonDef } from "@oak/content-kit";
import { evaluate, type HeadlessEvent } from "../../validate/harness.ts";
import sevenths from "../U06/L10/lesson.ts";
import bass from "../U08/L05/lesson.ts";
import innerVoice from "../U12/L02/lesson.ts";
import modes from "../U14/L06/lesson.ts";
import arrangement from "./L07/lesson.ts";

async function hear(lesson: LessonDef, index: number) {
  const opening = lesson.steps[0]?.exercise;
  if (opening?.kind !== "listen") throw new Error(lesson.id);
  const clip = opening.items[index];
  if (!clip) throw new Error(lesson.id);
  const result = await evaluate(clip.code, clip.bars);
  expect(result.ok).toBe(true);
  expect(result.events.length).toBeGreaterThan(0);
  return result.events;
}

const line = (events: HeadlessEvent[], track: string) =>
  events.filter((e) => e.track === track).map(({ begin, end, midi, value }) => ({ begin, end, midi, value }));
const stack = (events: HeadlessEvent[], bar: number) =>
  events
    .filter((e) => e.track === "chords" && e.onset === bar)
    .map((e) => Number(e.midi))
    .sort((a, b) => a - b);

test("U06.L10 adds only a seventh over identical piano and upright lines", async () => {
  const full = await hear(sevenths, 0);
  const plain = await hear(sevenths, 1);
  for (const track of ["mel", "bass"]) {
    expect(line(full, track).length).toBeGreaterThan(0);
    expect(line(full, track)).toEqual(line(plain, track));
  }
  for (const [bar, extra] of [11, 7, 0, 5].entries()) {
    const chord = stack(full, bar);
    expect(chord).toHaveLength(4);
    expect(chord.slice(0, 3)).toEqual(stack(plain, bar));
    expect(Number(chord[3]) % 12).toBe(extra);
  }
});

test("U08.L05 gives each bass a bar alone, then the same piano and bass notes", async () => {
  expect(bass.steps[0]?.ui.band).toBe(false);
  const plain = await hear(bass, 0);
  for (const [index, sound] of ["ebass", "fingerbass", "sawtooth"].entries()) {
    const events = await hear(bass, index);
    const first = events.filter((e) => e.onset < 1);
    expect(first.map((e) => e.s)).toEqual([sound, sound, sound]);
    expect(events.find((e) => e.track === "chords")?.onset).toBe(1);
    expect(line(events, "chords")).toEqual(line(plain, "chords"));
    const notes = (xs: HeadlessEvent[]) => line(xs, "bass").map(({ begin, end, midi }) => [begin, end, midi]);
    expect(notes(events)).toEqual(notes(plain));
  }
});

test("U09.L07 the four-bar demonstration is the complete chorus of the sixteen-bar arrangement", async () => {
  const loop = await hear(arrangement, 0);
  const song = await hear(arrangement, 1);
  const notes = (xs: HeadlessEvent[], start: number) =>
    xs
      .filter((e) => e.onset >= start && e.onset < start + 4)
      .map(({ onset, track, value }) => JSON.stringify([onset - start, track, value]))
      .sort();
  expect(notes(song, 8)).toEqual(notes(loop, 0));
  expect(notes(song, 0).length).toBeLessThan(notes(loop, 0).length);
});

test("U12.L02 only the inner seventh descends, including on the repeat", async () => {
  const a = await hear(innerVoice, 0);
  const b = await hear(innerVoice, 1);
  for (let bar = 0; bar < 4; bar++) {
    const chord = stack(a, bar);
    expect(chord).toHaveLength(4);
    expect(stack(b, bar)).toEqual(chord.map((m, i) => (i === 2 ? m - 1 : m)));
  }
});

test("U14.L06 the reversed line can be recognised by timing alone in mono", async () => {
  const ex = modes.steps[5]?.exercise;
  if (ex?.kind !== "run-investigate") throw new Error(modes.id);
  const { events } = await evaluate(ex.code.starter, 2);
  const guitar = events.filter((e) => e.track === "gtr" && e.onset < 1);
  const eighth = (slot: number) =>
    guitar.filter((e) => e.onset === slot / 8).map((e) => [e.value.pan, e.note]);
  expect(eighth(0)).toEqual([[0, "D4"]]);
  expect(eighth(7)).toEqual([[1, "D4"]]);
});
