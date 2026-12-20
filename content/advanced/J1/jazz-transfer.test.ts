// Check the music a learner hears before seeing the chart, including the register of each bass move.
import { expect, test } from "bun:test";
import { join } from "node:path";
import type { LessonDef } from "@oak/content-kit";
import { evalHeadless } from "@oak/grader/testing";
import { unitSpecs } from "../../specs/index.ts";

const jazz = unitSpecs.filter((u) => /^J[1-5]$/.test(u.unit)).flatMap((u) => u.lessons);
const lesson = async (id: string): Promise<LessonDef> =>
  (await import(join(import.meta.dir, "..", id.replace(".", "/"), "lesson.ts"))).default;
async function exercise(id: string, step: number) {
  const e = (await lesson(id)).steps[step - 1]?.exercise;
  if (!e) throw Error(`${id} S${step}`);
  return e;
}

type Events = Awaited<ReturnType<typeof evalHeadless>>["events"];
const notes = (events: Events, track: string, onset?: number) =>
  events.flatMap((e) =>
    e.track === track && e.midi !== null && (onset === undefined || e.onset === onset) ? [e.midi] : [],
  );
const sound = (events: Events, skip?: string) =>
  events.filter((n) => n.track !== skip).map((n) => [n.track, n.begin, n.end, n.s, n.midi, n.value.gain]);
async function cards(id: string, step: number, correct: string) {
  const e = await exercise(id, step);
  if (e.kind !== "identify" || e.answer.ui !== "choice" || e.answer.layout !== "audio-cards")
    throw Error(e.id);
  expect(e.correct.choice).toEqual([correct]);
  const [a, b] = e.answer.options;
  if (!a?.audio || !b?.audio || !a.audioBars || !b.audioBars) throw Error(e.id);
  expect(a.audioBars).toEqual(b.audioBars);
  const x = (await evalHeadless(a.audio, a.audioBars)).events;
  const y = (await evalHeadless(b.audio, b.audioBars)).events;
  const attacks = (events: Events) => events.map((n) => [n.track, n.begin, n.end, n.s, n.value.gain]);
  expect(attacks(x)).toEqual(attacks(y));
  return [x, y] as const;
}

async function hook(id: string, i = 0) {
  const e = await exercise(id, 1);
  if (e.kind !== "listen") throw Error(e.id);
  const item = e.items[i];
  if (!item?.code || !item.bars) throw Error(e.id);
  return (await evalHeadless(item.code, item.bars)).events;
}

test("all 23 jazz openings support recall before the page, with the time in the lesson plan", async () => {
  expect(jazz).toHaveLength(23);
  const cues = new Set<string>();
  for (const plan of jazz) {
    const s = (await lesson(plan.id)).steps[0];
    const opening = plan.steps[0];
    if (!s || !opening) throw Error(plan.id);
    const e = s.exercise;
    if (e?.kind !== "listen" || !e.recallCue?.trim()) throw Error(plan.id);
    expect(Object.values(s.ui.panels).some(Boolean)).toBe(true);
    expect(s.minutes).toBe(opening.minutes);
    cues.add(e.recallCue);
  }
  expect(cues.size).toBe(jazz.length);
});

test("J1: both final strikes match in time, then the cards isolate E below the same held F", async () => {
  const chart = await hook("J1.L02");
  const plain = await hook("J1.L02", 1);
  expect(sound(chart, "chords")).toEqual(sound(plain, "chords"));
  const attacks = (events: Events) => [
    ...new Set(events.filter((e) => e.track === "chords").map((e) => e.onset)),
  ];
  expect(attacks(chart)).toEqual([0, 1, 2, 3, 3.5]);
  expect(attacks(plain)).toEqual(attacks(chart));
  const [a, b] = await cards("J1.L02", 4, "sus");
  expect(notes(a, "chords", 0)).toEqual([55, 58, 62, 65]);
  expect(notes(a, "chords", 1)).toEqual([55, 58, 60, 65]);
  expect(sound(a.map((e) => (e.midi === 60 ? { ...e, midi: 64 } : e)))).toEqual(sound(b));
});

test("J2: the two strikes of the natural or flat ninth are the only differences", async () => {
  const [a, b] = await cards("J2.L02", 3, "bent");
  expect(notes(a, "chords").filter((m) => m === 71)).toHaveLength(2);
  expect(notes(a, "chords", 1)).toEqual([55, 61, 64, 71]);
  expect(notes(a, "chords", 2)).toEqual([53, 60, 62, 69]);
  expect(sound(a.map((e) => (e.midi === 71 ? { ...e, midi: 70 } : e)))).toEqual(sound(b));
});

test("J3: every drop-2 lowers only the second-highest voice and leaves the bass and tune fixed", async () => {
  const a = await hook("J3.L02");
  const b = await hook("J3.L02", 1);
  expect(sound(a, "chords")).toEqual(sound(b, "chords"));
  for (const bar of [0, 1, 2, 3]) {
    const close = notes(a, "chords", bar);
    expect(close).toHaveLength(4);
    const dropped = close.splice(2, 1)[0];
    if (dropped === undefined) throw Error("missing second-highest voice");
    expect(notes(b, "chords", bar)).toEqual([dropped - 12, ...close]);
    expect(notes(b, "mel", bar)).toEqual(close.slice(-1));
  }
});

test("J4: the chart and the heard bridge agree, including the eight-bar rest and the final A ending", async () => {
  const a = await hook("J4.L03");
  const starts = Array.from({ length: 32 }, (_, bar) => notes(a, "mel", bar).length);
  expect(starts.flatMap((n, i) => (n ? [] : [i + 1]))).toEqual([17, 18, 19, 20, 21, 22, 23, 24]);
  expect([16, 18, 20, 22].map((bar) => notes(a, "bass", bar)[0])).toEqual([38, 43, 36, 41]);
  expect(notes(a, "bass", 31)).toEqual([46]);
  const plan = jazz.find((p) => p.id === "J4.L03");
  if (!plan) throw Error("J4.L03");
  const chart = (await evalHeadless(plan.hook.code, 32)).events;
  for (const track of ["mel", "bass", "chords"]) expect(notes(chart, track)).toEqual(notes(a, track));
});

test("J4: the printed Oak head matches all eight heard bars, then the band leaves room to sing it", async () => {
  const plan = jazz.find((p) => p.id === "J4.L04");
  if (!plan) throw Error("J4.L04");
  const a = await hook("J4.L04");
  const b = await hook("J4.L04", 1);
  expect(sound((await evalHeadless(plan.hook.code, 8)).events)).toEqual(sound(a));
  expect(sound(a, "mel")).toEqual(sound(b));
  expect(notes(a, "mel", 0)).toEqual([74]);
  expect(notes(a, "mel", 7.5)).toEqual([69]);
});

test("J4: the new page changes the opening and the ending over the same eight bars", async () => {
  const l = await lesson("J4.L04");
  const [listen, guide, read, chords, make] = l.steps;
  const earlier = guide?.exercise;
  const opening = read?.exercise;
  const compare = chords?.exercise;
  if (
    earlier?.kind !== "run-investigate" ||
    opening?.kind !== "code-modify" ||
    compare?.kind !== "code-modify" ||
    !make?.example?.code
  )
    throw Error(l.id);
  expect(earlier.code.starter).toBe(listen?.example?.code ?? "");
  const guided = (await evalHeadless(earlier.code.starter, 8)).events;
  const page = (await evalHeadless(make.example.code, 8)).events;
  expect(sound(guided, "mel")).toEqual(sound(page, "mel"));
  const phrase = (ev: Events, bar: number) =>
    sound(ev.filter((e) => e.track === "mel" && Math.floor(e.onset) === bar));
  const shared = Array.from({ length: 8 }, (_, i) => i).filter(
    (i) => JSON.stringify(phrase(guided, i)) === JSON.stringify(phrase(page, i)),
  );
  // Keep the guided reading a close enough relative to fail JC3's originality test as well.
  expect(shared).toEqual([1, 3, 7]);
  expect(notes(guided, "mel", 0.25)).toEqual([77]);
  expect(notes(page, "mel", 0.25)).toEqual([]);
  expect(notes(page, "mel", 0.5)).toEqual([70]);
  expect(opening.code.starter).not.toContain("changes");
  expect(compare.reference.bars).toBe(2);
  expect(compare.code.starter).not.toContain("Gm7");
  expect(compare.code.starter).not.toContain("Cm7");
  const solo = (await evalHeadless(opening.reference.solutions[0] ?? "", 2)).events;
  for (const bar of [0, 1]) expect(phrase(solo, bar)).toEqual(phrase(page, bar));
  const trio = (await evalHeadless(compare.reference.solutions[0] ?? "", 2)).events;
  for (const bar of [0, 1]) expect(phrase(trio, bar)).toEqual(phrase(solo, bar));
});

test("J5: the backdoor transfers a whole-step rise from B♭–C to C–D", async () => {
  const e = await exercise("J5.L02", 2);
  if (e.kind !== "predict") throw Error(e.id);
  const before = await hook("J5.L02", 1);
  const after = (await evalHeadless(e.code, e.bars)).events;
  expect(notes(before, "bass").slice(3, 5)).toEqual([34, 36]);
  expect(notes(after, "bass").slice(3, 5)).toEqual([36, 38]);
  expect(notes(after, "mel")).toEqual(notes(before, "mel").map((m) => m + 2));
  expect(e.correct).toEqual(["whole-step"]);
  expect(e.choices?.find((c) => c.id === "whole-step")?.label).toBe("C7");
});

test("J5: the aimed pair rises then falls, and equal attacks expose the passing bass pitch", async () => {
  const e = await exercise("J5.L03", 3);
  if (e.kind !== "run-investigate") throw Error(e.id);
  const cadence = (await evalHeadless(e.code.starter, 4)).events;
  expect(notes(cadence, "bass").slice(2, 5)).toEqual([40, 45, 38]);
  const [climb, step] = await cards("J5.L03", 5, "climb");
  expect(notes(climb, "bass").slice(2, 5)).toEqual([36, 37, 38]);
  expect(notes(step, "bass").slice(2, 5)).toEqual([36, 36, 38]);
  const [plain, passing] = await cards("J5.L04", 2, "climb");
  expect(notes(plain, "bass")).toEqual([36, 36, 38]);
  expect(notes(passing, "bass")).toEqual([36, 37, 38]);
  expect(notes(plain, "mel")).toEqual(notes(passing, "mel"));
});

test("J5: B3 against the melody’s C5 occurs in both versions, whether the bass starts on D♭ or G", async () => {
  const e = await exercise("J5.L04", 3);
  if (e.kind !== "run-investigate") throw Error(e.id);
  const events = (await evalHeadless(e.code.starter, 2)).events;
  expect(notes(events, "bass")).toEqual([37, 43, 37]);
  for (const onset of [0, 1, 1.5]) expect(notes(events, "chords", onset)).toContain(59);
  for (const onset of [0, 1]) expect(notes(events, "mel", onset)).toEqual([72]);
});
