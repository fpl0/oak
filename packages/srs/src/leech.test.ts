import { describe, expect, test } from "bun:test";
import { LEECH } from "./constants.ts";
import { createSrs } from "./fsrs.ts";
import { earlyGraduate, recommendedGovernor, restCandidate } from "./governor.ts";
import { reviewItem } from "./items.ts";
import { planWarmup } from "./planner.ts";
import type { Card, ReviewItem } from "./types.ts";

const makeItem = (overrides: Partial<ReviewItem> & { cardId: string }): ReviewItem => ({
  cls: "family",
  family: overrides.cardId as ReviewItem["family"],
  domain: "chord",
  sec: 60,
  dueDay: 10,
  recall: 0.5,
  mic: false,
  perceptual: true,
  blockedIntroPending: false,
  linkedToNextLesson: false,
  debt: false,
  repair: false,
  skills: [],
  ...overrides,
});

describe("@oak/srs leech detection and rehab planning", () => {
  test("15 consecutive Again ratings on a card stuck in Learning triggers leech at 6 and 12 and resets on Good", async () => {
    const srs = await createSrs();
    let now = new Date("2026-11-01T12:00:00Z");
    let card = srs.createCard("fact", "fact.sticky", now);
    // Force a family card scenario as well (state=1 stuck in learning).
    let fam: Card = { ...srs.createCard("family", "fam.chd.quality-7th", now), state: 1 };

    const famTriggers: number[] = [];
    const famWarns: number[] = [];
    for (let i = 1; i <= 15; i++) {
      now = new Date(now.getTime() + 86_400_000);
      const r = srs.rate({ ...fam, state: 1 }, 1, now);
      fam = r.card;
      expect(fam.consecutiveAgain).toBe(i);
      if (r.leechWarn) famWarns.push(i);
      if (r.leechTriggered) famTriggers.push(i);
    }
    expect(famWarns).toEqual([4, 5]);
    expect(famTriggers).toEqual([LEECH.family.leechAt, LEECH.family.leechAt * 2]);
    expect(fam.leechCount).toBe(2);

    // Good resets consecutiveAgain to 0 while preserving historical leechCount.
    const recovered = srs.rate(fam, 3, new Date(now.getTime() + 86_400_000));
    expect(recovered.card.consecutiveAgain).toBe(0);
    expect(recovered.card.leechCount).toBe(2);
    expect(recovered.leechTriggered).toBe(false);

    // Fact card threshold is 7 (warn at 5).
    const factTriggers: number[] = [];
    for (let i = 1; i <= 8; i++) {
      now = new Date(now.getTime() + 86_400_000);
      const r = srs.rate(card, 1, now);
      card = r.card;
      if (r.leechTriggered) factTriggers.push(i);
    }
    expect(factTriggers).toEqual([LEECH.fact.leechAt]);
  });

  test("Hard preserves consecutiveAgain without resetting it", async () => {
    const srs = await createSrs();
    const t0 = new Date("2026-11-01T12:00:00Z");
    let card = srs.createCard("family", "fam.key.mode", t0);
    for (let i = 1; i <= 3; i++) {
      card = srs.rate(card, 1, new Date(t0.getTime() + i * 86_400_000)).card;
    }
    expect(card.consecutiveAgain).toBe(3);
    const hard = srs.rate(card, 2, new Date(t0.getTime() + 4 * 86_400_000));
    expect(hard.card.consecutiveAgain).toBe(3);
    expect(hard.leechWarn).toBe(false);
    const nextAgain = srs.rate(hard.card, 1, new Date(t0.getTime() + 5 * 86_400_000));
    expect(nextAgain.card.consecutiveAgain).toBe(4);
    expect(nextAgain.leechWarn).toBe(true);
  });

  test("legacy cards without consecutiveAgain or leechCount hydrate safely to 0", async () => {
    const srs = await createSrs();
    const now = new Date("2026-11-01T12:00:00Z");
    const fresh = srs.createCard("family", "fam.legacy", now);
    const legacy: Card = { ...fresh };
    delete legacy.consecutiveAgain;
    delete legacy.leechCount;
    const res = srs.rate(legacy, 1, now);
    expect(res.card.consecutiveAgain).toBe(1);
    expect(res.card.leechCount).toBe(0);
    expect(res.revlog.prev.consecutiveAgain).toBe(0);
    expect(res.revlog.prev.leechCount).toBe(0);
  });

  test("reviewItem overrides rehab duration to LEECH.rehabSec and forwards flags", async () => {
    const srs = await createSrs();
    const now = new Date("2026-11-01T12:00:00Z");
    const card = { ...srs.createCard("family", "fam.chd.quality-7th", now), consecutiveAgain: 6 };
    const item = reviewItem(
      srs,
      card,
      {
        cls: "family",
        family: "fam.chd.quality-7th" as ReviewItem["family"],
        domain: "chord",
        sec: 180,
        mic: false,
        perceptual: true,
        leech: true,
        rehab: true,
        skills: [],
      },
      now,
    );
    expect(item.sec).toBe(LEECH.rehabSec);
    expect(item.leech).toBe(true);
    expect(item.rehab).toBe(true);
    expect(item.consecutiveAgain).toBe(6);
  });

  test("planWarmup excludes leeches from opener, caps rehab at 1, and never starves normal due cards", () => {
    const cfg = recommendedGovernor(20);
    const due: ReviewItem[] = [
      makeItem({
        cardId: "fam.chd.quality-7th",
        domain: "chord",
        sec: LEECH.rehabSec,
        recall: 0.95,
        leech: true,
        rehab: true,
        consecutiveAgain: 6,
      }),
      makeItem({
        cardId: "fam.key.mode",
        domain: "key",
        sec: LEECH.rehabSec,
        recall: 0.92,
        leech: true,
        rehab: true,
        consecutiveAgain: 7,
      }),
      makeItem({
        cardId: "fam.deg.fet-major",
        domain: "degree",
        sec: 60,
        recall: 0.85,
        state: 2,
        lastRatings: [3, 3],
      }),
      makeItem({
        cardId: "fam.int.in-key",
        domain: "interval",
        sec: 60,
        recall: 0.6,
        state: 2,
        lastRatings: [3, 2],
      }),
    ];
    const plan = planWarmup(due, { today: 10, gapDays: 0, anchorFallback: null }, cfg);
    expect(plan.items[0]?.item.cardId).toBe("fam.deg.fet-major");
    const rehabItems = plan.items.filter((i) => i.kind === "rehab");
    expect(rehabItems).toHaveLength(1);
    const rehabIdx = plan.items.findIndex((i) => i.kind === "rehab");
    expect(plan.items[rehabIdx + 1]?.kind).not.toBe("listen");
    expect(plan.items.some((i) => i.item.cardId === "fam.int.in-key")).toBe(true);
    expect(plan.overflow.some((o) => o.rehab)).toBe(true);
  });

  test("restCandidate and earlyGraduate skip active leeches", () => {
    const cfg = recommendedGovernor(20);
    const active = [
      {
        cardId: "fam.sticky",
        level: 3,
        masteryLevel: 3,
        maxOpenLevel: 3,
        t90Days: 40,
        lastRatings: [3, 3] as [3, 3],
        mic: false,
        reps: 10,
        blockedIntroPending: false,
        consecutiveAgain: 6,
      },
      {
        cardId: "fam.healthy",
        level: 3,
        masteryLevel: 3,
        maxOpenLevel: 3,
        t90Days: 25,
        lastRatings: [3, 3] as [3, 3],
        mic: false,
        reps: 8,
        blockedIntroPending: false,
        consecutiveAgain: 0,
      },
    ];
    expect(restCandidate(active, cfg)).toBe("fam.healthy");
    expect(earlyGraduate(active, cfg, "time")).toBe("fam.healthy");
  });
});
