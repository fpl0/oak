// Isolated keyboard exercises. The probe records requested pitches without persisting an attempt.
import "../../styles/app.css";
import type { Trial } from "@oak/api";
import { useState } from "react";
import { createRoot } from "react-dom/client";
import { KeyHighlight, TrialStaff, trialAbc } from "../../drills/TrialVisual.tsx";
import { lessonMdxComponents } from "../../lesson/mdx.tsx";
import { PitchKeyboard } from "../../listen/PitchKeyboard.tsx";
import { AnswerEnvProvider, appAudio } from "../env.tsx";
import { keyName } from "../normalize.ts";
import { KeyboardAnswer } from "../widgets/KeyboardPick.tsx";

const trial: Trial = {
  family: "fam.mel.sight",
  seed: 1,
  category: "qa",
  level: 1,
  expected: {},
  preload: [],
  code: "",
  cue: { context: "none", click: false, countInBars: 0, replays: -1 },
  cps: 0.5,
  events: [59, 60, 61, 60].map((midi, i) => ({
    id: String(i),
    locs: [],
    pitchSource: "note-str",
    onset: [i, 4],
    dur: [1, 4],
    midi,
    track: "mel",
    s: "sine",
    gain: 0.25,
  })),
  params: { mode: "sing", key: { tonic: "C", mode: "major" }, showStaff: true },
};

function Example() {
  const [picked, setPicked] = useState<number[]>([]);
  const [heard, setHeard] = useState<number[]>([]);
  const one = location.search === "?one";
  const Diagram = lessonMdxComponents.Keyboard;
  return (
    <main>
      <AnswerEnvProvider value={{ audio: { ...appAudio, playNote: (m) => setHeard((h) => h.concat(m)) } }}>
        <KeyboardAnswer
          spec={{ ui: "keyboard", mode: "sequence", range: one ? ["C4", "B4"] : ["Bb3", "C#5"] }}
          value={picked}
          feedback={{ state: "idle" }}
          label="Try the piano"
          idBase="keys"
          autoFocus
          onSubmit={() => {}}
          onChange={setPicked}
        />
      </AnswerEnvProvider>
      <output data-testid="heard">{heard.join(",")}</output>
      <KeyHighlight highlight={61} />
      <PitchKeyboard
        label="Another octave"
        low={58}
        name={keyName}
        play={() => {}}
        anchor={58}
        anchorLabel="Home"
        selectedNote={null}
      />
      {Diagram && <Diagram notes="Bb3 B3 C4 C#4" />}
      {Diagram && <Diagram scale="G major" degrees="1 2 3 4 5 6 7 8" />}
      {Diagram && <Diagram notes="C♯4 D♭4" scale="C major" degrees="3" />}
      <TrialStaff trial={trial} />
      <pre>{trialAbc(trial)}</pre>
    </main>
  );
}

createRoot(document.getElementById("root") as HTMLElement).render(<Example />);
