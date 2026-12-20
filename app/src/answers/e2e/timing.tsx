// Synthetic generated checkpoint items. Exercise real playback, capture and grading, without a learner.
import "../../styles/app.css";
import type { TapEx, Trial } from "@oak/api";
import { createRegistry, type DrillTrialResult, FAMILIES, gradeTrial } from "@oak/drills";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { AnswerReview } from "../../lesson/checkpoint/AnswerReview.tsx";
import { reviewRows, tapReview } from "../../lesson/checkpoint/debrief.ts";
import { familyResponse } from "../../lesson/checkpoint/model.ts";
import { type StepHost, StepHostContext } from "../../lesson/frame.tsx";
import { initialInput, inputResponse, PartInput } from "../../lesson/inputs.tsx";
import { getOak } from "../../lib/oak.ts";
import { NEUTRAL_PROFILE } from "../env.tsx";

const query = new URLSearchParams(location.search);
const mode = query.has("pulse") ? "pulse" : query.has("echo") ? "echo" : "read";
const bpm = Number(query.get("bpm")) || 77;
const bars = mode === "pulse" ? 4 : 1;
const beat = 60 / bpm;
const cue = { context: "none", click: mode !== "pulse", countInBars: 1, replays: 0 } as const;
const notes = mode === "pulse" ? Array.from({ length: 16 }, (_, i) => 4 * i) : [0, 1, 2, 6, 10, 12];
const responseAt = mode === "echo" ? 4 * beat : 0;
const trial: Trial = {
  family: `fam.rhy.${mode}`,
  seed: 1,
  category: "qa",
  level: 4,
  expected: {},
  preload: ["hh"],
  code: "",
  cue,
  cps: bpm / 240,
  events: notes.map((on, i) => ({
    id: String(i),
    locs: [],
    pitchSource: "none",
    onset: [on, 16],
    dur: [1, 16],
    midi: null,
    track: "perc",
    s: "hh",
    gain: 0.8,
  })),
  params: {
    mode: "tap",
    bars,
    bpm,
    levels: 6,
    meter: "4/4",
    responseAt,
    showStaff: mode === "read",
    playFirst: mode !== "read",
    tapTargets: notes.filter((n) => mode !== "pulse" || n >= 16).map((n) => (n * beat) / 4),
  },
};
const exercise = {
  id: "qa-tap",
  kind: "tap",
  mode: mode === "pulse" ? "along" : mode,
  prompt: "Tap the rhythm.",
  cue,
  bars,
  stimulus: { src: "generator", family: trial.family, level: trial.level, seed: 1 },
  target: "beat",
  tol: { windowMs: "auto", tempo: "locked", forgiveOffset: true, passF1: 0.8, passTiming: 0.7 },
} as TapEx;
const host = {
  mode: "checkpoint",
  env: {
    key: { tonic: "C", mode: "major" },
    ownerId: "U01.CP",
    profile: NEUTRAL_PROFILE,
    meter: "4/4",
    bpm: 120,
    unlocked: new Set(),
  },
  step: { ui: { panels: { staff: false } } },
  lesson: { id: "U01.CP" },
  voice: { quiet: false },
  trial,
  exercise,
} as unknown as StepHost;
const client = new QueryClient({ defaultOptions: { queries: { enabled: false } } });
const family = createRegistry(FAMILIES, []).family(trial.family);

function Example() {
  const [value, setValue] = useState<unknown>(() => initialInput(exercise, trial));
  const runtime = useRef({ tapStart: null, plays: 0 });
  const response = inputResponse(exercise, value, runtime.current, trial);
  const answer = familyResponse(response, 0, 1, responseAt, trial.expected, trial);
  const result: DrillTrialResult = gradeTrial(family, trial, answer, NEUTRAL_PROFILE);
  const timing = tapReview(trial, result);
  const rows =
    timing && answer.taps?.length
      ? reviewRows(
          [{ idx: 0, trial, exercise, step: { title: "Test" } }],
          [],
          [{ idx: 0, skipped: false, score: result.credit, result: null, response, tapReview: timing }],
          null,
        )
      : [];
  return (
    <>
      <PartInput
        ex={exercise}
        trial={trial}
        value={value}
        onChange={setValue}
        wbId={exercise.id}
        feedback={{ state: "idle" }}
        disabled={false}
        onSubmit={() => {}}
        slot="answer"
        runtime={runtime.current}
        result={null}
        rung={0}
      />
      <output>
        {JSON.stringify({ taps: answer.taps, credit: result.credit, stats: result.tapStats?.[0] })}
      </output>
      <AnswerReview rows={rows} skillName={() => "Timing"} />
    </>
  );
}

void getOak().then(() =>
  createRoot(document.getElementById("root") as HTMLElement).render(
    <QueryClientProvider client={client}>
      <StepHostContext.Provider value={host}>
        <Example />
      </StepHostContext.Provider>
    </QueryClientProvider>,
  ),
);
