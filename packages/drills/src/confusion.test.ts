import { describe, expect, test } from "bun:test";
import { type ConfusionTrialInput, extractConfusionPairs } from "./confusion.ts";

const mkTrial = (overrides: Partial<ConfusionTrialInput>): ConfusionTrialInput => ({
  familyId: "fam.chd.quality-7th",
  category: "m7b5",
  level: 2,
  credit: 0,
  correct: false,
  confusion: ["m7b5", "dim7"],
  response: { answer: { qualities: ["dim7"] } },
  at: "2026-12-10T12:00:00Z",
  ...overrides,
});

describe("extractConfusionPairs", () => {
  const now = "2026-12-20T12:00:00Z";

  test("aggregates bidirectional confusions inside windowDays and ranks by count then lowest accuracy", () => {
    const trials: ConfusionTrialInput[] = [
      // 4 bidirectional confusions on m7b5 <-> dim7 (2 each way) + 2 correct = 6 total (33% acc)
      mkTrial({ at: "2026-12-01T12:00:00Z", category: "m7b5", confusion: ["m7b5", "dim7"] }),
      mkTrial({ at: "2026-12-02T12:00:00Z", category: "m7b5", confusion: ["m7b5", "dim7"] }),
      mkTrial({ at: "2026-12-03T12:00:00Z", category: "dim7", confusion: ["dim7", "m7b5"] }),
      mkTrial({ at: "2026-12-04T12:00:00Z", category: "dim7", confusion: ["dim7", "m7b5"] }),
      mkTrial({ at: "2026-12-05T12:00:00Z", category: "m7b5", correct: true, credit: 1, confusion: null }),
      mkTrial({ at: "2026-12-06T12:00:00Z", category: "dim7", correct: true, credit: 1, confusion: null }),
      // 3 confusions on aeolian/minor <-> dorian via fallback answer.choice (no confusion tuple)
      mkTrial({
        familyId: "fam.key.mode",
        category: "minor",
        confusion: null,
        response: { answer: { choice: ["dorian"] } },
        at: "2026-12-15T12:00:00Z",
      }),
      mkTrial({
        familyId: "fam.key.mode",
        category: "dorian",
        confusion: null,
        response: { answer: { choice: ["minor"] } },
        at: "2026-12-16T12:00:00Z",
      }),
      mkTrial({
        familyId: "fam.key.mode",
        category: "minor",
        confusion: null,
        response: { answer: { choice: ["dorian"] } },
        at: "2026-12-17T12:00:00Z",
      }),
      // Below threshold (only 2 wrongs)
      mkTrial({ familyId: "fam.int.isolated", category: "P4", confusion: ["P4", "P5"] }),
      mkTrial({ familyId: "fam.int.isolated", category: "P5", confusion: ["P5", "P4"] }),
      // Outside 30-day window (ignored)
      mkTrial({
        familyId: "fam.int.isolated",
        category: "P4",
        confusion: ["P4", "P5"],
        at: "2026-10-01T12:00:00Z",
      }),
      // Skipped, revealed, and blank answers (ignored)
      mkTrial({
        familyId: "fam.int.isolated",
        category: "P4",
        confusion: ["P4", "P5"],
        response: { skipped: true },
      }),
      mkTrial({ familyId: "fam.int.isolated", category: "P4", confusion: ["P4", "P5"], revealed: true }),
      mkTrial({ familyId: "fam.int.isolated", category: "P4", confusion: ["P4", "—"] }),
    ];

    const pairs = extractConfusionPairs(trials, { windowDays: 30, minWrong: 3, now });
    expect(pairs).toHaveLength(2);

    expect(pairs[0]).toMatchObject({
      familyId: "fam.chd.quality-7th",
      a: "dim7",
      b: "m7b5",
      count: 4,
      aToB: 2,
      bToA: 2,
      totalOnPair: 6,
      accuracyOnPair: 0.333,
    });
    expect(pairs[0]!.examples).toHaveLength(3);

    expect(pairs[1]).toMatchObject({
      familyId: "fam.key.mode",
      a: "dorian",
      b: "minor",
      count: 3,
      aToB: 1,
      bToA: 2,
      totalOnPair: 3,
      accuracyOnPair: 0,
    });
  });

  test("returns empty array when no pair meets minWrong", () => {
    const trials = [mkTrial({}), mkTrial({})];
    expect(extractConfusionPairs(trials, { minWrong: 3, now })).toEqual([]);
  });

  test("extracts fallback confusion pairs from response.answer.text", () => {
    const trials = [0, 1, 2].map((i) =>
      mkTrial({
        familyId: "fam.not.read",
        category: "F4",
        confusion: null,
        response: { answer: { text: ["G4"] } },
        at: `2026-12-1${i}T12:00:00Z`,
      }),
    );
    const pairs = extractConfusionPairs(trials, { windowDays: 30, minWrong: 3, now });
    expect(pairs).toHaveLength(1);
    expect(pairs[0]).toMatchObject({
      familyId: "fam.not.read",
      a: "F4",
      b: "G4",
      count: 3,
      aToB: 3,
      bToA: 0,
    });
  });
});
