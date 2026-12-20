import { describe, expect, test } from "bun:test";
import { syllabus } from "../../../content/syllabus.ts";
import { resolveTodayHeader } from "./today-model.ts";

describe("resolveTodayHeader", () => {
  test("single-unit checkpoint builds 'U14.CP · Modes' and selects U14 print", () => {
    expect(
      resolveTodayHeader({
        checkpointId: "U14.CP",
        unitId: "U14",
        planTitle: "Modes checkpoint",
        syllabus,
      }),
    ).toEqual({
      eyebrow: "U14.CP · Modes",
      printUnitId: "U14",
    });
  });

  test("multi-unit track checkpoints join covered unit titles and pick the last covered unit print", () => {
    const j1 = resolveTodayHeader({
      checkpointId: "J.CP1",
      unitId: "J",
      planTitle: "Jazz checkpoint 1",
      syllabus,
    });
    expect(j1.eyebrow).toStartWith("J.CP1 · ");
    expect(j1.eyebrow).toContain(syllabus.units.find((u) => u.id === "J1")?.title ?? "");
    expect(j1.eyebrow).toContain(syllabus.units.find((u) => u.id === "J2")?.title ?? "");
    expect(j1.printUnitId).toBe("J2");

    const j2 = resolveTodayHeader({
      checkpointId: "J.CP2",
      unitId: "J",
      planTitle: "Jazz checkpoint 2",
      syllabus,
    });
    expect(j2.eyebrow).toStartWith("J.CP2 · ");
    expect(j2.printUnitId).toBe("J5");

    const r = resolveTodayHeader({
      checkpointId: "R.CP",
      unitId: "R",
      planTitle: "Rhythm checkpoint",
      syllabus,
    });
    expect(r.eyebrow).toStartWith("R.CP · ");
    expect(r.printUnitId).toBe("R3");

    const a = resolveTodayHeader({
      checkpointId: "A.CP",
      unitId: "A",
      planTitle: "Sound & arrangement checkpoint",
      syllabus,
    });
    expect(a.eyebrow).toStartWith("A.CP · ");
    expect(a.printUnitId).toBe("A2");
  });

  test("falls back immediately to planTitle without trailing 'checkpoint' while syllabus is loading", () => {
    expect(
      resolveTodayHeader({
        checkpointId: "U14.CP",
        unitId: "U14",
        planTitle: "Modes checkpoint",
        syllabus: null,
      }),
    ).toEqual({
      eyebrow: "U14.CP · Modes",
      printUnitId: null,
    });
  });

  test("non-checkpoint lessons keep unit title eyebrow and unit print", () => {
    expect(
      resolveTodayHeader({
        checkpointId: null,
        unitId: "U03",
        planTitle: "Degrees in Code",
        syllabus,
      }),
    ).toEqual({
      eyebrow: syllabus.units.find((u) => u.id === "U03")?.title ?? null,
      printUnitId: "U03",
    });
  });
});
