import { afterAll, beforeAll, describe, expect, mock, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import type { EditorHandle, OakStrudel } from "@oak/strudel";
import { act } from "react";
import { createRoot } from "react-dom/client";

GlobalRegistrator.register();
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

mock.module(new URL("../lib/content.ts", import.meta.url).pathname, () => ({
  loadContent: async () => ({ toolbox: [] }),
  useContent: () => ({ data: undefined }),
}));

const { stopAllAudio } = await import("../lib/oak.ts");
const { useKeyPreview } = await import("./use-key-preview.ts");
type KeyPreview = ReturnType<typeof useKeyPreview>;

let container: HTMLDivElement;
beforeAll(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
});
afterAll(async () => {
  await GlobalRegistrator.unregister();
});

const settle = () =>
  act(async () => {
    for (let i = 0; i < 10; i++) await new Promise((r) => setTimeout(r, 0));
  });

describe("useKeyPreview", () => {
  test("lift() resets loop to null after preview() with firstBarOnly, and stopAllAudio cancels in-flight load", async () => {
    const loops: unknown[] = [];
    let plays = 0;
    let loadGate: (() => void) | null = null;
    const player = {
      playing: false,
      setLoop: (l: unknown) => loops.push(l),
      setMutes: () => {},
      setRate: () => {},
      load: async () => {
        if (loadGate) {
          await new Promise<void>((r) => {
            loadGate = r;
          });
        }
        return { ok: true as const, diagnostics: [] };
      },
      play: async () => {
        player.playing = true;
        plays++;
      },
      stop: () => {
        player.playing = false;
      },
      dispose: () => {
        player.playing = false;
      },
    };
    const oak = {
      unlock: async () => true,
      createPatternPlayer: () => player,
      coordinator: { subscribe: () => () => {}, get: () => ({ activeId: null }) },
      stopAll: () => {
        player.playing = false;
      },
    } as unknown as OakStrudel;
    const handle = {
      disposed: false,
      getCode: () => 'n("0 2 4 2").scale("C4:major")',
      stop: () => {},
      play: async () => {},
      view: { dispatch: () => {} },
    } as unknown as EditorHandle;

    let api!: KeyPreview;
    function Harness() {
      api = useKeyPreview({
        oak,
        handle,
        pieceKey: { tonic: "C", mode: "major" },
        bars: 2,
        cps: 0.5,
        lint: {
          profile: "content",
          unlocked: new Set(),
          allowPreview: true,
          meter: "4/4",
          key: { tonic: "C", mode: "major" },
        },
        readOnly: false,
        firstBarOnly: true,
      });
      return null;
    }

    const root = createRoot(container);
    act(() => root.render(<Harness />));

    // 1. preview sets 1-bar loop
    act(() => api.preview({ tonic: "G", mode: "major" }));
    await settle();
    expect(loops.at(-1)).toEqual({ fromBar: 0, bars: 1 });
    expect(plays).toBe(1);

    // 2. lift clears the stale 1-bar loop before playing
    act(() => api.lift(1));
    await settle();
    expect(loops.at(-1)).toBeNull();
    expect(plays).toBe(2);

    // 3. stopAllAudio during an in-flight load cancels playback
    loadGate = () => {};
    act(() => api.lift(2));
    await settle();
    act(() => stopAllAudio());
    const release = loadGate as (() => void) | null;
    loadGate = null;
    release?.();
    await settle();
    expect(plays).toBe(2);
    expect(api.lifting).toBeNull();
    expect(api.liftPending).toBeNull();

    act(() => root.unmount());
  });
});
