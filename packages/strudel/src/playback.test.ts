// `playEvents` resolves `done` for every plan, including one whose events all fit in the first look-ahead
// (a single note or chord: sing cues, one-note listen blocks). superdough is mocked; no audio runs.
import { describe, expect, mock, test } from "bun:test";
import { createCoordinator } from "./coordinator.ts";
import type { Runtime } from "./runtime.ts";

const starts: number[] = [];
const cpsArgs: (number | undefined)[] = [];
mock.module("@strudel/webaudio", () => ({
  superdough: (_: unknown, t: number, _dur?: number, cps?: number) => {
    starts.push(t);
    cpsArgs.push(cps);
    return Promise.resolve();
  },
}));

const { DEFAULT_LEAD_S, MIN_LEAD_S, playEvents, playNote } = await import("./playback.ts");

function fakeRuntime() {
  const ctx = { currentTime: 0 };
  const triggered: unknown[] = [];
  const warmed: (readonly unknown[])[] = [];
  const rt = {
    ctx,
    coordinator: createCoordinator(),
    preload: async () => undefined,
    preloadValues: async (values: readonly unknown[]) => {
      warmed.push(values);
      return { warmed: values.length, synths: 0, missing: [] as string[], ms: 0 };
    },
    unlock: async () => true,
    noteTrigger: (v: unknown) => triggered.push(v),
  };
  return { rt, ctx, triggered, warmed };
}

describe("playNote", () => {
  test("warms the chosen pitches first, then starts the chord together on the current audio clock", async () => {
    const { rt, ctx, warmed, triggered } = fakeRuntime();
    let release = () => {};
    const ready = new Promise<void>((resolve) => {
      release = resolve;
    });
    const warm = rt.preloadValues;
    rt.preloadValues = async (values) => {
      const report = await warm(values);
      await ready;
      return report;
    };
    const offset = starts.length;
    playNote(rt as unknown as Runtime, { s: "piano", note: [60, "e4", 67], gain: 0.4 });
    await Bun.sleep(0);
    expect(triggered).toEqual([]);
    const voices = [60, "e4", 67].map((note) => ({ s: "piano", note, gain: 0.4 }));
    expect(warmed).toEqual([voices]);
    ctx.currentTime = 0.16;
    release();
    await Bun.sleep(0);
    expect(triggered).toEqual(voices);
    const times = starts.slice(offset);
    expect(times).toHaveLength(3);
    expect(new Set(times).size).toBe(1);
    expect(times[0]).toBeGreaterThan(ctx.currentTime);
    expect(times[0]).toBeLessThan(ctx.currentTime + 0.05);
  });

  test("silent gestures need no sample, and a missing sample cannot turn into a different sound", async () => {
    const { rt, warmed, triggered } = fakeRuntime();
    const runtime = rt as unknown as Runtime;
    playNote(runtime, { s: "piano", note: [], dur: 1 });
    playNote(runtime, { s: "piano", note: 60, gain: 0 });
    playNote(runtime, { s: "piano", note: 60, dur: 0 });
    await Bun.sleep(0);
    expect(warmed).toEqual([]);
    expect(triggered).toEqual([]);
    rt.preloadValues = async () => ({ warmed: 1, synths: 0, missing: ["piano"], ms: 10 });
    playNote(runtime, { s: "piano", note: [60, 67] });
    await Bun.sleep(0);
    expect(triggered).toEqual([]);
  });

  test("a newer preview, transport change or global stop cancels cold notes without claiming the editor", async () => {
    const { rt, triggered } = fakeRuntime();
    const runtime = rt as unknown as Runtime;
    const end = rt.coordinator.claim({ id: "editor", kind: "editor", stop: () => {} });
    const next = new AbortController();
    playNote(runtime, { s: "piano", note: 60, signal: next.signal });
    next.abort();
    playNote(runtime, { s: "piano", note: 64 });
    await Bun.sleep(0);
    expect(rt.coordinator.get().activeId).toBe("editor");
    playNote(runtime, { s: "piano", note: 67 });
    end();
    playNote(runtime, { s: "piano", note: 69 });
    rt.coordinator.claim({ id: "listen", kind: "plan", stop: () => {} })();
    await Bun.sleep(0);
    playNote(runtime, { s: "piano", note: 71 });
    rt.coordinator.stopAll();
    await Bun.sleep(0);
    expect(triggered).toEqual([{ s: "piano", note: 64 }]);
  });
});

describe("playEvents done", () => {
  test("panic cancels a reference pair and a keyboard note still waiting for audio", async () => {
    const { rt, triggered } = fakeRuntime();
    const runtime = rt as unknown as Runtime;
    const plan = {
      events: [{ at: 0, dur: 0.1, value: { s: "triangle", note: 60 } }],
      durationSec: 0.1,
      preload: [],
    };
    const pair = playEvents(runtime, plan, { exclusive: false });
    playNote(runtime, { s: "piano", note: 72 });
    rt.coordinator.panic();
    await pair.done;
    expect(pair.interrupted).toBe(true);
    expect(triggered).toEqual([]);
    playNote(runtime, { s: "piano", note: 60 });
    await Bun.sleep(0);
    expect(triggered).toEqual([{ s: "piano", note: 60 }]);
  });

  test("a one-note plan resolves done after its end", async () => {
    const { rt, triggered } = fakeRuntime();
    const plan = {
      events: [{ at: 0, dur: 0.05, value: { note: 60, s: "piano" } }],
      durationSec: 0.05,
      preload: [],
    };
    // biome-ignore lint/suspicious/noExplicitAny: a minimal runtime stand-in for the test
    const h = playEvents(rt as any, plan as any, { at: 0 });
    const settled = await Promise.race([
      h.done.then(() => "done"),
      new Promise((r) => setTimeout(() => r("hung"), 1000)),
    ]);
    expect(settled).toBe("done");
    expect(h.interrupted).toBe(false);
    h.stop();
    expect(h.interrupted).toBe(false);
    expect(triggered).toHaveLength(1);
  });

  test("the plan's exact event values are warmed before the first pump", () => {
    const { rt, warmed } = fakeRuntime();
    const plan = {
      events: [
        { at: 0, dur: 0.5, value: { note: 62, s: "acgtr" } },
        { at: 0.5, dur: 0.5, value: { note: 66, s: "acgtr" } },
      ],
      durationSec: 1,
      preload: ["acgtr"],
    };
    // biome-ignore lint/suspicious/noExplicitAny: a minimal runtime stand-in for the test
    const h = playEvents(rt as any, plan as any, { at: 0 });
    expect(warmed).toEqual([[plan.events[0]?.value, plan.events[1]?.value]]);
    h.stop();
  });

  test("stop resolves done at once", async () => {
    const { rt } = fakeRuntime();
    const plan = { events: [{ at: 5, dur: 1, value: { note: 60 } }], durationSec: 6, preload: [] };
    // biome-ignore lint/suspicious/noExplicitAny: a minimal runtime stand-in for the test
    const h = playEvents(rt as any, plan as any, { at: 0 });
    h.stop();
    await h.done;
    expect(h.interrupted).toBe(true);
  });

  test("default startTime is anchored after unlock() so opening events are not slammed together", async () => {
    const { rt, ctx } = fakeRuntime();
    let resolveUnlock = (_ok: boolean) => {};
    rt.unlock = () =>
      new Promise<boolean>((resolve) => {
        resolveUnlock = resolve;
      });
    const plan = {
      events: [
        { at: 0, dur: 0.05, value: { note: 60, s: "piano" } },
        { at: 0.1, dur: 0.05, value: { note: 64, s: "piano" } },
      ],
      durationSec: 0.15,
      preload: [],
    };
    const offset = starts.length;
    // biome-ignore lint/suspicious/noExplicitAny: a minimal runtime stand-in for the test
    const h = playEvents(rt as any, plan as any);
    // Simulate audio context advancing 0.5 s while unlock() awaits resume + initAudio.
    ctx.currentTime = 0.5;
    resolveUnlock(true);
    await Bun.sleep(0);
    const scheduled = starts.slice(offset);
    expect(scheduled).toHaveLength(2);
    expect(h.startTime).toBeCloseTo(0.5 + DEFAULT_LEAD_S, 9);
    expect(scheduled[0]).toBeCloseTo(0.5 + DEFAULT_LEAD_S, 9);
    expect(scheduled[1]).toBeCloseTo(0.5 + DEFAULT_LEAD_S + 0.1, 9);
    h.stop();
    await h.done;
  });

  test("passes plan.cps as the 4th superdough argument for tempo-synced effects", async () => {
    const { rt } = fakeRuntime();
    const offset = cpsArgs.length;
    const plan = {
      events: [{ at: 0, dur: 0.2, value: { note: 60, s: "sawtooth", tremolosync: 4, tremolodepth: 0.8 } }],
      durationSec: 0.2,
      preload: [],
      cps: 0.375,
    };
    // biome-ignore lint/suspicious/noExplicitAny: minimal runtime stand-in
    const h = playEvents(rt as any, plan as any, { at: 0 });
    await Bun.sleep(0);
    expect(cpsArgs.slice(offset)).toEqual([0.375]);
    h.stop();
    await h.done;
  });

  test("late events are clamped to ctx.currentTime + MIN_LEAD_S so async superdough does not drop them", async () => {
    const { rt, ctx } = fakeRuntime();
    ctx.currentTime = 2.0;
    const offset = starts.length;
    const plan = {
      events: [
        { at: 0, dur: 0.1, value: { note: 60, s: "piano" } }, // ev.t = 1.5 <= 2.0 (late)
        { at: 0.6, dur: 0.1, value: { note: 64, s: "piano" } }, // ev.t = 2.1 > 2.015 (on time)
      ],
      durationSec: 0.7,
      preload: [],
    };
    // biome-ignore lint/suspicious/noExplicitAny: minimal runtime stand-in
    const h = playEvents(rt as any, plan as any, { at: 1.5 });
    await Bun.sleep(0);
    const scheduled = starts.slice(offset);
    expect(scheduled).toHaveLength(2);
    expect(scheduled[0]).toBeCloseTo(2.0 + MIN_LEAD_S, 9);
    expect(scheduled[1]).toBeCloseTo(2.1, 9);
    h.stop();
    await h.done;
  });

  test("clamping a late event extends endTime so done waits for the clamped note to finish", async () => {
    const { rt, ctx } = fakeRuntime();
    ctx.currentTime = 2.0;
    const plan = {
      events: [{ at: 0, dur: 0.08, value: { note: 60, s: "piano" } }], // ev.t = 1.0 (very late) -> clamped to 2.015, ends at 2.095
      durationSec: 0.08,
      preload: [],
    };
    const started = performance.now();
    // biome-ignore lint/suspicious/noExplicitAny: minimal runtime stand-in
    const h = playEvents(rt as any, plan as any, { at: 1.0 });
    await h.done;
    const elapsedMs = performance.now() - started;
    expect(h.interrupted).toBe(false);
    expect(elapsedMs).toBeGreaterThanOrEqual(60);
  });

  test("unlock() rejection stops the handle cleanly instead of hanging or leaking an unhandled rejection", async () => {
    const { rt } = fakeRuntime();
    rt.unlock = () => Promise.reject(new Error("audio failed"));
    const plan = {
      events: [{ at: 0, dur: 0.05, value: { note: 60, s: "piano" } }],
      durationSec: 0.05,
      preload: [],
    };
    // biome-ignore lint/suspicious/noExplicitAny: minimal runtime stand-in
    const h = playEvents(rt as any, plan as any, { at: 0 });
    await h.done;
    expect(h.interrupted).toBe(true);
  });
});

test("absolute cues keep their deadline and cancelling a relative plan during preparation stays silent", async () => {
  const { rt, triggered } = fakeRuntime();
  const gate = Promise.withResolvers<void>();
  const warm = rt.preloadValues;
  rt.preloadValues = async (values) => {
    await gate.promise;
    return warm(values);
  };
  const runtime = rt as unknown as Runtime;
  const plan = {
    events: [{ at: 0, dur: 0.1, value: { note: 60, s: "piano" } }],
    preload: [],
    durationSec: 0.1,
  };
  const waiting = playEvents(runtime, plan);
  const click = playEvents(runtime, plan, { at: 0.05, exclusive: false });
  await Bun.sleep(0);
  expect(triggered).toHaveLength(1);
  expect(click.startTime).toBe(0.05);
  waiting.stop();
  await waiting.done;
  gate.resolve();
  await click.done;
  expect(waiting.interrupted).toBe(true);
  expect(triggered).toHaveLength(1);
});
