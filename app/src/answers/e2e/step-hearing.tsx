import "../../styles/app.css";
import type { IdentifyEx, Trial } from "@oak/api";
import { useState } from "react";
import { createRoot } from "react-dom/client";
import { EarAfter } from "../../lesson/ear-after.tsx";
import { type StepHost, StepHostContext } from "../../lesson/frame.tsx";
import { getOak } from "../../lib/oak.ts";
import { NEUTRAL_PROFILE } from "../env.tsx";

const trial: Trial = {
  family: "fam.pit.steps",
  category: "qa",
  seed: 1,
  level: 2,
  expected: {},
  code: "",
  preload: ["sine"],
  cps: 0.8,
  cue: { context: "none", click: false, countInBars: 0, replays: 2 },
  params: { mode: "choice", bars: 1, meter: "2/4" },
  events: [66, 64].map((midi, i) => ({
    id: String(i),
    locs: [],
    pitchSource: "note-str",
    onset: [i, 2],
    dur: [1, 2],
    midi,
    track: "mel",
    s: "sine",
    gain: 0.55,
  })),
};
const ex: IdentifyEx = {
  kind: "identify",
  id: "qa",
  version: 1,
  role: "practice",
  skills: [],
  hints: [{ text: "Listen." }, { text: "Listen again." }, { text: "Hear the pair." }, "auto"],
  tests: [],
  correct: {},
  prompt: "How far did it move?",
  stimulus: { src: "generator", family: trial.family, level: 2 },
  cue: trial.cue,
  answer: {
    ui: "choice",
    options: [
      { id: "x", label: "Narrow" },
      { id: "y", label: "Wide" },
    ],
  },
};

const wave = new URLSearchParams(location.search).has("wave");
const degree = new URLSearchParams(location.search).has("degree");
const single: Trial = {
  ...trial,
  family: "fam.deg.fet-major",
  params: {
    mode: "degree",
    bars: 1,
    meter: "4/4",
    key: { tonic: "C", mode: "major" },
    resolutionTargets: [],
  },
  preload: ["piano"],
  events: [
    {
      id: "single",
      locs: [],
      pitchSource: "note-str",
      onset: [0, 1],
      dur: [1, 1],
      midi: 64,
      track: "mel",
      s: "piano",
      gain: 0.8,
    },
  ],
};
const current = wave ? null : degree ? single : trial;
const question: IdentifyEx = wave
  ? {
      ...ex,
      prompt: "Which bass wave?",
      stimulus: {
        src: "code",
        code: 'setcpm(112/4)\ndrums: s("cp ~")\nbass: note("f3 c3").s("sawtooth")',
        bars: 1,
        showCode: false,
      },
      answer: { ui: "choice", options: ["sine", "square", "sawtooth"].map((id) => ({ id, label: id })) },
    }
  : degree
    ? {
        ...ex,
        prompt: "Which degree?",
        stimulus: { src: "generator", family: single.family, level: 2 },
        answer: { ui: "degree-pad", set: ["1", "2", "3", "4", "5"], sequenceLen: 1, syllables: false },
      }
    : ex;

function Example() {
  const [status, set] = useState("unchecked");
  const [count, heard] = useState(0);
  const host = {
    mode: status === "checkpoint" ? "checkpoint" : "lesson",
    env: { profile: NEUTRAL_PROFILE, meter: wave ? "4/4" : "2/4", key: { tonic: "C", mode: "major" } },
    checking: false,
    result: status === "unchecked" ? null : { status: status === "pass" ? "pass" : "fail" },
    rung: 0,
    trial: current,
    exercise: question,
  } as unknown as StepHost;
  return (
    <StepHostContext.Provider value={host}>
      {["unchecked", "fail", "pass", "checkpoint"].map((state) => (
        <button type="button" key={state} onClick={() => set(state)}>
          {state}
        </button>
      ))}
      <output data-testid="heard">{count}</output>
      <EarAfter
        ex={question}
        trial={current}
        value={wave ? ["sine"] : degree ? ["4"] : undefined}
        onHearTarget={() => heard((n) => n + 1)}
      />
    </StepHostContext.Provider>
  );
}

void getOak().then(() => createRoot(document.getElementById("root") as HTMLElement).render(<Example />));
