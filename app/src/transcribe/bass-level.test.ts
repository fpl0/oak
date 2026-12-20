import { expect, test } from "bun:test";
import { bassGain, bassLevels, pitchBalance } from "./bass-level.ts";

function sample(bass: number, lead: number, rate = 44100) {
  const tone = (i: number, hz: number) => Math.sin((i * 2 * Math.PI * hz) / rate);
  const channel = Float32Array.from(
    { length: rate * 3 },
    (_, i) => lead * tone(i, 660) + (i < rate ? 0 : bass * tone(i, 110)),
  );
  return { numberOfChannels: 1, sampleRate: rate, length: channel.length, getChannelData: () => channel };
}

test("listening for bass keeps headroom and the same gain across a silent lead-in, full mix and pitch test", () => {
  for (const rate of [22050, 44100, 48000, 96000]) {
    const source = sample(0.024, 0.18, rate);
    const gain = bassGain(source);
    expect(gain).toBeGreaterThan(2);
    expect(gain).toBeLessThanOrEqual(3.5);
    const left = { startS: 0.25, endS: 0.5 },
      right = { startS: 1.75, endS: 2 };
    const recorded = bassLevels(source, right.startS * rate, right.endS * rate).low * gain;
    const amplitude = pitchBalance(source, [right], "low").reference;
    expect(pitchBalance(source, [left, right], "low").reference).toBe(amplitude);
    expect(pitchBalance(source, [left], "low").reference).toBeLessThan(amplitude);
    expect(Math.abs(20 * Math.log10((amplitude * 0.11) / recorded))).toBeLessThan(2);
    expect(bassGain(sample(0.84, 0.07, rate))).toBe(1);
    expect(bassGain(sample(0, 0.4, rate))).toBe(1);
  }
});
test("silence, a small leak, or a very short crop never produces an unlimited gain", () => {
  expect(bassGain(sample(0, 0))).toBe(1);
  expect(bassGain(sample(0.000001, 0))).toBe(1);
  expect(pitchBalance(sample(0, 0), [{ startS: 0, endS: 0.001 }], "low").reference).toBe(0.18);
  expect(bassLevels(sample(0.05, 0.1), 1000, 1000)).toEqual({ low: 0, full: 0, peak: 0 });
});

test("the middle band favours inner voices and never boosts a silent recording", () => {
  for (const rate of [22050, 44100, 48000, 96000]) {
    const measure = (hz: number) => {
      const channel = Float32Array.from(
        { length: rate },
        (_, i) => 0.2 * Math.sin((2 * Math.PI * hz * i) / rate),
      );
      const a = bassLevels(
        { sampleRate: rate, length: rate, numberOfChannels: 1, getChannelData: () => channel },
        0,
        rate,
        "middle",
      );
      return a.low / a.full;
    };
    expect(measure(220)).toBeGreaterThan(0.7);
    expect(measure(82)).toBeLessThan(0.15);
    expect(measure(660)).toBeLessThan(0.1);
    expect(bassGain(sample(0, 0, rate), "middle")).toBe(1);
  }
});

test("loud imports cannot bury the reference and a quiet file gets no extra gain", () => {
  const start = [{ startS: 0.125, endS: 0.625 }];
  for (const amp of [0.05, 0.28, 0.84]) {
    const source = sample(0, amp);
    for (const focus of ["full", "upper"] as const) {
      const balance = pitchBalance(source, start, focus);
      expect(balance.recording).toBeLessThanOrEqual(1);
      expect(balance.reference).toBeLessThanOrEqual(1);
      const measured = (amp / Math.sqrt(2)) * balance.recording;
      const reference = ((0.19 * 0.85) / Math.sqrt(2)) * balance.reference;
      expect(Math.abs(20 * Math.log10(measured / reference))).toBeLessThan(1);
      if (amp < 0.1) expect(balance.recording).toBe(1);
      else expect(balance.recording).toBeLessThan(1);
    }
  }
  expect(pitchBalance(sample(0, 0), start, "full")).toEqual({ recording: 1, reference: 0.18 });
});
