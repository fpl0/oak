import { expect, test } from "bun:test";
import type { ListeningRecall, ListeningTake } from "@oak/api";
import { studyCatalog } from "./study-catalog.ts";

const entries = ["U01", "U01.L08", "U02", "R2.58", "A1"].map((unit) => ({ unit, takeCount: 3 }));
const day = "2026-04-04";
const review: ListeningRecall = {
  unit: "U01.L08",
  lastDay: day,
  nextDay: "2026-04-05",
  level: 0,
  result: "guided",
};
const retry: ListeningRecall = { ...review, take: 0, result: "retry" };
const take: ListeningTake = { unit: "U01.L08", take: 1, result: "guided", matchedDay: day, firstDay: day };

test("a comparison has no result of its own and rebuilds never borrow written results", () => {
  const compare = studyCatalog(entries, "compare", 1, [review, retry]);
  expect(compare.selected?.source).toBe("Unit 1 · Lesson 8");
  expect(compare.selected?.detail).toBe("Rebuild and writing results saved");
  expect(compare.selected?.detail).not.toContain("Matched");
  expect(compare.saved).toBe(1);
  const rebuilt = studyCatalog(entries, "rebuild", 1, [review, retry, { ...review, unit: "obsolete" }]);
  expect(rebuilt.selected?.detail).toContain("Matched with help");
  expect(rebuilt.saved).toBe(1);
  expect(rebuilt.next).toBe(2);
  expect(studyCatalog(entries, "rebuild", 1, [retry]).selected?.saved).toBe(false);
  expect(studyCatalog(entries, "write", 1, [review], []).saved).toBe(0);
});

test("partial matches survive a retry, but out-of-range takes and reveals never count as matches", () => {
  const result = studyCatalog(
    entries,
    "write",
    1,
    [retry],
    [take, { ...take, take: 4 }, { ...take, take: 0, result: "retry", matchedDay: null }],
  );
  expect(result.selected?.detail).toBe("First matches · 1 of 3 takes matched, 1 with help · Review to retry");
  expect(result.groups.get("Core · Matched takes")).toEqual([1]);
  expect(result.saved).toBe(1);
  expect(studyCatalog(entries, "write", 1, [retry], []).selected?.status).toBe("Tried");
  expect(studyCatalog(entries, "rebuild", 1, [{ ...review, result: "retry" }]).selected?.status).toBe(
    "Tried",
  );
});

test("completed takes keep their first-match counts apart from the current review", () => {
  const unit = "U01";
  const saved = Array.from(
    { length: 6 },
    (_, index): ListeningTake => ({
      ...take,
      unit,
      take: index,
      result: index === 5 ? "guided" : "independent",
    }),
  );
  const current: ListeningRecall = { ...review, unit, take: 5, result: "independent", supports: ["slow"] };
  const list = studyCatalog([{ unit, takeCount: 6 }], "write", 0, [current], saved);
  expect(list.selected?.detail).toBe(
    "First matches · 6 of 6 takes matched, 1 with help · Latest review · Take 6 by ear",
  );
  expect(list.saved).toBe(1);
  expect(
    studyCatalog([{ unit, takeCount: 6 }], "write", 0, [{ ...current, take: 0, result: "guided" }], saved)
      .selected?.detail,
  ).toContain("Latest review · Take 1 with help");
});

test("missing records are unknown, with no history invented and all entries still selectable", () => {
  for (const missing of [
    studyCatalog(entries, "rebuild", 0, undefined),
    studyCatalog(entries, "write", 0, [retry]),
  ]) {
    expect(missing.saved).toBeNull();
    expect(missing.next).toBeUndefined();
    expect([...missing.groups.values()].flat()).toEqual([0, 1, 2, 3, 4]);
  }
});

test("the next unchecked study wraps once and skips the current study", () => {
  const all = entries.map(({ unit }) => ({ ...review, unit }));
  expect(studyCatalog(entries, "rebuild", 4, all.slice(1)).next).toBe(0);
  expect(studyCatalog(entries, "rebuild", 0, all.slice(1)).next).toBeUndefined();
  expect(studyCatalog(entries, "rebuild", 0, all).next).toBeUndefined();
  expect(studyCatalog(entries, "write", 3, [], []).selected?.source).toBe("Rhythm · R2");
});
