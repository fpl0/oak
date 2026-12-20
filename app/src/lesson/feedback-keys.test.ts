import { expect, test } from "bun:test";
import type { GradeResult } from "@oak/api";
import { partFeedback } from "./feedback.ts";

const failed = (id: string) =>
  ({
    status: "fail",
    diagnostics: [{ id, severity: "error", where: { slot: 2 }, params: { got: "D♯4", exp: "E4" } }],
  }) as GradeResult;

test("a computer shortcut mistaken for a note gets a local cue without giving away the answer", () => {
  const r = failed("kb.wrong-note");
  const fb = partFeedback({ state: "wrong" }, r, 1);
  expect(fb.state).toBe("wrong");
  if (fb.state !== "wrong") throw Error();
  expect(fb.message).toContain("shortcuts");
  expect(fb.message).not.toContain("E4");
  expect(partFeedback({ state: "wrong" }, r, 0)).toEqual({ state: "idle" });
  expect(partFeedback({ state: "idle" }, r, 1)).toEqual({ state: "idle" });
  expect(partFeedback({ state: "pending" }, r, 1)).toEqual({ state: "pending" });
});
test("distinguish a wrong octave from a wrong key, preserve other part marks", () => {
  const fb = partFeedback({ state: "wrong" }, failed("kb.octave"), 1);
  expect(fb.state === "wrong" && fb.message).toContain("octave");
  expect(partFeedback({ state: "wrong" }, failed("answer.wrong"), 1)).toEqual({ state: "wrong" });
});
