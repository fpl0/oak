import { describe, expect, test } from "bun:test";
import type { TermEntry, ToolEntry } from "@oak/content-kit";
import { keyOf, midiToPc, noteToMidi, scalePcs } from "@oak/theory";
import {
  CADENCE,
  cadenceIn,
  canonicalTokenRaw,
  chordMidis,
  describeToken,
  keyFromSlug,
  type TokenContext,
} from "./music-tokens.ts";

const ctx: TokenContext = {
  terms: [
    {
      id: "term.cadence",
      term: "cadence",
      definition: "A musical full stop: the chords that end a phrase.",
      example: "",
      introducedBy: "U05.L03",
    } as unknown as TermEntry,
    {
      id: "term.bar",
      term: "bar",
      definition: "A group of beats.",
      example: "",
      introducedBy: "U01.L01",
    } as unknown as TermEntry,
  ],
  introduced: new Set(["term.bar"]),
  tools: [
    {
      id: "tb.scale",
      code: '.scale("C4:major")',
      concept: "key as one parameter",
      unlock: { at: "U03.L02" },
    } as unknown as ToolEntry,
  ],
  unlocked: new Set<string>(),
};

const names = (midis: number[]) =>
  midis.map((m) => ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"][midiToPc(m)]);

describe("describeToken", () => {
  test("the cadence is I IV V I in C major", () => {
    expect(CADENCE.map(names)).toEqual([
      ["C", "E", "G"],
      ["F", "A", "C"],
      ["G", "B", "D"],
      ["C", "E", "G"],
    ]);
  });

  test("degrees: colour, n = degree − 1, and the played note after the cadence", () => {
    const five = describeToken({ kind: "deg", value: "5" }, ctx);
    expect(five?.label).toBe("5");
    expect(five?.title).toContain('n("4")');
    expect(five?.title).toContain("sol");
    expect(five?.play?.at(-1)).toEqual([noteToMidi("G4") as number]);
    const flat3 = describeToken({ kind: "deg", value: "b3" }, ctx);
    expect(flat3?.label).toBe("♭3");
    expect(flat3?.title).toContain("outside C major");
    expect(flat3?.title).not.toContain('n("');
    expect(flat3?.play?.at(-1)).toEqual([noteToMidi("Eb4") as number]);
    expect(describeToken({ kind: "deg", value: "#4" }, ctx)?.play?.at(-1)).toEqual([
      noteToMidi("F#4") as number,
    ]);
  });

  test("degrees in minor, modal, pentatonic, and blues keys report true scale positions and n() indices", () => {
    const aMinor = { ...ctx, key: { tonic: "A", mode: "minor" } as const };
    const amFlat3 = describeToken({ kind: "deg", value: "b3" }, aMinor);
    expect(amFlat3?.title).toContain("third note of A minor");
    expect(amFlat3?.title).toContain('n("2")');
    const amNat3 = describeToken({ kind: "deg", value: "3" }, aMinor);
    expect(amNat3?.title).toContain("chromatic pitch outside A minor");
    expect(amNat3?.title).not.toContain('n("');

    const dDorian = { ...ctx, key: { tonic: "D", mode: "dorian" } as const };
    const dorFlat3 = describeToken({ kind: "deg", value: "b3" }, dDorian);
    expect(dorFlat3?.title).toContain("third note of D Dorian");
    expect(dorFlat3?.title).toContain('n("2")');
    const dorSix = describeToken({ kind: "deg", value: "6" }, dDorian);
    expect(dorSix?.title).toContain("sixth note of D Dorian");
    expect(dorSix?.title).toContain('n("5")');
    const dorFlat6 = describeToken({ kind: "deg", value: "b6" }, dDorian);
    expect(dorFlat6?.title).toContain("chromatic pitch outside D Dorian");
    expect(dorFlat6?.title).not.toContain('n("');

    const aMinPent = { ...ctx, key: { tonic: "A", mode: "minor pentatonic" } as const };
    const pentFour = describeToken({ kind: "deg", value: "4" }, aMinPent);
    expect(pentFour?.title).toContain("third note of A minor pentatonic");
    expect(pentFour?.title).toContain('n("2")');
    const pentFlat3 = describeToken({ kind: "deg", value: "b3" }, aMinPent);
    expect(pentFlat3?.title).toContain("second note of A minor pentatonic");
    expect(pentFlat3?.title).toContain('n("1")');
    const pentTwo = describeToken({ kind: "deg", value: "2" }, aMinPent);
    expect(pentTwo?.title).toContain("chromatic pitch outside A minor pentatonic");
    expect(pentTwo?.title).not.toContain('n("');

    const fBlues = { ...ctx, key: { tonic: "F", mode: "blues" } as const };
    const bluesFlat5 = describeToken({ kind: "deg", value: "b5" }, fBlues);
    expect(bluesFlat5?.title).toContain("fourth note of F blues");
    expect(bluesFlat5?.title).toContain('n("3")');
    const bluesFive = describeToken({ kind: "deg", value: "5" }, fBlues);
    expect(bluesFive?.title).toContain("fifth note of F blues");
    expect(bluesFive?.title).toContain('n("4")');
  });

  test("roman numerals: function and the chord in C major", () => {
    const v7 = describeToken({ kind: "rn", value: "V7" }, ctx);
    expect(v7?.title).toContain("G7");
    expect(v7?.title).toContain("dominant");
    expect(v7?.play?.[0]).toEqual([55, 59, 62, 65]);
    expect(names(v7?.play?.[0] ?? [])).toEqual(["G", "B", "D", "F"]);
    const ii = describeToken({ kind: "rn", value: "ii" }, ctx);
    expect(names(ii?.play?.[0] ?? [])).toEqual(["D", "F", "A"]);
    const applied = describeToken({ kind: "rn", value: "V7/vi" }, ctx);
    expect(applied?.title).toContain("E7");
    expect(applied?.degree).toBeUndefined();
    expect(describeToken({ kind: "rn", value: "bVII" }, ctx)?.label).toBe("♭VII");
  });

  test("notes and chords", () => {
    const n = describeToken({ kind: "note", value: "F#4" }, ctx);
    expect(n?.label).toBe("F♯4");
    expect(n?.play).toEqual([[66]]);
    const am7 = describeToken({ kind: "chord", value: "Am7" }, ctx);
    expect(am7?.label).toBe("Am7");
    expect(names(am7?.play?.[0] ?? [])).toEqual(["A", "C", "E", "G"]);
    expect(chordMidis(9, [9, 0, 4, 7])).toEqual([57, 60, 64, 67]);
  });

  test("bars, tools and terms", () => {
    expect(describeToken({ kind: "bars", value: "3-4" }, ctx)).toMatchObject({
      label: "bars 3–4",
      bars: { from: 3, to: 4 },
    });
    expect(describeToken({ kind: "bars", value: "2" }, ctx)).toMatchObject({
      label: "bar 2",
      bars: { from: 2, to: 2 },
    });
    // Without pickup, bar 0 clamps to bar 1; with pickup, bar 0 is the pickup bar.
    expect(describeToken({ kind: "bars", value: "0" }, ctx)).toMatchObject({
      label: "bar 1",
      bars: { from: 1, to: 1 },
    });
    expect(describeToken({ kind: "bars", value: "0" }, { ...ctx, pickup: true })).toMatchObject({
      label: "pickup (bar 0)",
      bars: { from: 0, to: 0 },
    });
    expect(describeToken({ kind: "bars", value: "0-1" }, { ...ctx, pickup: true })).toMatchObject({
      label: "bars 0–1",
      bars: { from: 0, to: 1 },
    });
    const tool = describeToken({ kind: "tool", value: "tb.scale" }, ctx);
    expect(tool).toMatchObject({ preview: true, unlocksAt: "U03.L02", href: "/toolbox/tb.scale" });
    const cadence = describeToken({ kind: "term", value: "cadence" }, ctx);
    expect(cadence).toMatchObject({ label: "cadence", preview: true });
    expect(cadence?.title).toContain("full stop");
    expect(describeToken({ kind: "term", value: "bar" }, ctx)?.preview).toBeUndefined();
    expect(
      describeToken({ kind: "term", value: "bar" }, { ...ctx, introduced: null })?.preview,
    ).toBeUndefined();
    expect(describeToken({ kind: "reveal" }, ctx)).toBeNull();
  });

  test("slash chords, lowercase notes, and extended scale/mode key slugs", () => {
    expect(canonicalTokenRaw("[[chord:G/B]]")).toBe("[[chord:G/B]]");
    expect(canonicalTokenRaw("[[chord:F♯/A♯]]")).toBe("[[chord:F#/A#]]");
    expect(canonicalTokenRaw("[[chord:B♭m/D♭]]")).toBe("[[chord:Bbm/Db]]");
    const slash = describeToken({ kind: "chord", value: "G/B" }, ctx);
    expect(slash?.label).toBe("G/B");
    expect(slash?.play?.[0]?.[0]).toBe(36 + 11);

    expect(canonicalTokenRaw("[[note:c4]]")).toBe("[[note:C4]]");
    expect(canonicalTokenRaw("[[note:f♯4]]")).toBe("[[note:F#4]]");
    expect(canonicalTokenRaw("[[note:e♭3]]")).toBe("[[note:Eb3]]");

    expect(keyFromSlug("a-harmonic-minor")).toEqual({ tonic: "A", mode: "harmonic minor" });
    expect(keyFromSlug("c-melodic-minor")).toEqual({ tonic: "C", mode: "melodic minor" });
    expect(keyFromSlug("b-locrian")).toEqual({ tonic: "B", mode: "locrian" });
    expect(keyFromSlug("c-blues")).toEqual({ tonic: "C", mode: "blues" });
    expect(keyFromSlug("g-major-pentatonic")).toEqual({ tonic: "G", mode: "major pentatonic" });
    expect(keyFromSlug("e-minor-pentatonic")).toEqual({ tonic: "E", mode: "minor pentatonic" });
    expect(keyFromSlug("e-flat-blues")).toEqual({ tonic: "Eb", mode: "blues" });

    for (const slug of [
      "a-harmonic-minor",
      "c-melodic-minor",
      "b-locrian",
      "db-locrian",
      "c-blues",
      "g-major-pentatonic",
      "e-minor-pentatonic",
    ]) {
      const info = describeToken({ kind: "term", value: slug }, ctx);
      expect(info?.variant).toBe("key");
      expect(info?.play?.length).toBeGreaterThanOrEqual(6);
    }
    expect(describeToken({ kind: "term", value: "g-major-pentatonic" }, ctx)?.title).toContain(
      "relative minor is E minor pentatonic",
    );
  });

  test("modal cadences use mode-true diatonic chords (including Locrian)", () => {
    for (const [label, expectedLen] of [
      ["D dorian", 3],
      ["G mixolydian", 3],
      ["F lydian", 3],
      ["E phrygian", 3],
      ["B locrian", 3],
    ] as const) {
      const key = keyOf(label);
      const allowed = new Set(scalePcs(key));
      const chords = cadenceIn(key);
      expect(chords, label).toHaveLength(expectedLen);
      for (const chord of chords) {
        expect(chord.length, `${label} chord non-empty`).toBeGreaterThanOrEqual(3);
        for (const midi of chord) {
          expect(allowed.has(midiToPc(midi)), `${label} pc ${midiToPc(midi)}`).toBe(true);
        }
      }
      // First and last chords are the same tonic chord.
      expect(chords[0]).toEqual(chords[chords.length - 1]);
    }
    // B locrian specifically uses i° – bII – i° (B D F, C E G, B D F), never major I–IV–V–I.
    expect(cadenceIn(keyOf("B locrian")).map((c) => c.map(midiToPc))).toEqual([
      [11, 2, 5],
      [0, 4, 7],
      [11, 2, 5],
    ]);
  });
});
