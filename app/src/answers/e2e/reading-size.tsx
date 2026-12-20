import "../../styles/app.css";
import type { Trial } from "@oak/api";
import { createRoot } from "react-dom/client";
import { TrialStaff } from "../../drills/TrialVisual.tsx";

const rhythm = location.search === "?rhythm";
const lead = location.search === "?lead";
const bars = lead ? 4 : 2;
const beats = rhythm ? 8 : 3;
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
  params: {
    showStaff: true,
    bars,
    mode: rhythm ? "tap" : "choice",
    meter: rhythm ? "4/4" : "3/4",
    ...(lead && { leadSheet: ["C", "Am", "F", "G"] }),
    staff: { clef: "treble" },
  },
  events: Array.from({ length: bars * beats }, (_, i) => ({
    id: String(i),
    locs: [],
    pitchSource: "note-str" as const,
    onset: [i, beats] as [number, number],
    dur: [1, beats] as [number, number],
    midi: [60, 64, 67, 66, 65, 72][i % 6] ?? 60,
    track: "mel",
    s: "sine",
    gain: 0.5,
  })),
};
createRoot(document.getElementById("root") as HTMLElement).render(
  <main className="mx-auto flex w-full max-w-[720px] flex-col items-center justify-center gap-3 p-5 text-center">
    <TrialStaff trial={trial} />
  </main>,
);
