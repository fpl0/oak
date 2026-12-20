import { expect, test } from "bun:test";
import { evaluateForGrading, normalize } from "@oak/grader";
import { previewContext } from "../../lib/preview-context.ts";
import { drills, type Family, hearMove, high, jump, jumpClip, low, pitchGuess, token } from "./jumps.ts";

test("pitch entries need an explicit octave, work in Strudel spelling and never run code", () => {
  for (const [text, m] of [
    ["c4", 60],
    ["bs3", 60],
    ["db4", 61],
    ["Db4", 61],
    ["f#5", 78],
  ] as const) {
    expect(pitchGuess(text)).toEqual({ midi: m });
  }
  for (const bad of ["b", "D#", "hh", "1", "d1", "c#7", 'c4").s("vibes', "<a4 d4>"])
    expect(pitchGuess(bad).midi).toBeUndefined();
  expect(pitchGuess("c").issue).toContain("octave 3");
});
test("the same jump sounds from another starting pitch and in another colour, without a visual answer", async () => {
  for (const family of Object.keys(drills) as Family[]) {
    for (let i = 0; i < drills[family].moves.length; i++) {
      const call = jump(family, i),
        fresh = jump(family, i, true);
      expect(fresh.from).not.toBe(call.from);
      expect(fresh.to - fresh.from).toBe(call.to - call.from);
      expect(fresh.sound).not.toBe(call.sound);
      expect(`${call.name} ${fresh.name}`).not.toMatch(/augmented|diminished|tritone/);
      for (const example of [call, fresh]) {
        expect(pitchGuess(token(example.to))).toEqual({ midi: example.to });
        expect(example.to >= low && example.to <= high).toBe(true);
        const candidate = example.to - 1;
        const clip = jumpClip(example, "compare", candidate);
        const events = await evaluateForGrading(clip.code, {
          mode: "lesson",
          meter: clip.meter,
          bars: clip.bars,
          lint: previewContext(clip).lint,
        });
        if (!events.ok) throw Error(events.error.message);
        const notes = normalize(events, { meter: clip.meter }).all;
        expect(notes.map((n) => [(n.onset[0] * 3) / n.onset[1], n.s, n.midi])).toEqual([
          [0, "piano", example.from],
          [1, example.sound, example.to],
          [3, "piano", example.from],
          [4, "piano", candidate],
        ]);
      }
    }
  }
});
test("the two-note warm-up lets each pitch fade before the next beat, including the rest", async () => {
  for (const kind of ["start", "jump", "piano", "mine", "compare"] as const) {
    const clip = jumpClip(jump("step", 1), kind, 60);
    const result = await evaluateForGrading(clip.code, {
      mode: "lesson",
      meter: clip.meter,
      bars: clip.bars,
      lint: previewContext(clip).lint,
    });
    if (!result.ok) throw Error(result.error.message);
    const beat = 60 / clip.bpm;
    const notes = normalize(result, { meter: clip.meter }).all;
    expect(notes).toHaveLength(kind === "start" ? 1 : kind === "compare" ? 4 : 2);
    for (const note of notes) {
      const release = Number(note.controls?.release);
      expect(release).toBeGreaterThan(0);
      const [n, d] = note.clipDur ?? note.dur;
      const length = (3 * beat * n) / d + release;
      expect(length).toBeGreaterThan(beat * 0.7);
      expect(length).toBeLessThan(beat - 0.05);
    }
  }
});
test("feedback separates a direction error, register, distance and a single half step", () => {
  const ex = jump("leap", 1);
  expect(hearMove(ex, ex.from - 1)).toContain("falls");
  expect(hearMove(ex, ex.to + 12)).toContain("octave lower");
  expect(hearMove(ex, ex.to - 2)).toContain("narrower");
  expect(hearMove(ex, ex.to - 1)).toContain("half step low");
  expect(hearMove(ex, ex.to)).toBe("");
});
