import { afterEach, beforeAll, beforeEach, expect, test } from "bun:test";
import type { DueBatch } from "@oak/api";
import { realCourse } from "../testing/course.ts";
import { gradeResult, type Harness, harness } from "../testing/harness.ts";

const claim = "cd.read.keysig";
let h: Harness;
let content: Awaited<ReturnType<typeof realCourse>>;
beforeAll(async () => {
  content = await realCourse();
});
beforeEach(async () => {
  h = await harness({ content });
});
afterEach(async () => await h.close());

const ledger = () => h.server.deps.repos.cando.history(claim);
const statuses = () => ledger().map((entry) => entry.status);

// Use the authored skill mappings and the harness's synthetic pass for every
// required step. These lessons include writing a signature and moving round the
// circle, but neither check asks for the major key given its signature.
async function pass(lesson: string) {
  const { repos, services } = h.server.deps;
  const { course } = services;
  repos.lessons.saveProgress({ ...services.gates.lessonProgress(lesson), status: "in_progress" });
  const def = course.lesson(lesson);
  for (const step of def.steps) {
    const ex = step.exercise;
    if (!step.graded || !ex) continue;
    await course.attempt(lesson, step.id, {
      sessionId: null,
      exerciseId: ex.id,
      exerciseVersion: ex.version,
      seriesNo: course.stepState(lesson, step.id).seriesNo,
      params: null,
      response: { answer: { choice: ["synthetic"] } },
      result: gradeResult({ exerciseId: `${lesson}/${ex.id}`, exerciseVersion: ex.version }),
      extraReplays: 0,
      activeMs: 1800,
      tutorAssisted: false,
    });
  }
  await course.complete(
    lesson,
    { sessionId: null, sketchId: "", lessonVersion: def.version, contentHash: "qa", splitPart: null },
    { sketchOptional: true },
  );
}

test("two days of writing signatures and circle work cannot certify naming a key", async () => {
  await pass("U03.L06");
  expect(statuses()).toEqual(["emerging"]);
  h.clock.advanceDays(1);
  await pass("U03.L07");
  const { repos, services } = h.server.deps;
  for (const skill of ["N03", "S04"])
    expect(
      new Set(
        repos.mastery
          .evidenceOf(skill)
          .filter((e) => e.score === 1)
          .map((e) => e.day),
      ).size,
    ).toBe(2);
  expect(repos.cando.history("cd.read.circle").at(-1)?.status).toBe("solid");
  expect(statuses()).toEqual(["emerging"]);
  h.clock.advanceDays(31);
  expect(services.cando.list().find((e) => e.candoId === claim)?.status).toBe("emerging");
});

// Let the real intake limits and card gates deliver each direction in turn.
async function reviewUntil(identifications: number) {
  let count = 0;
  for (let day = 0; day < 12; day++) {
    h.clock.advanceDays(1);
    const due = await h.json<DueBatch>("GET", "/api/srs/due");
    expect(due.status).toBe(200);
    for (const cardId of due.body.items.flatMap((item) => item.cardIds)) {
      const reverse = cardId.startsWith("fact.keysig.from-");
      if (reverse) count++;
      const miss = reverse && count < identifications;
      const result = await h.req("POST", "/api/srs/review", {
        cardId,
        drillSessionId: null,
        outcome: {
          meanCredit: miss ? 0 : 1,
          medianRtMs: 1200,
          extraReplays: 0,
          hintRung: 0,
          revealed: miss && count === 2,
          playedLevel: null,
          meanAbsCents: null,
        },
      });
      expect(result.status).toBe(200);
      if (count === identifications) return cardId;
      expect(statuses()).toEqual(["emerging"]);
    }
  }
  throw Error("No key-naming review reached the learner");
}

test("the first successful key identification can complete the evidence after a miss and a reveal", async () => {
  await pass("U03.L06");
  h.clock.advanceDays(1);
  await pass("U03.L07");
  const card = await reviewUntil(3);
  expect(statuses()).toEqual(["emerging", "solid"]);
  expect(ledger()[1]).toMatchObject({ evidenceKind: "set", evidenceId: card });
});

test("earlier identification counts when a second day of staff evidence arrives", async () => {
  await pass("U03.L06");
  await reviewUntil(1);
  expect(statuses()).toEqual(["emerging"]);
  await pass("U03.L07");
  expect(statuses()).toEqual(["emerging", "solid"]);
});

test("legacy awards stand, but an old solid still needs a key identification to reach strong", async () => {
  await pass("U03.L06");
  h.clock.advanceDays(1);
  const { repos, services } = h.server.deps;
  repos.cando.append({
    candoId: claim,
    status: "solid",
    evidenceKind: "lesson",
    evidenceId: "U03.L06",
    at: h.clock.now().toISOString(),
  });
  const before = ledger();
  await pass("U03.L07");
  expect(ledger()).toEqual(before);
  expect(services.cando.list().find((e) => e.candoId === claim)?.status).toBe("solid");
  h.clock.advanceDays(31);
  expect(services.cando.list().find((e) => e.candoId === claim)?.status).toBe("solid");
  services.cando.evaluate({ skills: ["S04"], evidence: { kind: "lesson", id: "U03.L07" } });
  expect(ledger()).toEqual(before);
  repos.cando.append({
    candoId: claim,
    status: "strong",
    evidenceKind: "lesson",
    evidenceId: "U03.L07",
    at: h.clock.now().toISOString(),
  });
  expect(services.cando.list().find((e) => e.candoId === claim)?.status).toBe("strong");
});
