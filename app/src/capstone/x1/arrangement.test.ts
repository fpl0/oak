import { describe, expect, test } from "bun:test";
import { parseRat, R } from "@oak/content-kit";
import { analyzePiece, normalize } from "@oak/grader";
import { evalHeadless } from "@oak/grader/testing";
import { arrangementWindow, compareFrom } from "./arrangement.ts";

const piece = [
  "setcpm(104/4)",
  'const melIntro = note("g3")',
  'const melA = note("<c4 d4 e4 c4 e4 f4 g4 d4>")',
  'const chordsIntro = s("~")',
  'const chordsA = chord("<C Dm Em C C D7 C G7>").voicing().s("piano")',
  'const melOutro = note("c5")',
  'const chordsOutro = chord("C").voicing()',
  "mel: arrange([2,melIntro], [8,melA], [1,melOutro]).s('piano'); // my hook",
  "chords: arrange([2,chordsIntro], [8,chordsA], [1,chordsOutro])",
  'drums: s("<bd sd hh>")',
];

const code = piece.join("\n");

describe("comparing the tune with an arrangement", () => {
  test("Mine sounds the tune in the source window without the intro or ending", async () => {
    const { total, offset } = arrangementWindow(code, 8, [8]);
    expect({ total, offset }).toEqual({ total: 11, offset: 2 });
    const aligned = compareFrom(code, offset);
    expect(aligned).toContain("); // my hook");
    const ref = 'ref_mel: note("c4")\n';
    const full = await evalHeadless(code, 11);
    const trimmed = await evalHeadless(ref + aligned, 8);
    const take = (events: typeof full.events, from: number) =>
      events.flatMap((e) => {
        const t = R.toNum(parseRat(e.begin)) - from;
        return t >= 0 && t < 8 && e.track !== "ref_mel" ? [[e.track, t, e.midi, e.s]] : [];
      });
    expect(take(full.events, 2).length).toBeGreaterThan(20);
    expect(take(trimmed.events, 0)).toEqual(take(full.events, 2));
    expect(trimmed.events.filter((e) => e.track === "ref_mel")).toHaveLength(8);
    expect(compareFrom(code, 0)).toBe(code);
    expect(compareFrom("mel: (", 2)).toBe("mel: (");
  });
  test("cadences respect the arranged phrase boundary after a two-bar intro", async () => {
    const full = await evalHeadless(code, 11);
    const n = normalize(full, { meter: "4/4" });
    const a = analyzePiece(n, { code, meter: "4/4", key: { tonic: "C", mode: "major" }, bars: 11 });
    expect(a.cadences).toContainEqual({ bar: 10, type: "HC" });
    expect(a.cadences.map((c) => c.bar)).not.toContain(8);
  });
  test("alternative intro names only shift a unique fit", () => {
    const count = code.replaceAll("Intro", "Count");
    expect(arrangementWindow(count, 8, [8]).offset).toBe(2);
    expect(arrangementWindow(count, 9, [8]).offset).toBe(0);
    expect(arrangementWindow(count.replaceAll("[2,", "[8,"), 8, [8]).offset).toBe(0);
    expect(arrangementWindow(code, 11, [8]).offset).toBe(0);
  });
});
