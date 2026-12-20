import { expect, test } from "bun:test";
import { bindFamily, DEFAULT_PROFILE, FAMILIES, generateTrial, trialAudio } from "@oak/drills";
import { tonicMidi } from "../answers/scale.ts";
import { degreeComparison, homeCueLocation } from "./degree-summary.ts";
import { auditionPlan } from "./listen.ts";
import { practicePiano } from "./piano-levels.ts";
import { keyOfTrial, presentationPlan, stagingOf } from "./plans.ts";

function required<T>(value: T | null | undefined): T {
  if (value == null) throw new Error("Missing QA fixture");
  return value;
}
const def = required(FAMILIES.find((d) => d.id === "fam.deg.fet-major"));
const family = bindFamily(def);
const open = def.categories.map((c) => c.id);
function draw(seed: number, degree = "1") {
  return generateTrial(
    family,
    { family: def.id, index: 0, level: 1, category: `deg.${degree}`, seed },
    DEFAULT_PROFILE,
    open,
  );
}

test("the beginner cue locates home by ear even when the last chord leaves home", () => {
  const positions = new Set<string>();
  const keys = new Set<string>();
  for (let seed = 0; seed < 64; seed++) {
    const t = draw(seed);
    const p = homeCueLocation(t);
    expect(p).not.toBeNull();
    positions.add(required(p));
    const key = required(keyOfTrial(t));
    keys.add(key.tonic);
    const chords = required(trialAudio(t).cue).events;
    const at = p === "first" ? 0 : Math.max(...chords.map((e) => e.at));
    const bass = Math.min(...chords.filter((e) => e.at === at).map((e) => Number(e.value.note)));
    expect(bass % 12).toBe(tonicMidi(key.tonic) % 12);
    expect(
      homeCueLocation({ ...t, expected: {}, events: t.events.filter((e) => e.track === "chords") }),
    ).toBe(p);
  }
  expect(positions).toEqual(new Set(["first", "last"]));
  expect(keys.size).toBeGreaterThan(2);
  expect(homeCueLocation({ ...draw(1), level: 2 })).toBeNull();
  expect(homeCueLocation({ ...draw(2), events: [] })).toBeNull();
});
test("the summary replays home with each sound in the original key, octave and short isolated pairs", () => {
  const spans = new Set<number>();
  for (let seed = 0; seed < 60; seed++) {
    for (const [expected, chosen] of [
      ["1", "3"],
      ["3", "5"],
      ["5", "1"],
    ] as const) {
      const t = draw(seed, expected);
      const target = required(trialAudio(t).stimulus.events[0]);
      const home = tonicMidi(required(keyOfTrial(t)).tonic);
      const pair = required(degreeComparison(t, expected, chosen));
      const a = pair.chords.events;
      expect(a.slice(0, -1)).toEqual(required(trialAudio(t).cue).events);
      expect(a.at(-1)?.value.note).toBe(home);
      expect(pair.target.events.map((e) => e.value.note)).toEqual([home, target.value.note]);
      expect(pair.chosen.events[0]?.value.note).toBe(home);
      const theirs = Number(pair.chosen.events[1]?.value.note);
      expect(pair.chosenLabel.includes("down")).toBe(theirs < home);
      expect(pair.targetLabel.includes("down")).toBe(Number(target.value.note) < home);
      expect(pair.targetLabel.includes("higher 1")).toBe(Number(target.value.note) === home + 12);
      expect(theirs).toBeGreaterThanOrEqual(60);
      expect(theirs).toBeLessThanOrEqual(72);
      expect((theirs - home + 12) % 12).toBe({ "1": 0, "3": 4, "5": 7 }[chosen]);
      spans.add(Number(target.value.note) - home);
      for (const events of [pair.target.events, pair.chosen.events]) {
        expect(required(events[0]).dur + Number(required(events[0]).value.release)).toBeLessThan(
          required(events[1]).at,
        );
      }
    }
  }
  expect(spans.has(12)).toBe(true);
  expect(Math.min(...spans)).toBeLessThan(0);
});
test("the question, replay and summary use the same piano trim and keep the original chords", () => {
  const trimmed = new Set<boolean>();
  for (let seed = 0; seed < 32; seed++) {
    const t = draw(seed);
    const original = presentationPlan(stagingOf(t));
    const played = practicePiano(original);
    expect(played.events.slice(0, -1)).toEqual(original.events.slice(0, -1));
    const last = required(played.events.at(-1)).value;
    trimmed.add(Number(last.gain) > Number(original.events.at(-1)?.value.gain));
    const again = required(auditionPlan(t, "again", { answer: null, taps: null }, DEFAULT_PROFILE));
    expect(practicePiano(again).events.at(-1)?.value).toEqual(last);
    const pair = required(degreeComparison(t, "1", "3"));
    expect(practicePiano(pair.target).events.at(-1)?.value.gain).toBe(last.gain);
  }
  expect(trimmed.size).toBe(2);
});
test("avoid spurious comparisons for skipped, malformed, higher level and non-major questions", () => {
  const t = draw(1);
  expect(degreeComparison(t, "1", "1")).toBeNull();
  expect(degreeComparison(t, "1", "")).toBeNull();
  expect(degreeComparison(t, "3", "5")).toBeNull();
  expect(degreeComparison({ ...t, level: 2 }, "1", "3")).toBeNull();
  expect(degreeComparison({ ...t, family: "fam.deg.fet-minor" }, "1", "3")).toBeNull();
  expect(degreeComparison({ ...t, events: [] }, "1", "3")).toBeNull();
});
