import type { Exercise } from "@oak/api";
import { createRoot } from "react-dom/client";
import { AnswerReview } from "../checkpoint/AnswerReview.tsx";
import { reviewRows } from "../checkpoint/debrief.ts";
import { EarAfter } from "../ear-after.tsx";
import { type StepHost, StepHostContext } from "../frame.tsx";
import { familyTrial, NEUTRAL_PROFILE } from "../grading.ts";

export function mountIntervalReview(el: HTMLElement) {
  const fixtures = [5, 3].map((level, idx) => {
    const trial = familyTrial("fam.int.in-key", level, "i7", 16, NEUTRAL_PROFILE);
    const exercise: Exercise = {
      id: "pair-qa",
      kind: "identify",
      version: 1,
      prompt: "Which two degrees?",
      skills: [],
      role: "checkpoint",
      hints: null,
      tests: [],
      stimulus: { src: "generator", family: trial.family, level },
      answer: {
        ui: "degree-pad",
        set: ["1", "2", "3", "4", "5", "6", "7"],
        syllables: false,
        sequenceLen: 2,
      },
      correct: trial.expected,
      cue: trial.cue,
    };
    return { idx, exercise, trial, step: { title: level === 5 ? "Together" : "Ascending" } };
  });
  const rows = reviewRows(
    fixtures,
    [],
    fixtures.map(({ idx }) => ({
      idx,
      score: 0,
      skipped: false,
      response: { answer: { degrees: ["1", "1"] } },
      result: null,
    })),
    null,
  );
  const item = fixtures[0];
  if (!item) throw new Error("Missing QA trial");
  const host = {
    ...item,
    mode: "lesson",
    result: { status: "fail" },
    rung: 0,
    checking: false,
    env: { profile: NEUTRAL_PROFILE, key: item.trial.params.key, meter: "4/4" },
  } as unknown as StepHost;
  createRoot(el).render(
    <>
      <StepHostContext.Provider value={host}>
        <EarAfter ex={item.exercise} trial={item.trial} onHearTarget={() => {}} />
      </StepHostContext.Provider>
      <AnswerReview rows={rows} skillName={() => "Listening"} />
    </>,
  );
}
