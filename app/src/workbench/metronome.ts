// The metronome (ux §3.4 "Transport bar", ux §7.10 `M`): a click on every tempo unit of the meter, an accent
// on the downbeat, scheduled from the one transport clock just ahead of time. A cancellable sine
// goes to the same master bus, so stopping or regrouping can withdraw even the next click. The beat
// grid is the meter's (4 clicks a bar in 4/4, 3 in 3/4, the two dotted quarters of 6/8).
import type { MeterSpec } from "@oak/content-kit";
import type { OakStrudel } from "@oak/strudel";
import { pulseWeight } from "../lib/meter.ts";
import { getClickVolume } from "../lib/settings.ts";

/** How far ahead clicks are handed to the audio clock, in seconds. */
export const CLICK_LOOKAHEAD_S = 0.12;
const TICK_MS = 25;

/** A click: a short sine blip, higher on the downbeat. */
export function clickValue(accent: boolean, group = false) {
  return {
    s: "sine" as const,
    note: accent ? 96 : group ? 93 : 89,
    gain: accent ? 0.5 : group ? 0.42 : 0.32,
    attack: 0.001,
    decay: 0.05,
  };
}

/** In a pickup loop the scheduler starts at a fractional score position.
 * Skip the missing pulses on every repeat. A pickup shorter than a pulse
 * begins between clicks, with the first accent on the following downbeat. */
type PickupLoop = { from: number; bars: number };

function pickupGrid(span: PickupLoop, units: number) {
  const first = Math.ceil(span.from * units - 1e-6);
  const count = Math.round((span.from + span.bars) * units) - first;
  return { first, count };
}

/**
 * Beat indices (beat k sits at cycle k / unitsPerBar) still to schedule: from `next` up to the last beat that
 * starts before `until` cycles. Returns the beats and the next index to schedule after them.
 */
export function beatsUntil(
  next: number,
  until: number,
  unitsPerBar: number,
  span?: PickupLoop,
): { beats: { index: number; cycle: number; accent: boolean }[]; next: number } {
  const units = Math.max(1, Math.round(unitsPerBar));
  const beats: { index: number; cycle: number; accent: boolean }[] = [];
  let k = next;
  // Never more than two bars at once (a stalled tab must not burst clicks when it wakes).
  const grid = span && pickupGrid(span, units);
  while (beats.length < units * 2) {
    if (grid && grid.count === 0) break;
    const index = grid ? grid.first + (k % grid.count) : k;
    const cycle =
      span && grid ? Math.floor(k / grid.count) * span.bars + index / units - span.from : k / units;
    if (cycle >= until) break;
    beats.push({ index, cycle, accent: index % units === 0 });
    k++;
  }
  return { beats, next: k };
}

/** The first beat index at or after `cycle`. */
export function firstBeatAt(cycle: number, unitsPerBar: number, span?: PickupLoop): number {
  const units = Math.max(1, Math.round(unitsPerBar));
  if (span) {
    const { first, count } = pickupGrid(span, units);
    const repeat = Math.floor(Math.max(0, cycle) / span.bars);
    const score = cycle - repeat * span.bars + span.from;
    return repeat * count + Math.max(0, Math.ceil(score * units - 1e-6) - first);
  }
  return Math.ceil(cycle * units - 1e-6);
}

/** Beat inside the bar (0-based) for a cycle: the visual twin of the click (ux §7.9). */
export function beatOf(cycle: number, unitsPerBar: number): number {
  const units = Math.max(1, Math.round(unitsPerBar));
  return Math.floor(Math.max(0, cycle) * units + 1e-9) % units;
}

/** Runs while the metronome is on; reads the transport each tick, schedules what lies inside the lookahead. */
export class Metronome {
  private timer: ReturnType<typeof setInterval> | null = null;
  private next: number | null = null;
  private lastCycle = Number.NEGATIVE_INFINITY;
  private unsubscribe: (() => void) | null = null;
  private owner: string | null = null;
  private readonly pending = new Set<OscillatorNode>();

  constructor(
    private readonly oak: OakStrudel,
    private meter: MeterSpec,
    private readonly span?: PickupLoop,
  ) {}

  setMeter(meter: MeterSpec): void {
    this.meter = meter;
    this.reset();
  }

  get running(): boolean {
    return this.timer !== null;
  }

  start(): void {
    if (this.timer) return;
    const t = this.oak.transport;
    this.owner = t.get().activeEditorId;
    this.unsubscribe = t.subscribe(() => this.reset());
    this.timer = setInterval(() => this.tick(), TICK_MS);
    this.tick();
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.unsubscribe?.();
    this.unsubscribe = null;
    this.reset();
  }

  private reset(): void {
    this.next = null;
    for (const note of this.pending) {
      try {
        note.stop();
      } catch {}
      note.disconnect();
    }
    this.pending.clear();
  }

  private click(at: number, value: ReturnType<typeof clickValue>): void {
    const clickVol = getClickVolume();
    if (!(clickVol > 0)) return;
    const { ctx, master } = this.oak;
    const note = ctx.createOscillator();
    const env = ctx.createGain();
    note.type = value.s;
    note.frequency.value = 440 * 2 ** ((value.note - 69) / 12);
    env.gain.setValueAtTime(0, at);
    env.gain.linearRampToValueAtTime(value.gain * 0.25 * clickVol, at + value.attack);
    env.gain.exponentialRampToValueAtTime(0.0001, at + value.decay);
    note.connect(env).connect(master.monitorInput ?? master.input);
    this.pending.add(note);
    note.onended = () => {
      this.pending.delete(note);
      note.disconnect();
      env.disconnect();
    };
    note.start(at);
    note.stop(at + value.decay);
  }

  private tick(): void {
    const t = this.oak.transport;
    // Practice clicks share the master bus. Never print them into an album take.
    const state = t.get();
    if (this.oak.recorder?.recording || !state.playing || state.activeEditorId !== this.owner) {
      this.reset();
      return;
    }
    const now = this.oak.ctx.currentTime;
    const cps = t.cps();
    // Invert the scheduler’s target time. Its raw query cursor can already be
    // past beat one while that beat is still waiting in the audio queue.
    const cycle = (now - t.timeOfCycle(0)) * cps;
    if (!(cps > 0) || !Number.isFinite(cycle)) return;
    // A restart (or a new source) moves the clock back: start again from the next beat.
    if (this.next === null || cycle < this.lastCycle - 0.25)
      this.next = Math.max(0, firstBeatAt(cycle, this.meter.unitsPerBar, this.span));
    this.lastCycle = cycle;
    const until = cycle + CLICK_LOOKAHEAD_S * cps;
    const { beats, next } = beatsUntil(this.next, until, this.meter.unitsPerBar, this.span);
    this.next = next;
    for (const b of beats) {
      const at = t.timeOfCycle(b.cycle);
      if (!Number.isFinite(at) || at < now - 0.005) continue;
      const value = clickValue(b.accent, pulseWeight(this.meter, b.index) === "group");
      this.click(at, value);
    }
  }
}
