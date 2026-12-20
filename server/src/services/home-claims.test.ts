import { afterEach, beforeAll, beforeEach, expect, test } from "bun:test";
import {
  CheckpointSubmitSchema,
  type DrillFinish,
  type DrillSession,
  type ProgressReport,
  type SessionSummary,
} from "@oak/api";
import { realCourse } from "../testing/course.ts";
import { gradeResult, type Harness, harness } from "../testing/harness.ts";
import { SimLearner } from "../testing/learner.ts";

const lesson = "U03.L01";
const family = "fam.deg.tonic";
const skill = "E03";
const claim = "cd.hear.home";
let h: Harness;
let real: Awaited<ReturnType<typeof realCourse>>;
beforeAll(async () => {
  real = await realCourse();
});
beforeEach(async () => {
  h = await harness({ content: real });
  const { repos, services } = h.server.deps;
  repos.lessons.saveProgress({ ...services.gates.lessonProgress(lesson), status: "in_progress" });
});
afterEach(async () => {
  await h.close();
});

const history = () => h.server.deps.repos.cando.history(claim);
async function ear(score: number, extraReplays = 0) {
  const { course } = h.server.deps.services;
  const ex = course.step(lesson, "S6").exercise;
  if (!ex) throw Error("missing Ear");
  return course.attempt(lesson, "S6", {
    sessionId: null,
    exerciseId: ex.id,
    exerciseVersion: ex.version,
    seriesNo: course.stepState(lesson, "S6").seriesNo,
    params: null,
    response: { answer: { choice: ["synthetic"] } },
    result: gradeResult({ exerciseId: `${lesson}/${ex.id}`, exerciseVersion: ex.version, score }),
    extraReplays,
    activeMs: 2000,
    tutorAssisted: false,
  });
}

async function finishLesson() {
  await h.server.deps.services.course.complete(
    lesson,
    { sessionId: null, sketchId: "", lessonVersion: 1, contentHash: "qa", splitPart: null },
    { sketchOptional: true },
  );
  expect(history().map((c) => c.status)).toEqual(["emerging"]);
}

async function warmup(hits: number, misses: "wrong" | "retry" | "show" = "wrong", level = 1) {
  h.clock.advanceDays(1);
  const learner = new SimLearner(h, real);
  const session = h.server.deps.services.sessions.start({
    kind: "lesson",
    mapItemId: "U03.L02",
    targetMinutes: 20,
    tabId: "tab_0000000000000001",
  });
  h.clock.advance(1000);
  const path = "/api/drills/sessions";
  const set = await learner.api<DrillSession>("POST", path, {
    sessionId: session.id,
    purpose: "srs",
    familyIds: [family],
    warmupItemId: `${session.day}:w:0`,
  });
  expect(set.trialsPlanned).toBe(5);
  expect(set.levels[family]).toBe(level);
  expect(set.openCategories[family]).toContain("phrase-1");
  const trials = Array.from({ length: set.trialsPlanned }, (_, idx) => ({
    idx,
    familyId: family,
    seed: idx,
    level: set.levels[family],
    category: "phrase-1",
    params: {},
    response: {
      answer: misses === "show" && idx >= hits ? null : { choice: ["synthetic"] },
      taps: null,
      sung: null,
      skipped: false,
    },
    revealed: misses === "show" && idx >= hits,
    credit: Number(idx < hits),
    correct: idx < hits,
    rtMs: 3000,
    replays: 0,
    centsError: null,
    confusion: null,
    at: h.clock.now().toISOString(),
  }));
  await learner.api("POST", `${path}/${set.id}/trials`, { trials });
  if (misses === "retry") {
    await learner.api("POST", `${path}/${set.id}/trials`, {
      trials: trials.slice(hits).map((t) => ({ ...t, correct: true, credit: 1, retries: 1 })),
    });
  }
  const result = await learner.api<DrillFinish>("POST", `${path}/${set.id}/finish`);
  expect(result.streak.todayQualified).toBe(true);
  const summary = await learner.api<SessionSummary>("POST", `/api/session/${session.id}/end`, {
    wrappedEarly: false,
    phaseMs: { warmup: 15000, main: 0, make: 0, coda: 0 },
  });
  return { result, changes: summary.canDo.filter((c) => c.candoId === claim), summary };
}

test("Coda keeps a weak review visible without re-awarding a fading claim, even after a later success", async () => {
  await ear(1);
  await finishLesson();
  await warmup(5);
  await warmup(1);
  h.clock.advanceDays(90);
  const { services } = h.server.deps;
  expect(services.cando.list().find((e) => e.candoId === claim)?.status).toBe("fading");
  services.cando.evaluate({ skills: [skill], evidence: { kind: "lesson", id: lesson } });
  const guided = await warmup(1, "show");
  expect(guided.changes).toEqual([]);
  expect(guided.summary.hearingReviews).toEqual([{ candoId: claim, credit: 0.2 }]);
  const weak = await warmup(3, "retry");
  expect(weak.changes).toEqual([]);
  expect(weak.summary.hearingReviews).toEqual([{ candoId: claim, credit: 0.6 }]);
  const clear = await warmup(5);
  expect(clear.changes).toMatchObject([{ previous: "fading", status: "solid" }]);
  expect(clear.summary.hearingReviews).toEqual([]);
  expect(services.sessions.summary(weak.summary.session.id).hearingReviews).toEqual(
    weak.summary.hearingReviews,
  );
  expect(services.sessions.summary(clear.summary.session.id).canDo).toEqual(clear.summary.canDo);
});

test("a legacy Again restoration stays in history, then a later independent review earns the recovery", async () => {
  await ear(1);
  await finishLesson();
  await warmup(5);
  await warmup(1);
  h.clock.advanceDays(90);
  const { services, repos } = h.server.deps;
  services.cando.evaluate({ skills: [skill], evidence: { kind: "lesson", id: lesson } });
  const weak = await warmup(1, "retry");
  const old = repos.cando.append({
    candoId: claim,
    status: "solid",
    evidenceKind: "set",
    evidenceId: weak.result.session.id,
    at: h.clock.now().toISOString(),
  });
  const { hearingReviews: _, ...legacy } = weak.summary;
  const { id, endedAt, activeMinutes } = legacy.session;
  if (!endedAt) throw new Error("Missing session end");
  repos.sessions.end(id, endedAt, activeMinutes, { ...legacy, canDo: [old] });
  const snapshot = history();
  expect(services.cando.list().find((e) => e.candoId === claim)?.status).toBe("fading");
  expect(services.sessions.summary(id).hearingReviews).toEqual([{ candoId: claim, credit: 0.2 }]);
  expect(history()).toEqual(snapshot);
  expect(repos.sessions.summary(id)).toMatchObject({ canDo: [{ status: "solid" }] });
  const fresh = await warmup(5);
  expect(fresh.changes).toMatchObject([{ previous: "fading", status: "solid" }]);
  expect(services.sessions.summary(id).hearingReviews).toEqual([{ candoId: claim, credit: 0.2 }]);
  expect(history().slice(0, snapshot.length)).toEqual(snapshot);
});

test("revealing the entire set after a gap gives no new evidence or recovery", async () => {
  await ear(1);
  await finishLesson();
  await warmup(5);
  await warmup(1);
  const earned = history();
  h.clock.advanceDays(90);
  const shown = await warmup(0, "show");
  expect(shown.result.evidence).toEqual([]);
  expect(h.server.deps.services.cando.list().find((e) => e.candoId === claim)?.status).toBe("fading");
  expect(history()).toEqual(earned);
  expect(shown.summary.hearingReviews).toEqual([{ candoId: claim, credit: 0 }]);
});

test("repeated corrections and a single answer with four reveals do not make a strong hearing day", async () => {
  await ear(1);
  await finishLesson();
  for (const hits of [2, 1]) {
    const weak = await warmup(hits, "retry");
    expect(weak.result.meanCredit).toBe(hits / 5);
    expect(weak.changes).toEqual([]);
  }
  const guided = await warmup(1, "show");
  expect(guided.result.meanCredit).toBe(0.2);
  // The actual answer still earns ordinary skill evidence. Reveals earn none.
  expect(guided.result.evidence).toMatchObject([{ skillId: skill, score: 1 }]);
  expect(guided.changes).toEqual([]);
  expect(history().map((c) => c.status)).toEqual(["emerging"]);
  expect((await warmup(5)).changes).toMatchObject([{ status: "solid", evidenceKind: "set" }]);
});

test("Progress keeps the date the ear skill first appeared when its status changes", async () => {
  await ear(1);
  await finishLesson();
  await warmup(5);
  const [first, latest] = history();
  expect(first?.at).not.toEqual(latest?.at);
  const { body } = await h.json<ProgressReport>("GET", "/api/progress");
  expect(body.canDo.find((entry) => entry.candoId === claim)).toMatchObject({
    firstAt: first?.at,
    at: latest?.at,
    status: "solid",
  });
});

test("a successful retry and a later perfect set earn the claim, even while the family is at level one", async () => {
  const { repos, services } = h.server.deps;
  await ear(0);
  await ear(1);
  expect(services.course.newSeries(lesson, "S6").practiceNext).toBe(true);
  expect((await ear(1)).evidence).toEqual([]);
  await finishLesson();
  const weak = await warmup(3);
  expect(weak.result.reviews.map((r) => r.rating)).toEqual(["Again"]);
  expect(weak.changes).toEqual([]);
  expect(repos.srs.family(family)).toMatchObject({ level: 1, promoDay: null });
  const strong = await warmup(5);
  expect(strong.changes).toMatchObject([{ status: "solid", evidenceKind: "set" }]);
  expect(repos.mastery.evidenceOf(skill)).toMatchObject([
    { sourceKind: "step", score: 0, weight: 1 },
    { sourceKind: "retry", score: 1, weight: 0.3 },
    { sourceKind: "srs-set", score: 0.6 },
    { sourceKind: "srs-set", score: 1 },
  ]);
  expect(repos.srs.family(family)).toMatchObject({ level: 1, promoDay: services.streak.time.day() });
  expect(h.server.deps.content.family(family)?.masteryLevel).toBe(3);
  expect(services.mastery.inputOf(skill)).toMatchObject({ checkpointPassed: false, familyAtMastery: false });
  expect(services.mastery.recompute(skill)).toMatchObject({ D: 2, level: "learning", debt: false });
  expect(repos.checkpoints.repairs()).toEqual([]);
  await warmup(5);
  expect(repos.srs.family(family)?.level).toBe(2);
  expect(history().map((e) => e.status)).toEqual(["emerging", "solid"]);
});

test("an assisted pass below the can-do threshold and a perfect practice take leave only one solid day", async () => {
  await ear(0);
  const retry = await ear(1, 2);
  expect(retry.attempt.passed).toBe(true);
  expect(retry.evidence[0]?.score).toBeCloseTo(0.81);
  expect(h.server.deps.services.course.newSeries(lesson, "S6").practiceNext).toBe(true);
  expect((await ear(1)).evidence).toEqual([]);
  await finishLesson();
  await warmup(3);
  expect((await warmup(5)).changes).toEqual([]);
  expect(history().map((e) => e.status)).toEqual(["emerging"]);
  expect(h.server.deps.services.mastery.recompute(skill)?.D).toBe(2);
});

function checkpoint(earScore: number, gatingScore: number) {
  const { repos, content, services } = h.server.deps;
  for (const { meta, unit } of content.allLessons()) {
    if (unit.id.startsWith("U") && unit.id <= "U03" && !meta.optional)
      repos.lessons.saveProgress({ ...services.gates.lessonProgress(meta.id), status: "completed" });
  }
  const cp = "U03.CP";
  const attempt = services.course.checkpointStart(cp);
  expect(attempt.items.find((i) => i.skillId === skill)).toMatchObject({
    role: "level-setting",
    source: { kind: "family", familyId: family },
  });
  return services.course.checkpointSubmit(
    cp,
    CheckpointSubmitSchema.parse({
      sessionId: null,
      attemptNo: attempt.attemptNo,
      startedAt: attempt.startedAt,
      makeSketchId: null,
      acceptSoftPass: false,
      items: attempt.items.map((it) => ({
        idx: it.idx,
        score: it.skillId === skill ? earScore : it.role === "gating" ? gatingScore : 1,
        skipped: false,
        response: { answer: { number: 0 } },
        result: null,
      })),
    }),
  );
}

test.each([true, false])(
  "a checkpoint on another day updates an earlier listening claim immediately (pass %p)",
  async (pass) => {
    await ear(1);
    await finishLesson();
    h.clock.advanceDays(1);
    const outcome = checkpoint(1, pass ? 1 : 0);
    expect(outcome.passed).toBe(pass);
    expect(h.server.deps.repos.mastery.evidenceOf(skill).at(-1)).toMatchObject({
      sourceKind: "checkpoint",
      score: 1,
      weight: 2,
    });
    expect(history()).toMatchObject([
      { status: "emerging" },
      { status: "solid", evidenceKind: "checkpoint" },
    ]);
    expect(h.server.deps.services.mastery.recompute(skill)?.provisional).toBe(pass);
  },
);

test("one independent answer with four reveals cannot confirm a provisional ear placement", async () => {
  const { mastery } = h.server.deps.services;
  await ear(1);
  await finishLesson();
  h.clock.advanceDays(1);
  expect(checkpoint(1, 1).passed).toBe(true);
  expect(mastery.recompute(skill)?.provisional).toBe(true);
  await warmup(1, "show", 3);
  expect(mastery.recompute(skill)?.provisional).toBe(true);
  await warmup(5, "wrong", 2);
  expect(mastery.recompute(skill)?.provisional).toBe(false);
});

test.each([0, 1])("a checkpoint refresh depends on the ear item itself (credit %p)", async (score) => {
  await ear(1);
  await finishLesson();
  await warmup(5);
  await warmup(1);
  h.clock.advanceDays(90);
  await warmup(1);
  expect(history().at(-1)?.status).toBe("fading");
  h.clock.advance(1000);
  checkpoint(score, 1);
  expect(history().at(-1)?.status).toBe(score ? "solid" : "fading");
});

test("weak ear placement adds debt without gating, requiring repair sets or making a claim solid", async () => {
  await ear(1);
  await finishLesson();
  h.clock.advanceDays(1);
  const outcome = checkpoint(0, 1);
  expect(outcome.passed).toBe(true);
  expect(outcome.debts).toContain(skill);
  expect(outcome.repairQueue).toEqual([]);
  expect(history().map((e) => e.status)).toEqual(["emerging"]);
  expect((await warmup(5)).changes).toMatchObject([{ status: "solid", evidenceKind: "set" }]);
  expect(h.server.deps.services.mastery.recompute(skill)).toMatchObject({
    debt: true,
    debtReason: "checkpoint-level",
  });
});
