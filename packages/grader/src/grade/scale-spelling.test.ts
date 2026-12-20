import { beforeAll, expect, test } from "bun:test";
import type { ExerciseOf, KeySpec } from "@oak/content-kit";
import { AstConstraintSchema } from "@oak/content-kit/zod";
import { gradeExercise, initRealm } from "../index.ts";

beforeAll(async () => {
  await initRealm({ toolbox: [], lockdown: false });
});

const sharp = 'note("e4 d#4 f#4 g#4")';
const flat = 'note("a3 bb3 d4 eb4")';
const major = (tonic: string): KeySpec => ({ tonic, mode: "major" });
test("the spelling check is an explicit content option", () => {
  expect(AstConstraintSchema.safeParse({ c: "spell-scale" }).success).toBe(true);
});

test("the starting pitch and register come from the particular exercise", async () => {
  for (const [tonic, line, alias] of [
    ["A", "a3 b3 c#4 d4", "A3 B3 Cs4 D4"],
    ["F", "f5 g5 a5 bb5", "F5 G5 A5 Bf5"],
    ["C#", "c#5 d#5 e#5 f#5", "Cs5 Ds5 Es5 Fs5"],
    ["Cb", "cb4 db4 eb4 fb4", "Cf4 Df4 Ef4 Ff4"],
  ] as const) {
    const target = `note("${line}")`;
    const asTyped = `note("${alias}")`;
    expect((await check(asTyped, target, major(tonic))).status, tonic).toBe("pass");
    expect((await check(`${asTyped}.octave(-1)`, target, major(tonic))).status, tonic).toBe("fail");
  }
});
async function check(code: string, target = sharp, key = major("E"), strict = true) {
  const exercise: ExerciseOf<"code-modify"> = {
    kind: "code-modify",
    id: "spelling-qa",
    version: 1,
    role: "check",
    prompt: "Spell these four notes in the given key.",
    key,
    skills: [],
    hints: null,
    tests: [],
    code: { starter: 'note("c3")' },
    reference: { bars: 1, solutions: [target] },
    matcher: { m: "events", pitch: "absolute", rhythm: "onsets", durations: false },
    constraints: strict ? [{ c: "spell-scale" }] : [],
    target: { audible: false },
  };
  return gradeExercise({
    exercise,
    response: { code },
    ctx: {
      exerciseGlobalId: "qa/spelling",
      mode: "lesson",
      key: major("C"),
      meter: "4/4",
      bpm: 100,
      params: {},
      attemptNo: 1,
      firstAttempt: true,
      rung: 0,
      tutorHints: 0,
      extraReplays: 0,
      lint: { profile: "graded", unlocked: new Set(), allowPreview: false, meter: "4/4", key: null },
    },
  });
}

test("the sounding spelling counts across changes of case, aliases, grouping and an overwritten part", async () => {
  for (const code of [
    sharp,
    'note("E4 Ds4 Fs4 Gs4")',
    'note("[e4 d#4] [f#4 g#4]")',
    'note("e3 d#3 f#3 g#3").octave(1)',
    'note("e3 d#3 f#3 g#3").transpose(12)',
    'note(seq("e4","d#4","f#4","g#4"))',
    'const idea = "e4 d#4 f#4 g#4"\nnote(idea)',
    'note("e4 d#4 f#4 ab4").note("e4 d#4 f#4 g#4")',
    'muted: note("ab4").gain(0)\nmel: note("e4 d#4 f#4 g#4")',
  ])
    expect((await check(code)).status, code).toBe("pass");
  expect((await check('note("A3 Bf3 D4 Ef4")', flat, major("Bb"))).status).toBe("pass");
});

test("every audible name matters, including later iterations with identical pitch", async () => {
  for (const code of [
    'note("e4 d#4 f#4 Ab4")',
    'note("e4 d#4 f#4 af4")',
    'note("e4 d#4 f#4 <g#4 ab4>")',
    'note("e4 d#4 f#4 g#4").note("e4 d#4 f#4 ab4")',
    'note("e4 eb4 f#4 g#4")',
    'note("fb4 d#4 f#4 g#4")',
  ]) {
    const r = await check(code);
    expect(r.status, code).toBe("fail");
    expect(r.score).toBe(0.5);
    const d = r.diagnostics.find((x) => x.id === "spell.enharmonic");
    expect(d?.where?.noteIds).toHaveLength(1);
    expect(d?.where?.code).toHaveLength(1);
    expect(d?.params.context).toBe("E major");
  }
  const bad = await check('note("a3 a#3 d4 eb4")', flat, major("Bb"));
  expect(bad.diagnostics.find((d) => d.id === "spell.enharmonic")?.params.letter).toBe("B");
  expect((await check('note("e4 d#4 f#4 ab4")', sharp, major("E"), false)).status).toBe("pass");
});

test("numbers, generated pitches and retuned samples do not demonstrate written names", async () => {
  for (const code of [
    'note("64 63 66 68")',
    'n("0 -1 1 2").scale("E4:major")',
    'note("d4 c#4 e4 f#4").transpose(2)',
    'note("e4 d#4 f#4 g#4").note("d4 c#4 e4 f#4").transpose(2)',
    'note("e#b4 d#4 f#4 g#4")',
  ]) {
    const r = await check(code);
    expect(r.status, code).toBe("fail");
    expect(r.diagnostics.map((d) => d.id)).toContain("code.must-call");
  }
  for (const code of [`${sharp}.s("white")`, `${sharp}.s("piano").speed(2)`]) {
    const r = await check(code);
    expect(r.status, code).toBe("fail");
    expect(r.diagnostics.map((d) => d.id)).toContain("code.wrong-sound");
  }
  expect((await check(`${sharp}.s("sine").speed(2)`)).status).toBe("pass");
});

test("correct letters never excuse wrong pitch, octave, order, silence or timing", async () => {
  for (const code of [
    'note("e4 d4 f#4 g#4")',
    'note("e3 d#3 f#3 g#3")',
    'note("d#4 e4 f#4 g#4")',
    'note("[e4 d#4] f#4 g#4")',
    `${sharp}.gain(0)`,
    `${sharp}.s("bd")`,
  ])
    expect((await check(code)).status, code).toBe("fail");
  const oct = await check('note("e4 d#4 f#4 g#5")');
  expect(oct.diagnostics.map((d) => d.id)).toContain("melody.octave");
  expect(oct.diagnostics.map((d) => d.id)).not.toContain("spell.enharmonic");
});
