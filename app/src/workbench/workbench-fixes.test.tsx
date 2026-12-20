import { afterAll, afterEach, beforeEach, describe, expect, mock, test } from "bun:test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import type { GraderHost } from "@oak/grader";
import type { EditorHandle, EditorOptions, MuteMap, OakStrudel, PatternPlayer } from "@oak/strudel";
import { createRef } from "react";

mock.module("@oak/audio", () => ({
  harmonicLevels: () => [],
  spectrumBands: () => [],
  steadyWave: (x: Float32Array) => x,
}));
mock.module(new URL("../lib/grader-client.ts", import.meta.url).pathname, () => ({
  graderHost: async () => ({}),
  analyzeCode: async () => ({}),
  gradeInBrowser: async () => ({}),
  lintInBrowser: async () => ({ ok: true, locked: [], diagnostics: [] }),
  disposeGraderHost: async () => {},
}));
mock.module(new URL("../lib/content.ts", import.meta.url).pathname, () => ({
  loadContent: async () => ({ toolbox: [] }),
  useContent: () => ({ data: undefined }),
}));

GlobalRegistrator.register();
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const { act } = await import("react");
const { createRoot } = await import("react-dom/client");
const { Workbench } = await import("./Workbench.tsx");
const { WorkbenchServicesProvider } = await import("./services.tsx");
type WorkbenchListeningHandle = import("./Workbench.tsx").WorkbenchListeningHandle;

interface FakeEditor {
  opts: EditorOptions;
  handle: EditorHandle & { setCpsScale: (scale: number) => void };
  playing: boolean;
  disposed: boolean;
  cpsScales: number[];
  mutesHistory: MuteMap[];
  playCalls: number;
  stopCalls: number;
  resolvePlay: ((ok: boolean) => void) | null;
}

function makeServices() {
  const editors: FakeEditor[] = [];
  const playNotes: { note: number | number[]; signal?: AbortSignal }[] = [];
  const loopLoads: string[] = [];
  let loopPlayCalls = 0;
  let loopStopCalls = 0;
  let loopPlaying = false;
  let holdPlay = false;

  const fakePlayer = (): PatternPlayer =>
    ({
      get playing() {
        return loopPlaying;
      },
      async load(code: string) {
        loopLoads.push(code);
        return { ok: true, code, cps: 0.5, diagnostics: [], tracks: ["mel"], miniLocations: [] };
      },
      async play() {
        loopPlayCalls++;
        loopPlaying = true;
      },
      stop() {
        loopStopCalls++;
        loopPlaying = false;
      },
      setLoop() {},
      setMutes() {},
      setRate() {},
      position: () => 0,
      dispose() {
        loopPlaying = false;
      },
    }) as unknown as PatternPlayer;

  const oak = {
    ctx: null,
    async unlock() {
      return true;
    },
    transport: {
      cps: () => 0.5,
      setCps() {},
      cycle: () => 0,
      audibleCycle: () => 0,
      get: () => ({ playing: false, cps: 0.5, cycle: 0 }),
      subscribe: () => () => {},
    },
    coordinator: {
      get: () => ({ activeId: null }),
      subscribe: () => () => {},
      stopAll() {},
    },
    scope: {
      source: { kind: "master" },
      setSource() {},
      fftSize: 256,
      sampleRate: 48000,
      wave: (b: Float32Array) => b.fill(0),
      spectrum: (b: Float32Array) => b.fill(-100),
    },
    playNote(opts: { note: number | number[]; signal?: AbortSignal }) {
      playNotes.push(opts);
    },
    createPatternPlayer: fakePlayer,
    createEditor(el: HTMLElement, opts: EditorOptions) {
      const contentDOM = document.createElement("div");
      contentDOM.className = "cm-content";
      contentDOM.tabIndex = 0;
      const cmEditor = document.createElement("div");
      cmEditor.className = "cm-editor";
      cmEditor.appendChild(contentDOM);
      el.replaceChildren(cmEditor);

      let code = opts.initialCode;
      const fake: FakeEditor = {
        opts,
        playing: false,
        disposed: false,
        cpsScales: [],
        mutesHistory: [],
        playCalls: 0,
        stopCalls: 0,
        resolvePlay: null,
        handle: null as unknown as FakeEditor["handle"],
      };
      const handle: FakeEditor["handle"] = {
        id: opts.id,
        get playing() {
          return fake.playing;
        },
        get disposed() {
          return fake.disposed;
        },
        view: {
          contentDOM,
          focus: () => contentDOM.focus(),
          state: {
            doc: { toString: () => code, sliceString: (a: number, b: number) => code.slice(a, b) },
            selection: { main: { from: 0, to: 0, head: 0 } },
          },
          dispatch() {},
        } as unknown as EditorHandle["view"],
        getCode: () => code,
        setCode: (next: string) => {
          code = next;
        },
        setEditable() {},
        setBand() {},
        setLintFloor() {},
        setUnlocked() {},
        setMarks() {},
        editableRanges: () => null,
        flashRanges() {},
        focusRanges() {},
        setMutes(m: MuteMap) {
          fake.mutesHistory.push(m);
        },
        setCpsScale(scale: number) {
          fake.cpsScales.push(scale);
        },
        queryHaps: () => [],
        recordingSource: () => ({ code, lessonCtx: opts.lessonCtx, band: opts.band ?? null }),
        async play() {
          fake.playCalls++;
          if (holdPlay) {
            const ok = await new Promise<boolean>((resolve) => {
              fake.resolvePlay = resolve;
            });
            fake.resolvePlay = null;
            if (!ok || fake.disposed) {
              return { ok: false, code, cps: 0.5, diagnostics: [], tracks: ["mel"], miniLocations: [] };
            }
          }
          fake.playing = true;
          opts.onToggle?.(true);
          const out = { ok: true, code, cps: 0.5, diagnostics: [], tracks: ["mel"], miniLocations: [] };
          opts.onEvaluated?.(out);
          return out;
        },
        stop() {
          fake.stopCalls++;
          if (fake.resolvePlay) fake.resolvePlay(false);
          if (fake.playing) {
            fake.playing = false;
            opts.onToggle?.(false);
          }
        },
        dispose() {
          fake.disposed = true;
          // Deliberately does NOT fire onToggle(false) — mirrors real teardown where Workbench must reset state.
          fake.playing = false;
        },
      } as unknown as FakeEditor["handle"];
      fake.handle = handle;
      editors.push(fake);
      return handle;
    },
  } as unknown as OakStrudel;

  const grader = {
    async analyze() {
      const mkEvent = (track: string, midi: number, note: string, s: string) => ({
        begin: "0",
        end: "1",
        beginF: 0,
        endF: 1,
        track,
        midi,
        pitchSource: "note-str" as const,
        note,
        freq: null,
        s,
        n: null,
        bank: null,
        gain: 0.8,
        velocity: null,
        postgain: null,
        clip: null,
        octave: null,
        chordSymbol: null,
        scaleCtx: null,
        params: {},
        locations: [],
      });
      return {
        ok: true as const,
        bars: 4,
        cps: 0.5,
        cpsSet: true,
        bpm: 120,
        tracks: ["mel", "bass"],
        events: [mkEvent("mel", 60, "c4", "piano"), mkEvent("bass", 48, "c3", "bass")],
        diagnostics: [],
      };
    },
    dispose() {},
  } as unknown as GraderHost;

  return {
    oak,
    grader,
    editors,
    playNotes,
    loopLoads,
    get loopPlayCalls() {
      return loopPlayCalls;
    },
    get loopStopCalls() {
      return loopStopCalls;
    },
    setHoldPlay(v: boolean) {
      holdPlay = v;
    },
  };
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

const baseProps = {
  id: "wb-1",
  code: 'mel: note("c4")\nbass: note("c3")',
  lessonCtx: {
    meter: "4/4" as const,
    loopBars: 4,
    defaultBpm: 120,
    key: { tonic: "C", mode: "major" as const },
  },
  lint: { unlocked: new Set<string>(), lockdown: false },
  views: ["keyboard" as const],
  panels: false,
  analysisDebounceMs: 0,
};

describe("Workbench playback, interaction and layout fixes", () => {
  test("Bug #1: changing Workbench id while playing resets data-playing and clears stale state", async () => {
    const svc = makeServices();
    await act(async () => {
      root.render(
        <WorkbenchServicesProvider value={{ oak: svc.oak, grader: svc.grader }}>
          <Workbench {...baseProps} id="wb-a" />
        </WorkbenchServicesProvider>,
      );
    });
    const wb = () => box.querySelector<HTMLDivElement>('[data-testid="workbench"]');
    const playBtn = () => box.querySelector<HTMLButtonElement>('[data-testid="play-toggle"]');
    await act(async () => {
      playBtn()?.click();
      await Promise.resolve();
    });
    expect(wb()?.dataset.playing).toBe("1");

    // Change Workbench id while playing (dispose does not call onToggle(false)).
    await act(async () => {
      root.render(
        <WorkbenchServicesProvider value={{ oak: svc.oak, grader: svc.grader }}>
          <Workbench {...baseProps} id="wb-b" />
        </WorkbenchServicesProvider>,
      );
    });
    expect(wb()?.dataset.playing).toBe("0");
    expect(svc.editors[0]?.disposed).toBe(true);
    expect(svc.editors).toHaveLength(2);
  });

  test("Bug #3a: practice tempo syncs rate into handle.setCpsScale on init and toggle", async () => {
    const svc = makeServices();
    await act(async () => {
      root.render(
        <WorkbenchServicesProvider value={{ oak: svc.oak, grader: svc.grader }}>
          <Workbench {...baseProps} />
        </WorkbenchServicesProvider>,
      );
    });
    expect(svc.editors[0]?.cpsScales).toContain(1);
    const practiceBtn = [...box.querySelectorAll("button")].find((b) =>
      b.textContent?.includes("Practice 100%"),
    );
    expect(practiceBtn).toBeDefined();
    await act(async () => {
      practiceBtn?.click();
    });
    expect(svc.editors[0]?.cpsScales.at(-1)).toBe(0.85);
  });

  test("Bug #3b: clicking Stop during busy preload cancels the in-flight start cleanly", async () => {
    const svc = makeServices();
    svc.setHoldPlay(true);
    await act(async () => {
      root.render(
        <WorkbenchServicesProvider value={{ oak: svc.oak, grader: svc.grader }}>
          <Workbench {...baseProps} playText />
        </WorkbenchServicesProvider>,
      );
    });
    const playBtn = () => box.querySelector<HTMLButtonElement>('[data-testid="play-toggle"]');
    // Start playback (holds in preload).
    await act(async () => {
      playBtn()?.click();
      await Promise.resolve();
    });
    expect(playBtn()?.getAttribute("aria-busy")).toBe("true");
    expect(playBtn()?.getAttribute("aria-disabled")).toBeNull();
    expect(playBtn()?.getAttribute("aria-label")).toBe("Stop");

    // Clicking Stop while busy must cancel the in-flight start.
    await act(async () => {
      playBtn()?.click();
      await Promise.resolve();
    });
    expect(svc.editors[0]?.stopCalls).toBeGreaterThanOrEqual(1);
    expect(playBtn()?.getAttribute("aria-busy")).toBeNull();
    expect(box.querySelector<HTMLDivElement>('[data-testid="workbench"]')?.dataset.playing).toBe("0");
  });

  test("Bug #3c: Mod-Enter while loopOn routes directly through loop playback without bursting main editor", async () => {
    const svc = makeServices();
    await act(async () => {
      root.render(
        <WorkbenchServicesProvider value={{ oak: svc.oak, grader: svc.grader }}>
          <Workbench {...baseProps} loopRequest={{ seq: 1, region: { from: 1, bars: 2 } }} />
        </WorkbenchServicesProvider>,
      );
    });
    const editorEl = box.querySelector<HTMLDivElement>('[data-testid="editor-root"]');
    expect(editorEl).not.toBeNull();
    await act(async () => {
      editorEl?.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", metaKey: true, bubbles: true }));
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(svc.editors[0]?.playCalls).toBe(0);
    expect(svc.loopLoads.length).toBeGreaterThanOrEqual(1);
    expect(svc.loopPlayCalls).toBeGreaterThanOrEqual(1);
  });

  test("Bug #3d: Typing Keyboard chords stay together synchronously; Escape, editor focus, and Stop typing exit", async () => {
    const svc = makeServices();
    await act(async () => {
      root.render(
        <WorkbenchServicesProvider value={{ oak: svc.oak, grader: svc.grader }}>
          <Workbench {...baseProps} />
        </WorkbenchServicesProvider>,
      );
    });
    const wb = box.querySelector<HTMLDivElement>('[data-testid="workbench"]');
    expect(wb).not.toBeNull();

    // Press K to enter typing mode.
    await act(async () => {
      wb?.dispatchEvent(new KeyboardEvent("keydown", { key: "k", bubbles: true }));
    });
    expect(box.querySelector('[data-testid="stop-typing"]')).not.toBeNull();

    // Press two chord notes synchronously before React re-renders: the 1st note's AbortSignal must NOT be aborted!
    await act(async () => {
      wb?.dispatchEvent(new KeyboardEvent("keydown", { key: "a", bubbles: true }));
      wb?.dispatchEvent(new KeyboardEvent("keydown", { key: "d", bubbles: true }));
    });
    expect(svc.playNotes).toHaveLength(2);
    expect(svc.playNotes[0]?.signal?.aborted).toBe(false);
    expect(svc.playNotes[0]?.signal).toBe(svc.playNotes[1]?.signal);

    // Clicking "Stop typing" exits typing mode.
    await act(async () => {
      box.querySelector<HTMLButtonElement>('[data-testid="stop-typing"]')?.click();
    });
    expect(box.querySelector('[data-testid="stop-typing"]')).toBeNull();

    // Re-enter typing mode and exit via global window Escape (outside workbench target).
    await act(async () => {
      wb?.dispatchEvent(new KeyboardEvent("keydown", { key: "k", bubbles: true }));
    });
    expect(box.querySelector('[data-testid="stop-typing"]')).not.toBeNull();
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    expect(box.querySelector('[data-testid="stop-typing"]')).toBeNull();

    // Re-enter typing mode and exit when focus enters `.cm-editor`.
    await act(async () => {
      wb?.dispatchEvent(new KeyboardEvent("keydown", { key: "k", bubbles: true }));
    });
    expect(box.querySelector('[data-testid="stop-typing"]')).not.toBeNull();
    await act(async () => {
      const cmContent = box.querySelector<HTMLElement>(".cm-content");
      cmContent?.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
    });
    expect(box.querySelector('[data-testid="stop-typing"]')).toBeNull();
  });

  test("Bug #3e: clicking solo chip during temporaryMix toggles from heard mix and clears solo", async () => {
    const svc = makeServices();
    const listeningRef = createRef<WorkbenchListeningHandle | null>();
    await act(async () => {
      root.render(
        <WorkbenchServicesProvider value={{ oak: svc.oak, grader: svc.grader }}>
          <Workbench {...baseProps} listeningRef={listeningRef} />
        </WorkbenchServicesProvider>,
      );
      await new Promise((r) => setTimeout(r, 20));
    });
    // Apply a temporary solo mix on "mel".
    await act(async () => {
      listeningRef.current?.mix({ muted: new Set(), solo: "mel" });
    });
    const soloMel = box.querySelector<HTMLButtonElement>('[data-testid="solo-mel"]');
    expect(soloMel?.getAttribute("aria-pressed")).toBe("true");
    // Clicking solo on "mel" should CLEAR solo (solo: null), not lock it on.
    await act(async () => {
      soloMel?.click();
    });
    expect(soloMel?.getAttribute("aria-pressed")).toBe("false");
    expect(svc.editors[0]?.mutesHistory.at(-1)?.solo).toBeNull();
  });

  test("Bug #3f: Space ignores ARIA interactive roles like role=button and role=slider", async () => {
    const svc = makeServices();
    await act(async () => {
      root.render(
        <WorkbenchServicesProvider value={{ oak: svc.oak, grader: svc.grader }}>
          <Workbench
            {...baseProps}
            toolbar={<div role="slider" aria-valuenow={50} tabIndex={0} data-testid="fake-slider" />}
          />
        </WorkbenchServicesProvider>,
      );
    });
    const slider = box.querySelector<HTMLDivElement>('[data-testid="fake-slider"]');
    await act(async () => {
      slider?.dispatchEvent(new KeyboardEvent("keydown", { key: " ", bubbles: true }));
      await Promise.resolve();
    });
    expect(svc.editors[0]?.playCalls).toBe(0);
  });

  test("Bug #6: staff section ribbon CSS wraps buttons cleanly so 8-section Lead Sheet never clips D Outro", () => {
    const css = readFileSync(resolve(import.meta.dirname, "workbench.css"), "utf8");
    expect(css).toContain(".oak-staff-ribbon .oak-ribbon");
    expect(css).toMatch(/\.oak-staff-ribbon\s+\.oak-ribbon\s*\{[^}]*flex-wrap:\s*wrap/s);
    expect(css).toMatch(/\.oak-staff-ribbon\s+\.oak-ribbon-section\s*\{[^}]*position:\s*static/s);
  });
});
