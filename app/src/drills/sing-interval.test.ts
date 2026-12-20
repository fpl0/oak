import { expect, test } from "bun:test";
import { createRegistry, DEFAULT_PROFILE, generateTrial } from "@oak/drills";
import type { SungTarget } from "@oak/pitch";
import { families } from "../../../content/families.ts";
import { readyPrompt, sungListenLabels } from "./copy.ts";
import { auditionPlan } from "./listen.ts";
import { levelNews } from "./model.ts";
import { presentationPlan, stagingOf, targetMidisOf } from "./plans.ts";
import { quietSingText } from "./wave7.ts";

const family = createRegistry(families, []).family("fam.int.sing");
const captured = { taps: null, answer: null };
const semitones = new Map([
  ["m2", 1],
  ["M2", 2],
  ["m3", 3],
  ["M3", 4],
  ["P4", 5],
  ["P5", 7],
  ["m6", 8],
  ["M6", 9],
  ["m7", 10],
  ["M7", 11],
  ["P8", 12],
]);

function* intervals(level: number, width: number, count = 1) {
  const profile = { ...DEFAULT_PROFILE, comfLow: 48, comfHigh: 48 + width };
  const categories = family.def.levels[level - 1]?.categories ?? [];
  for (const category of categories) {
    for (let seed = 0; seed < count; seed++) {
      const trial = generateTrial(
        family,
        { index: 0, family: family.def.id, level, category, seed },
        profile,
        categories,
      );
      const start = trial.events[0]?.midi;
      const target = (trial.params.singTargets as SungTarget[])[0]?.midi;
      if (start == null || target == null) throw new Error("Missing sung pair");
      yield { profile, trial, start, target };
    }
  }
}

for (const level of [1, 2, 3]) {
  test(`sung intervals at L${level} keep the sung destination in range and preserve the leap`, () => {
    for (const width of [7, 10, 12, 13, 16]) {
      for (const { profile, trial, start, target } of intervals(level, width, 16)) {
        const semis = semitones.get(String(trial.params.interval));
        if (!semis) throw new Error("Unknown interval");
        expect(target - start).toBe(trial.params.direction === "down" ? -semis : semis);
        expect(target).toBeGreaterThanOrEqual(profile.comfLow);
        expect(target).toBeLessThanOrEqual(profile.comfHigh);
        if (width >= semis) {
          expect(start).toBeGreaterThanOrEqual(profile.comfLow);
          expect(start).toBeLessThanOrEqual(profile.comfHigh);
        }
      }
    }
  });

  test(`sung intervals at L${level} separate the starting pitch from the response and model both in review`, () => {
    for (const { trial, profile, start, target } of intervals(level, 12)) {
      const stage = stagingOf(trial, profile);
      const cue = presentationPlan(stage);
      expect(stage.cue).toBeNull();
      expect(cue.events.map((e) => e.value.note)).toEqual([start]);
      const first = cue.events[0];
      if (!first) throw new Error("Missing starting pitch");
      const beat = 1 / (4 * trial.cps);
      expect(stage.responseAt).toBeCloseTo(4 * beat);
      expect(stage.responseAt - cue.durationSec).toBeCloseTo(beat);
      expect(first.dur + Number(first.value.release)).toBeCloseTo(cue.durationSec);
      expect(targetMidisOf(trial)).toEqual([target]);
      expect(auditionPlan(trial, "again", captured, profile)).toEqual(cue);
      const answer = auditionPlan(trial, "answer", captured, profile);
      expect(answer?.events.map((e) => e.value.note)).toEqual([start, target]);
      expect(answer?.events[1]?.at).toBeCloseTo(stage.responseAt);
      expect(answer?.events.map((e) => e.value.s)).toEqual([first.value.s, first.value.s]);
      expect(sungListenLabels(trial)?.answer).toContain("both notes");
      expect(readyPrompt(trial, false)).toContain("one quiet beat");
      expect(readyPrompt(trial, false)).toContain(level === 1 ? "pitch guide" : "by ear");
      expect(quietSingText(trial)).toContain("in your head");
      expect(quietSingText(trial)).not.toContain("while it plays");
      const compared = auditionPlan(
        trial,
        "compare",
        { ...captured, sung: [{ midi: target + 1, cents: 100, credit: 0 }] },
        profile,
      );
      expect(compared?.events.map((e) => e.value.note)).toEqual([target + 1, target]);
    }
  });
}

test("the level introducing descending intervals also signals the change to listening unaided", () => {
  expect(levelNews(family.def, 1)).toContain("pitch guide");
  expect(levelNews(family.def, 2)).toContain("by ear");
  expect(levelNews(family.def, 3)).toContain("7th");
});
