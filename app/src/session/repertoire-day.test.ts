import { expect, test } from "bun:test";
import type { LadderSong } from "@oak/api";
import { currentSong, ladderCoda, songLine } from "./gym-day.ts";

const folk: LadderSong = {
  songId: "study.towpath",
  title: "Towpath",
  year: 2026,
  level: 5,
  status: "open",
  lockedReason: null,
  passedPhrases: [],
  passedStages: [],
  phrases: [
    [1, 4],
    [5, 8],
  ],
};
const started: LadderSong = { ...folk, title: "Ferry Light", songId: "study.ferry-light", started: true };
const locked: LadderSong = {
  ...folk,
  title: "Under review",
  songId: "song.review",
  status: "locked",
  lockedReason: "Being checked",
};
const done: LadderSong = { ...folk, status: "done", passedPhrases: [1, 2], clearedPhrases: [1, 2] };

test("a draft resumes before a fresh study, and checked work before a draft", () => {
  expect(currentSong([locked, folk, started], 5)).toEqual(started);
  const guided = { ...folk, clearedPhrases: [1], started: true };
  expect(currentSong([started, guided], 5)).toEqual(guided);
  expect(songLine(guided)).toContain("guided practice");
  expect(songLine(guided)).toContain("phrase 2 of 2");
  expect(songLine(guided)).not.toContain("passed");
});

test("replay follows new work and never chooses pending scores", () => {
  expect(currentSong([done, locked, started], 5)).toEqual(started);
  expect(currentSong([locked, done], 5)).toEqual(done);
  expect(songLine(done)).toContain("practise again");
  expect(currentSong([locked], 5)).toBeNull();
  expect(currentSong([done], 6)).toBeNull();
});

test("a shown stage opens the next task and preserves independent marks", () => {
  const blues: LadderSong = {
    ...folk,
    level: 6,
    clearedStages: ["bass", "changes"],
    passedStages: ["bass"],
    clearedPhrases: [1],
    phrases: [
      [1, 4],
      [5, 8],
      [9, 12],
    ],
  };
  expect(songLine(blues)).toContain("guided practice");
  expect(songLine(blues)).toContain("the melody, line 2 of 3 next");
  const swing: LadderSong = {
    ...folk,
    level: 8,
    clearedStages: ["form"],
    phrases: [
      [1, 8],
      [9, 16],
      [17, 24],
      [25, 32],
    ],
    clearedPhrases: [1, 3],
  };
  expect(songLine(swing)).toContain("the bass, section 2 of 4 next");
  expect(songLine(swing)).not.toContain("passed");
  expect(songLine({ ...swing, clearedStages: ["form", "bass", "changes", "melody"] })).toContain(
    "guided practice complete",
  );
});

test("Coda keeps assisted scores apart from single-check passes and shows stage-specific marks", () => {
  const day = "2026-12-15";
  const today = (level: 1 | 3 | 5 | 6 | 8, scores: [number, boolean][]) =>
    ladderCoda(
      {
        level,
        realism: 0,
        levelUp: null,
        gradedPasses: {},
        history: scores.map(([score, passed]) => ({ day, level, score, passed, realism: 0, gymId: null })),
      },
      day,
    )?.today;
  expect(today(1, [[1, false]])?.line).toContain("in practice");
  expect(
    today(1, [
      [1, false],
      [0.88, true],
    ])?.line,
  ).toContain("88%, a graded pass");
  expect(today(3, [[0.9, true]])?.line).toContain("passed a check");
  expect(today(5, [[0.65, false]])?.line).toContain("Each phrase needs 85%");
  expect(today(6, [[0.7, false]])?.line).toContain("90% on bass");
  expect(today(8, [[0.7, false]])?.line).toContain("90% on bass and melody");
  expect(today(8, [[1, true]])?.line).not.toContain("a graded pass");
});
