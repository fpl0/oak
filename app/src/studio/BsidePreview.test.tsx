import { afterAll, afterEach, beforeAll, describe, expect, mock, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { createCoordinator } from "../../../packages/strudel/src/coordinator.ts";

GlobalRegistrator.register();
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

let coordinator = createCoordinator();
let startedSources: { stop: ReturnType<typeof mock>; onended: (() => void) | null }[] = [];
const playEventsCalls: { exclusive?: boolean }[] = [];
let clickStops = 0;

function fakeCtx() {
  return {
    currentTime: 0,
    outputLatency: 0,
    baseLatency: 0,
    createBuffer: () => ({ copyToChannel: () => {} }),
    createBufferSource: () => {
      const src = {
        buffer: null as unknown,
        onended: null as (() => void) | null,
        connect: () => {},
        disconnect: () => {},
        start: () => {},
        stop: mock(() => {}),
      };
      startedSources.push(src);
      return src;
    },
  };
}

let fakeOak = {
  coordinator,
  ctx: fakeCtx(),
  master: { input: {} },
  unlock: async () => true,
  preload: async () => {},
  playEvents: (_plan: unknown, opts: { exclusive?: boolean }) => {
    playEventsCalls.push(opts);
    // Mimic real playEvents: exclusive defaults to true and claims the coordinator.
    if (opts.exclusive ?? true) {
      coordinator.claim({ id: "plan:clicks", kind: "plan", stop: () => {} });
    }
    return {
      stop: () => {
        clickStops++;
      },
    };
  },
};

mock.module("@oak/strudel/offline", () => ({
  renderPiece: async () => ({
    left: new Float32Array(44100).fill(0.1),
    right: new Float32Array(44100).fill(0.1),
    sampleRate: 44100,
    cps: 0.5,
    bars: 2,
    durationS: 4,
    tailS: 0,
  }),
  PieceRenderError: class PieceRenderError extends Error {
    code = "aborted";
  },
}));
mock.module(new URL("../lib/content.ts", import.meta.url).pathname, () => ({
  loadContent: async () => ({}),
  contentQuery: { queryKey: ["content"], queryFn: async () => ({}) },
  useContent: () => ({ data: undefined, isPending: false, isError: false }),
}));
mock.module(new URL("../lib/oak.ts", import.meta.url).pathname, () => ({
  getOak: async () => fakeOak,
  stopAllAudio: () => {},
}));
mock.module(new URL("../lib/queries.ts", import.meta.url).pathname, () => ({
  useCourseProgress: () => ({ data: undefined }),
}));

const { act } = await import("react");
const { createRoot } = await import("react-dom/client");
const { BsidePreview } = await import("./BsidePreview.tsx");

let container: HTMLDivElement;
let root: ReturnType<typeof createRoot>;

beforeAll(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
});

afterEach(() => {
  act(() => root?.unmount());
  coordinator = createCoordinator();
  startedSources = [];
  playEventsCalls.length = 0;
  clickStops = 0;
  fakeOak = {
    coordinator,
    ctx: fakeCtx(),
    master: { input: {} },
    unlock: async () => true,
    preload: async () => {},
    playEvents: (_plan: unknown, opts: { exclusive?: boolean }) => {
      playEventsCalls.push(opts);
      if (opts.exclusive ?? true) {
        coordinator.claim({ id: "plan:clicks", kind: "plan", stop: () => {} });
      }
      return {
        stop: () => {
          clickStops++;
        },
      };
    },
  };
});

afterAll(async () => {
  await GlobalRegistrator.unregister();
});

const playBtn = () =>
  [...container.querySelectorAll<HTMLButtonElement>("button")].find(
    (b) => b.textContent?.includes("Hear it once") || b.textContent?.includes("Stop"),
  );

describe("BsidePreview coordinator integration", () => {
  test("claims oak.coordinator without self-eviction on count-in clicks, stops on editor claim, and releases on end/unmount", async () => {
    root = createRoot(container);
    act(() =>
      root.render(
        <BsidePreview
          title="My B-side"
          code='drums: s("bd")'
          bars={2}
          meter="5/8"
          defaultBpm={100}
          pickupStart={0}
          band={null}
          keySpec={null}
        />,
      ),
    );

    await act(async () => {
      playBtn()?.click();
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });

    // Lead-in clicks must be non-exclusive so BsidePreview retains its own coordinator claim.
    expect(playEventsCalls.at(-1)?.exclusive).toBe(false);
    expect(coordinator.get().kind).toBe("external");
    expect(coordinator.get().activeId).toMatch(/^bside-preview-/);
    expect(startedSources).toHaveLength(1);
    expect(playBtn()?.textContent).toContain("Stop");

    // Another player claiming the coordinator stops both source and clicks.
    let releaseEditor = () => {};
    act(() => {
      releaseEditor = coordinator.claim({ id: "editor-1", kind: "editor", stop: () => {} });
    });
    expect(startedSources[0]?.stop).toHaveBeenCalledTimes(1);
    expect(clickStops).toBe(1);
    expect(playBtn()?.textContent).toContain("Hear it once");
    releaseEditor();

    // Start again and unmount -> stops source and releases coordinator.
    await act(async () => {
      playBtn()?.click();
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(coordinator.get().kind).toBe("external");
    act(() => root.unmount());
    expect(startedSources[1]?.stop).toHaveBeenCalledTimes(1);
    expect(coordinator.get().activeId).toBeNull();
  });
});
