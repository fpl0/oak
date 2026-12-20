import { afterAll, beforeEach, expect, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import type { TranscriptionDetail } from "@oak/api";
import { gridOf } from "./grid.ts";
import {
  clearReadings,
  NOTE_LIMIT,
  type Reading,
  readingVersion,
  readReadings,
  saveReadings,
  withContext,
} from "./readings.ts";

GlobalRegistrator.register();
beforeEach(() => localStorage.clear());
afterAll(async () => {
  await GlobalRegistrator.unregister();
});

const fixture = (id: string) =>
  ({
    player: "audio",
    sourceKind: "own-audio",
    id,
    audioId: "wav1",
    createdAt: "2026-03-04T00:00:00.000Z",
    versions: ["c4", "e4", "a4"].map((n, i) => ({
      transcriptionId: id,
      version: i + 1,
      code: `line: note("${n}")`,
      createdAt: "2026-03-04T00:00:00.000Z",
      ...(i === 2 ? { reviewBeforeRun: true as const } : {}),
    })),
  }) as TranscriptionDetail;
const phrase = (startS: number): Reading => ({
  loop: { startS, endS: startS + 2.5 },
  original: 1,
  alternative: 2,
  choice: "unsure",
  note: "Before beat four?",
});

test("a private note is attached to one loop, one recording and one project, without code", () => {
  const project = fixture("tr-1");
  expect(saveReadings(project, [phrase(1.5), phrase(4)])).toBe(true);
  expect(readReadings(project, 8)).toEqual([phrase(1.5), phrase(4)]);
  expect(Object.values(localStorage).join()).not.toContain("line:");
  expect(readReadings(fixture("tr-2"), 8)).toEqual([]);
  expect(readReadings({ ...project, audioId: "other" }, 8)).toEqual([]);
  expect(readReadings({ ...project, createdAt: "2026-04-04T00:00:00.000Z" }, 8)).toEqual([]);
  expect(readReadings({ ...project, player: "pattern" }, 8)).toEqual([]);
  expect(readReadings({ ...project, sourceKind: "pd-song" }, 8)).toEqual([]);
});

test("reopening a recording cannot play an unconfirmed imported, missing or foreign version", () => {
  const p = fixture("tr");
  saveReadings(p, [
    { ...phrase(0), original: 3 },
    { ...phrase(1), alternative: 3 },
    { ...phrase(2), original: 4 },
    { ...phrase(3), alternative: 99 },
    { ...phrase(4), alternative: 1 },
  ]);
  expect(readReadings(p, 9)).toEqual(
    [1, 3, 4].map((t) => ({ ...phrase(t), alternative: null, choice: null })),
  );
  expect(readingVersion(p, 3)).toBeUndefined();
  expect(readingVersion({ ...p, versions: fixture("another").versions }, 2)).toBeUndefined();
});

test("ignore damaged storage, oversize notes and out-of-bounds or duplicate loops", () => {
  const project = fixture("tr");
  saveReadings(project, [{ ...phrase(1), note: "a".repeat(300) }, phrase(1.0003), phrase(-1), phrase(7)]);
  const rows = readReadings(project, 9);
  expect(rows).toHaveLength(1);
  expect(rows[0]?.note.length).toBe(NOTE_LIMIT);
  const key = localStorage.key(0);
  if (!key) throw Error("missing reading");
  localStorage.setItem(key, "not json");
  expect(readReadings(project, 9)).toEqual([]);
});

test("delete one project or forget all comparisons on import/reset, preserving unrelated storage", () => {
  localStorage.setItem("other", "1");
  const a = fixture("x"),
    b = fixture("xy");
  saveReadings(a, [phrase(0)]);
  saveReadings(b, [phrase(1)]);
  clearReadings(a.id);
  expect(readReadings(a, 9)).toEqual([]);
  expect(readReadings(b, 9)).toEqual([phrase(1)]);
  clearReadings();
  expect(readReadings(b, 9)).toEqual([]);
  expect(localStorage.getItem("other")).toBe("1");
});

test("extra context follows one tempo beat in each metre and respects file ends", () => {
  for (const meter of ["4/4", "5/4", "6/8", "7/8", "9/8", "12/8"] as const) {
    const grid = gridOf(120, meter, 1.5);
    if (!grid) throw Error(meter);
    expect(withContext({ startS: 1.5, endS: 3.5 }, grid, meter, 6)).toEqual({ startS: 1, endS: 4 });
    expect(withContext({ startS: 0.1, endS: 5.7 }, grid, meter, 6)).toEqual({ startS: 0, endS: 6 });
  }
});
