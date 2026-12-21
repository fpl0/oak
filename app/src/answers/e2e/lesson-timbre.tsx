// Two synthetic authored questions, mounted inside a live shell so its global Stop all audio works.
import type { IdentifyEx } from "@oak/api";
import { DEFAULT_PROFILE } from "@oak/drills";
import { useState } from "react";
import { createRoot } from "react-dom/client";
import { EarAfter } from "../../lesson/ear-after.tsx";
import { type StepHost, StepHostContext } from "../../lesson/frame.tsx";
import { StimulusPlayer } from "../../lesson/inputs.tsx";
import { PassiveListenRenderer } from "../../lesson/passive.tsx";
import { getOak } from "../../lib/oak.ts";

const host = { mode: "lesson", env: { meter: "4/4" }, rung: 0, passed: false } as StepHost;
const sounds = [
  'setcpm(100)\nmel: note("eb4").s("piano")',
  'setcpm(60)\nmel: note("a4").s("sawtooth").gain(.25)',
  'setcpm(40)\nmel: note("f4 a4 c5 a4 f4 a4 c5 a4").s("piano")',
];
function Review() {
  const [heard, setHeard] = useState(0);
  const ex = {
    kind: "identify",
    stimulus: {
      src: "code",
      code: 'setcpm(100)\nmel: note("eb4").s("piano")\nbass: note("c3").s("sine")',
      bars: 1,
      showCode: false,
    },
    cue: { context: "none", countInBars: 0, click: false, replays: 2 },
    answer: { ui: "choice" },
  } as IdentifyEx;
  return (
    <StepHostContext.Provider
      value={{ ...host, rung: 4, env: { ...host.env, key: { tonic: "C", mode: "major" } } }}
    >
      <EarAfter ex={ex} trial={null} onHearTarget={() => setHeard((n) => n + 1)} />
      <output data-testid="heard-review">{heard}</output>
    </StepHostContext.Provider>
  );
}
function Questions() {
  const [i, setI] = useState(0);
  const [block, setBlock] = useState(false);
  if (block) {
    const stream = {
      ...host,
      lesson: { id: "QA" },
      step: { id: "QA-1", kind: "listen", title: "Test stream" },
      index: 0,
      total: 1,
      seriesNo: 0,
      env: { ...host.env, profile: DEFAULT_PROFILE },
      exercise: {
        kind: "listen",
        items: [],
        passive: { family: "fam.pit.steps", level: 1, items: 3, reveal: "after", gapBeats: 1 },
      },
      renderFooter: () => null,
      markDone() {},
    } as unknown as StepHost;
    return (
      <StepHostContext.Provider value={stream}>
        <PassiveListenRenderer />
      </StepHostContext.Provider>
    );
  }
  const ex = {
    kind: "identify",
    stimulus: { src: "code", code: sounds[i], bars: 1, showCode: false },
    cue: { context: "none", countInBars: 0, click: false, replays: 2 },
    answer: { ui: "choice" },
  } as IdentifyEx;
  return (
    <StepHostContext.Provider value={host}>
      <StimulusPlayer key={i} ex={ex} trial={null} runtime={{ tapStart: null, plays: 0 }} />
      <Review />
      <button type="button" onClick={() => setI((n) => (n + 1) % sounds.length)}>
        Next example
      </button>
      <button type="button" onClick={() => setBlock(true)}>
        Use listening block
      </button>
    </StepHostContext.Provider>
  );
}

export async function mount() {
  const oak = await getOak();
  await oak.preload({ sounds: [{ s: "piano", notes: [63] }, { s: "sawtooth" }] });
  const container = document.createElement("section");
  document.body.prepend(container);
  createRoot(container).render(<Questions />);
}
