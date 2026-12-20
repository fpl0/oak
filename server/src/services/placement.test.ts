import { afterEach, beforeAll, expect, test } from "bun:test";
import {
  type CheckpointPlacement,
  CheckpointSubmitSchema,
  type DrillSession,
  type SessionSummary,
} from "@oak/api";
import { realCourse } from "../testing/course.ts";
import { type Harness, harness } from "../testing/harness.ts";
import { SimLearner } from "../testing/learner.ts";
import { checkpointLevel } from "./placement.ts";

const family = "fam.deg.fet-major";
const cp = "U04.CP";
let content: Awaited<ReturnType<typeof realCourse>>;
let h: Harness;
beforeAll(async () => {
  content = await realCourse();
});
afterEach(async () => {
  await h?.close();
});

test("mixed placements respect both the family mean and the evidence at each level, in either order", () => {
  const place = (current: number, pairs: number[][], expected: number, open = 5) => {
    const marks = pairs.map(([level = 1, score = 0]) => ({ level, score }));
    expect(checkpointLevel(current, open, marks)).toBe(expected);
    expect(checkpointLevel(current, open, marks.reverse())).toBe(expected);
  };
  place(
    1,
    [
      [1, 1],
      [2, 1],
    ],
    2,
  );
  place(
    1,
    [
      [1, 1],
      [2, 1],
    ],
    1,
    1,
  );
  place(
    1,
    [
      [2, 1],
      [3, 0.7],
    ],
    2,
  );
  place(
    4,
    [
      [2, 1],
      [4, 0],
    ],
    3,
  );
  place(
    4,
    [
      [2, 0],
      [4, 1],
    ],
    1,
  );
  place(
    4,
    [
      [2, 0.6],
      [4, 0.6],
    ],
    4,
  );
  place(
    4,
    [
      [2, 0.5],
      [4, 0.5],
    ],
    1,
  );
  place(2, [[3, 0.85]], 3);
  place(2, [[3, 0.84]], 2);
  // Six correct answers elsewhere cannot support a completely missed higher level.
  place(1, [...Array.from({ length: 6 }, () => [2, 1]), [4, 0]], 2);
  place(3, [], 3);
});

async function review(me: SimLearner, level: 1 | 2) {
  const { srs } = h.server.deps.repos;
  const card = srs.card(family);
  if (!card) throw Error("missing review");
  const now = h.clock.now().toISOString();
  srs.saveCard({ ...card.card, dueAt: now }, card, now);
  const path = "/api/drills/sessions";
  const set = await me.api<DrillSession>("POST", path, {
    sessionId: null,
    purpose: "srs",
    familyIds: [family],
    warmupItemId: null,
  });
  expect(set.levels[family]).toBe(level);
  expect(set.trialsPlanned).toBe(8);
  const trials = Array.from({ length: 8 }, (_, idx) => {
    const easy = level === 1 || idx >= 6;
    const right = idx < (level === 1 ? 2 : 1);
    return {
      familyId: family,
      idx,
      seed: 200 + idx,
      level: easy ? 1 : 2,
      category: easy ? "deg.1" : "deg.2",
      params: {},
      response: { answer: { degrees: ["1"] }, taps: null, sung: null, skipped: false },
      correct: right,
      credit: Number(right),
      rtMs: 1600,
      replays: 0,
      confusion: null,
      centsError: null,
      at: now,
    };
  });
  await me.api("POST", `${path}/${set.id}/trials`, { trials });
  await me.api("POST", `${path}/${set.id}/finish`);
}

async function setup(weakDay = false) {
  h = await harness({ content, dev: true });
  const me = new SimLearner(h, content);
  await me.api("POST", "/api/dev/seed", { point: "U04.CP due" });
  const { repos, services } = h.server.deps;
  const row = repos.srs.family(family);
  if (!row) throw Error("missing major degree family");
  repos.srs.saveFamily({ ...row, level: 1, promoDay: null, blockedRemaining: 0 });
  services.mastery.setDebt("E05", "checkpoint-level");
  if (weakDay) {
    await review(me, 1);
    h.clock.advanceDays(1);
  }
  const sessionId = (await me.startSession(await me.today())).id;
  const attempt = services.course.checkpointStart(cp);
  const retests = attempt.items.filter((it) => it.source.kind === "family" && it.source.familyId === family);
  expect(retests).toMatchObject([
    { role: "level-setting", debt: true, skillId: "E05", source: { level: 2 } },
  ]);
  function submit(skip: boolean) {
    return services.course.checkpointSubmit(
      cp,
      CheckpointSubmitSchema.parse({
        sessionId,
        attemptNo: attempt.attemptNo,
        startedAt: attempt.startedAt,
        makeSketchId: null,
        acceptSoftPass: false,
        items: attempt.items.map((it) => ({
          idx: it.idx,
          score: 1,
          skipped: skip && it.skillId === "E05",
          response: { answer: { number: 0 } },
          result: null,
        })),
      }),
    );
  }
  return { me, sessionId, submit, repos, services };
}

test("a single degree retest after a weak day changes the starting level provisionally and explains it in its own Coda", async () => {
  const { me, sessionId, submit, repos } = await setup(true);
  const outcome = submit(false);
  expect(outcome.passed).toBe(true);
  expect(repos.srs.family(family)?.level).toBe(2);
  expect(repos.mastery.state("E05")?.provisional).toBe(true);
  const change: CheckpointPlacement = {
    familyId: family,
    from: 1,
    to: 2,
    items: 1,
    retest: true,
    provisional: ["E05"],
  };
  expect(outcome.placements).toContainEqual(change);
  const coda = await me.endSession(sessionId);
  expect(coda.placements).toEqual(outcome.placements);
  h.clock.advanceDays(1);
  await review(me, 2);
  expect(repos.srs.family(family)?.level).toBe(1);
  expect(repos.mastery.state("E05")?.provisional).toBe(true);
  const reload = await me.api<SessionSummary>("GET", `/api/session/${sessionId}/summary`);
  expect(reload.placements).toContainEqual(change);
  const other = await me.startSession(await me.today());
  expect((await me.endSession(other.id)).placements).toBeUndefined();
});

test("a skipped placement neither moves the family nor claims a change", async () => {
  const { me, sessionId, submit, repos } = await setup();
  const outcome = submit(true);
  expect(outcome.passed).toBe(true);
  expect(repos.srs.family(family)?.level).toBe(1);
  expect(outcome.placements?.some((p) => p.familyId === family) ?? false).toBe(false);
  expect((await me.endSession(sessionId)).placements?.some((p) => p.familyId === family) ?? false).toBe(
    false,
  );
});
