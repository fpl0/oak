import { expect, test } from "bun:test";
import type { Trial } from "@oak/api";
import { auditionPlan, earAfterAnswer } from "./listen.ts";
import { stagingOf } from "./plans.ts";

const range = { comfLow: 48, comfHigh: 72 };
const empty = { answer: null, taps: null };
function pair(delta: number, sound: string): Trial {
  return {
    family: "fam.pit.steps",
    category: "qa",
    seed: 1,
    level: 2,
    expected: {},
    code: "",
    preload: [sound],
    cps: 0.8,
    cue: { context: "none", click: false, countInBars: 0, replays: 2 },
    params: { mode: "choice", bars: 1, meter: "2/4" },
    events: [65, 65 + delta].map((midi, i) => ({
      id: String(i),
      locs: [],
      pitchSource: "note-str",
      onset: [i, 2],
      dur: [1, 2],
      midi,
      track: "mel",
      s: sound,
      gain: 0.37,
    })),
  };
}

for (const delta of [1, 2, -1, -2]) {
  test(`comparison uses the original instrument, direction and timing for a move of ${delta}`, () => {
    const sound = Math.abs(delta) === 1 ? "sine" : "piano";
    const t = pair(delta, sound);
    const before = structuredClone(t);
    const after = earAfterAnswer(t);
    expect(after.alone?.label).toBe("Original pair");
    expect(after.alone?.plan.events.map((e) => e.value.note)).toEqual([65, 65 + delta]);
    expect(after.context).toBeNull();
    expect(after.steps?.label).toBe("Half step, then whole step");
    const plan = auditionPlan(t, "answer", empty, range);
    expect(plan).toEqual(after.steps?.plan ?? null);
    expect(plan?.preload).toEqual([sound]);
    const events = plan?.events ?? [];
    expect(events.map((e) => e.value.note)).toEqual([
      65,
      65 + Math.sign(delta),
      65,
      65 + 2 * Math.sign(delta),
    ]);
    expect(events.every((e) => e.value.s === sound && e.value.gain === 0.37 && e.dur === 0.625)).toBe(true);
    expect(events[1]?.at).toBe(0.625);
    const wholeAt = after.steps?.wholeAt ?? 0;
    expect(wholeAt).toBeGreaterThan(1.5);
    expect(events[2]?.at).toBe(wholeAt);
    expect(events[3]?.at).toBeCloseTo(wholeAt + 0.625);
    expect(auditionPlan(t, "again", empty, range)?.events.map((e) => e.value.note)).toEqual([65, 65 + delta]);
    expect(t).toEqual(before);
  });
}

test("no fabricated step examples for incomplete pairs or other families", () => {
  const t = pair(-1, "sine");
  expect(earAfterAnswer({ ...t, family: "fam.pit.compare" }).steps).toBeUndefined();
  expect(earAfterAnswer(pair(0, "sine")).steps).toBeUndefined();
  t.events.pop();
  expect(earAfterAnswer(t).steps).toBeUndefined();
});

test("step trials and reviews fade the old piano only when the next note sounds", () => {
  const trial = pair(1, "piano");
  const original = stagingOf(trial).stimulus;
  const group = original?.events[0]?.value.cut;
  expect(typeof group).toBe("string");
  const review = earAfterAnswer(trial);
  for (const plan of [
    original,
    review.alone?.plan,
    review.steps?.plan,
    ...(["answer", "alone", "again"] as const).map((what) => auditionPlan(trial, what, empty, range)),
  ]) {
    expect(plan?.events.length).toBeGreaterThan(0);
    for (const event of plan?.events ?? []) {
      expect(event.value.cut).toBe(group);
      expect(event.value.release).toBeUndefined();
      expect(event.value.clip).toBeUndefined();
    }
  }
  expect(stagingOf({ ...trial, family: "fam.pit.compare" }).stimulus?.events[0]?.value.cut).toBeUndefined();
});

test("higher and lower pairs leave a short breath and retain both parts on review", () => {
  const trial = { ...pair(-3, "piano"), family: "fam.pit.compare" } as Trial;
  const second = trial.events[1];
  if (!second) throw new Error("Missing test note");
  second.track = "keys";
  second.s = "rhodes";
  const original = structuredClone(trial);
  for (const plan of [
    stagingOf(trial).stimulus,
    earAfterAnswer(trial).alone?.plan,
    ...(["answer", "again"] as const).map((what) => auditionPlan(trial, what, empty, range)),
  ]) {
    expect(plan?.events.map((e) => [e.value.s, e.value.note, e.at])).toEqual([
      ["piano", 65, 0],
      ["rhodes", 62, 0.625],
    ]);
    for (const e of plan?.events ?? []) {
      expect(e.value.release).toBeGreaterThan(0);
      expect(e.dur + Number(e.value.release)).toBeLessThan(0.625);
      expect(e.dur).toBeGreaterThan(0.5);
    }
    expect(plan?.durationSec).toBe(1.25);
  }
  expect(trial).toEqual(original);
});

test("after a direction error, compare the chosen direction and the actual pair from the same note", () => {
  for (const delta of [0, 3, -3]) {
    const expected = delta > 0 ? "higher" : delta < 0 ? "lower" : "same";
    const trial = {
      ...pair(delta, "piano"),
      family: "fam.pit.compare",
      expected: { choice: [expected] },
    } as Trial;
    for (const [choice, direction] of [
      ["lower", -1],
      ["same", 0],
      ["higher", 1],
    ] as const) {
      const plan = auditionPlan(trial, "compare", { taps: null, answer: { choice: [choice] } }, range);
      if (choice === expected) expect(plan).toBeNull();
      else {
        expect(plan?.events.map((e) => e.value.note)).toEqual([
          65,
          65 + direction * (Math.abs(delta) || 2),
          65,
          65 + delta,
        ]);
        expect(plan?.events[2]?.at).toBeGreaterThan(1.6);
      }
    }
  }
});
