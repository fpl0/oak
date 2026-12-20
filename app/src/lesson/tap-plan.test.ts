import { expect, test } from "bun:test";
import type { FamilyId } from "@oak/api";
import { createRegistry, DECKS, DEFAULT_PROFILE, FAMILIES, generateTrial, trialAudio } from "@oak/drills";
import { METERS } from "@oak/theory";
import { tapClock, tapPlan } from "./tap-plan.ts";

const reg = createRegistry(FAMILIES, DECKS);
function draw(family: FamilyId, level: number, category: string, seed = 11) {
  const fam = reg.family(family);
  return generateTrial(
    fam,
    { index: 0, family, level, category, seed },
    DEFAULT_PROFILE,
    fam.def.categories.map((c) => c.id),
  );
}

test("U01.CP reads a rhythm over a pulse without hearing any of the written claps", () => {
  const t = draw("fam.rhy.read", 3, "sixteenths");
  const { cue, plan } = tapPlan(t, 1, true);
  expect(tapClock(t)).toMatchObject({ mode: "read", meter: "4/4", bars: 1, listenBars: 0 });
  expect(trialAudio(t).stimulus.events.some((e) => e.value.s === "cp")).toBe(true);
  expect(cue.events).toHaveLength(4);
  expect(plan.events).toEqual(cue.events);
  expect(plan.preload).toEqual(["rim"]);
});

test("rhythm echoes play the phrase once, keep the pulse through the answer and end exactly on time", () => {
  for (const [level, category, meter, bars] of [
    [3, "sixteenths", "4/4", 1],
    [6, "triplets", "4/4", 2],
    [7, "three-four", "3/4", 2],
    [7, "compound", "6/8", 2],
  ] as const) {
    const t = draw("fam.rhy.echo", level, category);
    const beats = METERS[meter].unitsPerBar;
    const { cue, plan } = tapPlan(t, 1, true);
    const clock = tapClock(t);
    expect(clock).toMatchObject({ mode: "echo", meter, bars: 2 * bars, listenBars: bars });
    expect(clock.bpm).toBeCloseTo(Number(t.params.bpm));
    expect(cue.events).toHaveLength(beats);
    expect(cue.durationSec).toBeCloseTo(1 / t.cps);
    const clicks = plan.events.filter((e) => e.value.s === "rim");
    expect(clicks).toHaveLength(2 * beats * bars);
    expect(clicks[beats * bars]?.at).toBeCloseTo(Number(t.params.responseAt));
    expect(plan.events.filter((e) => e.value.s !== "rim")).toEqual(trialAudio(t).stimulus.events);
    expect(
      plan.events.filter((e) => e.at >= Number(t.params.responseAt)).every((e) => e.value.s === "rim"),
    ).toBe(true);
    expect(plan.durationSec).toBeCloseTo((2 * bars) / t.cps);
  }
});

test("the guide stays separate and quieter than the pattern across all three echo sounds", () => {
  const found = new Set<string>();
  for (let seed = 0; seed < 80 && found.size < 3; seed++) {
    const trial = draw("fam.rhy.echo", 3, "sixteenths", seed);
    const original = trialAudio(trial).stimulus.events;
    const sound = String(original[0]?.value.s);
    if (found.has(sound)) continue;
    found.add(sound);
    const { plan, cue } = tapPlan(trial, 1, true);
    const guide = String(cue.events[0]?.value.s);
    expect(guide).not.toBe(sound);
    expect(tapClock(trial).echoSound).toBe(
      ({ hh: "hi-hat", cp: "handclap", rim: "rimshot" } as Record<string, string>)[sound],
    );
    expect(plan.events.filter((e) => e.value.s === sound)).toEqual(original);
    const clicks = plan.events.filter((e) => e.value.s === guide);
    expect(clicks).toHaveLength(8);
    const call = clicks.slice(0, 4);
    const reply = clicks.slice(4);
    expect(cue.events.map((e) => e.value)).toEqual(reply.map((e) => e.value));
    expect(cue.preload).toContain(guide);
    expect(plan.preload).toContain(guide);
    expect(plan.preload).toContain(sound);
    expect(Number(call[0]?.value.gain)).toBeGreaterThan(Number(call[1]?.value.gain));
    if (sound === "hh") expect(Number(call[0]?.value.gain)).toBeLessThan(0.13);
    if (sound === "rim") expect(guide).toBe("hh");
    const silentGuide = tapPlan(trial, 1, false);
    expect(silentGuide.plan.events).toEqual(original);
  }
  expect([...found].sort()).toEqual(["cp", "hh", "rim"]);
});

test("tapping along keeps the complete groove and the upper pulse falls away after bar one", () => {
  const t = draw("fam.rhy.polyrhythm", 3, "tap-3-over-2");
  const { cue, plan } = tapPlan(t, 1, false);
  expect(tapClock(t)).toMatchObject({ mode: "along", bars: 4, listenBars: 1 });
  expect(cue.durationSec).toBeCloseTo(1 / t.cps);
  expect(plan.events).toEqual(trialAudio(t).stimulus.events);
  expect(plan.events.filter((e) => e.value.s !== "bd")).toHaveLength(3);
  expect(plan.events.filter((e) => e.at >= 1 / t.cps).every((e) => e.value.s === "bd")).toBe(true);
});
