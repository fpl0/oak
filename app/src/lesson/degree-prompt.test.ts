import { expect, test } from "bun:test";
import { schemas } from "@oak/content-kit";
import { shapeOf } from "./feedback.ts";

test("the Unit 3 major-degree headings and comparison guidance match the public pad choices", async () => {
  for (const [lesson, kind] of [
    ["02", "triad"],
    ["03", "five"],
    ["04", "seven"],
    ["05", "five"],
    ["08", "syllables"],
    ["11", "syllables"],
  ] as const) {
    const module = await import(`../../../content/core/U03/L${lesson}/lesson.ts`);
    const publicStep = schemas.LessonDefSchema.parse(module.default).steps.find(
      (s) =>
        s.exercise?.kind === "identify" &&
        s.exercise.stimulus.src === "generator" &&
        s.exercise.stimulus.family === "fam.deg.fet-major",
    );
    const ex = publicStep?.exercise;
    if (!publicStep || ex?.kind !== "identify" || ex.answer.ui !== "degree-pad")
      throw Error("Missing degree step");
    expect([lesson, shapeOf(ex).majorDegree]).toEqual([lesson, kind]);
    if (lesson === "03" || lesson === "04" || lesson === "05") {
      expect(publicStep.title).toContain(`1 to ${ex.answer.set.length}`);
      expect(publicStep.title).not.toContain("any key");
    }
    expect(shapeOf({ ...ex, answer: { ...ex.answer, sequenceLen: 2 } }).majorDegree).toBeUndefined();
  }
});
