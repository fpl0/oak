import { afterAll, beforeAll, describe, expect, mock, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";

GlobalRegistrator.register();
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

let pos = 0;
let playing = false;
let playHook: (() => Promise<void>) | null = null;
let stopCalls = 0;
let interruptCalls = 0;
const fakePlayer = {
  get playing() {
    return playing;
  },
  load: async () => ({ ok: true as const, diagnostics: [] }),
  setLoop: () => {},
  setEnd: () => {},
  setMutes: () => {},
  play: async () => {
    if (playHook) await playHook();
    playing = true;
  },
  stop: () => {
    stopCalls++;
    playing = false;
  },
  dispose: () => {
    playing = false;
  },
  position: () => pos,
};

mock.module(new URL("./oak.ts", import.meta.url).pathname, () => ({
  getOak: async () => ({
    unlock: async () => true,
    sounds: () => [],
    soundsIn: () => [],
    preload: async () => {},
    createPatternPlayer: () => fakePlayer,
    transport: { activeEditorId: "ed1", audibleCycle: () => pos },
    coordinator: { get: () => ({ activeId: null }) },
  }),
}));
mock.module(new URL("./listening-plan.ts", import.meta.url).pathname, () => ({
  interruptListeningPlan: () => {
    interruptCalls++;
  },
  stopListeningPlan: () => () => {},
}));

const { act } = await import("react");
const { createRoot } = await import("react-dom/client");
const { usePreview } = await import("./use-preview.ts");

let container: HTMLDivElement;
beforeAll(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
});
afterAll(async () => {
  await GlobalRegistrator.unregister();
});

describe("usePreview callback freshness", () => {
  test("invokes updated onPosition and onFinish callbacks instead of stale start-of-playback closures", async () => {
    const events: string[] = [];
    let toggleFn!: (clip: never) => Promise<void>;

    function Harness({ tag }: { tag: string }) {
      const p = usePreview(
        (id) => events.push(`finish:${tag}:${id}`),
        (b) => events.push(`pos:${tag}:${b}`),
      );
      toggleFn = p.toggle as (clip: never) => Promise<void>;
      return null;
    }

    const root = createRoot(container);
    act(() => root.render(<Harness tag="v1" />));

    pos = 0.25;
    await act(async () => {
      await toggleFn({
        id: "clip-1",
        name: "Test",
        bars: 2,
        code: 's("bd")',
        bpm: 120,
        meter: "4/4",
      } as never);
    });

    // Update callbacks mid-playback
    act(() => root.render(<Harness tag="v2" />));
    pos = 0.75;
    await act(async () => {
      await new Promise((r) => setTimeout(r, 70));
    });
    expect(events.some((e) => e === "pos:v2:0.75")).toBe(true);

    // Finish playback -> must invoke v2 onFinish, not v1
    pos = 2.1;
    await act(async () => {
      await new Promise((r) => setTimeout(r, 70));
    });
    expect(events).toContain("finish:v2:clip-1");
    expect(events.some((e) => e.startsWith("finish:v1:"))).toBe(false);

    act(() => root.unmount());
  });

  test("cancelling while player.play() is in flight stops the player and interrupts the listening plan", async () => {
    let toggleFn!: (clip: never) => Promise<void>;
    let stopFn!: () => void;

    function Harness() {
      const p = usePreview();
      toggleFn = p.toggle as (clip: never) => Promise<void>;
      stopFn = p.stop;
      return null;
    }

    const root = createRoot(container);
    act(() => root.render(<Harness />));

    stopCalls = 0;
    interruptCalls = 0;
    let releasePlay!: () => void;
    playHook = () =>
      new Promise<void>((resolve) => {
        releasePlay = resolve;
      });

    let togglePromise!: Promise<void>;
    await act(async () => {
      togglePromise = toggleFn({
        id: "clip-race",
        name: "Race",
        bars: 2,
        code: 's("bd")',
        bpm: 120,
        meter: "4/4",
      } as never);
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });

    // interruptListeningPlan was called once before player.play(); now cancel before play resolves.
    const beforeCancel = interruptCalls;
    expect(beforeCancel).toBe(1);
    act(() => stopFn());
    await act(async () => {
      releasePlay();
      await togglePromise;
    });

    expect(stopCalls).toBe(1);
    expect(interruptCalls).toBe(2);
    expect(playing).toBe(false);

    playHook = null;
    act(() => root.unmount());
  });
});
