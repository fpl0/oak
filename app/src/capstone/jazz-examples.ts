import { HEAD_BARS, JC3_CHANGES_A } from "../../../content/lib/jazz-head.ts";

// The melody in Reading a Standard has different chords in bars 5–8.
// Play it alone, then let the learner sing a fresh idea over this project's A.
export const jazzExamples = [
  {
    id: "model",
    name: "Hear Oak’s tune",
    code: `mel: note("<${HEAD_BARS.join(" ")}>").swingBy(1/3, 4).s("vibes")`,
  },
  {
    id: "changes",
    name: "Chords alone",
    code: `chords: chord("${JC3_CHANGES_A}").voicing().s("rhodes").gain(.42)`,
  },
].map((x) => ({ ...x, code: `setcpm(160/4)\n${x.code}`, meter: "4/4" as const, bpm: 160, bars: 8 }));
