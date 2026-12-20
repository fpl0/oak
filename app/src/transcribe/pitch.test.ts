import { describe, expect, test } from "bun:test";
import type { KeySpec } from "@oak/content-kit";
import { evalHeadless } from "@oak/grader/testing";
import { noteToMidi, pcOf } from "@oak/theory";
import {
  canonicalTonic,
  homeChord,
  selectableTonics,
  shiftedDraft,
  toneName,
  tonicsForMode,
  writtenPitches,
} from "./pitch.ts";

const river = [
  "setcpm(106/3)",
  '// A comment with note("fs4") and 106/3',
  'melody: note("<[a4 b4 d5] [e5@2 g4] [fs4 g4 e4] e4 [a4 b4 d5] [d5@2 b4] [a4 b4 e4] d4>").s("sine").gain(.95)',
  'bass: note("<[d2 ~ ~] [g2 ~ ~] [e2 ~ ~] [a2 ~ ~] [d2 ~ ~] [b2 ~ ~] [a2 ~ ~] [d2 ~ ~]>").s("triangle").gain(.7)',
  'drums: s("bd ~ hh*2").n("0 1 0")',
].join("\n");
async function sameMusic(code: string, delta: number, bars: number, key?: KeySpec) {
  const edited = shiftedDraft(code, delta, key);
  if (!edited) throw new Error("No pitch edit");
  const actual = await evalHeadless(edited, bars);
  const original = await evalHeadless(code, bars);
  expect(actual.events.length).toBeGreaterThan(0);
  expect(actual.cps).toBe(original.cps);
  const rows = (pass: typeof actual, d: number) =>
    pass.events.map((e) => [e.track, e.begin, e.end, e.s, e.midi === null ? null : e.midi + d, e.gain]);
  expect(rows(actual, 0)).toEqual(rows(original, delta));
  return edited;
}
describe("moving a personal transcription to match a recording", () => {
  test("move from a written note, ignoring comments, rests, durations and implied scale tones", () => {
    expect(writtenPitches(river).map((n) => n.word)).toEqual([
      "a4",
      "b4",
      "d5",
      "e5",
      "g4",
      "fs4",
      "e4",
      "d4",
      "d2",
      "g2",
      "e2",
      "a2",
      "b2",
    ]);
    const code = 'melody: note("<[~ fs4!2] [gb4@2 e4]>")\nbass: n("1 2").scale("F4:major")';
    expect(writtenPitches(code)).toEqual([
      { midi: 66, word: "fs4" },
      { midi: 64, word: "e4" },
    ]);
    expect(writtenPitches('n("2 3").scale("C4:minor")')).toEqual([]);
    expect(writtenPitches('note("a4").transpose(2)')).toEqual([]);
    expect(writtenPitches('note("a4 ~')).toEqual([]);
    expect(writtenPitches('note("a4 foo")')).toEqual([]);
  });
  test("the eight-bar waltz moves up a fifth, preserving every rest, attack, comment and sound", async () => {
    const result = await sameMusic(river, 7, 8);
    expect(result).toContain('// A comment with note("fs4") and 106/3');
    expect(result).toContain('melody: note("<[e5 fs5 a5]');
    expect(result).toContain('bass: note("<[a2 ~ ~]');
    expect(shiftedDraft(result, -7)).toBe(river);
  });
  test("notation follows the chosen home without changing the played pitches", async () => {
    const inA = await sameMusic(river, 7, 8, { tonic: "A", mode: "major" });
    expect(inA).toContain("[cs5 d5 b4]");
    expect(inA).not.toContain("db5");
    const inEb = await sameMusic(river, 1, 8, { tonic: "Eb", mode: "major" });
    expect(inEb).toContain("[bb4 c5 eb5]");
    const code = 'melody: n("0 1 2").scale("F4:major").s("sine")';
    expect(await sameMusic(code, 1, 2, { tonic: "B", mode: "major" })).toContain("F#4:major");
  });

  test("whole octaves, flats, nested groups, chords written as notes, plus a modal bass", async () => {
    const code =
      'const lick=note("<[eb3!2 [bb3 c4]] [a3,c4,e4]>")\nmelody: lick.s("sine")\nbass: n("0 1 -1").scale("Eb2:dorian").s("triangle")';
    for (const delta of [-12, -4, -1, 1, 7, 11, 12]) await sameMusic(code, delta, 2);
    for (let i = 12; i <= 119; i++) expect(noteToMidi(toneName(i))).toBe(i);
  });
  test("unsupported input leaves all voices untouched", () => {
    for (const line of [
      'note("c9")',
      'note("0 3")',
      'note("g4',
      "note(tune)",
      'chord("Dm").voicing()',
      "freq(220)",
      'n("0").scale(scales)',
      'note("x3")',
      'note("d4").transpose(2)',
    ]) {
      expect(shiftedDraft(`${river}\nextra: ${line}`, 12)).toBeNull();
    }
    expect(shiftedDraft('drums: s("bd")', -1)).toBeNull();
  });
});

test("a passing white key keeps its natural name while a scale tone keeps its spelling", () => {
  const key = { tonic: "Eb", mode: "major" } as const;
  expect(toneName(64, key)).toBe("E4");
  expect(toneName(71, key)).toBe("B4");
  expect(toneName(63, key)).toBe("Eb4");
  expect(toneName(65, { tonic: "F#", mode: "major" })).toBe("E#4");
});

test("every home-note comparison moves only the third, broken and together", () => {
  for (let note = 36; note <= 96; note++) {
    const major = homeChord(note, "major"),
      minor = homeChord(note, "minor");
    const pitch = (chord: typeof major) => chord.plan.events.map((e) => e.value.note);
    const times = (chord: typeof major) =>
      chord.plan.events.map((e) => [e.at, e.dur, e.value.gain, e.value.s]);
    expect(pitch(major)).toEqual([note, note + 4, note + 7, note, note + 4, note + 7]);
    expect(pitch(minor)).toEqual([note, note + 3, note + 7, note, note + 3, note + 7]);
    expect(times(major)).toEqual(times(minor));
    expect(pcOf(major.names[0] ?? "")).toBe(pcOf(minor.names[0] ?? ""));
    expect(pcOf(major.names[2] ?? "")).toBe(pcOf(minor.names[2] ?? ""));
    expect(pcOf(major.names[1] ?? "")).not.toBe(pcOf(minor.names[1] ?? ""));
  }
});

test("mode-aware canonical tonics avoid 8-flat Db minor and 7-flat Ab minor while keeping enharmonics selectable", () => {
  expect(homeChord(61, "major").key).toEqual({ tonic: "Db", mode: "major" });
  expect(homeChord(61, "major").names).toEqual(["Db", "F", "Ab"]);
  expect(homeChord(61, "minor").key).toEqual({ tonic: "C#", mode: "minor" });
  expect(homeChord(61, "minor").names).toEqual(["C#", "E", "G#"]);
  expect(homeChord(68, "major").key).toEqual({ tonic: "Ab", mode: "major" });
  expect(homeChord(68, "minor").key).toEqual({ tonic: "G#", mode: "minor" });
  expect(homeChord(68, "minor").names).toEqual(["G#", "B", "D#"]);

  expect(tonicsForMode("major")).toContain("Db");
  expect(tonicsForMode("major")).toContain("Ab");
  expect(tonicsForMode("minor")).toContain("C#");
  expect(tonicsForMode("minor")).toContain("G#");
  expect(tonicsForMode("minor")).not.toContain("Db");
  expect(tonicsForMode("minor")).not.toContain("Ab");
  expect(canonicalTonic(61, "dorian")).toBe("C#");
  expect(canonicalTonic(61, "lydian")).toBe("Db");

  // Keeps valid enharmonic outside the canonical 12 selectable, ignores invalid strings.
  expect(selectableTonics("minor", "Db")).toContain("Db");
  expect(selectableTonics("major", "Gb")).toContain("Gb");
  expect(selectableTonics("major", "not-a-note")).toEqual(tonicsForMode("major"));
});
