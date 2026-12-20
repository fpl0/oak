// The first open fixture step hosts a real authored check. Keep the learner profile
// temporary and exercise the same HTTP contracts that the lesson player uses.
import { expect, test } from "bun:test";
import { drawExerciseParams, resolveExerciseParams, type StepState } from "@oak/api";
import U0205 from "../../../content/core/U02/L05/lesson.ts";
import U0310 from "../../../content/core/U03/L10/lesson.ts";
import { fixtureContent } from "../content/fixture.ts";
import { gradeResult, harness } from "../testing/harness.ts";
import { LessonContextAdapter } from "./lessons.ts";
import { ProgressAdapter } from "./progress.ts";

test("the tutor never offers a generator's example as this draw's answer or reuses a previous pass", async () => {
  const content = fixtureContent();
  const id = "U01.L01",
    stepId = "S2";
  const step = content.lessons.find((l) => l.id === id)?.steps.find((s) => s.id === stepId);
  const ex = U0310.steps.find((s) => s.id === "S2")?.exercise;
  if (!step || ex?.kind !== "dictation" || ex.stimulus.src !== "generator") throw Error(id);
  step.kind = "dictate";
  step.exercise = ex;
  const h = await harness({ content });
  try {
    const { repos, content: index } = h.server.deps;
    const tutor = new LessonContextAdapter(index, repos);
    const progress = new ProgressAdapter(repos, index, h.server.deps.services);
    const path = `/api/lessons/${id}/steps/${stepId}`;
    const src = await tutor.step(id, stepId);
    expect(src?.solutions).toEqual([]);
    expect(src?.hints?.[3]).toContain("answer shown");
    const submit = await h.json("POST", `${path}/attempts`, {
      sessionId: null,
      exerciseId: ex.id,
      exerciseVersion: ex.version,
      seriesNo: 0,
      params: {},
      response: { answer: { degrees: ["1", "2", "3"] } },
      result: gradeResult({ exerciseId: `${id}/${ex.id}`, exerciseVersion: ex.version }),
      extraReplays: 0,
      activeMs: 1000,
      tutorAssisted: false,
    });
    expect(submit.status, JSON.stringify(submit.body)).toBe(200);
    expect((await progress.stepState(id, stepId)).passed).toBeTrue();
    const draw = await h.json("POST", `${path}/series`, {});
    expect(draw.body).toMatchObject({ passed: true, seriesNo: 1, attempts: 0 });
    expect(await progress.stepState(id, stepId)).toMatchObject({ passed: false, attempts: 0, rung: 0 });
  } finally {
    await h.close();
  }
});

test("a fresh set survives reload without changing the learner’s credit or the tutor’s answer order", async () => {
  const content = fixtureContent();
  const id = "U01.L01",
    stepId = "S2";
  const step = content.lessons.find((l) => l.id === id)?.steps.find((s) => s.id === stepId);
  const ex = U0205.steps.find((s) => s.exercise?.kind === "all")?.exercise;
  if (!step || ex?.kind !== "all" || !ex.listeningRetakes) throw Error(id);
  step.kind = "ear";
  step.exercise = ex;
  const h = await harness({ content });
  try {
    const { repos, content: index } = h.server.deps;
    const tutor = new LessonContextAdapter(index, repos);
    const progress = new ProgressAdapter(repos, index, h.server.deps.services);
    const path = `/api/lessons/${id}/steps/${stepId}`;
    const globalId = `${id}/${ex.id}`;
    for (let n = 0; n < 3; n++) {
      if (n > 0) expect((await h.req("POST", `${path}/series`)).ok).toBe(true);
      const state = await h.json<StepState>("GET", path);
      expect(state.status).toBe(200);
      expect(state.body).toMatchObject({
        seriesNo: n,
        attempts: 0,
        rung: 0,
        passed: n > 0,
        practiceNext: n > 0,
      });
      const params = drawExerciseParams(ex, globalId, state.body.seriesNo);
      const shown = resolveExerciseParams(ex, params);
      const labels: string[] = [];
      const parts = shown.parts.map((p, i) => {
        if (p.kind !== "identify" || p.answer.ui !== "choice") throw Error(p.id);
        const label = p.answer.options.find((o) => o.id === p.correct.choice?.[0])?.label;
        labels.push(`${i + 1}. ${label}`);
        return { answer: p.correct };
      });
      const src = await tutor.step(id, stepId);
      expect((await progress.stepState(id, stepId)).passed).toBe(false);
      expect(src?.hints?.[3]).toBe(labels.join("\n"));
      const save = await h.json("POST", `${path}/attempts`, {
        sessionId: null,
        exerciseId: ex.id,
        exerciseVersion: ex.version,
        seriesNo: n,
        params,
        response: { parts },
        result: gradeResult({ exerciseId: globalId, exerciseVersion: ex.version }),
        extraReplays: 0,
        activeMs: 1000,
        tutorAssisted: false,
      });
      expect(save.status, JSON.stringify(save.body)).toBe(200);
      const stored = repos.lessons.attemptsOfStep(id, stepId).find((a) => a.seriesNo === n);
      if (!stored) throw Error(globalId);
      // The public attempt summary omits params. Reproduction uses the persisted key.
      expect(
        h.server.deps.db.query("SELECT params_json FROM step_attempts WHERE id = ?").get(stored.id),
      ).toEqual({ params_json: JSON.stringify(params) });
      expect(stored?.practice).toBe(n > 0);
      expect((await progress.stepState(id, stepId)).passed).toBe(true);
      expect(stored?.result?.firstAttempt).toBe(n === 0);
      expect(stored?.exerciseVersion).toBe(ex.version);
      expect(repos.lessons.latestExerciseResult(id, ex.id)?.attemptsToPass).toBe(1);
    }
  } finally {
    await h.close();
  }
});
