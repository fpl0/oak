import { expect, test } from "bun:test";
import { type KeySpec, SCALE_MODES } from "@oak/content-kit";
import { evalHeadless } from "@oak/grader/testing";
import { formatScaleName, stepToMidi } from "@oak/theory";
import { toneName } from "../lib/tone-name.ts";
import { compareKeys, partOctave, referenceScale, referenceStep } from "./reference-scale.ts";

const G: KeySpec = { tonic: "G", mode: "major" };
const fromDraft = (draft: string) => {
  const found = referenceScale(draft, G, 4);
  if (!found) throw Error(draft);
  return found.scale;
};
test("negative and chromatic steps cross C without moving the draft's tonic", () => {
  const scale = fromDraft("mel: n('~').scale('G4:major').s('triangle').gain(.49)");
  expect([54, 55, 60, 61, 65, 66, 67, 78, 79].map((midi) => referenceStep(midi, scale))).toEqual([
    "-8",
    "-7",
    "-4",
    "-4#",
    "-1b",
    "-1",
    "0",
    "6",
    "7",
  ]);
  expect(toneName(66, scale)).toBe("F#4");
  expect(referenceStep(67, fromDraft('n("~").scale("G:major")'))).toBe("7");
  expect(referenceStep(66, fromDraft('n("~").scale("g4:Ionian")'))).toBe("-1");
  expect(referenceStep(66, fromDraft('s("piano").n("~").scale("G4:major")'))).toBe("-1");
  expect(referenceStep(66, fromDraft('n("~").scale("G4:mixolydian")'))).toBe("-1#");
  expect(referenceStep(67, fromDraft('n("~").scale("G3:major:pentatonic")'))).toBe("5");
  expect(referenceStep(67, fromDraft('n("~").scale("G3:blues")'))).toBe("6");
});

test("note entry uses the activity key at a fixed register; the visible n scale takes precedence", () => {
  for (const [part, octave] of [
    ["bass", 2],
    ["chords", 3],
    ["mel", 4],
  ] as const) {
    const initial = `${part}: note("~").s("piano")`;
    const ref = referenceScale(initial, G, partOctave(initial));
    expect(ref).toMatchObject({ source: "activity", scale: { tonic: "G", octave } });
  }
  expect(referenceScale('n("~").scale("Eb3:harmonic:minor").fast(2)', G, 4)).toMatchObject({
    source: "draft",
    scale: { tonic: "Eb", octave: 3, mode: "harmonic minor" },
  });
  const clean = fromDraft('mel: n("~").scale("D4:dorian") // .scale("C4:major")');
  expect(clean).toMatchObject({ tonic: "D", octave: 4, mode: "dorian" });
  expect(referenceStep(60, clean)).toBe("-1");
  expect(referenceStep(60, fromDraft('note("~").s("piano").swingBy(1/3,4)'))).toBe("-4");
});

test("never fall back to the activity over multiple, changing, transformed or unfinished scales", () => {
  for (const draft of [
    'n("~").scale("G4:major").scale("G3:major")',
    's("piano").scale("G4:major").n("~")',
    'note(n("0 1").scale("D4:dorian"))',
    'stack(n("0").scale("D4:dorian"), n("0").scale("G4:major"))',
    'n("~").scale("<C4:major A3:minor>")',
    'n("~").scale("C4:major D4:minor")',
    'n("~").scale("C4 major")',
    'n("~").scale("C4:harmonic minor")',
    'n("~").scale("Q4:major")',
    'n("~").scale("EB4:major")',
    'n("~").scale("A4:unknown")',
    'n("~").scale("A4:minor").transpose(2)',
    'n("~").scale("A4:minor").add(1)',
    'n("~").scale(scaleName)',
    'n("~").scale("G4:',
    'n("~")',
    's("bd").n("0")',
    'note("c4").scale("D4:dorian")',
    'note("~").transpose(2)',
    'mel: note("~")\nbass: n("~").scale("G3:major")',
    'drums: s("bd hh")',
    "",
  ])
    expect(referenceScale(draft, G, 4), draft).toBeNull();
});

test("every displayed step and note plays the reference pitch in Strudel across Oak’s modes", async () => {
  const midis = Array.from({ length: 73 }, (_, i) => 24 + i);
  for (const mode of SCALE_MODES) {
    const scaleName = formatScaleName({ tonic: "G", mode }, 4);
    const scale = fromDraft(`mel: n("~").scale("${scaleName}")`);
    const steps = midis.map((m) => referenceStep(m, scale));
    const notes = midis.map((m) => toneName(m, scale).toLowerCase());
    expect(steps.map((step) => stepToMidi(step, scale))).toEqual(midis);
    const n = await evalHeadless(`n("${steps.join(" ")}").scale("${scaleName}")`);
    expect(
      n.events.map((e) => e.midi),
      scaleName,
    ).toEqual(midis);
    const named = await evalHeadless(`note("${notes.join(" ")}")`);
    expect(
      named.events.map((e) => e.midi),
      scaleName,
    ).toEqual(midis);
  }
});

test("reference pairs show the direction and spelled interval even across octave boundaries", () => {
  expect(compareKeys(67, 66, G)).toBe("Down 1 semitone · minor second");
  expect(compareKeys(64, 67, G)).toBe("Up 3 semitones · minor third");
  expect(compareKeys(67, 55, G)).toBe("Down 12 semitones · octave");
  expect(compareKeys(60, 60, G)).toBe("Same pitch");
  expect(compareKeys(48, 72, G)).toBe("Up 24 semitones");
});
