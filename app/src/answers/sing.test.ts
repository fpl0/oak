import { describe, expect, test } from "bun:test";
import type { LearnerProfile } from "@oak/content-kit";
import { HOP_SIZE, midiToHz, type PitchFrame, WINDOW_SIZE } from "@oak/pitch";
import { type SingNote, traceOf, voiceOctave } from "./sing.ts";

const PROFILE: LearnerProfile = {
  rangeLow: 48,
  rangeHigh: 72,
  comfLow: 52,
  comfHigh: 67,
  tapLatencyMs: 0,
  tapJitterMs: 10,
  singLatencyMs: 0,
  singTolCents: 50,
  singTolMode: "auto",
  noiseFloorDb: -60,
  outputKind: "wired",
  inputKind: "builtin",
  quiet: false,
};

const HOP = HOP_SIZE / 48000;
const HALF_WIN = ((WINDOW_SIZE / HOP_SIZE) * HOP) / 2;

function segmentFrames(midi: number, from: number, to: number): PitchFrame[] {
  const hz = midiToHz(midi);
  const out: PitchFrame[] = [];
  for (let t = from; t < to; t += HOP) {
    out.push({ t: t + HALF_WIN, hz, clarity: 0.98, rms: 0.2 });
  }
  return out;
}

describe("traceOf octave modes", () => {
  test("global mode keeps 1-octave C4–C5 pattern unfolded around its midpoint (C4 -10¢ stays near 59.9)", () => {
    const notes: SingNote[] = [
      { midi: 60, at: 0, dur: 0.6, degree: "1" },
      { midi: 72, at: 0.6, dur: 0.6, degree: "1" },
    ];
    const frames = [...segmentFrames(59.9, 0.05, 0.55), ...segmentFrames(72, 0.65, 1.15)];
    const trace = traceOf(frames, notes, 0, PROFILE, "global");
    const onC4 = trace.filter((p) => p.midi !== null && p.t >= 0.1 && p.t <= 0.5);
    const onC5 = trace.filter((p) => p.midi !== null && p.t >= 0.7 && p.t <= 1.1);
    expect(onC4.length).toBeGreaterThan(10);
    expect(onC5.length).toBeGreaterThan(10);
    for (const p of onC4) {
      expect(p.midi).toBeCloseTo(59.9, 2);
      expect(p.folded).toBe(0);
    }
    for (const p of onC5) {
      expect(p.midi).toBeCloseTo(72, 2);
      expect(p.folded).toBe(0);
    }
  });

  test("global mode shifts a 1-octave pattern sung an octave lower uniformly with folded = +1", () => {
    const notes: SingNote[] = [
      { midi: 60, at: 0, dur: 0.6, degree: "1" },
      { midi: 72, at: 0.6, dur: 0.6, degree: "1" },
    ];
    const frames = [...segmentFrames(47.9, 0.05, 0.55), ...segmentFrames(60, 0.65, 1.15)];
    const trace = traceOf(frames, notes, 0, PROFILE, "global");
    const onC4 = trace.filter((p) => p.midi !== null && p.t >= 0.1 && p.t <= 0.5);
    const onC5 = trace.filter((p) => p.midi !== null && p.t >= 0.7 && p.t <= 1.1);
    expect(onC4.length).toBeGreaterThan(10);
    expect(onC5.length).toBeGreaterThan(10);
    for (const p of onC4) {
      expect(p.midi).toBeCloseTo(59.9, 2);
      expect(p.folded).toBe(1);
    }
    for (const p of onC5) {
      expect(p.midi).toBeCloseTo(72, 2);
      expect(p.folded).toBe(1);
    }
    expect(voiceOctave(onC4[0]?.folded ?? 0)).toBe("Voice one octave lower");
  });

  test("exact mode emits raw MIDI with no octave folding and folded = 0", () => {
    const notes: SingNote[] = [{ midi: 57, at: 0, dur: 0.6, degree: "1" }];
    // Sing A4 (69) against target A3 (57): must stay at 69, not fold to 57.
    const frames = segmentFrames(69, 0.05, 0.55);
    const trace = traceOf(frames, notes, 0, PROFILE, "exact");
    const voiced = trace.filter((p) => p.midi !== null);
    expect(voiced.length).toBeGreaterThan(10);
    for (const p of voiced) {
      expect(p.midi).toBeCloseTo(69, 2);
      expect(p.folded).toBe(0);
    }
  });
});
