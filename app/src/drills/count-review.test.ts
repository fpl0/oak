import { expect, test } from "bun:test";
import { createRegistry, DEFAULT_PROFILE, FAMILIES, generateTrial, trialAudio } from "@oak/drills";
import { countPosition, countReview } from "./count-review.ts";
import { auditionPlan } from "./listen.ts";
import { answerPlan, stagingOf } from "./plans.ts";

const id = "fam.rhy.count";
const family = createRegistry(FAMILIES, []).family(id);
const categories = ["eighths", "sixteenths", "triplets", "compound"];
function draw(category: string, seed: number) {
  const level = categories.indexOf(category) + 1;
  return generateTrial(family, { family: id, level, category, seed, index: 0 }, DEFAULT_PROFILE, categories);
}

test("the Count it clap ends before the next tick in every kit, including a fast sixteenth", () => {
  const banks = new Set<string>();
  for (let seed = 0; seed < 80; seed++) {
    const trial = draw("sixteenths", seed);
    const plan = trialAudio(trial).stimulus;
    const interval = 1 / (16 * trial.cps);
    const clap = plan.events.find((e) => e.value.s === "cp");
    if (!clap) throw new Error("Missing clap");
    banks.add(clap.value.bank ?? "default");
    expect(clap.value.gain).toBeLessThan(1);
    // Superdough plays the full sample when no release is supplied, regardless of dur.
    for (const e of plan.events) {
      expect(e.value.release).toBeGreaterThan(0);
      expect(e.dur + Number(e.value.release)).toBeLessThan(interval);
    }
    const hats = plan.events.filter((e) => e.value.s === "hh");
    expect(hats).toHaveLength(32);
    expect(hats.slice(0, 16).map((e) => e.value)).toEqual(hats.slice(16).map((e) => e.value));
    expect(hats[0]?.value.gain).toBeGreaterThan(hats[4]?.value.gain ?? 0);
    expect(hats[4]?.value.gain).toBeGreaterThan(hats[3]?.value.gain ?? 0);
  }
  expect(banks.size).toBe(6);
});

test("the count review slows both bars together, adding a click on each beat only after answering", () => {
  for (const category of categories) {
    const trial = draw(category, 37);
    const raw = stagingOf(trial).stimulus;
    if (!raw) throw new Error("Missing stimulus");
    const replay = auditionPlan(trial, "again", { answer: null, taps: null }, DEFAULT_PROFILE);
    expect(replay).toEqual(raw);
    expect(raw.preload).not.toContain("rim");
    const review = answerPlan(trial);
    expect(review.durationSec).toBeCloseTo(raw.durationSec / 0.75);
    const beats = category === "compound" ? 2 : 4;
    const clicks = review.events.filter((e) => e.value.s === "rim");
    expect(clicks).toHaveLength(2 * beats);
    for (const [i, click] of clicks.entries()) expect(click.at).toBeCloseTo(i / beats / trial.cps / 0.75);
    expect(review.preload).toContain("rim");
    const clap = raw.events.find((e) => e.value.s === "cp");
    expect(review.events.find((e) => e.value.s === "cp")?.at).toBeCloseTo((clap?.at ?? -1) / 0.75);
  }
});

test("the marked count and the live cursor follow the recording at both speeds", () => {
  for (const category of categories) {
    for (let seed = 0; seed < 24; seed++) {
      const trial = draw(category, seed);
      const review = countReview(trial);
      if (!review) throw new Error("Missing count strip");
      const steps = review.groups.flat();
      const beats = category === "compound" ? 2 : 4;
      const divisions = category === "eighths" ? 2 : category === "sixteenths" ? 4 : 3;
      expect(review.groups).toHaveLength(beats);
      expect(steps).toHaveLength(divisions * beats);
      expect(steps[review.clap]?.label).toBe(trial.expected.choice?.[0] ?? "");
      for (const [plan, cps] of [
        [trialAudio(trial).stimulus, trial.cps],
        [answerPlan(trial), trial.cps * 0.75],
      ] as const) {
        expect(countPosition(steps.length, -0.01, cps)).toBeNull();
        const hats = plan.events.filter((e) => e.value.s === "hh");
        for (const [i, e] of hats.entries())
          expect(countPosition(steps.length, e.at, cps)).toEqual({
            bar: i < steps.length ? 1 : 2,
            step: i % steps.length,
          });
        const clap = plan.events.find((e) => e.value.s === "cp");
        expect(countPosition(steps.length, clap?.at ?? -1, cps)).toEqual({ bar: 2, step: review.clap });
        expect(countPosition(steps.length, plan.durationSec, cps)).toBeNull();
      }
    }
  }
});
