import { describe, expect, test } from "bun:test";
import { FAMILIES } from "./catalog/families.ts";
import { bindFamily, DEFAULT_PROFILE } from "./engine.ts";
import { buildRehabCompare, generateRehabContrastTrials, planRehabContrastSet } from "./rehab.ts";

describe("rehab-contrast generator", () => {
  test("buildRehabCompare places m7b5 and m7 on the same root and highlights the differing 5th", () => {
    const famDef = FAMILIES.find((f) => f.id === "fam.chd.quality-7th")!;
    const rt = bindFamily(famDef);
    const cmp = buildRehabCompare(rt, ["m7b5", "m7"], 2, DEFAULT_PROFILE, famDef.levels[1]!.categories);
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
    const sevDef = FAMILIES.find((f) => f.id === "fam.chd.quality-7th")!;
    const sevRt = bindFamily(sevDef);
    const dimCmp = buildRehabCompare(
      sevRt,
      ["dim7", "m7b5"],
      3,
      DEFAULT_PROFILE,
      sevDef.levels[2]!.categories,
    );
    expect(dimCmp.distinguishingNote).toContain("𝄫7");
    expect(dimCmp.distinguishingNote).toContain("♭7");

    const triDef = FAMILIES.find((f) => f.id === "fam.chd.quality-triad")!;
    const triRt = bindFamily(triDef);
    const augCmp = buildRehabCompare(triRt, ["aug", "maj"], 2, DEFAULT_PROFILE, triDef.levels[1]!.categories);
    expect(augCmp.distinguishingNote).toContain("♯5");
    expect(augCmp.distinguishingNote).toContain("5");
  });

  test("buildRehabCompare highlights the single 6th difference between dorian and minor", () => {
    const famDef = FAMILIES.find((f) => f.id === "fam.key.mode")!;
    const rt = bindFamily(famDef);
    const cmp = buildRehabCompare(rt, ["dorian", "minor"], 2, DEFAULT_PROFILE, famDef.levels[1]!.categories);
    expect(cmp.a.diffIndices).toHaveLength(1);
    expect(cmp.b.diffIndices).toHaveLength(1);
    expect(cmp.distinguishingNote).toContain("6");
    expect(cmp.distinguishingNote).toContain("♭6");
  });

  test("planRehabContrastSet creates 4 binary trials followed by 2 full-pool re-entry trials", () => {
    const famDef = FAMILIES.find((f) => f.id === "fam.chd.quality-7th")!;
    const rt = bindFamily(famDef);
    const open = famDef.levels[2]!.categories;
    const plan = planRehabContrastSet(rt, {
      setId: "rehab:test-1",
      categories: ["m7b5", "dim7"],
      level: 3,
      openCategories: open,
    });
    expect(plan.pair).toEqual(["m7b5", "dim7"]);
    expect(plan.compare).not.toBeNull();
    expect(plan.trials).toHaveLength(6);
    expect(plan.trials.slice(0, 4).every((t) => t.rehabStage === "binary")).toBe(true);
    expect(plan.trials.slice(4, 6).every((t) => t.rehabStage === "reentry")).toBe(true);
    expect(plan.trials.slice(0, 4).every((t) => t.category === "m7b5" || t.category === "dim7")).toBe(true);

    const generated = generateRehabContrastTrials(rt, plan, DEFAULT_PROFILE, open);
    expect(generated).toHaveLength(6);
    for (let i = 0; i < 4; i++) {
      expect(generated[i]!.params.availableCategories).toEqual(["m7b5", "dim7"]);
      expect(generated[i]!.params.rehabStage).toBe("binary");
    }
    for (let i = 4; i < 6; i++) {
      expect(generated[i]!.params.rehabStage).toBe("reentry");
      expect(generated[i]!.params.availableCategories).toEqual(open);
    }
  });

  test("falls back cleanly to 6 focused trials one level down when no pair is supplied", () => {
    const famDef = FAMILIES.find((f) => f.id === "fam.rhy.echo")!;
    const rt = bindFamily(famDef);
    const plan = planRehabContrastSet(rt, {
      setId: "rehab:rhy-1",
      categories: null,
      level: 3,
      openCategories: famDef.levels[2]!.categories,
    });
    expect(plan.pair).toBeNull();
    expect(plan.compare).toBeNull();
    expect(plan.level).toBe(2);
    expect(plan.trials).toHaveLength(6);
    expect(plan.trials.every((t) => t.rehabStage === "focused")).toBe(true);
  });
});
