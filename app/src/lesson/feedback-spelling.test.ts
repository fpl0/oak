import { expect, test } from "bun:test";
import type { Diagnostic, GradeResult } from "@oak/api";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { FeedbackPanel } from "../workbench/FeedbackPanel.tsx";
import { HighlightBus } from "../workbench/highlight-bus.ts";
import { summaryOf, viewFor } from "./feedback.ts";

const samePitch: Diagnostic = {
  id: "spell.enharmonic",
  dim: "spelling",
  severity: "error",
  where: { bar: 2, slot: 7 },
  params: { got: "gb5", exp: "F#", letter: "F", context: "G major" },
};

function verdict(...diagnostics: Diagnostic[]) {
  const result: GradeResult = {
    dims: { constraints: { score: 0, n: 1, weight: 1 } },
    status: "fail",
    exerciseId: "qa/spelling",
    exerciseVersion: 1,
    attemptNo: 1,
    firstAttempt: true,
    mode: "lesson",
    score: 0.5,
    adjustedScore: 0.5,
    constraints: [],
    diagnostics,
    messages: [],
    assist: { rung: 0, tutorHints: 0, extraReplays: 0, revealed: false },
  };
  const view = viewFor(result, 0, false, () => "hidden answer");
  const panel = renderToStaticMarkup(
    createElement(FeedbackPanel, { result, rung: 0, bus: new HighlightBus() }),
  );
  return { view, panel, summary: summaryOf(view, result) };
}

test("a scale spelling slip gives the same actionable cue in both verdicts without revealing a letter", () => {
  const { view, panel, summary } = verdict(samePitch);
  expect(view.issues[0]?.id).toBeUndefined();
  expect(summary).toMatch(/pitch.*match.*each letter once/i);
  expect(panel).toContain(summary);
  expect(panel).not.toMatch(/F#|\bF\b|gb5|hidden answer|note differs/);
});

test("a wrong pitch alongside an enharmonic slip still calls for a pitch correction", () => {
  const { summary, panel } = verdict(samePitch, { ...samePitch, id: "spell.wrong" });
  expect(summary).not.toMatch(/pitch.*match/i);
  expect(panel).not.toMatch(/pitch.*match/i);
});

test("ordinary spelling facts do not assume a scale", () => {
  const { summary } = verdict({ ...samePitch, params: { exp: "Eb", got: "D#" } });
  expect(summary).toMatch(/pitch.*match.*spell/i);
  expect(summary).not.toMatch(/each letter/);
});
