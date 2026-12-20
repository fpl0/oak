import { afterAll, afterEach, beforeEach, describe, expect, mock, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import type { LessonDef, StepDef } from "@oak/api";
import type { ReactElement } from "react";

if (!GlobalRegistrator.isRegistered) GlobalRegistrator.register();
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

let renderCalls: { abc: string; staffwidth: number }[] = [];
let shouldFailRender = false;
let shouldFailAnalyze = false;
let auditionResult = true;

mock.module(
  `${new URL("../../../packages/audio/src/worklets/pitch.worklet.ts", import.meta.url).pathname}?worker&url`,
  () => ({ default: "/pitch.worklet.js" }),
);
mock.module(`${new URL("../../../packages/grader/src/worker.ts", import.meta.url).pathname}?worker`, () => ({
  default: class {},
}));
mock.module(new URL("../lib/content.ts", import.meta.url).pathname, () => ({
  loadContent: async () => ({}),
  contentQuery: { queryKey: ["content"], queryFn: async () => ({}) },
  useContent: () => ({ data: undefined }),
}));
mock.module(new URL("../lib/grader-client.ts", import.meta.url).pathname, () => ({
  analyzeCode: async () =>
    shouldFailAnalyze
      ? { ok: false, error: "fail" }
      : {
          ok: true,
          events: [
            {
              track: "mel",
              begin: "0",
              end: "1",
              midi: 65,
              note: "f4",
              s: "piano",
              gain: 0.8,
              velocity: 1,
              locations: [],
            },
          ],
          tracks: ["mel"],
          diagnostics: [],
          cps: 0.5,
          bpm: 120,
          bars: 1,
        },
  graderHost: async () => ({}),
  gradeInBrowser: async () => ({}),
  lintInBrowser: async () => ({ ok: true, diagnostics: [] }),
  disposeGraderHost: async () => {},
}));
mock.module("@oak/notation/render", () => ({
  renderStaff: async (el: HTMLElement, abc: string, opts?: { params?: { staffwidth?: number } }) => {
    renderCalls.push({ abc, staffwidth: opts?.params?.staffwidth ?? 0 });
    if (shouldFailRender) throw new Error("render boom");
    el.innerHTML = `<svg data-abc-len="${abc.length}"></svg>`;
    return { svg: el.firstElementChild };
  },
  markGuideTones: () => {},
  nsFromClasses: () => [],
  tagChordLabels: () => {},
}));
mock.module(new URL("../lib/audition.ts", import.meta.url).pathname, () => ({
  auditionCode: (_code: string, _bars?: number, onEnd?: (ok: boolean) => void) => {
    queueMicrotask(() => onEnd?.(auditionResult));
    return () => {};
  },
}));

const { act } = await import("react");
const { createRoot } = await import("react-dom/client");
const { LeadSheetView } = await import("./lead-sheet.tsx");
const { lessonMdxComponents, MdxStepProvider } = await import("./mdx.tsx");

const Example = lessonMdxComponents.Example as (props: Record<string, unknown>) => ReactElement | null;

let box: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
let roCallbacks: (() => void)[] = [];
const OrigRO = globalThis.ResizeObserver;

beforeEach(() => {
  renderCalls = [];
  shouldFailRender = false;
  shouldFailAnalyze = false;
  auditionResult = true;
  roCallbacks = [];
  globalThis.ResizeObserver = class {
    constructor(cb: () => void) {
      roCallbacks.push(cb);
    }
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
  box = document.createElement("div");
  document.body.appendChild(box);
  root = createRoot(box);
});

afterEach(() => {
  act(() => root.unmount());
  box.remove();
  globalThis.ResizeObserver = OrigRO;
});

afterAll(async () => {
  await GlobalRegistrator.unregister();
});

const settle = () =>
  act(async () => {
    for (let i = 0; i < 6; i++) await new Promise((r) => setTimeout(r, 0));
  });

describe("LeadSheetView resize, reactive spec deps, and error cleanup", () => {
  test("wraps host in overflow-x-auto, re-renders on ResizeObserver and title/degrees change, and clears stale SVG on error", async () => {
    const renderLead = (title: string, degrees: boolean) =>
      act(() =>
        root.render(
          <LeadSheetView
            spec={{
              code: 'mel: note("f4")',
              bars: 1,
              spec: { melody: "mel", chords: { chart: [{ bar: 1, beat: 1, symbol: "F" }] }, title, degrees },
            }}
            meter="4/4"
            keySpec={{ tonic: "F", mode: "major" }}
          />,
        ),
      );

    renderLead("Song A", false);
    await settle();
    expect(renderCalls).toHaveLength(1);
    expect(renderCalls[0]?.abc).toContain("T:Song A");
    const figure = box.querySelector('[data-testid="lead-sheet"]');
    expect(figure?.getAttribute("data-status")).toBe("ready");
    expect(box.querySelector(".overflow-x-auto")).not.toBeNull();
    expect(box.querySelector("svg")).not.toBeNull();

    // Changing title/degrees triggers re-engraving.
    renderLead("Song B", true);
    await settle();
    expect(renderCalls).toHaveLength(2);
    expect(renderCalls[1]?.abc).toContain("T:Song B");

    // ResizeObserver updates staffwidth.
    const hostDiv = box.querySelector(".overflow-x-auto > div") as HTMLDivElement;
    Object.defineProperty(hostDiv, "clientWidth", { value: 640, configurable: true });
    act(() => {
      for (const cb of roCallbacks) cb();
    });
    await settle();
    expect(renderCalls.length).toBeGreaterThanOrEqual(3);
    expect(renderCalls.at(-1)?.staffwidth).toBe(610);

    // On render error, stale SVG is cleared via replaceChildren().
    shouldFailRender = true;
    renderLead("Song C", true);
    await settle();
    expect(box.querySelector('[data-testid="lead-sheet"]')?.getAttribute("data-status")).toBe("error");
    expect(box.querySelector("svg")).toBeNull();
  });
});

describe("ExampleButton retry clears failed alert immediately", () => {
  test("clears prior failure message on next click before playback settles", async () => {
    const step = {
      id: "S1",
      kind: "concept",
      title: "Listen",
      ui: { panels: { roll: false, staff: false, keyboard: false } },
      example: { id: "demo", code: 'note("c4")', bars: 1 },
    } as unknown as StepDef;
    const lesson = {
      id: "U01.L01",
      title: "Demo",
      meter: "4/4",
      key: { tonic: "C", mode: "major" },
      bpm: 100,
      steps: [step],
    } as unknown as LessonDef;

    auditionResult = false;
    act(() =>
      root.render(
        <MdxStepProvider value={{ lesson, step, passed: false, content: null, markDone() {} }}>
          <Example id="other" />
        </MdxStepProvider>,
      ),
    );
    // Render with matching example id on a non-step example reference:
    act(() =>
      root.render(
        <MdxStepProvider
          value={{
            lesson,
            step: { ...step, example: undefined },
            passed: false,
            content: null,
            markDone() {},
          }}
        >
          <Example id="demo" />
        </MdxStepProvider>,
      ),
    );
    const btn = box.querySelector<HTMLButtonElement>('[data-example="demo"]');
    expect(btn).not.toBeNull();
    act(() => btn?.click());
    await settle();
    expect(box.querySelector('[role="alert"]')?.textContent).toContain("did not play");

    // Next click succeeds and clears the alert.
    auditionResult = true;
    act(() => btn?.click());
    expect(box.querySelector('[role="alert"]')).toBeNull();
    await settle();
    expect(box.querySelector('[role="alert"]')).toBeNull();
  });
});
