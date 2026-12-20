import { beforeEach, describe, expect, mock, test } from "bun:test";

interface FakeHandle {
  id: number;
  stopped: boolean;
  startTime: number;
  done: Promise<void>;
  interrupted: boolean;
  resolveDone: () => void;
  stop: () => void;
}

const handles: FakeHandle[] = [];
const plans: { events: { value: { s?: string; gain?: number } }[] }[] = [];
let stopAllCalls = 0;

const fakeOak = {
  ctx: { currentTime: 5.0 },
  unlock: async () => true,
  preload: async () => ({ missing: [] }),
  recorder: { recording: false },
  master: { level: () => ({ peak: 0 }) },
  coordinator: {
    get: () => ({ activeId: "plan:1", kind: "plan" }),
    subscribe: () => () => {},
    claim: () => () => {},
  },
  stopAll: () => {
    stopAllCalls += 1;
  },
  playEvents: (plan: { events: { value: { s?: string; gain?: number } }[] }, opts?: { at?: number }) => {
    plans.push(plan);
    let resolveDone!: () => void;
    const done = new Promise<void>((r) => {
      resolveDone = r;
    });
    const h: FakeHandle = {
      id: handles.length + 1,
      stopped: false,
      startTime: opts?.at ?? 5.08,
      done,
      interrupted: false,
      resolveDone,
      stop() {
        if (this.stopped) return;
        this.stopped = true;
        this.interrupted = true;
        resolveDone();
      },
    };
    handles.push(h);
    return h;
  },
};

mock.module(new URL("../lib/oak.ts", import.meta.url).pathname, () => ({
  getOak: async () => fakeOak,
  peekOak: () => fakeOak,
}));

mock.module("@oak/strudel/reference", () => ({
  tonicPlan: () => ({
    events: [{ at: 0, dur: 0.5, value: { s: "piano", note: 60 } }],
    durationSec: 0.5,
    preload: ["piano"],
  }),
  cadencePlan: () => ({
    events: [{ at: 0, dur: 1.0, value: { s: "piano", note: 60 } }],
    durationSec: 1.0,
    preload: ["piano"],
  }),
}));

const { appAudio } = await import("./env.tsx");
const { getClickVolume, setClickVolume } = await import("../lib/settings.ts");

const flush = async () => {
  for (let i = 0; i < 4; i++) await new Promise((r) => setTimeout(r, 0));
};

beforeEach(() => {
  handles.length = 0;
  plans.length = 0;
  stopAllCalls = 0;
});

describe("appAudio tracked stop handles", () => {
  test("hits() cancels prior hits pass on re-call and supports returned stop()", async () => {
    const stop1 = appAudio.hits?.([{ at: 0, s: "rim", gain: 0.8 }]);
    await flush();
    expect(handles).toHaveLength(1);
    expect(handles[0]?.stopped).toBe(false);

    // Re-calling hits() stops the prior handle first.
    const stop2 = appAudio.hits?.([{ at: 0, s: "rim", gain: 0.9 }]);
    await flush();
    expect(handles[0]?.stopped).toBe(true);
    expect(handles).toHaveLength(2);
    expect(handles[1]?.stopped).toBe(false);

    // Calling returned stop() stops the active handle.
    stop2?.();
    expect(handles[1]?.stopped).toBe(true);
    stop1?.();
  });

  test("reference() cancels prior reference pass on re-call and supports returned stop()", async () => {
    const stop1 = appAudio.reference?.("tonic", 60, "major");
    await flush();
    expect(handles).toHaveLength(1);

    const stop2 = appAudio.reference?.("cadence", 60, "major");
    await flush();
    expect(handles[0]?.stopped).toBe(true);
    expect(handles).toHaveLength(2);

    stop2?.();
    expect(handles[1]?.stopped).toBe(true);
    stop1?.();
  });

  test("click() returns a cancellable stop function that aborts before or after scheduling", async () => {
    // Cancel before async getOak resolves: never schedules.
    const cancelEarly = appAudio.click(6.0, true);
    cancelEarly?.();
    await flush();
    expect(handles).toHaveLength(0);

    // Cancel after scheduling: stops the handle.
    const cancelAfter = appAudio.click(6.5, false);
    await flush();
    expect(handles).toHaveLength(1);
    cancelAfter?.();
    expect(handles[0]?.stopped).toBe(true);
  });

  test("playEvents() schedules on AudioContext clock and silences ringing notes when stop(true) is called", async () => {
    const pb = await appAudio.playEvents?.([{ at: 0, dur: 0.5, midis: [60, 64, 67], sound: "piano" }], 0.5);
    expect(pb).not.toBeNull();
    expect(handles).toHaveLength(1);
    expect(pb?.startTime).toBeCloseTo(5.08, 3);

    pb?.stop(true);
    expect(handles[0]?.stopped).toBe(true);
    expect(stopAllCalls).toBe(1);
  });

  test("prepareCountIn and click scale rim gain by clickVolume", async () => {
    const prev = getClickVolume();
    try {
      setClickVolume(0.5);
      const run = await appAudio.prepareCountIn(4, 0.5);
      const ctl = new AbortController();
      run(ctl.signal, () => {});
      expect(plans).toHaveLength(1);
      expect(plans[0]?.events.map((e) => e.value.gain)).toEqual([
        0.9 * 0.5,
        0.55 * 0.5,
        0.55 * 0.5,
        0.55 * 0.5,
      ]);
      ctl.abort();

      setClickVolume(0.25);
      const stop = appAudio.click(6.0, true);
      await flush();
      expect(plans[1]?.events[0]?.value.gain).toBeCloseTo(0.9 * 0.25, 9);
      stop?.();
    } finally {
      setClickVolume(prev);
    }
  });
});
