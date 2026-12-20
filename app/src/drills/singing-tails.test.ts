import { expect, test } from "bun:test";
import type { FamilyId } from "@oak/api";
import { type AudioPlan, createRegistry, DEFAULT_PROFILE, generateTrial, trialAudio } from "@oak/drills";
import { families } from "../../../content/families.ts";
import { answerPlan, comparePlan, resolutionOf, stagingOf } from "./plans.ts";

const registry = createRegistry(families, []);
function example(id: FamilyId, level: number, category: string) {
  const family = registry.family(id);
  return generateTrial(
    family,
    {
      family: id,
      level,
      category,
      seed: 777,
      index: 0,
      sungResolution: family.def.generator === "degree-id",
    },
    DEFAULT_PROFILE,
    family.def.categories.map((c) => c.id),
  );
}
function checkNotes(plan: AudioPlan | null | undefined) {
  if (!plan?.events.length) throw Error("Missing sung model");
  for (const { at, dur, value } of plan.events) {
    if (value.note === undefined) continue;
    const tail = Number(value.release);
    expect(tail).toBeGreaterThan(0);
    expect(at + dur + tail).toBeLessThanOrEqual(plan.durationSec + 1e-6);
  }
}

test("pitch-match keeps its simultaneous and delayed windows, including the one-second pause", () => {
  for (const level of [1, 2, 3, 4]) {
    const trial = example("fam.pit.match", level, "match");
    const { stimulus, responseAt, responseSec, endAt } = stagingOf(trial);
    expect(responseAt).toBe(level === 1 ? 0 : level === 2 ? 2 : 3);
    expect(responseSec).toBeCloseTo(2.6);
    expect(endAt).toBeCloseTo(responseAt + responseSec + 0.3);
    expect(stimulus?.durationSec).toBe(2);
    checkNotes(stimulus);
    const target = stimulus?.events[0];
    expect((target?.dur ?? 0) + Number(target?.value.release)).toBeCloseTo(2);
    checkNotes(answerPlan(trial));
    checkNotes(comparePlan(trial, { taps: null, answer: null }, [{ midi: 60, cents: 0, credit: 1 }]));
  }
});

test("sung resolutions stop at the model boundary without changing any step, duration or order", () => {
  for (const level of [2, 3]) {
    const trial = example("fam.deg.fet-major", level, "deg.4");
    const raw = trialAudio(trial).resolution;
    const { plan, playFirst } = resolutionOf(trial);
    expect(playFirst).toBe(level === 2);
    expect(plan?.events.length).toBe(4);
    expect(plan?.durationSec).toBe(raw?.durationSec);
    expect(plan?.events.map((e) => [e.at, e.value.note])).toEqual(
      raw?.events.map((e) => [e.at, e.value.note]),
    );
    checkNotes(plan);
    expect(stagingOf(trial).stimulus).toEqual(trialAudio(trial).stimulus);
  }
});
