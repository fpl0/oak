import { afterAll, afterEach, beforeEach, expect, mock, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import type { AllEx, Exercise, LessonDef, StepDef } from "@oak/api";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { WorkbenchProps } from "../workbench/Workbench.tsx";

if (!GlobalRegistrator.isRegistered) GlobalRegistrator.register();
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const wbProps: WorkbenchProps[] = [];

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
  Workbench: (p: WorkbenchProps) => {
    wbProps.push(p);
    return <div data-testid={`fake-wb-${p.id}`} data-code={p.code} />;
  },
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
const { partWorkbenchBase } = await import("./inputs.tsx");
const { rendererFor } = await import("./renderers.tsx");

import type { StepHost } from "./frame.tsx";

const lesson: LessonDef = {
  id: "U02.L05",
  version: 1,
  title: "Every key in a row",
  unit: "U02",
  key: { tonic: "C", mode: "major" },
  meter: "4/4",
  bpm: 100,
  steps: [],
} as unknown as LessonDef;

function makeCodeFillEx(withPassTest = true): Exercise {
  return {
    kind: "code-fill",
    id: "every-key",
    version: 1,
    role: "check",
    prompt: "Fill the gaps.",
    skills: [{ skill: "P06", w: 1 }],
    code: { starter: 'setcpm(100/4)\nmel: note("c4 ⟦1⟧ d4 ⟦2⟧ e4")' },
    blanks: [
      { id: "1", input: "text", maxLen: 4 },
      { id: "2", input: "text", maxLen: 4 },
    ],
    reference: { solutions: ['setcpm(100/4)\nmel: note("c4 c#4 d4 d#4 e4")'], bars: 1 },
    matcher: { m: "events", pitch: "absolute", rhythm: "onsets", durations: false },
    hints: [{ text: "nudge" }, { text: "pointer" }, { text: "partial" }, "auto"],
    tests: withPassTest
      ? [{ name: "sharps", response: { blanks: { "1": "c#4", "2": "d#4" } }, expect: "pass" }]
      : [],
  } as unknown as Exercise;
}

function makeHost(ex: Exercise, rung: 0 | 4 = 4): StepHost {
  const step: StepDef = {
    id: "S5",
    kind: "modify",
    title: "Every key in a row",
    graded: true,
    ui: { panels: { roll: true, staff: false } },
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
    seriesNo: 0,
    state: { rung, attempts: 2, passed: false },
    result: null,
    rung,
    passed: false,
    locked: false,
    retake: 0,
    checking: false,
    review: false,
    env: {
      key: { tonic: "C", mode: "major" },
      meter: "4/4",
      bpm: 100,
      unlocked: new Set(),
      allowPreview: false,
    },
    voice: { quiet: false, labels: null },
    workbench: {
      lessonCtx: { key: { tonic: "C", mode: "major" }, meter: "4/4", defaultBpm: 100, loopBars: 1 },
      lint: {
        profile: "graded",
        unlocked: new Set(),
        allowPreview: false,
        meter: "4/4",
        key: { tonic: "C", mode: "major" },
      },
      views: ["roll"],
    },
    trial: null,
    trials: [],
    code: null,
    setCode: () => {},
    grade: async () => ({
      status: "pass",
      score: 1,
      diagnostics: [],
      messages: [],
      metrics: {},
      events: [],
    }),
    gradeQuiet: async () => ({
      status: "pass",
      score: 1,
      diagnostics: [],
      messages: [],
      metrics: {},
      events: [],
    }),
    preview: () => {},
    markDone: () => {},
    setCheck: () => {},
    render: (d) => d.id,
    prose: null,
    banner: null,
    renderFooter: (actions) => <div data-testid="footer">{actions}</div>,
  } as unknown as StepHost;
}

let container: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
let qc: QueryClient;

beforeEach(() => {
  wbProps.length = 0;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

afterAll(async () => {
  await GlobalRegistrator.unregister();
});

function renderStep(host: StepHost) {
  const Renderer = rendererFor(host.exercise.kind);
  act(() => {
    root.render(
      <QueryClientProvider client={qc}>
        <KeymapProvider>
          <StepHostContext.Provider value={host}>
            <Renderer onCheck={() => {}} />
          </StepHostContext.Provider>
        </KeymapProvider>
      </QueryClientProvider>,
    );
  });
}

test("code-fill rung 4 diff highlights only differing lines and Use this code fills the blanks map", () => {
  const ex = makeCodeFillEx(true);
  renderStep(makeHost(ex, 4));

  // Diff highlighting: line 0 (`setcpm(100/4)`) matches filled starter, line 1 differs.
  const lines = [...container.querySelectorAll('[data-testid="reveal"] pre > div')];
  expect(lines).toHaveLength(2);
  expect(lines[0]?.className).toBe("");
  expect(lines[1]?.className).toContain("bg-accent/15");

  // Clicking "Use this code" fills the blanks map rather than corrupting state with a string.
  const apply = container.querySelector<HTMLButtonElement>('[data-testid="apply-reveal"]');
  expect(apply).not.toBeNull();
  act(() => {
    apply?.click();
  });

  const inputs = [...container.querySelectorAll<HTMLInputElement>("input[type='text']")];
  expect(inputs.map((i) => i.value)).toEqual(["c#4", "d#4"]);
  // Stage preview receives the cleanly filled code, never broken blank IDs.
  expect(wbProps.at(-1)?.code).toBe('setcpm(100/4)\nmel: note("c4 c#4 d4 d#4 e4")');
  // Once applied, both lines match so neither is highlighted as differing.
  const updatedLines = [...container.querySelectorAll('[data-testid="reveal"] pre > div')];
  expect(updatedLines.every((el) => el.className === "")).toBe(true);
});

test("code-fill rung 4 omits Use this code when no passing blanks test exists", () => {
  const ex = makeCodeFillEx(false);
  renderStep(makeHost(ex, 4));

  expect(container.querySelector('[data-testid="reveal"]')).not.toBeNull();
  expect(container.querySelector('[data-testid="apply-reveal"]')).toBeNull();
});

test("AllRenderer renders RevealCard for code-fill parts and applies blanks without corrupting state", () => {
  const fillPart = makeCodeFillEx(true);
  const allEx: AllEx = {
    kind: "all",
    id: "all-fill",
    version: 1,
    role: "practice",
    prompt: "Complete the part.",
    skills: [{ skill: "P06", w: 1 }],
    hints: [{ text: "nudge" }, { text: "pointer" }, { text: "partial" }, "auto"],
    tests: [],
    parts: [fillPart as AllEx["parts"][number]],
  };
  renderStep(makeHost(allEx, 4));

  const apply = container.querySelector<HTMLButtonElement>('[data-testid="apply-reveal"]');
  expect(apply).not.toBeNull();
  act(() => {
    apply?.click();
  });

  const inputs = [...container.querySelectorAll<HTMLInputElement>("input[type='text']")];
  expect(inputs.map((i) => i.value)).toEqual(["c#4", "d#4"]);
});

test("partWorkbenchBase propagates per-part bpm, loopBars, and lint key/meter overrides inside all exercises", () => {
  const base: Omit<WorkbenchProps, "id" | "code"> = {
    lessonCtx: { key: { tonic: "C", mode: "major" }, meter: "4/4", defaultBpm: 100, loopBars: 1 },
    lint: {
      profile: "graded",
      unlocked: new Set(),
      allowPreview: false,
      meter: "4/4",
      key: { tonic: "C", mode: "major" },
    },
    views: ["roll"],
  };
  const part = {
    kind: "code-modify",
    id: "waltz-part",
    version: 1,
    role: "practice",
    prompt: "Edit in 3/4.",
    skills: [],
    key: { tonic: "G", mode: "major" },
    meter: "3/4",
    bpm: 84,
    code: { starter: 'mel: n("0 2 4")' },
    reference: { solutions: ['mel: n("0 2 4")'], bars: 4 },
    matcher: { m: "events", pitch: "key-relative", rhythm: "onsets", durations: false },
    target: { audible: false },
    hints: null,
    tests: [],
  } as unknown as AllEx["parts"][number];

  const merged = partWorkbenchBase(base, part, { isAllPart: true, stepLoopBars: 2 });
  expect(merged.lessonCtx).toEqual({
    key: { tonic: "G", mode: "major" },
    meter: "3/4",
    defaultBpm: 84,
    loopBars: 4,
  });
  expect(merged.lint).toEqual({
    profile: "graded",
    unlocked: new Set(),
    allowPreview: false,
    meter: "3/4",
    key: { tonic: "G", mode: "major" },
  });

  // Single-exercise step keeps explicit stepLoopBars when set.
  const single = partWorkbenchBase(base, part, { isAllPart: false, stepLoopBars: 2 });
  expect(single.lessonCtx.loopBars).toBe(1);
  expect(single.lessonCtx.defaultBpm).toBe(84);
  expect(single.lint?.key).toEqual({ tonic: "G", mode: "major" });
  expect(single.lint?.meter).toBe("3/4");

  // End-to-end through AllRenderer into Workbench:
  const allEx: AllEx = {
    kind: "all",
    id: "all-waltz",
    version: 1,
    role: "practice",
    prompt: "Parts with own settings.",
    skills: [],
    hints: null,
    tests: [],
    parts: [part],
  };
  wbProps.length = 0;
  renderStep(makeHost(allEx, 0));
  expect(wbProps).toHaveLength(1);
  expect(wbProps[0]?.lessonCtx).toEqual({
    key: { tonic: "G", mode: "major" },
    meter: "3/4",
    defaultBpm: 84,
    loopBars: 4,
  });
  expect(wbProps[0]?.lint?.key).toEqual({ tonic: "G", mode: "major" });
  expect(wbProps[0]?.lint?.meter).toBe("3/4");
});
