import { expect, test } from "bun:test";
import type { LessonDef } from "@oak/content-kit";
import { evalHeadless } from "@oak/grader/testing";
import voices from "../../../content/core/U04/L01/lesson.ts";
import stacks from "../../../content/core/U05/L01/lesson.ts";
import quality from "../../../content/core/U05/L02/lesson.ts";
import outer from "../../../content/core/U05/L03/lesson.ts";
import home from "../../../content/core/U06/L02/lesson.ts";
import drums from "../../../content/core/U06/L05/lesson.ts";
import minor from "../../../content/core/U10/L03/lesson.ts";
import descent from "../../../content/core/U10/L07/lesson.ts";
import blues from "../../../content/core/U11/L05/lesson.ts";
import mode from "../../../content/core/U14/L01/lesson.ts";

function opening(lesson: LessonDef) {
  const step = lesson.steps[0];
  const ex = step?.exercise;
  if (!step?.ui.band || ex?.kind !== "listen") throw Error(lesson.id);
  return ex;
}

test("isolated comparisons play just the written voices, even when the solo comes first", async () => {
  for (const [lesson, index, tracks] of [
    [stacks, 1, ["chords"]],
    [quality, 1, ["chords"]],
    [outer, 1, ["chords"]],
    [home, 1, ["chords"]],
    [minor, 1, ["chords", "mel"]],
    [descent, 1, ["bass"]],
    [blues, 0, ["bass", "chords"]],
  ] as const) {
    const { items } = opening(lesson);
    expect(
      items.map((item) => !!item.withoutBand),
      lesson.id,
    ).toEqual([index === 0, index === 1]);
    const solo = items[index];
    if (!solo) throw Error(lesson.id);
    const { events } = await evalHeadless(solo.code, solo.bars);
    expect([...new Set(events.map((e) => e.track))].sort(), lesson.id).toEqual([...tracks]);
    if (lesson === minor) {
      // The cadence sets the key, then leaves the tune on its own.
      expect(events.every((e) => (e.onset < 1 ? e.track === "chords" : e.track === "mel"))).toBe(true);
    }
  }
});

test("an explicit drum part or a contrast of scales keeps the backing", () => {
  for (const lesson of [voices, drums, mode])
    expect(
      opening(lesson).items.some((item) => item.withoutBand),
      lesson.id,
    ).toBe(false);
  expect(opening(voices).prompt).toContain("over the Band");
});
