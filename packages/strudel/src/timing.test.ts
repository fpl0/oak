// The transport's time mapping against Strudel's own Cyclist formula, and the audibility metrics.
import { describe, expect, test } from "bun:test";
import * as core from "@strudel/core";
import {
  balance,
  db,
  diffRms,
  isAudible,
  isAudibleSpectral,
  isAudibleWidth,
  rms,
  sideRatio,
  spectralDiffDb,
} from "./audibility/metrics.ts";
import { type CyclistLike, cycleAtTime, timeOfCycleFor } from "./transport.ts";

const cyclist = (over: Partial<CyclistLike> = {}): CyclistLike => ({
  started: true,
  cps: 0.5,
  latency: 0.1,
  now: () => 3.2,
  setCps: () => {},
  checkpoint: { cycles: 2, seconds: 10 },
  num_ticks_since_checkpoint: 5,
  ...over,
});

/** A real Strudel Cyclist on a hand-driven clock: `tick(t)` runs the scheduler's interval callback at time t. */
function drivenCyclist(): {
  cyclist: CyclistLike & {
    setPattern(p: unknown, autostart?: boolean): Promise<void>;
    start(): Promise<void>;
  };
  scheduled: { begin: number; t: number }[];
  tick(t: number): void;
} {
  let now = 0;
  let onTick: (() => void) | null = null;
  const scheduled: { begin: number; t: number }[] = [];
  const cyclist = new core.Cyclist({
    getTime: () => now,
    onSchedule: (hap: Strudel.Hap, t: number) => scheduled.push({ begin: hap.part.begin.valueOf(), t }),
    setInterval: (cb: () => void) => {
      onTick = cb;
      return 1;
    },
    clearInterval: () => {
      onTick = null;
    },
  });
  return {
    cyclist,
    scheduled,
    tick(t: number) {
      now = t;
      onTick?.();
    },
  };
}

describe("transport time", () => {
  test("cycle c sounds at (c − c0)/cps + s0 + latency, and cycleAtTime inverts it", () => {
    const s = cyclist();
    expect(timeOfCycleFor(s, 4, 0)).toBeCloseTo((4 - 2) / 0.5 + 10 + 0.1);
    for (const c of [2, 3.25, 7.5]) expect(cycleAtTime(s, timeOfCycleFor(s, c, 0), 0)).toBeCloseTo(c);
  });
  test("stopped or right after a tempo change: estimate from now", () => {
    const s = cyclist({ started: false, now: () => 0 });
    expect(timeOfCycleFor(s, 1, 5)).toBeCloseTo(5 + 0.1 + 2);
    const fresh = cyclist({ num_ticks_since_checkpoint: 0 });
    expect(timeOfCycleFor(fresh, 4.2, 20)).toBeCloseTo(20 + 0.1 + (4.2 - 3.2) / 0.5);
  });
  test("matches the onset time Strudel's own Cyclist schedules, across a tempo change", async () => {
    const { cyclist: s, scheduled, tick } = drivenCyclist();
    await s.setPattern(core.sequence(1, 1, 1, 1));
    s.setCps(0.5);
    await s.start();
    for (let t = 0.1; t < 3; t += 0.1) tick(t);
    s.setCps(0.75);
    const changed = scheduled.length;
    for (let t = 3; t < 6; t += 0.1) tick(t);
    expect(changed).toBeGreaterThan(4);
    expect(scheduled.length).toBeGreaterThan(changed + 4);
    // Each onset scheduled after the tempo change, read back through the transport's formula at that moment.
    const late = scheduled.slice(-4);
    for (const { begin, t } of late) {
      expect(timeOfCycleFor(s, begin, 5.9)).toBeCloseTo(t, 6);
      expect(cycleAtTime(s, t, 5.9)).toBeCloseTo(begin, 6);
    }
  });
});

describe("audibility metrics", () => {
  const sine = (f: number, amp = 0.5, n = 16384, pan = 0) => {
    const left = new Float32Array(n);
    const right = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = amp * Math.sin((2 * Math.PI * f * i) / 44100);
      left[i] = x * (1 - pan);
      right[i] = x * (1 + pan);
    }
    return { left, right };
  };
  test("identical renders are −Infinity dB apart; half the amplitude is −6 dB", () => {
    const a = sine(440);
    expect(db(diffRms(a, sine(440)) / rms(a))).toBe(Number.NEGATIVE_INFINITY);
    expect(db(diffRms(a, sine(440, 0.25)) / rms(a))).toBeCloseTo(-6.02, 1);
    expect(isAudible(-6, Number.NEGATIVE_INFINITY)).toBe(true);
    expect(isAudible(-50, Number.NEGATIVE_INFINITY)).toBe(false);
    expect(isAudible(2, 1)).toBe(false); // inside its own run-to-run noise
  });
  test("spectrum ignores phase; width sees panning", () => {
    const a = sine(440);
    const shifted = { left: a.left.slice(10), right: a.right.slice(10) };
    expect(
      spectralDiffDb({ left: a.left.slice(0, -10), right: a.right.slice(0, -10) }, shifted),
    ).toBeLessThan(-20);
    expect(spectralDiffDb(a, sine(880))).toBeGreaterThan(-3);
    expect(isAudibleSpectral(-7, -12)).toBe(true);
    expect(sideRatio(a)).toBe(0);
    expect(sideRatio(sine(440, 0.5, 16384, 1))).toBeCloseTo(1);
    expect(balance(sine(440, 0.5, 16384, 1))).toBeCloseTo(1);
    expect(isAudibleWidth(0.3, 0, 0.01)).toBe(true);
    expect(isAudibleWidth(0.3, 0.33, 0.29)).toBe(false);
  });
});
