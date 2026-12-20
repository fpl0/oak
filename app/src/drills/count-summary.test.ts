import { expect, test } from "bun:test";
import type { DrillTrialRecord, Trial } from "@oak/api";
import { createRegistry, DEFAULT_PROFILE, FAMILIES, generateTrial, gradeTrial } from "@oak/drills";
import { outcomeOfRecord } from "./inflight.ts";
import { summarize, summaryView, trialRecord } from "./model.ts";

const id = "fam.rhy.count";
const family = createRegistry(FAMILIES, []).family(id);
const grids = ["eighths", "sixteenths", "triplets", "compound"];
type Picked = [string, string, string?];

// Pick synthetic trials on which the proposed choice was actually offered.
function countTrial(category: string, clap: string, choice: string, index: number) {
  const level = 1 + grids.indexOf(category);
  for (let seed = index * 1000; seed < (index + 1) * 1000; seed++) {
    const trial = generateTrial(family, { family: id, category, level, seed, index }, DEFAULT_PROFILE, grids);
    if (
      trial.expected.choice?.[0] === clap &&
      Array.isArray(trial.params.options) &&
      trial.params.options.includes(choice)
    )
      return trial;
  }
  throw new Error("Missing synthetic trial");
}

// Use the actual choice grader and the same first-try records that survive a reload.
function countSet(picks: Picked[], adjust?: (r: DrillTrialRecord) => DrillTrialRecord) {
  const trials: Trial[] = [];
  const records = picks.map(([clap, choice, category = "eighths"], index) => {
    const trial = countTrial(category, clap, choice, index);
    trials.push(trial);
    const answer = { choice: [choice] };
    const result = gradeTrial(family, trial, { answer, rtMs: 1200, replays: 0 }, DEFAULT_PROFILE);
    const record = trialRecord(trial, index, { answer, result }, { at: "2026-12-15T12:00:00.000Z" });
    return adjust ? adjust(record) : record;
  });
  const outcomes = records.map(outcomeOfRecord);
  const plan = {
    setId: "local",
    family: family.def.id,
    level: 1,
    trials: [],
    estSec: 0,
    preload: [],
    blockedIntro: false,
  };
  const summary = summarize(plan, trials, outcomes);
  return summaryView({
    def: family.def,
    summary,
    outcomes,
    records,
    purpose: "srs",
    finish: null,
    cardLevel: 1,
    before: null,
    profile: DEFAULT_PROFILE,
  });
}

test("Count it groups distinct one-tick misses, retaining the fifth miss and first-try score after retries", () => {
  const result = countSet(
    [
      ["1", "1&"],
      ["1&", "2"],
      ["2", "2"],
      ["3", "3&"],
      ["2&", "2&"],
      ["3", "4"],
      ["4", "4"],
      ["2", "2&"],
    ],
    (r) => ({ ...r, retries: r.correct ? 0 : 2 }),
  );
  expect(result.accuracy).toBe("3 of 8");
  expect(result.moved).toHaveLength(1);
  expect(result.moved[0]).toContain("4 of 5");
  expect(result.moved[0]).toContain("one tick later in the bar");
  expect(result.moved[0]).toContain("1 and 2 and");
  expect(result.moved[0]).not.toMatch(/tap|late response|speed up/i);
  expect(result.countQuestion).toContain("later");
});

test("Count it uses the spoken grid and can spot earlier choices on either side of a beat", () => {
  for (const [grid, pairs, words] of [
    [
      "eighths",
      [
        ["1&", "1"],
        ["2", "1&"],
        ["4", "3&"],
      ],
      "1 and 2 and",
    ],
    [
      "sixteenths",
      [
        ["1&", "1e"],
        ["2", "1a"],
        ["4", "3a"],
      ],
      "1 e and a",
    ],
    [
      "triplets",
      [
        ["2", "1let"],
        ["3trip", "3"],
        ["4let", "4trip"],
      ],
      "1 trip let",
    ],
    [
      "compound",
      [
        ["2", "1li"],
        ["1li", "1la"],
        ["2la", "2"],
      ],
      "1 la li",
    ],
  ] as const) {
    const view = countSet(pairs.map(([heard, chosen]) => [heard, chosen, grid]));
    expect(view.moved[0]).toContain("one tick earlier in the bar");
    expect(view.moved[0]).toContain(words);
    expect(view.countQuestion).toContain("earlier");
  }
});

test("Count it helps when every miss was adjacent but the direction varied", () => {
  const view = countSet([
    ["2", "1&"],
    ["1&", "2"],
    ["2&", "3"],
  ]);
  expect(view.moved[0]).toContain("when it was");
  expect(view.moved[1]).toContain("All 3 misses were one tick away");
  expect(view.moved[1]).toContain("1 and 2 and");
  expect(view.countQuestion).toBeUndefined();
  for (const other of [
    ["3", "2"],
    ["4&", "1"],
    ["2&", "3", "sixteenths"],
  ] satisfies Picked[]) {
    expect(countSet([["2", "1&"], ["1&", "2"], other]).moved).toHaveLength(1);
  }
});

test("Count it leaves isolated or ambiguous misses on the existing exact-pair summary", () => {
  const pair: Picked = ["2", "2&"];
  for (const picks of [
    [pair, pair],
    [pair, pair, pair, ["1&", "1"], ["3", "2&"], ["4", "3&"]],
    [pair, pair, ["2", "2&", "sixteenths"]],
    [pair, pair, ["2", "2e", "sixteenths"]],
    [
      ["4&", "1"],
      ["4&", "1"],
      ["4&", "1"],
    ],
  ] satisfies Picked[][]) {
    const v = countSet(picks);
    expect(v.moved[0]).toContain("when it was");
    expect(v.countQuestion).toBeUndefined();
  }
  for (const change of [
    (r: DrillTrialRecord) => ({ ...r, revealed: true }),
    (r: DrillTrialRecord) => ({ ...r, response: { ...r.response, skipped: true } }),
    (r: DrillTrialRecord) => ({ ...r, params: { meter: "6/8" } }),
    (r: DrillTrialRecord) => ({ ...r, response: { ...r.response, answer: null } }),
  ])
    expect(countSet([pair, pair, pair], (r) => (r.idx === 2 ? change(r) : r)).countQuestion).toBeUndefined();
});

test("Count it reports only the grid that supports a pattern, even in a mixed set", () => {
  const view = countSet([
    ["1", "1&"],
    ["2", "2&"],
    ["3", "3&"],
    ["1", "1e", "sixteenths"],
  ]);
  expect(view.moved[0]).toContain("Eighth notes");
  expect(view.moved[0]).toContain("3 of 3");
});
