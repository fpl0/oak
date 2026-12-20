import { expect, test } from "bun:test";
import type { Exercise, GradeResult, Trial } from "@oak/api";
import { createRegistry, DEFAULT_PROFILE, FAMILIES, gradeTrial } from "@oak/drills";
import { comparePlan } from "../../drills/plans.ts";
import { reviewRows, tapReview } from "./debrief.ts";
import { familyResponse, handInItems, type ItemRecord } from "./model.ts";

const registry = createRegistry(FAMILIES, []);
const targets = [0, 0.25, 1, 1.5];

function item(echo: boolean) {
  const trial = {
    family: echo ? "fam.rhy.echo" : "fam.rhy.read",
    level: 4,
    expected: {},
    events: [],
    cps: 0.5,
    params: { mode: "tap", levels: 6, bars: 1, tapTargets: targets, responseAt: echo ? 2 : 0 },
  } as unknown as Trial;
  return { idx: 0, step: { title: "Test" }, exercise: { kind: "tap", prompt: "Tap." } as Exercise, trial };
}

function fixture(offset: number, echo = false) {
  const test = item(echo);
  const { trial } = test;
  const response = { taps: targets.map((t) => t + (echo ? 2 : 0) + offset) };
  const answer = familyResponse(response, 0, 1, echo ? 2 : 0);
  const tr = gradeTrial(registry.family(trial.family), trial, answer, DEFAULT_PROFILE);
  const timing = tapReview(trial, tr);
  if (!timing) throw new Error("Missing timing feedback");
  const record: ItemRecord = {
    idx: 0,
    score: tr.credit,
    result: null,
    skipped: false,
    response,
    tapReview: timing,
  };
  const row = reviewRows([test], [], [record], null)[0];
  return { test, record, row };
}

test("correct spacing well outside the timing window earns zero and specific advice", () => {
  for (const offset of [-0.11, 0.11]) {
    const { row, record, test } = fixture(offset);
    expect(record.score).toBe(0);
    expect(row?.answer).toContain("0 of 4 hits matched");
    expect(row?.next).toContain(offset > 0 ? "start a little earlier" : "start a little later");
    expect(row?.next).toContain("gaps between taps match");
    expect(handInItems([test], [record])[0]).not.toHaveProperty("tapReview");
  }
});

test("matching every hit can still earn partial timing credit", () => {
  const { row, record } = fixture(0.018);
  expect(record.score).toBeGreaterThan(0.8);
  expect(record.score).toBeLessThan(1);
  expect(row?.answer).toContain("4 of 4 hits matched, about 18 ms late");
  expect(row?.next).toContain("how close");
});

test("in-time performances keep their precise mark without a remedial flag", () => {
  const { row, record } = fixture(0.008);
  expect(record.score).toBeLessThan(1);
  expect(row?.mark).toContain("%");
  expect(row?.revisit).toBe(false);
  expect(row?.next).toContain("how close");
  expect(fixture(0.11).row?.revisit).toBe(true);
});

test("in-time tap takes with a real GradeResult from asResult are not flagged to revisit", () => {
  const withResult = (offset: number) => {
    const { test: itemDef, record } = fixture(offset);
    const result: GradeResult = {
      exerciseId: itemDef.exercise.id ?? "item-1",
      exerciseVersion: 1,
      attemptNo: 1,
      firstAttempt: true,
      mode: "lesson",
      status: record.score >= 1 ? "pass" : "fail",
      score: record.score,
      adjustedScore: record.score,
      dims: {},
      constraints: [],
      diagnostics: [],
      messages: [],
      assist: { rung: 0, tutorHints: 0, extraReplays: 0, revealed: false },
    };
    return reviewRows([itemDef], [], [{ ...record, result }], null)[0];
  };
  const good = withResult(0.008);
  expect(good?.mark).toContain("%");
  expect(good?.revisit).toBe(false);
  expect(good?.next).toContain("how close");
  expect(withResult(0.11)?.revisit).toBe(true);
});

test("an echo comparison retains the learner’s early pickup and removes the call once", () => {
  const { test, record, row } = fixture(-0.11, true);
  expect(row?.taps?.[0]).toBeCloseTo(-0.11);
  const plan = comparePlan(test.trial, { taps: row?.taps ?? null, answer: null }, null);
  const clicks = plan?.events.filter((e) => e.value.s === "hh");
  const rims = plan?.events.filter((e) => e.value.s === "rim");
  expect(clicks?.[0]?.at).toBeCloseTo(0.11);
  expect(rims?.[0]?.at).toBeCloseTo(0);
  expect(clicks?.[4]?.at).toBeCloseTo(rims?.[4]?.at ?? -1);
  expect(record.response).toEqual({ taps: targets.map((t) => t + 2 - 0.11) });
});

test("legacy takes can be heard without guessing a grade, skipped or empty takes have no comparison", () => {
  const { test, record } = fixture(0);
  const { tapReview: _, ...legacy } = record;
  const review = (r: ItemRecord) => reviewRows([test], [], [r], null)[0];
  expect(review(legacy)?.taps).toEqual(targets);
  expect(review(legacy)?.answer).toBeNull();
  expect(review({ ...legacy, response: { taps: [] } })?.taps).toBeUndefined();
  expect(review({ ...record, skipped: true })?.answer).toBeNull();
  expect(review({ ...record, skipped: true })?.taps).toBeUndefined();
});

test("two-handed timing feedback keeps the lanes separate", () => {
  const { trial } = item(false);
  trial.params.tapLanes = [
    { key: "f", label: "Left", targets: [0, 1] },
    { key: "j", label: "Right", targets: [0, 2 / 3, 4 / 3] },
  ];
  const feedback = tapReview(trial, {
    rtMs: 2000,
    replays: 1,
    credit: 0.6,
    correct: false,
    diagnostics: [],
    tapStats: [
      { key: "F", matched: 2, total: 2, extra: 0, meanOffsetMs: 0 },
      { key: "J", matched: 1, total: 3, extra: 1, meanOffsetMs: 2 },
    ],
  });
  expect(feedback?.summary).toContain("F: 2 of 2 matched");
  expect(feedback?.summary).toContain("J: 1 of 3 matched");
  expect(feedback?.advice).toContain("one hand");
});
