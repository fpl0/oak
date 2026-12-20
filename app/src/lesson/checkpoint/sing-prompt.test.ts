import { expect, test } from "bun:test";
import { sungPrompt, sungTrace } from "./model.ts";

test("sight reading delays the contour until the take is complete", () => {
  expect(sungTrace("sight")).toBe("after");
  expect(sungTrace("echo")).toBe("live");
  expect(sungTrace("degree")).toBe("live");
});

test("the one-note checkpoint describes the sound the learner hears", () => {
  const cue = sungPrompt("pitch");
  expect(cue).toMatch(/match.*note.*hear/i);
  expect(cue).not.toMatch(/shown|chords|staff/);
  expect(sungPrompt("bassline")).toMatch(/bass/i);
  expect(sungPrompt("echo")).toMatch(/listen/i);
  expect(sungPrompt("sight")).toMatch(/read/i);
  expect(sungPrompt("degree")).toMatch(/chords/i);
});

test("specific directions take precedence, including other singing tasks with pitch capture", () => {
  expect(sungPrompt("pitch", "Sing a step above.")).toBe("Sing a step above.");
});
