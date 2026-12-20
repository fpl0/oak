import { expect, test } from "bun:test";
import type { StepState } from "@oak/api";
import { realCourse } from "../testing/course.ts";
import { gradeResult, harness } from "../testing/harness.ts";

test("a revealed investigation can compare only the latest picks in its exercise version and series", async () => {
  const h = await harness({ content: await realCourse() });
  try {
    const lesson = "U03.L11";
    const step = "S2";
    const { repos, services } = h.server.deps;
    const { course } = services;
    repos.lessons.saveProgress({ ...services.gates.lessonProgress(lesson), status: "in_progress" });
    const ex = course.step(lesson, step).exercise;
    if (ex?.kind !== "run-investigate") throw Error("missing investigation");
    const picks = (number: number) => ({
      parts: [{ answer: { choice: ["bar-6"] } }, { answer: { number } }],
    });
    const check = (number: number) =>
      course.attempt(lesson, step, {
        sessionId: null,
        exerciseId: ex.id,
        exerciseVersion: ex.version,
        seriesNo: 0,
        params: null,
        response: picks(number),
        result: gradeResult({ exerciseId: `${lesson}/${ex.id}`, exerciseVersion: ex.version, score: 0 }),
        activeMs: 2000,
        extraReplays: 0,
        tutorAssisted: false,
      });
    const state = async () => (await h.json<StepState>("GET", `/api/lessons/${lesson}/steps/${step}`)).body;
    await check(971);
    await check(970);
    for (let i = 0; i < 3; i++) course.hint(lesson, step, { reveal: false });
    expect(await state()).not.toHaveProperty("revealedPicks");
    course.hint(lesson, step, { reveal: true });
    const before = repos.lessons.attemptsOfStep(lesson, step);
    expect(await state()).toMatchObject({ rung: 4, passed: false, revealedPicks: picks(970) });
    expect(repos.lessons.attemptsOfStep(lesson, step)).toEqual(before);
    const update = repos.db.query(
      "UPDATE step_attempts SET exercise_version = ?, series_no = ? WHERE lesson_id = ? AND step_id = ?",
    );
    update.run(ex.version + 1, 0, lesson, step);
    expect(await state()).not.toHaveProperty("revealedPicks");
    update.run(ex.version, 1, lesson, step);
    expect(await state()).not.toHaveProperty("revealedPicks");
    update.run(ex.version, 0, lesson, step);
    const last = before.at(-1);
    if (!last) throw Error("missing second check");
    repos.lessons.markDisputed(last.id);
    expect(await state()).not.toHaveProperty("revealedPicks");
  } finally {
    await h.close();
  }
});
