import "../../styles/app.css";
import type { StaffReadEx, Trial } from "@oak/api";
import { useState } from "react";
import { createRoot } from "react-dom/client";
import { type StepHost, StepHostContext } from "../../lesson/frame.tsx";
import { StimulusView } from "../../lesson/inputs.tsx";
import { LeadSheetView } from "../../lesson/lead-sheet.tsx";
import { CodeMusic } from "../../lesson/music.tsx";

const source = 'setcpm(96/4)\nmel: note("e4 f#4 f4 ~").s("sine")';
const staff: StaffReadEx = {
  id: "qa",
  version: 1,
  kind: "staff-read",
  role: "practice",
  prompt: "Read this score.",
  skills: [],
  hints: [{ text: "Look." }, { text: "Count." }, { text: "Follow the spaces." }, "auto"],
  tests: [],
  bars: 1,
  source,
  answer: { ui: "keyboard", mode: "sequence", range: ["C3", "C5"] },
};
const trial: Trial = {
  family: "fam.not.read",
  category: "qa",
  seed: 1,
  level: 1,
  expected: {},
  code: "",
  preload: [],
  cps: 0.4,
  cue: { context: "none", click: false, countInBars: 0, replays: 0 },
  params: { mode: "choice", showStaff: true, staff: { clef: "bass" }, meter: "4/4" },
  events: [43, 45].map((midi, i) => ({
    id: String(i),
    locs: [],
    pitchSource: "note-str",
    onset: [i, 4],
    dur: [1, 4],
    midi,
    track: "mel",
    s: "sine",
    gain: 0.55,
  })),
};
function Example() {
  const [mode, setMode] = useState("active");
  const host = {
    mode: mode === "checkpoint" ? "checkpoint" : "lesson",
    env: { meter: "4/4", key: { tonic: "C", mode: "major" } },
    step: { ui: { staffLabels: mode === "teaching" ? "degree+solfege" : "note" } },
    exercise: staff,
    passed: true,
    review: true,
    rung: 0,
    result: mode === "pass" || mode === "fail" ? { status: mode } : null,
    trial: mode === "generated" ? trial : null,
  } as unknown as StepHost;
  return (
    <StepHostContext.Provider value={host}>
      {["active", "fail", "pass", "teaching", "checkpoint", "generated", "lead"].map((state) => (
        <button type="button" key={state} onClick={() => setMode(state)}>
          {state}
        </button>
      ))}
      {mode === "teaching" ? (
        <CodeMusic code={source} view="staff" label="Example" bars={1} />
      ) : mode === "lead" ? (
        <LeadSheetView
          spec={{
            code: source,
            bars: 1,
            spec: { melody: "mel", chords: { chart: [{ bar: 1, beat: 1, symbol: "C" }] } },
          }}
        />
      ) : (
        <StimulusView ex={staff} />
      )}
    </StepHostContext.Provider>
  );
}
createRoot(document.getElementById("root") as HTMLElement).render(<Example />);
