import type { Exercise } from "@oak/api";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";
import { createRoot } from "react-dom/client";
import { AnswerReview } from "../checkpoint/AnswerReview.tsx";
import { reviewRows } from "../checkpoint/debrief.ts";
import { type StepHost, StepHostContext } from "../frame.tsx";
import { familyTrial, NEUTRAL_PROFILE } from "../grading.ts";
import { PartInput } from "../inputs.tsx";

const exercise = {
  id: "score-qa",
  kind: "fact",
  version: 1,
  prompt: "Read both parts and listen.",
  skills: [],
  role: "checkpoint",
  hints: null,
  tests: [],
  answer: {
    ui: "choice",
    layout: "audio-cards",
    options: [
      {
        id: "a",
        label: "A",
        audio: 'setcpm(96/4)\nmel: note("<[d4 b4 c5] [a4 e5]>").s("piano")',
        audioBars: 2,
        thumb: "staff",
      },
      {
        id: "b",
        label: "B",
        audio: 'setcpm(96/4)\nmel: note("<[g4 f4] [f4 g4 a4 b4]>").s("piano")',
        audioBars: 2,
        thumb: "staff",
      },
    ],
  },
  correct: { choice: ["a"] },
  spelling: "strict",
  order: "set",
} satisfies Exercise;
const host = {
  step: { title: "Two parts", ui: { panels: { staff: false } } },
  exercise,
  trial: null,
  rung: 0,
  mode: "checkpoint",
  voice: { quiet: false, labels: null },
  env: {
    key: { tonic: "C", mode: "major" },
    meter: "4/4",
    profile: NEUTRAL_PROFILE,
    bpm: 96,
    ownerId: "U03.CP",
  },
} as unknown as StepHost;

function Example() {
  const [picked, pick] = useState<unknown>([]);
  const [review, finish] = useState(false);
  if (review) {
    const trial = familyTrial("fam.deg.fet-major", 4, "deg.7", 431, NEUTRAL_PROFILE);
    const listen: Exercise = {
      ...exercise,
      id: "degree-qa",
      prompt: "Listen for the degree.",
      answer: { ui: "degree-pad", set: ["1", "2", "3", "4", "5", "6", "7"], syllables: false },
      correct: trial.expected,
    };
    const rows = reviewRows(
      [
        { idx: 0, exercise, step: host.step, trial: null },
        { idx: 1, exercise: listen, step: { title: "Degree comparison" }, trial },
      ],
      [],
      [
        {
          idx: 0,
          score: 0,
          skipped: false,
          response: { answer: { choice: picked as string[] } },
          result: null,
        },
        { idx: 1, score: 0, skipped: false, response: { answer: { degrees: ["2"] } }, result: null },
      ],
      null,
    );
    return <AnswerReview rows={rows} skillName={() => "Listening"} />;
  }
  return (
    <StepHostContext.Provider value={host}>
      <PartInput
        ex={exercise}
        value={picked}
        onChange={pick}
        slot="answer"
        wbId="qa"
        feedback={{ state: "idle" }}
        result={null}
        rung={0}
        disabled={false}
        onSubmit={() => finish(true)}
        trial={null}
        runtime={{ plays: 0, tapStart: null }}
      />
    </StepHostContext.Provider>
  );
}

export function mountScores(el: HTMLElement) {
  createRoot(el).render(
    <QueryClientProvider client={new QueryClient()}>
      <Example />
    </QueryClientProvider>,
  );
}
