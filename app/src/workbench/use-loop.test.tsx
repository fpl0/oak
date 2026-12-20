import { afterAll, beforeAll, describe, expect, mock, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import type { EditorHandle, OakStrudel } from "@oak/strudel";
import { act } from "react";
import { createRoot } from "react-dom/client";

if (!GlobalRegistrator.isRegistered) GlobalRegistrator.register();
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

mock.module(new URL("../lib/content.ts", import.meta.url).pathname, () => ({
  loadContent: async () => ({ toolbox: [] }),
  useContent: () => ({ data: undefined }),
}));

const { useLoopPlayback } = await import("./use-loop.ts");

let container: HTMLDivElement;
beforeAll(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
});
afterAll(async () => {
  await GlobalRegistrator.unregister();
});

describe("useLoopPlayback", () => {
  test("passes loop: { fromBar, bars } directly into PatternPlayer.load() before play()", async () => {
    const loads: { code: string; opts: Record<string, unknown> }[] = [];
    const player = {
      playing: false,
      load: async (code: string, opts: Record<string, unknown>) => {
        loads.push({ code, opts });
        return { ok: true, code, cps: 0.5, diagnostics: [], lint: null, miniLocations: [], tracks: [] };
      },
      play: async () => {
        player.playing = true;
      },
      stop: () => {
        player.playing = false;
      },
      setLoop: () => {},
      setMutes: () => {},
      setRate: () => {},
      dispose: () => {
        player.playing = false;
      },
    };
    const oak = {
      unlock: async () => true,
      createPatternPlayer: () => player,
      recorder: { recording: false },
      transport: { audibleCycle: () => 0 },
      coordinator: { get: () => ({ activeId: null, kind: null }) },
      stopAll: () => {},
    } as unknown as OakStrudel;
    const handle = {
      stop: () => {},
      recordingSource: () => ({
        code: "",
        band: null,
        lint: { profile: "lesson", unlocked: new Set(), allowPreview: true, meter: "4/4", key: null },
        lessonCtx: { key: null, meter: "4/4", defaultBpm: 120, loopBars: 32 },
      }),
    } as unknown as EditorHandle;

    let api!: ReturnType<typeof useLoopPlayback>;
    function Harness() {
      api = useLoopPlayback({
        oak,
        handle,
        clock: { tick: () => {}, stop: () => {} } as never,
        onPosition: () => {},
        onStopped: () => {},
        lint: { profile: "lesson", unlocked: new Set(), allowPreview: true, meter: "4/4", key: null },
        loopBars: 32,
        band: null,
        mutes: { muted: new Set(), solo: null },
        region: { from: 24, bars: 8 },
        rate: 1,
      });
      return null;
    }

    const root = createRoot(container);
    act(() => root.render(<Harness />));

    await act(async () => {
      await api.start('arrange([24, s("bd")], [8, s("rim")])');
    });
    expect(loads).toHaveLength(1);
    expect(loads[0]?.opts.loop).toEqual({ fromBar: 24, bars: 8 });

    act(() => api.stop());
    act(() => root.unmount());
  });
});
