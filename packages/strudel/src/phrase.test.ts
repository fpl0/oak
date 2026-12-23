import { expect, test } from "bun:test";
import { parseScaleName } from "@oak/theory";
import { type PitchBody, phraseVariations, pitchEdits } from "./phrase.ts";

const melody = (body: string, scale = "C4:major"): PitchBody => ({
  kind: "n",
  body,
  start: 9,
  scale: parseScaleName(scale),
});
const literal = (body: string): PitchBody => ({ kind: "note", body, start: 8, scale: null });
const edit = (part: PitchBody, step: number) =>
  pitchEdits(part, 0, part.body.length, step).map((e) => e.insert);
const choices = (part: PitchBody) => phraseVariations(part, 0, part.body.length)?.variants.map((v) => v.text);

test("only source notes move, including after a weight and inside a subdivision", () => {
  const p = melody("0 [2 3]*2 ~ -1!2 <4 5>@2 6(3,8)");
  expect(edit(p, 1)).toEqual(["1", "3", "4", "0", "5", "6", "7"]);
  expect(choices(p)).toEqual([
    "6 [5 4]*2 ~ -1!2 <3 2>@2 0(3,8)",
    "2 [3 -1]*2 ~ 4!2 <5 6>@2 0(3,8)",
    "-1 [1 2]*2 ~ -2!2 <3 4>@2 5(3,8)",
    "1 [3 4]*2 ~ 0!2 <5 6>@2 7(3,8)",
  ]);
  const operand = p.body.indexOf("*") + 1;
  expect(pitchEdits(p, operand, operand, 1)).toEqual([]);
});
test("octave commands follow the number of degrees and preserve accidentals", () => {
  expect(edit(melody("0 -2 6"), 12)).toEqual(["7", "5", "13"]);
  expect(edit(melody("0 -2 6", "C4:minor:pentatonic"), -12)).toEqual(["-5", "-7", "1"]);
  expect(edit(melody("0 1# 4b"), -1)).toEqual(["-1", "0#", "3b"]);
});
test("a variation replaces just the selection, with each pitch’s exact spelling", () => {
  const p = literal("c4 [Eb4 g4]*2 ~ f#5 b4");
  const from = p.body.indexOf("Eb4"),
    to = p.body.indexOf(" b4");
  const v = phraseVariations(p, from, to);
  expect(v).toMatchObject({ from: p.start + from, to: p.start + to, count: 3, original: "Eb4 g4]*2 ~ f#5" });
  expect(v?.variants[0]?.text).toBe("f#5 g4]*2 ~ Eb4");
  expect(phraseVariations(p, from + 1, to)).toBeNull();
  expect(phraseVariations(p, from, to - 1)).toBeNull();
});
test("partial tokens, unsupported operators, unscaled selectors and out-of-range moves fail together", () => {
  expect(choices(melody("0 .. 4"))).toBeUndefined();
  expect(choices(melody("0 1 ["))).toBeUndefined();
  expect(choices(melody("0 1", "unknown"))).toBeUndefined();
  expect(edit(melody("1 100"), 1)).toEqual([]);
  expect(choices(literal("c4 c4 c4"))).toEqual(["b3 b3 b3", "c#4 c#4 c#4"]);
});
