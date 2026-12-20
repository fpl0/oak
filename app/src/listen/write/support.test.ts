import { expect, test } from "bun:test";
import { WRITING_SUPPORTS } from "@oak/api";
import { nextListen, revisionHelp, supportSummary } from "./support.ts";

test("empty, earlier and assisted attempts have distinct descriptions", () => {
  expect(supportSummary()).toBeNull();
  expect(nextListen()).toBeNull();
  expect(supportSummary([])).toContain("Full mix at the original speed");
  for (const support of WRITING_SUPPORTS) {
    expect(supportSummary([support])).toBeTruthy();
    expect(supportSummary([support])).not.toContain("without");
    expect(nextListen([support])).toBeTruthy();
  }
  expect(supportSummary(["bar", "solo", "correction"])).toBe("Solo · One bar at a time · Correction");
  expect(nextListen(["bar", "solo"])).toContain("full mix");
  expect(nextListen(["slow", "bar"])).toContain("original speed");
  expect(nextListen(["example", "solo"])).toContain("first beat");
});

test("first play distinguishes help hearing the target from correcting a draft", () => {
  expect(revisionHelp(undefined, ["keys"])).toBeNull();
  expect(revisionHelp(["example"], ["keys"])).toBeNull();
  expect(revisionHelp([], ["bar", "correction"])).toBe(
    "First draft · No listening aids recorded\nAdded before matching · One bar at a time · Correction",
  );
  expect(revisionHelp(["keys"], ["keys"])).toBe("First draft · Reference keys");
});
