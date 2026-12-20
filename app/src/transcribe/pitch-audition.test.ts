import { describe, expect, mock, test } from "bun:test";
import type { OakStrudel } from "@oak/strudel";
import type { PitchWindow } from "./pitch-window.ts";

mock.module(new URL("../lib/oak.ts", import.meta.url).pathname, () => ({
  getOak: async () => ({ unlock: async () => {} }),
  onAudioStop: () => () => {},
  stopAllAudio: () => {},
}));

const { auditionPitch, lastEndingCue, referenceEnvelope } = await import("./pitch-audition.ts");
type NoteTone = "Soft" | "Bright" | "Pure" | "Keys";

interface ParamEvent {
  op: "set" | "lin" | "exp";
  value: number;
  time: number;
}

function makeFakeOak(currentTime = 1) {
  const events: ParamEvent[][] = [];
  const sources: { kind: "buffer" | "osc"; startAt: number; stopAt: number; onended: (() => void) | null }[] =
    [];
  const makeNode = () => ({
    connect<T>(dest: T): T {
      return dest;
    },
    disconnect() {},
  });
  const makeParam = (track?: ParamEvent[]) => {
    let lastTime = Number.NEGATIVE_INFINITY;
    const push = (op: ParamEvent["op"], value: number, time: number) => {
      if (time < lastTime - 1e-12) throw new RangeError(`AudioParam time inversion: ${time} < ${lastTime}`);
      if (op === "exp" && (value <= 0 || time <= lastTime))
        throw new RangeError(`Invalid exponentialRamp: value=${value}, time=${time}, last=${lastTime}`);
      lastTime = time;
      track?.push({ op, value, time });
    };
    return {
      value: 0,
      setValueAtTime: (v: number, t: number) => push("set", v, t),
      linearRampToValueAtTime: (v: number, t: number) => push("lin", v, t),
      exponentialRampToValueAtTime: (v: number, t: number) => push("exp", v, t),
      setTargetAtTime: (v: number, t: number) => push("set", v, t),
    };
  };
  const ctx = {
    currentTime,
    sampleRate: 48000,
    createGain() {
      const list: ParamEvent[] = [];
      events.push(list);
      return Object.assign(makeNode(), { gain: makeParam(list) });
    },
    createBiquadFilter() {
      return Object.assign(makeNode(), {
        type: "peaking",
        frequency: makeParam(),
        Q: makeParam(),
        gain: makeParam(),
      });
    },
    createBufferSource() {
      const rec = {
        ...makeNode(),
        kind: "buffer" as const,
        buffer: null,
        playbackRate: makeParam(),
        startAt: 0,
        stopAt: 0,
        onended: null as (() => void) | null,
        start(when = 0) {
          rec.startAt = when;
        },
        stop(when = 0) {
          rec.stopAt = when;
        },
      };
      sources.push(rec);
      return rec;
    },
    createOscillator() {
      const rec = {
        ...makeNode(),
        kind: "osc" as const,
        type: "sine",
        frequency: makeParam(),
        setPeriodicWave() {},
        startAt: 0,
        stopAt: 0,
        onended: null as (() => void) | null,
        start(when = 0) {
          rec.startAt = when;
        },
        stop(when = 0) {
          rec.stopAt = when;
        },
      };
      sources.push(rec);
      return rec;
    },
    createPeriodicWave() {
      return {};
    },
  };
  const oak = {
    ctx,
    master: { input: makeNode() },
    recorder: { recording: false },
    ui: { suppress: () => () => {} },
    coordinator: { claim: () => () => {}, release: () => {} },
  } as unknown as OakStrudel;
  const samples = new Float32Array(48000 * 2).fill(0.1);
  const buffer = {
    duration: 2,
    length: samples.length,
    sampleRate: 48000,
    numberOfChannels: 1,
    getChannelData: () => samples,
  } as unknown as AudioBuffer;
  return { oak, buffer, events, sources };
}

describe("pitch-audition envelope and completion", () => {
  test("referenceEnvelope keeps start < start + a <= end - r < end for short and normal cues", () => {
    const tones: readonly NoteTone[] = ["Soft", "Bright", "Pure", "Keys"];
    for (const tone of tones) {
      for (const length of [0.004, 0.01, 0.04, 0.08, 0.1, 0.46, 1.2]) {
        const { a, r } = referenceEnvelope(tone, length);
        const start = 10;
        const end = start + length;
        expect(start + a).toBeGreaterThan(start);
        expect(start + a).toBeLessThanOrEqual(end - r);
        expect(end - r).toBeLessThan(end);
      }
    }
    expect(referenceEnvelope("Keys", 0.5)).toEqual({ a: 0.006, r: 0.09 });
    expect(referenceEnvelope("Soft", 0.5)).toEqual({ a: 0.014, r: 0.09 });
    const shortSoft = referenceEnvelope("Soft", 0.05);
    expect(shortSoft.a).toBeCloseTo(0.0125, 9);
    expect(shortSoft.r).toBeCloseTo(0.0325, 9);
  });

  test("lastEndingCue chooses the cue with maximum start + length, not sequence.at(-1)", () => {
    const a = { id: "long", start: 0, length: 1.2 };
    const b = { id: "short-later", start: 0.1, length: 0.4 };
    expect(lastEndingCue([a, b])).toBe(a);
    const c = { id: "tie", start: 0.2, length: 1.0 };
    expect(lastEndingCue([a, c])).toBe(c);
    expect(lastEndingCue([])).toBeNull();
  });

  test("auditionPitch schedules monotonic gain ramps and attaches onended to the latest-ending source", () => {
    const { oak, buffer, sources } = makeFakeOak(2);
    let ended = 0;
    const window: PitchWindow = { label: "Bar 1", startS: 0, endS: 0.8, beat: 1, bar: 1 } as PitchWindow;
    const stop = auditionPitch(oak, buffer, window, {
      midi: 60,
      mode: "together",
      tone: "Keys",
      focus: "low",
      cents: 0,
      raiseBass: true,
      onEnd: () => {
        ended++;
      },
    });
    const withOnEnded = sources.filter((s) => s.onended !== null);
    expect(withOnEnded).toHaveLength(1);
    const maxStop = Math.max(...sources.map((s) => s.stopAt));
    expect(withOnEnded[0]?.stopAt).toBeCloseTo(maxStop, 9);
    stop();
    expect(ended).toBe(1);
  });
});
