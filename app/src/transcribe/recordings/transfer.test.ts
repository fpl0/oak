import { expect, test } from "bun:test";
import { type NEvent, R } from "@oak/content-kit";
import { METERS } from "@oak/theory";
import { normalizedCode } from "../../../../content/validate/harness.ts";
import { RECORDINGS, scoreOf } from "./catalog.ts";
import { checkPart, earClip, openingPair, partOf } from "./check.ts";

const start = (e: NEvent) => R.toNum(e.onset);
const duration = (e: NEvent) => R.toNum(e.clipDur ?? e.dur);

async function performance(id: string) {
  const song = RECORDINGS.find((r) => r.id === id);
  if (!song) throw Error(id);
  const { meter, bars } = song;
  const result = await normalizedCode(scoreOf(song), { bars: bars + 1, meter });
  if (!result.ok) throw Error(result.error);
  const eighths = METERS[meter].num;
  const tick = (e: NEvent) => Math.round(start(e) * eighths);
  const ticks = (e: NEvent) => Math.round(duration(e) * eighths);
  const events = result.n.all.filter((e) => start(e) < bars);
  for (const e of events) {
    expect(tick(e) / eighths).toBeCloseTo(start(e));
    expect(ticks(e) / eighths).toBeCloseTo(duration(e));
    expect((tick(e) % eighths) + ticks(e)).toBeLessThanOrEqual(eighths);
  }
  const phrase = (bar: number, span: number) =>
    result.n.all
      .filter((e) => start(e) >= bar && start(e) < bar + span)
      .map((e) => [tick(e) - bar * eighths, ticks(e), e.midi, e.s, e.gain]);
  expect(phrase(bars, 1)).toEqual(phrase(0, 1));
  const melody = partOf(events, "melody");
  const bass = partOf(events, "bass");
  return { song, events, melody, bass, tick, ticks, phrase };
}

test("Mica leaves one bass pulse silent while the piano keeps time", async () => {
  const { song, events, melody, bass, tick, ticks } = await performance("ear.mica");
  expect(bass.map((e) => e.midi)).toEqual([46, 45, 43, 41, 39, 38, 39, 41, 46]);
  expect(bass.map(tick)).toEqual([0, 3, 6, 9, 15, 18, 21, 24, 27]);
  expect(bass.map(ticks)).toEqual([3, 3, 3, 3, 3, 3, 3, 3, 6]);
  expect(melody.filter((e) => [0, 12, 24, 27, 33].includes(tick(e))).map((e) => [e.midi, ticks(e)])).toEqual([
    [74, 1],
    [67, 3],
    [72, 2],
    [70, 3],
    [70, 2],
  ]);
  const held = bass.map((e) => (tick(e) === 9 ? { ...e, dur: R.add(e.dur, [1, 3]) } : e));
  expect(checkPart(song, events, held, "bass", "starts").difference).toBeNull();
  expect(checkPart(song, events, held, "bass").difference).toMatchObject({ issue: "length", at: 1 });
});

test("Low Tide repeats its pickup and three bars before the horn answers the first ending", async () => {
  const { song, events, melody, bass, tick, ticks, phrase } = await performance("ear.low-tide");
  expect(phrase(0, 3)).toEqual(phrase(4, 3));
  expect(phrase(3, 1)).not.toEqual(phrase(7, 1));
  expect(melody.slice(0, 2).map(tick)).toEqual([2, 3]);
  for (const onset of [6, 30, 54, 78]) {
    const reattack = bass.find((e) => tick(e) === onset);
    const first = bass.find((e) => tick(e) === onset - 6);
    const lead = melody.find((e) => tick(e) === onset);
    if (!first || !reattack || !lead) throw Error(String(onset));
    expect(ticks(first)).toBe(6);
    expect(reattack.midi).toBe(first.midi);
    expect(lead.gain).toBeGreaterThan(reattack.gain);
  }
  const missed = bass.filter((e) => tick(e) !== 6);
  expect(checkPart(song, events, missed, "bass", "starts").difference?.at).toBe(0.5);
  const chord = (at: number) =>
    events
      .filter((e) => e.midi != null && tick(e) === at)
      .map((e) => Number(e.midi))
      .sort((a, b) => a - b);
  expect(chord(36)).toEqual([43, 53, 59, 71]);
  expect(chord(84)).toEqual(chord(36));
  expect(chord(90)).toEqual([36, 51, 55, 72]);
  expect(melody.slice(-2).map((e) => [e.midi, ticks(e)])).toEqual([
    [71, 1],
    [72, 5],
  ]);
});

test("find the first two pitches from the mix before counting, then recover the real rhythm", async () => {
  for (const piece of RECORDINGS) {
    const source = await normalizedCode(scoreOf(piece), { bars: piece.bars, meter: piece.meter });
    if (!source.ok) throw Error(source.error);
    const original = source.n.all;
    for (const voice of ["bass", "melody"] as const) {
      const current = partOf(original, voice).slice(0, 2);
      const even = current.map((e, i): NEvent => ({ ...e, onset: [i, 2], dur: [1, 2], clipDur: [1, 2] }));
      const attempt = (notes: NEvent[]) => checkPart(piece, original, notes, voice, "opening");
      expect(attempt(even).difference).toBeNull();
      const timing = checkPart(piece, original, current, voice, "firstStarts");
      expect(timing.difference).toBeNull();
      expect(timing.source).toHaveLength(2);
      const two = earClip(original, voice, 1, 1, 0, "compare", current, "firstStarts");
      const span = 1 + Math.floor(start(current[1] as NEvent));
      expect(two.bars).toBe(span * 2 + 1);
      expect(two.replyAt).toBe(span + 1);
      const clip = await normalizedCode(two.code, { bars: two.bars, meter: piece.meter });
      if (!clip.ok) throw Error(clip.error);
      expect(clip.n.all.map((e) => e.onset)).toEqual([
        ...current.map((e) => e.onset),
        ...current.map((e) => R.add(e.onset, [span + 1, 1])),
      ]);

      expect(checkPart(piece, original, original, voice, "firstStarts").mine).toHaveLength(2);
      expect(checkPart(piece, original, current.slice(0, 1), voice, "firstStarts").difference?.issue).toBe(
        "missing",
      );
      expect(checkPart(piece, original, current, voice, "starts").difference).not.toBeNull();
      expect(attempt(even.slice(0, 1)).difference?.issue).toBe("missing");
      expect(checkPart(piece, original, even, voice).difference).not.toBeNull();
      expect(() => attempt(even.map((n) => ({ ...n, onset: [0, 1] })))).toThrow("one pitch");
      for (const i of [0, 1]) {
        const edited = even.map((e, j) => (i === j ? { ...e, midi: Number(e.midi) + 12 } : e));
        const result = attempt(edited);
        expect(result.difference?.cue).toContain("octave");
        const pair = openingPair(result, voice, "opening", -2);
        if (!pair) throw Error(`${piece.title} · ${voice} note ${i + 1}`);
        expect(pair.first).toBe(i === 0);
        const played = await normalizedCode(pair.code, { bars: pair.bars, meter: pair.meter });
        if (!played.ok) throw Error(played.error);
        const heard = played.n.all.map((n) => Number(n.midi) + 2 - (voice === "bass" ? 12 : 0));
        expect(heard).toEqual([current[0]?.midi, current[i]?.midi, edited[0]?.midi, edited[i]?.midi]);
        expect(openingPair(result, voice, "jumps")).toBeNull();
      }
    }
  }
});
