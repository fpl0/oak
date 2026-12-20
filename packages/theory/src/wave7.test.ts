// Wave 7 theory seam (docs/design/wave7.md §3.1): every fact pinned by hand, against the chord table, and with
// headless Strudel 1.2.6 where code is involved (clave, tresillo, Euclid rotation, swing, `.late()`, polymeter).
import { describe, expect, setDefaultTimeout, test } from "bun:test";
import { R, rat } from "@oak/content-kit";
import { evalHeadless } from "@oak/grader/testing";
import { chordPcs, parseChordSymbol, toCode } from "./chords.ts";
import { onsetsOf } from "./rhythm.ts";
import {
  availableTensions,
  backdoor,
  belowLowIntervalLimit,
  CINQUILLO,
  chordScales,
  claveOf,
  claveSteps,
  coltraneCycle,
  densityOf,
  diminishedPassing,
  displace,
  drop2,
  euclidIdentity,
  harmonicsPassed,
  hemiola,
  JAZZ_QUALITIES,
  jazzBlues,
  jazzSymbol,
  lateFor,
  lateMs,
  meterGroups,
  metricWeights,
  polymeterPeriod,
  polyrhythm,
  RHYTHM_CHANGES_BARS,
  rhythmChanges,
  rootlessVoicing,
  secondaryTwoFive,
  shellVoicing,
  swingAmount,
  swingOffbeat,
  swingRatio,
  syncopationScore,
  TRESILLO,
  tensionsOf,
  tritoneSub,
  turnaround,
  twoFiveOne,
  twoFiveOnesAllKeys,
  twoFiveTarget,
  voicingType,
  waveHarmonic,
} from "./wave7.ts";

setDefaultTimeout(30_000);
const sym = (s: string) => {
  const c = parseChordSymbol(s);
  if (!c) throw new Error(s);
  return c;
};
const onsets8 = async (code: string, bars = 2) =>
  (await evalHeadless(code, bars)).events.map((e) => Math.round(e.onset * 8));

describe("jazz symbols from the one table", () => {
  test("three spellings of each jazz quality, all parsed back", () => {
    for (const q of JAZZ_QUALITIES) {
      const j = jazzSymbol({ ...sym("C"), quality: q });
      for (const s of [j.ireal, j.leadSheet, j.glyph]) expect(parseChordSymbol(s)?.quality).toBe(q);
    }
    expect(jazzSymbol("Cm7b5")).toMatchObject({ ireal: "Cm7b5", leadSheet: "Cm7♭5", glyph: "Cø7" });
    expect(jazzSymbol("G7alt").extensions).toEqual(["alt"]);
    expect(jazzSymbol("G13").extensions).toEqual(["9", "13"]);
  });
});

describe("ii–V–I", () => {
  test("C major and C minor", () => {
    expect(twoFiveOne("C").symbols).toEqual(["Dm7", "G7", "C^7"]);
    expect(twoFiveOne("C", "minor").symbols).toEqual(["Dm7b5", "G7alt", "Cm7"]);
    expect(twoFiveOne("C", "minor", { tonic: "m6", dominant: "7b9" }).symbols).toEqual([
      "Dm7b5",
      "G7b9",
      "Cm6",
    ]);
  });
  test("all twelve keys around the fourths, spelled in their keys", () => {
    const all = twoFiveOnesAllKeys().map((t) => t.symbols.join(" "));
    expect(all).toHaveLength(12);
    expect(all[2]).toBe("Cm7 F7 Bb^7");
    expect(all[6]).toBe("Abm7 Db7 Gb^7");
    expect(all[7]).toBe("C#m7 F#7 B^7");
    expect(new Set(twoFiveOnesAllKeys().map((t) => t.chords[2].rootPc)).size).toBe(12);
    const minor = twoFiveOnesAllKeys("minor");
    expect(minor[5]?.symbols).toEqual(["D#m7b5", "G#7alt", "C#m7"]);
  });
  test("a ii–V points to its tonic", () => {
    expect(twoFiveTarget("Dm7", "G7")).toEqual({ tonicPc: 0, mode: "major" });
    expect(twoFiveTarget("Dm7b5", "G7alt")).toEqual({ tonicPc: 0, mode: "minor" });
    expect(twoFiveTarget("Dm7", "C7")).toBeNull();
  });
});

describe("chord-scales and tensions", () => {
  test("first choices by quality and context", () => {
    expect(chordScales("Dm7")[0]).toBe("dorian");
    expect(chordScales("G7")[0]).toBe("mixolydian");
    expect(chordScales("C^7")[0]).toBe("ionian");
    expect(chordScales("F^7", { key: { tonic: "C", mode: "major" } })[0]).toBe("lydian");
    expect(chordScales("Em7", { key: { tonic: "C", mode: "major" } })[0]).toBe("phrygian");
    expect(chordScales("G7alt")[0]).toBe("altered");
    expect(chordScales("G7", { next: "Cm7" })[0]).toBe("phrygian-dominant");
    expect(chordScales("E7", { next: "Am7" })[0]).toBe("phrygian-dominant");
    expect(chordScales("A7", { next: "Dm7" })[0]).toBe("phrygian-dominant");
    // Deceptive cadence (V7 -> vi7) does not resolve down a P5, so G7 stays Mixolydian.
    expect(chordScales("G7", { key: { tonic: "C", mode: "major" }, next: "Am7" })[0]).toBe("mixolydian");
    // V triad (and V/V = II triad) in major and modal diatonic major triads/chords follow key mode + degree.
    expect(chordScales("G", { key: { tonic: "C", mode: "major" } })[0]).toBe("mixolydian");
    // Harmonic minor keeps Aeolian on i, Dorian on iv, Phrygian on v, Phrygian dominant on V (U10.L06 S4).
    const aHarm = { tonic: "A", mode: "harmonic minor" as const };
    expect(chordScales("Am", { key: aHarm })[0]).toBe("aeolian");
    expect(chordScales("Dm", { key: aHarm })[0]).toBe("dorian");
    expect(chordScales("Em", { key: aHarm })[0]).toBe("phrygian");
    expect(chordScales("E", { key: aHarm })[0]).toBe("phrygian-dominant");
    expect(chordScales("G", { key: { tonic: "F", mode: "major" } })[0]).toBe("mixolydian");
    expect(chordScales("F", { key: { tonic: "F", mode: "lydian" } })[0]).toBe("lydian");
    expect(chordScales("F^7", { key: { tonic: "F", mode: "lydian" } })[0]).toBe("lydian");
    expect(chordScales("G", { key: { tonic: "F", mode: "lydian" } })[0]).toBe("mixolydian");
    expect(chordScales("D", { key: { tonic: "D", mode: "mixolydian" } })[0]).toBe("mixolydian");
    expect(chordScales("C", { key: { tonic: "D", mode: "mixolydian" } })[0]).toBe("lydian");
    expect(chordScales("G", { key: { tonic: "D", mode: "dorian" } })[0]).toBe("mixolydian");
    expect(chordScales("F", { key: { tonic: "D", mode: "dorian" } })[0]).toBe("ionian");
    expect(chordScales("F", { key: { tonic: "E", mode: "phrygian" } })[0]).toBe("lydian");
    expect(chordScales("G", { key: { tonic: "E", mode: "phrygian" } })[0]).toBe("mixolydian");
    expect(chordScales("Ab", { key: { tonic: "C", mode: "minor" } })[0]).toBe("lydian");
    expect(chordScales("Bb", { key: { tonic: "C", mode: "minor" } })[0]).toBe("mixolydian");
    expect(chordScales("Eb", { key: { tonic: "C", mode: "minor" } })[0]).toBe("ionian");
    // Borrowed major IV triad in natural minor takes Mixolydian (Dorian parent): G in D minor = G Mixolydian.
    expect(chordScales("G", { key: { tonic: "D", mode: "minor" } })[0]).toBe("mixolydian");
    // Borrowed ♭VI and ♭VII major/maj7 chords in major keys take Lydian (#4 is diatonic to the major tonic).
    expect(chordScales("Ab", { key: { tonic: "C", mode: "major" } })[0]).toBe("lydian");
    expect(chordScales("Ab^7", { key: { tonic: "C", mode: "major" } })[0]).toBe("lydian");
    expect(chordScales("Bb", { key: { tonic: "C", mode: "major" } })[0]).toBe("lydian");
    expect(chordScales("Bb^7", { key: { tonic: "C", mode: "major" } })[0]).toBe("lydian");
    expect(chordScales("C7#11")).toEqual(["lydian-dominant"]);
  });
  test("minor chords follow key mode and avoid Phrygian b9 on m9/m11", () => {
    // Minor / Aeolian
    expect(chordScales("Am7", { key: { tonic: "A", mode: "minor" } })[0]).toBe("aeolian");
    expect(chordScales("Dm7", { key: { tonic: "A", mode: "minor" } })[0]).toBe("dorian");
    expect(chordScales("Em7", { key: { tonic: "A", mode: "minor" } })[0]).toBe("phrygian");
    expect(chordScales("Em9", { key: { tonic: "A", mode: "minor" } })[0]).toBe("aeolian");
    expect(chordScales("Em11", { key: { tonic: "A", mode: "minor" } })[0]).toBe("aeolian");
    // Dorian
    expect(chordScales("Dm7", { key: { tonic: "D", mode: "dorian" } })[0]).toBe("dorian");
    expect(chordScales("Em7", { key: { tonic: "D", mode: "dorian" } })[0]).toBe("phrygian");
    expect(chordScales("Em9", { key: { tonic: "D", mode: "dorian" } })[0]).toBe("aeolian");
    expect(chordScales("Am7", { key: { tonic: "D", mode: "dorian" } })[0]).toBe("aeolian");
    // Phrygian
    expect(chordScales("Em7", { key: { tonic: "E", mode: "phrygian" } })[0]).toBe("phrygian");
    expect(chordScales("Em9", { key: { tonic: "E", mode: "phrygian" } })[0]).toBe("aeolian");
    expect(chordScales("Am7", { key: { tonic: "E", mode: "phrygian" } })[0]).toBe("aeolian");
    expect(chordScales("Dm7", { key: { tonic: "E", mode: "phrygian" } })[0]).toBe("dorian");
    // Lydian
    expect(chordScales("Em7", { key: { tonic: "C", mode: "lydian" } })[0]).toBe("aeolian");
    expect(chordScales("Am7", { key: { tonic: "C", mode: "lydian" } })[0]).toBe("dorian");
    expect(chordScales("Bm7", { key: { tonic: "C", mode: "lydian" } })[0]).toBe("phrygian");
    // Mixolydian
    expect(chordScales("Am7", { key: { tonic: "G", mode: "mixolydian" } })[0]).toBe("aeolian");
    expect(chordScales("Em7", { key: { tonic: "G", mode: "mixolydian" } })[0]).toBe("phrygian");
    expect(chordScales("Em9", { key: { tonic: "G", mode: "mixolydian" } })[0]).toBe("aeolian");
    expect(chordScales("Dm7", { key: { tonic: "G", mode: "mixolydian" } })[0]).toBe("dorian");
    // Major: Em9 avoids Phrygian b9 clash
    expect(chordScales("Em9", { key: { tonic: "C", mode: "major" } })[0]).toBe("dorian");
    expect(chordScales("Em11", { key: { tonic: "C", mode: "major" } })[0]).toBe("dorian");
    expect(chordScales("Am7", { key: { tonic: "C", mode: "major" } })[0]).toBe("aeolian");
  });
  test("tensions and avoid notes by the half-step convention", () => {
    const label = (s: string, sc?: Parameters<typeof tensionsOf>[1]) =>
      tensionsOf(s, sc).map((t) => `${t.label}${t.avoid ? "!" : ""}`);
    expect(label("C^7")).toEqual(["9", "11!", "13"]);
    expect(label("C^7", "lydian")).toEqual(["9", "#11", "13"]);
    expect(label("G7")).toEqual(["9", "11!", "13"]);
    expect(label("Dm7")).toEqual(["9", "11", "13"]);
    expect(label("Em7", "phrygian")).toEqual(["b9!", "11", "b13!"]);
    expect(availableTensions("G7").map((t) => t.label)).toEqual(["9", "13"]);
    // G7alt draws on G A♭ B♭ B D♭ E♭ F: no natural 9, 5 or 13 (w7plan B2).
    const alt = tensionsOf("G7alt").map((t) => t.pc);
    for (const pc of [9, 2, 4]) expect(alt).not.toContain(pc);
    // Over a sixth chord the major 7th is a scale tone, not a chord tone.
    expect(label("C6")).toEqual(["9", "11!", "7"]);
    // Over sus4 / 7sus4, both minor 3rd (b3) and major 3rd (3) cancel the suspension and are avoid notes.
    expect(label("G7sus4", "dorian")).toEqual(["9", "b3!", "13"]);
    expect(label("G7sus4", "mixolydian")).toEqual(["9", "3!", "13"]);
    expect(label("Gsus4", "dorian")).toEqual(["9", "b3!", "6", "b7"]);
    // add9 takes major scales (Ionian/Lydian), sus2 avoids 3 and b3, aug takes Lydian augmented / whole-tone
    // and never mislabels natural 5th as "7".
    expect(chordScales("Cadd9")).toEqual(["ionian", "lydian"]);
    expect(chordScales("Fadd9", { key: { tonic: "C", mode: "major" } })).toEqual(["lydian", "ionian"]);
    expect(label("Cadd9")).toEqual(["11!", "6", "7"]);
    expect(chordScales("Csus2")).toEqual(["ionian", "mixolydian", "lydian"]);
    expect(label("Csus2")).toEqual(["3!", "11", "6", "7"]);
    expect(label("Csus2", "dorian")).toEqual(["b3!", "11", "6", "b7"]);
    expect(chordScales("Caug")).toEqual(["lydian-augmented", "whole-tone"]);
    expect(label("Caug")).toEqual(["9", "#11", "6!", "7"]);
    expect(label("Caug", "whole-tone")).toEqual(["9", "#11", "b7"]);
    expect(tensionsOf("Caug", "ionian").find((t) => t.semis === 7)?.label).toBe("5");
  });
});

describe("voicing types from sounding notes (octave-aware)", () => {
  test("shells, guide tones, rootless A and B", () => {
    expect(voicingType(shellVoicing("Dm7"), "Dm7").type).toBe("shell");
    expect(voicingType(shellVoicing("G7", "1-7-3"), "G7").type).toBe("shell");
    expect(voicingType([65, 72], "Dm7").type).toBe("guide-tones");
    const a = rootlessVoicing("Dm7", "A");
    expect(a.map((m) => m % 12)).toEqual([5, 9, 0, 4]); // F A C E: 3 5 7 9
    expect(voicingType(a, "Dm7").type).toBe("rootless-a");
    const b = rootlessVoicing("G7", "B");
    expect(b.map((m) => m % 12)).toEqual([5, 9, 11, 4]); // F A B E: 7 9 3 13
    expect(voicingType(b, "G7").type).toBe("rootless-b");
    expect(voicingType(rootlessVoicing("G7", "A"), "G7").type).toBe("rootless-a");
    // 7b13 and 7alt voice b13 (Eb = pc 3 over G), never natural 13 (E = pc 4).
    for (const sym of ["G7b13", "G7alt"] as const) {
      const ra = rootlessVoicing(sym, "A");
      const rb = rootlessVoicing(sym, "B");
      expect(ra.map((m) => m % 12)).toContain(3);
      expect(ra.map((m) => m % 12)).not.toContain(4);
      expect(rb.map((m) => m % 12)).toContain(3);
      expect(rb.map((m) => m % 12)).not.toContain(4);
      expect(voicingType(ra, sym).type).toBe("rootless-a");
      expect(voicingType(rb, sym).type).toBe("rootless-b");
    }
    // dim7, 6 and m6 use 9 semitones (role "13") for guide tones and rootless A/B voicings.
    expect(voicingType([63, 69], "Co7").type).toBe("guide-tones");
    expect(voicingType([64, 69], "C6").type).toBe("guide-tones");
    expect(voicingType([63, 69], "Cm6").type).toBe("guide-tones");
    for (const sym of ["Co7", "C6", "Cm6", "C69"] as const) {
      expect(voicingType(rootlessVoicing(sym, "A"), sym).type).toBe("rootless-a");
      expect(voicingType(rootlessVoicing(sym, "B"), sym).type).toBe("rootless-b");
    }
    // C69 voices as major 6/9 (A = pc 9, never dominant b7 = pc 10) in both rootless and shell builders.
    expect(rootlessVoicing("C69", "A").map((m) => m % 12)).toEqual([4, 7, 9, 2]);
    expect(rootlessVoicing("C69", "B").map((m) => m % 12)).toEqual([9, 2, 4, 7]);
    expect(shellVoicing("C69", "1-3-7").map((m) => m % 12)).toEqual([0, 4, 9]);
    expect(shellVoicing("C69", "1-7-3").map((m) => m % 12)).toEqual([0, 9, 4]);
    expect(voicingType(shellVoicing("C69", "1-3-7"), "C69").type).toBe("shell");
    expect(voicingType(shellVoicing("C69", "1-7-3"), "C69").type).toBe("shell");
    // 7#11 includes #11 (pc 6) matching Oak's lefthand["7#11"], and its 14-semitone Type A reads as rootless-a.
    const s11a = rootlessVoicing("C7#11", "A");
    const s11b = rootlessVoicing("C7#11", "B");
    expect(s11a).toEqual([52, 58, 62, 66]); // E3 Bb3 D4 F#4
    expect(s11b).toEqual([58, 62, 64, 66]); // Bb3 D4 E4 F#4
    expect(voicingType(s11a, "C7#11").type).toBe("rootless-a");
    expect(voicingType(s11b, "C7#11").type).toBe("rootless-b");
    // 7#9 Type B places #9 above the major 3rd (never a minor 2nd below E4).
    const s9a = rootlessVoicing("C7#9", "A");
    const s9b = rootlessVoicing("C7#9", "B");
    expect(s9a.find((m) => m % 12 === 3) as number).toBeGreaterThan(s9a.find((m) => m % 12 === 4) as number);
    expect(s9b.find((m) => m % 12 === 3) as number).toBeGreaterThan(s9b.find((m) => m % 12 === 4) as number);
    expect(voicingType(s9a, "C7#9").type).toBe("rootless-a");
    expect(voicingType(s9b, "C7#9").type).toBe("rootless-b");
    // Role "13" (6th) only counts as a 7th for 6, m6, 69 and dim7 — never for dominant/maj7/m7 chords.
    expect(voicingType([52, 57], "C7").type).toBe("other"); // E3 + A3 over C7 (3 + 13, no b7)
    expect(voicingType([48, 52, 57], "C7").type).toBe("other"); // C3 + E3 + A3 over C7 (1 + 3 + 13)
    expect(voicingType([48, 52, 57], "C6").type).toBe("shell");
    expect(voicingType([48, 52, 57], "C69").type).toBe("shell");
    expect(voicingType([52, 57], "C69").type).toBe("guide-tones");
    // Wrong-quality 3rd or 7th never passes as guide-tones, shell, or rootless.
    expect(voicingType([48, 51, 59], "C^7").type).toBe("other"); // C3 Eb3 B3 (b3 instead of 3)
    expect(voicingType([48, 52, 58], "C^7").type).toBe("other"); // C3 E3 Bb3 (b7 instead of 7)
    expect(voicingType([51, 59], "C^7").type).toBe("other"); // Eb3 B3 over Cmaj7
    expect(voicingType([52, 58], "Cm7").type).toBe("other"); // E3 Bb3 over Cm7
    expect(voicingType([48, 52, 58], "Cm7").type).toBe("other"); // C3 E3 Bb3 over Cm7
    expect(voicingType([52, 57], "Co7").type).toBe("other"); // E3 A3 (major 3rd) over Cdim7
    // Rootless A/B reject avoid notes and wrong-quality tones.
    expect(voicingType([52, 53, 59, 61], "C^7").type).toBe("other"); // E3 F3 B3 Db4 (3-11-7-b9)
    expect(voicingType([59, 60, 65, 68], "G7").type).toBe("other"); // B3 C4 F4 Ab4 (3-11-b7-b9)
    expect(voicingType([53, 58, 60, 64], "Dm7").type).toBe("other"); // F3 Bb3 C4 E4 (b3-b13-b7-9)
    expect(voicingType([52, 55, 58, 59], "C^7").type).toBe("other"); // E3 G3 Bb3 B3 (3-5-b7-7)
    expect(voicingType([59, 62, 65, 69], "G7alt").type).toBe("other"); // natural 5 & 9 on G7alt
  });
  test("drop-2 is the close voicing with its 2nd-from-top note an octave down (w7plan B3)", () => {
    expect(drop2([60, 64, 67, 71])).toEqual([55, 60, 64, 71]); // G3 C4 E4 B4
    expect(voicingType([60, 64, 67, 71], "C^7").type).toBe("close");
    expect(voicingType([55, 60, 64, 71], "C^7").type).toBe("drop-2");
    // Same pitch classes, other octaves: not drop-2.
    expect(voicingType([55, 64, 72, 83], "C^7").type).not.toBe("drop-2");
    expect(voicingType([36, 47, 52, 55], "C^7").type).toBe("spread");
    // 2nd-inversion close and drop-2 voicings (J3.L02 S6 Bars 2 & 4), with both root and slash chord symbols.
    expect(voicingType([62, 65, 67, 71], "G7").type).toBe("close");
    expect(voicingType([62, 65, 67, 71], "G7/D").type).toBe("close");
    expect(voicingType([67, 71, 72, 76], "C^7").type).toBe("close");
    expect(voicingType([67, 71, 72, 76], "C^7/G").type).toBe("close");
    expect(voicingType([55, 62, 65, 71], "G7").type).toBe("drop-2");
    expect(voicingType([55, 62, 65, 71], "G7/D").type).toBe("drop-2");
    expect(voicingType([60, 67, 71, 76], "C^7").type).toBe("drop-2");
    expect(voicingType([60, 67, 71, 76], "C^7/G").type).toBe("drop-2");
    // 4-note drop-2 of an extended/rootless chord (Cmaj9: B3 E4 G4 D5 = drop2([E4, G4, B4, D5])) reads as drop-2.
    expect(voicingType([59, 64, 67, 74], "Cmaj9").type).toBe("drop-2");
    expect(voicingType([64, 67, 71, 74], "Cmaj9").type).toBe("rootless-a");
  });
  test("quartal stacks read as quartal rather than drop-2 (J3.L05), while genuine drop-2 stays drop-2", () => {
    // D3 G3 C4 F4 (gaps [5, 5, 5]): quartal over both G7sus4 (where undo-drop looks close) and Dm11.
    expect(voicingType([50, 55, 60, 65], "G7sus4").type).toBe("quartal");
    expect(voicingType([50, 55, 60, 65], "Dm11").type).toBe("quartal");
    // Three-note quartal stack (gaps [5, 5]) and So-What stacks (gaps [5, 5, 5, 4] and [5, 5, 4]).
    expect(voicingType([55, 60, 65], "Dm11").type).toBe("quartal");
    expect(voicingType([52, 57, 62, 67, 71], "Em11").type).toBe("quartal");
    expect(voicingType([50, 55, 60, 65, 69], "Dm11").type).toBe("quartal");
    expect(voicingType([57, 62, 67, 71], "G69").type).toBe("quartal");
    // A 2nd-inversion major triad (gaps [5, 4]) is not quartal; genuine drop-2 voicings stay drop-2.
    expect(voicingType([60, 65, 69], "F").type).toBe("other");
    expect(voicingType([55, 60, 64, 71], "C^7").type).toBe("drop-2");
    expect(voicingType([57, 62, 65, 72], "Dm7").type).toBe("drop-2");
    expect(voicingType([60, 65, 69, 74], "Dm7").type).toBe("drop-2");
  });
  test("what dict('lefthand') gives is often none of these (w7plan A2)", async () => {
    const r = await evalHeadless('chord("Cm7b5").dict("lefthand").voicing()', 1);
    const midis = r.events.map((e) => e.midi as number);
    expect(midis).toEqual([63, 66, 70, 72]);
    expect(voicingType(midis, "Cm7b5").rootless).toBe(false);
  });
});

describe("forms", () => {
  test("turnarounds, jazz blues and rhythm changes", () => {
    expect(turnaround("C").flat()).toEqual(["C^7", "Am7", "Dm7", "G7"]);
    expect(turnaround("C", "iii-VI-ii-V").flat()).toEqual(["Em7", "A7", "Dm7", "G7"]);
    expect(jazzBlues("F").map((b) => b.join(" "))).toEqual([
      "F7",
      "Bb7",
      "F7",
      "Cm7 F7",
      "Bb7",
      "Bo7",
      "F7",
      "D7",
      "Gm7",
      "C7",
      "F7 D7",
      "Gm7 C7",
    ]);
    const rc = rhythmChanges("Bb");
    expect(rc.bars).toHaveLength(RHYTHM_CHANGES_BARS);
    expect(rc.bars.slice(16, 24).flat()).toEqual(["D7", "D7", "G7", "G7", "C7", "C7", "F7", "F7"]);
    expect(rc.bars[31]).toEqual(["Bb^7"]);
    // Fifth-based spelling for #iv°7 in jazzBlues and rhythmChanges (clamped to single accidental for Strudel).
    expect(jazzBlues("B")[5]).toEqual(["E#o7"]);
    expect(rhythmChanges("B").bars[5]).toEqual(["E^7", "E#o7"]);
    expect(jazzBlues("C#")[5]).toEqual(["Go7"]);
  });
  test("every chart chord sounds in Strudel's default dictionary", async () => {
    const chords = [...jazzBlues("F").flat(), ...rhythmChanges("Bb").bars.flat()];
    const r = await evalHeadless(`chord("${chords.join(" ")}").voicing()`, 1);
    expect(r.logs.filter((l) => /unknown chord/.test(l))).toEqual([]);
  });
});

describe("reharmonisation devices", () => {
  test("tritone sub, backdoor, secondary ii–V, diminished passing, Coltrane", () => {
    const db7 = tritoneSub("G7");
    expect(toCode(db7)).toBe("Db7");
    // The tritone sub shares the 3rd and 7th (B/C♭ and F).
    const g = chordPcs(sym("G7"));
    expect(
      chordPcs(db7)
        .filter((pc) => g.includes(pc))
        .sort((a, b) => a - b),
    ).toEqual([5, 11]);
    expect(backdoor("C").map((c) => toCode(c))).toEqual(["Fm7", "Bb7", "C^7"]);
    expect(backdoor("C#").map((c) => toCode(c))).toEqual(["F#m7", "B7", "C#^7"]);
    expect(backdoor("Cb").map((c) => toCode(c))).toEqual(["Fbm7", "A7", "Cb^7"]);
    expect(secondaryTwoFive("F^7").map((c) => toCode(c))).toEqual(["Gm7", "C7"]);
    expect(secondaryTwoFive("Dm7").map((c) => toCode(c))).toEqual(["Em7b5", "A7b9"]);
    // Sharp-side targets keep sharp diatonic ii and V; flat-side targets keep flats.
    expect(secondaryTwoFive("Em7").map((c) => toCode(c))).toEqual(["F#m7b5", "B7b9"]);
    expect(secondaryTwoFive("Bm7").map((c) => toCode(c))).toEqual(["C#m7b5", "F#7b9"]);
    expect(secondaryTwoFive("E").map((c) => toCode(c))).toEqual(["F#m7", "B7"]);
    expect(secondaryTwoFive("F#m7").map((c) => toCode(c))).toEqual(["G#m7b5", "C#7b9"]);
    expect(secondaryTwoFive("Cmaj7").map((c) => toCode(c))).toEqual(["Dm7", "G7"]);
    expect(secondaryTwoFive("Fm7").map((c) => toCode(c))).toEqual(["Gm7b5", "C7b9"]);
    expect(secondaryTwoFive("Bbmaj7").map((c) => toCode(c))).toEqual(["Cm7", "F7"]);
    expect(secondaryTwoFive("Eb").map((c) => toCode(c))).toEqual(["Fm7", "Bb7"]);
    expect(secondaryTwoFive("Ab").map((c) => toCode(c))).toEqual(["Bbm7", "Eb7"]);
    expect(toCode(diminishedPassing("C^7", "Dm7") ?? sym("C"))).toBe("C#o7");
    expect(diminishedPassing("C^7", "Em7")).toBeNull();
    expect(coltraneCycle("B").map((c) => toCode(c))).toEqual([
      "B^7",
      "D7",
      "G^7",
      "Bb7",
      "Eb^7",
      "F#7",
      "B^7",
    ]);
    // V7 spelling follows the actual spelled target root (Db7 -> Gb^7, never C#7 -> Gb^7; C#7 -> F#^7).
    expect(coltraneCycle("D").map((c) => toCode(c))).toEqual([
      "D^7",
      "F7",
      "Bb^7",
      "Db7",
      "Gb^7",
      "A7",
      "D^7",
    ]);
    expect(coltraneCycle("Bb").map((c) => toCode(c))).toEqual([
      "Bb^7",
      "Db7",
      "Gb^7",
      "A7",
      "D^7",
      "F7",
      "Bb^7",
    ]);
    expect(coltraneCycle("Gb").map((c) => toCode(c))).toEqual([
      "Gb^7",
      "A7",
      "D^7",
      "F7",
      "Bb^7",
      "Db7",
      "Gb^7",
    ]);
    expect(coltraneCycle("F#").map((c) => toCode(c))).toEqual([
      "F#^7",
      "A7",
      "D^7",
      "F7",
      "Bb^7",
      "C#7",
      "F#^7",
    ]);
  });
});

describe("rhythm", () => {
  test("metric weight and syncopation", () => {
    expect(metricWeights("4/4", 16)).toEqual([4, 0, 1, 0, 2, 0, 1, 0, 3, 0, 1, 0, 2, 0, 1, 0]);
    const w78 = metricWeights("7/8", 7);
    expect([w78[0], w78[2], w78[4]].every((x) => (x as number) > (w78[1] as number))).toBe(true);
    const grid = (xs: number[]) => Array.from({ length: 16 }, (_, i) => xs.includes(i));
    expect(syncopationScore(grid([0, 4, 8, 12]))).toBe(0);
    expect(syncopationScore(grid([0, 3, 6, 10, 12]))).toBeGreaterThan(0);
    expect(syncopationScore(grid([0, 3, 6, 10, 12]))).toBeGreaterThan(syncopationScore(grid([0, 6, 8, 12])));
  });
  test("swing amount ↔ ratio, and where the off-beat lands in Strudel", async () => {
    expect(swingRatio(1 / 3)).toBeCloseTo(2);
    expect(swingRatio(0.2)).toBeCloseTo(1.5);
    expect(swingAmount(1.5)).toBeCloseTo(0.2);
    expect(swingOffbeat(1 / 3, 8)).toBeCloseTo(1 / 6);
    const r = await evalHeadless('s("hh*8").swingBy(1/3, 4)', 1);
    expect(r.events[1]?.onset).toBeCloseTo(swingOffbeat(1 / 3, 8), 6);
    const r16 = await evalHeadless('s("hh*16").swingBy(.2, 8)', 1);
    expect(r16.events[1]?.onset).toBeCloseTo(swingOffbeat(0.2, 16), 6);
  });
  test("displacement and microtiming", async () => {
    expect(displace([rat(0), rat(1, 2)], rat(7, 8)).map((x) => R.str(x))).toEqual(["3/8", "7/8"]);
    expect(lateMs(1 / 32, 76)).toBeCloseTo(98.68, 1);
    expect(lateFor(20, 120)).toBeCloseTo(0.01, 6);
    const r = await evalHeadless('s("~ sd ~ sd").late(1/100)', 1);
    expect(r.events[0]?.onset).toBeCloseTo(0.26, 6);
  });
  test("odd meters, hemiola, polyrhythm, polymeter", async () => {
    expect(meterGroups("7/8")).toMatchObject({ groups: [2, 2, 3], count: "1 2 | 1 2 | 1 2 3" });
    expect(meterGroups("9/8i").starts.map((x) => R.str(x))).toEqual(["0", "2/9", "4/9", "2/3"]);
    expect(hemiola().threeFour).toHaveLength(3);
    const p = polyrhythm(3, 2);
    expect(p.grid).toBe(6);
    expect(p.together.map((x) => R.str(x))).toEqual(["0"]);
    expect(polymeterPeriod(3, 4)).toBe(3);
    const r = await evalHeadless('s("{bd ~ ~}%4")', 3);
    expect(r.events.map((e) => e.onset)).toEqual([0, 0.75, 1.5, 2.25]);
  });
  test("tresillo, cinquillo and Euclidean identity agree with Strudel's (k,n,r)", async () => {
    expect(await onsets8('s("x(3,8)")', 1)).toEqual([...TRESILLO]);
    expect(await onsets8('s("x(5,8)")', 1)).toEqual([...CINQUILLO]);
    const rot = await onsets8('s("x(5,8,1)")', 1);
    expect(euclidIdentity(rot, 8)).toEqual({ pulses: 5, steps: 8, rotation: 1 });
    expect(euclidIdentity([0, 1, 2], 8)).toBeNull();
  });
  test("clave on the two-bar eighth grid, as the R3.L02 snippet plays it", async () => {
    expect(claveSteps("son", "3-2")).toEqual([0, 3, 6, 10, 12]);
    expect(claveSteps("son", "2-3")).toEqual([2, 4, 8, 11, 14]);
    expect(claveSteps("rumba", "3-2")).toEqual([0, 3, 7, 10, 12]);
    const son = await onsets8('s("<[cb ~ ~ cb ~ ~ cb ~] [~ ~ cb ~ cb ~ ~ ~]>")', 2);
    expect(claveOf(son)).toEqual({ type: "son", direction: "3-2" });
    expect(claveOf([0, 3, 6, 10])).toBeNull();
  });
});

describe("sound", () => {
  test("harmonics of the waves and what a filter leaves", () => {
    expect(waveHarmonic("square", 2)).toBe(0);
    expect(waveHarmonic("sawtooth", 4)).toBeCloseTo(0.25);
    expect(waveHarmonic("triangle", 3)).toBeCloseTo(1 / 9);
    // A2 (110 Hz) through lpf 600: harmonics 1–5 (550 Hz) pass, 6 (660 Hz) does not.
    expect(harmonicsPassed(45, "lpf", 600)).toEqual([1, 2, 3, 4, 5]);
    expect(harmonicsPassed(45, "hpf", 600, 8)).toEqual([6, 7, 8]);
  });
  test("low-interval limits and density", () => {
    expect(belowLowIntervalLimit(40, 44)).toBe(true); // E2–G♯2: a low third
    expect(belowLowIntervalLimit(48, 52)).toBe(false); // C3–E3
    expect(belowLowIntervalLimit(36, 48)).toBe(false); // an octave
    const thin = densityOf(
      [
        { onset: 0, track: "a" },
        { onset: 0, track: "a" },
      ],
      1,
    );
    const thick = densityOf(
      [0, 0, 0, 0, 0, 0.5, 0.5, 0.5, 0.5, 0.5].map((onset, i) => ({ onset, track: i % 2 ? "a" : "b" })),
      1,
    );
    expect(thick.onsetsPerBar * thick.polyphony).toBeGreaterThan(thin.onsetsPerBar * thin.polyphony);
    expect(onsetsOf([true, false])).toEqual([0]);
  });
});
