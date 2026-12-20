import { afterEach, beforeAll, beforeEach, expect, test } from "bun:test";
import {
  CheckpointSubmitSchema,
  type DrillFinish,
  type DrillSession,
  type StepAttemptCreate,
} from "@oak/api";
import { realCourse } from "../testing/course.ts";
import { gradeResult, type Harness, harness } from "../testing/harness.ts";

const claim = "cd.hear.degrees";
const familyId = "fam.deg.fet-major";
const source = "U03.L04";
const lessons = ["U03.L02", "U03.L03", source];
let h: Harness;
let content: Awaited<ReturnType<typeof realCourse>>;
beforeAll(async () => {
  content = await realCourse();
});
beforeEach(async () => {
  h = await harness({ content });
  const { repos, services } = h.server.deps;
  for (const id of lessons)
    repos.lessons.saveProgress({ ...services.gates.lessonProgress(id), status: "in_progress" });
});
afterEach(async () => await h.close());

const ledger = () => h.server.deps.repos.cando.history(claim);
const statuses = () => ledger().map((entry) => entry.status);
async function ear(lesson: string, degree: string, score = 1, help?: "tutor" | "revealed" | "replays") {
  const { course } = h.server.deps.services;
  const step = lesson === "U03.L02" ? "S7" : lesson === "U03.L03" ? "S6" : "S5";
  const ex = course.step(lesson, step).exercise;
  if (ex?.kind !== "identify" || ex.answer.ui !== "degree-pad") throw Error("missing degree exercise");
  expect(ex.answer.set as string[]).toContain(degree);
  return course.attempt(lesson, step, {
    sessionId: null,
    exerciseId: ex.id,
    exerciseVersion: ex.version,
    seriesNo: course.stepState(lesson, step).seriesNo,
    params: null,
    response: { answer: { degrees: [degree] } } as StepAttemptCreate["response"],
    result: gradeResult({
      exerciseId: `${lesson}/${ex.id}`,
      exerciseVersion: ex.version,
      score,
      assist: { rung: 0, tutorHints: 0, extraReplays: 0, revealed: help === "revealed" },
    }),
    extraReplays: help === "replays" ? 2 : 0,
    activeMs: 1500,
    tutorAssisted: help === "tutor",
  });
}
async function done(lesson: string) {
  await h.server.deps.services.course.complete(
    lesson,
    { sessionId: null, sketchId: "", lessonVersion: 1, contentHash: "test", splitPart: null },
    { sketchOptional: true },
  );
}

async function drill(picks: string[], level: number, purpose: "practice" | "srs" = "practice") {
  const root = "/api/drills/sessions";
  const { body: set, status } = await h.json<DrillSession>("POST", root, {
    sessionId: null,
    purpose,
    familyIds: [familyId],
    warmupItemId: null,
  });
  expect(status).toBe(200);
  if (purpose === "srs") expect(set.levels[familyId]).toBe(level);
  const trials = Array.from({ length: set.trialsPlanned }, (_, idx) => {
    const pick = picks[idx % picks.length] as string;
    const target = pick[0];
    const category = `deg.${target}`;
    expect(set.openCategories[familyId]).toContain(category);
    const correct = !pick.endsWith("x");
    return {
      idx,
      familyId,
      seed: 400 + idx,
      level,
      category,
      params: { key: { tonic: "C", mode: "major" } },
      response: {
        answer: { degrees: correct ? pick.split("") : ["1"] },
        taps: null,
        sung: null,
        skipped: false,
      },
      correct,
      credit: Number(correct),
      rtMs: 1600,
      replays: 0,
      confusion: null,
      centsError: null,
      at: h.clock.now().toISOString(),
    };
  });
  const path = `${root}/${set.id}`;
  expect((await h.req("POST", `${path}/trials`, { trials })).status).toBe(200);
  const retries = trials
    .filter((t) => !t.correct)
    .map((t) => ({
      ...t,
      retries: 1,
      credit: 1,
      correct: true,
      response: { ...t.response, answer: { degrees: [t.category.slice(4)] } },
    }));
  if (retries.length) expect((await h.req("POST", `${path}/trials`, { trials: retries })).status).toBe(200);
  const result = await h.json<DrillFinish>("POST", `${path}/finish`);
  expect(result.status).toBe(200);
  return result.body;
}

// The same two skills recur throughout the lessons. Only their actual
// identification responses say which notes were recognised by ear.
async function start(miss = false) {
  await ear("U03.L02", "1");
  await done("U03.L02");
  await ear("U03.L03", "2");
  await done("U03.L03");
  h.clock.advanceDays(1);
  const first = await drill(["1", "3", "5"], 1, "srs");
  expect(first.meanCredit).toBe(1);
  expect(first.evidence.map((e) => e.skillId)).toEqual(["E04"]);
  if (miss) await ear(source, "2", 0);
  await ear(source, "6");
  await done(source);
}

test("a perfect first-level warm-up can supply the second skill day but cannot stand in for all seven degrees", async () => {
  await start();
  expect(statuses()).toEqual(["emerging"]);
  const partial = await drill(["4", "7x", "4", "4", "4", "4", "4", "4"], 3);
  expect(partial.meanCredit).toBe(0.875);
  expect(statuses()).toEqual(["emerging"]);
  await drill(["7", "6"], 3);
  expect(statuses()).toEqual(["emerging", "solid"]);
  expect(ledger()[1]?.evidenceKind).toBe("set");
});

test("a retry after missing a lesson degree cannot supply first-try coverage, later mixed practice can", async () => {
  await start(true);
  await drill(["4", "7"], 3);
  expect(statuses()).toEqual(["emerging"]);
  await drill(["4", "6", "7"], 3);
  expect(statuses()).toEqual(["emerging", "solid"]);
});

for (const recorded of [true, false]) {
  test(`an Again cannot restore a ${recorded ? "recorded" : "between-session"} lapse in hearing`, async () => {
    const { services, repos } = h.server.deps;
    for (const lesson of lessons) await done(lesson);
    // A prior award stays earned. Put the family into relearning before the gap.
    const first = ledger()[0];
    if (!first) throw Error("missing original ledger entry");
    repos.cando.append({ ...first, status: "solid" });
    h.clock.advance(1000);
    await drill(["1", "3x", "5x", "3x"], 1, "srs");
    const status = () => services.cando.list().find((e) => e.candoId === claim)?.status;
    expect(status()).toBe("solid");
    const earned = ledger();
    h.clock.advanceDays(7);
    expect(status()).toBe("fading");
    if (recorded) {
      services.cando.evaluate({ skills: ["E05"], evidence: { kind: "lesson", id: source } });
      expect(statuses().at(-1)).toBe("fading");
    }
    h.clock.advance(1000);
    const weak = await drill(["1", "3x", "5x", "3x"], 1, "srs");
    expect(weak.meanCredit).toBe(0.25);
    expect(weak.reviews[0]?.rating).toBe("Again");
    expect(status()).toBe("fading");
    expect(statuses()).toEqual(["emerging", "solid", "fading"]);
    // Both the scheduler update and the historical achievement remain intact.
    expect(ledger().slice(0, earned.length)).toEqual(earned);
    expect((await drill(["1", "3", "5", "3x"], 1)).meanCredit).toBe(0.75);
    expect(status()).toBe("fading");
    // One perfect subset can't mask misses on the other degrees in this statement.
    const mixed = await drill(["1", "4x", "6x", "7x"], 3);
    expect(mixed.evidence.some((e) => e.score === 1)).toBe(true);
    expect(status()).toBe("fading");
    h.clock.advance(1000);
    const good = await drill(["1", "3", "5", "3", "5", "1", "3", "5x"], 1);
    expect(good.meanCredit).toBe(0.875);
    expect(status()).toBe("solid");
    expect(statuses()).toEqual(["emerging", "solid", "fading", "solid"]);
    expect(ledger().at(-1)?.evidenceId).toBe(good.session.id);
  });
}

test("all degrees on one day still need a second qualifying day for both skills", async () => {
  for (const lesson of lessons) await done(lesson);
  await drill(["1", "2", "3", "4", "5", "6", "7"], 3);
  expect(statuses()).toEqual(["emerging"]);
  h.clock.advanceDays(1);
  await drill(["1", "3", "5"], 1);
  expect(statuses()).toEqual(["emerging"]);
  await drill(["2", "4"], 2);
  expect(statuses()).toEqual(["emerging", "solid"]);
});

test("a fresh lesson series can supply the last degree in practice without awarding another skill day", async () => {
  await start();
  await drill(["4"], 2);
  const { repos, services } = h.server.deps;
  const before = repos.mastery.evidenceOf("E05");
  for (const help of ["tutor", "revealed", "replays"] as const) {
    services.course.newSeries(source, "S5");
    await ear(source, "7", 1, help);
    expect(statuses()).toEqual(["emerging"]);
  }
  services.course.newSeries(source, "S5");
  expect((await ear(source, "3", 0)).attempt.practice).toBe(true);
  expect((await ear(source, "7")).evidence).toEqual([]);
  expect(statuses()).toEqual(["emerging"]);
  services.course.newSeries(source, "S5");
  expect((await ear(source, "7")).evidence).toEqual([]);
  expect(repos.mastery.evidenceOf("E05")).toEqual(before);
  expect(statuses()).toEqual(["emerging", "solid"]);
});

test("a later fully correct major sequence can demonstrate more than its first degree", async () => {
  await start();
  await drill(["47", "41"], 5);
  expect(statuses()).toEqual(["emerging", "solid"]);
});

test("the first valid answer after a disputed attempt can demonstrate the missing degree", async () => {
  await start();
  await drill(["4"], 2);
  const { repos, services } = h.server.deps;
  services.course.newSeries(source, "S5");
  const disputed = await ear(source, "2", 0);
  repos.lessons.markDisputed(disputed.attempt.id);
  expect(statuses()).toEqual(["emerging"]);
  await ear(source, "7");
  expect(statuses()).toEqual(["emerging", "solid"]);
});

test("an existing achievement remains in the history even without the old individual answers", async () => {
  await start();
  const { repos } = h.server.deps;
  const first = ledger()[0];
  if (!first) throw Error("missing original ledger entry");
  repos.cando.append({ ...first, status: "solid" });
  const original = ledger();
  await drill(["1", "3", "5"], 1);
  expect(ledger()).toEqual(original);
});

test("legacy solid needs all seven first answers for a first strong award, including on Progress", async () => {
  const { repos, services } = h.server.deps;
  await ear("U03.L02", "1");
  await done("U03.L02");
  await ear("U03.L03", "2");
  await done("U03.L03");
  h.clock.advanceDays(1);
  await ear(source, "6");
  await done(source);
  const first = ledger()[0];
  if (!first) throw Error("missing original ledger entry");
  repos.cando.append({ ...first, status: "solid" });
  const progress = () => services.cando.list().find((e) => e.candoId === claim)?.status;
  const before = ledger();
  h.clock.advanceDays(31);
  expect(progress()).toBe("solid");
  services.cando.evaluate({ skills: ["E05"], evidence: { kind: "lesson", id: source } });
  expect(ledger()).toEqual(before);
  await drill(["3", "4", "5", "7x"], 3);
  expect(progress()).toBe("solid");
  expect(ledger()).toEqual(before);
  await drill(["7", "4"], 3);
  expect(progress()).toBe("strong");
  expect(statuses()).toEqual(["emerging", "solid", "strong"]);
});

test("a previous strong award survives missing individual degree records", async () => {
  const { repos, services } = h.server.deps;
  await done(source);
  const first = ledger()[0];
  if (!first) throw Error("missing original ledger entry");
  repos.cando.append({ ...first, status: "solid" });
  h.clock.advanceDays(31);
  repos.cando.append({ ...first, status: "strong", at: h.clock.now().toISOString() });
  const before = ledger();
  expect(services.cando.list().find((entry) => entry.candoId === claim)?.status).toBe("strong");
  services.cando.evaluate({ skills: ["E05"], evidence: { kind: "lesson", id: source } });
  expect(ledger()).toEqual(before);
});

test("a successful checkpoint identification can supply the last missing degree", async () => {
  const { repos, services, content } = h.server.deps;
  for (const lesson of lessons) await done(lesson);
  for (const { meta, unit } of content.allLessons()) {
    if (unit.id.startsWith("U") && unit.id <= "U03" && !meta.optional)
      repos.lessons.saveProgress({ ...services.gates.lessonProgress(meta.id), status: "completed" });
  }
  const cp = "U03.CP";
  const attempt = services.course.checkpointStart(cp);
  const target = attempt.items.find((i) => i.skillId === "E05")?.source;
  if (target?.kind !== "family" || target.familyId !== familyId || !target.category)
    throw Error("missing degree placement");
  const rest = ["1", "2", "3", "4", "5", "6", "7"].filter((d) => `deg.${d}` !== target.category);
  expect(rest).toHaveLength(6);
  await drill(rest, 3);
  h.clock.advanceDays(1);
  await drill(rest, 3);
  expect(statuses()).toEqual(["emerging"]);
  services.course.checkpointSubmit(
    cp,
    CheckpointSubmitSchema.parse({
      sessionId: null,
      attemptNo: attempt.attemptNo,
      startedAt: attempt.startedAt,
      makeSketchId: null,
      acceptSoftPass: false,
      items: attempt.items.map((i) => ({
        idx: i.idx,
        score: i.skillId === "E05" ? 1 : 0,
        skipped: i.skillId !== "E05",
        response:
          i.skillId === "E05" ? { answer: { degrees: [target.category?.slice(4)] } } : { skipped: true },
        result: null,
      })),
    }),
  );
  expect(ledger().at(-1)).toMatchObject({ status: "solid", evidenceKind: "checkpoint" });
});
