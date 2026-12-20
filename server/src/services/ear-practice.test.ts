import { afterEach, beforeAll, expect, test } from "bun:test";
import type { SessionSummary, StepState } from "@oak/api";
import { realCourse } from "../testing/course.ts";
import { gradeResult, type Harness, harness } from "../testing/harness.ts";
import { SimLearner } from "../testing/learner.ts";

let content: Awaited<ReturnType<typeof realCourse>>;
let h: Harness;
beforeAll(async () => {
  content = await realCourse();
});
afterEach(async () => {
  await h.close();
});

async function lesson(point: string, lessonId: string) {
  h = await harness({ content, dev: true });
  const me = new SimLearner(h, content);
  await me.api("POST", "/api/dev/seed", { point });
  const plan = await me.today();
  expect(plan).toMatchObject({ mapItemId: lessonId });
  const sessionId = (await me.startSession(plan)).id;
  const set = async (stepId: string, right: number, extra = 0) => {
    const step = me.lesson(lessonId).steps.find((s) => s.id === stepId);
    if (!step?.exercise || !step.earTrials) throw Error("missing guided set");
    const ex = step.exercise;
    const path = `/api/lessons/${lessonId}/steps/${stepId}`;
    const answer = (seriesNo: number, pass: boolean) =>
      me.api("POST", `${path}/attempts`, {
        sessionId,
        exerciseId: ex.id,
        exerciseVersion: ex.version,
        seriesNo,
        params: { earTrialSeed: 17 + seriesNo },
        response: { answer: { degrees: ["1", "1"] } },
        result: gradeResult({
          exerciseId: `${lessonId}/${ex.id}`,
          status: pass ? "pass" : "fail",
          score: pass ? 1 : 0,
        }),
        extraReplays: 0,
        activeMs: 2000,
        tutorAssisted: false,
      });
    for (let i = 0; i < step.earTrials + extra; i++) {
      if (i) await me.api("POST", `${path}/series`);
      const pass = i < right || i >= step.earTrials;
      await answer(i, pass);
      if (!pass) await answer(i, true);
    }
    return me.api<StepState>("GET", path);
  };
  const end = async () => {
    await me.completeLesson(lessonId, sessionId);
    return me.endSession(sessionId);
  };
  return { me, sessionId, set, end };
}

test("three weak interval sets offer one unlocked starting point, with no extra review or retry credit", async () => {
  const { me, sessionId, set, end } = await lesson("after U04.L03", "U04.L04");
  const familyId = "fam.int.in-key";
  const repo = h.server.deps.repos.srs;
  const scheduled = repo.card(familyId)?.card;
  for (const id of ["S2", "S4", "S6"]) {
    const state = await set(id, 0);
    expect(state).toMatchObject({ passed: true, earSet: { answered: 6, firstCorrect: 0 } });
  }
  const before = repo.card(familyId);
  expect(before?.card.reps).toBe(scheduled?.reps);
  expect(before?.card.dueAt).toBe(scheduled?.dueAt);
  const result = await end();
  expect(result.earPractice).toEqual({ familyId, level: 3, answered: 6, firstCorrect: 0 });
  const reload = await me.api<SessionSummary>("GET", `/api/session/${sessionId}/summary`);
  expect(reload.earPractice).toEqual(result.earPractice);
  expect((await me.endSession(sessionId)).earPractice).toEqual(result.earPractice);
  expect(repo.card(familyId)).toEqual(before);
  h.clock.advance(60_000);
  const revisit = await me.api<{ id: string }>("POST", "/api/session/start", {
    kind: "lesson",
    mapItemId: "U04.L04",
    targetMinutes: 20,
  });
  expect((await me.endSession(revisit.id)).earPractice).toBeUndefined();
});

test("a due interval card still records one Again per failed step, independent of the suggested level", async () => {
  const { set, end } = await lesson("after U04.L03", "U04.L04");
  const familyId = "fam.int.in-key";
  const repo = h.server.deps.repos.srs;
  const old = repo.card(familyId);
  if (!old) throw Error("missing interval card");
  const now = h.clock.now().toISOString();
  repo.saveCard({ ...old.card, dueAt: now }, old, now);
  for (const [i, id] of ["S2", "S4", "S6"].entries()) {
    await set(id, 0);
    const card = repo.card(familyId)?.card;
    expect(card?.reps).toBe(old.card.reps + i + 1);
    expect(card?.lastRatings.at(-1)).toBe(1);
  }
  expect((await end()).earPractice?.level).toBe(3);
  expect(repo.card(familyId)?.card.reps).toBe(old.card.reps + 3);
  expect(repo.family(familyId)?.level).toBe(1);
});

test("an earlier degree set keeps its first tries separate from successful extra practice", async () => {
  const { set, end } = await lesson("after U03.L02", "U03.L03");
  await set("S6", 2, 4);
  expect((await end()).earPractice).toEqual({
    familyId: "fam.deg.fet-major",
    level: 2,
    answered: 6,
    firstCorrect: 2,
  });
});

test("a successful set needs no extra invitation", async () => {
  const { set, end } = await lesson("after U03.L02", "U03.L03");
  await set("S6", 4);
  expect((await end()).earPractice).toBeUndefined();
});

test("a guided set above the family's open practice levels cannot open a shortcut", async () => {
  const { set, end } = await lesson("after U04.L02", "U04.L03");
  await set("S5", 0);
  expect((await end()).earPractice).toBeUndefined();
});
