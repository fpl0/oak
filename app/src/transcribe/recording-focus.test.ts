import { describe, expect, test } from "bun:test";
import { METERS } from "@oak/theory";
import { gridOf, gridTicks } from "./grid.ts";
import { beatPair, focusFrequency } from "./recording-focus.ts";

describe("two beats of a recording", () => {
  test("short lead-in, dotted beats and the last complete pair", () => {
    const grid = { downbeatS: 0.25, barSec: 2 };
    expect(beatPair(grid, "6/8", 4.25, 0)).toEqual({ loop: { startS: 0.25, endS: 2.25 }, bar: 1, beat: 1 });
    expect(beatPair(grid, "6/8", 4.25, 2.1)).toEqual({ loop: { startS: 1.25, endS: 3.25 }, bar: 1, beat: 2 });
    expect(beatPair(grid, "6/8", 4.25, 2.1, 1)?.loop).toEqual({ startS: 2.25, endS: 4.25 });
    expect(beatPair(grid, "6/8", 4.25, 2.1, 2)).toBeNull();
    expect(beatPair(grid, "6/8", 4.25, 0, -1)).toBeNull();
  });
  test("a saved millisecond loop still starts on bar 5 in a restored 84 BPM 6/8 recording", () => {
    const grid = { downbeatS: 0, barSec: 120 / 84 };
    expect(beatPair(grid, "6/8", 12, 5.714)).toMatchObject({ bar: 5, beat: 1 });
    expect(beatPair(grid, "6/8", 12, 6.4286)).toMatchObject({ bar: 5, beat: 2 });
    expect(beatPair(grid, "6/8", 12, 5.71)).toMatchObject({ bar: 4, beat: 2 });
  });
  test("uneven groups count as pulses and can straddle the bar line", () => {
    const grid = { downbeatS: 0, barSec: 7 };
    expect(beatPair(grid, "7/8", 30, 3)?.loop).toEqual({ startS: 2, endS: 7 });
    expect(beatPair(grid, "7/8", 30, 6)?.loop).toEqual({ startS: 4, endS: 9 });
  });
  test("step forward and back over a bar line at a non-integral tempo", () => {
    for (const { id } of Object.values(METERS)) {
      const grid = gridOf(97, id, 0.317);
      if (!grid) throw new Error(id);
      const n = gridTicks(id, "straight").filter((t) => t.kind === "beat").length;
      const back = beatPair(grid, id, 300, grid.downbeatS + grid.barSec * 14, -1);
      expect(back?.bar).toBe(14);
      expect(back?.beat).toBe(n);
      const forward = beatPair(grid, id, 300, back?.loop.startS ?? 0, 1);
      expect(forward?.bar).toBe(15);
      expect(forward?.beat).toBe(1);
    }
  });
  test("the split tracks the recording’s key at either octave and during fine tuning", () => {
    expect(focusFrequency(-12, 0)).toBeCloseTo(focusFrequency(0, 0) / 2);
    expect(focusFrequency(12, 0)).toBeCloseTo(focusFrequency(0, 0) * 2);
    expect(focusFrequency(0, 50)).toBeCloseTo(focusFrequency(1, -50));
  });
});
