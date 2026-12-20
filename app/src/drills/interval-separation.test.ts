import { expect, test } from "bun:test";
import { createRegistry, eventsToAudioPlan, FAMILIES, trialAudio } from "@oak/drills";
import { familyTrial, NEUTRAL_PROFILE } from "../lesson/grading.ts";
import { alonePlan } from "./listen.ts";
import { passiveItems } from "./passive.ts";
import { presentationPlan, stagingOf } from "./plans.ts";

test("the cadence releases before both sequential and simultaneous intervals without moving the bar", () => {
  for (const level of [1, 2, 3, 4, 5]) {
    for (let seed = 1200; seed < 1208; seed++) {
      const trial = familyTrial("fam.int.in-key", level, "i5", seed, NEUTRAL_PROFILE);
      const original = structuredClone(trial);
      const { cue, stimulus } = trialAudio(trial);
      if (!cue) throw new Error("Missing cadence");
      const bar = 1 / trial.cps;
      expect(cue.durationSec).toBeCloseTo(bar);
      expect(stimulus.durationSec).toBeCloseTo(bar);
      const stage = stagingOf(trial);
      expect(stage.stimulusAt).toBeCloseTo(bar);
      expect(stage.responseAt).toBeCloseTo(bar * 2);
      const whole = presentationPlan(stage);
      expect(whole.events.slice(cue.events.length).map((e) => e.value.note)).toEqual(
        trial.params.midis as number[],
      );
      for (const note of cue.events) {
        expect(note.value.release).toBeGreaterThan(0);
        expect(note.at + note.dur + Number(note.value.release)).toBeLessThan(bar - 0.06);
      }
      const raw = eventsToAudioPlan(trial.events, trial.cps, { fromBar: 1 });
      expect(stimulus.events).toHaveLength(2);
      for (const [i, note] of stimulus.events.entries()) {
        const source = raw.events[i];
        if (!source) throw new Error("Missing written note");
        expect(note.at).toBe(source.at);
        expect(note.value).toMatchObject(source.value);
        expect(note.value.release).toBeGreaterThan(0);
        expect(note.dur + Number(note.value.release)).toBeCloseTo(source.dur);
      }
      expect(stimulus.events[1]?.at).toBeCloseTo(level === 5 ? 0 : bar / 2);
      expect(alonePlan(trial)).toEqual(stimulus);
      expect(trial).toEqual(original);
    }
  }
});

test("an isolated pair and a transposed passive stream keep the same note boundaries", () => {
  const trial = familyTrial("fam.int.isolated", 1, "P5", 6655, NEUTRAL_PROFILE);
  const audio = trialAudio(trial);
  expect(audio.cue).toBeNull();
  expect(alonePlan(trial)).toEqual(audio.stimulus);
  const family = createRegistry(FAMILIES, []).family("fam.int.in-key");
  const items = passiveItems(
    family,
    { level: 3, items: 8, gapBeats: 2 },
    { seed: 33, openCategories: [], profile: NEUTRAL_PROFILE, solfege: false },
  );
  expect(items).toHaveLength(8);
  for (const plan of [audio.stimulus, ...items.map((item) => item.example)]) {
    const [first, second] = plan.events;
    if (!first || !second) throw new Error("Missing pair");
    expect(first.at + first.dur + Number(first.value.release)).toBeCloseTo(second.at);
    expect(second.at + second.dur + Number(second.value.release)).toBeCloseTo(plan.durationSec);
  }
});
