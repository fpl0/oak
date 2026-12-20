import { afterAll, afterEach, beforeEach, expect, mock, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";

if (!GlobalRegistrator.isRegistered) GlobalRegistrator.register();
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

let stopListeners: (() => void)[] = [];
let loadGate: (() => void) | null = null;
let playGate: (() => void) | null = null;
const fakePlayer = {
  playing: false,
  stopCalls: 0,
  playCalls: 0,
  disposeCalls: 0,
  setLoop: mock(() => {}),
  setRate: mock(() => {}),
  load: async () => {
    if (loadGate) {
      await new Promise<void>((resolve) => {
        const done = loadGate;
        loadGate = null;
        done?.();
        // Wait until test releases loadRelease
        loadRelease = resolve;
      });
    }
    return { ok: true, tracks: [] };
  },
  play: async () => {
    fakePlayer.playCalls++;
    if (playGate) {
      await new Promise<void>((resolve) => {
        const done = playGate;
        playGate = null;
        done?.();
        playRelease = resolve;
      });
    }
    fakePlayer.playing = true;
  },
  stop: () => {
    fakePlayer.stopCalls++;
    fakePlayer.playing = false;
  },
  dispose: () => {
    fakePlayer.disposeCalls++;
    fakePlayer.playing = false;
  },
};
let loadRelease: (() => void) | null = null;
let playRelease: (() => void) | null = null;

function fireAudioStop() {
  const cbs = [...stopListeners];
  stopListeners = [];
  for (const cb of cbs) cb();
}

mock.module(new URL("../lib/oak.ts", import.meta.url).pathname, () => ({
  getOak: async () => ({
    unlock: async () => true,
    createPatternPlayer: () => fakePlayer,
    transport: { activeEditorId: null },
    coordinator: { subscribe: () => () => {} },
  }),
  onAudioStop: (request: AbortController, stopped: () => void) => {
    const fn = () => {
      request.abort();
      stopped();
    };
    stopListeners.push(fn);
    return () => {
      stopListeners = stopListeners.filter((x) => x !== fn);
    };
  },
}));
mock.module(new URL("../lib/listening-plan.ts", import.meta.url).pathname, () => ({
  interruptListeningPlan: () => {},
}));
mock.module(new URL("../lib/playing-phrase.ts", import.meta.url).pathname, () => ({
  playingPhrase: () => ({
    close: () => {},
    continueLoop: () => {},
    finishLoop: (bars: number) => bars,
  }),
}));

const { act } = await import("react");
const { createRoot } = await import("react-dom/client");
const { SourcePlayer } = await import("./source-player.tsx");

let container: HTMLDivElement;
let root: ReturnType<typeof createRoot>;

beforeEach(() => {
  stopListeners = [];
  loadGate = null;
  playGate = null;
  loadRelease = null;
  playRelease = null;
  fakePlayer.playing = false;
  fakePlayer.stopCalls = 0;
  fakePlayer.playCalls = 0;
  fakePlayer.disposeCalls = 0;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

afterAll(async () => {
  await GlobalRegistrator.unregister();
});

test("Panic Stop cancels an in-flight load without starting playback", async () => {
  let loadStarted!: () => void;
  const loading = new Promise<void>((r) => {
    loadStarted = r;
  });
  loadGate = loadStarted;

  act(() => {
    root.render(<SourcePlayer code='note("c4 e4")' bars={1} rates={[1]} noun="tune" />);
  });

  const btn = container.querySelector<HTMLButtonElement>('[data-testid="play-source"]');
  expect(btn).not.toBeNull();
  act(() => {
    btn?.click();
  });
  await loading;
  expect(btn?.textContent).toContain("Cancel loading");

  act(() => {
    fireAudioStop();
  });
  await act(async () => {
    loadRelease?.();
    await Promise.resolve();
  });

  expect(fakePlayer.playCalls).toBe(0);
  expect(fakePlayer.playing).toBe(false);
  expect(btn?.dataset.playing).toBe("0");
  expect(btn?.textContent).toContain("Play the tune");
});

test("stopping while player.play() is pending stops the player once play() resolves", async () => {
  let playStarted!: () => void;
  const playing = new Promise<void>((r) => {
    playStarted = r;
  });
  playGate = playStarted;

  act(() => {
    root.render(<SourcePlayer code='note("c4 e4")' bars={1} rates={[1]} noun="tune" />);
  });

  const btn = container.querySelector<HTMLButtonElement>('[data-testid="play-source"]');
  act(() => {
    btn?.click();
  });
  await playing;

  // Cancel while play() is still pending.
  act(() => {
    btn?.click();
  });
  const stopsBefore = fakePlayer.stopCalls;

  await act(async () => {
    playRelease?.();
    await Promise.resolve();
  });

  expect(fakePlayer.stopCalls).toBeGreaterThan(stopsBefore);
  expect(fakePlayer.playing).toBe(false);
  expect(btn?.dataset.playing).toBe("0");
});

test("unmounting while player.play() is pending stops the player once play() resolves", async () => {
  let playStarted!: () => void;
  const playing = new Promise<void>((r) => {
    playStarted = r;
  });
  playGate = playStarted;

  act(() => {
    root.render(<SourcePlayer code='note("c4 e4")' bars={1} rates={[1]} noun="tune" />);
  });

  const btn = container.querySelector<HTMLButtonElement>('[data-testid="play-source"]');
  act(() => {
    btn?.click();
  });
  await playing;

  await act(async () => {
    root.unmount();
  });
  const stopsBefore = fakePlayer.stopCalls;

  await act(async () => {
    playRelease?.();
    await Promise.resolve();
  });

  expect(fakePlayer.stopCalls).toBeGreaterThan(stopsBefore);
  expect(fakePlayer.playing).toBe(false);
});
