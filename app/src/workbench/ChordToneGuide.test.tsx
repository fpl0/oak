import { afterAll, afterEach, beforeEach, describe, expect, mock, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import type { EditorHandle } from "@oak/strudel";
import type { WorkbenchModel } from "./model.ts";

if (!GlobalRegistrator.isRegistered) GlobalRegistrator.register();
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

let stopCalls = 0;
let previewPlaying: string | null = null;
let fakePoints: unknown[] = [];

mock.module(new URL("../lib/use-preview.ts", import.meta.url).pathname, () => ({
  usePreview: () => ({
    playing: previewPlaying,
    loading: false,
    bar: 0,
    error: null,
    clearError: () => {},
    toggle: async () => {},
    stop: () => {
      stopCalls++;
      previewPlaying = null;
    },
  }),
}));

mock.module(new URL("./outside-notes.ts", import.meta.url).pathname, () => ({
  outsideNotes: () => fakePoints,
  barChoices: () => ({ count: 1, bars: [{ from: 0, label: "Bar 1" }] }),
}));

mock.module(new URL("../studio/variation/BackToBack.tsx", import.meta.url).pathname, () => ({
  BackToBack: () => null,
}));

const { act } = await import("react");
const { createRoot } = await import("react-dom/client");
const { BarReplay, ChordToneGuide } = await import("./ChordToneGuide.tsx");

let container: HTMLDivElement;
let root: ReturnType<typeof createRoot>;

beforeEach(() => {
  stopCalls = 0;
  previewPlaying = null;
  fakePoints = [];
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

afterAll(async () => {
  await GlobalRegistrator.unregister();
});

const stubModel = (code: string, bars = 4): WorkbenchModel =>
  ({
    code,
    bars,
    meter: { id: "4/4" },
    pickup: false,
  }) as unknown as WorkbenchModel;

const stubEditor = (code: string, disposed = false): EditorHandle =>
  ({
    disposed,
    getCode: () => code,
    recordingSource: () => ({ code, lessonCtx: { meter: "4/4" } }),
    focusRanges: () => {},
    view: { focus: () => {} },
  }) as unknown as EditorHandle;

describe("ChordToneGuide and BarReplay audio stop on hide", () => {
  test("ChordToneGuide calls audio.stop() when outsideNotes becomes empty and it returns null", () => {
    fakePoints = [
      {
        note: { id: "n1", bar: 1, primary: [{ from: 0, to: 2 }] },
        label: "Bar 1 · F#",
        name: "F#",
        role: "passing tone",
        landing: "G",
        settles: true,
        question: "Does it move on?",
        from: 0,
        bars: 1,
      },
    ];
    previewPlaying = "n1";
    const model1 = stubModel('note("f#4")');
    const editor = stubEditor('note("f#4")');

    act(() => {
      root.render(
        <ChordToneGuide model={model1} editor={editor} playing={false} mutes={{}} pin={() => {}} />,
      );
    });
    expect(container.querySelector('[data-testid="outside-notes"]')).not.toBeNull();
    expect(stopCalls).toBe(0);

    // Edit fixes the outside note → outsideNotes() becomes empty → guide hides and stops audio.
    fakePoints = [];
    const model2 = stubModel('note("g4")');
    act(() => {
      root.render(
        <ChordToneGuide model={model2} editor={editor} playing={false} mutes={{}} pin={() => {}} />,
      );
    });
    expect(container.querySelector('[data-testid="outside-notes"]')).toBeNull();
    expect(stopCalls).toBe(1);
  });

  test("BarReplay calls audio.stop() when the edit is undone and it returns null", () => {
    previewPlaying = "after";
    const beforeCode = 'note("f#4")';
    const afterCode = 'note("g4")';
    const pin = {
      locations: [{ from: 0, label: "Bar 1" }],
      before: { code: beforeCode, lessonCtx: { meter: "4/4" } } as never,
      token: { from: 6, to: 9 },
      from: 0,
      bars: 1,
      bar: 1,
      label: "Bar 1 · F#",
      pickup: false,
    };

    act(() => {
      root.render(
        <BarReplay
          pin={pin}
          model={stubModel(afterCode)}
          editor={stubEditor(afterCode)}
          playing={false}
          mutes={{}}
          done={() => {}}
        />,
      );
    });
    expect(container.querySelector('[data-testid="bar-replay"]')).not.toBeNull();
    expect(stopCalls).toBe(0);

    // Undo restores beforeCode → BarReplay hides and stops audio.
    act(() => {
      root.render(
        <BarReplay
          pin={pin}
          model={stubModel(beforeCode)}
          editor={stubEditor(beforeCode)}
          playing={false}
          mutes={{}}
          done={() => {}}
        />,
      );
    });
    expect(container.querySelector('[data-testid="bar-replay"]')).toBeNull();
    expect(stopCalls).toBe(1);
  });
});
