// Listen through the authored clips. Use sounding events, independently of the mini-notation
// spelling and of any labels attached to the answer keys.
import { expect, test } from "bun:test";
import { drawExerciseParams, resolveExerciseParams } from "@oak/content-kit";
import { evalHeadless, type HeadlessEvent } from "@oak/grader/testing";
import { loadLessons } from "../lib/load.bun.ts";

const { lessons } = await loadLessons();
const advanced = lessons.map((l) => l.def).filter((l) => /^(A[12]|R[123])\.L/.test(l.id));
function exercise(id: string, step = 1) {
  const e = advanced.find((l) => l.id === id)?.steps.find((s) => s.id === `S${step}`)?.exercise;
  if (!e) throw new Error(`${id} S${step}`);
  return e;
}
type Events = HeadlessEvent[];
const line = (events: Events, track: string) => events.filter((e) => e.track === track);
const rhythm = (events: Events, track: string) => line(events, track).map((e) => e.onset);
const pitches = (events: Events, track: string) => line(events, track).map((e) => e.midi);
const attacks = (events: Events) => events.map((e) => [e.track, e.begin, e.end, e.midi]);
const values = (events: Events, track: string) => line(events, track).map((e) => e.value);
const inBar = (events: Events, bar: number) => events.filter((e) => Math.floor(e.onset) === bar);
const bars = [0, 1, 2, 3];

async function clip({ code, bars }: { code?: string | undefined; bars?: number | undefined }) {
  if (!code || !bars) throw new Error("Missing audio or length");
  return (await evalHeadless(code, bars)).events;
}
function listen(id: string, i = 0, step = 1) {
  const e = exercise(id, step);
  if (e.kind !== "listen" || !e.items[i]) throw new Error(id);
  return clip(e.items[i]);
}
function hidden(id: string, step: number) {
  const e = exercise(id, step);
  if ((e.kind !== "identify" && e.kind !== "dictation") || e.stimulus.src !== "code" || e.stimulus.showCode)
    throw new Error(id);
  return clip(e.stimulus);
}
function slots(events: Events, track: string, bar: number, n: number) {
  return [...new Set(rhythm(inBar(events, bar), track).map((x) => Math.round((x - bar) * n)))];
}

test("every rhythm and production listen either asks for recall before the code or keeps it hidden", () => {
  expect(advanced).toHaveLength(32);
  const hidden: string[] = [];
  for (const lesson of advanced) {
    for (const step of lesson.steps) {
      if (step.exercise?.kind !== "listen") continue;
      const key = `${lesson.id}.${step.id}`;
      if (!Object.values(step.ui.panels).some(Boolean)) hidden.push(key);
      else expect([key, Boolean(step.exercise.recallCue?.trim())]).toEqual([key, true]);
    }
  }
  expect(hidden).toEqual(["R3.L05.S1"]);
});

test("metric weight cannot be solved by counting attacks, and the keyed version anticipates an absent strong beat", async () => {
  const e = exercise("R1.L01", 6);
  if (e.kind !== "all") throw Error(e.id);
  for (const [i, p] of e.parts.entries()) {
    if (p.kind !== "identify" || p.stimulus.src !== "code") throw Error(p.id);
    const ev = await clip(p.stimulus);
    const beats = rhythm(ev, "bass").map((x) => x * 16);
    const halves = [beats.filter((x) => x < 32), beats.filter((x) => x >= 32).map((x) => x - 32)];
    expect(halves[0]?.length).toEqual(halves[1]?.length);
    // A pickup to a missing beat 1, or to beat 3. Every comparison has exactly one such half.
    const pulls = halves.map((xs) =>
      i === 0
        ? xs.includes(15) && !xs.includes(16)
        : [8, 24].every((t) => !xs.includes(t) && (xs.includes(t - 1) || xs.includes(t - 2))),
    );
    expect(pulls.filter(Boolean)).toHaveLength(1);
    expect(p.correct).toEqual({ choice: [pulls[0] ? "first" : "second"] });
  }
});

test("swing retakes rotate the correct ratio even on the final sixteenths, always at 88 BPM", async () => {
  const e = exercise("R1.L02", 4);
  if (e.kind !== "all") throw Error(e.id);
  const signatures = new Set<string>(),
    last = new Set<string>();
  for (const series of [0, 1, 2]) {
    const set = resolveExerciseParams(e, drawExerciseParams(e, `R1.L02/${e.id}`, series));
    for (const [i, p] of set.parts.entries()) {
      if (p.kind !== "identify" || p.stimulus.src !== "code") throw Error(p.id);
      const { events, cps } = await evalHeadless(p.stimulus.code, p.stimulus.bars);
      expect(cps).toBeCloseTo(88 / 240, 6);
      signatures.add(JSON.stringify(events.map((n) => [n.begin, n.midi, n.s])));
      const hats = rhythm(events, "hats"),
        subdivision = i === 3 ? 16 : 8;
      expect(hats).toHaveLength(subdivision * 4);
      const ratio = (hats[1] ?? 0) / ((hats[2] ?? 0) - (hats[1] ?? 0));
      const answer = ratio < 1.75 ? "light" : ratio < 2.5 ? "triplet" : "hard";
      expect(p.correct).toEqual({ choice: [answer] });
      if (i === 3) last.add(answer);
      for (let j = 0; j < hats.length; j += 2) {
        expect(hats[j]).toBeCloseTo(j / subdivision, 6);
        expect((hats[j + 1] ?? 0) - (hats[j] ?? 0)).toBeCloseTo((2 * ratio) / (ratio + 1) / subdivision, 6);
      }
    }
  }
  expect(signatures.size).toBe(12);
  expect(last.size).toBe(3);
});

test("the 26 ms comparison repeats the pulse and moves only the snare", async () => {
  const ev = await hidden("R1.L05", 5);
  for (const track of ["snare", "kick", "hats"]) {
    const times = rhythm(ev, track);
    for (let i = 0; i < times.length / 2; i++)
      expect((((times[i + times.length / 2] ?? 0) - (times[i] ?? 0) - 2) * 240000) / 92).toBeCloseTo(
        track === "snare" ? 26.087 : 0,
        2,
      );
  }
});

test("linear drums hand every slot to one player and keep the original kick", async () => {
  const stacked = await listen("R1.L06"),
    linear = await listen("R1.L06", 1);
  expect(rhythm(stacked, "kick")).toEqual(rhythm(linear, "kick"));
  for (const b of [0, 1]) {
    const kit = inBar(linear, b).filter((n) => n.track !== "bass");
    expect(kit.map((e) => Math.round((e.onset - b) * 16))).toEqual(Array.from({ length: 16 }, (_, i) => i));
  }
});

test("5/4, 7/8 and 6/8 keep equal subdivisions under unequal or changing accents", async () => {
  expect(slots(await listen("R2.L01"), "kick", 0, 5)).toEqual([0, 3]);
  expect(slots(await listen("R2.L01", 1), "kick", 0, 5)).toEqual([0, 2]);
  const seven = await listen("R2.L02", 1);
  expect(slots(seven, "bass", 0, 7)).toEqual([0, 2, 4]);
  expect(slots(seven, "keys", 0, 7)).toEqual([0, 2, 4, 6]);
  const six = await listen("R2.L03", 1);
  for (const b of bars) {
    expect(slots(six, "drums", b, 6)).toEqual([0, 3]);
    expect(slots(six, "chords", b, 6)).toEqual(b % 2 === 0 ? [0, 3] : [0, 2, 4]);
  }
});

test("9/8 changes accents after one bar without moving the eighths", async () => {
  const e = exercise("R2.L02", 3);
  if (e.kind !== "run-investigate") throw Error(e.id);
  const loopBars = advanced.find((l) => l.id === "R2.L02")?.steps.find((s) => s.exercise === e)?.ui.loopBars;
  expect(loopBars).toBe(2);
  const { events, cps } = await evalHeadless(e.code.starter, loopBars ?? 1);
  expect(cps).toBeCloseTo(80 / 3 / 60, 8);
  for (const b of [0, 1]) {
    expect(slots(events, "hats", b, 9)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
    for (const part of ["drums", "bass"])
      expect(slots(events, part, b, 9)).toEqual(b === 0 ? [0, 2, 4, 6] : [0, 3, 6]);
  }
});

test("six equal slots fit the two-hand cue, and a three-beat cycle returns to 1 after three bars", async () => {
  const threeTwo = await listen("R2.L04", 2);
  expect(slots(threeTwo, "kick", 0, 6)).toEqual([0, 3]);
  expect(slots(threeTwo, "perc", 0, 6)).toEqual([0, 2, 4]);
  const drift = await listen("R2.L05", 1);
  expect(rhythm(drift, "kick")).toEqual([0, 0.75, 1.5, 2.25, 3, 3.75, 4.5, 5.25]);
  expect(rhythm(drift, "snare")).toEqual(rhythm(await listen("R2.L05"), "snare"));
});

test("the four clave clips test both directions without and with a backbeat", async () => {
  const e = exercise("R3.L02", 6);
  if (e.kind !== "all") throw Error(e.id);
  for (const [i, p] of e.parts.entries()) {
    if (p.kind !== "identify" || p.stimulus.src !== "code") throw Error(p.id);
    const ev = await clip(p.stimulus);
    expect(line(ev, "snare")).toHaveLength(i < 2 ? 0 : 4);
    const sizes = [0, 1].map((b) => slots(ev, "perc", b, 8).length).join("-");
    expect(p.correct).toEqual({ choice: [`son ${sizes}`] });
  }
});

test("fresh rhythm lab takes require a new clave reading and a new second bar on the same bass pitches", async () => {
  const intro = await listen("R3.L05"),
    e = exercise("R3.L05", 2);
  if (e.kind !== "all") throw Error(e.id);
  const p = e.parts[0];
  if (p?.kind !== "identify" || p.stimulus.src !== "code" || p.stimulus.showCode) throw Error(e.id);
  const ev = await clip(p.stimulus);
  expect(p.correct).toEqual({ choice: ["son 2-3"] });
  for (const b of [0, 1]) expect(slots(ev, "perc", b, 8)).toEqual(slots(intro, "perc", 1 - b, 8));
  const bass = await hidden("R3.L05", 3);
  expect(pitches(bass, "bass")).toEqual(pitches(intro, "bass").slice(0, 4));
  expect(rhythm(bass, "bass")).toEqual([3 / 8, 3 / 4, 1 + 1 / 4, 1 + 3 / 4]);
  expect(rhythm(bass, "bass")).not.toEqual(rhythm(intro, "bass").slice(0, 4));
  expect(line(bass, "hats")).toHaveLength(16);
});

for (const [id, first, second] of [
  ["A1.L01", "bass", "mel"],
  ["A1.L02", "bass", "mel"],
  ["A1.L03", "bass", "mel"],
  ["A1.L04", "snare", "mel"],
  ["A1.L05", "bass", "hats"],
  ["A1.L06", "mel", "pad"],
  ["A1.L07", "mel", "pad"],
] as const)
  test(`${id} changes one audible part per step over identical notes and durations`, async () => {
    const original = await listen(id),
      middle = await listen(id, 1),
      final = await listen(id, 2);
    expect(attacks(middle)).toEqual(attacks(original));
    expect(attacks(final)).toEqual(attacks(original));
    for (const t of new Set(original.map((n) => n.track))) {
      if (t === first) expect(values(middle, t)).not.toEqual(values(original, t));
      else expect(values(middle, t)).toEqual(values(original, t));
      if (t === second) expect(values(final, t)).not.toEqual(values(middle, t));
      else expect(values(final, t)).toEqual(values(middle, t));
    }
  });

test("filtering stays on the same waves and envelope listening stays on the same filters at the same gain", async () => {
  for (const id of ["A1.L02", "A1.L03"]) {
    const a = await listen(id),
      b = await listen(id, 2);
    const locks = (ev: Events) => ev.map((n) => [n.s, n.value.gain, id === "A1.L03" ? n.value.cutoff : null]);
    expect(locks(a)).toEqual(locks(b));
  }
});

test("a fresh register exercise repeats its four-bar tune three octaves lower, with a fixed accompaniment", async () => {
  const ev = await hidden("A2.L01", 6);
  for (const t of ["mel", "bass", "chords"]) {
    const first = line(ev, t).filter((n) => n.onset < 4);
    const second = line(ev, t).filter((n) => n.onset >= 4);
    expect(first.length).toBeGreaterThan(0);
    expect(second.map((n) => [n.onset, n.midi])).toEqual(
      first.map((n) => [n.onset + 4, Number(n.midi) - (t === "mel" ? 36 : 0)]),
    );
  }
});

test("chorus density and call and response stay audible without referring to the roll", async () => {
  const thick = await listen("A2.L02");
  for (const b of bars) {
    expect(pitches(inBar(thick, b), "mel")).toEqual(pitches(inBar(thick, b + 4), "mel"));
    expect(line(inBar(thick, b + 4), "bass")).toHaveLength(8);
    expect(line(inBar(thick, b), "bass")).toHaveLength(1);
    expect(line(inBar(thick, b), "pad")).toHaveLength(0);
  }
  const answer = await listen("A2.L03");
  expect(slots(answer, "mel", 3, 4)).toEqual([0, 2]);
  expect(slots(answer, "vox", 3, 4)).toEqual([1, 3]);
});

test("sample reordering supplies the original break followed by the altered bar", async () => {
  const ev = await hidden("A2.L04", 5);
  expect(values(ev, "drums").map((v) => v.begin)).toEqual([0, 0.25, 0.5, 0.75, 0, 0.5, 0.25, 0.75]);
});

test("the compression comparison sounds on all four beats and compares equal pitches before and after the compressor", async () => {
  const e = exercise("A2.L05", 5);
  if (e.kind !== "identify" || e.answer.ui !== "choice") throw Error(e.id);
  let before: Events = [];
  for (const opt of e.answer.options) {
    const ev = await clip({ code: opt.audio, bars: opt.audioBars });
    expect(ev).toHaveLength(16);
    for (const b of bars) {
      const pitchesInBar = pitches(inBar(ev, b), "mel");
      expect(pitchesInBar[0]).toBe(pitchesInBar[1]);
      expect(pitchesInBar[2]).toBe(pitchesInBar[3]);
      expect(values(inBar(ev, b), "mel").map((v) => v.gain)).toEqual([0.9, 0.3, 0.9, 0.3]);
    }
    if (opt.id === "raw") {
      before = ev;
      expect(ev.some((n) => n.value.compressor !== undefined)).toBeFalse();
    } else {
      expect(attacks(ev)).toEqual(attacks(before));
      expect(ev.every((n) => n.value.compressor === -20 && n.value.compressorRatio === 4)).toBeTrue();
    }
  }
});

test("the level check raises only the bass while the other parts repeat untouched", async () => {
  const ev = await hidden("A2.L05", 6);
  const first = ev.filter((n) => n.onset < 4),
    second = ev.filter((n) => n.onset >= 4);
  expect(values(first, "bass").map((v) => v.gain)).toEqual([0.15, 0.15, 0.15, 0.15]);
  expect(values(second, "bass").map((v) => v.gain)).toEqual([0.9, 0.9, 0.9, 0.9]);
  for (const t of ["chords", "pad", "mel"]) expect(values(first, t)).toEqual(values(second, t));
});

test("the house example adds only low A under a C E G B pad", async () => {
  const a = await listen("A2.L06", 0, 7),
    b = await listen("A2.L06", 1, 7);
  expect(attacks(b.filter((n) => n.track !== "bass"))).toEqual(attacks(a));
  expect(pitches(inBar(a, 0), "pad")).toEqual([60, 64, 67, 71]);
  expect(pitches(b, "bass")).toEqual([33, 33]);
});

test("hocket splits exactly one 32-note phrase into two alternating voices", async () => {
  const one = await listen("A2.L07"),
    two = await listen("A2.L07", 1);
  expect(one.map((n) => [n.midi, n.onset])).toEqual(two.map((n) => [n.midi, n.onset]));
  expect(two.map((n) => n.track)).toEqual(
    Array.from({ length: 32 }, (_, i) => (i % 2 === 0 ? "mel" : "vox")),
  );
});

test("the fullest section comes back in the third four-bar block and the drum break leaves beat 1 available", async () => {
  const peak = await listen("A2.L08"),
    song = await listen("A2.L08", 1);
  expect(peak.map((n) => [n.track, n.onset, n.midi])).toEqual(
    song.filter((n) => n.onset >= 8 && n.onset < 12).map((n) => [n.track, n.onset - 8, n.midi]),
  );
  const gap = await listen("A2.L09", 1),
    across = await listen("A2.L09", 2);
  const drumAttacks = (ev: Events) =>
    ev.filter((e) => ["snare", "kick", "hats", "perc"].includes(e.track) && e.onset >= 4);
  expect(drumAttacks(gap)[0]?.onset).toBe(4.25);
  expect(drumAttacks(across)[0]?.onset).toBe(4);
  expect(inBar(gap, 4).some((n) => n.track === "bass" && n.onset === 4)).toBeTrue();
});
