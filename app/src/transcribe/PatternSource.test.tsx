import { afterAll, afterEach, beforeEach, expect, mock, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import type { TranscribeTransport, TransportState } from "./transport.ts";

if (!GlobalRegistrator.isRegistered) GlobalRegistrator.register();
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const preloadCalls: unknown[] = [];
const rateCalls: number[] = [];
const semiCalls: number[] = [];
const loopCalls: ({ startS: number; endS: number } | null)[] = [];
let lastPatternDeps: Record<string, unknown> | null = null;
const preloadDeferred = Promise.withResolvers<{ missing: string[] }>();

mock.module(new URL("../lib/oak.ts", import.meta.url).pathname, () => ({
  getOak: async () => ({
    preload: (arg: unknown) => {
      preloadCalls.push(arg);
      return preloadDeferred.promise;
    },
    createPatternPlayer: () => ({}),
  }),
  onAudioStop: () => () => {},
  stopAllAudio: () => {},
}));

const fakeState: TransportState = {
  ready: true,
  playing: false,
  time: 0,
  durationS: 8,
  rate: 1,
  semitones: 0,
  cents: null,
  loop: null,
  side: "source",
  mineBlocked: null,
  realism: 0,
  realismApplied: true,
  sourceTracks: [],
};

mock.module(new URL("./transport.ts", import.meta.url).pathname, () => ({
  createAudioTransport: async () => {
    throw new Error("unused");
  },
  createPatternTransport: async (deps: Record<string, unknown>): Promise<TranscribeTransport> => {
    lastPatternDeps = deps;
    return {
      kind: "pattern",
      state: fakeState,
      canSeek: true,
      subscribe: (fn: (s: TransportState) => void) => {
        fn(fakeState);
        return () => {};
      },
      play: async () => {},
      pause: () => {},
      toggle: async () => {},
      seek: () => {},
      setRate: (r: number) => {
        rateCalls.push(r);
      },
      setSemitones: (st: number) => {
        semiCalls.push(st);
      },
      setCents: () => {},
      setLoop: (l: { startS: number; endS: number } | null) => {
        loopCalls.push(l);
      },
      setSide: () => {},
      setMineCode: async () => {},
      setSourceMutes: () => {},
      dispose: () => {},
    };
  },
}));

mock.module(new URL("./SourceView.tsx", import.meta.url).pathname, () => ({
  BarTimeline: () => <div data-testid="fake-bar-timeline" />,
}));

const { act } = await import("react");
const { createRoot } = await import("react-dom/client");
const { KeymapProvider } = await import("../ui/keys/KeymapProvider.tsx");
const { PatternSource } = await import("./PatternSource.tsx");

let box: HTMLDivElement;
let root: ReturnType<typeof createRoot>;

beforeEach(() => {
  preloadCalls.length = 0;
  rateCalls.length = 0;
  semiCalls.length = 0;
  loopCalls.length = 0;
  lastPatternDeps = null;
  fakeState.loop = null;
  fakeState.time = 0;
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

test("PatternSource mounts transport and bar timeline without waiting for oak.preload to settle", async () => {
  await act(async () => {
    root.render(
      <KeymapProvider>
        <PatternSource
          stimulus={{ code: 'note("c4")' }}
          bars={4}
          cps={0.5}
          meter="4/4"
          preload={["piano", "upright", "rd", "bd", "sd"]}
        />
      </KeymapProvider>,
    );
    await new Promise((r) => setTimeout(r, 10));
  });

  // Ready even though preloadDeferred never resolved.
  expect(box.querySelector('[data-testid="pattern-source"]')).not.toBeNull();
  expect(box.querySelector('[data-testid="fake-bar-timeline"]')).not.toBeNull();
  expect(box.querySelector('[aria-label="Loading the source"]')).toBeNull();
  // PatternSource has no code editor, so it omits the A/B Source/Mine/Both switch.
  expect(box.querySelector('[data-testid="tr-ab"]')).toBeNull();
  expect(preloadCalls).toEqual([
    { sounds: [{ s: "piano" }, { s: "upright" }, { s: "rd" }, { s: "bd" }, { s: "sd" }] },
  ]);
});

test("PatternSource passes direct setRate and setSemitones values to transport", async () => {
  await act(async () => {
    root.render(
      <KeymapProvider>
        <PatternSource stimulus={{ code: 'note("c4")' }} bars={4} cps={0.5} meter="4/4" />
      </KeymapProvider>,
    );
    await new Promise((r) => setTimeout(r, 10));
  });

  // Pressing Home on the Speed slider jumps directly to min (0.25) rather than stepping by 1 step (0.95).
  const speedSlider = box.querySelector<HTMLElement>('[data-testid="transport-rate"] [role="slider"]');
  expect(speedSlider).not.toBeNull();
  act(() => {
    speedSlider?.dispatchEvent(new KeyboardEvent("keydown", { key: "Home", bubbles: true }));
  });
  expect(rateCalls).toEqual([0.25]);

  // Pitch nudge passes the target semitone value directly.
  const pitchUp = box.querySelector<HTMLButtonElement>('button[aria-label="Pitch up (=)"]');
  expect(pitchUp).not.toBeNull();
  act(() => pitchUp?.click());
  expect(semiCalls).toEqual([1]);
});

test("PatternSource autoFocus does not steal focus from an already-focused input", async () => {
  const external = document.createElement("input");
  document.body.appendChild(external);
  external.focus();
  expect(document.activeElement).toBe(external);
  try {
    await act(async () => {
      root.render(
        <KeymapProvider>
          <PatternSource stimulus={{ code: 'note("c4")' }} bars={4} cps={0.5} meter="4/4" autoFocus />
        </KeymapProvider>,
      );
      await new Promise((r) => setTimeout(r, 10));
    });
    expect(document.activeElement).toBe(external);
  } finally {
    external.remove();
  }
});

test("PatternSource passes grid/pickup to TransportControls, wires stopPlayer, and keeps loop when ] is pressed at 0:00", async () => {
  fakeState.loop = { startS: 0, endS: 4 };
  fakeState.time = 0;
  await act(async () => {
    root.render(
      <KeymapProvider>
        <PatternSource stimulus={{ code: 'note("c4")', tracks: [] }} bars={4} cps={0.5} meter="4/4" />
      </KeymapProvider>,
    );
    await new Promise((r) => setTimeout(r, 10));
  });

  expect(typeof lastPatternDeps?.stopPlayer).toBe("function");
  const loopBtn = box.querySelector<HTMLButtonElement>('[data-testid="tr-loop"]');
  expect(loopBtn?.textContent).toContain("bars 1–2");

  const setB = box.querySelector<HTMLButtonElement>(
    'button[aria-label="Set the loop end at the playhead (])"]',
  );
  expect(setB).not.toBeNull();
  act(() => setB?.click());
  expect(loopCalls).toEqual([]);
});
