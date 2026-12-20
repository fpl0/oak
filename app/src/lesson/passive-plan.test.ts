import { expect, test } from "bun:test";
import { type AudioPlan, trialAudio } from "@oak/drills";
import { familyTrial, NEUTRAL_PROFILE } from "./grading.ts";
import { namedExamples, passiveProgram } from "./passive-plan.ts";

const hook: AudioPlan = {
  events: [
    { at: 0, dur: 0.6, value: { s: "piano", note: 60 } },
    { at: 1, dur: 0.5, value: { s: "triangle", note: 64, release: 0.1 } },
  ],
  durationSec: 2,
  preload: ["piano", "triangle"],
};
const pair = (seed: number) => familyTrial("fam.int.in-key", 3, "i3", seed, NEUTRAL_PROFILE);

test("the opening stays separate, a new key gets one cadence and repeating a key skips it entirely", () => {
  const first = pair(14);
  const other = Array.from({ length: 10 }, (_, i) => pair(i)).find(
    (t) => JSON.stringify(t.params.key) !== JSON.stringify(first.params.key),
  );
  if (!other) throw new Error("Need two keys");
  const { plan, scenes } = passiveProgram([{ plan: hook, bars: 1 }], [first, first, other], 2, null);
  expect(scenes.map((s) => s.kind)).toEqual([
    "opening",
    "cue",
    "pair",
    "gap",
    "pair",
    "gap",
    "cue",
    "pair",
    "gap",
  ]);
  expect(scenes[0]).toMatchObject({ at: 0, barSec: 2 });
  expect(scenes[1]?.at).toBe(2);
  const bar = 1 / first.cps;
  expect(scenes[2]?.at).toBeCloseTo(2 + bar);
  expect(scenes[4]?.at).toBeCloseTo(2 + 2.5 * bar);
  expect(scenes[5]?.at).toBeCloseTo(2 + 3.5 * bar);
  expect(plan.events).toHaveLength(
    2 + 6 + (trialAudio(first).cue?.events.length ?? 0) + (trialAudio(other).cue?.events.length ?? 0),
  );
  expect(plan.preload).toContain("triangle");
  expect(plan.events[0]?.value.release).toBeGreaterThan(0);
  expect(plan.events[1]?.value.release).toBe(0.1);
  expect(hook.events[0]?.value.release).toBeUndefined();
  expect(scenes.map((s) => namedExamples(s, "with"))).toEqual([0, 0, 1, 1, 2, 2, 2, 3, 3]);
  expect(scenes.map((s) => namedExamples(s, "after"))).toEqual([0, 0, 0, 1, 1, 2, 2, 2, 3]);
});

test("a block with no opening goes straight to the cadence and retains its exact count", () => {
  const trials = Array.from({ length: 8 }, (_, i) => pair(i));
  const { scenes } = passiveProgram([], trials, 2, null);
  expect(scenes[0]).toEqual({ at: 0, index: 0, kind: "cue" });
  expect(scenes.filter((s) => s.kind === "pair")).toHaveLength(8);
  expect(() => passiveProgram([{ plan: { ...hook, events: [] }, bars: 1 }], trials, 2, null)).toThrow();
});
