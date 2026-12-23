import { afterEach, beforeEach, expect, test } from "bun:test";
import type { DrillFinish, DrillTrialRecord, SessionSummary } from "@oak/api";
import { createSrs, GOVERNOR } from "@oak/srs";
import { createSrsWiring, type SrsAdapter, settingsStatePort } from "../srs-wiring.ts";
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
    ...(purpose === "contrast" ? { purpose: "repair", rehab: true } : { purpose }),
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

test.each(["lost", "revealed", "skipped"])(
  "a %s contrast answer cannot resolve a sticky card",
  async (mode) => {
    const { repos, services } = h.server.deps;
    services.adaptive.markInRehab(hear, h.clock.now());
    const before = repos.srs.card(hear);
    const trials: Partial<DrillTrialRecord>[] = [{}, {}, {}, {}, {}];
    if (mode === "revealed") trials.push({ revealed: true });
    if (mode === "skipped")
      trials.push({ response: { answer: null, taps: null, sung: null, skipped: true } });
    const result = await finish(hear, trials, "contrast");
    expect(result.reviews).toEqual([]);
    expect(repos.adaptive.get(hear)?.status).toBe("in_rehab");
    expect(repos.srs.card(hear)).toEqual(before);
  },
);

test("a voluntary contrast cannot schedule an extra Good, trigger a leech or use a checkpoint repair", async () => {
  const { repos } = h.server.deps;
  repos.checkpoints.setRepairs(
    "U01.CP",
    [{ skillId: "E01", familyId: hear, sets: 2 }],
    h.clock.now().toISOString(),
  );
  const before = repos.srs.card(hear);
  const passed = await finish(hear, [{}, {}, {}, {}, {}, {}], "contrast");
  expect(passed.reviews).toEqual([]);
  expect(repos.srs.card(hear)).toEqual(before);
  await finish(
    hear,
    Array.from({ length: 6 }, () => ({ credit: 0, correct: false })),
    "contrast",
  );
  expect(repos.adaptive.get(hear)).toBeNull();
  expect(repos.checkpoints.repairs()[0]?.setsRemaining).toBe(2);
});

async function answer(cardId: string) {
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
}

test("family reviews and first ratings on introduced cards cannot complete a set of five facts", async () => {
  const { services, repos } = h.server.deps;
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

test("practice planning never unshelves a voice card while reviving Quiet-mode cards", async () => {
  const { repos, services } = h.server.deps;
  expect(services.voice.quiet()).toBe(false);
  const action = async (action: string) => {
    expect((await h.req("POST", `/api/practice/leeches/${sing}/action`, { action })).status).toBe(200);
  };
  await action("shelve");
  for (let day = 0; day < 3; day++) {
    h.clock.advanceDays(1);
    expect((await h.req("GET", "/api/srs/due")).status).toBe(200);
    expect(repos.srs.card(sing)?.card.status).toBe("paused");
  }
  await action("resume");
  expect(repos.srs.card(sing)?.card.status).toBe("active");
});

test.each([5, 6, 10])("%i fact answers arriving together count one review set per five", async (n) => {
  const { services, repos } = h.server.deps;
  const ids = repos.srs.cards({ kind: "fact" }).map((row) => row.card.id);
  await Promise.all(Array.from({ length: n }, (_, i) => answer(ids[i % ids.length] as string)));
  expect(repos.streak.day(services.streak.time.day())?.reviewSets).toBe(Math.floor(n / 5));
});

test("travelling west mid-set keeps all five fact answers on the open learner day", async () => {
  const { repos, services } = h.server.deps;
  h.clock.set("2026-11-16T05:30:00Z");
  const session = services.sessions.start({ kind: "review", mapItemId: null, targetMinutes: 20 });
  for (const id of ["fact.b", "fact.c", "fact.d", "fact.treble.E4"]) await answer(id);
  repos.profile.patch({ timezone: "America/New_York" });
  await answer("fact.treble.G4");
  expect(services.streak.time.day()).toBe(session.day);
  expect(repos.streak.day(session.day)?.reviewSets).toBe(1);
});

test("upgrading mid-set recovers today's fact count and clears it at rollover", async () => {
  const { repos, services } = h.server.deps;
  for (const id of ["fact.b", "fact.c", "fact.d", "fact.treble.E4"]) await answer(id);
  const state = settingsStatePort(repos, h.clock);
  const old = state.get();
  if (!old) throw new Error("expected saved scheduler state");
  delete old.today.factAnswers;
  state.put(old);
  await answer("fact.treble.G4");
  expect(repos.streak.day(services.streak.time.day())?.reviewSets).toBe(1);
  h.clock.advanceDays(1);
  await answer("fact.b");
  expect(state.get()?.today.factAnswers).toBe(1);
});

test("fact-only extra practice survives rebuilding the scheduler on the same database", async () => {
  const deps = h.server.deps;
  await answer("fact.b");
  // Answers in the same clock tick can belong to different blocks.
  expect((await h.req("GET", "/api/srs/due?more=1")).status).toBe(200);
  await answer("fact.c");
  expect((deps.srs() as SrsAdapter).moreDoneTodaySec()).toBe(GOVERNOR.factCardSec);
  const { srs } = await createSrsWiring(deps);
  expect(srs.moreDoneTodaySec()).toBe(GOVERNOR.factCardSec);
  h.clock.advanceDays(1);
  expect(srs.moreDoneTodaySec()).toBe(0);
});

test("skipping every question in two sets adds no listening break to extra review time", async () => {
  const { services } = h.server.deps;
  const session = services.sessions.start({ kind: "review", mapItemId: null, targetMinutes: 20 });
  const response = { answer: null, taps: null, sung: null, skipped: true };
  for (const i of [0, 1]) {
    await finish(hear, [{ response }], "srs", {
      sessionId: session.id,
      warmupItemId: `${session.day}:m:${i}`,
    });
  }
  expect((h.server.deps.srs() as SrsAdapter).moreDoneTodaySec()).toBe(0);
});
