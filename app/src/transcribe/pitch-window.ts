import type { MeterId } from "@oak/content-kit";
import { type BarGrid, barAt, type GridFeel, gridTicks, STORED_TIME_TOLERANCE, timeOfBar } from "./grid.ts";

export interface PitchWindow {
  startS: number;
  endS: number;
  label: string;
}

export interface PitchGrid {
  grid: BarGrid;
  duration: number;
  meter: MeterId | null;
  grouping?: readonly number[] | undefined;
  feel: GridFeel;
}

/** One slot of the same count drawn on the waveform. Use a single inclusive
 * start with an exclusive end so the next note never gives away the contour.
 * A declared pickup uses the final divisions of bar zero. */
export function pitchWindow(source: PitchGrid, at: number, offset = 0): PitchWindow | null {
  const { grid, duration, meter, feel } = source;
  if (!(grid.barSec > 0) || !(duration > 0) || !Number.isFinite(at)) return null;
  const ticks = gridTicks(meter, feel, source.grouping);
  const first = Math.max(0, timeOfBar(grid, -(grid.pickupFraction ?? 0)));
  const pos = barAt(grid, Math.max(at, first) + STORED_TIME_TOLERANCE);
  const base = Math.floor(pos);
  const index = ticks.findLastIndex((t) => t.at <= pos - base) + offset;
  const cycle = base + Math.floor(index / ticks.length);
  const slot = ((index % ticks.length) + ticks.length) % ticks.length;
  const tick = ticks[slot];
  if (!tick) return null;
  const left = timeOfBar(grid, cycle + tick.at);
  const right = timeOfBar(grid, cycle + (ticks[slot + 1]?.at ?? 1));
  if (right <= first + STORED_TIME_TOLERANCE || left >= duration - STORED_TIME_TOLERANCE) return null;
  const group = ticks.slice(0, slot + 1).filter((t) => t.kind === "beat").length;
  const label = tick.kind === "beat" ? `beat ${group}` : `beat ${group} · ${tick.label}`;
  return {
    startS: Math.max(first, left),
    endS: Math.min(duration, right),
    label: `${cycle === -1 ? "Pickup" : `Bar ${cycle + 1}`} · ${label}`,
  };
}

/** Compare corresponding steps, even when the beats are unequal. Going
 * back from bar one may land in a pickup, but never invents missing time. */
export function adjacentBar(source: PitchGrid, at: PitchWindow, direction: -1 | 1) {
  const count = gridTicks(source.meter, source.feel, source.grouping).length;
  return pitchWindow(source, at.startS, direction * count);
}

/** Keep the chosen attack, including offbeats and pickups. Advance the same
 * fraction into a later beat. Uneven beats follow the waveform’s grouping. */
export function chordWindow(source: PitchGrid, window: PitchWindow, beats: 0 | 1 | 2 = 0): PitchWindow {
  if (!beats) return window;
  const { grid, meter, feel, duration } = source;
  const ticks = gridTicks(meter, feel, source.grouping)
    .filter((t) => t.kind === "beat")
    .map((t) => t.at);
  if (!ticks.length) return window;
  const at = barAt(grid, window.startS);
  const base = Math.floor(at + 1e-9);
  const pos = at - base;
  const index = Math.max(
    0,
    ticks.findLastIndex((t) => t <= pos + 1e-9),
  );
  const beat = (i: number) => Math.floor(i / ticks.length) + (ticks[i % ticks.length] ?? 0);
  const offset = (pos - beat(index)) / (beat(index + 1) - beat(index));
  const next = index + beats;
  const endS = timeOfBar(grid, base + beat(next) + offset * (beat(next + 1) - beat(next)));
  return { ...window, endS: Math.min(duration, Math.max(endS, window.endS)) };
}
