import { afterEach, beforeAll, beforeEach, expect, test } from "bun:test";
import { CheckpointSubmitSchema, type DrillSession } from "@oak/api";
import { realCourse } from "../testing/course.ts";
import { gradeResult, type Harness, harness } from "../testing/harness.ts";

const claim = "cd.hear.consonance";
const source = "U04.L03";
const familyId = "fam.int.in-key";
let h: Harness;
let content: Awaited<ReturnType<typeof realCourse>>;
beforeAll(async () => {
  content = await realCourse();
});
beforeEach(async () => {
  h = await harness({ content });
  const { repos, services } = h.server.deps;
  for (const { meta, unit } of h.server.deps.content.allLessons()) {
    if (!unit.id.startsWith("U") || unit.id > "U04" || meta.optional) continue;
    repos.lessons.saveProgress({
      ...services.gates.lessonProgress(meta.id),
      status: unit.id === "U04" ? "in_progress" : "completed",
    });
  }
  await finish("U04.L01");
  await finish("U04.L02");
});
afterEach(async () => await h.close());

const history = () => h.server.deps.repos.cando.history(claim);
const statuses = () => history().map((entry) => entry.status);

async function finish(lesson: string) {
  const { course } = h.server.deps.services;
  await course.complete(
    lesson,
    {
      sessionId: null,
      sketchId: "",
      lessonVersion: course.lesson(lesson).version,
      contentHash: "qa",
      splitPart: null,
    },
    { sketchOptional: true },
  );
}

async function answer(step: string, pass: boolean, help?: "tutor" | "revealed" | "replays") {
  const { course } = h.server.deps.services;
  const ex = course.step(source, step).exercise;
  if (!ex) throw Error("missing interval exercise");
  return course.attempt(source, step, {
    sessionId: null,
    exerciseId: ex.id,
    exerciseVersion: ex.version,
    seriesNo: course.stepState(source, step).seriesNo,
    params: null,
    response:
      step === "S4"
        ? { code: "// QA" }
        : step === "S5"
          ? { answer: { degrees: ["1", "2"] } }
          : { answer: { choice: ["synthetic"] } },
    result: gradeResult({
      exerciseId: `${source}/${ex.id}`,
      exerciseVersion: ex.version,
      score: pass ? 1 : 0,
      assist: { rung: 0, tutorHints: 0, extraReplays: 0, revealed: help === "revealed" },
    }),
    extraReplays: help === "replays" ? 2 : 0,
    activeMs: 2000,
    tutorAssisted: help === "tutor",
  });
}

// Two days of high marks on the two concepts, without passing a listening
// question on its first try unless the comparison was independently correct.
async function throughCheckpoint(compared: boolean, melodicScore = 0) {
  const { course } = h.server.deps.services;
  await answer("S3", compared);
  if (!compared) await answer("S3", true);
  await answer("S4", true);
  await answer("S5", false);
  await answer("S5", true);
  await answer("S6", true);
  await finish(source);
  await finish("U04.L04");
  expect(statuses()).toEqual(["emerging"]);
  h.clock.advanceDays(1);
  const cp = "U04.CP";
  const attempt = course.checkpointStart(cp);
  if (melodicScore) {
    const placement = attempt.items.find((it) => it.skillId === "E06")?.source;
    expect(placement).toMatchObject({ kind: "family", familyId, level: 3 });
  }
  const outcome = course.checkpointSubmit(
    cp,
    CheckpointSubmitSchema.parse({
      sessionId: null,
      attemptNo: attempt.attemptNo,
      startedAt: attempt.startedAt,
      makeSketchId: null,
      acceptSoftPass: false,
      items: attempt.items.map((it) => ({
        idx: it.idx,
        score: it.skillId === "E06" ? melodicScore : 1,
        skipped: false,
        response: { answer: { number: 0 } },
        result: null,
      })),
    }),
  );
  expect(outcome.passed).toBe(true);
}

test("code, theory and corrected listening misses do not establish consonance by ear", async () => {
  await throughCheckpoint(false);
  for (const id of ["I05", "I03"]) {
    const earned = h.server.deps.repos.mastery.evidenceOf(id).filter((e) => e.score === 1);
    expect(new Set(earned.map((e) => e.day)).size).toBe(2);
  }
  expect(statuses()).toEqual(["emerging"]);
});

test("the independent comparison and a second concept day are sufficient", async () => {
  await throughCheckpoint(true);
  expect(statuses()).toEqual(["emerging", "solid"]);
});

test("a perfect placement on successive notes cannot establish hearing two notes together", async () => {
  await throughCheckpoint(false, 1);
  expect(statuses()).toEqual(["emerging"]);
});

test("repeating the known comparison is not a new listening example", async () => {
  await throughCheckpoint(false);
  h.clock.advanceDays(1);
  h.server.deps.services.course.newSeries(source, "S3");
  expect((await answer("S3", true)).attempt.practice).toBe(true);
  expect(statuses()).toEqual(["emerging"]);
});

test("a fresh simultaneous pair on a lesson return can supply the missing identification, without changing credit", async () => {
  await throughCheckpoint(false);
  const { services, repos } = h.server.deps;
  const before = repos.mastery.evidenceOf("E06");
  for (const help of ["tutor", "revealed", "replays"] as const) {
    services.course.newSeries(source, "S5");
    await answer("S5", true, help);
    expect(statuses()).toEqual(["emerging"]);
  }
  services.course.newSeries(source, "S5");
  expect((await answer("S5", true)).attempt.practice).toBe(true);
  expect(statuses()).toEqual(["emerging", "solid"]);
  expect(repos.mastery.evidenceOf("E06")).toEqual(before);
});

async function practice(level: number, kind: "miss" | "revealed" | "correct") {
  const root = "/api/drills/sessions";
  const { body: set, status } = await h.json<DrillSession>("POST", root, {
    sessionId: null,
    purpose: "practice",
    familyIds: [familyId],
    warmupItemId: null,
  });
  expect(status).toBe(200);
  const trials = Array.from({ length: set.trialsPlanned }, (_, idx) => ({
    idx,
    familyId,
    seed: 42 + idx,
    level,
    category: "i3",
    params: { shape: level === 5 ? "harmonic" : "from-tonic" },
    response: { answer: { degrees: ["2", "4"] }, taps: null, sung: null, skipped: false },
    correct: kind !== "miss",
    credit: Number(kind !== "miss"),
    revealed: kind === "revealed",
    rtMs: 1200,
    replays: 0,
    confusion: null,
    centsError: null,
    at: h.clock.now().toISOString(),
  }));
  const path = `${root}/${set.id}`;
  expect((await h.req("POST", `${path}/trials`, { trials })).status).toBe(200);
  if (kind === "miss") {
    const retries = trials.map((t) => ({ ...t, credit: 1, correct: true, retries: 1 }));
    expect((await h.req("POST", `${path}/trials`, { trials: retries })).status).toBe(200);
  }
  expect((await h.req("POST", `${path}/finish`)).status).toBe(200);
}

test("only simultaneous first-answer recognition qualifies in free interval practice", async () => {
  await throughCheckpoint(false);
  await practice(1, "correct");
  await practice(5, "miss");
  await practice(5, "revealed");
  expect(statuses()).toEqual(["emerging"]);
  await practice(5, "correct");
  expect(statuses()).toEqual(["emerging", "solid"]);
  expect(history().at(-1)?.evidenceKind).toBe("set");
});

test("an existing achievement and its original date remain intact without the individual audio answers", async () => {
  await throughCheckpoint(false);
  const { repos, services } = h.server.deps;
  const initial = history()[0];
  if (!initial) throw Error("missing interval claim");
  repos.cando.append({ ...initial, status: "solid", at: h.clock.now().toISOString() });
  const original = history();
  await practice(1, "correct");
  expect(services.cando.list().find((e) => e.candoId === claim)?.status).toBe("solid");
  expect(history()).toEqual(original);
});
