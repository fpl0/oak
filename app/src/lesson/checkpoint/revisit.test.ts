import { expect, test } from "bun:test";
import type { Exercise, GradeResult } from "@oak/api";
import { reviewRows } from "./debrief.ts";
import { checkpointPercent, type ItemRecord, reviewTitle } from "./model.ts";

test("review counts unanswered items even when the learner used the rail without explicitly skipping", () => {
  expect(reviewTitle([{ skipped: false }], 3)).toBe("1 of 3 items answered, 2 not answered");
  expect(reviewTitle([{ skipped: false }, { skipped: true }], 3)).toBe(
    "1 of 3 items answered, 1 skipped, 1 not answered",
  );
  expect(reviewTitle([{ skipped: false }], 1)).toBe("1 item answered");
});

test("a near-perfect failed check stays open for review and never displays full marks", () => {
  const exercise = { prompt: "Play the pulse.", kind: "code-make" } as Exercise;
  const item = { idx: 0, step: { title: "Pulse" }, exercise, trial: null };
  const score = 0.999;
  const record: ItemRecord = {
    idx: 0,
    score,
    skipped: false,
    response: { code: 's("rim")' },
    result: { status: "fail", score, diagnostics: [] } as unknown as GradeResult,
  };
  expect(checkpointPercent(score)).toBe("just under 100%");
  expect(reviewRows([item], [], [record], null)[0]).toMatchObject({ revisit: true, mark: "just under 100%" });
  const blocked = { ...record, score: 1 };
  expect(reviewRows([item], [], [blocked], null)[0]).toMatchObject({
    revisit: true,
    mark: "Needs another look",
  });
});
