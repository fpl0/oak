import { afterAll, afterEach, beforeEach, expect, mock, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import type { Exercise, LessonDef, StepDef } from "@oak/api";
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
mock.module(new URL("../studio/scraps/SaveLineButton.tsx", import.meta.url).pathname, () => ({
  SaveLineButton: () => null,
}));
mock.module(new URL("../workbench/Workbench.tsx", import.meta.url).pathname, () => ({
  Workbench: () => <div data-testid="fake-workbench" />,
}));
mock.module(new URL("../workbench/services.tsx", import.meta.url).pathname, () => ({
  useWorkbenchServices: () => ({}),
  WorkbenchServicesProvider: ({ children }: { children: unknown }) => children,
}));
mock.module(new URL("../workbench/ServicesGate.tsx", import.meta.url).pathname, () => ({
  ServicesGate: ({ children }: { children: unknown }) => children,
}));
mock.module(new URL("../lib/workbench-services.ts", import.meta.url).pathname, () => ({
  appWorkbenchServices: async () => ({}),
}));

const { act } = await import("react");
const { createRoot } = await import("react-dom/client");
const { KeymapProvider } = await import("../ui/keys/KeymapProvider.tsx");
const { StepHostContext } = await import("./frame.tsx");
const { rendererFor } = await import("./renderers.tsx");

import type { StepHost } from "./frame.tsx";

const lesson: LessonDef = {
  id: "U02.CP",
  version: 1,
  title: "Checkpoint",
  unit: "U02",
  key: "C major",
  meter: "4/4",
  bpm: 100,
  steps: [],
} as unknown as LessonDef;

function makeModifyEx(kind: "code-modify" | "error-hunt"): Exercise {
  return {
    id: `ex.${kind}.1`,
    version: 1,
    kind,
    prompt: "Change the code.",
    code: { starter: 'note("c4 e4 g4")' },
    target: { audible: false, showRoll: false },
    matcher: { type: "events", expect: [] },
    hints: null,
  } as unknown as Exercise;
}

function makeHost(opts: { mode: "lesson" | "checkpoint"; ex: Exercise; code: string | null }): StepHost {
  const step: StepDef = {
    id: "S1",
    kind: "practice",
    title: "Change the code",
    graded: true,
    ui: { panels: { roll: false, staff: false } },
    exercise: opts.ex,
  } as unknown as StepDef;
  return {
    mode: opts.mode,
    lesson,
    step,
    exercise: opts.ex,
    index: 0,
    total: 1,
    params: {},
    seriesNo: 0,
    state: null,
    result: null,
    rung: 0,
    passed: false,
    locked: false,
    retake: 0,
    checking: false,
    onEarStart: false,
    savedAnswer: undefined,
    code: opts.code,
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
    voice: { quiet: false, labels: null },
    workbench: {
      views: ["roll"],
      showRoll: false,
      showStaff: false,
      lessonCtx: { key: { tonic: "C", mode: "major" }, meter: "4/4", defaultBpm: 100, loopBars: 1 },
      lint: {
        profile: "lesson",
        unlocked: new Set(),
        allowPreview: false,
        meter: "4/4",
        key: { tonic: "C", mode: "major" },
      },
    } as unknown as StepHost["workbench"],
    markDone: () => {},
    setCheck: () => {},
    prose: null,
    banner: null,
    renderFooter: (actions: unknown) => <div data-testid="footer">{actions as never}</div>,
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

test("checkpoint code-modify and error-hunt disable Save answer on untouched starter and enable it after editing", () => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  for (const kind of ["code-modify", "error-hunt"] as const) {
    const ex = makeModifyEx(kind);
    const Renderer = rendererFor(ex.kind);

    act(() =>
      root.render(
        <QueryClientProvider client={qc}>
          <KeymapProvider>
            <StepHostContext.Provider value={makeHost({ mode: "checkpoint", ex, code: null })}>
              <Renderer onCheck={() => {}} />
            </StepHostContext.Provider>
          </KeymapProvider>
        </QueryClientProvider>,
      ),
    );
    const saveBtn = box.querySelector<HTMLButtonElement>('[data-testid="check"]');
    expect(saveBtn?.disabled).toBe(true);
    expect(box.textContent).toContain("Edit the code before saving your answer.");

    // Edited code enables Save answer and clears the reason.
    act(() =>
      root.render(
        <QueryClientProvider client={qc}>
          <KeymapProvider>
            <StepHostContext.Provider value={makeHost({ mode: "checkpoint", ex, code: 'note("c4 f4 g4")' })}>
              <Renderer onCheck={() => {}} />
            </StepHostContext.Provider>
          </KeymapProvider>
        </QueryClientProvider>,
      ),
    );
    expect(box.querySelector<HTMLButtonElement>('[data-testid="check"]')?.disabled).toBe(false);
    expect(box.textContent).not.toContain("Edit the code before saving your answer.");
  }
});

test("lesson mode still allows checking starter code directly", () => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const ex = makeModifyEx("code-modify");
  const Renderer = rendererFor(ex.kind);
  act(() =>
    root.render(
      <QueryClientProvider client={qc}>
        <KeymapProvider>
          <StepHostContext.Provider value={makeHost({ mode: "lesson", ex, code: null })}>
            <Renderer onCheck={() => {}} />
          </StepHostContext.Provider>
        </KeymapProvider>
      </QueryClientProvider>,
    ),
  );
  const checkBtn = box.querySelector<HTMLButtonElement>('[data-testid="check"]');
  expect(checkBtn?.disabled).toBe(false);
  expect(box.textContent).not.toContain("Edit the code before saving your answer.");
});
