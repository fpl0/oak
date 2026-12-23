import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import type { FamilyId } from "@oak/content-kit";
import { createSrs } from "@oak/srs";
import { type Harness, harness } from "../testing/harness.ts";

function must<T>(v: T | null | undefined, label: string): T {
  if (v === null || v === undefined) throw new Error(`Expected ${label} to be defined`);
  return v;
}

describe("AdaptiveService", () => {
  let h: Harness;
  const now = new Date("2026-12-01T12:00:00.000Z");

  beforeEach(async () => {
    h = await harness({ now: now.toISOString() });
    h.server.deps.repos.profile.patch({ timezone: "UTC" });
  });

  afterEach(async () => {
    await h.close();
  });

  test.each([
    ["2026-03-28T03:30:00Z", "2026-03-28"],
    ["2026-10-24T03:30:00Z", "2026-10-25"],
  ])("stepping down at %s schedules the next Dublin practice day", async (at, tomorrow) => {
    const { repos, services } = h.server.deps;
    repos.profile.patch({ timezone: "Europe/Dublin", rolloverHour: 4 });
    h.clock.set(at);
    const fam = "fam.ear.pulse";
    const scheduler = await createSrs({ timeZone: "Europe/Dublin" });
    const card = scheduler.createCard("family", fam, h.clock.now(), "active");
    repos.srs.saveCard(card, { desiredRetention: 0.9 }, at);
    await services.adaptive.applyAction(fam, "step-down-level", h.clock.now(), h.server.deps.srs());
    const due = must(repos.srs.card(fam), "pulse").card.dueAt;
    expect(services.streak.time.day(new Date(due))).toBe(tomorrow);
  });

  test("records leech on trigger, enforces cooldown, runs rehab drill, and resolves cleanly", async () => {
    const { repos, services, content } = h.server.deps;
    const srs = must(h.server.deps.srs(), "srs port");
    const fam = must(content.source.families[0], "first family").id as FamilyId;
    const srsEngine = await createSrs({ timeZone: "UTC" });
    const card = {
      ...srsEngine.createCard("family", fam, now, "active"),
      consecutiveAgain: 6,
      leechCount: 1,
      lastRatings: [1, 1, 1, 1, 1, 1] as (1 | 2 | 3 | 4)[],
    };
    repos.srs.saveCard(card, { desiredRetention: 0.9 }, now.toISOString());
    repos.srs.saveFamily({
      familyId: fam,
      level: 2,
      promoDay: null,
      categoryStats: {},
      confusion: {},
      blockedRemaining: 0,
      compositeId: null,
      graduatedAt: null,
      updatedAt: now.toISOString(),
    });

    repos.srs.createDrill(
      {
        id: "drl_seed",
        sessionId: null,
        purpose: "practice",
        familyIds: [fam],
        setId: "drl_seed",
        levels: { [fam]: 2 },
        openCategories: { [fam]: ["maj7", "7", "m7", "m7b5", "dim7"] },
        focus: { [fam]: null },
        trialsPlanned: 3,
        startedAt: now.toISOString(),
        finishedAt: now.toISOString(),
      },
      null,
    );
    repos.srs.saveTrials(
      "drl_seed",
      [0, 1, 2].map((idx) => ({
        idx,
        familyId: fam,
        seed: idx + 1,
        level: 2,
        category: "m7b5",
        params: {},
        response: { answer: { choice: ["dim7"] }, taps: null, sung: null, skipped: false },
        credit: 0,
        correct: false,
        rtMs: 1200,
        replays: 0,
        confusion: ["m7b5", "dim7"],
        centsError: null,
        at: now.toISOString(),
      })),
    );

    const status = services.adaptive.onReviewResult(card, { rating: "Again", leechTriggered: true }, now);
    expect(status).toBe("open");

    const diag = services.adaptive.diagnostics(now);
    expect(diag.leeches).toHaveLength(1);
    const firstLeech = must(diag.leeches[0], "first leech");
    expect(firstLeech.cardId).toBe(fam);
    expect(firstLeech.cooldownUntil).toBe("2026-12-02");
    expect(firstLeech.topPair?.a).toBe("dim7");
    expect(firstLeech.topPair?.b).toBe("m7b5");
    expect(diag.topConfusions[0]?.count).toBe(3);

    const started = await services.adaptive.applyAction(fam, "start-rehab", now, srs);
    expect(started.leech?.status).toBe("in_rehab");
    expect(started.drillSession?.purpose).toBe("repair");
    expect(started.drillSession?.setId.startsWith("rehab:")).toBe(true);
    expect(started.drillSession?.trialsPlanned).toBe(6);
    expect(started.drillSession?.rehabPair).toEqual(["dim7", "m7b5"]);

    const drillId = must(started.drillSession, "drillSession").id;
    const lapsesBefore = must(repos.srs.card(fam), "family card").card.lapses;
    repos.srs.saveTrials(
      drillId,
      [0, 1, 2, 3, 4, 5].map((idx) => ({
        idx,
        familyId: fam,
        seed: 100 + idx,
        level: 2,
        category: idx % 2 === 0 ? "m7b5" : "dim7",
        params: {},
        response: { answer: { choice: ["m7b5"] }, taps: null, sung: null, skipped: false },
        credit: idx % 2 === 0 ? 1 : 0,
        correct: idx % 2 === 0,
        rtMs: 900,
        replays: 0,
        confusion: null,
        centsError: null,
        at: now.toISOString(),
      })),
    );
    await srs.finishDrill(drillId);
    expect(repos.adaptive.get(fam)?.status).toBe("in_rehab");
    expect(repos.srs.card(fam)?.card.lapses).toBe(lapsesBefore);

    const started2 = await services.adaptive.applyAction(fam, "start-rehab", now, srs);
    const drillId2 = must(started2.drillSession, "drillSession 2").id;
    repos.srs.saveTrials(
      drillId2,
      [0, 1, 2, 3, 4, 5].map((idx) => ({
        idx,
        familyId: fam,
        seed: 200 + idx,
        level: 2,
        category: idx % 2 === 0 ? "m7b5" : "dim7",
        params: {},
        response: {
          answer: { choice: [idx % 2 === 0 ? "m7b5" : "dim7"] },
          taps: null,
          sung: null,
          skipped: false,
        },
        credit: idx === 5 ? 0 : 1,
        correct: idx !== 5,
        rtMs: 850,
        replays: 0,
        confusion: null,
        centsError: null,
        at: now.toISOString(),
      })),
    );
    await srs.finishDrill(drillId2);
    expect(repos.adaptive.get(fam)?.status).toBe("resolved");
    expect(repos.srs.card(fam)?.card.consecutiveAgain).toBe(0);
  });

  test("step-down-level, shelve, and resume transition state cleanly", async () => {
    const { repos, services } = h.server.deps;
    const srs = must(h.server.deps.srs(), "srs port");
    const fam = "fam.key.mode" as FamilyId;
    const srsEngine = await createSrs({ timeZone: "UTC" });
    repos.srs.saveCard(
      { ...srsEngine.createCard("family", fam, now, "active"), consecutiveAgain: 6, leechCount: 1 },
      { desiredRetention: 0.9 },
      now.toISOString(),
    );
    repos.srs.saveFamily({
      familyId: fam,
      level: 3,
      promoDay: "2026-11-30",
      categoryStats: {},
      confusion: {},
      blockedRemaining: 0,
      compositeId: null,
      graduatedAt: null,
      updatedAt: now.toISOString(),
    });
    services.adaptive.onReviewResult(
      must(repos.srs.card(fam), "mode card").card,
      { rating: "Again", leechTriggered: true },
      now,
    );

    const stepped = await services.adaptive.applyAction(fam, "step-down-level", now, srs);
    expect(stepped.leech?.status).toBe("resolved");
    expect(repos.srs.family(fam)?.level).toBe(2);
    expect(repos.srs.family(fam)?.promoDay).toBeNull();
    expect(repos.srs.card(fam)?.card.consecutiveAgain).toBe(0);

    const shelved = await services.adaptive.applyAction(fam, "shelve", now, srs);
    expect(shelved.leech?.status).toBe("shelved");
    expect(repos.srs.card(fam)?.card.status).toBe("paused");

    const resumed = await services.adaptive.applyAction(fam, "resume", now, srs);
    expect(resumed.leech?.status).toBe("resolved");
    expect(repos.srs.card(fam)?.card.status).toBe("active");
  });

  test("concept drill families extract confusion pairs on leech trigger and return familyState on step-down-level", async () => {
    const { repos, services } = h.server.deps;
    const srs = must(h.server.deps.srs(), "srs port");
    const fam = "fam.rhy.read" as FamilyId;
    const srsEngine = await createSrs({ timeZone: "UTC" });
    const card = {
      ...srsEngine.createCard("concept", fam, now, "active"),
      consecutiveAgain: 6,
      leechCount: 1,
    };
    repos.srs.saveCard(card, { desiredRetention: 0.9 }, now.toISOString());
    repos.srs.saveFamily({
      familyId: fam,
      level: 2,
      promoDay: null,
      categoryStats: {},
      confusion: {},
      blockedRemaining: 0,
      compositeId: null,
      graduatedAt: null,
      updatedAt: now.toISOString(),
    });
    repos.srs.createDrill(
      {
        id: "drl_concept",
        sessionId: null,
        purpose: "practice",
        familyIds: [fam],
        setId: "drl_concept",
        levels: { [fam]: 2 },
        openCategories: { [fam]: ["eighths", "triplets"] },
        focus: { [fam]: null },
        trialsPlanned: 2,
        startedAt: now.toISOString(),
        finishedAt: now.toISOString(),
      },
      null,
    );
    repos.srs.saveTrials(
      "drl_concept",
      [0, 1].map((idx) => ({
        idx,
        familyId: fam,
        seed: 300 + idx,
        level: 2,
        category: "eighths",
        params: {},
        response: { answer: { choice: ["triplets"] }, taps: null, sung: null, skipped: false },
        credit: 0,
        correct: false,
        rtMs: 1000,
        replays: 0,
        confusion: ["eighths", "triplets"],
        centsError: null,
        at: now.toISOString(),
      })),
    );

    const status = services.adaptive.onReviewResult(card, { rating: "Again", leechTriggered: true }, now);
    expect(status).toBe("open");
    const leech = services.adaptive.diagnostics(now).leeches.find((l) => l.cardId === fam);
    expect(leech?.kind).toBe("concept");
    expect(leech?.topPair?.a).toBe("eighths");
    expect(leech?.topPair?.b).toBe("triplets");

    const stepped = await services.adaptive.applyAction(fam, "step-down-level", now, srs);
    expect(stepped.familyState?.familyId).toBe(fam);
    expect(stepped.familyState?.level).toBe(1);
  });
});
