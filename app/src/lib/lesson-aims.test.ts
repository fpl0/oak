import { expect, test } from "bun:test";
import { syllabus } from "../../../content/syllabus.ts";
import { LESSON_AIMS, learnerObjective } from "./lesson-aims.ts";

test("every lesson has its own listening cue and concrete Make", () => {
  const ids = syllabus.units.flatMap((unit) => unit.lessons.map((lesson) => lesson.id));
  expect(Object.keys(LESSON_AIMS).sort()).toEqual(ids.sort());
  expect(new Set(ids.map((id) => learnerObjective(id))).size).toBe(ids.length);
  for (const id of ids) {
    const pair = LESSON_AIMS[id];
    if (!pair) throw new Error(id);
    for (const sentence of pair) {
      expect(sentence).toMatch(/[.?!]$/);
      expect(sentence.length).toBeLessThan(126);
      expect(sentence.split("\x60").length % 2).toBe(1);
      expect(sentence).not.toMatch(/metadata|rubric|checkpoint|fromSketch|grade[dr]|^I can /);
    }
  }
});
