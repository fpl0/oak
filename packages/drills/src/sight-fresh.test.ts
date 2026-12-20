import { expect, test } from "bun:test";
import type { Trial } from "@oak/content-kit";
import {
  createRegistry,
  DEFAULT_PROFILE,
  FAMILIES,
  generateSet,
  generateTrial,
  listenBlock,
  planSet,
} from "./index.ts";

const sight = createRegistry(FAMILIES, []).family("fam.mel.sight");
const open = sight.def.categories.map((c) => c.id);
const profile = DEFAULT_PROFILE;
const line = (trial: Trial<unknown>) =>
  trial.events
    .filter((e) => e.track === "mel")
    .map((e) => e.midi)
    .join();

test("sight models play different lines, including in an extended first-level preview", () => {
  for (const seconds of [18, 60]) {
    for (let seed = 0; seed < 40; seed++) {
      const models = listenBlock(sight, 1, seed, open, seconds, profile);
      const lines = models.flatMap((m) => (m.staff ? [line(m.staff.trial)] : []));
      expect(lines.length).toBeGreaterThanOrEqual(seconds === 18 ? 3 : 8);
      expect(new Set(lines).size === lines.length).toBe(true);
    }
  }
});

test("the assessment has fresh lines from trial one, keeps the planned material and regenerates by seed", () => {
  const firstPool = new Set<string>();
  const previewPool = new Set<string>();
  for (let level = 1; level <= sight.def.levels.length; level++) {
    for (let seed = 0; seed < (level === 1 ? 120 : 8); seed++) {
      const examples = listenBlock(sight, level, seed, open, 18, profile);
      const heard = examples.flatMap((e) => (e.sightLine ? [e.sightLine] : []));
      expect(heard).toHaveLength(examples.length);
      expect(heard.length).toBeGreaterThan(0);
      const plan = planSet(sight, {
        family: sight.def.id,
        setId: `synthetic-sight-${seed}`,
        level,
        openCategories: open,
        categoryStats: {},
        blockedRemaining: 1,
        quiet: false,
      });
      const trials = generateSet(sight, plan, profile, open, { heard });
      const resumed = generateSet(sight, plan, profile, open, { heard, answered: trials.slice(0, 2) });
      expect(resumed.map(line)).toEqual(trials.map(line));
      expect(resumed.map((t) => t.seed)).toEqual(trials.map((t) => t.seed));
      const all = [...heard, ...trials.map(line)];
      expect(new Set(all).size === all.length).toBe(true);
      expect(trials).toHaveLength(4);
      for (const [i, trial] of trials.entries()) {
        const spec = plan.trials[i];
        if (!spec) throw new Error("Missing planned sight trial");
        expect([trial.level, trial.category]).toEqual([spec.level, spec.category]);
        const regenerated = generateTrial(sight, { ...spec, seed: trial.seed }, profile, open, trials[i - 1]);
        expect(line(regenerated) === line(trial)).toBe(true);
      }
      if (level === 1) {
        for (const t of trials) firstPool.add(line(t));
        for (const l of heard) previewPool.add(l);
      }
    }
  }
  // Neither phase reserves any one line permanently.
  expect(previewPool.size).toBe(12);
  expect(firstPool.size).toBe(12);
});

test("a previously answered line survives an upgrade even when the introduction modelled it", () => {
  const plan = planSet(sight, {
    family: sight.def.id,
    setId: "earlier-sight",
    level: 1,
    openCategories: open,
    categoryStats: {},
    blockedRemaining: 1,
    quiet: false,
  });
  const answered = generateSet(sight, plan, profile, open).slice(0, 2);
  const heard = answered.map(line);
  const resumed = generateSet(sight, plan, profile, open, { heard, answered });
  expect(resumed.slice(0, 2)).toEqual(answered);
  expect(new Set(resumed.map(line)).size).toBe(4);
});
