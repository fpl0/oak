import { describe, expect, test } from "bun:test";
import { skills } from "../../../content/skills.ts";
import { broughtBackSkillLabel } from "./recap-skills.ts";

const nameOf = (id: string) => skills.find((s) => s.id === id)?.name ?? "";

describe("broughtBackSkillLabel", () => {
  test("J3.L05 does not claim drop-2 (taught later in J3.L02) was brought back", () => {
    const label = broughtBackSkillLabel("J09", "J3.L05", nameOf("J09"));
    expect(label).toBe("Rootless voicings");
    expect(label.toLowerCase()).not.toContain("drop-2");
  });

  test("R2.L04 does not claim polymeter (taught later in R2.L05) or polyrhythm was brought back", () => {
    const label = broughtBackSkillLabel("R17", "R2.L04", nameOf("R17"));
    expect(label).toBe("Hemiola");
    expect(label.toLowerCase()).not.toContain("polymeter");
    expect(label.toLowerCase()).not.toContain("polyrhythm");
  });

  test("R2.L05 brings back hemiola & polyrhythm without naming polymeter as earlier", () => {
    const label = broughtBackSkillLabel("R17", "R2.L05", nameOf("R17"));
    expect(label).toBe("Hemiola & polyrhythm");
    expect(label.toLowerCase()).not.toContain("polymeter");
  });

  test("falls back to the skill's full name for completed earlier skills", () => {
    expect(broughtBackSkillLabel("H06", "J3.L03", nameOf("H06"))).toBe(nameOf("H06"));
    expect(broughtBackSkillLabel("R10", "J3.L03", nameOf("R10"))).toBe(nameOf("R10"));
  });
});
