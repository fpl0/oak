// Direct superdough playback, bypassing the scheduler (architecture §6.4): drill stimuli, cues, clicks,
// the on-screen keyboard. Events are handed to superdough in a short look-ahead window, so `stop()`
// cancels everything not yet triggered; `panic` also cuts what is ringing.
import type { AudioPlan } from "@oak/drills";
import * as webaudio from "@strudel/webaudio";
import * as WT from "worker-timers";
import { withTimeout } from "./mutex.ts";
import type { Runtime } from "./runtime.ts";
import type { OakStrudel, PlaybackHandle, PlayEventsOptions, PreloadSpec } from "./types.ts";

/** How far ahead events are handed to superdough. */
export const LOOKAHEAD_S = 0.2;
const TICK_MS = 25;
/** Default lead before a plan's zero, so the first event is never late. */
export const DEFAULT_LEAD_S = 0.08;
/** A gesture with an unlocked clock and decoded voices can sound sooner. */
export const PREPARED_LEAD_S = 0.02;
/** Minimum lead when clamping a late event so async superdough does not drop it. */
export const MIN_LEAD_S = 0.015;

export interface PlannedEvent {
  t: number;
  dur: number;
  value: Record<string, unknown>;
}

/** Absolute times for a plan, gain applied, sorted by time (ties keep plan order). */
export function schedulePlan(plan: AudioPlan, startTime: number, gain = 1): PlannedEvent[] {
  return plan.events
    .map((ev, i) => {
      const value: Record<string, unknown> = { ...ev.value };
      if (gain !== 1) value.gain = (typeof value.gain === "number" ? value.gain : 0.8) * gain;
      return { t: startTime + Math.max(0, ev.at), dur: Math.max(0.001, ev.dur), value, i };
    })
    .sort((a, b) => a.t - b.t || a.i - b.i)
    .map(({ t, dur, value }) => ({ t, dur, value }));
}

/** `["piano", "RolandTR909_bd:2"]` to a PreloadSpec (an `AudioPlan.preload` list). */
export function preloadSpecOfNames(names: readonly string[]): PreloadSpec {
  return {
    sounds: names.map((name) => {
      const [s, n] = name.split(":") as [string, string | undefined];
      return n !== undefined && /^\d+$/.test(n) ? { s, n: Number(n) } : { s };
    }),
  };
}

let planCount = 0;

export function playEvents(rt: Runtime, plan: AudioPlan, opts: PlayEventsOptions = {}): PlaybackHandle {
  const id = `plan:${++planCount}`;
  const ctx = rt.ctx;
  const stopSignal = rt.coordinator.stopSignal;
  let startTime = opts.at ?? ctx.currentTime + DEFAULT_LEAD_S;
  let queue: PlannedEvent[] = [];
  let endTime = startTime;
  const schedule = (t0: number): void => {
    startTime = t0;
    queue = schedulePlan(plan, startTime, opts.gain ?? 1);
    endTime = Math.max(startTime + Math.max(0, plan.durationSec), ...queue.map((e) => e.t + e.dur));
  };
  if (opts.at !== undefined) schedule(opts.at);
  let state: "playing" | "stopped" | "done" = "playing";
  let timer: number | null = null;
  let endTimer: ReturnType<typeof setTimeout> | null = null;
  let resolveDone: () => void = () => {};
  const done = new Promise<void>((resolve) => {
    resolveDone = resolve;
  });
  let release: (() => void) | null = null;

  const finish = (): void => {
    if (state === "playing") state = "done";
    stopSignal.removeEventListener("abort", stop);
    if (timer !== null) WT.clearInterval(timer);
    timer = null;
    if (endTimer !== null) clearTimeout(endTimer);
    endTimer = null;
    const r = release;
    release = null;
    r?.();
    resolveDone();
  };
  const stop = (): void => {
    if (state !== "playing") return;
    state = "stopped";
    queue.length = 0;
    finish();
  };

  if (opts.exclusive ?? true) release = rt.coordinator.claim({ id, kind: "plan", stop });
  // Cues can overlap an editor, so they have no exclusive claim for panic to release.
  else stopSignal.addEventListener("abort", stop, { once: true });
  // Prepare the actual voices, without fetching a whole piano for a single
  // pitch. Retain any extra preload hints for sounds outside this plan.
  const values = plan.events.map((e) => e.value as Record<string, unknown>);
  const prepared = rt.preloadValues(values);
  const names = new Set(values.map((v) => v.s));
  const hints = preloadSpecOfNames(plan.preload).sounds.filter((v) => !names.has(v.s));
  // These are opportunistic. A rejected prebake must not become an
  // unhandled rejection when an absolute cue is already on the clock.
  if (hints.length) void rt.preload({ sounds: hints }).catch(() => undefined);
  if (opts.at !== undefined) void prepared.catch(() => undefined);

  const cps = typeof plan.cps === "number" && Number.isFinite(plan.cps) && plan.cps > 0 ? plan.cps : 0.5;
  const pump = (): void => {
    if (state !== "playing") return;
    const horizon = ctx.currentTime + LOOKAHEAD_S;
    while (queue.length > 0 && (queue[0] as PlannedEvent).t <= horizon) {
      const ev = queue.shift() as PlannedEvent;
      rt.noteTrigger(ev.value);
      const t = Math.max(ev.t, ctx.currentTime + MIN_LEAD_S);
      endTime = Math.max(endTime, t + ev.dur);
      void Promise.resolve(webaudio.superdough(ev.value, t, ev.dur, cps)).catch(() => undefined);
    }
    // Arm the end timer once, when the queue drains: on the first pump (a one-note plan, or every event
    // inside the lookahead) as well as on a later tick.
    if (queue.length === 0 && endTimer === null) {
      if (timer !== null) WT.clearInterval(timer);
      timer = null;
      endTimer = setTimeout(finish, Math.max(0, (endTime - ctx.currentTime) * 1000));
    }
  };

  // An absolute cue belongs to an existing clock. Only a relative plan
  // can move its origin. Stop releases the wait even on a stalled request.
  const ready =
    opts.at === undefined
      ? withTimeout(Promise.race([prepared, done]), 4000, () => new Error("Sample loading timed out"))
      : undefined;
  void Promise.all([rt.unlock(), ready])
    .then(([ok, report]) => {
      if (state !== "playing") return;
      if (!ok || report?.missing.length) {
        if (report?.missing.length)
          rt.emitLog({ tag: "sampler", message: `Couldn’t load ${report.missing.join(", ")}.` });
        stop();
        return;
      }
      if (opts.at === undefined) schedule(ctx.currentTime + DEFAULT_LEAD_S);
      pump();
      if (queue.length > 0) timer = WT.setInterval(pump, TICK_MS);
    })
    .catch(() => stop());

  return {
    done,
    get startTime() {
      return startTime;
    },
    stop,
    get interrupted() {
      return state === "stopped";
    },
  };
}

/** One note or a chord now, through superdough (keyboard, audition buttons). Never claims the coordinator. */
export function playNote(rt: Runtime, value: Parameters<OakStrudel["playNote"]>[0]): void {
  const notes = Array.isArray(value.note) ? value.note : [value.note];
  const dur = value.dur ?? 0.5;
  if (!notes.length || dur <= 0 || value.gain === 0 || value.signal?.aborted) return;
  const stopSignal = rt.coordinator.stopSignal;
  const owner = rt.coordinator.get();
  const voices = notes.map((note) => {
    const v: Record<string, unknown> = { s: value.s, note };
    if (value.gain !== undefined) v.gain = value.gain;
    if (value.release !== undefined) v.release = value.release;
    if (value.cut !== undefined) v.cut = value.cut;
    return v;
  });
  // superdough drops a voice if decode finishes after its attack. Unlock on the gesture,
  // warm only the selected pitches in parallel, then give every voice the same fresh onset.
  void Promise.all([rt.unlock(), rt.preloadValues(voices)])
    .then(([ok, report]) => {
      if (!ok || stopSignal.aborted || value.signal?.aborted || rt.coordinator.get() !== owner) return;
      if (report.missing.length) return;
      const t = rt.ctx.currentTime + PREPARED_LEAD_S;
      for (const v of voices) {
        rt.noteTrigger(v);
        void Promise.resolve(webaudio.superdough(v, t, dur)).catch(() => undefined);
      }
    })
    .catch(() => undefined);
}
