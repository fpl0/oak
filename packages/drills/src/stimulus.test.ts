import { describe, expect, test } from "bun:test";
import type { FamilyId, Trial } from "@oak/content-kit";
import {
  createRegistry,
  DEFAULT_PROFILE,
  FAMILIES,
  generateSet,
  generateTrial,
  planSet,
  type TrialSpec,
  trialSkills,
} from "./index.ts";
import { stimulusId } from "./stimulus.ts";

const registry = createRegistry(FAMILIES, []);
const profile = DEFAULT_PROFILE;

function draw(id: string, level: number, setId: string) {
  const family = registry.family(id as FamilyId);
  const open = family.def.categories.map((c) => c.id);
  const plan = planSet(family, {
    family: family.def.id,
    setId,
    level,
    openCategories: open,
    categoryStats: {},
    blockedRemaining: 0,
    quiet: false,
  });
  const play = () => generateSet(family, plan, profile, open);
  return { family, plan, open, play };
}

describe("musical variety within a drill set", () => {
  test("C3 S3: the same Em from two levels of chord spelling is still one chord", () => {
    const { family, plan, open, play } = draw("fam.chd.spell", 2, "C3");
    // The student's six seeds after easy-first, including a third Em at index 4.
    const seeds = [2171854804, 3454500514, 1618511563, 1680441994, 1079018038, 2094901118];
    plan.trials = seeds.map((seed, index) => ({
      index,
      family: family.def.id,
      category: index % 2 ? "triads" : "triad-naturals",
      level: index === 0 || index === 2 ? 1 : 2,
      seed,
    }));
    const original = structuredClone(plan);
    const independent = (s: TrialSpec) => generateTrial(family, s, profile, open);
    const before = plan.trials.map(independent);
    expect(before.map((t) => t.params.root)).toEqual(["C", "E", "E", "G", "E", "A"]);
    const generated = play();
    expect(new Set(generated.map((t) => t.expected.text?.join(" "))).size).toBe(6);
    expect(generated.map((t) => t.params.root).sort()).toEqual(["A", "C", "D", "E", "F", "G"]);
    expect(plan).toEqual(original);
    expect(generated).toEqual(play());
    expect(plan.trials.map(independent)).toEqual(before);
    for (const [i, t] of generated.entries()) {
      const spec = plan.trials[i] as TrialSpec;
      expect(t.category).toBe(spec.category);
      expect(t.level).toBe(spec.level);
      expect(independent({ ...spec, seed: t.seed })).toEqual(t);
    }
  });

  test("a full natural-triad set reaches all six. Skill mix and seeded ordering survive mixed levels", () => {
    const starts = new Set<string>();
    for (let i = 0; i < 80; i++) {
      const natural = draw("fam.chd.spell", 1, `set-${i}`).play();
      starts.add(String(natural[0]?.params.prompt));
      expect(new Set(natural.map((t) => t.params.prompt)).size).toBe(6);
      const { play, family, open, plan } = draw("fam.chd.spell", 2, `set-${i}`);
      const trials = play();
      const skills = (t: Trial) => trialSkills(family.def, t.category, t.params);
      expect(trials.map(skills)).toEqual(
        plan.trials.map((spec) => skills(generateTrial(family, spec, profile, open))),
      );
      expect(new Set(trials.map(stimulusId)).size).toBe(6);
    }
    expect(starts.size).toBe(6);
  });

  test("keyboard targets, heard pitches, sight-singing, notes, swing and options compare like with like", () => {
    for (const id of [
      "fam.pit.keyboard",
      "fam.pit.match",
      "fam.chd.quality-triad",
      "fam.mel.sight",
      "fam.jzz.voicing",
      "fam.int.spell",
      "fam.rhy.count",
      "fam.rhy.swing",
    ]) {
      for (let i = 0; i < 16; i++) {
        const trials = draw(id, 1, `easy-${i}`).play();
        for (let j = 1; j < trials.length; j++) {
          const a = trials[j - 1] as Trial,
            b = trials[j] as Trial;
          if (id === "fam.rhy.swing" && a.category === b.category) {
            // Fixed pattern at this level. Hear it at a different tempo.
            expect(Math.abs(a.cps - b.cps)).toBeGreaterThan(0);
          } else expect(stimulusId(b), id).not.toBe(stimulusId(a));
        }
      }
    }
    const j = draw("fam.jzz.voicing", 1, "keys").play()[0] as Trial;
    expect(
      stimulusId({ ...j, params: { ...j.params, options: [...(j.params.options as string[])].reverse() } }),
    ).toBe(stimulusId(j));
  });

  test("short sight and echo lines can start on an approach note and move by step to 1, 3 or 5", () => {
    for (const [id, level] of [
      ["fam.mel.sight", 1],
      ["fam.mel.echo", 2],
    ] as const) {
      const shapes = new Set<string>();
      for (let i = 0; i < 16; i++) {
        for (const t of draw(id, level, `sing-${i}`).play()) {
          const notes = t.events.filter((e) => e.track === "mel").map((e) => Number(e.midi));
          if (notes.length !== 4) continue;
          const movement = notes.slice(1).map((n, i) => n - Number(notes[i]));
          expect(movement.every((n) => Math.abs(n) === 1 || Math.abs(n) === 2)).toBe(true);
          if (id === "fam.mel.sight") expect([60, 64, 67]).toContain(notes[3] as number);
          shapes.add(movement.map(Math.sign).join(","));
        }
      }
      expect(shapes.size).toBeGreaterThanOrEqual(5);
    }
  });
});
