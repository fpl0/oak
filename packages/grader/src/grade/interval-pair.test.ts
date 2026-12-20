import { beforeAll, expect, test } from "bun:test";
import type { ExerciseOf, RubricRule } from "@oak/content-kit";
import { MatcherSchema } from "@oak/content-kit/zod";
import { type GradeContext, gradeExercise, initRealm } from "../index.ts";

beforeAll(async () => {
  await initRealm({ toolbox: [], lockdown: false });
});

const ctx = {
  exerciseGlobalId: "qa/pair",
  mode: "lesson",
  key: { tonic: "C", mode: "major" },
  meter: "4/4",
  bpm: 92,
  params: {},
  attemptNo: 1,
  firstAttempt: true,
  rung: 0,
  tutorHints: 0,
  extraReplays: 0,
  lint: { profile: "graded", unlocked: new Set(), allowPreview: false, meter: "4/4", key: null },
} satisfies GradeContext;
const common = {
  id: "pair-qa",
  version: 1,
  role: "practice" as const,
  prompt: "Play the two lines together.",
  key: ctx.key,
  skills: [],
  hints: null,
  tests: [],
  code: { starter: 'mel: note("c3")' },
};
const lead = 'mel: note("g3 a3 b3 a3")';
const vox = 'vox: note("b3 c4 d4 c4")';
const pair = `${lead}\n${vox}`;
const play = (exercise: ExerciseOf<"code-modify"> | ExerciseOf<"code-make">, code: string) =>
  gradeExercise({ exercise, response: { code: `setcpm(92/4)\n${code}` }, ctx });

const moving = {
  track: "*",
  together: true,
  steps: "diatonic",
  semis: [-5, -2, 2, 5],
  movingPair: true,
};
function make(params: Record<string, unknown> = moving, fn = "transposed-copy"): ExerciseOf<"code-make"> {
  const rule = {
    id: "interval",
    label: "Two parts",
    skills: [],
    required: true,
    rule: "custom",
    fn,
    params,
  } as RubricRule;
  return { ...common, kind: "code-make", bars: [1, 4], saveAs: "sketch", rubric: [rule] };
}
function modify(soundingVoices = true): ExerciseOf<"code-modify"> {
  return {
    ...common,
    kind: "code-modify",
    role: "check",
    reference: { bars: 1, solutions: [pair] },
    target: { audible: true },
    matcher: { m: "events", pitch: "absolute", rhythm: "onsets", durations: false, soundingVoices },
  };
}

test("the paired riff can change track name and register while keeping the pitches that actually play", async () => {
  const phrase = 'mel: note("[g3,b3] [a3,c4] [b3,d4] [a3,c4]").s("piano")';
  const ex: ExerciseOf<"code-modify"> = {
    ...modify(),
    reference: { bars: 1, solutions: [phrase] },
    matcher: {
      m: "events",
      pitch: "octave-free",
      rhythm: "onsets+durations",
      durations: true,
      soundingVoices: "anyTrack",
    },
  };
  expect((await play(ex, phrase.replace("mel:", "vox:"))).status).toBe("pass");
  expect((await play(ex, `${phrase}.speed(.5)`)).status).toBe("pass");
  expect((await play(ex, `${phrase}.speed(1.5)`)).status).toBe("fail");
  expect(MatcherSchema.safeParse(ex.matcher).success).toBe(true);
});

test("a comma between two sounded mini phrases works, another stacked control does not", async () => {
  const ex = make({ miniPair: "some" }, "stack-intervals");
  const duet = 'mel: note("<g3 a3>,<b3 c4>").s("piano")';
  for (const s of [duet, `${duet}.gain(.12)`, `${duet.replace("piano", "triangle")}.speed(0)`]) {
    expect((await play(ex, s)).status).toBe("pass");
  }
  for (const s of [`${duet}.speed(0)`, duet.replace("piano", "white"), `${lead}.s("sine,triangle")`]) {
    expect((await play(ex, s)).status).toBe("fail");
  }
});

test("the Modify match preserves which part plays which pitches, independent of order and articulation", async () => {
  const reversed = `${vox}.gain(.18)\n${lead}.clip(.55)`;
  const swapped = `${lead.replace("mel:", "vox:")}\n${vox.replace("vox:", "mel:")}`;
  const merged = 'mel: note("[g3,b3] [a3,c4] [b3,d4] [a3,c4]")';
  expect((await play(modify(), reversed)).status).toBe("pass");
  expect((await play(modify(), swapped)).status).toBe("fail");
  expect((await play(modify(), merged)).status).toBe("fail");
  expect((await play(modify(false), merged)).status).toBe("pass");
  expect(MatcherSchema.safeParse(modify().matcher).success).toBe(true);
});

for (const exercise of [modify(), make()]) {
  test(`${exercise.kind} grades the sounding voices, allowing soft lines and alternative instruments`, async () => {
    for (const suffix of [".gain(.14)", '.s("sine").speed(0)', '.s("piano").clip(.3)'])
      expect((await play(exercise, pair + suffix)).status, suffix).toBe("pass");
    for (const suffix of [
      ".gain(0)",
      ".velocity(0)",
      ".gain(.02)",
      '.s("piano").speed(0)',
      '.s("piano").speed(2)',
      '.s("white")',
      '.s("bd")',
      ".late(.125)",
    ])
      expect((await play(exercise, pair + suffix)).status, suffix).toBe("fail");
  });
}

test("the moving interval may be over or under, change quality, or enter after a rest", async () => {
  for (const code of [
    pair,
    pair.replace("mel:", "rill:").replace("vox:", "haze:"),
    'mel: note("f4 f5")\nvox: note("d4 d5")',
    'mel: note("~ a4 b4 ~")\nvox: note("~ c4 d4 ~").gain(.2)',
    'mel: note("~ a3 b3 ~")\nvox: note("~ f4 g4 ~").clip(.5)',
    'mel: note("d4 e4 f4 ~")\nvox: note("f4 g4 ab4 ~")',
    'mel: note("<[d4 d4] [a3 c4]>")\nvox: note("<[a4 b4] [f4 a4]>")',
    `${lead}\nvox: note("b4 c5 d5 c5").s("piano").speed(.5)`,
  ])
    expect((await play(make(), code)).status, code).toBe("pass");
});

test("two aligned moving parts are required in the same bar, and an unrelated layer cannot stand in", async () => {
  for (const code of [
    `${lead}\nvox: note("b3 c4 d4 ~")`,
    `${lead}\nvox: note("b3 c4 b4 c4")`,
    `${lead}\nvox: note("b3 c4 d4 c4").gain("1 0 1 1")`,
    'mel: note("c3 c3")\nvox: note("e3 e3")',
    'mel: note("<[g3 a3] ~>")\nvox: note("<~ [b3 c4]>")',
    'mel: note("g3 a3")\nvox: note("g4 a4")',
    `${lead}\nvox: note("c3 c3")\nkeys: note("b3 c4 d4 c4")`,
  ])
    expect((await play(make(), code)).status, code).toBe("fail");
});

test("the Modify interval accepts a softer copy and checks the named move itself", async () => {
  const duo = `${lead}\nvox: note("g3 a3 b3 a3")`;
  const exercise = modify();
  exercise.reference = { bars: 1, solutions: [`${duo}.transpose(7)`] };
  exercise.constraints = [{ c: "named-transpose", from: "mel", to: "vox", feedback: "code.must-use" }];
  for (const arg of ['"P5"', ' "5P" '])
    expect((await play(exercise, `${duo}.transpose(${arg}).gain(.22).clip(.7)`)).status).toBe("pass");
  for (const arg of ["7", '"1P").transpose(7', '7).transpose("1P"', '"3M").transpose(3'])
    expect((await play(exercise, `${duo}.transpose(${arg})`)).status).toBe("fail");
});

test("the named interval makes the audible harmony throughout the riff", async () => {
  const harmony = make({ together: true, minRatio: 1, namedHarmony: true, semis: [-7, -4, 4, 7] });
  const double = 'vox: note("g3 a3 b3 a3")';
  const duo = `${lead}\n${double}`;
  for (const code of [
    `${duo}.transpose("5P")`,
    `${duo}.transpose("P5")`,
    `${duo}.transpose("-3M")`,
    `${duo}.transpose("-5P").s("sawtooth")`,
    `const shift = "5P"\n${duo}.transpose(shift)`,
    'const riff = note("g3 a3 b3 a3")\nmel: riff\nvox: riff.transpose("P5")',
    'const riff = note("g3 a3").transpose("3M")\nmel: riff\nvox: riff.transpose("5P")',
    'mel: n("0 1 2").scale("F3:major")\nvox: n("0 1 2").scale("F3:major").transpose("P5")',
    `${duo}.transpose("<5P 5P>")`,
  ])
    expect((await play(harmony, code)).status, code).toBe("pass");
  for (const code of [
    `${duo}.transpose("1P").transpose(4)`,
    `${duo}.transpose(4)\nkeys: note("a3").transpose("5P")`,
    `${duo}.transpose(4)\n_ghost: note("d3").transpose("3M")`,
    `${duo}.transpose("5P").transpose(-3)`,
    `${duo}.transpose("<5P 7>")`,
    `${duo}.transpose("5P").s("white")`,
    `${duo}.transpose("3M").s("piano").speed(0)`,
    `${duo}.transpose("3M").gain("<1 0>")`,
    `${lead}.gain("<1 0>")\n${double}.transpose("3M")`,
    `${duo}.transpose("3M").gain("<0 1>")\nkeys: note("g3 a3 b3 a3").transpose("3M").gain("<1 0>")`,
  ])
    expect((await play(harmony, code)).status, code).toBe("fail");
});

test("a clash and a transposed reply also need sounding pitches", async () => {
  const release = make({}, "clash-release");
  const chord = 'keys: note("[f3,b3] [g3,d4]")';
  const reply = make({ pairs: [[1, 2]], alone: true, movingPhrase: true, soundingVoices: true });
  const riff = 'mel: note("<[d4 a3] [f4 c4]>")';
  for (const [exercise, code] of [
    [release, chord],
    [reply, riff],
  ] as const) {
    expect((await play(exercise, code)).status).toBe("pass");
    for (const suffix of ['.s("white")', '.s("piano").speed(0)', '.s("bd")'])
      expect((await play(exercise, code + suffix)).status, suffix).toBe("fail");
  }
});
