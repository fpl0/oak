import { afterAll, afterEach, beforeEach, expect, mock, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import type { LessonDef, SingEx, StepDef } from "@oak/api";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

if (!GlobalRegistrator.isRegistered) GlobalRegistrator.register();
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

mock.module(
  `${new URL("../../../packages/audio/src/worklets/pitch.worklet.ts", import.meta.url).pathname}?worker&url`,
  () => ({ default: "/pitch.worklet.js" }),
);
mock.module(new URL("../lib/grader-client.ts", import.meta.url).pathname, () => ({
  graderHost: async () => ({}),
  analyzeCode: async () => ({}),
  gradeInBrowser: async () => ({}),
  lintInBrowser: async () => ({ ok: true, locked: [], diagnostics: [] }),
  disposeGraderHost: async () => {},
}));
mock.module(new URL("../lib/oak.ts", import.meta.url).pathname, () => ({
  getOak: async () => ({ unlock: async () => true }),
  peekOak: () => null,
  onAudioStop: () => () => {},
  stopAllAudio: () => {},
}));
mock.module(new URL("../lib/content.ts", import.meta.url).pathname, () => ({
  useContent: () => ({ data: null }),
}));
const realCuePlan = await import("./cue-plan.ts");
let finishCue: (() => void) | null = null;
mock.module(new URL("./audio.ts", import.meta.url).pathname, () => ({
  playStimulus: async () => ({ done: Promise.resolve(), stop: () => {} }),
  playPlan: async () => ({ done: Promise.resolve(), stop: () => {} }),
  playLead: async () => ({ done: Promise.resolve(), stop: () => {} }),
  stimulusTracks: () => [],
  useExamplePlayer: () => ({ playing: false, play: () => {}, stop: () => {} }),
}));
mock.module(new URL("./cue-plan.ts", import.meta.url).pathname, () => ({
  ...realCuePlan,
  awaitVoiceCue: async (_p: unknown, signal: AbortSignal) =>
    new Promise<void>((resolve) => {
      const done = () => resolve();
      finishCue = done;
      signal.addEventListener("abort", done, { once: true });
    }),
}));
mock.module(new URL("../lib/workbench-services.ts", import.meta.url).pathname, () => ({
  appWorkbenchServices: async () => ({}),
}));

const { act } = await import("react");
const { createRoot } = await import("react-dom/client");
const { KeymapProvider } = await import("../ui/keys/KeymapProvider.tsx");
const { StepHostContext } = await import("./frame.tsx");
const { SingRenderer } = await import("./sing.tsx");

import type { StepHost } from "./frame.tsx";

const lesson: LessonDef = {
  id: "U03.L01",
  version: 1,
  title: "Sing",
  unit: "U03",
  key: "C major",
  meter: "4/4",
  bpm: 100,
  steps: [],
} as unknown as LessonDef;

const singEx: SingEx = {
  id: "ex.sing.1",
  version: 1,
  kind: "sing",
  mode: "pitch",
  prompt: "Sing 1 3 5",
  stimulus: { src: "none" },
  target: { from: "degrees", degrees: ["1", "3", "5"] },
  cue: { context: "tonic", countInBars: 0 },
  fallback: "inner",
  hints: null,
} as unknown as SingEx;

function makeHost(
  stepId = "S1",
  seriesNo = 0,
  opts: { quiet?: boolean; exercise?: SingEx; markDone?: () => void } = {},
): StepHost {
  const ex = opts.exercise ?? singEx;
  const step: StepDef = {
    id: stepId,
    kind: "practice",
    title: "Sing",
    graded: true,
    ui: { panels: { roll: false, staff: false } },
    exercise: ex,
  } as unknown as StepDef;
  return {
    mode: "lesson",
    lesson,
    step,
    exercise: ex,
    index: 0,
    total: 1,
    params: {},
    seriesNo,
    state: null,
    result: null,
    rung: 0,
    passed: false,
    locked: false,
    retake: 0,
    checking: false,
    onEarStart: false,
    savedAnswer: undefined,
    code: null,
    tutorAssisted: false,
    setCode: () => {},
    trial: null,
    trials: [],
    env: {
      key: { tonic: "C", mode: "major" },
      meter: "4/4",
      bpm: 100,
      profile: {
        rangeLow: 48,
        rangeHigh: 72,
        comfLow: 52,
        comfHigh: 67,
        tapLatencyMs: 0,
        tapJitterMs: 10,
        singLatencyMs: 0,
        singTolCents: 70,
        singTolMode: "auto",
        noiseFloorDb: -60,
        outputKind: "unknown",
        inputKind: "builtin",
        quiet: false,
      },
      lenses: {
        degrees: false,
        solfege: false,
        noteNames: false,
        chordSymbols: true,
        romanNumerals: true,
      },
    },
    voice: { quiet: opts.quiet ?? false, labels: null },
    workbench: {} as StepHost["workbench"],
    markDone: opts.markDone ?? (() => {}),
    setCheck: () => {},
    prose: null,
    banner: null,
    renderFooter: (actions: unknown, tip?: string) => (
      <div data-testid="footer">
        {actions as never}
        {tip}
      </div>
    ),
    grade: async () => ({ status: "pass", score: 1, checks: [], summary: "ok" }),
    gradeQuiet: async () => ({ status: "pass", score: 1, checks: [], summary: "ok" }),
    preview: () => {},
  } as unknown as StepHost;
}

let box: HTMLDivElement;
let root: ReturnType<typeof createRoot>;

beforeEach(() => {
  box = document.createElement("div");
  document.body.appendChild(box);
  root = createRoot(box);
});

afterEach(() => {
  act(() => root.unmount());
  box.remove();
});

afterAll(async () => {
  await GlobalRegistrator.unregister();
});

test("local Can't sing now hides sing-how, avoids duplicate Targets, uses quiet-friendly text, and restores on Sing it after all", () => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  act(() =>
    root.render(
      <QueryClientProvider client={qc}>
        <KeymapProvider>
          <StepHostContext.Provider value={makeHost()}>
            <SingRenderer onCheck={() => {}} />
          </StepHostContext.Provider>
        </KeymapProvider>
      </QueryClientProvider>,
    ),
  );

  expect(box.querySelector('[data-testid="sing-how"]')).not.toBeNull();
  expect(box.querySelector('[data-testid="step-task"]')?.textContent).toContain("Sing 1 3 5");
  expect(box.querySelector('[data-testid="sing-targets"]')).not.toBeNull();
  // SingRenderer does not render a duplicate <Targets> row when SingCapture already displays targets.
  expect(box.querySelectorAll('ol[aria-label="What to sing"], ol[aria-label="Notes"]')).toHaveLength(1);

  // Click "Can't sing now"
  const cantSing = [...box.querySelectorAll("button")].find((b) => b.textContent?.includes("Can't sing now"));
  expect(cantSing).toBeDefined();
  act(() => cantSing?.click());

  expect(box.querySelector('[data-testid="sing-quiet"]')).not.toBeNull();
  expect(box.querySelector('[data-testid="sing-how"]')).toBeNull();
  expect(box.querySelector('[data-testid="step-task"]')).toBeNull();
  expect(box.querySelector('[data-testid="footer"]')?.textContent).toContain("in silence");
  // SingRenderer's outer <Targets> is hidden so only SingCapture's quiet box renders the degrees.
  expect(box.querySelector('[data-testid="sing-targets"]')).toBeNull();
  expect(box.querySelector('[data-testid="sing-quiet"] ol[aria-label="Notes"]')).not.toBeNull();
  expect(box.querySelectorAll('ol[aria-label="What to sing"], ol[aria-label="Notes"]')).toHaveLength(1);
  expect(box.textContent).toContain("hear it in your head");
  expect(box.textContent).not.toContain("or aloud");

  // Click "Sing it after all" -> restores sing-how and SingCapture's single target row.
  const singAfterAll = [...box.querySelectorAll("button")].find((b) =>
    b.textContent?.includes("Sing it after all"),
  );
  expect(singAfterAll).toBeDefined();
  act(() => singAfterAll?.click());

  expect(box.querySelector('[data-testid="sing-quiet"]')).toBeNull();
  expect(box.querySelector('[data-testid="step-task"]')?.textContent).toContain("Sing 1 3 5");
  expect(box.querySelector('[data-testid="footer"]')?.textContent).not.toContain("in silence");
  expect(box.querySelector('[data-testid="sing-how"]')).not.toBeNull();
  expect(box.querySelector('[data-testid="sing-targets"]')).not.toBeNull();
  expect(box.querySelectorAll('ol[aria-label="What to sing"], ol[aria-label="Notes"]')).toHaveLength(1);
});

test("Quiet-mode InnerFallback moves focus to 'I heard it in my head' after 'Hear it' finishes", async () => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  let markedDone = 0;
  const exWithCode: SingEx = {
    ...singEx,
    stimulus: { src: "code", code: 'mel: note("c4 e4 g4").s("piano")', bars: 1 },
  } as unknown as SingEx;
  act(() =>
    root.render(
      <QueryClientProvider client={qc}>
        <KeymapProvider>
          <StepHostContext.Provider
            value={makeHost("S2", 0, {
              quiet: true,
              exercise: exWithCode,
              markDone: () => {
                markedDone++;
              },
            })}
          >
            <SingRenderer onCheck={() => {}} />
          </StepHostContext.Provider>
        </KeymapProvider>
      </QueryClientProvider>,
    ),
  );

  const hearBtn = box.querySelector('[data-testid="hear-it"]') as HTMLButtonElement;
  const heardBtn = box.querySelector('[data-testid="heard-it"]') as HTMLButtonElement;
  expect(hearBtn).not.toBeNull();
  expect(heardBtn.disabled).toBe(true);

  await act(async () => {
    hearBtn.focus();
    hearBtn.click();
    for (let i = 0; i < 4; i++) await new Promise((r) => setTimeout(r, 0));
  });
  expect(document.activeElement).toBe(hearBtn);
  expect(finishCue).not.toBeNull();

  // Finish playback: focus moves from "Hear it" to "I heard it in my head".
  await act(async () => {
    finishCue?.();
    for (let i = 0; i < 6; i++) await new Promise((r) => setTimeout(r, 0));
  });
  expect(heardBtn.disabled).toBe(false);
  expect(document.activeElement).toBe(heardBtn);

  // Activating the now-focused button marks done instead of replaying "Hear it".
  act(() => heardBtn.click());
  expect(markedDone).toBe(1);
  expect(box.querySelector('[data-testid="heard-it-done"]')).not.toBeNull();
});
