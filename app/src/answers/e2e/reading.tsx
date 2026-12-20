// Standalone generated-checkpoint inputs. No authored content, grade or learner data.
import "../../styles/app.css";
import type { IdentifyEx, SingEx, Trial } from "@oak/api";
import { createRegistry, DEFAULT_PROFILE, FAMILIES, generateTrial } from "@oak/drills";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";
import { createRoot } from "react-dom/client";
import { sungTrace } from "../../lesson/checkpoint/model.ts";
import { type StepHost, StepHostContext } from "../../lesson/frame.tsx";
import { initialInput, inputReady, PartInput } from "../../lesson/inputs.tsx";
import { SingRenderer } from "../../lesson/sing.tsx";
import type { ExerciseRendererProps } from "../../lesson/types.ts";
import { getOak } from "../../lib/oak.ts";
import { NEUTRAL_PROFILE } from "../env.tsx";

const sight = location.search !== "?echo";
const key = { tonic: "C", mode: "major" };
const notes = [71, 65];
const rest = location.search === "?rest";
const beats = location.search === "?triple" ? 3 : 4;
const startBeat = (index: number) => (rest ? index + 1 : (index * beats) / 2);
const duration = rest ? 1 : beats / 2;
const cue = {
  context: sight ? "tonic-chord" : "none",
  click: sight,
  countInBars: sight ? 1 : 0,
  replays: -1,
} as const;
const code = `setcpm(120/${beats})\nmel: note("${rest ? "~ b4 f4 ~" : "b4 f4"}").s("sine")`;
const trial: Trial = {
  family: sight ? "fam.mel.sight" : "fam.mel.echo",
  seed: 1,
  category: "qa",
  level: 1,
  expected: {},
  preload: ["sine"],
  code,
  cue,
  cps: 2 / beats,
  events: notes.map((midi, i) => ({
    id: String(i),
    locs: [],
    pitchSource: "note-str",
    onset: rest ? [i + 1, 4] : [i, 2],
    dur: rest ? [1, 4] : [1, 2],
    midi,
    track: "mel",
    s: "sine",
    gain: 0.25,
  })),
  params: {
    key,
    mode: "sing",
    bars: 1,
    bpm: 120,
    meter: `${beats}/4`,
    showStaff: sight,
    playFirst: !sight,
    singTargets: notes.map((midi, i) => ({ midi, on: startBeat(i) / 2, off: (startBeat(i) + duration) / 2 })),
  },
};
const ex = {
  id: "qa-voice",
  kind: "sing",
  mode: sight ? "sight" : "echo",
  prompt: "Sing the phrase.",
  cue,
  key,
  stimulus: { src: "code", bars: 1, code, showCode: false, showStaff: sight },
  target: { from: "stimulus" },
  showTrace: sungTrace(sight ? "sight" : "echo"),
  fallback: "skip",
  tol: { cents: "learner", octave: "global", driftCompCents: 30, minCoverage: 0.4, passHitRate: 0.8 },
} as SingEx;
const cadence = location.search === "?cadence";
const prompt: SingEx = cadence
  ? {
      ...ex,
      mode: "degree",
      cue: { ...cue, context: "cadence" },
      target: { from: "degrees", degrees: ["1"] },
    }
  : ex;
const host = {
  mode: cadence ? "lesson" : "checkpoint",
  env: {
    key,
    ownerId: "U03.CP",
    profile: NEUTRAL_PROFILE,
    meter: "4/4",
    bpm: cadence ? 80 : 120,
    unlocked: new Set(),
  },
  step: { ui: { panels: { staff: false } } },
  lesson: { id: "U03.CP" },
  voice: { quiet: false },
  trial: cadence ? null : trial,
  exercise: prompt,
} as unknown as StepHost;
const client = new QueryClient({ defaultOptions: { queries: { enabled: false } } });

function RenderedSong({ exercise, drawn }: { exercise: SingEx; drawn: Trial | null }) {
  const step = {
    ...host,
    mode: drawn ? "checkpoint" : "lesson",
    exercise,
    trial: drawn,
    checking: false,
    result: null,
    rung: 0,
    index: 0,
    total: 1,
    step: { ...host.step, id: "S1", kind: "sing", title: drawn ? "Listen and sing" : "Read a line" },
    setCheck() {},
    markDone() {},
    renderFooter: () => null,
  } as unknown as StepHost;
  return (
    <StepHostContext.Provider value={step}>
      <SingRenderer {...({ exercise } as ExerciseRendererProps)} />
    </StepHostContext.Provider>
  );
}

function Example({ exercise, drawn }: { exercise: SingEx | IdentifyEx; drawn: Trial | null }) {
  const [value, setValue] = useState<unknown>(() => initialInput(exercise, drawn));
  return (
    <div data-ready={inputReady(exercise, value, drawn)}>
      <PartInput
        ex={exercise}
        trial={drawn}
        value={value}
        onChange={setValue}
        wbId={exercise.id}
        feedback={{ state: "idle" }}
        disabled={false}
        onSubmit={() => {}}
        slot="answer"
        runtime={{ tapStart: null, plays: 0 }}
        result={null}
        rung={0}
      />
    </div>
  );
}

function GeneratedCall() {
  const [draw] = useState(() => {
    const id =
      location.search === "?resolve"
        ? "fam.deg.resolve"
        : location.search === "?repeat"
          ? "fam.mel.echo"
          : "fam.deg.sing";
    const family = createRegistry(FAMILIES, []).family(id);
    const categories = family.def.levels[0]?.categories ?? [];
    const category = categories[0];
    if (!category) throw new Error("Missing QA category");
    return generateTrial(
      family,
      { index: 0, family: id, level: 1, category, seed: 387 },
      DEFAULT_PROFILE,
      categories,
    ) as Trial;
  });
  const degrees = draw.expected.degrees;
  const exercise: SingEx = {
    ...ex,
    role: "checkpoint",
    mode: draw.params.singMode as SingEx["mode"],
    key: draw.params.key as NonNullable<SingEx["key"]>,
    cue: draw.cue,
    stimulus: { src: "code", code: draw.code, bars: Number(draw.params.bars), showCode: false },
    target: degrees?.length ? { from: "degrees", degrees } : { from: "stimulus" },
    showTrace: "live",
  };
  return <RenderedSong exercise={exercise} drawn={draw} />;
}

function Questions() {
  const silent: Trial = {
    ...trial,
    family: "fam.chd.spell",
    events: [],
    params: { prompt: "Spell a D minor triad." },
  };
  const song: Trial = {
    ...trial,
    family: "fam.frm.blues",
    cue: { ...cue, context: "none", click: false, countInBars: 0 },
    events: trial.events.map((event, i) => ({ ...event, onset: [i, 1] })),
    params: { mode: "choice", bars: 2, barCounter: true, markedBar: 2, prompt: "Which sound is in bar 2?" },
  };
  const progression: Trial = {
    ...song,
    family: "fam.har.progression",
    params: { prompt: "Write the numerals in G major.", key: { tonic: "G", mode: "major" }, bars: 2 },
  };
  const question = (t: Trial, answer: IdentifyEx["answer"]): IdentifyEx =>
    ({
      id: t.family,
      kind: "identify",
      prompt: "Answer the question below.",
      stimulus: { src: "generator", family: t.family, level: 1 },
      cue: t.cue,
      answer,
    }) as IdentifyEx;
  const spell = question(silent, { ui: "text", normalize: "free" });
  const marked = question(song, {
    ui: "choice",
    options: [
      { id: "x", label: "A" },
      { id: "y", label: "B" },
    ],
  });
  const numerals = question(progression, { ui: "rn-palette", slots: 2, allow: ["triads"] });
  const cp = { ...spell, id: "qa-checkpoint", prompt: "Already in the task." };
  return (
    <>
      <StepHostContext.Provider
        value={
          {
            ...host,
            mode: "lesson",
            exercise: { kind: "all", parts: [spell, marked] },
            trial: null,
            trials: [silent, song],
          } as StepHost
        }
      >
        <div id="questions">
          <Example exercise={spell} drawn={silent} />
          <Example exercise={marked} drawn={song} />
        </div>
      </StepHostContext.Provider>
      <StepHostContext.Provider value={{ ...host, mode: "lesson", exercise: numerals, trial: progression }}>
        <div id="progression">
          <Example exercise={numerals} drawn={progression} />
        </div>
      </StepHostContext.Provider>
      <StepHostContext.Provider value={{ ...host, exercise: cp, trial: silent }}>
        <div id="checkpoint">
          <Example exercise={cp} drawn={silent} />
        </div>
      </StepHostContext.Provider>
    </>
  );
}

void getOak().then(() =>
  createRoot(document.getElementById("root") as HTMLElement).render(
    <QueryClientProvider client={client}>
      <StepHostContext.Provider value={host}>
        {location.search === "?lesson" ? (
          <RenderedSong exercise={{ ...ex, showTrace: "after" }} drawn={null} />
        ) : location.search === "?questions" ? (
          <Questions />
        ) : ["?degree", "?resolve", "?repeat"].includes(location.search) ? (
          <GeneratedCall />
        ) : (
          <Example exercise={prompt} drawn={cadence ? null : trial} />
        )}
      </StepHostContext.Provider>
    </QueryClientProvider>,
  ),
);
