import { expect, test } from "bun:test";
import { createSrs, DECISION_2, recommendedGovernor, type Srs, WARMUP_SHORT_SEC } from "../index.ts";
import { DEFAULT_LEARNER, simulate } from "./simulate.ts";

const base = await createSrs({ factRetention: DECISION_2.factRetention });

// The first lesson opens a deck. On the second day all six first attempts
// miss. Give them different learning steps to distinguish due order from
// response order, including two cards that are still early at Make.
function missedCards(entry: string, minutes: number[]) {
  const first: string[] = [];
  const retries: string[] = [];
  const ids = minutes.map((_, i) => `fact.${i}`);
  const observed: Srs = {
    ...base,
    rate(card, rating, at, opts) {
      const review = base.rate(card, rating, at, opts);
      if (card.reps > 0) {
        retries.push(card.id);
        expect(base.isDue(card, at)).toBe(true);
        return review;
      }
      expect(rating).toBe(1);
      const delay = minutes[first.length] as number;
      first.push(card.id);
      return {
        ...review,
        card: {
          ...review.card,
          dueAt: new Date(at.getTime() + delay * 60_000).toISOString(),
          scheduledDays: delay / 1440,
        },
      };
    },
  };
  const { rows } = simulate(observed, {
    seed: "quick-recall",
    days: 2,
    targetMinutes: 20,
    learner: { ...DEFAULT_LEARNER, factNewP: 0 },
    governor: recommendedGovernor(20),
    calendar: "weekdays",
    durationJitter: 0,
    gaps: [],
    termsPerLesson: 0,
    catalog: {
      families: [],
      levelGates: {},
      deckBatches: [["deck.fixture", "U01.L01", ids, ids.length]],
      deckCards: new Map(ids.map((id, index) => [id, { index, fastRtMs: 3000 }])),
      order: ["U01.L01", entry],
    },
  });
  expect(first).toEqual(ids);
  return { retries, row: rows.at(-1) };
}

test("Quick Recall takes the first three elapsed steps at Make in due order", () => {
  expect(missedCards("U01.L02", [30, 8, 3, 5, 1, 30]).retries).toEqual(["fact.4", "fact.2", "fact.3"]);
  expect(missedCards("U01.L02", [5, 30, 30]).retries).toEqual(["fact.0"]);
});

test("checkpoint, gym and capstone days have no lesson retries", () => {
  for (const id of ["U01.CP", "GYM.01", "CF-T.S1"]) {
    const { row, retries } = missedCards(id, [5, 5]);
    expect(retries).toEqual([]);
    if (id === "CF-T.S1") expect(row).toMatchObject({ kind: "capstone", budgetSec: WARMUP_SHORT_SEC });
  }
});

test("six months of weekly returns leave room for deck cards across checkpoints and tracks", () => {
  const ids = Array.from({ length: 10 }, (_, i) => `fact.week.${i}`);
  const visited = new Set<string>();
  const observed: Srs = {
    ...base,
    rate(card, rating, at, opts) {
      if (ids.includes(card.id)) visited.add(card.id);
      return base.rate(card, rating, at, opts);
    },
  };
  const { rows, summary } = simulate(observed, {
    seed: "weekly",
    days: 182,
    targetMinutes: 20,
    learner: { ...DEFAULT_LEARNER, inLessonEvidenceProb: 0 },
    governor: recommendedGovernor(20),
    calendar: "weekdays",
    durationJitter: 0,
    gaps: Array.from({ length: 26 }, (_, week) => [7 * week + 1, 7 * week + 6]),
    termsPerLesson: 0,
    catalog: {
      families: (["fam.pit.compare", "fam.rhy.read"] as const).map((id) => ({
        id,
        kind: "P",
        domain: "pitch",
        unlock: "U01.L01",
        mix: null,
        masteryLevel: 6,
        topLevel: 6,
        trialsPerSet: 6,
        estTrialSec: 10,
        mic: false,
        fastRtMs: 3000,
      })),
      levelGates: {},
      deckBatches: [
        ["deck.fixture", "U01.L01", ids.slice(0, 5), 2],
        ["deck.fixture", "A1.L01", ids.slice(5), 2],
      ],
      deckCards: new Map(ids.map((id, index) => [id, { index, fastRtMs: 3000 }])),
      order: ["U01.L01", "U01.L02", "U01.CP", "A1.L01", "A1.CP", "C0.S1", "U02.L01"],
    },
  });
  expect(rows).toHaveLength(26);
  expect(rows.filter((row) => row.budgetSec === WARMUP_SHORT_SEC)).toHaveLength(3);
  expect(rows.every((row) => row.plannedSec <= row.budgetSec)).toBe(true);
  expect(summary.deckPending.atEnd).toBe(0);
  expect([...visited].sort()).toEqual(ids);
});

test("a credited lesson review ends the wait for that presentation", () => {
  // Both concepts are due daily and only one fits. Equal recall makes the
  // same concept open each warm-up. The lesson reviews the other one.
  const dueTomorrow = (at: Date) => new Date(at.getTime() + 86_400_000).toISOString();
  const daily: Srs = {
    ...base,
    retrievability: () => 0.9,
    rate(card, rating, at, opts) {
      const result = base.rate(card, rating, at, opts);
      return { ...result, card: { ...result.card, dueAt: dueTomorrow(at) } };
    },
    review(card, outcome, at, opts) {
      const result = base.review(card, outcome, at, opts);
      return { ...result, card: { ...result.card, dueAt: dueTomorrow(at) } };
    },
  };
  const rowsFor = (prob: number) =>
    simulate(daily, {
      seed: "repeat",
      days: 4,
      targetMinutes: 20,
      learner: { ...DEFAULT_LEARNER, inLessonEvidenceProb: prob },
      governor: recommendedGovernor(20),
      calendar: "weekdays",
      durationJitter: 0,
      gaps: [],
      termsPerLesson: 0,
      catalog: {
        families: (["fam.pit.compare", "fam.rhy.read"] as const).map((id) => ({
          id,
          kind: "C",
          domain: "pitch",
          unlock: "U01.L01",
          mix: null,
          masteryLevel: 1,
          topLevel: 1,
          trialsPerSet: 10,
          estTrialSec: 16,
          mic: false,
          fastRtMs: 3000,
        })),
        levelGates: {},
        deckBatches: [],
        deckCards: new Map(),
        order: ["U01.L01", "U01.L02", "U01.L03", "U01.L04"],
      },
    }).rows.slice(1);
  const credited = rowsFor(1);
  expect(credited.map((r) => r.overflowSec)).toEqual([160, 160, 160]);
  expect(credited.map((r) => r.oldestUndeliveredDays)).toEqual([0, 0, 0]);
  expect(rowsFor(0)[1]?.oldestUndeliveredDays).toBe(1);
});
