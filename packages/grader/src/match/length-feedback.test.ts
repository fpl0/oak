import { expect, test } from "bun:test";
import type { Matcher } from "@oak/content-kit";
import { rat } from "@oak/content-kit";
import { strudel } from "../analyze/__support__/fixtures.ts";
import { renderFeedback } from "../feedback/catalog.ts";
import { runMatcher } from "./index.ts";
import { type MelodyMatcher, melodyMatch } from "./melody.ts";
import type { RhythmMatcher } from "./rhythm.ts";

const ctx = { meter: "4/4", key: { tonic: "D", mode: "minor" }, transcription: true } as const;
const melody: MelodyMatcher = {
  m: "melody",
  pitch: "absolute",
  wPitch: 0.6,
  wRhythm: 0.4,
  rhythmTol: rat(0),
  durations: true,
};
const rhythm: RhythmMatcher = {
  m: "rhythm",
  tol: rat(0),
  perRole: true,
  displacementCredit: 0.5,
  durations: true,
};

test("the overlay marks a short note even when all attacks are correct", async () => {
  const original = await strudel('mel: note("a4 f4@2 d4")');
  const early = await strudel('mel: note("a4 f4 ~ d4")');
  for (const comparison of [melody, rhythm]) {
    const result = runMatcher(comparison, original, early, ctx);
    expect(result.diagnostics.map((d) => d.id)).toContain("rhythm.duration");
    expect(result.overlay?.answer.map((a) => a.ok)).toEqual([true, false, true]);
    expect(result.overlay?.missing).toEqual([]);
    const ignore = runMatcher({ ...comparison, durations: false }, original, early, ctx);
    expect(ignore.score).toBe(1);
    expect(ignore.overlay?.answer.every((a) => a.ok)).toBe(true);
  }
});

test("a missing hold precedes a later pitch slip in transcription feedback", async () => {
  const original = await strudel('mel: note("a4 f4@2 d4")');
  const answer = await strudel('mel: note("a4 f4 ~ e4")');
  const result = melodyMatch(original, answer, melody, ctx);
  const first = result.diagnostics.find((d) => d.id === "melody.first-difference");
  expect(first?.where?.beat).toBe(2);
  expect(first && renderFeedback(first)).toMatch(/a beat.*2 beats/);
  expect(result.diagnostics.map((d) => d.id)).not.toContain("melody.pitch-only");
  expect(result.overlay?.answer.map((a) => a.ok)).toEqual([true, false, false]);
});

test("combined checks give the same edit marks in either order", async () => {
  const original = await strudel('mel: note("a4 f4@2 d4")');
  const answer = await strudel('mel: note("a4 f4 ~ e4")');
  const pitches: Matcher = { ...melody, durations: false };
  for (const ofChecks of [
    [rhythm, pitches],
    [pitches, rhythm],
  ]) {
    const result = runMatcher({ m: "all", of: ofChecks }, original, answer, ctx);
    expect(result.overlay?.answer.map((a) => a.ok)).toEqual([true, false, false]);
    expect(result.overlay?.missing).toHaveLength(1);
  }
  const gap = await strudel('mel: note("a4 ~ ~ d4")');
  const both = runMatcher({ m: "all", of: [rhythm, pitches] }, original, gap, ctx);
  expect(both.overlay?.missing).toHaveLength(1);
});

test("the length check hears an early chord release even when the written spans match", async () => {
  const phrase = 'chords: note("[d4,f4,a4]")';
  const original = await strudel(phrase);
  const short = await strudel(`${phrase}.clip(.25)`);
  const chord: Matcher = { m: "pcset", perOnset: true, bass: false, durations: true };
  const result = runMatcher(chord, original, short, ctx);
  expect(result.score).toBeLessThan(1);
  expect(result.diagnostics[0]).toMatchObject({
    id: "rhythm.duration",
    params: { got: "a beat", expected: "4 beats" },
  });
  expect(result.overlay?.answer.map((a) => a.ok)).toEqual([false, false, false]);
  expect(runMatcher({ ...chord, durations: false }, original, short, ctx).score).toBe(1);
  const shorterThird = await strudel('chords: stack(note("[d4,a4]"), note("f4").clip(.25))');
  const partial = runMatcher(chord, original, shorterThird, ctx);
  expect(partial.diagnostics[0]?.params.got).toBe("a beat");
  expect(partial.overlay?.answer.map((a) => a.ok)).toEqual([true, false, true]);
  const doubled = await strudel('chords: stack(note("[d4,f3,a4]"), note("f4").clip(.25))');
  expect(runMatcher(chord, original, doubled, ctx).score).toBe(1);
  const extra = await strudel('chords: stack(note("[d4,f4,a4]"), note("~ eb5"))');
  const clash = runMatcher(chord, original, extra, ctx);
  expect(clash.diagnostics[0]).toMatchObject({ id: "harmony.extra-chord", where: { beat: 3 } });
  expect(clash.overlay?.answer.filter((a) => !a.ok)).toHaveLength(1);
});

test("an extra chord during a rest gets feedback at its own beat", async () => {
  const original = await strudel('chords: note("[d4,f4,a4] ~")');
  const answer = await strudel('chords: note("[d4,f4,a4] [f4,g4,b4]")');
  const result = runMatcher({ m: "pcset", perOnset: true, bass: false }, original, answer, ctx);
  expect(result.score).toBeLessThan(1);
  expect(result.diagnostics[0]).toMatchObject({ id: "harmony.extra-chord", where: { beat: 3 } });
  expect(result.overlay?.answer.filter((a) => !a.ok)).toHaveLength(3);
});

test("repeated stabs on the right beats are short, never shifted", async () => {
  const phrase = 'chords: note("[d4,f4,a4]*4")';
  const result = runMatcher(
    { m: "pcset", perOnset: true, bass: false, durations: true },
    await strudel(phrase),
    await strudel(`${phrase}.clip(.25)`),
    ctx,
  );
  expect(result.diagnostics.map((d) => d.id)).toEqual(Array(4).fill("rhythm.duration"));
});

test("a held note that drops out too soon points back to the original attack", async () => {
  const result = runMatcher(
    { m: "pcset", perOnset: true, bass: false, durations: true },
    await strudel('chords: note("[d4,f4,a4]*2")'),
    await strudel('chords: note("[d4,f4,a4]").clip(.625)'),
    ctx,
  );
  expect(result.diagnostics[0]).toMatchObject({ id: "rhythm.duration", where: { beat: 3 } });
  expect(result.overlay?.answer.map((a) => a.ok)).toEqual([false, false, false]);
});
