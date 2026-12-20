import { describe, expect, test } from "bun:test";
import { syllabus } from "../../../content/syllabus.ts";
import { capstonesByUnit } from "./course-capstones.ts";

describe("capstonesByUnit", () => {
  test("places every core and track capstone under its corresponding unit on the Course Map", () => {
    const byUnit = capstonesByUnit(syllabus.capstones, syllabus.checkpoints, syllabus);
    const placed = [...byUnit.values()].flat().map((c) => c.id);
    // Every capstone in the syllabus appears exactly once on the Course Map.
    expect(placed.length).toBe(syllabus.capstones.length);
    expect(new Set(placed).size).toBe(syllabus.capstones.length);

    const idsIn = (unit: string) => (byUnit.get(unit) ?? []).map((c) => c.id);
    expect(idsIn("U01")).toContain("C0");
    expect(idsIn("U02")).toContain("C1");
    expect(idsIn("U07")).toEqual(expect.arrayContaining(["C2", "X1"]));
    expect(idsIn("U09")).toContain("C3");
    expect(idsIn("U10")).toContain("C4");
    expect(idsIn("U11")).toEqual(expect.arrayContaining(["C5", "X2"]));
    expect(idsIn("U14")).toContain("C6");
    expect(idsIn("U15")).toContain("CF-T");
    expect(idsIn("U17")).toEqual(expect.arrayContaining(["C7", "CF-A"]));

    expect(idsIn("J2")).toContain("JC1");
    expect(idsIn("J4")).toContain("JC2");
    expect(idsIn("J5")).toEqual(expect.arrayContaining(["JC3", "JC4"]));
    expect(idsIn("R3")).toEqual(expect.arrayContaining(["RC1", "RC2"]));
    expect(idsIn("A2")).toEqual(expect.arrayContaining(["AC1", "AC2"]));
  });
});
