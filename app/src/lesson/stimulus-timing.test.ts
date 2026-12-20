import { expect, test } from "bun:test";
import { type AudioPlan, clickPlan } from "@oak/drills";
import { atListeningRate, heardBar, questionPlan } from "./stimulus-timing.ts";

test("a slower sliced recording fills its beat while a pitched layer keeps its tuning", () => {
  const sample: AudioPlan = {
    preload: ["brk", "piano"],
    durationSec: 3,
    events: [
      { at: 0, dur: 0.75, value: { s: "brk", begin: 0.25, end: 0.5, speed: 2 } },
      { at: 0.75, dur: 1.5, value: { s: "piano", note: 62, cutoff: 2300 } },
    ],
  };
  expect(atListeningRate(sample, 0.75)).toEqual({
    preload: sample.preload,
    durationSec: 4,
    events: [
      { at: 0, dur: 1, value: { s: "brk", begin: 0.25, end: 0.5, speed: 1.5 } },
      { at: 1, dur: 2, value: sample.events[1]?.value },
    ],
  });
  expect(atListeningRate(sample, 1)).toBe(sample);
  expect(sample.events[0]?.value.speed).toBe(2);
});

test("one clock keeps the count-in and pulse aligned with the music, including the final rest", () => {
  const piece: AudioPlan = {
    events: [{ at: 0.75, dur: 0.75, value: { s: "piano", note: 65 } }],
    preload: ["piano"],
    durationSec: 6,
  };
  const cue = clickPlan(1, 1 / 3, 4);
  const music = questionPlan(piece, cue, clickPlan(2, 1 / 3, 4));
  expect(music.preload).toEqual(["rim", "piano"]);
  expect(music.durationSec).toBe(9);
  expect(music.events.find((e) => e.value.s === "piano")?.at).toBe(3.75);
  expect(music.events.filter((e) => e.value.s === "rim").map((e) => e.at)).toEqual(
    Array.from({ length: 12 }, (_, i) => i * 0.75),
  );
  const label = (t: number) => heardBar(t, 43, 3, 2, 1);
  expect([40, 42.9, 43, 45.99, 46, 48.9, 49.01].map(label)).toEqual([
    "Count-in",
    "Count-in",
    "Bar 1",
    "Bar 1",
    "Bar 2",
    "Bar 2",
    "Bar 2",
  ]);
});
