import { expect, test } from "bun:test";
import { FAMILIES } from "@oak/drills";
import { labelPitch } from "@oak/theory";
import { intervalChallenge, intervalContrasts, intervalModels, intervalPreview } from "./interval-preview.ts";
import { practicePiano } from "./piano-levels.ts";

const def = FAMILIES.find((d) => d.id === "fam.int.in-key");
if (!def) throw new Error("Missing interval family");
const openCategories = def.categories.map((c) => c.id);
const preview = (level: number, blockedRemaining = 0) => {
  const setup = intervalPreview(def, level, { openCategories, blockedRemaining });
  if (!setup) throw new Error("Missing interval preview");
  return setup;
};

test("the first level keeps the introductory sizes and demonstrates each one above a fixed home", () => {
  const setup = preview(1, 2);
  expect(setup.available).toEqual(openCategories);
  expect([...setup.categories].sort()).toEqual(["i3", "i5", "i8"]);
  const models = intervalModels(setup);
  expect(models.map((m) => m.pair.example.events.map((e) => e.value.note))).toEqual([
    [60, 64],
    [60, 67],
    [60, 72],
  ]);
  expect(models[2]?.degrees).toEqual(["1", "1"]);
  expect(models[2]?.answer).toContain("octave");
  expect(models[0]?.walks[0]?.label).toContain("already home");
  expect(models[2]?.walks[1]?.example.events).toHaveLength(8);
  for (let i = 0; i < 50; i++) expect(setup.categories).toContain(intervalChallenge(setup, i).category);
  expect(preview(1, 1).categories).toEqual(openCategories);
  expect(intervalPreview(def, 6, undefined)).toBeNull();
  expect(intervalPreview(def, 0, undefined)).toBeNull();
  expect(intervalPreview({ ...def, id: "fam.int.isolated" }, 1, undefined)).toBeNull();
  expect(intervalPreview(def, 1, { openCategories: [], blockedRemaining: 2 })).toBeNull();
});

test("fresh pairs follow the selected order, keep home fixed and identify the notes actually heard", () => {
  const snapshot = structuredClone(def);
  for (const level of [1, 2, 3, 4, 5]) {
    const setup = preview(level);
    const shapes = new Set<string>();
    for (let seed = 0; seed < 80; seed++) {
      const demo = intervalChallenge(setup, seed);
      shapes.add(demo.category);
      const [a, b] = demo.pair.example.events;
      if (!a || !b) throw new Error("Missing voice");
      const low = Number(a.value.note);
      const high = Number(b.value.note);
      if (level === 1) expect(low).toBe(60);
      if (level === 2) expect(high).toBe(60);
      expect(low > high).toBe(level === 2 || level === 4);
      expect(a.at === b.at).toBe(level === 5);
      expect(demo.degrees).toEqual(
        [low, high].map((n) => labelPitch(n, { tonic: "C", mode: "major" }).degree),
      );
      expect(demo.home.example.events[0]?.value.note).toBe(60);
      expect(demo.voices.map((c) => c.example.events[0]?.value.note)).toEqual([low, high]);
      expect(demo.comparisons.map((c) => c.example.events.map((e) => e.value.note))).toEqual([
        [60, low],
        [60, high],
      ]);
      for (const [i, line] of demo.walks.entries()) {
        const path = line.example.events.map((e) => Number(e.value.note));
        expect(path[0]).toBe(i === 0 ? low : high);
        expect(Number(path.at(-1)) % 12).toBe(0);
        expect(path.every((n, k) => !k || [1, 2].includes(Number(path[k - 1]) - n))).toBe(true);
      }
      const fresh = intervalChallenge(setup, seed, demo.category);
      expect(fresh.category).not.toBe(demo.category);
    }
    expect(shapes.size).toBe(7);
  }
  expect(def).toEqual(snapshot);
});

test("moving pairs keep the last five answers out of a short self-check", () => {
  for (const level of [3, 4, 5]) {
    const setup = preview(level);
    const recent: string[] = [];
    let last: string | undefined;
    for (let i = 0; i < 120; i++) {
      const item = intervalChallenge(setup, i, last, recent);
      expect(recent).not.toContain(item.answer);
      expect(item.category).not.toBe(last);
      last = item.category;
      recent.push(item.answer);
      if (recent.length > 5) recent.shift();
    }
  }
});

test("after both notes can move, the same fifth can start away from home", () => {
  for (const level of [1, 2, 3, 4, 5]) {
    const models = intervalModels(preview(level)).filter((m) => m.category === "i5");
    expect(models).toHaveLength(level < 3 ? 1 : 2);
    if (level < 3) continue;
    const pitches = models.map((m) => m.pair.example.events.map((e) => Number(e.value.note)));
    expect(pitches[1]).toEqual(pitches[0]?.map((n) => n + 2));
    expect(models[1]?.degrees).toEqual(level === 4 ? ["6", "2"] : ["2", "6"]);
  }
});

test("both voices keep the same piano and sample balance when played separately", () => {
  for (const model of intervalModels(preview(5))) {
    const chord = practicePiano(model.pair.example);
    expect(chord.events.map((e) => e.at)).toEqual([0, 0]);
    for (const [i, voice] of model.voices.entries()) {
      const apart = practicePiano(voice.example).events[0];
      expect(apart?.value.s).toBe("piano");
      expect(apart?.value.gain).toBe(chord.events[i]?.value.gain);
    }
    for (const clip of [model.home, model.pair, ...model.voices, ...model.comparisons, ...model.walks]) {
      const plan = clip.example;
      for (const [i, e] of plan.events.entries()) {
        const next = plan.events[i + 1]?.at || plan.durationSec;
        expect(e.at + e.dur + Number(e.value.release)).toBeLessThan(next);
      }
    }
  }
});

test("the optional level one comparisons use one home, one piano and accurately labelled endings", () => {
  const setup = preview(1, 2);
  const original = structuredClone(setup);
  const comparisons = intervalContrasts(setup);
  expect(comparisons.map((c) => c.label)).toEqual(["3rd then 4th", "5th then octave", "6th then 7th"]);
  const endings = [
    [64, 65],
    [67, 72],
    [69, 71],
  ];
  const steps = [1, 5, 2];
  for (const [i, c] of comparisons.entries()) {
    const [a, b] = c.pairs;
    const expected = endings[i];
    const distance = steps[i];
    if (!a || !b || !expected || !distance) throw new Error("Missing comparison");
    const notes = c.pairs.map((p) => p.example.events.map((e) => Number(e.value.note)));
    expect(notes).toEqual(expected.map((n) => [60, n]));
    expect(c.endings.example.events.map((e) => e.value.note)).toEqual(expected);
    expect(Number(notes[1]?.[1]) - Number(notes[0]?.[1])).toBe(distance);
    expect(a.example.events[0]).toEqual(b.example.events[0]);
    for (const pair of c.pairs) {
      expect(pair.example.preload).toEqual(["piano"]);
      const note = pair.example.events[1];
      if (!note) throw new Error("Missing end note");
      const d = labelPitch(Number(note.value.note), { tonic: "C", mode: "major" });
      expect(pair.label).toContain(`${d.degree} (${d.syllable})`);
    }
  }
  expect(setup).toEqual(original);
  for (let seed = 0; seed < 60; seed++)
    expect(["i3", "i5", "i8"]).toContain(intervalChallenge(setup, seed).category);
  expect(intervalContrasts({ ...setup, available: ["i3", "i5", "i8"] }).map((c) => c.label)).toEqual([
    "5th then octave",
  ]);
  for (const level of [2, 3, 4, 5]) expect(intervalContrasts(preview(level))).toEqual([]);
});
