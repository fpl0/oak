import { afterEach, beforeEach, expect, test } from "bun:test";
import type { LessonProgress, LessonSteps, StepAttemptResult, StepState } from "@oak/api";
import { createServer } from "../app.ts";
import { testConfig } from "../config.ts";
import { fixtureContent } from "../content/fixture.ts";
import { gradeResult, type Harness, harness } from "../testing/harness.ts";
import { SimLearner } from "../testing/learner.ts";

const lessonId = "U01.L01";
const stepId = "S2";
const exerciseId = "ear-fixture";
const lesson = `/api/lessons/${lessonId}`;
const path = `${lesson}/steps/${stepId}`;
let h: Harness;

function course(trials?: number) {
  const content = fixtureContent();
  const step = content.lessons.find((l) => l.id === lessonId)?.steps.find((s) => s.id === stepId);
  if (!step) throw new Error("Missing synthetic step");
  step.kind = "ear";
  if (trials !== undefined) step.earTrials = trials;
  step.exercise = {
    id: exerciseId,
    kind: "identify",
    role: "check",
    version: 1,
    prompt: "Choose the note.",
    skills: [{ skill: "R03", w: 1 }],
    hints: null,
    tests: [],
    stimulus: { src: "generator", family: "fam.ear.fixture", level: 1 },
    cue: { context: "none", countInBars: 0, click: false, replays: -1 },
    answer: { ui: "degree-pad", set: ["1", "2"], syllables: false },
    correct: {},
  };
  return content;
}

beforeEach(async () => {
  h = await harness({ content: course(3) });
});
afterEach(async () => {
  await h.close();
});

async function restart(trials?: number) {
  await h.server.close();
  h.server = await createServer({
    config: testConfig(h.dir),
    content: course(trials),
    graders: { learner: () => h.learner, tutor: () => h.tutorHost },
    clock: h.clock,
    tutor: false,
    env: {},
    log: () => {},
    validateResponses: true,
  });
}

async function answer(
  seriesNo: number,
  status: "pass" | "fail" | "error" | "ungraded",
  earTrialSeed?: number | string,
) {
  const result = gradeResult({
    exerciseId: `${lessonId}/${exerciseId}`,
    score: status === "pass" ? 1 : 0,
    status,
  });
  const reply = await h.json<StepAttemptResult>("POST", `${path}/attempts`, {
    sessionId: null,
    exerciseId,
    exerciseVersion: 1,
    seriesNo,
    params: earTrialSeed === undefined ? null : { earTrialSeed },
    response: { answer: { degrees: [status === "pass" ? "1" : "2"] } },
    result,
    extraReplays: 0,
    activeMs: 2000,
    tutorAssisted: false,
  });
  expect(reply.status).toBe(200);
  return reply.body;
}

const next = async () => (await h.json<StepState>("POST", `${path}/series`)).body;
const state = async () => (await h.json<StepState>("GET", path)).body;
const set = (
  answered: number,
  currentAnswered: boolean,
  firstCorrect: number,
  seed: number | null = null,
) => ({
  answered,
  currentAnswered,
  firstCorrect,
  ...(currentAnswered && { currentSeed: seed }),
});

test("the first graded draw retains its seed through retries, reload and a new series", async () => {
  const seed = 4_109_832_778;
  expect((await answer(0, "error", 8)).state.earSet).toEqual(set(0, false, 0));
  expect((await answer(0, "fail", seed)).state.earSet).toEqual(set(1, true, 0, seed));
  expect((await answer(0, "pass", 403)).state.earSet).toEqual(set(1, true, 0, seed));
  await restart(3);
  const loaded = await h.json<LessonSteps>("GET", `${lesson}/steps`);
  expect(loaded.body.steps.find((s) => s.stepId === stepId)?.earSet).toEqual(set(1, true, 0, seed));
  expect((await next()).earSet).toEqual(set(1, false, 0));
  expect((await answer(1, "pass", 0)).state.earSet).toEqual(set(2, true, 1, 0));
  await next();
  expect((await answer(2, "pass", "legacy")).state.earSet).toEqual(set(3, true, 2, null));
});

test("series count only a first graded answer, including practice, across a server restart", async () => {
  const other = await h.json<StepState>("GET", `${lesson}/steps/S1`);
  expect(other.body.earSet).toBeUndefined();
  expect((await state()).earSet).toEqual(set(0, false, 0));
  expect((await answer(0, "error")).state.earSet).toEqual(set(0, false, 0));
  const miss = await answer(0, "fail");
  expect(miss.state).toMatchObject({ earSet: set(1, true, 0), passed: false, attempts: 1 });
  const retry = await answer(0, "pass");
  expect(retry.state).toMatchObject({ earSet: set(1, true, 0), passed: true, attempts: 2 });
  expect(retry.evidence).toEqual([expect.objectContaining({ sourceKind: "retry", weight: 0.3 })]);
  expect((await next()).earSet).toEqual(set(1, false, 0));
  expect((await next()).earSet).toEqual(set(1, false, 0));
  const fresh = await answer(2, "pass");
  expect(fresh).toMatchObject({
    state: { earSet: set(2, true, 1), seriesNo: 2, passed: true, attempts: 1, result: retry.state.result },
    attempt: { practice: true },
    evidence: [],
    reviews: [],
  });
  expect((await answer(2, "fail")).state.earSet).toEqual(set(2, true, 1));
  await restart(3);
  const loaded = await h.json<LessonSteps>("GET", `${lesson}/steps`);
  expect(loaded.body.steps.find((s) => s.stepId === stepId)).toEqual(await state());
  expect(await state()).toMatchObject({ earSet: set(2, true, 1), seriesNo: 2, attempts: 2, passed: true });
  const repo = h.server.deps.repos.lessons;
  expect(repo.attemptsOfStep(lessonId, stepId)).toHaveLength(5);
  expect(repo.earSeries(lessonId, stepId, exerciseId)).toEqual([
    expect.objectContaining({ seriesNo: 0, passed: false, adjusted: 0, degrees: ["2"] }),
    expect.objectContaining({
      seriesNo: 2,
      passed: true,
      adjusted: 1,
      degrees: ["1"],
      revealed: false,
      tutorAssisted: false,
      modality: "normal",
    }),
  ]);
});

async function dispute(attempt: StepAttemptResult["attempt"]) {
  const report = await h.json("POST", "/api/qa/reports", {
    kind: "lesson-step",
    lessonId,
    stepId,
    exerciseId,
    exerciseVersion: 1,
    familyId: null,
    trialSeed: null,
    params: null,
    response: { answer: { degrees: ["2"] } },
    gradeResult: null,
    hintRung: 0,
    note: "Synthetic grading dispute",
    attemptId: attempt.id,
  });
  expect(report.status).toBe(200);
}

test("a dispute removes only the disputed grade, falling through to the next valid answer of that series", async () => {
  const first = await answer(0, "fail");
  const second = await answer(0, "pass");
  await next();
  const last = await answer(1, "fail");
  expect(last.state.earSet).toEqual(set(2, true, 0));
  await dispute(first.attempt);
  expect((await state()).earSet).toEqual(set(2, true, 1));
  await dispute(last.attempt);
  expect((await state()).earSet).toEqual(set(1, false, 1));
  await dispute(second.attempt);
  expect(await state()).toMatchObject({ earSet: set(0, false, 0), passed: true, attempts: 1 });
  expect((await answer(1, "ungraded")).state.earSet).toEqual(set(0, false, 0));
  expect((await answer(1, "pass")).state.earSet).toEqual(set(1, true, 1));
});

const wrap = async (id = stepId) =>
  (
    await h.json<LessonProgress>("PUT", `${lesson}/position`, {
      sessionId: null,
      stepId: id,
      splitPart: null,
      wrapped: true,
    })
  ).body;

test("wrapping on a graded listening set resumes there after passing, until the set is answered", async () => {
  await answer(0, "pass");
  expect((await wrap()).currentStep).toBe(stepId);
  await next();
  expect((await wrap()).currentStep).toBe(stepId);
  await answer(1, "fail");
  expect((await wrap()).currentStep).toBe(stepId);
  await next();
  const last = await answer(2, "fail");
  expect(last.state).toMatchObject({ passed: true, earSet: set(3, true, 1) });
  expect((await wrap()).currentStep).toBe("S9");
  await next();
  expect((await answer(3, "pass")).state.earSet).toEqual(set(4, true, 2));
});

test("playing part A and wrapping part-way through a set do not finish part A", async () => {
  const position = async (wrapped: boolean) =>
    (
      await h.json<LessonProgress>("PUT", `${lesson}/position`, {
        sessionId: null,
        stepId,
        splitPart: "A",
        wrapped,
      })
    ).body;
  expect(await position(false)).toMatchObject({ currentStep: stepId, splitPart: null });
  await answer(0, "pass");
  await next();
  expect(await position(true)).toMatchObject({ currentStep: stepId, splitPart: null });
  await restart(3);
  expect((await h.json<LessonSteps>("GET", `${lesson}/steps`)).body.progress).toMatchObject({
    currentStep: stepId,
    splitPart: null,
  });
  expect((await state()).earSet?.answered).toBe(1);
});

test("an older active-half marker and a sketch keep a partial guided set at its midpoint", async () => {
  const me = new SimLearner(h, course(3));
  await answer(0, "pass", 0);
  await next();
  await me.sketch("Quick sketch", "lesson-make", lessonId, null);
  const repo = h.server.deps.repos.lessons;
  const prior = repo.progress(lessonId);
  if (!prior) throw new Error("Missing progress");
  repo.saveProgress({ ...prior, currentStep: stepId, splitPart: "A" });
  const progress = (await h.json<LessonSteps>("GET", `${lesson}/steps`)).body.progress;
  expect(progress).toMatchObject({ currentStep: stepId, splitPart: null });
});

test("a saved part A from before guided questions retains its place after the update", async () => {
  await restart();
  await answer(0, "pass");
  await new SimLearner(h, course()).sketch("Quick sketch", "lesson-make", lessonId, null);
  const repo = h.server.deps.repos.lessons;
  const prior = repo.progress(lessonId);
  if (!prior) throw new Error("Missing progress");
  repo.saveProgress({ ...prior, currentStep: stepId, splitPart: "A" });
  await restart(3);
  const progress = (await h.json<LessonSteps>("GET", `${lesson}/steps`)).body.progress;
  expect(progress).toMatchObject({ currentStep: "S9", splitPart: "A" });
});

test("older active-half markers keep their place on either side of the midpoint", async () => {
  await answer(0, "pass");
  const repo = h.server.deps.repos.lessons;
  const prior = repo.progress(lessonId);
  if (!prior) throw new Error("Missing progress");
  const read = async () => (await h.json<LessonSteps>("GET", `${lesson}/steps`)).body.progress;
  for (const id of ["S1", stepId]) {
    repo.saveProgress({ ...prior, currentStep: id, splitPart: "A" });
    expect(await read()).toMatchObject({ currentStep: id, splitPart: null });
  }
  repo.saveProgress({ ...prior, currentStep: "S9", splitPart: "B" });
  expect(await read()).toMatchObject({ currentStep: "S9", splitPart: "A" });
  const again = await h.json<LessonProgress>("PUT", `${lesson}/position`, {
    sessionId: null,
    stepId: "S9",
    splitPart: "B",
    wrapped: false,
  });
  expect(again.body).toMatchObject({ currentStep: "S9", splitPart: "A" });
});

test("wrapping on a later step never pulls a prior pass back into a newly guided set", async () => {
  await restart();
  await answer(0, "pass");
  expect((await wrap("S9")).currentStep).toBe("S9");
  await restart(3);
  expect((await state()).earSet).toEqual(set(1, true, 1));
  expect((await wrap("S9")).currentStep).toBe("S9");
  expect((await state()).passed).toBe(true);
});

test("adding a guided set retains completed lessons, prior passes and the original counted result", async () => {
  await restart();
  const pass = await answer(0, "pass");
  expect(pass.state.earSet).toBeUndefined();
  const repo = h.server.deps.repos.lessons;
  const prior = repo.progress(lessonId);
  if (!prior) throw new Error("Missing progress");
  const completed = {
    ...prior,
    status: "completed" as const,
    completedVersion: 1,
    completedAt: prior.updatedAt,
    currentStep: "S9",
  };
  repo.saveProgress(completed);
  await restart(3);
  const loaded = await h.json<LessonSteps>("GET", `${lesson}/steps`);
  expect(loaded.body.progress).toEqual(completed);
  expect(await state()).toMatchObject({
    passed: true,
    practiceNext: true,
    earSet: set(1, true, 1),
    result: pass.state.result,
  });
  await next();
  const replay = await answer(1, "fail");
  expect(replay).toMatchObject({
    attempt: { practice: true },
    state: { passed: true, earSet: set(2, true, 1), result: pass.state.result },
    evidence: [],
    reviews: [],
  });
  expect(await wrap()).toMatchObject({
    status: "completed",
    completedVersion: 1,
    completedAt: completed.completedAt,
  });
});
