import { afterAll, beforeAll, describe, expect, mock, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import type { CoordinatorState, EditorHandle, OakStrudel } from "@oak/strudel";
import { act } from "react";
import { createRoot } from "react-dom/client";

GlobalRegistrator.register();
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

mock.module(new URL("../lib/content.ts", import.meta.url).pathname, () => ({
  loadContent: async () => ({ toolbox: [] }),
  useContent: () => ({ data: undefined }),
}));

const { useAB } = await import("./use-ab.ts");
type AB = NonNullable<ReturnType<typeof useAB>>;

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
    for (let i = 0; i < 8; i++) await new Promise((r) => setTimeout(r, 0));
  });

function fakeEnv(opts: { loadOk?: boolean } = {}) {
  let state: CoordinatorState = { activeId: null, kind: null };
  const subs = new Set<(s: CoordinatorState) => void>();
  const publish = (next: CoordinatorState) => {
    state = next;
    for (const cb of [...subs]) cb(state);
  };
  let activeStop: (() => void) | null = null;
  const claim = (id: string, kind: NonNullable<CoordinatorState["kind"]>, onStop: () => void) => {
    const prev = activeStop;
    activeStop = onStop;
    if (prev && prev !== onStop) prev();
    publish({ activeId: id, kind });
  };
  const release = (id: string) => {
    if (state.activeId !== id) return;
    activeStop = null;
    publish({ activeId: null, kind: null });
  };

  const loads: { code: string; bars: number; defaultCps?: number; band?: unknown; lessonCtx?: unknown }[] =
    [];
  const rates: number[] = [];
  let loadOk = opts.loadOk ?? true;
  let bPlays = 0;
  let aPlays = 0;
  let currentRate = 1;
  let transportCpsValue = 0;
  let audible = 0;
  let prepared = 0;

  const player = {
    playing: false,
    position: () => 0,
    setRate: (r: number) => {
      currentRate = r;
      rates.push(r);
    },
    load: async (
      code: string,
      o: { bars: number; cps?: number; defaultCps?: number; band?: unknown; lessonCtx?: unknown },
    ) => {
      loads.push({
        code,
        bars: o.bars,
        defaultCps: o.defaultCps,
        ...(o.band !== undefined ? { band: o.band } : {}),
        ...(o.lessonCtx !== undefined ? { lessonCtx: o.lessonCtx } : {}),
      });
      return { ok: loadOk, diagnostics: [] };
    },
    play: async () => {
      player.playing = true;
      bPlays++;
      claim("player:1", "pattern-player", () => {
        player.playing = false;
      });
    },
    stop: () => {
      player.playing = false;
      release("player:1");
    },
    dispose: () => {
      player.playing = false;
      release("player:1");
    },
  };

  const handle = {
    id: "oak_edit_0_",
    evaluate: async () => {
      prepared++;
      return { ok: true, cps: 0.5 };
    },
    playing: false,
    play: async () => {
      handle.playing = true;
      aPlays++;
      claim(handle.id, "editor", () => {
        handle.playing = false;
      });
      return { ok: true, code: "", cps: 0.5, diagnostics: [], lint: null, miniLocations: [], tracks: [] };
    },
    stop: () => {
      handle.playing = false;
      release(handle.id);
    },
  } as unknown as EditorHandle;

  const oak = {
    createPatternPlayer: () => player,
    recorder: { recording: false },
    transport: { audibleCycle: () => audible, cycle: () => 0, cps: () => transportCpsValue },
    stopAll: () => {
      const prev = activeStop;
      activeStop = null;
      prev?.();
      publish({ activeId: null, kind: null });
    },
    coordinator: {
      get: () => state,
      subscribe: (cb: (s: CoordinatorState) => void) => {
        subs.add(cb);
        return () => subs.delete(cb);
      },
      claim: (s: { id: string; kind: NonNullable<CoordinatorState["kind"]>; stop(): void }) => {
        claim(s.id, s.kind, s.stop);
        return () => release(s.id);
      },
      release,
      panic: () => oak.stopAll(),
    },
  } as unknown as OakStrudel;

  return {
    oak,
    handle,
    player,
    loads,
    rates,
    setLoadOk: (ok: boolean) => {
      loadOk = ok;
    },
    setTransportCps: (cps: number) => {
      transportCpsValue = cps;
    },
    setAudible: (cycle: number) => {
      audible = cycle;
    },
    prepared: () => prepared,
    getRate: () => currentRate,
    counts: () => ({ aPlays, bPlays }),
  };
}

describe("useAB", () => {
  test("reloads target B when cps or bars change after the first load", async () => {
    const env = fakeEnv();
    let api!: AB;
    function Harness(props: { bars: number; cps: number }) {
      const r = useAB({
        oak: env.oak,
        handle: env.handle,
        target: 's("bd sd")',
        bars: props.bars,
        cps: props.cps,
      });
      if (r) api = r;
      return null;
    }

    const root = createRoot(container);
    act(() => root.render(<Harness bars={2} cps={0.5} />));

    act(() => api.playB());
    await settle();
    expect(env.loads).toEqual([{ code: 's("bd sd")', bars: 2, defaultCps: 0.5 }]);

    // Changing cps must force a reload with the new tempo.
    act(() => root.render(<Harness bars={2} cps={0.75} />));
    act(() => api.playB());
    await settle();
    expect(env.loads).toEqual([
      { code: 's("bd sd")', bars: 2, defaultCps: 0.5 },
      { code: 's("bd sd")', bars: 2, defaultCps: 0.75 },
    ]);

    // Changing bars must also force a reload with the new bar count.
    act(() => root.render(<Harness bars={4} cps={0.75} />));
    act(() => api.playB());
    await settle();
    expect(env.loads).toEqual([
      { code: 's("bd sd")', bars: 2, defaultCps: 0.5 },
      { code: 's("bd sd")', bars: 2, defaultCps: 0.75 },
      { code: 's("bd sd")', bars: 4, defaultCps: 0.75 },
    ]);

    act(() => root.unmount());
  });

  test("alternate() stops cleanly if target B fails to load instead of looping forever", async () => {
    const env = fakeEnv({ loadOk: false });
    let api!: AB;
    function Harness() {
      const r = useAB({
        oak: env.oak,
        handle: env.handle,
        target: 's("bd")',
        bars: 1,
        cps: 40, // 25 ms per bar so the second step fires quickly
      });
      if (r) api = r;
      return null;
    }

    const root = createRoot(container);
    act(() => root.render(<Harness />));

    act(() => api.alternate());
    await act(async () => {
      await new Promise((r) => setTimeout(r, 120));
    });
    expect(api.alternating).toBe(false);
    expect(api.active).toBeNull();
    expect(env.loads).toHaveLength(1);
    const snapshot = env.counts();
    expect(env.prepared()).toBe(1);
    expect(snapshot.aPlays).toBe(0);
    expect(snapshot.bPlays).toBe(0);

    // Waiting longer must not trigger another alternation tick.
    await act(async () => {
      await new Promise((r) => setTimeout(r, 80));
    });
    expect(env.counts()).toEqual(snapshot);

    act(() => root.unmount());
  });

  test("alternate() aborts without stealing audio when an external source claims the coordinator", async () => {
    const env = fakeEnv();
    let api!: AB;
    function Harness() {
      const r = useAB({
        oak: env.oak,
        handle: env.handle,
        target: 's("bd")',
        bars: 1,
        cps: 20, // 50 ms per bar
      });
      if (r) api = r;
      return null;
    }

    const root = createRoot(container);
    act(() => root.render(<Harness />));

    act(() => api.alternate());
    await settle();
    expect(api.alternating).toBe(true);
    expect(api.active).toBe("A");

    // An external drill claims the coordinator before the next bar timer fires.
    let externalStopped = false;
    act(() => {
      env.oak.coordinator.claim({
        id: "plan:99",
        kind: "plan",
        stop: () => {
          externalStopped = true;
        },
      });
    });
    expect(api.alternating).toBe(false);
    expect(api.active).toBeNull();
    expect(externalStopped).toBe(false);

    // Wait past several bars: alternate() must not steal audio back from plan:99.
    await act(async () => {
      await new Promise((r) => setTimeout(r, 150));
    });
    expect(env.oak.coordinator.get().activeId).toBe("plan:99");
    expect(externalStopped).toBe(false);
    expect(env.counts()).toEqual({ aPlays: 0, bPlays: 1 });

    act(() => root.unmount());
  });

  test("the practice rate reaches the shared player and only the audible clock advances the labels", async () => {
    const env = fakeEnv();
    let api!: AB;
    function Harness(props: { rate: number }) {
      const r = useAB({
        oak: env.oak,
        handle: env.handle,
        target: 's("bd")',
        bars: 1,
        cps: 20, // 50 ms at 1x, 100 ms at 0.5x
        rate: props.rate,
      });
      if (r) api = r;
      return null;
    }

    const root = createRoot(container);
    act(() => root.render(<Harness rate={0.5} />));

    act(() => api.playB());
    await settle();
    expect(env.rates).toContain(0.5);

    // Updating rate live pushes it to the player immediately.
    act(() => root.render(<Harness rate={0.75} />));
    expect(env.rates.at(-1)).toBe(0.75);

    // A new rate changes the clock. The label still follows the audible bar.
    act(() => root.render(<Harness rate={0.5} />));
    act(() => api.stop());
    act(() => api.alternate());
    await act(async () => {
      await new Promise((r) => setTimeout(r, 60));
    });
    expect(api.active).toBe("A");
    env.setAudible(1.05);
    await act(async () => {
      await new Promise((r) => setTimeout(r, 80));
    });
    expect(api.active).toBe("B");
    expect(env.counts()).toEqual({ aPlays: 0, bPlays: 2 });

    act(() => api.stop());
    act(() => root.unmount());
  });

  test("forwards band and lessonCtx and never restarts either side at the bar line", async () => {
    const env = fakeEnv();
    const band = {
      band: "band.test",
      flavour: "flavour.test",
      code: 'drums: s("hh")',
      followsLearnerKey: false,
      tracks: ["drums"],
    };
    const lessonCtx = { key: null, meter: "3/4" as const, defaultBpm: 96, loopBars: 2 };
    let api!: AB;
    function Harness() {
      const r = useAB({
        oak: env.oak,
        handle: env.handle,
        target: 's("bd")',
        bars: 2,
        cps: 2, // slow fallback (500 ms/bar)
        band,
        lessonCtx,
      });
      if (r) api = r;
      return null;
    }

    const root = createRoot(container);
    act(() => root.render(<Harness />));

    act(() => api.playB());
    await settle();
    expect(env.loads).toEqual([{ code: 's("bd")', bars: 2, defaultCps: 2, band, lessonCtx }]);

    // Even after several short bars, the same player owns both sides.
    env.setTransportCps(25);
    act(() => api.stop());
    act(() => api.alternate());
    await act(async () => {
      await new Promise((r) => setTimeout(r, 110));
    });
    expect(env.counts()).toEqual({ aPlays: 0, bPlays: 2 });
    expect(env.prepared()).toBe(1);

    act(() => api.stop());
    act(() => root.unmount());
  });
});
