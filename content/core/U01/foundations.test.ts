// The learner has to hear a specific change. Check the actual Strudel attacks and pitches,
// including plausible shortcuts such as counting notes instead of listening to the ending.
import { expect, test } from "bun:test";
import type { LessonDef } from "@oak/content-kit";
import { evalHeadless, type HeadlessEvent } from "@oak/grader/testing";
import U0205 from "../U02/L05/lesson.ts";
import U0208 from "../U02/L08/lesson.ts";
import U0301 from "../U03/L01/lesson.ts";
import U0508 from "../U05/L08/lesson.ts";
import U0104 from "./L04/lesson.ts";
import U0106 from "./L06/lesson.ts";
import U0108 from "./L08/lesson.ts";
import U0109 from "./L09/lesson.ts";

function exercise(lesson: LessonDef, step: number) {
  const e = lesson.steps.find((x) => x.id === `S${step}`)?.exercise;
  if (!e) throw Error(lesson.id);
  return e;
}
function listen(lesson: LessonDef, index = 0, step = 1) {
  const e = exercise(lesson, step);
  if (e.kind !== "listen" || !e.items[index]) throw Error(lesson.id);
  return e.items[index].code;
}
function card(lesson: LessonDef, step: number, index: number) {
  const e = exercise(lesson, step);
  if (e.kind !== "identify" || e.answer.ui !== "choice") throw Error(lesson.id);
  const audio = e.answer.options[index]?.audio;
  if (!audio) throw Error(lesson.id);
  return audio;
}
function grid(events: HeadlessEvent[]) {
  return events.map((e) => [e.onset, e.track, e.s, e.midi]);
}
const other = (e: HeadlessEvent) => e.track !== "hats";
const hats = (events: HeadlessEvent[]) => events.filter((e) => !other(e)).map((e) => e.onset);
async function isolatedHats(left: string, right: string) {
  const a = await evalHeadless(left, 2);
  const b = await evalHeadless(right, 2);
  expect(a.cps).toBe(b.cps);
  expect(grid(a.events.filter(other))).toEqual(grid(b.events.filter(other)));
  return { a: hats(a.events), b: hats(b.events) };
}

test("U01.L04 counts pairs on a fresh groove. U01.L06 keeps all the drums steady as the hats double again", async () => {
  const quarters = await isolatedHats(card(U0104, 2, 1), card(U0104, 2, 0));
  const eighths = await isolatedHats(listen(U0106), listen(U0106, 1));
  for (const [grid, beats] of [
    [quarters, 8],
    [eighths, 16],
  ] as const) {
    expect(grid.a).toHaveLength(beats);
    expect(grid.b).toHaveLength(2 * beats);
    expect(grid.b.filter((_, i) => !(i % 2))).toEqual(grid.a);
  }
});
test("U01.L08 quarters stay at 108 while the kick changes from every three beats to every two", async () => {
  for (const [step, count] of [
    [1, 3],
    [4, 2],
  ] as const) {
    const { cps, events } = await evalHeadless(listen(U0108, 0, step), 2);
    expect(cps * count * 60).toBeCloseTo(108);
    expect(events.filter((e) => e.s === "bd").map((e) => e.begin)).toEqual(["0", "1"]);
  }
});
test("U01.L09 only offbeat hats shift, including the final one before the loop", async () => {
  const { a, b } = await isolatedHats(card(U0109, 5, 0), card(U0109, 5, 1));
  expect(a).toHaveLength(16);
  expect(b).toHaveLength(16);
  for (const [i, v] of b.entries()) expect(v).toBeCloseTo(Number(a[i]) + (i % 2) / 24);
});

test("U02.L05 every retake keeps the arch. Only a transposition keeps every half-step distance", async () => {
  const e = exercise(U0205, 6);
  if (e.kind !== "all") throw Error(e.id);
  const clips = e.parts.map((p) => {
    if (p.kind !== "identify" || p.stimulus.src !== "code") throw Error(p.id);
    return { partId: p.id, code: p.stimulus.code };
  });
  const sets = [clips, ...(e.listeningRetakes ?? []).map((r) => r.clips)];
  expect(sets).toHaveLength(3);
  for (const set of sets) {
    expect(set).toHaveLength(3);
    for (const clip of set) {
      const part = e.parts.find((p) => p.id === clip.partId);
      if (part?.kind !== "identify") throw Error(clip.partId);
      const notes = (await evalHeadless(clip.code, 2)).events.map((e) => Number(e.midi));
      expect(notes).toHaveLength(8);
      const changes = notes.slice(4).map((m, i) => m - Number(notes[i]));
      expect(changes.every((x) => x > 0)).toBe(true);
      expect(new Set(changes).size === 1).toBe(part.correct.choice?.[0] === "moved");
      expect(notes.map((x, i) => Math.sign(x - Number(notes[i - 1]))).slice(5)).toEqual([1, 1, -1]);
    }
  }
});
test("U02.L08 repeats three bars before E D D becomes D C C", async () => {
  const a = (await evalHeadless(listen(U0208), 4)).events;
  const b = (await evalHeadless(listen(U0208, 1), 4)).events;
  expect(grid(a.slice(0, 12))).toEqual(grid(b.slice(0, 12)));
  expect(a.slice(12).map((e) => e.midi)).toEqual([64, 62, 62]);
  expect(b.slice(12).map((e) => e.midi)).toEqual([62, 60, 60]);
  expect(a.map((e) => e.begin)).toEqual(b.map((e) => e.begin));
});

test("U03.L01 count and contour cannot give away the tonic", async () => {
  const a = (await evalHeadless(card(U0301, 2, 0), 1)).events;
  const b = (await evalHeadless(card(U0301, 2, 1), 1)).events;
  expect(grid(a.slice(0, 7))).toEqual(grid(b.slice(0, 7)));
  expect(a.map((e) => e.begin)).toEqual(b.map((e) => e.begin));
  expect(a.slice(6).map((e) => e.midi)).toEqual([69, 72]);
  expect(b.slice(6).map((e) => e.midi)).toEqual([69, 71]);
});

test("U05.L08 a higher anchor can alter just one chord. Compare the highest sounding notes", async () => {
  const e = exercise(U0508, 6);
  if (e.kind !== "code-modify" || !e.reference.solutions[0]) throw Error(e.id);
  const top = async (anchor: string) => {
    const code = e.reference.solutions[0]?.replace('.anchor("g5")', anchor);
    if (!code) throw Error(e.id);
    const events = (await evalHeadless(code, 4)).events.filter((e) => e.track === "chords");
    return [0, 1, 2, 3].map((b) =>
      Math.max(...events.filter((e) => e.onset === b).map((e) => Number(e.midi))),
    );
  };
  expect(await top("")).toEqual([72, 72, 71, 72]);
  expect(await top('.anchor("d5")')).toEqual([72, 72, 74, 72]);
  expect(await top('.anchor("g5")')).toEqual([79, 77, 79, 79]);
});
