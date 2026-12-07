import { describe, expect, test } from "bun:test";
import type { KeySpec } from "@oak/content-kit";
import { chordOf, parseChordSymbol, toLeadSheet } from "./chords.ts";
import { chordOfRoman, romanText } from "./harmony.ts";
import { keySignature, spellMidi } from "./scales.ts";
import type { ChordId } from "./types.ts";
import {
  approachKind,
  approachTones,
  BLUE_NOTES,
  bassRole,
  blueNoteOf,
  bluesKey,
  degreeLens,
  dominantSeventh,
  isDominantSeventhPcs,
  isDominantSeventhSymbol,
  keyTwins,
  minorDegrees,
  minorFormOf,
  minorKey,
  minorKeyChords,
  minorScaleNotes,
  pentatonicKey,
  rootFiveOctave,
  scaleDegrees,
  schemaChords,
  spellBlueNote,
  twelveBarChords,
  twelveBarFormOf,
  twelveBarPlan,
} from "./wave5.ts";

const Am: KeySpec = { tonic: "A", mode: "minor" };
const C: KeySpec = { tonic: "C", mode: "major" };
const sym = (cs: { symbol: string }[]) => cs.map((c) => c.symbol);

describe("minor", () => {
  test("three forms of A minor, spelled one letter each", () => {
    expect(minorScaleNotes("A")).toEqual(["A", "B", "C", "D", "E", "F", "G"]);
    expect(minorScaleNotes("A", "harmonic")).toEqual(["A", "B", "C", "D", "E", "F", "G#"]);
    expect(minorScaleNotes("A", "melodic")).toEqual(["A", "B", "C", "D", "E", "F#", "G#"]);
    expect(minorScaleNotes("C", "harmonic")).toEqual(["C", "D", "Eb", "F", "G", "Ab", "B"]);
    expect(minorFormOf(minorKey("D", "melodic"))).toBe("melodic");
    expect(minorFormOf(C)).toBeNull();
  });
  test("degrees: ♭3 ♭6 ♭7 lowered, raised 6 and 7, do-based syllables", () => {
    const nat = minorDegrees("natural");
    expect(nat.map((d) => d.degree)).toEqual(["1", "2", "b3", "4", "5", "b6", "b7"]);
    expect(nat.map((d) => d.syllable)).toEqual(["do", "re", "me", "fa", "sol", "le", "te"]);
    expect(nat.filter((d) => d.lowered).map((d) => d.degree)).toEqual(["b3", "b6", "b7"]);
    const mel = minorDegrees("melodic");
    expect(mel.filter((d) => d.raised).map((d) => `${d.degree}:${d.syllable}`)).toEqual(["6:la", "7:ti"]);
    expect(minorDegrees("harmonic").map((d) => d.n)).toEqual([0, 1, 2, 3, 4, 5, 6]);
  });
  test("relative and parallel keys", () => {
    expect(keyTwins(C)).toEqual({ relative: Am, parallel: { tonic: "C", mode: "minor" } });
    expect(keyTwins(minorKey("E", "harmonic"))).toEqual({
      relative: { tonic: "G", mode: "major" },
      parallel: { tonic: "E", mode: "major" },
    });
  });
  test("minor key chords: natural i ii° III iv v VI VII, harmonic V and vii°", () => {
    expect(sym(minorKeyChords("A"))).toEqual(["Am", "B°", "C", "Dm", "Em", "F", "G"]);
    expect(minorKeyChords("A").map((c) => c.rn)).toEqual(["i", "iio", "III", "iv", "v", "VI", "VII"]);
    const h = minorKeyChords("A", { form: "harmonic" });
    expect(sym(h)).toEqual(["Am", "B°", "C", "Dm", "E", "F", "G♯°"]);
    expect(h.map((c) => c.rn)).toEqual(["i", "iio", "III", "iv", "V", "VI", "viio"]);
    expect(sym(minorKeyChords("A", { seventh: true, form: "harmonic" }))).toEqual([
      "Am7",
      "Bm7♭5",
      "Cmaj7",
      "Dm7",
      "E7",
      "Fmaj7",
      "G♯°7",
    ]);
  });
  test("numerals in minor both ways", () => {
    for (const [rn, s] of [
      ["i", "Am"],
      ["iio", "B°"],
      ["III", "C"],
      ["iv", "Dm"],
      ["v", "Em"],
      ["V", "E"],
      ["VI", "F"],
      ["VII", "G"],
      ["viio", "G♯°"],
    ] as const) {
      const c = chordOfRoman(rn, Am);
      expect(c && toLeadSheet(c)).toBe(s);
      expect(romanText(c as NonNullable<typeof c>, Am)).toBe(rn);
    }
  });
  test("schema.aeolian and the Andalusian cadence in a key", () => {
    expect(schemaChords("schema.aeolian", Am).map(toLeadSheet)).toEqual(["Am", "F", "C", "G"]);
    expect(schemaChords("schema.andalusian", { tonic: "D", mode: "minor" }).map(toLeadSheet)).toEqual([
      "Dm",
      "C",
      "B♭",
      "A",
    ]);
  });
  test("minor key signatures", () => {
    expect(keySignature(Am).accidentals).toBe(0);
    expect(keySignature({ tonic: "E", mode: "minor" }).notes).toEqual(["F#"]);
    expect(keySignature({ tonic: "C", mode: "minor" }).notes).toEqual(["Bb", "Eb", "Ab"]);
    // The raised 7 is an accidental, never part of the signature.
    expect(keySignature(minorKey("A", "harmonic")).accidentals).toBe(0);
    expect(spellMidi(68, { key: Am }).name).toBe("G#4");
    expect(spellMidi(66, { key: Am }).name).toBe("F#4");
  });
  test("the degree lens in minor", () => {
    expect(degreeLens(60, Am)).toEqual({ degree: "♭3", syllable: "me" });
    expect(degreeLens(68, Am)).toEqual({ degree: "7", syllable: "ti" });
    expect(degreeLens(65, Am)).toEqual({ degree: "♭6", syllable: "le" });
  });
});

describe("pentatonic and blues", () => {
  test("scales", () => {
    expect(scaleDegrees(pentatonicKey("C", "major"))).toEqual(["1", "2", "3", "5", "6"]);
    expect(scaleDegrees(pentatonicKey("A", "minor"))).toEqual(["1", "b3", "4", "5", "b7"]);
    expect(scaleDegrees(bluesKey("C"))).toEqual(["1", "b3", "4", "b5", "5", "b7"]);
  });
  test("blue notes against a major key, with names and syllables", () => {
    expect(BLUE_NOTES.map((b) => b.syllable)).toEqual(["me", "se", "te"]);
    expect(blueNoteOf(63, C)?.degree).toBe("b3");
    expect(blueNoteOf(66, C)?.name).toBe("flat five");
    expect(blueNoteOf(70, C)?.degree).toBe("b7");
    expect(blueNoteOf(64, C)).toBeNull();
  });
  test("blue notes spelled by direction", () => {
    expect(spellBlueNote(66, C, 1).name).toBe("F#4");
    expect(spellBlueNote(66, C, -1).name).toBe("Gb4");
    expect(spellBlueNote(66, C).name).toBe("Gb4");
    expect(spellBlueNote(63, C).name).toBe("Eb4");
  });
});

describe("dominant seventh", () => {
  test("from a symbol", () => {
    expect(isDominantSeventhSymbol("C7")).toBe(true);
    expect(isDominantSeventhSymbol("G7/B")).toBe(true);
    expect(isDominantSeventhSymbol("Cmaj7")).toBe(false);
    expect(isDominantSeventhSymbol("Cm7")).toBe(false);
    expect(isDominantSeventhSymbol("C")).toBe(false);
  });
  test("from a pitch-class set", () => {
    expect(isDominantSeventhPcs([7, 11, 2, 5])).toBe(true);
    expect(isDominantSeventhPcs([11, 2, 5, 7], 11)).toBe(true);
    expect(isDominantSeventhPcs([0, 4, 7, 11])).toBe(false);
    expect(isDominantSeventhPcs([0, 4, 7])).toBe(false);
    expect(toLeadSheet(dominantSeventh("G"))).toBe("G7");
  });
});

describe("the 12-bar form", () => {
  test("plans", () => {
    expect(twelveBarPlan({ variant: "standard", turnaround: false })).toEqual([
      "I7",
      "I7",
      "I7",
      "I7",
      "IV7",
      "IV7",
      "I7",
      "I7",
      "V7",
      "IV7",
      "I7",
      "I7",
    ]);
    const qc = twelveBarPlan({ variant: "quick-change", turnaround: true });
    expect(qc[1]).toBe("IV7");
    expect(qc[11]).toBe("V7");
  });
  test("chords in any key, read as I7 not V7/IV", () => {
    expect(twelveBarChords("F", { variant: "quick-change", turnaround: true }).map(toLeadSheet)).toEqual([
      "F7",
      "B♭7",
      "F7",
      "F7",
      "B♭7",
      "B♭7",
      "F7",
      "F7",
      "C7",
      "B♭7",
      "F7",
      "C7",
    ]);
    expect(romanText(chordOf("C", "7"), bluesKey("C"))).toBe("I7");
  });
  test("detects the variant", () => {
    const std = [0, 0, 0, 0, 5, 5, 0, 0, 7, 5, 0, 0];
    expect(twelveBarFormOf(std)).toEqual({ variant: "standard", turnaround: false });
    expect(twelveBarFormOf([0, 5, 0, 0, 5, 5, 0, 0, 7, 5, 0, 7])).toEqual({
      variant: "quick-change",
      turnaround: true,
    });
    expect(twelveBarFormOf(std.slice(0, 8))).toBeNull();
    expect(twelveBarFormOf([0, 0, 0, 0, 7, 5, 0, 0, 7, 5, 0, 0])).toBeNull();
  });
});

describe("bass lines", () => {
  const Cmaj = chordOf("C", "maj");
  const G = chordOf("G", "maj");
  test("root, fifth, octave", () => {
    expect(rootFiveOctave(Cmaj, 36)).toEqual({ root: 36, fifth: 43, octave: 48 });
    expect(bassRole(36, Cmaj)).toBe("root");
    expect(bassRole(43, Cmaj)).toBe("fifth");
    expect(bassRole(48, Cmaj, { rootMidi: 36 })).toBe("octave");
    expect(bassRole(40, Cmaj)).toBe("third");
  });
  test("approach tones to the next root", () => {
    expect(approachKind(42, G, C)).toBe("chromatic-below");
    expect(approachKind(44, G, C)).toBe("chromatic-above");
    expect(approachKind(41, G, C)).toBe("diatonic-below");
    expect(approachKind(45, G, C)).toBe("diatonic-above");
    expect(approachKind(38, G, C)).toBe("dominant");
    expect(bassRole(42, Cmaj, { nextChord: G, beforeChange: true, key: C })).toBe("approach");
    expect(bassRole(42, Cmaj, { nextChord: G, beforeChange: false, key: C })).toBe("other");
    const a = approachTones(43, C);
    expect(a["chromatic-below"].name).toBe("F#2");
    expect(a["diatonic-below"].name).toBe("F2");
    expect(a["diatonic-above"].name).toBe("A2");
    expect(a.dominant.name).toBe("D2");
  });
  const kinds = (target: string, key: KeySpec | null, notes: Record<string, number>) => {
    const chord = parseChordSymbol(target) as ChordId;
    return Object.fromEntries(Object.entries(notes).map(([n, m]) => [n, approachKind(m, chord, key)]));
  };
  test("a step is the next scale degree; chromatic is a half step from outside the key (C major)", () => {
    // Into C: B and D are its neighbours in the key; C♯ is outside it; B♭ is a whole step outside the key.
    expect(kinds("C", C, { B: 47, D: 50, "C#": 49, Bb: 46, G: 43 })).toEqual({
      B: "diatonic-below",
      D: "diatonic-above",
      "C#": "chromatic-above",
      Bb: null,
      G: "dominant",
    });
    // Into F: E is a half step below, but in the key.
    expect(kinds("F", C, { E: 40, G: 43, "F#": 42, C: 36 })).toEqual({
      E: "diatonic-below",
      G: "diatonic-above",
      "F#": "chromatic-above",
      C: "dominant",
    });
    // Into A: C is a 3rd above, skipping B.
    expect(kinds("Am", C, { C: 36, B: 47, G: 43, "G#": 44 })).toEqual({
      C: null,
      B: "diatonic-above",
      G: "diatonic-below",
      "G#": "chromatic-below",
    });
  });
  test("a blues key: the blue note neither blocks a step nor counts as one", () => {
    const CB = bluesKey("C");
    // Into F: G walks down a whole step past the ♭5; G♭ slides in as a chromatic approach; E is outside the key.
    expect(kinds("F7", CB, { G: 43, Gb: 42, E: 40 })).toEqual({
      G: "diatonic-above",
      Gb: "chromatic-above",
      E: "chromatic-below",
    });
    // Into C: B♭ is the step below; D is not in the blues scale, so it is no approach.
    expect(kinds("C7", CB, { Bb: 46, D: 50 })).toEqual({ Bb: "diatonic-below", D: null });
  });
  test("minor keys: the raised 7 is a step in harmonic minor and chromatic in natural minor", () => {
    const harmonic = minorKey("A", "harmonic");
    expect(kinds("Am", harmonic, { "G#": 44, G: 43, B: 47 })).toEqual({
      "G#": "diatonic-below",
      G: null,
      B: "diatonic-above",
    });
    // F up to G♯ is the augmented 2nd of harmonic minor: no scale note between them.
    expect(kinds("G#dim", harmonic, { F: 41, A: 45 })).toEqual({ F: "diatonic-below", A: "diatonic-above" });
    expect(kinds("Am", Am, { G: 43, "G#": 44 })).toEqual({ G: "diatonic-below", "G#": "chromatic-below" });
    expect(approachTones(45, harmonic)["diatonic-below"].name).toBe("G#2");
    expect(approachTones(45, Am)["diatonic-below"].name).toBe("G2");
  });
  test("a gap of a 3rd in a pentatonic scale is no step; without a key, nothing wider than a whole step", () => {
    const penta = pentatonicKey("A", "minor");
    // A minor pentatonic is A C D E G: C is the next degree above A, but a minor 3rd away.
    expect(kinds("Am", penta, { C: 48, G: 43 })).toEqual({ C: null, G: "diatonic-below" });
    expect(approachTones(45, penta)["diatonic-above"].midi).toBe(47);
    expect(approachKind(47, parseChordSymbol("Am") as ChordId, penta)).toBeNull();
    expect(kinds("Am", null, { C: 48, F: 41, B: 47, G: 43, Bb: 46 })).toEqual({
      C: null,
      F: null,
      B: "diatonic-above",
      G: "diatonic-below",
      Bb: "chromatic-above",
    });
  });
  test("a target root outside the key: its steps are read in the key's scale", () => {
    // F♯° (vii° of V) has its root outside C major: F below and G above F♯ are its neighbours in the key.
    expect(kinds("F#dim", C, { F: 41, G: 43, E: 40 })).toEqual({
      F: "diatonic-below",
      G: "diatonic-above",
      E: null,
    });
  });
});
