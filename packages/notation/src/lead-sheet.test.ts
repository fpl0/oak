// The Wave 4 lead-sheet seam (docs/design/wave4.md §3.3): Amazing Grace's opening shape in 3/4 with a
// one-beat pickup (contracts §6.11), C over the first full bar, F over the second.
import { describe, expect, test } from "bun:test";
import { METERS } from "@oak/theory";
import {
  chordLabelInput,
  chordLabelTexts,
  leadSheetInput,
  notate,
  parseNoteList,
  stepStaffInput,
} from "./index.ts";

const W34 = METERS["3/4"];

describe("chord labels", () => {
  const labels = [
    { bar: 0, beat: 1, symbol: "C", rn: "I" },
    { bar: 1, beat: 1, symbol: "G/B", rn: "V6" },
    { bar: 2, beat: 1, symbol: "Bo", rn: null },
  ];
  test("the lenses pick symbols, numerals, both or neither", () => {
    expect(chordLabelInput(labels, {})).toEqual({});
    expect(chordLabelInput(labels, { symbols: true }).chords?.map((c) => c.symbol)).toEqual([
      "C",
      "G/B",
      "Bo",
    ]);
    expect(chordLabelInput(labels, { romans: true })).toEqual({
      romans: [
        { bar: 0, beat: 1, rn: "I" },
        { bar: 1, beat: 1, rn: "V6" },
      ],
    });
  });
  test("symbols are engraved above, numerals below, translated for display", () => {
    const events = parseNoteList("C4:4 E4:4 G4:4 B3:4 D4:4 G4:4 B3:4 D4:4 F4:4", { track: "chords" });
    const { score, abc } = notate({
      events,
      meter: METERS["4/4"],
      key: { tonic: "C", mode: "major" },
      bars: 3,
      staff: "treble",
      ...chordLabelInput(labels, { symbols: true, romans: true }),
    });
    expect(chordLabelTexts(score).romans).toEqual(["I", "V6"]);
    expect(chordLabelTexts(score).symbols).toHaveLength(3);
    expect(abc.abc).toContain('"_I"');
    expect(abc.abc).toContain('"_V6"');
  });
});

describe("leadSheetInput", () => {
  test("3/4, a one-beat pickup, chord symbols above the melody", () => {
    // Pickup G4, then C5 (E5 C5) | E5 D5 C5 … : the shape of the first phrase, degrees 5 | 1 3 1 | 3 2 1.
    const melody = parseNoteList("r:2 G4:4 | C5:2 E5:8 C5:8 | E5:2 D5:4 | C5:2.", {
      track: "mel",
      meter: W34,
    });
    const input = leadSheetInput({
      melody,
      chords: [
        { bar: 1, beat: 1, symbol: "C", rn: "I" },
        { bar: 2, beat: 1, symbol: "C", rn: "I" },
        { bar: 3, beat: 1, symbol: "F", rn: "IV" },
      ],
      meter: W34,
      key: { tonic: "C", mode: "major" },
      bars: 4,
      pickup: { units: [1, 1] },
    });
    expect(input.staff).toBe("lead");
    expect(input.romans).toBeUndefined();
    const { score } = notate(input);
    expect(score.pickup).toBe(true);
    expect(chordLabelTexts(score).symbols).toEqual(["C", "C", "F"]);
    expect(score.staves).toHaveLength(1);
    expect(score.staves[0]?.clef).toBe("treble");
  });

  test("chordStyle defaults to lead-sheet (Gmaj7) and switches to jazz glyphs (G∆7) when set", () => {
    const melody = parseNoteList("G4:1 | D4:1 | B4:1", { track: "mel" });
    const chords = [
      { bar: 0, beat: 1, symbol: "G^7" },
      { bar: 1, beat: 1, symbol: "Dm7" },
      { bar: 2, beat: 1, symbol: "Bm7b5" },
    ];
    const base = {
      melody,
      chords,
      meter: METERS["4/4"],
      key: { tonic: "G", mode: "major" as const },
      bars: 3,
    };
    const defaultScore = notate(leadSheetInput(base)).score;
    expect(chordLabelTexts(defaultScore).symbols).toEqual(["Gmaj7", "Dm7", "Bm7b5"]);
    const leadSheetScore = notate(leadSheetInput({ ...base, chordStyle: "lead-sheet" })).score;
    expect(chordLabelTexts(leadSheetScore).symbols).toEqual(["Gmaj7", "Dm7", "Bm7b5"]);
    const jazzScore = notate(leadSheetInput({ ...base, chordStyle: "jazz" })).score;
    expect(chordLabelTexts(jazzScore).symbols).toEqual(["G∆7", "D–7", "Bø7"]);
  });
});

describe("stepStaffInput: what a lesson host passes", () => {
  test("a grand staff splits by track when an explicit bass track sits alongside upper tracks", () => {
    expect(stepStaffInput("grand", ["chords", "bass", "mel"])).toEqual({
      staff: "grand",
      split: "track",
      trackClefs: { chords: "treble", bass: "bass", mel: "treble" },
    });
    expect(stepStaffInput("bass", ["bass"])).toEqual({ staff: "bass" });
    expect(stepStaffInput("perc", [])).toEqual({ staff: "percussion" });
    // Shared predicate with build.ts: prefixed bass tracks (x.bass, song_bass) and short b match consistently.
    expect(stepStaffInput("grand", ["mel", "x.bass"])).toEqual({
      staff: "grand",
      split: "track",
      trackClefs: { mel: "treble", "x.bass": "bass" },
    });
    expect(stepStaffInput("grand", ["chords", "song_bass"])).toEqual({
      staff: "grand",
      split: "track",
      trackClefs: { chords: "treble", song_bass: "bass" },
    });
    expect(stepStaffInput("grand", ["mel", "b"])).toEqual({
      staff: "grand",
      split: "track",
      trackClefs: { mel: "treble", b: "bass" },
    });
  });
  test("a grand staff without a bass-named track uses register split instead of leaving LH empty", () => {
    expect(stepStaffInput("grand", ["piano"])).toEqual({ staff: "grand" });
    expect(stepStaffInput("grand", ["melody", "chords"])).toEqual({ staff: "grand" });
    const events = parseNoteList("C3:4 E3:4 C4:4 E4:4", { track: "piano" });
    const { score } = notate({
      events,
      meter: METERS["4/4"],
      key: { tonic: "C", mode: "major" },
      bars: 1,
      ...stepStaffInput("grand", ["piano"]),
    });
    expect(score.staves.map((s) => `${s.id}:${s.clef}`)).toEqual(["RH:treble", "LH:bass"]);
    const rhPitches = score.staves[0]?.voices[0]?.bars[0]?.items.flatMap((it) =>
      it.pitches.map((p) => p.name),
    );
    const lhPitches = score.staves[1]?.voices[0]?.bars[0]?.items.flatMap((it) =>
      it.pitches.map((p) => p.name),
    );
    expect(rhPitches).toEqual(["C4", "E4"]);
    expect(lhPitches).toEqual(["C3", "E3"]);
  });
});

describe("multi-system vertical spacing (%%vskip)", () => {
  const twoSystems = parseNoteList("C4:1 | D4:1 | E4:1 | F4:1 | G4:1 | A4:1 | B4:1 | C5:1");
  const C = { tonic: "C", mode: "major" as const };
  const labels = [
    { bar: 0, beat: 1, symbol: "C", rn: "I" },
    { bar: 4, beat: 1, symbol: "G", rn: "V" },
  ];

  test("emits %%vskip 20 between systems when both chords and Roman numerals are present", () => {
    const res = notate({
      events: twoSystems,
      meter: METERS["4/4"],
      key: C,
      bars: 8,
      staff: "treble",
      ...chordLabelInput(labels, { symbols: true, romans: true }),
    });
    expect(res.abc.abc).toContain("\n%%vskip 20\n");
    expect(res.abc.abc.indexOf("%%vskip 20")).toBeGreaterThan(res.abc.abc.indexOf('"C"'));
  });

  test("emits %%vskip 12 when only chords or note annotations are present, and none when plain", () => {
    const chordsOnly = notate({
      events: twoSystems,
      meter: METERS["4/4"],
      key: C,
      bars: 8,
      staff: "treble",
      ...chordLabelInput(labels, { symbols: true }),
    });
    expect(chordsOnly.abc.abc).toContain("\n%%vskip 12\n");
    expect(chordsOnly.abc.abc).not.toContain("%%vskip 20");

    const annotatedOnly = notate({
      events: twoSystems,
      meter: METERS["4/4"],
      key: C,
      bars: 8,
      staff: "treble",
      annotations: { degree: true },
    });
    expect(annotatedOnly.abc.abc).toContain("\n%%vskip 12\n");

    const plain = notate({
      events: twoSystems,
      meter: METERS["4/4"],
      key: C,
      bars: 8,
      staff: "treble",
    });
    expect(plain.abc.abc).not.toContain("%%vskip");
  });

  test("grand staff emits %%vskip 20 only between systems, never between RH and LH", () => {
    const grandEvents = [
      ...parseNoteList("C4:1 | D4:1 | E4:1 | F4:1 | G4:1 | A4:1 | B4:1 | C5:1", { track: "mel" }),
      ...parseNoteList("C3:1 | G2:1 | C3:1 | F2:1 | G2:1 | D3:1 | G2:1 | C3:1", { track: "bass" }),
    ];
    const res = notate({
      events: grandEvents,
      meter: METERS["4/4"],
      key: C,
      bars: 8,
      ...stepStaffInput("grand", ["mel", "bass"]),
      ...chordLabelInput(labels, { symbols: true, romans: true }),
    });
    const matches = res.abc.abc.match(/%%vskip 20/g) ?? [];
    expect(matches).toHaveLength(1);
    expect(res.abc.abc).toContain("\n%%vskip 20\nV:RH\n");
  });
});
