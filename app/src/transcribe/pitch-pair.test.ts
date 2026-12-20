import { expect, test } from "bun:test";
import {
  afterAttack,
  atPitch,
  audibleNotes,
  chordCues,
  contrastCues,
  moveVoice,
  octaveHigher,
  type PitchChoice,
  pitchCues,
  pitchDistance,
  releaseVoice,
} from "./pitch-pair.ts";

const kept: PitchChoice = { midi: 60, window: { startS: 1, endS: 1.3, label: "First" } };
const here: PitchChoice = { midi: 62, window: { startS: 4.5, endS: 5, label: "Second" } };

test("a reference lets the next step be compared across rests in either direction", () => {
  for (const [a, b] of [
    [kept, here],
    [here, kept],
  ] as const) {
    for (const ratio of [1, 1.05, 0.95]) {
      const group = pitchCues("pair", b, ratio, a);
      expect(group).toHaveLength(4);
      expect(group[0]).toMatchObject({
        kind: "recording",
        offset: a.window.startS,
        length: (a.window.endS - a.window.startS) / ratio,
      });
      expect(group[1]).toMatchObject({
        kind: "recording",
        offset: b.window.startS,
        length: (b.window.endS - b.window.startS) / ratio,
      });
      expect(group[2]).toMatchObject({ kind: "reference", midi: a.midi });
      expect(group[3]).toMatchObject({ kind: "reference", midi: b.midi });
      for (let i = 1; i < group.length; i++) {
        const prev = group[i - 1],
          next = group[i];
        if (!prev || !next) throw Error();
        expect(next.start - prev.start - prev.length).toBeCloseTo(i === 2 ? 0.32 : 0.12);
      }
    }
  }
});
test("a pin leaves single-step comparisons available", () => {
  expect(pitchCues("alone", here, 1, kept)).toHaveLength(1);
  expect(pitchCues("after", here, 1, kept)).toEqual(pitchCues("after", here, 1));
  expect(pitchCues("together", here, 1, kept).map((c) => c.start)).toEqual([0, 0]);
  expect(pitchDistance(60, 61)).toBe("a half step up");
  expect(pitchDistance(60, 58)).toBe("a whole step down");
  expect(pitchDistance(48, 48)).toBe("the same pitch");
  expect(pitchDistance(72, 60)).toBe("one octave down");
});

test("lifting a bass comparison repeats just the chosen cells and keeps response times, gaps and pitches on paper", () => {
  for (const mode of ["after", "alone", "pair", "together"] as const) {
    for (const ratio of [1, 1.02, 0.98]) {
      const cues = pitchCues(mode, here, ratio, kept);
      const high = octaveHigher(cues);
      let i = 0;
      for (const cue of cues) {
        if (cue.kind === "recording") {
          const length = cue.length / 2;
          expect(high[i++]).toEqual({ ...cue, length });
          expect(high[i++]).toEqual({ ...cue, length, start: cue.start + length });
          expect(length * 2 * ratio).toBeCloseTo(cue.offset === 1 ? 0.3 : 0.5);
        } else expect(high[i++]).toEqual({ ...cue, midi: cue.midi + 12 });
      }
      expect(high).toHaveLength(i);
      expect(here.midi).toBe(62);
      expect(kept.midi).toBe(60);
    }
  }
});

test("a chord comparison plays selected notes alone, then over exactly the same tuned cell", () => {
  const chord = { held: [43, 55, 59], muted: [43], skipAttack: true };
  expect(afterAttack(here.window).startS).toBeCloseTo(4.58);
  for (const rate of [0.98, 1, 1.02]) {
    const cues = chordCues("chord", here, rate, chord);
    const clips = cues.filter((c) => c.kind === "recording");
    const refs = cues.filter((c) => c.kind === "reference");
    expect(clips).toHaveLength(2);
    expect(refs.map((c) => c.midi)).toEqual([55, 59, 62, 55, 59, 62]);
    for (const clip of clips) {
      expect(clip.offset).toBeCloseTo(4.58);
      expect(clip.offset + clip.length * rate).toBeCloseTo(5);
    }
    expect(refs[0]?.start).toBeCloseTo(0.42 / rate + 0.32);
    expect(refs[1]?.start).toBe(refs[0]?.start);
    expect(refs[4]?.start).toBe(clips[1]?.start);
    expect(refs[3]?.level).toBeCloseTo((refs[0]?.level ?? 0) / 2);
    expect(
      octaveHigher(cues)
        .filter((c) => c.kind === "reference")
        .map((c) => c.midi),
    ).toEqual([67, 71, 74, 67, 71, 74]);
    expect(chordCues("alone", here, rate, chord)).toEqual(clips.slice(0, 1));
    expect(chordCues("after", here, rate, chord)).toEqual(cues.slice(0, 4));
    expect(chordCues("together", here, rate, chord).map((c) => c.start)).toEqual([0, 0, 0, 0]);
  }
});
test("chord mutes survive moving another voice, without invisible switches or silent references", () => {
  const chord = { held: [60, 64], muted: [60, 65], skipAttack: false };
  expect(audibleNotes(chord, 65)).toEqual([64]);
  expect(atPitch(chord, 67).muted).toEqual([60]);
  expect(audibleNotes(chord, 60)).toEqual([64]);
  expect(atPitch({ ...chord, held: [60] }, 60).muted).toEqual([]);
  expect(audibleNotes({ ...chord, held: [60] }, 60)).toEqual([60]);
  const tiny = { startS: 1, endS: 1.04, label: "Partial pickup" };
  expect(afterAttack(tiny).startS).toBeCloseTo(1.01);
  expect(afterAttack(tiny).endS).toEqual(tiny.endS);
});

test("move one voice without losing the other three, even at capacity", () => {
  const full = { held: [50, 53, 57], muted: [50, 53], beats: 2 as const, skipAttack: true };
  const moved = moveVoice(full, 60, 53);
  expect(moved).toEqual({ ...full, held: [50, 57, 60], muted: [50] });
  expect(audibleNotes(moved, 54)).toEqual([54, 57, 60]);
  const drop = releaseVoice(full, 57, 57);
  expect(drop.chord.held).toEqual([50, 53]);
  expect(audibleNotes(drop.chord, drop.pitch)).toEqual([50]);
  const only = { ...full, held: [57], muted: [] };
  expect(releaseVoice(only, 57, 57)).toEqual({ pitch: 57, chord: only });
  const held = { ...only, held: [53, 57, 60] };
  const release = releaseVoice(held, 57, 57);
  expect(audibleNotes(release.chord, release.pitch)).toEqual([53, 60]);
});

test("two guesses share the same source, tuning and duration with a pause between them", () => {
  const a = { midi: 60, chord: null },
    b = { midi: 61, chord: null };
  const seq = contrastCues("separate", here.window, 1.05, a, b);
  expect(seq.map((c) => (c.kind === "recording" ? c.offset : c.midi))).toEqual([4.5, 60, 4.5, 61]);
  for (const cue of seq) expect(cue.length).toBeCloseTo(0.5 / 1.05);
  if (!seq[1] || !seq[2]) throw Error("Missing second audition");
  expect(seq[2].start).toBeCloseTo(seq[1].start + seq[1].length + 0.45);
  const both = contrastCues("overlay", here.window, 1, a, b);
  expect(both.map((c) => c.start)).toEqual([0, 0, 0.95, 0.95]);
  expect(octaveHigher(both).map((c) => (c.kind === "recording" ? c.offset : c.midi))).toEqual([
    4.5, 4.5, 72, 4.5, 4.5, 73,
  ]);
});
test("A and B compare just the sounding chord voices and share the new attack trim", () => {
  const a = { midi: 65, chord: { held: [61, 67], muted: [67], skipAttack: false } };
  const b = { midi: 66, chord: { held: [61, 69], muted: [69], skipAttack: true } };
  const seq = contrastCues("overlay", here.window, 1, a, b);
  expect(seq.map((c) => (c.kind === "recording" ? c.offset : c.midi))).toEqual([4.58, 61, 65, 4.58, 61, 66]);
  if (!seq[0] || !seq[3]) throw Error("Missing chord comparison");
  expect(seq[0].length).toBeCloseTo(seq[3].length);
  expect(seq[3].start).toBeCloseTo(0.91);
});
