import { expect, test } from "bun:test";
import { parseRat, R } from "@oak/content-kit";
import { evalHeadless } from "@oak/grader/testing";
import { readBack } from "../../../packages/notation/corpus/harness.ts";
import { isVerified, songLadderGaps } from "../../gym/songs.ts";
import song from "./song.ts";

// Independent reading of the Harms vocal staff in the printed keys, before transposition.
// S-305-5 pp. 5–7. First ending. Bar 19 uses the low A-flat, tied across the bar.
const firstSeven = `z3 D E3 D E4 D4 | A4 A12 | z3 G A3 G A4 G4 | d4 c4 B4 A4 |
z4 c4 A2 F4 A,2 | E8 D8 | z3 C D3 E G4 (3G2A2_E2 |`;
const vocal = `X:1
M:4/4
L:1/16
K:C
${firstSeven} C16 |
${firstSeven} C8-C4 z4 |
[K:Db] z3 D E3 F A2 A4 A2 | d2 d4 F2 A2 A4 G2 | F2 F4 D2 E4 C2 A,2- | A,8-A,2 z2 z4 |
[K:E] z3 C D3 E G2 G4 F2 | d2 d4 ^A2 c2 c4 G2 | B2 B4 G2 ^A2 A4 F2 | D4 =D4 C4 =A4 |
[K:C] ${firstSeven} C8 z8 |]`;

// 48 ticks per bar exactly represent the printed sixteenths and triplet eighths.
const ticks = (time: number) => Math.round(48 * time);
const at = (time: string) => R.toNum(parseRat(time));

test("Body and Soul keeps all 130 vocal attacks and releases one semitone above the printed refrain", async () => {
  const notes = readBack(vocal).staves[0]?.voices[0] ?? [];
  expect(notes).toHaveLength(130);
  const { events } = await evalHeadless(song.answerKey.code, 32);
  const tune = events.filter((e) => e.track === "mel");
  expect(tune.map((e) => [ticks(at(e.begin)), ticks(at(e.end)), e.midi])).toEqual(
    notes.map((e) => [ticks(e.onset), ticks(e.onset + e.dur), Number(e.midis[0]) + 1]),
  );
  const comp = events.filter((e) => e.track === "chords");
  expect(comp.length).toBeGreaterThan(0);
  for (const note of tune) {
    const clashes = comp.filter(
      (e) =>
        at(e.begin) < at(note.end) &&
        at(e.end) > at(note.begin) &&
        [1, 13].includes(Math.abs(Number(note.midi) - Number(e.midi))),
    );
    expect(clashes).toEqual([]);
  }
});

test("Body and Soul carries the bridge key changes and four-bar phrases into Oak", () => {
  expect(song.answerKey.bars).toBe(32);
  expect(song.answerKey.sections?.map((s) => [s.label, ...s.bars])).toEqual([
    ["A", 1, 8],
    ["A", 9, 16],
    ["B", 17, 24],
    ["A", 25, 32],
  ]);
  expect(song.keyPlan?.map(({ bar, key }) => [bar, key.tonic, key.mode])).toEqual([
    [1, "Db", "major"],
    [17, "D", "major"],
    [21, "C", "major"],
    [25, "Db", "major"],
  ]);
  expect(songLadderGaps(song, 6)).toEqual([]);
  expect(isVerified(song)).toBe(false);
});
