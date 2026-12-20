// Isolated listening controls. The examples below have no lesson, solution, grade or learner state.
import "../../styles/app.css";
import type { IdentifyEx, Trial } from "@oak/api";
import { useState } from "react";
import { createRoot } from "react-dom/client";
import { DictationTools } from "../../drills/DictationTools.tsx";
import { usePlanPlayer } from "../../drills/use-plan-player.ts";
import { ByEarPanel } from "../../lesson/byear.tsx";
import { type StepHost, StepHostContext } from "../../lesson/frame.tsx";
import { StimulusPlayer } from "../../lesson/inputs.tsx";
import type { ByEarEx } from "../../lesson/rules.ts";

const host = { mode: "lesson", env: { meter: "4/4" }, rung: 0, passed: false } as StepHost;
const stimulus = {
  src: "code",
  code: 'setcpm(120/4)\nmel: note("<a3 e4 d4>").s("sine")\nbass: note("<a2 g2 d2>").s("triangle")',
  bars: 3,
  showCode: false,
};
const tune = {
  kind: "dictation",
  id: "listen",
  stimulus,
  matcher: { m: "melody", track: "mel" },
  byEar: { rates: [1, 0.75, 0.5], accepts: "exact" },
} as ByEarEx;
const question = {
  kind: "identify",
  stimulus,
  cue: { context: "none", countInBars: 1, click: false, replays: 1 },
  answer: { ui: "choice" },
} as IdentifyEx;
const slow: IdentifyEx = {
  ...question,
  cue: { ...question.cue, countInBars: 0, replays: -1 },
  hints: [{ text: "Listen again.", replay: { rate: 0.5 } }, { text: "" }, { text: "" }, "auto"],
};
const broken = { ...question, stimulus: { ...stimulus, code: "note(" } } as IdentifyEx;

function DictationTrial() {
  const [heard, setHeard] = useState(0);
  const player = usePlanPlayer();
  const trial = {
    params: { answerBars: 2 },
    cue: { replays: 2 },
    cps: 0.5,
    events: [0, 1].map((i) => ({
      midi: 60 + i * 2,
      s: "sine",
      onset: [i, 1],
      dur: [1, 1],
      track: "mel",
      gain: 0.3,
    })),
  } as unknown as Trial;
  return (
    <>
      <DictationTools
        trial={trial}
        mine={[{ midi: 69, t: 0, dur: 0.5 }]}
        player={player}
        onSourceHeard={() => setHeard((n) => n + 1)}
      />
      <output id="heard">{heard}</output>
    </>
  );
}

createRoot(document.getElementById("root") as HTMLElement).render(
  <StepHostContext.Provider value={host}>
    <ByEarPanel ex={tune} />
    <DictationTrial />
    <div id="good">
      <StimulusPlayer ex={question} trial={null} runtime={{ tapStart: null, plays: 0 }} />
    </div>
    <div id="bad">
      <StimulusPlayer ex={broken} trial={null} runtime={{ tapStart: null, plays: 0 }} />
    </div>
    <StepHostContext.Provider value={{ ...host, rung: 3 }}>
      <div id="slow">
        <StimulusPlayer ex={slow} trial={null} runtime={{ tapStart: null, plays: 0 }} />
      </div>
    </StepHostContext.Provider>
  </StepHostContext.Provider>,
);
