import { expect, test } from "bun:test";
import type { AllEx, AttemptResponse, ParamValues } from "@oak/api";
import { evaluateForGrading, gradeExercise } from "@oak/grader";
import U1101 from "../../../content/core/U11/L01/lesson.ts";
import U1201 from "../../../content/core/U12/L01/lesson.ts";
import { answerFeedback, renderer, revealValue, viewFor } from "./feedback.ts";
import { type GradeEnv, type GraderDeps, gradeStep, NEUTRAL_PROFILE } from "./grading.ts";
import { answerSpecOf, stepParams, withParams } from "./model.ts";
import { tutorAnswerOf } from "./public.ts";

const deps: GraderDeps = {
  grade: (req) => gradeExercise(req),
  evaluate: (code, bars, meter) => evaluateForGrading(code, { mode: "lesson", bars, lint: null, meter }),
};

function answers(ex: AllEx): AttemptResponse {
  return {
    parts: ex.parts.map((p) => {
      if (p.kind !== "identify") throw Error(p.id);
      return { answer: p.correct };
    }),
  };
}

for (const lesson of [U1101, U1201])
  test(`${lesson.id} displays, grades and replays one stable answer order`, async () => {
    const ex = lesson.steps.find((s) => s.exercise?.kind === "all")?.exercise;
    if (ex?.kind !== "all" || !ex.listeningRetakes) throw Error(lesson.id);
    const env: GradeEnv = {
      ownerId: lesson.id,
      key: lesson.key,
      bpm: lesson.bpm,
      meter: lesson.meter,
      unlocked: new Set(),
      allowPreview: false,
      profile: NEUTRAL_PROFILE,
    };
    const check = (exercise: AllEx, response: AttemptResponse, params: ParamValues) =>
      gradeStep(deps, env, exercise, response, { params, attemptNo: 1, rung: 0, extraReplays: 0 });
    const opening = answers(ex);
    expect(withParams(ex, {}).parts).toEqual(ex.parts);
    expect((await check(ex, opening, {})).status).toBe("pass");
    const sets = ["opening", ...ex.listeningRetakes.map((t) => t.id)];
    for (const series of [0, 1, 2, 3, 4]) {
      const params = stepParams(lesson.id, ex, series);
      expect(params).toEqual({ listeningSet: sets[series % sets.length] });
      const shown = withParams(ex, params);
      const right = answers(shown);
      expect(withParams(ex, stepParams(lesson.id, ex, series))).toEqual(shown);
      // Browser checks the displayed exercise. A saved attempt carries only its key and params.
      expect((await check(shown, right, params)).status).toBe("pass");
      expect((await check(ex, right, params)).status).toBe("pass");
      // The server's grade endpoint has the original exercise with stored params.
      const replay = await gradeStep(
        { ...deps, grade: (req) => gradeExercise({ ...req, exercise: ex }) },
        env,
        shown,
        right,
        { params, attemptNo: 1, rung: 0, extraReplays: 0 },
      );
      expect(replay.status).toBe("pass");
      expect(withParams({ ...ex, listeningRetakes: [...ex.listeningRetakes].reverse() }, params)).toEqual(
        shown,
      );
      expect(tutorAnswerOf(shown, right, {})).toMatchObject({ kind: "slots" });
      if (params.listeningSet === "opening") continue;
      const stale = await check(ex, opening, params);
      expect(stale.status).toBe("fail");
      expect(stale.exerciseVersion).toBe(ex.version);
      expect(stale.diagnostics.some((d) => d.where?.slot !== undefined)).toBe(true);
      expect(tutorAnswerOf(shown, right, {})).not.toEqual(tutorAnswerOf(shown, opening, {}));
      const render = renderer((d, text) => text?.[d.id] ?? d.id, stale, shown);
      expect(viewFor(stale, 0, false, render).issues.every((i) => !i.fix)).toBe(true);
      for (const diagnostic of stale.diagnostics) {
        const part = shown.parts[Number(diagnostic.where?.slot) - 1];
        if (part?.kind !== "identify") throw Error("unplaced finding");
        expect(render(diagnostic)).toBe(part.feedbackText?.[diagnostic.id] ?? "");
      }
      for (const part of shown.parts) {
        if (part.kind !== "identify") throw Error(part.id);
        const spec = answerSpecOf(part);
        const reveal = revealValue(part, spec, null);
        expect(answerFeedback({ result: null, rung: 4, spec, reveal, checking: false })).toMatchObject({
          state: "revealed",
          correct: part.correct.choice ?? part.correct.qualities,
        });
      }
    }
    expect(() => withParams(ex, { listeningSet: "missing" })).toThrow("Unknown listening set");
  });
