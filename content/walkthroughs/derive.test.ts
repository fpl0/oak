import { describe, expect, test } from "bun:test";
import type { WalkthroughDef } from "@oak/content-kit";
import { stepFacts } from "@oak/grader";
import { indexToolbox } from "../../packages/grader/src/lint/toolbox.ts";
import { toolbox } from "../toolbox.ts";
import { SAMPLE_WALKTHROUGH } from "./_sample/def.ts";
import { SAMPLE_STEP_FILES } from "./_sample/fixture.ts";
import { placementUnit, walkthroughAccess } from "./derive.ts";

const tb = indexToolbox(toolbox);
const facts = (code: string) => stepFacts(code, tb, []);
const sampleTools = new Set(
  SAMPLE_WALKTHROUGH.steps.flatMap((step) => {
    const code = SAMPLE_STEP_FILES[step.file];
    if (code === undefined) throw new Error(`Missing sample step ${step.file}`);
    return facts(code).toolsUsed;
  }),
);

function walkthroughWith(...codes: string[]): WalkthroughDef {
  const step = SAMPLE_WALKTHROUGH.steps[0];
  if (!step) throw new Error("Missing sample step");
  return {
    ...SAMPLE_WALKTHROUGH,
    steps: codes.map((code, i) => ({ ...step, n: i + 1, ...facts(code) })),
  };
}

describe("walkthrough placement", () => {
  test("tools unlocked in U01 and U05 place the walkthrough in U05", () => {
    expect(placementUnit(facts('s("bd"); chord("C")').toolsUsed)).toBe("U05");
  });

  test("placement uses the latest lesson across all unlock sites", () => {
    expect(placementUnit(facts('note("c4").delay(0.5)').toolsUsed)).toBe("A1");
  });

  test("sample code derives the committed sample unit", () => {
    expect(placementUnit([...sampleTools])).toBe(SAMPLE_WALKTHROUGH.unit);
  });

  test("placement without any lesson fails explicitly", () => {
    expect(() => placementUnit(facts("silence").toolsUsed)).toThrow("unlock-site lesson");
  });
});

describe("walkthrough access", () => {
  test("one locked tool closes access and names its unlock lesson", () => {
    const unlocked = new Set(sampleTools);
    unlocked.delete("tb.note");
    expect(walkthroughAccess(SAMPLE_WALKTHROUGH, unlocked, new Set())).toEqual({
      open: false,
      knowFirst: ["U02.L01"],
    });
  });

  test("every tool unlocked opens access with no prerequisites", () => {
    expect(walkthroughAccess(SAMPLE_WALKTHROUGH, sampleTools, new Set())).toEqual({
      open: true,
      knowFirst: [],
    });
  });

  test("prerequisites use earliest lesson sites, de-duplicate and follow syllabus order", () => {
    const def = walkthroughWith('note("c4").delay(0.5).lpf(800)', 's("bd"); note("d4")');
    expect(walkthroughAccess(def, new Set(), new Set())).toEqual({
      open: false,
      knowFirst: ["U01.L01", "U02.L01", "U03.L03", "U10.L09"],
    });
  });

  test("completed lessons are omitted without unlocking a locked tool", () => {
    const def = walkthroughWith('note("c4").delay(0.5)');
    expect(walkthroughAccess(def, new Set(), new Set(["U02.L01", "U10.L09"]))).toEqual({
      open: false,
      knowFirst: [],
    });
  });

  test("access checks the union across steps and ignores uncatalogued names", () => {
    const def = walkthroughWith('s("bd")', 'note("c4").acidenv(0.5)');
    const first = def.steps[0];
    if (!first) throw new Error("Missing first step");
    expect(walkthroughAccess(def, new Set(first.toolsUsed), new Set()).open).toBe(false);
    expect(walkthroughAccess(def, new Set(def.steps.flatMap((step) => step.toolsUsed)), new Set())).toEqual({
      open: true,
      knowFirst: [],
    });
  });

  test("advanced prerequisites follow lesson order instead of lexicographic order", () => {
    const def = walkthroughWith('s("bd").euclid(3, 8).delaytime(0.25)');
    const unlocked = new Set(facts('s("bd")').toolsUsed);
    expect(walkthroughAccess(def, unlocked, new Set()).knowFirst).toEqual(["R3.L03", "A1.L04"]);
  });
});
