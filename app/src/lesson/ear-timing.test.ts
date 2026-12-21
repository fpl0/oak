import { expect, test } from "bun:test";
import type { LessonDef } from "@oak/api";
import pitch from "../../../content/core/U02/L03/lesson.ts";
import long from "../../../content/core/U09/L03/lesson.ts";
import longest from "../../../content/core/U11/L05/lesson.ts";
import shortForm from "../../../content/core/U11/L06/lesson.ts";
import { earTiming, listeningSeconds } from "./ear-timing.ts";
import { NEUTRAL_PROFILE } from "./grading.ts";

function measured(def: LessonDef) {
  const step = def.steps.find((s) => s.earTrials);
  if (!step?.earTrials) throw new Error("Missing listening set");
  return listeningSeconds(def, step, NEUTRAL_PROFILE, new Set());
}

test("the estimate covers complete planned listens at the normal rate", () => {
  expect(measured(long)).toBeCloseTo(138.4, 0);
  // U09.L03 S6 stays scoped to its AABA/verse-chorus task even when U07's shorter form lessons are completed.
  const s6 = long.steps.find((s) => s.earTrials);
  expect(
    s6 ? listeningSeconds(long, s6, NEUTRAL_PROFILE, new Set(["U07.L06", "U07.L07", "U07.L08"])) : null,
  ).toBeCloseTo(138.4, 0);
  expect(measured(longest)).toBeCloseTo(162.8, 0);
  expect(measured(shortForm)).toBeCloseTo(66.9, 0);
  expect(measured(pitch)).toBeLessThan(60);
});

test("timing is coarse, proportional on resume and never gives the final question's duration", () => {
  expect(earTiming(null, 6, 0)).toBeNull();
  expect(earTiming(Number.NaN, 6, 0)).toBeNull();
  expect(earTiming(60, 6, 0)).toBeNull();
  expect(earTiming(162.8, 6, 0)).toMatchObject({
    halfway: false,
    label: "About 2½ min of audio total (one play each).",
  });
  expect(earTiming(162.8, 6, 3)).toMatchObject({
    halfway: true,
    label: "About 1½ min of audio left (one play each).",
  });
  expect(earTiming(162.8, 6, 4)?.halfway).toBe(false);
  expect(earTiming(66.9, 6, 3)?.label).toBe("About 30 sec of audio left (one play each).");
  for (const answered of [5, 6, 7]) expect(earTiming(162.8, 6, answered)).toBeNull();
});
