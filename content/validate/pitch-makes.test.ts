import { beforeAll, expect, test } from "bun:test";
import type { LessonDef } from "@oak/content-kit";
import { gradeExercise, initRealm } from "@oak/grader";
import verse from "../core/U03/L02/lesson.ts";
import reach from "../core/U03/L03/lesson.ts";
import lift from "../core/U03/L04/lesson.ts";
import { toolbox } from "../toolbox.ts";
import { unlockedFor } from "./harness.ts";

beforeAll(async () => {
  await initRealm({ toolbox: [...toolbox], lockdown: false });
});

async function brief(lesson: LessonDef, line: string) {
  const exercise = lesson.steps.at(-1)?.exercise;
  if (exercise?.kind !== "code-make") throw new Error("Missing Make");
  const { id, meter, key, bpm } = lesson;
  const result = await gradeExercise({
    exercise,
    response: { code: `setcpm(${bpm}/4)\n${line}` },
    ctx: {
      exerciseGlobalId: `${id}/${exercise.id}`,
      mode: "lesson",
      key,
      meter,
      bpm,
      params: {},
      attemptNo: 1,
      firstAttempt: true,
      rung: 0,
      tutorHints: 0,
      extraReplays: 0,
      lint: { profile: "graded", unlocked: unlockedFor(id), allowPreview: false, meter, key },
    },
  });
  expect(result.rubric?.length).toBeGreaterThan(0);
  return result.status;
}
const tune = (nums: string) => `mel: n("${nums}").scale("C4:major").s("piano")`;

test("a degree first heard after the handoff cannot fill the verse or lead-in", async () => {
  expect(await brief(verse, tune("<0 4 0 4 0 4 0 2>"))).toBe("pass");
  expect(await brief(verse, tune("<0 4 0 4 0 4 0 4 2>"))).toBe("fail");
  expect(await brief(lift, tune("<5 4 4 6>"))).toBe("pass");
  expect(await brief(lift, tune("<5 4 4 4 6>"))).toBe("fail");
});
test("the scale can extend in either direction, including a direct numeric input", async () => {
  expect(await brief(reach, tune("3 -2 1"))).toBe("pass");
  expect(await brief(reach, tune("8 2 4").replace("C4", "E3"))).toBe("pass");
  expect(await brief(reach, 'mel: n(8).scale("G3:major").s("piano")')).toBe("pass");
});
for (const [what, line] of Object.entries({
  multiplier: tune("2*8 4"),
  transposedMultiplier: `${tune("2*8 4")}.transpose(12)`,
  muted: `${tune("3 8 4")}.gain("1 0 1")`,
  late: tune("<0 2 4 3 8>"),
  bass: `${tune("2 4")}\nbass: n("8 2").scale("G2:major")`,
  drums: `${tune("2 4")}\nhats: n("8 1").s("hh")`,
  transpose: `${tune("1 4 2")}.transpose(12)`,
  separateNumber: 'mel: n(1).scale("C4:major").transpose(12)\nbass: n(8).scale("C3:major")',
})) {
  test(`an outlying n must be heard in this melody (${what})`, async () => {
    expect(await brief(reach, line)).toBe("fail");
  });
}
