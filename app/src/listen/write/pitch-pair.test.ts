import { expect, test } from "bun:test";
import { evaluateForGrading, normalize } from "@oak/grader";
import type { StarterSong } from "../../studio/templates.ts";
import { puzzles } from "../rebuild/puzzles.ts";
import { firstDifference, soundingEvents } from "./compare.ts";
import { writingSong } from "./phrase.ts";
import { writingStudies } from "./pieces.ts";
import { pitchPair } from "./pitch-pair.ts";
import { singleVoice } from "./rehearse.ts";

async function hear(song: Pick<StarterSong, "code" | "bars" | "meter">) {
  const ev = await evaluateForGrading(song.code, {
    mode: "lesson",
    bars: song.bars,
    lint: null,
    meter: song.meter,
  });
  if (!ev.ok) throw Error(ev.error.message);
  return soundingEvents(normalize(ev, { meter: song.meter }).all);
}

test("piano replays the missed note or the exact jump from the preceding matched note on each single-line study", async () => {
  let cases = 0;
  for (const [unit, s] of writingStudies) {
    const p = puzzles.get(unit);
    if (!p || !singleVoice(s)) continue;
    for (const line of s.lines) {
      const target = await hear(writingSong(p, s, line, { solo: true }));
      for (const i of [0, target.length - 1]) {
        const source = target[i];
        if (!source || source.midi === null) throw Error(line);
        const pitch = source.midi;
        const changed = target.map((e, j) => (i === j ? { ...e, midi: pitch + 1 } : e));
        const diff = firstDifference(target, changed, s.detail, p.meter);
        if (!diff) throw Error(line);
        const pair = pitchPair(target, changed, diff);
        if (!pair) throw Error(line);
        const notes = await hear(pair);
        expect(notes.every((n) => n.s === "piano")).toBe(true);
        expect(notes.map((n) => n.midi)).toEqual([
          target[i - 1]?.midi ?? pitch,
          pitch,
          target[i - 1]?.midi ?? pitch + 1,
          pitch + 1,
        ]);
        expect(notes.map((n) => n.onset)).toEqual([
          [0, 1],
          [1, 3],
          [1, 1],
          [4, 3],
        ]);
        expect(pair.first).toBe(i === 0);
        cases++;
      }
      expect(pitchPair(target, [], { at: 0, issue: "missing", cue: "" })).toBeNull();
      expect(pitchPair(target, target, { at: 0, issue: "pitch", cue: "" })).toBeNull();
    }
  }
  expect(cases).toBeGreaterThan(50);
});
