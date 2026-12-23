import { expect, test } from "bun:test";
import { parseRat, R } from "@oak/content-kit";
import { evalHeadless } from "@oak/grader/testing";
import { chordPcs, parseChordSymbol } from "@oak/theory";
import { readBack } from "../../../packages/notation/corpus/harness.ts";
import { songLadderGaps } from "../../gym/songs.ts";
import song from "./song.ts";

// Second reading of the vocal staff, one line per system of S-354-4, pp. 4–5.
// ABC keeps the ties, cut time and key signature of the print. Take the second ending.
const vocal = `X:1
M:C|
L:1/8
K:Bb
z2 F2-F G3 | B3 c-c4 | z2 c2-c B3 | G3 F-F4 |
z2 F2-F G3 | B3 c-c e2 c | d2 d2 c d c2 | B6 z2 |
z2 F2-F G3 | B3 c-c4 | z2 c2-c B3 | G3 F-F4 | z2 F2-F G3 |
B3 c-c e2 c | d2 d2 c d c2 | B8 | z2 d2-d d3 |
d3 =e-e4 | z2 d2-d d3 | d3 G-G4 | z2 c2-c c3 | c3 d-d4 |
z2 c2-c c3 | c8 | z2 F2-F G3 | B3 c-c4 | z2 c2-c B3 |
G3 F-F4 | z2 F2-F G3 | B3 c-c e2 c | d2 d2 c d e2 |
f6 e =B | d2 d2 c d c2 | B6 z2 |]`;

const time = (t: string) => R.toNum(parseRat(t));

test("I Got Rhythm keeps every printed vocal attack and release, including the two-bar tag", async () => {
  const expected = readBack(vocal).staves[0]?.voices[0] ?? [];
  expect(expected).toHaveLength(83);
  const { events } = await evalHeadless(song.answerKey.code, 34);
  expect(events.filter((e) => e.track === "mel").map((e) => [time(e.begin), time(e.end), e.midi])).toEqual(
    expected.map((e) => [e.onset, e.onset + e.dur, e.midis[0] ?? null]),
  );
});

test("the 34-bar refrain keeps the extended last A and the first two A sections can be practised at L6", () => {
  expect(song.answerKey.bars).toBe(34);
  expect(song.answerKey.sections?.map((s) => [s.label, ...s.bars])).toEqual([
    ["A", 1, 8],
    ["A", 9, 16],
    ["B", 17, 24],
    ["A", 25, 34],
  ]);
  expect(song.answerKey.phrases?.at(-1)).toEqual([33, 34]);
  expect(songLadderGaps(song, 6)).toEqual([]);
});

test("the band plays the reduced changes, with the printed bridge and the closing ending", async () => {
  const chart = song.answerKey.chords ?? [];
  const byBar = Array.from({ length: 34 }, (_, i) =>
    chart
      .filter((c) => c.bar === i + 1)
      .map((c) => c.symbol)
      .join(" "),
  );
  const firstSix = ["Bb Gm", "Cm7 F7", "Gm7 Eo7", "Cm7 F7", "Bb Gm", "Cm7 F7"];
  expect(byBar).toEqual([
    ...firstSix,
    "Bb F7",
    "Bb C#o7",
    ...firstSix,
    "Bb F7",
    "Bb",
    "D7 C",
    "Do7 D7",
    "G Daug",
    "Dm G7",
    "C7 Bb",
    "Co7 C9",
    "C7",
    "F7",
    ...firstSix,
    "Bb Fm",
    "G7",
    "C7 F7",
    "Bb",
  ]);
  const { events } = await evalHeadless(song.answerKey.code, 34);
  const tune = events.filter((e) => e.track === "mel");
  const comping = events.filter((e) => e.track === "chords");
  // In bar 8 the tune holds B♭ through beat 3. Moving F7 a beat early puts A a minor ninth below it.
  for (const note of tune) {
    const clashes = comping.filter(
      (c) =>
        time(c.begin) < time(note.end) &&
        time(c.end) > time(note.begin) &&
        [1, 13].includes(Math.abs(Number(note.midi) - Number(c.midi))),
    );
    expect(clashes).toEqual([]);
  }
  for (const { bar, beat, symbol } of chart) {
    const chord = parseChordSymbol(symbol);
    if (!chord) throw new Error(`Unknown chord ${symbol} in bar ${bar}`);
    const start = bar - 1 + (beat - 1) / 4;
    const at = events.filter((e) => time(e.begin) === start && e.midi !== null);
    const bass = at.find((e) => e.track === "bass");
    const comp = at.filter((e) => e.track === "chords").map((e) => Number(e.midi) % 12);
    expect([bar, beat, Number(bass?.midi) % 12, new Set(comp)]).toEqual([
      bar,
      beat,
      chord.rootPc,
      new Set(chordPcs(chord)),
    ]);
  }
});
