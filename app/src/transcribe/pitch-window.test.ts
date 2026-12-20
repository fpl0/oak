import { expect, test } from "bun:test";
import { METERS } from "@oak/theory";
import { GRID_FEELS, gridTicks } from "./grid.ts";
import { adjacentBar, chordWindow, type PitchGrid, pitchWindow } from "./pitch-window.ts";

function checked(...args: Parameters<typeof pitchWindow>) {
  const result = pitchWindow(...args);
  if (!result) throw new Error("Missing step");
  return result;
}

const source: PitchGrid = {
  meter: "4/4",
  feel: "swing",
  duration: 20,
  grid: { barSec: 2, downbeatS: 0.5, pickupFraction: 1 / 4 },
};

test("a swung pickup goes into bar one, preserving the short second eighth", () => {
  const first = checked(source, 0);
  expect(first.label).toBe("Pickup · beat 4");
  expect(first.startS).toBe(0);
  expect(first.endS).toBeCloseTo(1 / 3);
  const second = checked(source, first.startS, 1);
  expect(second.label).toBe("Pickup · beat 4 · &");
  expect(second.startS).toBe(first.endS);
  expect(second.endS).toBe(0.5);
  expect(pitchWindow(source, 0, -1)).toBeNull();
  expect(pitchWindow(source, 0.333, 1)?.label).toBe("Bar 1 · beat 1");
  expect(pitchWindow({ ...source, grid: { barSec: 2, downbeatS: 0.5 } }, 0)?.startS).toBe(0.5);
});

test("compare a downbeat or offbeat a bar away, stopping at partial edges", () => {
  const pickup = checked(source, 1 / 3);
  const later = adjacentBar(source, pickup, 1);
  expect(later?.label).toBe("Bar 1 · beat 4 · &");
  expect(adjacentBar(source, checked(source, 0.5), -1)).toBeNull();
  expect(adjacentBar(source, checked(source, 2 + 1 / 3), -1)).toEqual(pickup);
  expect(adjacentBar(source, checked(source, 18 + 1 / 3), 1)).toBeNull();
  const uneven = {
    ...source,
    meter: "7/8" as const,
    grouping: [2, 3, 2],
    grid: { barSec: 3.5, downbeatS: 0 },
  };
  const first = checked(uneven, 2.1);
  expect(adjacentBar(uneven, first, 1)?.startS).toBeCloseTo(first.startS + 3.5);
});

test("stepping back and forth respects every displayed grid, including groups and triplets", () => {
  for (const meter of Object.values(METERS))
    for (const feel of GRID_FEELS) {
      const song = { ...source, meter: meter.id, feel, grid: { barSec: 2.333, downbeatS: 1.04 } };
      const ticks = gridTicks(meter.id, feel);
      let at = song.grid.downbeatS;
      for (let i = 0; i < ticks.length * 3; i++) {
        const current = checked(song, at);
        expect(current.startS).toBeCloseTo(at);
        expect(current.endS).toBeGreaterThan(at);
        expect(adjacentBar(song, current, 1)?.startS).toBeCloseTo(current.startS + song.grid.barSec);
        const next = checked(song, at, 1);
        expect(next.startS).toBeCloseTo(current.endS);
        expect(pitchWindow(song, Math.round(next.startS * 1000) / 1000, -1)).toEqual(current);
        at = next.startS;
      }
    }
});
test("handles a clipped last note and missing first half of a pickup", () => {
  const clipped = { ...source, duration: 1.14, grid: { ...source.grid, downbeatS: 0.1 } };
  expect(pitchWindow(clipped, 0)?.startS).toBe(0);
  expect(pitchWindow(clipped, 0, -1)).toBeNull();
  expect(pitchWindow(clipped, 1.11)?.endS).toBe(1.14);
  expect(pitchWindow(clipped, 1.11, 1)).toBeNull();
});

test("a longer comparison preserves each chosen attack across a pickup, uneven beats and the end", () => {
  const pickup = checked(source, 0, 1);
  expect(chordWindow(source, pickup, 1).startS).toBeCloseTo(pickup.startS);
  expect(chordWindow(source, pickup, 1).endS).toBeCloseTo(pickup.startS + 0.5);
  const seven: PitchGrid = {
    meter: "7/8",
    grid: { barSec: 3.5, downbeatS: 0 },
    duration: 10.1,
    feel: "straight",
  };
  const second = checked(seven, 1);
  expect(chordWindow(seven, second, 1).endS).toBeCloseTo(2);
  expect(chordWindow(seven, second, 2).endS).toBeCloseTo(3.5);
  const offbeat = checked(seven, 1.5);
  expect(chordWindow(seven, offbeat, 1).endS).toBeCloseTo(2.75);
  expect(chordWindow(seven, checked(seven, 9), 2).endS).toBe(10.1);
  for (const meter of Object.values(METERS)) {
    const local = { ...source, meter: meter.id };
    const first = checked(local, 0.5);
    expect(chordWindow(local, first)).toEqual(first);
    expect(chordWindow(local, first, 1).endS).toBeCloseTo(
      0.5 + 2 * (gridTicks(meter.id, "straight").filter((t) => t.kind === "beat")[1]?.at ?? 1),
    );
  }
});
