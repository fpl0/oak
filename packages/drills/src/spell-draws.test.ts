import { expect, test } from "bun:test";
import { intervalOf } from "@oak/theory";
import { spellPool } from "./gen/interval.ts";
import {
  createRegistry,
  DEFAULT_PROFILE,
  FAMILIES,
  generateSetTrial,
  generateTrial,
  gradeTrial,
} from "./index.ts";

const id = "fam.int.spell";
const family = createRegistry(FAMILIES, []).family(id);
const open = family.def.categories.map((cat) => cat.id);
const advanced = "accidental-roots";
const profile = DEFAULT_PROFILE;

test("advanced spellings retain the quality pool with readable one-sign answers on new draws", () => {
  const found = new Set<string>();
  const practical = new Set(["C#", "Db", "D#", "Eb", "F#", "Gb", "G#", "Ab", "A#", "Bb"]);
  for (let seed = 1200; seed < 1800; seed++) {
    // A free practice staircase picks its category by seed. Reviews prescribe one.
    const spec = { index: 0, family: id, level: 4, category: seed % 2 ? advanced : "", seed } as const;
    const old = generateTrial(family, spec, profile, open);
    const trial = generateSetTrial(family, spec, profile, open, []);
    expect(trial.category).toBe(old.category);
    if (trial.category !== advanced) {
      expect(trial).toEqual(old);
      continue;
    }
    expect(old.expected.text?.[0]).toMatch(/^[A-G][#b]?$/);
    expect(trial.expected.text?.[0]).toMatch(/^[A-G][#b]?$/);
    expect(practical.has(String(old.params.root))).toBe(true);
    expect(practical.has(String(trial.params.root))).toBe(true);
    found.add(String(trial.params.interval));
    const pair = /note\("([^ ]+) ([^"]+)"\)/.exec(trial.code);
    if (!pair?.[1] || !pair[2]) throw new Error("Missing spelled pitches");
    expect(intervalOf(pair[1], pair[2]).name).toBe(String(trial.params.interval));
    // Both old and new answered questions survive regeneration unchanged.
    for (const saved of [old, trial]) {
      expect(generateSetTrial(family, spec, profile, open, [], undefined, saved)).toEqual(saved);
      const response = { answer: saved.expected, rtMs: 2000, replays: 0 };
      expect(gradeTrial(family, saved, response, profile).correct).toBe(true);
    }
    const second = generateSetTrial(family, { ...spec, index: 1 }, profile, open, [trial]);
    expect(second.expected.text?.[0]).toMatch(/^[A-G][#b]?$/);
    expect(second.params.prompt).not.toBe(trial.params.prompt);
  }
  expect(found).toEqual(new Set(spellPool(advanced)));
});
