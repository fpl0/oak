import { expect, test } from "bun:test";
import type { LessonDef, SessionId } from "@oak/content-kit";
import { ExerciseSchema } from "@oak/content-kit/zod";
import { grade } from "../../validate/harness.ts";
import L06 from "./L06/lesson.ts";
import L07 from "./L07/lesson.ts";
import L08 from "./L08/lesson.ts";

function check(lesson: LessonDef, step: number, input: string) {
  const ex = lesson.steps[step - 1]?.exercise;
  if (!ex || (ex.kind !== "code-make" && ex.kind !== "code-modify")) throw new Error(lesson.id);
  const code =
    ex.kind === "code-modify"
      ? ex.code.starter.replace(/⟪.*?⟫/, input)
      : `setcpm(${lesson.bpm}/4)\n\n${input}`;
  return grade(
    ex,
    { name: "independent", response: { code }, expect: "pass" },
    lesson,
    lesson.id as SessionId,
  );
}
const cPath = "<[g3,c4,e4] [a3,c4,f4] [g3,b3,d4] [g3,c4,e4]>";
const gPath = "<[d3,g3,b3] [e3,g3,c4] [d3,f#3,a3] [d3,g3,b3]>";
const putExtra = (s: string) => s.replace(/\[.*?\]/, "[$&@3 f#4]");
const anchor = 'chord("<C F G C>")';
const smooth = "<[c4,e4,g4] [b3,d4,g4]>";
const fourth = "<[c4,e4,g4,c5] [b3,d4,g4,b4]>";
const manual = 'chords: note("<[e3,g3,c4] [d3,g3,b3] [e3,a3,c4] [f3,a3,c4]>").s("piano")';
const named = 'chords: chord("<C G Am F>").voicing().s("piano")';
const bass = 'bass: note("<[c2 d2] g1 [a1 c2] f1>").s("upright")';

test("L06 reading from the staff keeps the complete written rhythm on different pitched instruments", async () => {
  const ex = L06.steps[3]?.exercise;
  if (ex?.kind !== "code-modify") throw new Error(L06.id);
  const line = "<[d2 a2 f2 e2] [g2 c2 e2 a2]>";
  const original = ex.code.starter.replace(/⟪.*?⟫/, line);
  const probe = (code: string) =>
    grade(
      { ...ex, reference: { ...ex.reference, solutions: [original] } },
      { name: "independent", response: { code }, expect: "pass" },
      L06,
      L06.id as SessionId,
    );
  expect((await probe(original)).passed).toBe(true);
  expect((await probe(original.replace("d2", "[d2 ~]"))).passed).toBe(false);
  expect((await probe(original.replace(".lpf(800)", ".clip(0)"))).passed).toBe(false);
  expect((await probe(original.replace("upright", "ebass"))).passed).toBe(true);
});

test("L06 bass accepts varied rhythms and registers but needs a true downbeat root", async () => {
  expect((await check(L06, 6, bass)).passed).toBe(true);
  for (const note of ["b1", "d2", "[~ g1]", "[g1,g#1]", "[g1 d3]"]) {
    expect((await check(L06, 6, bass.replace("g1", note))).passed).toBe(false);
  }
});
test("L07 three smooth voices really means three, even when a fourth also moves smoothly", async () => {
  expect((await check(L07, 4, smooth)).passed).toBe(true);
  expect((await check(L07, 4, fourth)).passed).toBe(false);
  expect((await check(L07, 4, putExtra(smooth))).passed).toBe(false);
});
test("L07 and L08 the same voicing checks apply throughout both keys", async () => {
  for (const [lesson, step, path] of [
    [L07, 5, cPath],
    [L08, 1, gPath],
  ] as const) {
    expect((await check(lesson, step, path)).passed).toBe(true);
    expect((await check(lesson, step, putExtra(path))).passed).toBe(false);
    expect((await check(lesson, step, path.replace(/\[.*?\]/, "[$& $&]"))).passed).toBe(true);
    expect((await check(lesson, step, path.replace(/\[.*?\]/, "[$&*8 f#4]"))).passed).toBe(false);
  }
  const turned = cPath.replace(/\[.*?\]/, "[$&*8 [c4,e4,g4]]");
  expect((await check(L07, 5, turned)).passed).toBe(false);
});
test("L07 and L08 missing thirds, fifths and roots cannot stand in for the whole chord", async () => {
  expect((await check(L07, 6, manual)).passed).toBe(true);
  expect((await check(L08, 7, named)).passed).toBe(true);
  for (const stack of ["[e3,g3,g4]", "[c3,g3,c4]", "[e3,c4,e4]"]) {
    expect((await check(L07, 6, manual.replace("[e3,g3,c4]", stack))).passed).toBe(false);
  }
  expect((await check(L08, 7, named.replace("Am", "A"))).passed).toBe(false);
});
test("L08 replacing hand voicings preserves the other controls", async () => {
  expect((await check(L08, 5, `${anchor}.voicing()`)).passed).toBe(true);
  expect((await check(L08, 5, `${anchor}.dict("triads").voicing()`)).passed).toBe(true);
  expect((await check(L08, 5, `${anchor}.voicing().clip(0)`)).passed).toBe(false);
  expect((await check(L08, 5, `${anchor}.voicing().gain(.3)`)).passed).toBe(false);
});
test("L08 an anchor must be on the chord before voicing, without a second setting replacing it", async () => {
  for (const text of [
    '.anchor("g5").voicing()',
    ".anchor(74).voicing()",
    '.anchor("E5") /*lift*/ .voicing()',
  ]) {
    expect((await check(L08, 6, anchor + text)).passed).toBe(true);
  }
  for (const text of [
    '.anchor("g5").anchor("c3").voicing()',
    '.voicing().anchor("g5")',
    '/* .anchor("g5") */.anchor("c3").voicing()',
  ]) {
    const v = await check(L08, 6, anchor + text);
    expect(v.passed).toBe(false);
    expect(v.feedback).toContain("code.arg-mismatch");
  }
});
test("the assessment checks survive the exercise schema", () => {
  for (const l of [L06, L07, L08])
    for (const { exercise: ex } of l.steps)
      if (ex?.kind === "code-modify" || ex?.kind === "code-make")
        expect(ExerciseSchema.parse(ex)).toEqual(ex);
});
