import { expect, test } from "bun:test";
import type { ListeningRecall } from "@oak/api";
import { visibleExercises, writingProgress } from "./writing-progress.ts";

test("latest scheduled writing distinguishes a blank start from help and unknown older work", () => {
  const base: ListeningRecall = {
    unit: "U01",
    take: 1,
    setup: "blank",
    supports: [],
    result: "independent",
    lastDay: "2026-03-16",
    nextDay: "2026-03-19",
    level: 2,
  };
  const records: ListeningRecall[] = [
    base,
    { ...base, unit: "U02", supports: ["solo"] },
    { ...base, unit: "U03", setup: "starter" },
    { ...base, unit: "U04", result: "guided", supports: ["tip"] },
    { ...base, unit: "U05", result: "retry", supports: ["correction"], nextDay: "2026-03-17" },
    { unit: "U06", lastDay: base.lastDay, nextDay: base.nextDay, result: "independent", level: 1 },
    { unit: "U07", take: 1, lastDay: base.lastDay, nextDay: base.nextDay, result: "independent", level: 1 },
    { ...base, unit: "U08", supports: undefined },
  ];
  const totals = writingProgress(records, "2026-03-18");
  expect(totals.rows.map((r) => r.unit)).toEqual(["U05", "U01", "U02", "U03", "U04", "U07", "U08"]);
  expect(totals).toMatchObject({ independent: 5, guided: 1, retry: 1, blank: 1 });
  expect(records[0]).toBe(base);
  const today = "2026-03-18";
  const recent = totals.rows.map((r, i) => (i >= 2 ? { ...r, lastDay: today } : r));
  const { visible, other } = visibleExercises(recent, today);
  expect(visible.map((row) => row.unit)).toEqual(["U05", "U02", "U03"]);
  expect(other.map((row) => row.unit)).toEqual(["U01", "U04", "U07", "U08"]);
  expect(visibleExercises(totals.rows, today).visible).toEqual(totals.rows.slice(0, 1));
  expect(
    writingProgress(
      [base, { ...base, unit: "R1", lastDay: "2026-03-17", nextDay: "2026-03-20" }],
      "2026-03-17",
    ).rows[0]?.unit,
  ).toBe("R1");
});
