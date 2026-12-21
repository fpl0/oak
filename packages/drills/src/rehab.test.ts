import { describe, expect, test } from "bun:test";
import { FAMILIES } from "./catalog/families.ts";
import { bindFamily, DEFAULT_PROFILE } from "./engine.ts";
import {
  buildRehabCompare,
  generateRehabContrastTrials,
  planRehabContrastSet,
  resolveRehabCategory,
} from "./rehab.ts";

function must<T>(v: T | undefined, label: string): T {
  if (v === undefined) throw new Error(`Expected ${label} to be defined`);
  return v;
}

describe("rehab-contrast generator", () => {
  test("buildRehabCompare places m7b5 and m7 on the same root and highlights the differing 5th", () => {
    const famDef = must(
      FAMILIES.find((f) => f.id === "fam.chd.quality-7th"),
      "fam.chd.quality-7th",
    );
    const rt = bindFamily(famDef);
    const lvl = must(famDef.levels[1], "level 2");
    const cmp = buildRehabCompare(rt, ["m7b5", "m7"], 2, DEFAULT_PROFILE, lvl.categories);
    expect(cmp.a.category).toBe("m7b5");
    expect(cmp.b.category).toBe("m7");
    expect(cmp.a.diffIndices.length).toBeGreaterThan(0);
    expect(cmp.b.diffIndices.length).toBeGreaterThan(0);
    expect(cmp.distinguishingNote).toContain("♭5");
    expect(cmp.distinguishingNote).toContain("5");
    expect(cmp.a.audioPlan.events.length).toBeGreaterThan(0);
    expect(cmp.b.audioPlan.events.length).toBeGreaterThan(0);
  });

  test("buildRehabCompare spells dim7 double-flat 7th and augmented sharp 5th accurately", () => {
    const sevDef = must(
      FAMILIES.find((f) => f.id === "fam.chd.quality-7th"),
      "fam.chd.quality-7th",
    );
    const sevRt = bindFamily(sevDef);
    const sevLvl = must(sevDef.levels[2], "level 3");
    const dimCmp = buildRehabCompare(sevRt, ["dim7", "m7b5"], 3, DEFAULT_PROFILE, sevLvl.categories);
    expect(dimCmp.distinguishingNote).toContain("𝄫7");
    expect(dimCmp.distinguishingNote).toContain("♭7");

    const triDef = must(
      FAMILIES.find((f) => f.id === "fam.chd.quality-triad"),
      "fam.chd.quality-triad",
    );
    const triRt = bindFamily(triDef);
    const triLvl = must(triDef.levels[1], "level 2");
    const augCmp = buildRehabCompare(triRt, ["aug", "maj"], 2, DEFAULT_PROFILE, triLvl.categories);
    expect(augCmp.distinguishingNote).toContain("♯5");
    expect(augCmp.distinguishingNote).toContain("5");
  });

  test("buildRehabCompare highlights the single 6th difference between dorian and minor", () => {
    const famDef = must(
      FAMILIES.find((f) => f.id === "fam.key.mode"),
      "fam.key.mode",
    );
    const rt = bindFamily(famDef);
    const lvl = must(famDef.levels[1], "level 2");
    const cmp = buildRehabCompare(rt, ["dorian", "minor"], 2, DEFAULT_PROFILE, lvl.categories);
    expect(cmp.a.diffIndices).toHaveLength(1);
    expect(cmp.b.diffIndices).toHaveLength(1);
    expect(cmp.distinguishingNote).toContain("6");
    expect(cmp.distinguishingNote).toContain("♭6");
  });

  test("planRehabContrastSet creates 4 binary trials followed by 2 full-pool re-entry trials", () => {
    const famDef = must(
      FAMILIES.find((f) => f.id === "fam.chd.quality-7th"),
      "fam.chd.quality-7th",
    );
    const rt = bindFamily(famDef);
    const open = must(famDef.levels[2], "level 3").categories;
    const lvl4Cats = must(famDef.levels[3], "level 4").categories;
    const plan = planRehabContrastSet(rt, {
      setId: "rehab:test-1",
      categories: ["m7b5", "dim7"],
      level: 3,
      openCategories: open,
    });
    expect(plan.level).toBe(4);
    expect(plan.pair).toEqual(["m7b5", "dim7"]);
    expect(plan.compare).not.toBeNull();
    expect(plan.trials).toHaveLength(6);
    expect(plan.trials.slice(0, 4).every((t) => t.rehabStage === "binary")).toBe(true);
    expect(plan.trials.slice(4, 6).every((t) => t.rehabStage === "reentry")).toBe(true);
    expect(plan.trials.slice(0, 4).every((t) => t.category === "m7b5" || t.category === "dim7")).toBe(true);

    const generated = generateRehabContrastTrials(rt, plan, DEFAULT_PROFILE, open);
    expect(generated).toHaveLength(6);
    for (let i = 0; i < 4; i++) {
      const trial = must(generated[i], `binary trial ${i}`);
      expect(trial.params.availableCategories).toEqual(["m7b5", "dim7"]);
      expect(trial.params.rehabStage).toBe("binary");
    }
    for (let i = 4; i < 6; i++) {
      const trial = must(generated[i], `reentry trial ${i}`);
      expect(trial.params.rehabStage).toBe("reentry");
      expect(trial.params.availableCategories).toEqual(lvl4Cats);
    }
  });

  test("resolves deg.* and meter-prefixed confusion tokens across levels", () => {
    expect(resolveRehabCategory(["deg.1", "deg.3", "deg.4"], "3")).toBe("deg.3");
    expect(resolveRehabCategory(["deg.s4", "deg.5"], "#4")).toBe("deg.s4");
    expect(resolveRehabCategory(["5/4:2+3", "5/4:3+2"], "2+3")).toBe("5/4:2+3");

    const degDef = must(
      FAMILIES.find((f) => f.id === "fam.deg.fet-major"),
      "fam.deg.fet-major",
    );
    const degRt = bindFamily(degDef);
    const degOpen = must(degDef.levels[1], "level 2").categories;
    const degPlan = planRehabContrastSet(degRt, {
      setId: "rehab:deg-1",
      categories: ["3", "4"],
      level: 2,
      openCategories: degOpen,
    });
    expect(degPlan.pair).toEqual(["deg.3", "deg.4"]);
    expect(degPlan.compare).not.toBeNull();
    expect(degPlan.trials.slice(0, 4).every((t) => t.rehabStage === "binary")).toBe(true);
    expect(degPlan.trials.slice(4, 6).every((t) => t.rehabStage === "reentry")).toBe(true);

    const chromDef = must(
      FAMILIES.find((f) => f.id === "fam.deg.fet-chromatic"),
      "fam.deg.fet-chromatic",
    );
    const chromRt = bindFamily(chromDef);
    const chromOpen = must(chromDef.levels[0], "level 1").categories;
    const chromPlan = planRehabContrastSet(chromRt, {
      setId: "rehab:chrom-1",
      categories: ["#4", "5"],
      level: 1,
      openCategories: chromOpen,
    });
    expect(chromPlan.pair).toEqual(["deg.s4", "deg.5"]);
    expect(chromPlan.compare).not.toBeNull();

    const oddDef = must(
      FAMILIES.find((f) => f.id === "fam.rhy.odd-grouping"),
      "fam.rhy.odd-grouping",
    );
    const oddRt = bindFamily(oddDef);
    const oddOpen = must(oddDef.levels[0], "level 1").categories;
    const oddPlan = planRehabContrastSet(oddRt, {
      setId: "rehab:odd-1",
      categories: ["2+3", "3+2"],
      level: 1,
      openCategories: oddOpen,
    });
    expect(oddPlan.pair).toEqual(["5/4:2+3", "5/4:3+2"]);
    expect(oddPlan.compare).not.toBeNull();
    expect(oddPlan.trials.slice(0, 4).every((t) => t.rehabStage === "binary")).toBe(true);
    expect(oddPlan.trials.slice(4, 6).every((t) => t.rehabStage === "reentry")).toBe(true);
  });

  test("falls back cleanly to 6 focused trials one level down when no pair is supplied", () => {
    const famDef = must(
      FAMILIES.find((f) => f.id === "fam.rhy.echo"),
      "fam.rhy.echo",
    );
    const rt = bindFamily(famDef);
    const open = must(famDef.levels[2], "level 3").categories;
    const plan = planRehabContrastSet(rt, {
      setId: "rehab:rhy-1",
      categories: null,
      level: 3,
      openCategories: open,
    });
    expect(plan.pair).toBeNull();
    expect(plan.compare).toBeNull();
    expect(plan.level).toBe(2);
    expect(plan.trials).toHaveLength(6);
    expect(plan.trials.every((t) => t.rehabStage === "focused")).toBe(true);
  });
});
