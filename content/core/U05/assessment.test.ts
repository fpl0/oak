import { expect, test } from "bun:test";
import type { LessonDef, SessionId } from "@oak/content-kit";
import { ExerciseSchema } from "@oak/content-kit/zod";
import { grade } from "../../validate/harness.ts";
import L01 from "./L01/lesson.ts";
import L02 from "./L02/lesson.ts";
import L03 from "./L03/lesson.ts";
import L04 from "./L04/lesson.ts";
import L05 from "./L05/lesson.ts";
import L09 from "./L09/lesson.ts";

function check(lesson: LessonDef, input: string, modify = false) {
  const kind = modify ? "code-modify" : "code-make";
  const ex = lesson.steps.find((s) => s.exercise?.kind === kind)?.exercise;
  if (!ex || (ex.kind !== "code-make" && ex.kind !== "code-modify")) throw new Error(lesson.id);
  const code = modify
    ? ex.code.starter.replace(/⟪.*?⟫/, input)
    : `setcpm(${lesson.bpm}/4)\n\nchords: ${input}`;
  return grade(
    ex,
    { name: "independent", response: { code }, expect: "pass" },
    lesson,
    lesson.id as SessionId,
  );
}
const piano = (s: string) => `note("<${s}>").s("piano")`;
const triads = "[c3,g3,e4] [b3,d4,g4] [c4,e4,a4] [a3,c4,f4]";
const broken = (pattern: string) =>
  `n("<[0,4,9] [4,8,13] [5,9,14] [3,7,12]>").arp("${pattern}").scale("C3:major").s("piano")`;

test("L01 changing on every beat instead of every bar loses the bass alignment", async () => {
  expect((await check(L01, piano(`[${triads}]`))).passed).toBe(false);
  expect((await check(L01, piano(triads.replace("[b3,d4,g4]", "[b3,d4,g4,f4]")))).passed).toBe(false);
  expect((await check(L01, piano(triads.replace("[b3,d4,g4]", "[[b3,d4,g4] f3]")))).passed).toBe(false);
  expect(
    (
      await check(
        L01,
        piano(
          triads
            .split(" ")
            .map((s) => `[~ ${s} ~ ${s}]`)
            .join(" "),
        ),
      )
    ).passed,
  ).toBe(true);
});
test("L02 and L03 need actual changes, and L09 needs both free bars to be complete", async () => {
  for (const [lesson, pattern] of [
    [L02, "[e3,g3,b3] [b3,e4,g4] [g3,b3,e4] [e3,g3,b3]"],
    [L02, "[d3,f#3,a3] [g3,b3,d4] [d3,f#3,a3] [g3,b3,d4]"],
    [L03, "[e3,g3,b3] [f3,b3,d4] [f3,a3,c4] [g3,b3,d4]"],
    [L09, "[c3,e3,g3] [f3,a3,c4] [d3,f3,a3] g3"],
    [L09, "[c3,e3,g3] [f3,a3,c4] [[e3,g3,b3] [d3,f3,a3]] [g3,b3,d4]"],
  ] as const) {
    expect((await check(lesson, piano(pattern))).passed, lesson.id).toBe(false);
  }
});

test("L04 the named line plays separate notes in every bar and the tool acts on that line", async () => {
  expect((await check(L04, broken("[2,0] 1"))).passed).toBe(false);
  expect((await check(L04, broken("<[0 1] [1 2] 0 0>"))).passed).toBe(false);
  expect((await check(L04, broken("0 1 2").replace("[5,9,14]", "[3,7,12]"))).passed).toBe(false);
  expect(
    (
      await check(
        L04,
        'n("<[0 4 2] [4 8 6] [5 9 7] [3 7 5]>").scale("C3:major").s("piano")\nmel: n("[0,2,4]").arp("0 2").scale("C4:major")',
      )
    ).passed,
  ).toBe(false);
  expect((await check(L04, broken("2 ~ 0 ~"))).passed).toBe(true);
});

const cases: [LessonDef, string][] = [
  [L01, piano(triads)],
  [L02, piano("[e3,g3,b3] [b3,d4,g4] [e3,g3,b3] [a3,c4,f4]")],
  [L03, piano("[e3,g3,b3] [f3,b3,d4] [g3,c4,e4] [f3,b3,d4]")],
  [L04, broken("1 0 2")],
  [L09, piano("[g3,c4,e4] [a3,c4,f4] [e3,g3,b3] [d4,f4,a4]")],
  [L05, piano("[g3,c4,e4] [d3,b3,g4] [c3,e3,a3] [f3,a3,c4]")],
];
for (const [lesson, line] of cases)
  test(`${lesson.id} listens to the chosen instrument and permits creative voicings`, async () => {
    const good = await check(lesson, line);
    expect(good.passed, good.messages?.join("\n")).toBe(true);
    for (const suffix of [".gain(0)", '.s("bd")']) {
      const bad = await check(lesson, line.replace('.s("piano")', suffix));
      expect(bad.passed, suffix).toBe(false);
    }
    expect((await check(lesson, line.replace('.s("piano")', '.s("sine").gain(.2)'))).passed).toBe(true);
  });

for (const [lesson, body] of [
  [L01, "[5,9,14]"],
  [L02, "[d4,a4,f#4]"],
  [L03, "[c4,g#4,e4]"],
  [L09, "[5,9,14] [1,5,10] [4,8,13]"],
  [L05, "[2,7,11]"],
] as const) {
  test(`${lesson.id} an added note after a good opening cannot pass Modify`, async () => {
    const good = await check(lesson, body, true);
    expect(good.passed, good.messages?.join("\n")).toBe(true);
    const bad = body.replace(
      /^\[.*?\]/,
      (stack) => `[${stack}@3 ${lesson === L02 || lesson === L03 ? "b3" : "6"}]`,
    );
    expect((await check(lesson, bad, true)).passed).toBe(false);
  });
}

test("L05 Modify asks for inversion, even in a different register", async () => {
  expect((await check(L05, "[9,11,14]", true)).passed).toBe(true);
});
test("repeating the same notes in rhythm is allowed but another control cannot be inserted into a note box", async () => {
  const repeated = "[d4,a4,f#4]*2";
  expect((await check(L02, repeated, true)).passed).toBe(true);
  const override = await check(L02, `${repeated}").gain(.5).s("piano`, true);
  expect(override.passed).toBe(false);
  expect(override.feedback).toContain("code.edit-outside");
  const changed = await check(L04, '[0 1 2 1]*2").gain(.4).s("piano', true);
  expect(changed.passed).toBe(false);
  expect(changed.feedback).toContain("code.edit-outside");
});

test("L05 the bass really approaches the inversion by step at the join", async () => {
  const late = "[[c3,e3,g3] [g3,c4,e4]] [b2,d3,g3] [a3,c4,e4] [f3,a3,c4]";
  expect((await check(L05, piano(late))).passed).toBe(false);
  const early = "[[g3,c4,e4] [c3,e3,g3]] [b2,d3,g3] [a3,c4,e4] [f4,a4,c5]";
  expect((await check(L05, piano(early))).passed).toBe(true);
  const chords = piano("[c3,e3,g3] [g3,b3,d4] [a3,c4,e4] [f3,a3,c4]");
  const bass = (notes: string) => `${chords}\nbass: note("<${notes}>").s("sine")`;
  expect((await check(L05, bass("[c2 g2] b1 a2 f2"))).passed).toBe(false);
  expect((await check(L05, bass("[g2 c2] b1 a2 f2"))).passed).toBe(true);
});

test("the keyboard allows open spacing but asks for three keys, without an octave doubling", async () => {
  for (const [lesson, notes] of [
    [L01, [53, 60, 69]],
    [L09, [50, 57, 65]],
  ] as const) {
    const ex = (lesson as LessonDef).steps.find((s) => s.exercise?.kind === "keyboard")?.exercise;
    if (!ex) throw new Error(lesson.id);
    const play = (midi: number[]) =>
      grade(
        ex,
        { name: "keys", response: { answer: { midi } }, expect: "pass" },
        lesson,
        lesson.id as SessionId,
      );
    expect((await play([...notes])).passed).toBe(true);
    const twice = await play([notes[0] + 12, ...notes]);
    expect(twice.passed).toBe(false);
    expect(twice.messages?.join("\n")).toMatch(/second/i);
  }
});

test("assessment options survive strict content parsing", () => {
  for (const [lesson] of cases) {
    for (const step of lesson.steps) {
      const e = step.exercise;
      if (!e || !["code-modify", "code-make", "keyboard"].includes(e.kind)) continue;
      const parsed = ExerciseSchema.parse(JSON.parse(JSON.stringify(e)));
      if (e.kind === "code-modify" && parsed.kind === "code-modify") {
        expect(parsed.matcher).toEqual(e.matcher);
        expect(parsed.constraints).toEqual(e.constraints);
      }
      if (e.kind === "code-make" && parsed.kind === "code-make") expect(parsed.rubric).toEqual(e.rubric);
      if (e.kind === "keyboard" && parsed.kind === "keyboard") expect(parsed.expect).toEqual(e.expect);
    }
  }
});
