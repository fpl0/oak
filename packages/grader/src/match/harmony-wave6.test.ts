// Wave 6 (U12.L03): a diminished 7th has no root by sound (its notes are a minor 3rd apart), so the notes a
// `harmony.pcset` finding prints are named on the root whose spelling fits the key best, not on the bass.
import { describe, expect, test } from "bun:test";
import type { KeySpec } from "@oak/content-kit";
import { rat } from "@oak/content-kit";
import { chordOf } from "@oak/theory";
import type { ChordSlot } from "../analyze/chords.ts";
import { bassMember, compareSlots, spellChordPcs } from "./harmony.ts";

const C: KeySpec = { tonic: "C", mode: "major" };
const A_MINOR: KeySpec = { tonic: "A", mode: "minor" };

describe("the notes of a diminished 7th, named in the key", () => {
  test("B D F A♭ with D in the bass is Bo7 in C, never D F A♭ C♭", () => {
    expect(spellChordPcs([2, 5, 8, 11], 2, C)).toBe("B D F Ab");
    expect(spellChordPcs([2, 5, 8, 11], 11, C)).toBe("B D F Ab");
  });
  test("in A minor the same four notes are the key's own vii°7, G♯ B D F", () => {
    expect(spellChordPcs([2, 5, 8, 11], 2, A_MINOR)).toBe("G# B D F");
  });
  test("other chords keep the reading by the bass: C+ stays C E G♯, a minor 7th its own root", () => {
    expect(spellChordPcs([0, 4, 8], 0, C)).toBe("C E G#");
    expect(spellChordPcs([2, 5, 9, 0], 2, C)).toBe("D F A C");
  });
});

describe("compareSlots rn dimension on applied chords", () => {
  const slot = (root: string, quality: "7"): ChordSlot => ({
    span: [rat(0), rat(1)],
    chord: chordOf(root, quality),
    midis: [60],
    ids: ["a"],
  });
  test("V7/V vs V7/vi scores 0 on dims.rn because roots differ", () => {
    const res = compareSlots(
      [slot("D", "7")],
      [slot("E", "7")],
      { m: "harmony", level: "rn", qualityDepth: "seventh", inversion: false, harmonicRhythm: "given" },
      C,
      { meter: "4/4", key: C },
    );
    expect(res.dims.rn?.score).toBe(0);
  });
  test("V7/V vs V7/V scores 1 on dims.rn", () => {
    const res = compareSlots(
      [slot("D", "7")],
      [slot("D", "7")],
      { m: "harmony", level: "rn", qualityDepth: "seventh", inversion: false, harmonicRhythm: "given" },
      C,
      { meter: "4/4", key: C },
    );
    expect(res.dims.rn?.score).toBe(1);
  });
});

describe("bassMember inspects actual chord member tones", () => {
  test("non-chord tones return other; C6/A returns 6th; diminished and augmented 5ths match their chord", () => {
    expect(bassMember(chordOf("C", "maj", "C"))).toBe("root");
    expect(bassMember(chordOf("C", "maj", "E"))).toBe("3rd");
    expect(bassMember(chordOf("C", "maj", "Eb"))).toBe("other");
    expect(bassMember(chordOf("C", "maj", "G"))).toBe("5th");
    expect(bassMember(chordOf("C", "maj", "F#"))).toBe("other");
    expect(bassMember(chordOf("C", "maj", "Ab"))).toBe("other");
    expect(bassMember(chordOf("C", "6", "A"))).toBe("6th");
    expect(bassMember(chordOf("C", "dim7", "A"))).toBe("7th");
    expect(bassMember(chordOf("C", "dim", "Gb"))).toBe("5th");
    expect(bassMember(chordOf("C", "dim", "G"))).toBe("other");
    expect(bassMember(chordOf("C", "aug", "G#"))).toBe("5th");
    expect(bassMember(chordOf("C", "7", "Bb"))).toBe("7th");
    expect(bassMember(chordOf("C", "7", "B"))).toBe("other");
  });
});

describe("compareSlots strict per-bar weighting", () => {
  const barSlot = (bar: number, durNum: number, durDen: number, root: string): ChordSlot => ({
    span: [rat(bar), rat(bar * durDen + durNum, durDen)],
    chord: chordOf(root, "7"),
    midis: [60],
    ids: [`b${bar}`],
  });
  test("strict mode averages bars equally (7/8 = 0.875) regardless of slot duration; non-strict weights by duration", () => {
    // 8-bar section where bars 0-1 hold duration 1 (merged multi-bar chord = 2 total) and bars 2-7 hold 3/4
    // (comped single-bar stabs): totalDur = 2 + 6*(3/4) = 26/4.
    const roots = ["C", "C", "F", "G", "C", "F", "G", "C"];
    const target = roots.map((r, bar) => barSlot(bar, bar < 2 ? 1 : 3, bar < 2 ? 1 : 4, r));
    // Wrong bar 0 (dur = 1): duration-weighted would give 22/26 = 0.846 (< 0.85), equal per-bar gives 7/8 = 0.875.
    const wrongLong = roots.map((r, bar) =>
      barSlot(bar, bar < 2 ? 1 : 3, bar < 2 ? 1 : 4, bar === 0 ? "D" : r),
    );
    // Wrong bar 2 (dur = 3/4): duration-weighted would give 23/26 = 0.8846, equal per-bar also gives 7/8 = 0.875.
    const wrongShort = roots.map((r, bar) =>
      barSlot(bar, bar < 2 ? 1 : 3, bar < 2 ? 1 : 4, bar === 2 ? "D" : r),
    );
    const strictCfg = {
      m: "harmony" as const,
      level: "rn" as const,
      qualityDepth: "seventh" as const,
      inversion: false,
      harmonicRhythm: "given" as const,
      wrongQuality: "none" as const,
    };
    const nonStrictCfg = {
      m: "harmony" as const,
      level: "rn" as const,
      qualityDepth: "seventh" as const,
      inversion: false,
      harmonicRhythm: "given" as const,
    };
    const rLongStrict = compareSlots(target, wrongLong, strictCfg, C, { meter: "4/4", key: C });
    const rShortStrict = compareSlots(target, wrongShort, strictCfg, C, { meter: "4/4", key: C });
    expect(rLongStrict.score).toBeCloseTo(7 / 8, 6);
    expect(rShortStrict.score).toBeCloseTo(7 / 8, 6);

    const rLongNonStrict = compareSlots(target, wrongLong, nonStrictCfg, C, { meter: "4/4", key: C });
    const rShortNonStrict = compareSlots(target, wrongShort, nonStrictCfg, C, { meter: "4/4", key: C });
    expect(rLongNonStrict.score).toBeCloseTo(22 / 26, 6);
    expect(rShortNonStrict.score).toBeCloseTo(23 / 26, 6);
  });
});
