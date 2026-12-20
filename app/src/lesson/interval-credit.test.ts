import { expect, test } from "bun:test";
import type { Degree, Exercise, Trial } from "@oak/api";
import {
  createRegistry,
  FAMILIES,
  generateSet,
  gradeTrial,
  planSet,
  setOutcome,
  trialMarks,
} from "@oak/drills";
import { gradeExercise } from "@oak/grader";
import { createSrs } from "@oak/srs";
import { outcomeOfRecord } from "../drills/inflight.ts";
import { gradeDrillTrial, summarize, summaryView, trialRecord } from "../drills/model.ts";
import { familyTrial, gradeStep, NEUTRAL_PROFILE } from "./grading.ts";

const id = "fam.int.in-key";
const family = createRegistry(FAMILIES, []).family(id);
const profile = NEUTRAL_PROFILE;
const correct = (trial: Trial) => trial.expected.degrees as [Degree, Degree];
const change = (trial: Trial, slot: number) => {
  const pair = [...correct(trial)];
  pair[slot] = pair[slot] === "3" ? "5" : "3";
  return pair;
};
const drill = (trial: Trial, degrees: Degree[]) =>
  gradeTrial(family, trial, { answer: { degrees }, rtMs: 1600, replays: 0 }, profile);

test("in a fixed-home interval the only unknown degree decides the distance, including octaves", () => {
  for (const level of [1, 2]) {
    const home = level - 1;
    for (const category of family.def.categories) {
      const trial = familyTrial(id, level, category.id, 12349, profile);
      const pair = correct(trial);
      expect(pair[home]).toBe("1");
      expect(drill(trial, pair)).toMatchObject({ credit: 1, correct: true });
      const other = 1 - home;
      const wrong = change(trial, other);
      const miss = drill(trial, wrong);
      expect(miss).toMatchObject({ credit: 0, correct: false, confusion: [pair[other], wrong[other]] });
      expect(miss.diagnostics[0]?.where?.slot).toBe(other + 1);
      const evidence = trialMarks(family.def, trial.category, trial.params, miss.credit);
      expect(evidence.length).toBeGreaterThan(0);
      expect(evidence.every((e) => e.score === 0)).toBe(true);
      for (const bad of [change(trial, home), pair.slice(0, 1), [...pair, "1" as const]])
        expect(drill(trial, bad).credit).toBe(0);
    }
  }
});

test("only first attempts influence the set, its rating and retained summary", async () => {
  const open = family.def.categories.map((c) => c.id);
  const plan = planSet(family, {
    family: id,
    setId: "synthetic-interval",
    level: 1,
    categoryStats: {},
    quiet: false,
    openCategories: open,
    blockedRemaining: 0,
  });
  const trials = generateSet(family, plan, profile, open);
  const records = trials.map((trial, i) => {
    const answer = { degrees: i % 2 ? change(trial, 1) : correct(trial) };
    const result = gradeDrillTrial(family, trial, { answer, rtMs: 1800, replays: 0 }, profile);
    const record = trialRecord(trial, i, { answer, result }, { at: "2026-12-15T12:00:00.000Z" });
    if (!result.correct) expect(drill(trial, correct(trial)).correct).toBe(true);
    return record;
  });
  const outcomes = records.map(outcomeOfRecord);
  const summary = summarize(plan, trials, outcomes);
  expect(summary.trials).toBe(8);
  expect(summary.meanCredit).toBe(0.5);
  const scheduler = await createSrs({ timeZone: "Europe/Dublin" });
  const now = new Date("2026-12-15T12:00Z");
  const card = scheduler.createCard("family", id, now);
  const outcome = setOutcome(family, summary, { cardLevel: 1 });
  const review = scheduler.review(card, outcome, now);
  expect(review.rating).toBe(1);
  expect(review.card.scheduledDays).toBe(1);
  expect(review.card.scheduledDays).toBeLessThan(
    scheduler.review(card, { ...outcome, meanCredit: 0.75 }, now).card.scheduledDays,
  );
  const view = summaryView({
    def: family.def,
    summary,
    outcomes,
    records,
    purpose: "srs",
    finish: null,
    cardLevel: 1,
    before: null,
    profile,
  });
  expect(view).toMatchObject({ accuracy: "4 of 8", rating: "Again", credit: null });
  expect(view.word).toBe("worth another listen");
  const saved = records[1];
  if (!saved) throw new Error("Missing synthetic first attempt");
  expect(outcomeOfRecord({ ...saved, credit: 0.5 }).result.credit).toBe(0.5);
});

test("guided checks and practice agree, retaining positional feedback and credit with two unknowns", async () => {
  for (const level of [1, 2, 3, 4, 5]) {
    const trial = familyTrial(id, level, "i5", 866, profile);
    const ex: Exercise = {
      id: "qa",
      version: 1,
      role: "check",
      prompt: "Listen for the two notes.",
      kind: "identify",
      skills: [],
      hints: null,
      tests: [],
      stimulus: { src: "generator", family: id, level },
      cue: trial.cue,
      answer: {
        ui: "degree-pad",
        set: ["1", "2", "3", "4", "5", "6", "7"],
        sequenceLen: 2,
        syllables: false,
      },
      correct: {},
    };
    const slot = level === 1 ? 1 : 0;
    const wrong = change(trial, slot);
    const score = level < 3 ? 0 : 0.5;
    const lesson = (degrees: Degree[], attemptNo: number) =>
      gradeStep(
        {
          grade: gradeExercise,
          evaluate: async () => {
            throw new Error("No authored audio lookup expected");
          },
        },
        {
          ownerId: "U04.L01",
          key: { tonic: "C", mode: "major" },
          meter: "4/4",
          bpm: 92,
          profile,
          allowPreview: false,
          unlocked: new Set(),
        },
        ex,
        { answer: { degrees } },
        { trial, params: {}, attemptNo, rung: 0, extraReplays: 0 },
      );
    const result = await lesson(wrong, 1);
    expect(result.status).toBe("fail");
    expect(result.score).toBe(score);
    expect(result.adjustedScore).toBe(score);
    expect(result.dims?.choice?.score).toBe(score);
    expect(result.diagnostics.find((d) => d.id === "id.wrong")?.where?.slot).toBe(slot + 1);
    expect(drill(trial, wrong).credit).toBe(score);
    expect((await lesson(correct(trial), 2)).status).toBe("pass");
  }
});
