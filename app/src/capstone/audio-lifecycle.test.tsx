// Verifies async audio lifecycle guards in HearSketch and MixCard:
// - HearSketch never starts playback after unmount or sketch change while awaiting getOak/unlock/load/play.
// - MixCard disposes its MasterMeter on unmount, aborts if unmounted during unlock(), and clears stale readings on code edit.
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, mock, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";

GlobalRegistrator.register();
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

mock.module(
  `${new URL("../../../packages/audio/src/worklets/pitch.worklet.ts", import.meta.url).pathname}?worker&url`,
  () => ({ default: "/pitch.worklet.js" }),
);
mock.module(new URL("../lib/content.ts", import.meta.url).pathname, () => ({
  loadContent: async () => ({}),
  contentQuery: { queryKey: ["content"], queryFn: async () => ({}) },
  useContent: () => ({ data: undefined, isPending: false, isError: false }),
}));
mock.module(new URL("./x1/songs.ts", import.meta.url).pathname, () => ({
  songSlug: (id: string) => id.replace(/^song\./, ""),
  loadSong: async () => null,
  songQuery: () => ({ queryKey: ["song"], queryFn: async () => null }),
  songWritten: () => false,
  useSong: () => ({ data: null, isPending: false, isError: false }),
  loadPhrase1Rhythm: async () => null,
  usePhrase1Rhythm: () => ({ data: null, isPending: false, isError: false }),
}));
mock.module(new URL("../lib/grader-client.ts", import.meta.url).pathname, () => ({
  analyzeCode: async () => ({ ok: true, events: [] }),
  graderHost: async () => ({}),
  gradeInBrowser: async () => ({}),
  lintInBrowser: async () => ({ ok: true, diagnostics: [] }),
  disposeGraderHost: async () => {},
}));

function deferred<T>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

import { createCoordinator } from "../../../packages/strudel/src/coordinator.ts";

let unlockGate = deferred<boolean>();
let loadGate = deferred<{ ok: boolean; cps: number; diagnostics: { message: string }[] }>();
let playGate: ReturnType<typeof deferred<void>> | null = null;
let playCalls = 0;
let stopCalls = 0;
let disposeCalls = 0;
let coordinator = createCoordinator();
let playerSeq = 0;

let meterCreated = 0;
let meterDisposed = 0;
let meterStopped = 0;
let measureGate = deferred<{
  seconds: number;
  levelDb: number;
  inPeakDb: number;
  outPeakDb: number;
  limiter: { state: "resting" };
}>();

const fakeOak = {
  ctx: {},
  master: { input: {}, analyser: {} },
  transport: { cps: () => 0.5 },
  get coordinator() {
    return coordinator;
  },
  stopAll: () => {
    coordinator.stopAll();
  },
  unlock: () => unlockGate.promise,
  createPatternPlayer: () => {
    const id = `player-${++playerSeq}`;
    let playing = false;
    let releaseClaim: (() => void) | null = null;
    return {
      get playing() {
        return playing;
      },
      load: () => loadGate.promise,
      setLoop: () => {},
      play: async () => {
        if (playGate) await playGate.promise;
        playCalls++;
        playing = true;
        releaseClaim = coordinator.claim({
          id,
          kind: "pattern-player",
          stop: () => {
            playing = false;
          },
        });
      },
      stop: () => {
        stopCalls++;
        playing = false;
        releaseClaim?.();
        releaseClaim = null;
      },
      dispose: () => {
        disposeCalls++;
        playing = false;
        releaseClaim?.();
        releaseClaim = null;
      },
    };
  },
};

const realOak = await import("../lib/oak.ts");
mock.module(new URL("../lib/oak.ts", import.meta.url).pathname, () => ({
  ...realOak,
  getOak: async () => fakeOak,
}));
const realMasterMeter = await import("@oak/audio/master-meter");
mock.module("@oak/audio/master-meter", () => ({
  ...realMasterMeter,
  createMasterMeter: () => {
    meterCreated++;
    let measuring = false;
    return {
      get measuring() {
        return measuring;
      },
      measure: async () => {
        measuring = true;
        try {
          return await measureGate.promise;
        } finally {
          measuring = false;
        }
      },
      stop: () => {
        meterStopped++;
        measuring = false;
      },
      dispose: () => {
        meterDisposed++;
        measuring = false;
      },
    };
  },
}));
const realServices = await import("../workbench/services.tsx");
mock.module(new URL("../workbench/services.tsx", import.meta.url).pathname, () => ({
  ...realServices,
  useWorkbenchServices: () => ({ oak: fakeOak }),
}));

const { act } = await import("react");
const { createRoot } = await import("react-dom/client");
const { HearSketch } = await import("./CapstoneScreen.tsx");
const { DevicesCard } = await import("./DevicesCard.tsx");
const { MixCard } = await import("./TrackCards.tsx");
const { RhythmSkeleton } = await import("./x1/X1Workspace.tsx");
const { useShell } = await import("../lib/shell-store.ts");

const EMPTY_NORMALIZED = {
  byTrack: { drums: [{ midi: null, onset: 0, end: 0.5, gain: 0.8, velocity: 1 }] },
  events: [],
  tracks: ["drums"],
} as never;

let container: HTMLDivElement;
let root: ReturnType<typeof createRoot>;

beforeAll(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
});
beforeEach(() => {
  unlockGate = deferred();
  loadGate = deferred();
  playGate = null;
  measureGate = deferred();
  coordinator = createCoordinator();
  playerSeq = 0;
  playCalls = 0;
  stopCalls = 0;
  disposeCalls = 0;
  meterCreated = 0;
  meterDisposed = 0;
  meterStopped = 0;
  useShell.getState().setNowPlaying(null);
});
afterEach(() => {
  act(() => root?.unmount());
});
afterAll(async () => {
  await GlobalRegistrator.unregister();
});

describe("HearSketch async lifecycle", () => {
  test("unmounting while load() is pending disposes player and never calls play()", async () => {
    root = createRoot(container);
    act(() => {
      root.render(<HearSketch code='s("bd sd")' />);
    });

    const btn = container.querySelector<HTMLButtonElement>('[data-testid="hear-sketch"]');
    expect(btn).not.toBeNull();
    act(() => {
      btn?.click();
    });
    await act(async () => {
      unlockGate.resolve(true);
      await Promise.resolve();
    });

    // Unmount while player.load() is still pending.
    act(() => {
      root.unmount();
    });
    expect(disposeCalls).toBe(1);

    await act(async () => {
      loadGate.resolve({ ok: true, cps: 0.5 });
      await Promise.resolve();
    });
    expect(playCalls).toBe(0);
  });

  test("switching code while load() is pending stops stale player and never calls play()", async () => {
    root = createRoot(container);
    act(() => {
      root.render(<HearSketch code='s("bd sd")' />);
    });

    act(() => {
      container.querySelector<HTMLButtonElement>('[data-testid="hear-sketch"]')?.click();
    });
    await act(async () => {
      unlockGate.resolve(true);
      await Promise.resolve();
    });

    // Switch sketch before load finishes.
    act(() => {
      root.render(<HearSketch code='s("hh*4")' />);
    });
    const stopsBefore = stopCalls;

    await act(async () => {
      loadGate.resolve({ ok: true, cps: 0.5 });
      await Promise.resolve();
    });
    expect(playCalls).toBe(0);
    expect(stopCalls).toBeGreaterThan(stopsBefore);
  });

  test("coordinates with nowPlaying and clears playing state on stopAllAudio()", async () => {
    let competingStopped = 0;
    useShell.getState().setNowPlaying({
      label: "Other player",
      stop: () => {
        competingStopped++;
      },
    });

    root = createRoot(container);
    act(() => {
      root.render(<HearSketch code='s("bd sd")' />);
    });

    const btn = () => container.querySelector<HTMLButtonElement>('[data-testid="hear-sketch"]');
    act(() => {
      btn()?.click();
    });
    expect(competingStopped).toBe(1);
    expect(useShell.getState().nowPlaying).not.toBeNull();

    await act(async () => {
      unlockGate.resolve(true);
      await Promise.resolve();
      loadGate.resolve({ ok: true, cps: 0.5 });
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(playCalls).toBe(1);
    expect(btn()?.getAttribute("aria-pressed")).toBe("true");
    expect(btn()?.textContent).toContain("Stop");

    // Panic stop immediately clears playing state and stops the player.
    const stopsBefore = stopCalls;
    act(() => {
      realOak.stopAllAudio();
    });
    expect(stopCalls).toBeGreaterThan(stopsBefore);
    expect(btn()?.getAttribute("aria-pressed")).toBe("false");
    expect(btn()?.textContent).toContain("Hear four bars");
    expect(useShell.getState().nowPlaying).toBeNull();
  });
});

describe("MixCard meter lifecycle and stale reading guard", () => {
  test("unmounting during unlock() never creates a meter; editing code clears reading and disposes meter", async () => {
    root = createRoot(container);
    act(() => {
      root.render(<MixCard n={EMPTY_NORMALIZED} bars={4} code='drums: s("bd")' band={null} songKey={null} />);
    });

    // Click Measure while unlock() is pending, then unmount before unlock resolves.
    act(() => {
      container.querySelector<HTMLButtonElement>('[data-testid="mix-measure"]')?.click();
    });
    act(() => {
      root.unmount();
    });
    await act(async () => {
      unlockGate.resolve(true);
      await Promise.resolve();
    });
    expect(meterCreated).toBe(0);

    // Mount fresh, complete a measurement, verify reading shows, edit code → reading clears & meter disposes.
    unlockGate = deferred();
    measureGate = deferred();
    root = createRoot(container);
    act(() => {
      root.render(<MixCard n={EMPTY_NORMALIZED} bars={4} code='drums: s("bd")' band={null} songKey={null} />);
    });
    act(() => {
      container.querySelector<HTMLButtonElement>('[data-testid="mix-measure"]')?.click();
    });
    await act(async () => {
      unlockGate.resolve(true);
      await Promise.resolve();
    });
    await act(async () => {
      measureGate.resolve({
        seconds: 12,
        levelDb: -14,
        inPeakDb: -2,
        outPeakDb: -1,
        limiter: { state: "resting" },
      });
      await Promise.resolve();
    });
    expect(meterCreated).toBe(1);
    expect(container.querySelector('[data-testid="mix-reading"]')).not.toBeNull();

    // Edit code: reading disappears immediately and meter is disposed.
    act(() => {
      root.render(
        <MixCard n={EMPTY_NORMALIZED} bars={4} code='drums: s("bd sd")' band={null} songKey={null} />,
      );
    });
    expect(container.querySelector('[data-testid="mix-reading"]')).toBeNull();
    expect(meterDisposed).toBe(1);

    // Remeasure and unmount: unmount calls dispose(), not just stop().
    unlockGate = deferred();
    measureGate = deferred();
    act(() => {
      container.querySelector<HTMLButtonElement>('[data-testid="mix-measure"]')?.click();
    });
    await act(async () => {
      unlockGate.resolve(true);
      await Promise.resolve();
    });
    const disposedBeforeUnmount = meterDisposed;
    act(() => {
      root.unmount();
    });
    expect(meterDisposed).toBe(disposedBeforeUnmount + 1);
    expect(meterStopped).toBe(0);
  });
});

describe("DevicesCard audio lifecycle", () => {
  const rows = [
    {
      device: "pedal",
      title: "Pedal tone",
      definition: "Hold one bass note while chords move.",
      term: "term.pedal",
      taught: "U09.L02",
      lines: [{ trackId: "t1", title: "Side A Track", bar: 1, barsText: "bars 1–2" }],
    },
  ] as never;
  const pieces = {
    track: () => ({ code: 'mel: n("0 2 4").scale("C4:major").s("piano")', bars: 4 }),
    term: () => null,
  };

  test("unmounting during load never plays; collapsing accordion, panic stop, and coordinator takeover stop cleanly", async () => {
    root = createRoot(container);
    act(() => {
      root.render(<DevicesCard rows={rows} pending={false} pieces={pieces} defaultOpen />);
    });

    // Click play, resolve unlock, then unmount while load is pending -> never calls play().
    act(() => {
      container.querySelector<HTMLButtonElement>('[data-testid="device-play"]')?.click();
    });
    await act(async () => {
      unlockGate.resolve(true);
      await Promise.resolve();
    });
    act(() => root.unmount());
    await act(async () => {
      loadGate.resolve({ ok: true, cps: 0.5, diagnostics: [] });
      await Promise.resolve();
    });
    expect(playCalls).toBe(0);

    // Mount fresh, play, verify nowPlaying and coordinator takeover reset UI.
    unlockGate = deferred();
    loadGate = deferred();
    root = createRoot(container);
    act(() => {
      root.render(<DevicesCard rows={rows} pending={false} pieces={pieces} defaultOpen />);
    });
    const chip = () => container.querySelector<HTMLButtonElement>('[data-testid="device-play"]');
    act(() => chip()?.click());
    await act(async () => {
      unlockGate.resolve(true);
      await Promise.resolve();
      loadGate.resolve({ ok: true, cps: 0.5, diagnostics: [] });
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(playCalls).toBe(1);
    expect(chip()?.getAttribute("aria-pressed")).toBe("true");
    expect(useShell.getState().nowPlaying?.label).toBe("Device example");

    // Coordinator takeover (e.g. editor starts) clears playing state and nowPlaying.
    act(() => {
      coordinator.claim({ id: "editor-1", kind: "editor", stop: () => {} });
    });
    expect(chip()?.getAttribute("aria-pressed")).toBe("false");
    expect(useShell.getState().nowPlaying).toBeNull();

    // Start again and collapse accordion -> stops playback immediately.
    unlockGate = deferred();
    loadGate = deferred();
    act(() => chip()?.click());
    await act(async () => {
      unlockGate.resolve(true);
      await Promise.resolve();
      loadGate.resolve({ ok: true, cps: 0.5, diagnostics: [] });
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(chip()?.getAttribute("aria-pressed")).toBe("true");
    const stopsBefore = stopCalls;
    act(() => {
      container.querySelector<HTMLButtonElement>("#cap-devices button")?.click();
    });
    expect(stopCalls).toBeGreaterThan(stopsBefore);
    expect(useShell.getState().nowPlaying).toBeNull();
  });
});

describe("RhythmSkeleton audio lifecycle", () => {
  test("guards double-click, unmounting during play, panic stop, and coordinator takeover", async () => {
    root = createRoot(container);
    act(() => {
      root.render(<RhythmSkeleton code='setcpm(84/4)\ns("bd ~ sd ~")' />);
    });
    const btn = () => container.querySelector<HTMLButtonElement>('[data-testid="x1-skeleton"] button');

    // Synchronous double-click while unlock is pending only starts one player.
    act(() => {
      btn()?.click();
      btn()?.click();
    });
    await act(async () => {
      unlockGate.resolve(true);
      await Promise.resolve();
      loadGate.resolve({ ok: true, cps: 0.35, diagnostics: [] });
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(playCalls).toBe(1);
    expect(btn()?.textContent).toBe("Stop the rhythm");
    expect(useShell.getState().nowPlaying?.label).toBe("Phrase 1 rhythm");

    // Coordinator takeover clears "Stop the rhythm" back to "Play the rhythm".
    act(() => {
      coordinator.claim({ id: "editor-2", kind: "editor", stop: () => {} });
    });
    expect(btn()?.textContent).toBe("Play the rhythm");
    expect(useShell.getState().nowPlaying).toBeNull();

    // Start again and hit panic stop (stopAllAudio) -> clears UI cleanly.
    unlockGate = deferred();
    loadGate = deferred();
    act(() => btn()?.click());
    await act(async () => {
      unlockGate.resolve(true);
      await Promise.resolve();
      loadGate.resolve({ ok: true, cps: 0.35, diagnostics: [] });
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(btn()?.textContent).toBe("Stop the rhythm");
    act(() => realOak.stopAllAudio());
    expect(btn()?.textContent).toBe("Play the rhythm");
    expect(useShell.getState().nowPlaying).toBeNull();

    // Unmount while play() is still resolving -> stops & disposes the orphan player once play resolves.
    unlockGate = deferred();
    loadGate = deferred();
    playGate = deferred();
    act(() => btn()?.click());
    await act(async () => {
      unlockGate.resolve(true);
      await Promise.resolve();
      loadGate.resolve({ ok: true, cps: 0.35, diagnostics: [] });
      await Promise.resolve();
    });
    const stopsBeforeUnmount = stopCalls;
    act(() => root.unmount());
    await act(async () => {
      playGate?.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(stopCalls).toBeGreaterThan(stopsBeforeUnmount);
  });
});
