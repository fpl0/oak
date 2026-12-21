import { describe, expect, test } from "bun:test";
import type { Answer, Trial } from "@oak/content-kit";
import { FAMILIES } from "./catalog/families.ts";
import { bindFamily, DEFAULT_PROFILE, generateTrial } from "./engine.ts";
import {
  barsOfTrial,
  bpmOfTrial,
  createSpeedBuilderState,
  microtimingSummary,
  scaleTrialForSpeedBuilder,
  stepSpeedBuilder,
} from "./speed-builder.ts";

describe("speed-builder tempo ramp", () => {
  test("promotes after 2 clean passes, holds on 0.65-0.84, and demotes after 2 misses", () => {
    let s = createSpeedBuilderState({ startPct: 0.7, stepUpPct: 0.05 });
    // 1st clean pass holds
    let r = stepSpeedBuilder(s, 0.9);
    s = r.state;
    expect(r.action).toBe("hold");
    expect(r.countsTowardMastery).toBe(false);
    expect(s.tempoPct).toBe(0.7);
    // 2nd clean pass promotes to 75%
    r = stepSpeedBuilder(s, 0.85);
    s = r.state;
    expect(r.action).toBe("promote");
    expect(s.tempoPct).toBe(0.75);
    // Middle credit resets streak and holds
    r = stepSpeedBuilder(s, 0.95);
    s = r.state;
    r = stepSpeedBuilder(s, 0.75);
    s = r.state;
    expect(r.action).toBe("hold");
    expect(s.cleanStreak).toBe(0);
    // 2 misses demote back to 70%
    r = stepSpeedBuilder(s, 0.4);
    s = r.state;
    expect(r.action).toBe("hold");
    r = stepSpeedBuilder(s, 0.5);
    s = r.state;
    expect(r.action).toBe("demote");
    expect(s.tempoPct).toBe(0.7);
  });

  test("marks masteredAtTarget only at 100% on full phrase (no barSlice)", () => {
    let s = createSpeedBuilderState({ startPct: 1.0, barSlice: [1, 1] });
    s = stepSpeedBuilder(s, 0.95).state;
    const sliced = stepSpeedBuilder(s, 0.95);
    expect(sliced.countsTowardMastery).toBe(false);
    expect(sliced.state.masteredAtTarget).toBe(false);

    let full = createSpeedBuilderState({ startPct: 1.0, barSlice: null });
    full = stepSpeedBuilder(full, 0.95).state;
    const done = stepSpeedBuilder(full, 0.95);
    expect(done.action).toBe("target-complete");
    expect(done.countsTowardMastery).toBe(true);
    expect(done.state.masteredAtTarget).toBe(true);
  });

  test("scaleTrialForSpeedBuilder scales cps, events, and tapTargets cleanly", () => {
    const trial: Trial<Answer> = {
      seed: 1,
      family: "fam.rhy.read" as Trial<Answer>["family"],
      level: 2,
      category: "quarters",
      params: { bars: 2, bpm: 120, tapTargets: [0, 1, 2, 3] },
      code: "",
      events: [
        {
          id: "e1",
          track: "r",
          onset: [0, 1],
          dur: [1, 4],
          midi: 60,
          pitchSource: "note-num",
          gain: 0.8,
          s: "wood",
          locs: [],
        },
        {
          id: "e2",
          track: "r",
          onset: [1, 1],
          dur: [1, 4],
          midi: 60,
          pitchSource: "note-num",
          gain: 0.8,
          s: "wood",
          locs: [],
        },
        {
          id: "e3",
          track: "r",
          onset: [3, 2],
          dur: [1, 4],
          midi: 60,
          pitchSource: "note-num",
          gain: 0.8,
          s: "wood",
          locs: [],
        },
      ],
      cps: 0.5, // 1 bar = 2s
      preload: [],
      cue: { context: "none", countInBars: 1, click: true, replays: -1 },
      expected: {},
    };
    const scaled = scaleTrialForSpeedBuilder(trial, { tempoPct: 0.5, barSlice: [2, 2] });
    expect(scaled.cps).toBeCloseTo(0.25);
    expect(scaled.params.bars).toBe(1);
    expect(scaled.params.bpm).toBe(60);
    expect(scaled.events).toHaveLength(2);
    expect(scaled.events[0]?.onset).toEqual([0, 1]);
    expect(scaled.events[1]?.onset).toEqual([1, 2]);
    // Bar 2 targets [2, 3] rebased to [0, 1] then divided by 0.5 -> [0, 2]
    expect(scaled.params.tapTargets).toEqual([0, 2]);
  });
});

describe("microtimingSummary", () => {
  test("detects rushing and dragging subdivisions accurately across passes", () => {
    const cps = 0.5; // 4/4 at 120 BPM (bar = 2s, beat = 0.5s)
    const targets = [0, 0.5, 1.0, 1.5]; // beats 1, 2, 3, 4
    const passes = [
      { targets, taps: [0.002, 0.501, 0.98, 1.503] }, // beat 3 is -20 ms early
      { targets, taps: [-0.001, 0.499, 0.984, 1.498] }, // beat 3 is -16 ms early
    ];
    const summary = microtimingSummary(passes, { meter: "4/4", cps });
    expect(summary.count).toBe(8);
    expect(summary.worstBucket?.beatLabel).toBe("beat 3");
    expect(summary.worstBucket?.meanMs).toBe(-18);
    expect(summary.headline).toContain("Rushing");
    expect(summary.headline).toContain("18 ms");
    expect(summary.headline).toContain("beat 3");
    expect(summary.points).toHaveLength(8);
  });

  test("reports steady pocket when offsets stay inside ±12 ms", () => {
    const cps = 0.5;
    const targets = [0, 0.5, 1.0, 1.5];
    const passes = [{ targets, taps: [0.004, 0.497, 1.005, 1.495] }];
    const summary = microtimingSummary(passes, { meter: "4/4", cps });
    expect(summary.worstBucket).toBeNull();
    expect(summary.headline).toContain("Steady in the pocket");
  });

  test("barsOfTrial and bpmOfTrial infer multi-bar real rhythm trials accurately", () => {
    const pulseDef = FAMILIES.find((f) => f.id === "fam.rhy.pulse");
    if (!pulseDef) throw new Error("Missing fam.rhy.pulse");
    const lvl1 = pulseDef.levels[0];
    const cat1 = lvl1?.categories[0];
    if (!lvl1 || !cat1) throw new Error("Missing fam.rhy.pulse level 1 category");
    const pulseRt = bindFamily(pulseDef);
    const pulseTrial = generateTrial(
      pulseRt,
      { index: 1, family: pulseDef.id, level: 1, category: cat1, seed: 11 },
      DEFAULT_PROFILE,
      lvl1.categories,
    );
    expect(barsOfTrial(pulseTrial)).toBe(4);
    const origBpm = bpmOfTrial(pulseTrial);
    expect(origBpm).toBeGreaterThanOrEqual(60);

    const sliced = scaleTrialForSpeedBuilder(pulseTrial, { tempoPct: 0.7, barSlice: [2, 2] });
    expect(bpmOfTrial(sliced)).toBe(Math.round(origBpm * 0.7));
    expect(sliced.params.bars).toBe(1);
    expect((sliced.params.tapTargets as number[]).length).toBeGreaterThan(0);
    expect(sliced.events.every((e) => e.onset[0] / e.onset[1] >= 0 && e.onset[0] / e.onset[1] < 1)).toBe(
      true,
    );
  });
});
