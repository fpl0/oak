import { afterEach, describe, expect, mock, test } from "bun:test";
import type { TranscriptionPlayer, TranscriptionPlayerState } from "./types.ts";

const setTimes: number[] = [];
const listeners = new Map<string, ((...args: unknown[]) => void)[]>();
const regionListeners = new Map<string, ((...args: unknown[]) => void)[]>();
let addedRegion: { id: string; start: number; end: number; remove(): void } | null = null;

mock.module("wavesurfer.js", () => ({
  default: {
    create: () => ({
      registerPlugin: () => ({
        on: (event: string, cb: (...args: unknown[]) => void) => {
          const list = regionListeners.get(event) ?? [];
          list.push(cb);
          regionListeners.set(event, list);
          return () => {};
        },
        addRegion: (o: { id: string; start: number; end: number }) => {
          addedRegion = { id: o.id, start: o.start, end: o.end, remove() {} };
          return addedRegion;
        },
      }),
      on: (event: string, cb: (...args: unknown[]) => void) => {
        const list = listeners.get(event) ?? [];
        list.push(cb);
        listeners.set(event, list);
        return () => {};
      },
      getDuration: () => 10,
      setTime: (t: number) => setTimes.push(t),
      zoom: () => {},
      destroy: () => {},
    }),
  },
}));
mock.module("wavesurfer.js/dist/plugins/regions.esm.js", () => ({ default: { create: () => ({}) } }));
mock.module("wavesurfer.js/dist/plugins/spectrogram.esm.js", () => ({ default: { create: () => ({}) } }));
mock.module("wavesurfer.js/dist/plugins/timeline.esm.js", () => ({ default: { create: () => ({}) } }));
mock.module("wavesurfer.js/dist/plugins/zoom.esm.js", () => ({ default: { create: () => ({}) } }));

const { createWaveView } = await import("./waveview.ts");

describe("createWaveView", () => {
  const origRaf = globalThis.requestAnimationFrame;
  const origCaf = globalThis.cancelAnimationFrame;

  afterEach(() => {
    setTimes.length = 0;
    listeners.clear();
    regionListeners.clear();
    addedRegion = null;
    globalThis.requestAnimationFrame = origRaf;
    globalThis.cancelAnimationFrame = origCaf;
  });

  test("only calls ws.setTime when player.state.time changes", () => {
    let nextId = 1;
    const queued = new Map<number, FrameRequestCallback>();
    globalThis.requestAnimationFrame = (cb) => {
      const id = nextId++;
      queued.set(id, cb);
      return id;
    };
    globalThis.cancelAnimationFrame = (id) => {
      queued.delete(id);
    };
    const step = () => {
      const entries = [...queued.entries()];
      queued.clear();
      for (const [, cb] of entries) cb(0);
    };

    const state: TranscriptionPlayerState = {
      loaded: true,
      playing: false,
      time: 2.5,
      durationS: 10,
      rate: 1,
      semitones: 0,
      fineTuneCents: 0,
      loop: null,
    };
    const player = {
      get state() {
        return state;
      },
      seek() {},
      setLoop() {},
    } as unknown as TranscriptionPlayer;

    const view = createWaveView({
      container: {} as HTMLElement,
      player,
      peaks: new Float32Array([-0.5, 0.5]),
      durationS: 10,
    });

    // First frame syncs initial time; subsequent paused frames with unchanged time do not call setTime.
    step();
    step();
    step();
    expect(setTimes).toEqual([2.5]);

    // When time advances, setTime is called once per new value.
    state.time = 3.25;
    step();
    step();
    expect(setTimes).toEqual([2.5, 3.25]);

    view.dispose();
    expect(queued.size).toBe(0);
  });

  test("clamps dragged loop region updates to [0, durationS] and ignores tiny regions", () => {
    const loops: ({ startS: number; endS: number } | null)[] = [];
    globalThis.requestAnimationFrame = () => 1;
    globalThis.cancelAnimationFrame = () => {};
    const player = {
      state: {
        loaded: true,
        playing: false,
        time: 0,
        durationS: 10,
        rate: 1,
        semitones: 0,
        fineTuneCents: 0,
        loop: null,
      },
      seek() {},
      setLoop(l: { startS: number; endS: number } | null) {
        loops.push(l);
      },
    } as unknown as TranscriptionPlayer;

    const view = createWaveView({
      container: {} as HTMLElement,
      player,
      peaks: new Float32Array([-0.5, 0.5]),
      durationS: 10,
    });
    view.setLoopRegion({ startS: 2, endS: 6 });
    expect(addedRegion).not.toBeNull();
    const onUpdated = regionListeners.get("region-updated") ?? [];

    // Out-of-bounds drag clamps cleanly to [0, 10].
    if (addedRegion) {
      addedRegion.start = -1;
      addedRegion.end = 12;
      for (const cb of onUpdated) cb(addedRegion);
    }
    expect(loops).toEqual([{ startS: 0, endS: 10 }]);

    // Sub-0.1s region is ignored rather than emitting an invalid loop.
    if (addedRegion) {
      addedRegion.start = 4;
      addedRegion.end = 4.05;
      for (const cb of onUpdated) cb(addedRegion);
    }
    expect(loops).toEqual([{ startS: 0, endS: 10 }]);

    view.dispose();
  });
});
