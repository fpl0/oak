import { expect, test } from "bun:test";
import { FAMILIES } from "./catalog/families.ts";
import { bindFamily, planSet, reviewSetId } from "./engine.ts";
import { hashString } from "./rng.ts";

const major = "fam.deg.fet-major";
const examples = [
  [major, 721159003],
  ["fam.pit.compare", 615166251],
  ["fam.pit.steps", 3283607231],
] as const;

function setup(id: string) {
  const def = FAMILIES.find((d) => d.id === id);
  if (!def?.levels[0]) throw Error(id);
  const family = bindFamily(def);
  const cats = def.levels[0].categories;
  const input = {
    family: def.id,
    level: 1,
    openCategories: cats,
    categoryStats: {},
    blockedRemaining: 0,
    quiet: false,
  };
  return { family, cats, input };
}

for (const [id, legacy] of examples) {
  const { family, cats, input } = setup(id);
  test(`${id} keeps prior trial seeds, categories and sung prompts on a legacy reload`, () => {
    const plan = planSet(family, { ...input, setId: "drl_qa123_2" });
    expect(hashString(JSON.stringify(plan.trials))).toBe(legacy);
  });
  test(`${id} spreads new sets without imposing a quota or a mandatory final answer`, () => {
    function rates(legacy: boolean) {
      let missing = 0,
        skew = 0,
        missedTwice = 0;
      const endings = new Map<string, Set<string>>();
      for (let pair = 0; pair < 3000; pair++) {
        let absent: string[] = [];
        for (const turn of [0, 1]) {
          const uid = `drl_pair${pair}_${turn}`;
          const setId = legacy ? uid : reviewSetId(uid, id, 1, 0);
          const { trials } = planSet(family, { ...input, setId });
          const drawn = trials.map((t) => t.category);
          const counts = cats.map((c) => drawn.filter((x) => c === x).length);
          if (counts.includes(0)) missing++;
          if (Math.max(...counts) >= (cats.length === 2 ? 6 : Math.ceil(0.6 * trials.length))) skew++;
          if (absent.some((c) => !drawn.includes(c))) missedTwice++;
          absent = cats.filter((c) => !drawn.includes(c));
          const prefix = drawn.slice(0, -1).join(",");
          const possible = endings.get(prefix) ?? new Set<string>();
          const last = drawn.at(-1);
          if (last) possible.add(last);
          endings.set(prefix, possible);
        }
      }
      return {
        missing,
        skew,
        missedTwice,
        anyEnding: [...endings.values()].some((s) => s.size === cats.length),
      };
    }
    const old = rates(true);
    const next = rates(false);
    if (cats.length > 2) {
      expect(next.missing).toBeLessThan(old.missing / 2);
      expect(next.missing).toBeGreaterThan(0);
    }
    if (id === major) expect(next.missedTwice).toBeLessThan(old.missedTwice);
    expect(next.skew).toBeLessThan(old.skew * 0.75);
    expect(next.skew).toBeGreaterThan(0);
    // Identical sequences up to the last question, then every possible ending.
    expect(next.anyEnding).toBe(true);
  });
}

test("earlier material, other levels and other families retain the original sampling", () => {
  const old = "drl_unversioned";
  for (const [family] of examples) {
    expect(reviewSetId(old, family, 1, 2)).toBe(old);
    expect(reviewSetId(old, family, 1, 1)).toBe(old);
    expect(reviewSetId(old, family, 2, 0)).toBe(old);
  }
  expect(reviewSetId(old, "fam.deg.fet-minor", 1, 0)).toBe(old);
});

test("previous misses remain the priority and a reload keeps both targets and resolutions", () => {
  const { family, input } = setup(major);
  const stats = {
    "deg.1": { n: 30, hits: 30 },
    "deg.3": { n: 30, hits: 10 },
    "deg.5": { n: 30, hits: 29 },
  };
  let weak = 0,
    strong = 0;
  for (let i = 0; i < 256; i++) {
    const settings = { ...input, setId: reviewSetId(`drl_weight${i}`, major, 1, 0), categoryStats: stats };
    const p = planSet(family, settings);
    expect(planSet(family, settings)).toEqual(p);
    const choices = p.trials.map((t) => t.category);
    expect(choices.some((c, i) => c === choices[i - 1] && c === choices[i - 2])).toBe(false);
    weak += choices.filter((c) => c === "deg.3").length;
    strong += choices.filter((c) => c === "deg.1").length;
  }
  expect(weak).toBeGreaterThan(2 * strong);
});
