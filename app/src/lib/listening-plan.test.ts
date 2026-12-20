import { expect, test } from "bun:test";
import type { OakStrudel } from "@oak/strudel";
import {
  interruptListeningPlan,
  onTargetStart,
  requireListeningSound,
  stopListeningPlan,
} from "./listening-plan.ts";

test("count-in and other warm samples cannot disguise a missing target sound", () => {
  expect(() => requireListeningSound(["bass:2"], ["bass"])).toThrow("could not be loaded");
  expect(() => requireListeningSound(["bass"], ["rim"])).not.toThrow();
  expect(() => requireListeningSound(["bass", "piano"], ["rim", "piano"])).not.toThrow();
  expect(() => requireListeningSound([], [])).not.toThrow();
});

test("stopping a count-in or replacing it with another sound leaves the replay available", async () => {
  const clock = { currentTime: 1 };
  let heard = 0;
  const done = Promise.resolve();
  onTargetStart(clock, 2, done, () => heard++);
  await done;
  clock.currentTime = 3;
  expect(heard).toBe(0);
});

test("a short target counts once even when the audio clock advances before the next timer", async () => {
  const clock = { currentTime: 1 };
  let heard = 0;
  const done = Promise.resolve();
  onTargetStart(clock, 2, done, () => heard++);
  expect(heard).toBe(0);
  clock.currentTime = 2.2;
  await done;
  expect(heard).toBe(1);
  onTargetStart(clock, 2, done, () => heard++);
  expect(heard).toBe(2);
  await done;
  expect(heard).toBe(2);
});

test("manual Stop cuts held notes only while this plan owns the bus and no recorder is live", () => {
  let owner: string | null = "plan:1";
  let cuts = 0;
  let stops = 0;
  const recorder = { recording: false };
  const oak = {
    coordinator: { get: () => ({ activeId: owner, kind: "plan" }) },
    recorder,
    stopAll: () => cuts++,
  } as unknown as OakStrudel;
  const stop = stopListeningPlan(oak, { stop: () => stops++ });
  recorder.recording = true;
  stop();
  recorder.recording = false;
  owner = "plan:2";
  stop();
  owner = null;
  stop();
  expect(cuts).toBe(0);
  owner = "plan:3";
  const stopNew = stopListeningPlan(oak, { stop: () => stops++ });
  stop();
  expect(cuts).toBe(0);
  interruptListeningPlan(oak);
  expect(cuts).toBe(1);
  stopNew();
  expect(cuts).toBe(1);
  owner = "plan:4";
  stopListeningPlan(oak, { stop: () => stops++ })();
  expect(cuts).toBe(2);
  expect(stops).toBe(6);
});

test.each(["plan", "pattern-player"] as const)(
  "a completed %s leaves its release alone until the next listening request",
  (kind) => {
    type State = ReturnType<OakStrudel["coordinator"]["get"]>;
    let state: State = { activeId: null, kind: null };
    const listeners = new Set<(value: State) => void>();
    const change = (id: string | null) => {
      state = { activeId: id, kind: id ? kind : null };
      for (const listener of listeners) listener(state);
    };
    let cuts = 0;
    const meter = { peak: 0.1 };
    const recorder = { recording: false };
    const oak = {
      coordinator: {
        get: () => state,
        subscribe: (cb: (value: State) => void) => {
          listeners.add(cb);
          return () => listeners.delete(cb);
        },
      },
      stopAll: () => cuts++,
      recorder,
      master: { level: () => meter },
    } as unknown as OakStrudel;
    const finish = () => {
      change("piano");
      const cleanup = stopListeningPlan(oak, { stop() {} }, { trackRelease: true, kind });
      change(null);
      cleanup(); // The button unmounts after playback. An idle final note may ring out.
      expect(listeners.size).toBe(0);
    };
    finish();
    expect(cuts).toBe(0);
    interruptListeningPlan(oak);
    expect(cuts).toBe(1);
    interruptListeningPlan(oak);
    finish();
    change("another player");
    change(null);
    interruptListeningPlan(oak);
    // A new instance can reuse a stable panel ID. It does not own the old release.
    finish();
    change("piano");
    interruptListeningPlan(oak);
    change(null);
    finish();
    recorder.recording = true;
    interruptListeningPlan(oak);
    recorder.recording = false;
    finish();
    meter.peak = 0;
    interruptListeningPlan(oak);
    expect(cuts).toBe(1);
  },
);
