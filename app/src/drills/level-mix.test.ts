import { expect, test } from "bun:test";
import type { DrillSession } from "@oak/api";
import { createRegistry, DEFAULT_PROFILE, FAMILIES, planSet } from "@oak/drills";
import { planDrillSet } from "./model.ts";

const registry = createRegistry(FAMILIES, []);
const family = registry.family("fam.mel.dictation");
const id = family.def.id;
const open = family.def.levels.slice(0, 4).flatMap((level) => level.categories);

function draw(level: number, purpose: DrillSession["purpose"] = "srs") {
  const session = {
    purpose,
    setId: "dictation-return",
    trialsPlanned: 4,
    levels: { [id]: level },
    openCategories: { [id]: open },
  };
  return planDrillSet(family, session, { blockedRemaining: 1, categoryStats: {} }, DEFAULT_PROFILE, {
    easyFirst: true,
  }).trials.map(({ trial }) => ({ level: trial.level, ui: trial.params.ui, seed: trial.seed }));
}

test("the first level-four dictation review includes a degree-pad question before writing code", () => {
  const review = draw(4);
  expect(review.map((t) => t.level)).toEqual([3, 4, 4, 4]);
  expect(review.map((t) => t.ui)).toEqual(["degree-pad", "code", "code", "code"]);
  expect(draw(4)).toEqual(review);
  expect(draw(2).map((t) => t.ui)).toEqual(["contour", "degree-pad", "degree-pad", "degree-pad"]);
  expect(draw(1).map((t) => t.level)).toEqual([1, 1, 1, 1]);
});

test("an anchor's server-supplied level is already reduced once", () => {
  expect(draw(3, "anchor").map((t) => t.level)).toEqual([3, 3, 3, 3]);
});

test("an explicit four-question count uses the family's normal level mix", () => {
  for (const def of FAMILIES) {
    if (def.trialsPerSet !== 4 || def.levels.length < 2) continue;
    const f = registry.family(def.id);
    const input = {
      family: def.id,
      setId: "four-question-review",
      level: 2,
      openCategories: def.categories.map((cat) => cat.id),
      categoryStats: {},
      blockedRemaining: 0,
      quiet: false,
    };
    const normal = planSet(f, input);
    expect(planSet(f, { ...input, trials: 4 })).toEqual(normal);
    expect(normal.trials.map((t) => t.level).sort()).toEqual([1, 2, 2, 2]);
  }
});
