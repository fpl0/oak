// Judge the music that Strudel actually emits. Chord names alone cannot tell us whether a
// supposed inner voice moved, a bass was doubled, or one recording stopped earlier than another.
import { expect, test } from "bun:test";
import type { Exercise, IdentifyEx, LessonDef } from "@oak/content-kit";
import { evalHeadless, type HeadlessEvent } from "@oak/grader/testing";
import U1101 from "../core/U11/L01/lesson.ts";
import U1103 from "../core/U11/L03/lesson.ts";
import U1104 from "../core/U11/L04/lesson.ts";
import U1201 from "../core/U12/L01/lesson.ts";
import U1202 from "../core/U12/L02/lesson.ts";
import U1203 from "../core/U12/L03/lesson.ts";
import U1404 from "../core/U14/L04/lesson.ts";
import U1601 from "../core/U16/L01/lesson.ts";
import U1602 from "../core/U16/L02/lesson.ts";
import U1603 from "../core/U16/L03/lesson.ts";
import U1604 from "../core/U16/L04/lesson.ts";
import U1703 from "../core/U17/L03/lesson.ts";

function exercise(lesson: LessonDef, step: string): Exercise {
  const ex = lesson.steps.find((s) => s.id === step)?.exercise;
  if (!ex) throw Error(`${lesson.id} ${step}`);
  return ex;
}

type Clip = { code: string; bars: number };
type Sound = Awaited<ReturnType<typeof evalHeadless>>;

// Strip only the note. Compare every attack and release as well as sound, level and distortion.
function signature(r: Sound) {
  return [r.cps, r.events.map((e) => [e.track, e.begin, e.end, e.s, e.value.gain, e.value.distort])];
}
function notes(events: HeadlessEvent[], track = "chords", bar?: number) {
  return events.flatMap((e) =>
    e.track === track && e.midi !== null && (bar === undefined || Math.floor(e.onset) === bar)
      ? [e.midi]
      : [],
  );
}
function chord(r: Sound, bar: number) {
  return notes(r.events, "chords", bar).sort((a, b) => a - b);
}
async function play(clip: Clip) {
  const r = await evalHeadless(clip.code, clip.bars);
  expect(r.events.length).toBeGreaterThan(0);
  expect(Math.max(...r.events.map((e) => e.onset))).toBeGreaterThanOrEqual(clip.bars - 1);
  return r;
}
async function pair(lesson: LessonDef) {
  const ex = exercise(lesson, "S1");
  if (ex.kind !== "listen" || ex.items.length !== 2 || !ex.items[0] || !ex.items[1]) throw Error(lesson.id);
  const a = await play(ex.items[0]),
    b = await play(ex.items[1]);
  expect(ex.items[0].bars).toBe(ex.items[1].bars);
  expect(signature(a)).toEqual(signature(b));
  return [a, b] as const;
}
async function series(lesson: LessonDef, step: string) {
  const ex = exercise(lesson, step);
  if (ex.kind !== "all") throw Error(lesson.id);
  const clips: { part: IdentifyEx; r: Sound }[] = [];
  for (const part of ex.parts) {
    if (part.kind !== "identify" || part.stimulus.src !== "code" || part.stimulus.showCode)
      throw Error(part.id);
    const r = await play(part.stimulus);
    if (clips[0]) expect(signature(r)).toEqual(signature(clips[0].r));
    clips.push({ part, r });
  }
  return clips;
}

test("G major pentatonic can be found on the keyboard from the two bars alone", async () => {
  const ex = exercise(U1101, "S6");
  if (ex.kind !== "fact" || ex.stimulus?.src !== "code") throw Error("missing G phrase");
  const { events } = await play(ex.stimulus);
  expect([...new Set(notes(events, "mel"))].sort((a, b) => a - b)).toEqual([55, 57, 59, 62, 64]);
  expect(new Set(notes(events, "bass").map((n) => n % 12))).toEqual(new Set([7]));
});

test("blues colour survives equal guitar settings, eight attacks and the same descending contour", async () => {
  const [sweet, blue] = await pair(U1103);
  expect(notes(sweet.events, "chords")).toEqual(notes(blue.events, "chords"));
  expect(notes(sweet.events, "gtr").slice(0, 3)).toEqual([60, 62, 64]);
  expect(notes(blue.events, "gtr").slice(0, 3)).toEqual([60, 63, 65]);
  const descents = new Set<string>();
  for (const { part, r } of await series(U1103, "S5")) {
    const pitches = notes(r.events, "mel");
    expect(pitches).toHaveLength(8);
    const scale = pitches.includes(64)
      ? "major pentatonic"
      : pitches.includes(66)
        ? "blues"
        : "minor pentatonic";
    expect(part.correct.choice).toEqual([scale]);
    if (pitches[0] === 70)
      descents.add(
        pitches
          .slice(1)
          .map((v, i) => Math.sign(v - Number(pitches[i])))
          .join(),
      );
  }
  expect(descents.size).toBe(1);
});

test("seventh comparisons keep the rhythm, bass, tune and lower triad voices constant", async () => {
  for (const [lesson, moves] of [
    [U1104, [-2, -2, -2, -2]],
    [U1201, [-1, -2, -2, -2]],
    [U1202, [-1, -1, -1, -1]],
  ] as const) {
    const [a, b] = await pair(lesson);
    for (const track of ["bass", "gtr", "mel"])
      expect(notes(a.events, track)).toEqual(notes(b.events, track));
    for (const [bar, move] of moves.entries()) {
      const before = chord(a, bar),
        after = chord(b, bar);
      if (lesson === U1201) {
        const shared = before.filter((p) => after.includes(p));
        const added = after.filter((p) => !before.includes(p));
        const rootPc = Number(notes(a.events, "bass", bar)[0]) % 12;
        expect(shared).toHaveLength(3);
        expect(added).toHaveLength(1);
        expect(Number(added[0]) % 12).toBe((rootPc + 12 + move) % 12);
        const minMel = Math.min(...notes(a.events, "mel", bar));
        expect(Math.max(...before)).toBeLessThanOrEqual(minMel);
        expect(Math.max(...after)).toBeLessThanOrEqual(minMel);
      } else {
        const delta = before.map((p, i) => Number(after[i]) - p);
        expect(delta).toEqual(lesson === U1202 ? [0, 0, move, 0] : [0, 0, 0, move]);
      }
    }
  }
});

test("the prediction resolves by changing only the note the question names", async () => {
  for (const [lesson, removed, added] of [
    [U1104, [], [65]],
    [U1201, [60], [59]],
    [U1203, [66], [65]],
    [U1601, [69], [68]],
    [U1602, [53], [51]],
    [U1603, [60], [58]],
    [U1604, [60], [61]],
  ] as const) {
    const ex = exercise(lesson, "S2");
    if (ex.kind !== "predict") throw Error(lesson.id);
    const r = await play(ex);
    const before = chord(r, 0),
      after = chord(r, 1);
    expect(before.filter((n) => !after.includes(n))).toEqual([...removed]);
    expect(after.filter((n) => !before.includes(n))).toEqual([...added]);
  }
  const ex = exercise(U1202, "S2");
  if (ex.kind !== "predict") throw Error(U1202.id);
  const r = await play(ex);
  const before = chord(r, 0),
    after = chord(r, 1);
  const pcs = (xs: number[]) => [...new Set(xs.map((n) => n % 12))].sort((a, b) => a - b);
  const beforePcs = pcs(before),
    afterPcs = pcs(after);
  expect(beforePcs.filter((p) => !afterPcs.includes(p))).toEqual([11]);
  expect(afterPcs.filter((p) => !beforePcs.includes(p))).toEqual([10]);
  expect(before.filter((n) => !after.includes(n))).toEqual([59]);
  expect(after.filter((n) => !before.includes(n))).toEqual([58]);
  expect(before.filter((n) => after.includes(n))).toHaveLength(3);
  expect(before[0]).toBe(after[0]);
});

test("the four-note chord checks have the announced root on the bottom and interval on top", async () => {
  for (const lesson of [U1104, U1201])
    for (const { part, r } of await series(lesson, "S6")) {
      const attacks = notes(r.events);
      expect(attacks).toHaveLength(8);
      const first = attacks.slice(0, 4).sort((a, b) => a - b);
      expect(attacks.slice(4).sort((a, b) => a - b)).toEqual(first);
      const quality = part.correct.choice?.[0] ?? part.correct.qualities?.[0];
      const intervals = first.map((p) => p - Number(first[0]));
      expect(intervals).toEqual([
        0,
        quality === "m7" ? 3 : 4,
        7,
        quality === "triad" ? 12 : quality === "maj7" ? 11 : 10,
      ]);
    }
});

test("the fourth and seventh are both present in every modal phrase and decide the answer", async () => {
  for (const { part, r } of await series(U1404, "S6")) {
    const melody = notes(r.events, "mel");
    const mode = part.correct.choice?.[0];
    expect(melody.map((n) => n - Number(melody[0]))).toEqual([
      0,
      4,
      mode === "lydian" ? 6 : 5,
      7,
      mode === "mixolydian" ? 10 : 11,
      12,
    ]);
  }
});

test("the borrowed chord comparison differs in bar two, and each organ cadence has the promised top voice", async () => {
  const [a, b] = await pair(U1603);
  for (const i of [0, 2, 3])
    for (const track of ["chords", "bass", "mel"])
      expect(notes(a.events, track, i)).toEqual(notes(b.events, track, i));
  expect(notes(a.events, "mel", 1)).toEqual([67, 71, 67]);
  expect(notes(b.events, "mel", 1)).toEqual([67, 70, 67]);
  for (const { part, r } of await series(U1603, "S6")) {
    const top = (bar: number) => Math.max(...chord(r, bar));
    expect(chord(r, 0)).toEqual(chord(r, 2));
    const step = top(2) - top(1);
    expect(part.correct.choice).toEqual([step === 1 ? "authentic" : step === -1 ? "minor-plagal" : "plagal"]);
    expect([1, -1, -2]).toContain(step);
  }
});

test("key changes have matched attack patterns and confirm the final tonic with its own dominant", async () => {
  const ex = exercise(U1703, "S2");
  if (ex.kind !== "identify" || ex.answer.ui !== "choice") throw Error("missing home cards");
  const series5 = await series(U1703, "S5");
  const clips = series5.map(({ part, r }) => ({ id: part.correct.choice?.[0], r }));
  for (const card of ex.answer.options) {
    if (!card.audio || card.audioBars !== 8) throw Error(card.id);
    clips.push({ id: card.id, r: await play({ code: card.audio, bars: card.audioBars }) });
  }
  const pcSet = (r: Sound, bar: number) =>
    [...new Set(chord(r, bar).map((n) => n % 12))].sort((a, b) => a - b);
  for (const { id, r } of clips) {
    if (!clips[0]) throw Error("missing comparisons");
    expect(signature(r)).toEqual(signature(clips[0].r));
    const roots = notes(r.events, "bass").map((n) => n % 12);
    const home = id === "direct" ? 1 : id === "pivot" ? 9 : ex.correct.choice?.[0] === id ? 7 : 0;
    expect(roots.slice(-2)).toEqual([(home + 7) % 12, home]);
    expect(chord(r, 6)).toHaveLength(4);
    expect(chord(r, 7)).toHaveLength(4);
    expect(pcSet(r, 6)).toEqual([7, 11, 2, 5].map((n) => (n + home) % 12).sort((a, b) => a - b));
    expect(pcSet(r, 7)).toEqual(
      [0, id === "pivot" ? 3 : 4, 7].map((n) => (n + home) % 12).sort((a, b) => a - b),
    );
    expect(Number(notes(r.events, "mel").at(-1)) % 12).toBe(home);
    const bassByBar = Array.from({ length: 8 }, (_, bar) => notes(r.events, "bass", bar)[0] as number);
    for (let bar = 0; bar < 8; bar++) {
      expect(Math.min(...notes(r.events, "mel", bar))).toBeGreaterThan(Math.max(...chord(r, bar)));
      const voices = [bassByBar[bar] as number, ...chord(r, bar)];
      for (let i = 1; i < voices.length; i++) {
        const lo = voices[i - 1] as number;
        const d = (voices[i] as number) - lo;
        if (d > 0 && d <= 2) expect(lo).toBeGreaterThanOrEqual(52);
        if (d > 2 && d <= 4) expect(lo).toBeGreaterThanOrEqual(48);
        if (d > 4 && d <= 6) expect(lo).toBeGreaterThanOrEqual(46);
        if (d === 7) expect(lo).toBeGreaterThanOrEqual(40);
      }
      if (bar > 0) {
        const prev = [bassByBar[bar - 1] as number, ...chord(r, bar - 1)];
        for (let i = 0; i < prev.length; i++)
          for (let j = i + 1; j < prev.length; j++) {
            const m1 = (voices[i] as number) - (prev[i] as number);
            const m2 = (voices[j] as number) - (prev[j] as number);
            if (m1 === 0 || m2 === 0 || Math.sign(m1) !== Math.sign(m2)) continue;
            const i1 = Math.abs((prev[j] as number) - (prev[i] as number)) % 12;
            const i2 = Math.abs((voices[j] as number) - (voices[i] as number)) % 12;
            expect(i1 === 0 && i2 === 0).toBe(false);
            expect(i1 === 7 && i2 === 7).toBe(false);
          }
      }
    }
    if (id === "pivot") expect(roots.slice(3)).toEqual([2, 4, 9, 4, 9]);
    if (id === "direct") expect(roots[4]).toBe(1);
    if (id === "none") expect(roots.slice(4)).toEqual([2, 7, 7, 0]);
  }
});
