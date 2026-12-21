import { expect, test } from "bun:test";
import type { Trial } from "@oak/api";
import { createRegistry, DEFAULT_PROFILE, generateTrial, gradeTrial, trialAudio } from "@oak/drills";
import { families } from "../../../content/families.ts";
import { codeDifference, codeReference } from "./code-hearing.ts";
import { auditionPlan } from "./listen.ts";
import { expectedText, expectedValueOf, gradeDrillTrial, surfaceOf, trialAnswerOf } from "./model.ts";
import { answerPlan, CODE_REVIEW_RATE, comparePlan, cuePlan, stagingOf } from "./plans.ts";

const family = "fam.code.functions";
const f = createRegistry(families, []).family(family);
function draw(category: string, level = 1, seed = 1) {
  return generateTrial(f, { index: 0, family, level, category, seed }, DEFAULT_PROFILE, [category]);
}
const options = (trial: Trial) => trial.params.options as string[];

test("references are named, sorted and independent of which code was heard", () => {
  const trial = draw("scale-patterned");
  const cue = codeReference(trial);
  expect(cue?.guide).toContain("one scale per bar");
  expect(cue?.guide).toContain("octave");
  expect(cue?.plan.events).toHaveLength(2);
  expect(stagingOf(trial).cue).toBeNull();
  expect(cuePlan(trial)).toEqual(cue?.plan ?? null);
  const blind = { ...trial, expected: {}, params: { options: [...options(trial)].reverse() } };
  expect(codeReference(blind)).toEqual(cue);
  expect(
    codeReference({ ...blind, params: { options: ['n("0").scale("<Bb4:major C4:major>")'] } })?.label,
  ).toBe("Hear C4, then Bb4");
  const register = codeReference(draw("scale"));
  expect(Number(register?.plan.events[1]?.value.note) - Number(register?.plan.events[0]?.value.note)).toBe(
    12,
  );
});

test("replay only the changed second bar, choice first, without changing first-try credit", () => {
  const t = draw("scale-patterned");
  const code = options(t)[0] as string;
  const answer = { choice: [code] };
  const captured = { answer, taps: null };
  const diff = codeDifference(t, code);
  expect(diff?.tip).toContain("Bar 1 matches");
  expect(diff?.bar).toBe(2);
  const compare = auditionPlan(t, "compare", captured, DEFAULT_PROFILE);
  const events = compare?.events ?? [];
  expect(events).toHaveLength(8);
  expect(events.slice(0, 4)).toEqual(diff?.choice.events ?? []);
  expect(events.slice(4).map((e) => e.value)).toEqual(
    trialAudio(t)
      .stimulus.events.slice(4)
      .map((e) => e.value),
  );
  expect(events[4]?.at).toBeCloseTo(1 / t.cps + 0.55);
  expect(gradeTrial(f, t, { answer, rtMs: 4200, replays: 0 }, DEFAULT_PROFILE).credit).toBe(0);
  expect(comparePlan(t, { answer: t.expected, taps: null }, null)).toBeNull();
  expect(answerPlan(t).durationSec).toBeCloseTo(2 / t.cps / CODE_REVIEW_RATE);
  expect(comparePlan(t, { answer: { choice: ["a removed choice"] }, taps: null }, null)).toBeNull();
});

test("feedback distinguishes registers, changed notes, a missing chord tone and the first rest", () => {
  function tips(t: Trial) {
    return options(t)
      .map((o) => codeDifference(t, o)?.tip)
      .join(" ");
  }
  expect(tips(draw("scale"))).toContain("one octave");
  expect(tips(draw("scale"))).toContain("note 3");
  expect(tips(draw("transpose", 2))).toContain("throughout");
  expect(tips(draw("add", 2))).toContain("3 sounding together");
  const shifted = draw("time-shift", 4);
  expect(tips(shifted)).toContain("starts earlier");
  const diff = codeDifference(shifted, options(shifted)[0]);
  const tick = (plan: typeof diff) => plan?.target.events.find((e) => e.value.s === "rim");
  expect(tick(diff)?.at).toBe(0);
  expect(diff?.choice.events.find((e) => e.value.s === "rim")).toEqual(tick(diff));
  expect(diff?.target.events.find((e) => e.value.note)?.at).toBeCloseTo(1 / (6 * shifted.cps));
});

test("a repeated pitch still gives three distinct reverse-order choices without rewriting the saved draw", () => {
  const fresh = draw("rev", 3, 4);
  expect(options(fresh)).toHaveLength(3);
  // Simulate a legacy saved two-choice `rev` draw from before `spare` was passed to `pickCandidates`.
  const expected = fresh.expected.choice?.[0] as string;
  const legacyOpts = options(fresh).filter((o) => o === expected || !o.endsWith(".rev()"));
  const trial: Trial = { ...fresh, params: { ...fresh.params, options: legacyOpts } };
  const original = JSON.stringify(trial);
  expect(options(trial)).toHaveLength(2);
  const surface = surfaceOf(trial, f.def);
  if (surface.kind !== "widget" || surface.spec.ui !== "choice") throw new Error("Missing code choices");
  const spec = surface.spec;
  expect(spec.options).toHaveLength(3);
  expect(spec.options.filter((o) => options(trial).includes(o.id)).map((o) => o.id)).toEqual(options(trial));
  expect(expectedValueOf(spec, trial.expected)).toEqual(trial.expected.choice ?? null);
  expect(expectedText(spec, trial.expected)).toContain(trial.expected.choice?.[0] ?? "");
  for (const item of spec.options) {
    const answer = trialAnswerOf(trial, spec, [item.id]);
    if (!answer) throw new Error("No answer");
    const result = gradeDrillTrial(f, trial, { answer, rtMs: 4200, replays: 0 }, DEFAULT_PROFILE);
    const correct = item.id === trial.expected.choice?.[0];
    expect(result.credit).toBe(Number(correct));
    expect(Boolean(comparePlan(trial, { answer, taps: null }, null))).toBe(!correct);
    expect(item.label).toContain(item.id);
  }
  expect(surfaceOf(JSON.parse(original), f.def)).toEqual(surface);
  expect(JSON.stringify(trial)).toEqual(original);
});

test("free-practice draws can be compared after reload, without knowing the earlier key", () => {
  const categories = ["scale", "scale-patterned"];
  let prev: Trial | undefined;
  for (let seed = 0; seed < 12; seed++) {
    const trial = generateTrial(
      f,
      { index: seed, family, level: 1, category: "", seed },
      DEFAULT_PROFILE,
      categories,
      prev,
    );
    const miss = options(trial).find((o) => o !== trial.expected.choice?.[0]);
    expect(codeDifference(structuredClone(trial), miss)).not.toBeNull();
    prev = trial;
  }
});

test("every level has a playable reference and only distinct misses prompt a comparison", () => {
  for (const [index, l] of f.def.levels.entries())
    for (const category of l.categories) {
      for (let seed = 0; seed < 8; seed++) {
        const trial = draw(category, index + 1, seed);
        expect(codeReference(trial)?.plan.events.length).toBeGreaterThan(0);
        for (const o of options(trial)) {
          const diff = codeDifference(trial, o);
          expect(Boolean(diff)).toBe(o !== trial.expected.choice?.[0]);
          if (diff) expect(diff.tip).not.toMatch(/undefined|NaN/);
        }
      }
    }
});
