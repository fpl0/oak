import { afterEach, beforeEach, expect, test } from "bun:test";
import type { DrillFinish, DrillTrialRecord, SessionSummary } from "@oak/api";
import { createSrs } from "@oak/srs";
import { type Harness, harness } from "../testing/harness.ts";

let h: Harness;
const hear = "fam.ear.pulse";
const sing = "fam.tap.pulse";
beforeEach(async () => {
  h = await harness();
  const { repos } = h.server.deps;
  repos.profile.patch({ timezone: "UTC", inputKind: "builtin" });
  const scheduler = await createSrs({ timeZone: "UTC" });
  const now = h.clock.now();
  for (const id of [hear, sing, "fact.treble.E4", "fact.treble.G4", "fact.b", "fact.c", "fact.d"]) {
    const kind = id.startsWith("fact.") ? "fact" : "family";
    repos.srs.saveCard(
      scheduler.createCard(kind, id, now, "active"),
      { desiredRetention: scheduler.desiredRetention(kind) },
      now.toISOString(),
    );
  }
});
afterEach(async () => {
  await h.close();
});

async function finish(
  familyId: string,
  records: Partial<DrillTrialRecord>[],
  purpose = "srs",
  warmup?: { sessionId: string; warmupItemId: string },
) {
  const start = await h.json<{ id: string }>("POST", "/api/drills/sessions", {
    sessionId: warmup?.sessionId ?? null,
    purpose,
    familyIds: [familyId],
    warmupItemId: warmup?.warmupItemId ?? null,
  });
  expect(start.status).toBe(200);
  const trials = records.map((overrides, idx) => ({
    idx,
    familyId,
    seed: idx,
    level: 1,
    category: "basic",
    params: {},
    response: { answer: { choice: ["a"] }, taps: null, sung: null, skipped: false },
    credit: 1,
    correct: true,
    rtMs: 1200,
    replays: 0,
    centsError: null,
    confusion: null,
    at: h.clock.now().toISOString(),
    ...overrides,
  }));
  const path = `/api/drills/sessions/${start.body.id}`;
  expect((await h.req("POST", `${path}/trials`, { trials })).status).toBe(200);
  const result = await h.json<DrillFinish>("POST", `${path}/finish`);
  expect(result.status).toBe(200);
  return result.body;
}

test("Coda remembers the learner day's reviews across a new tab and excludes retries and skips", async () => {
  const { services, repos } = h.server.deps;
  repos.profile.patch({ rolloverHour: 4 });
  h.clock.set("2026-11-11T23:57:00.000Z");
  const start = (tabId: string) =>
    services.sessions.start({ kind: "lesson", mapItemId: "U01.L01", targetMinutes: 20, tabId });
  const first = start("tab_0000000000000001");
  const warmup = (i: number) => ({ sessionId: first.id, warmupItemId: `${first.day}:w:${i}` });
  await finish(hear, [{ credit: 0, correct: false }, {}, {}, {}], "srs", warmup(0));
  await finish(hear, [{}, {}, {}, {}], "srs", warmup(1));
  await finish(sing, [{ modality: "quiet" }], "srs", warmup(2));
  await finish(hear, [{}, {}, {}, {}], "practice");
  const body = {
    cardId: "fact.b",
    drillSessionId: null,
    factSession: { id: first.id },
    outcome: {
      meanCredit: 0,
      medianRtMs: 1200,
      extraReplays: 0,
      hintRung: 0,
      revealed: false,
      playedLevel: null,
      meanAbsCents: null,
    },
  };
  expect((await h.req("POST", "/api/srs/review", body)).status).toBe(200);
  services.course.position("U01.L01", { sessionId: first.id, stepId: "S2", splitPart: null, wrapped: false });
  h.clock.advance(6 * 60_000);
  const recallOf = repos.srs.revlog("fact.b")[0]?.id;
  expect(recallOf).toBeDefined();
  expect(
    (
      await h.req("POST", "/api/srs/review", {
        ...body,
        factSession: { id: first.id, recallOf },
      })
    ).status,
  ).toBe(200);
  const second = start("tab_0000000000000002");
  expect(second.id).not.toBe(first.id);
  expect(second.day).toBe(first.day);
  expect(services.gates.lessonProgress("U01.L01").currentStep).toBe("S2");
  const end = (id: string) =>
    h.json<SessionSummary>("POST", `/api/session/${id}/end`, {
      wrappedEarly: false,
      phaseMs: { warmup: 0, main: 1000, make: 0, coda: 0 },
    });
  const result = await end(second.id);
  expect(result.status).toBe(200);
  expect(result.body.reviewsToday).toEqual({ sets: 2, facts: 1 });
  h.clock.set("2026-11-12T04:00:00.000Z");
  const tomorrow = start("tab_0000000000000002");
  expect(tomorrow.day).not.toBe(first.day);
  expect((await end(tomorrow.id)).body.reviewsToday).toEqual({ sets: 0, facts: 0 });
  const saved = await h.json<SessionSummary>("GET", `/api/session/${second.id}/summary`);
  expect(saved.body.reviewsToday).toEqual({ sets: 2, facts: 1 });
});

test("a retry in the same batch preserves the first answer and the practice count", async () => {
  const result = await finish(hear, [{ credit: 0, correct: false }, { idx: 0, retries: 1 }, {}, {}, {}]);
  expect(h.server.deps.repos.srs.trials(result.session.id)[0]).toMatchObject({
    credit: 0,
    correct: false,
    retries: 1,
  });
  expect(result.meanCredit).toBe(0.75);
});

test.each(["srs", "practice"])("a reveal in a strong %s set still schedules recall", async (purpose) => {
  const result = await finish(hear, [{ revealed: true }, {}, {}, {}, {}, {}], purpose);
  expect(result.meanCredit).toBeCloseTo(5 / 6);
  expect(result.reviews.map((r) => r.rating)).toEqual(["Again"]);
});

test("listening instead of singing closes the drill without grading the missing performance", async () => {
  const before = h.server.deps.repos.srs.card(sing);
  const result = await finish(sing, [
    { modality: "quiet" },
    { modality: "fallback" },
    { modality: "quiet" },
    { modality: "fallback" },
  ]);
  expect(result.session.finishedAt).not.toBeNull();
  expect(result.reviews).toEqual([]);
  expect(result.evidence).toEqual([]);
  expect(result.streak.todayQualified).toBe(false);
  expect(h.server.deps.repos.srs.card(sing)).toEqual(before);
});

test("an explicitly skipped set closes without a grade or streak", async () => {
  const response = { answer: null, taps: null, sung: null, skipped: true };
  const result = await finish(
    hear,
    Array.from({ length: 5 }, () => ({ response })),
  );
  expect(result.session.finishedAt).not.toBeNull();
  expect(result.reviews).toEqual([]);
  expect(result.streak.todayQualified).toBe(false);
});

test("family reviews and first ratings on introduced cards cannot complete a set of five facts", async () => {
  const { services, repos } = h.server.deps;
  const answer = async (cardId: string) => {
    const res = await h.req("POST", "/api/srs/review", {
      cardId,
      drillSessionId: null,
      outcome: {
        meanCredit: 1,
        medianRtMs: 1200,
        extraReplays: 0,
        hintRung: 0,
        revealed: false,
        playedLevel: null,
        meanAbsCents: null,
      },
    });
    expect(res.status).toBe(200);
  };
  await answer(hear);
  repos.srs.addRevlog({
    cardId: "fact.c",
    reviewedAt: h.clock.now().toISOString(),
    rating: 3,
    revlog: null,
    drillSessionId: null,
    meanCredit: null,
    trialsTotal: null,
    medianRtMs: null,
  });
  for (const cardId of ["fact.treble.E4", "fact.treble.G4", "fact.b", "fact.c"]) await answer(cardId);
  expect(services.streak.summary().todayQualified).toBe(false);
  await answer("fact.d");
  expect(services.streak.summary().todayQualified).toBe(true);
});

test("unlocking a card cannot make a skill look forgotten before its first review", async () => {
  const { mastery } = h.server.deps.services;
  const node = () => mastery.map(new Set(["E01"])).nodes.find((n) => n.skillId === "E01");
  expect(node()).toMatchObject({ R: null, freshness: 1, drying: false });
  expect(mastery.inputOf("P01")?.cards).toEqual([]);
  await finish(hear, [{ credit: 0, correct: false }, {}, {}, {}]);
  expect(node()?.R).toBeGreaterThan(0);
  h.clock.advanceDays(60);
  expect(node()?.drying).toBe(true);
});

test.each(["active", "graduated"])("Quiet immediately pauses %s voice cards on the map", async (status) => {
  const { services, repos } = h.server.deps;
  const srs = await createSrs({ timeZone: "UTC" });
  const now = h.clock.now();
  const at = now.toISOString();
  const mix = "fam.mix.rhythm";
  const card =
    status === "active" ? srs.createCard("family", sing, now) : srs.createCard("composite", mix, now);
  repos.srs.saveCard(srs.rate(card, 3, now).card, { desiredRetention: 0.9 }, at);
  if (status === "graduated") {
    repos.srs.setCardStatus(sing, "graduated", at);
    repos.srs.saveFamily({
      familyId: sing,
      level: 3,
      promoDay: null,
      categoryStats: {},
      confusion: {},
      blockedRemaining: 0,
      compositeId: mix,
      graduatedAt: at,
      updatedAt: at,
    });
  }
  const cards = () => services.mastery.inputOf("V01")?.cards;
  expect(cards()).toHaveLength(1);
  services.voice.setQuiet({ quiet: true, scope: "today" });
  expect(cards()).toEqual([]);
  h.clock.advance(2000);
  expect(cards()).toEqual([]);
  services.voice.setQuiet({ quiet: false, scope: "today" });
  expect(cards()).toHaveLength(1);
});

function factClaim() {
  const { services, repos, content } = h.server.deps;
  const claim = content.source.canDos[0];
  if (!claim) throw Error("missing fixture claim");
  claim.skills = ["P01"];
  claim.source = "U02.L01";
  repos.lessons.saveProgress({ ...services.gates.lessonProgress(claim.source), status: "completed" });
  services.cando.evaluate({ sourceId: claim.source, evidence: { kind: "lesson", id: claim.source } });
  const practice = async (meanCredit = 1, revealed = false) => {
    await h.server.deps.srs()?.review({
      cardId: "fact.treble.E4",
      drillSessionId: null,
      outcome: {
        meanCredit,
        medianRtMs: 4000,
        extraReplays: 0,
        hintRung: 0,
        revealed,
        playedLevel: null,
        meanAbsCents: null,
      },
    });
  };
  return {
    practice,
    status: () => services.cando.list()[0]?.status,
    history: () => repos.cando.history(claim.id),
    evaluate: () => services.cando.evaluate({ skills: claim.skills, evidence: { kind: "set", id: "check" } }),
  };
}

test("a second day of independent fact practice updates its can-do immediately", async () => {
  const { practice, status } = factClaim();
  await practice();
  expect(status()).toBe("emerging");
  h.clock.advanceDays(1);
  await practice(1, true);
  expect(status()).toBe("emerging");
  await practice();
  expect(status()).toBe("solid");
});

test("Progress shows an elapsed lapse without inventing evidence or revoking the claim", async () => {
  const { practice, status, history, evaluate } = factClaim();
  await practice();
  h.clock.advanceDays(1);
  await practice();
  evaluate();
  expect(status()).toBe("solid");
  const earned = history();
  await practice(0);
  h.clock.advanceDays(365);
  expect(status()).toBe("fading");
  const progress = await h.json<{ canDo: { status: string }[] }>("GET", "/api/progress");
  expect(progress.body.canDo[0]?.status).toBe("fading");
  expect(history()).toEqual(earned);
});

test("one review after a gap cannot grant thirty fresh days even without opening Progress", async () => {
  const { practice, status, evaluate } = factClaim();
  await practice();
  h.clock.advanceDays(1);
  await practice();
  evaluate();
  await practice(0);
  h.clock.advanceDays(365);
  await practice();
  evaluate();
  expect(status()).toBe("solid");
  for (let i = 0; i < 29; i++) {
    h.clock.advanceDays(1);
    await practice();
  }
  expect(status()).toBe("solid");
  h.clock.advanceDays(1);
  await practice();
  expect(status()).toBe("strong");
});
