import { describe, expect, test } from "bun:test";
import type { NEvent } from "@oak/content-kit";
import { bpmToCps } from "@oak/theory";
import { listenAgain, opening, rehearsalChannel } from "./count-through.ts";

describe("Count through a silent bar", () => {
  for (const [bpm, meter] of [
    [100, "4/4"],
    [113, "4/4"],
    [108, "3/4"],
    [72, "6/8"],
  ] as const) {
    test(`${bpm} BPM in ${meter} · both channels keep the actual return and no held note crosses the gap`, () => {
      const sampleRate = 48000;
      const cps = bpmToCps(bpm, meter);
      const frame = (i: number) => Math.round((i * sampleRate) / cps);
      const mix = (pan: number) => {
        const channel = new Float32Array(frame(6));
        for (let i = 0; i < 6; i++) channel.fill(pan * (i + 1), frame(i), frame(i + 1));
        return channel;
      };
      const clip = opening({ left: mix(0.125), right: mix(-0.125), sampleRate, cps, bars: 6 });
      for (const [samples, pan] of [
        [clip.left, 0.125],
        [clip.right, -0.125],
      ] as const) {
        const gap = rehearsalChannel(samples, clip, true);
        expect(gap.length).toBe(frame(4));
        expect(gap[0]).toBe(pan);
        expect(gap[frame(1)]).toBe(pan * 2);
        expect(gap.slice(frame(2), frame(3)).every((x) => x === 0)).toBe(true);
        expect(gap[frame(3)]).not.toBe(0);
        expect(gap[frame(3) + 32]).toBe(pan * 4);
        expect(Math.abs(gap.at(-1) ?? 1)).toBe(0);
        const intact = rehearsalChannel(samples, clip, false);
        expect(intact[frame(2)]).toBe(3 * pan);
        expect(samples.at(-1)).toBe(pan * 4);
      }
    });
  }

  test("an arranged two-bar clave returns on its two-side and the reverb tail never becomes a bar", () => {
    const line = new Float32Array(20800).fill(1, 0, 10000).fill(2, 10000, 20000).fill(3, 20000);
    const clip = opening({ left: line, right: line, sampleRate: 8000, cps: 0.8, bars: 2 });
    const gap = rehearsalChannel(clip.left, clip, true);
    expect([0, 1, 2, 3].map((i) => gap[i * 10000 + 100])).toEqual([1, 2, 0, 2]);
    expect([0, 1, 2, 3].map((i) => clip.left[i * 10000])).toEqual([1, 2, 1, 2]);
  });

  test("a very slow one-bar loop stays under the player's memory bound", () => {
    const silent = new Float32Array(2);
    expect(() => opening({ left: silent, right: silent, bars: 1, sampleRate: 48000, cps: 0.002 })).toThrow(
      RangeError,
    );
  });

  test("prompts respect a delayed entrance, a rest and the son two-side", () => {
    const note = (onset: NEvent["onset"], gain = 1) => ({ onset, gain }) as NEvent;
    expect(listenAgain("C0", [note([0, 1])], 1)).toContain("first hit in bar 4");
    expect(listenAgain("RC1", [note([3, 1], 0), note([25, 8])], 8)).toContain("after beat 1");
    expect(listenAgain("RC2", [note([5, 4])], 2)).toContain("beats 2 and 3");
    expect(listenAgain("RC2", [note([0, 1])], 8)).toContain("no new hits");
  });
});
