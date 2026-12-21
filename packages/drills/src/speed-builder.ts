// Speed Builder tempo-ramp state machine, bar-slice trial scaler, and subdivision microtiming
// pocket analyzer (Milestone 3.1). Pure and isomorphic.
import type { Answer, MeterId, Trial } from "@oak/content-kit";
import { barPosition, METERS } from "@oak/theory";

export interface SpeedBuilderConfig {
  /** Starting tempo multiplier in [0.5, 1.0] (default: 0.7). */
  startPct?: number;
  /** Increment on 2 consecutive clean passes (0.05 or 0.10, default: 0.05). */
  stepUpPct?: 0.05 | 0.1;
  /** Decrement on 2 consecutive misses (default: 0.05). */
  stepDownPct?: number;
  /** Floor tempo multiplier (default: 0.5). */
  minPct?: number;
  /** Target tempo multiplier (default: 1.0). */
  targetPct?: number;
  /** Optional 1-based inclusive bar slice `[startBar, endBar]`; `null` = full phrase. */
  barSlice?: [number, number] | null;
}

export interface SpeedBuilderState {
  tempoPct: number;
  stepUpPct: 0.05 | 0.1;
  stepDownPct: number;
  minPct: number;
  targetPct: number;
  barSlice: [number, number] | null;
  cleanStreak: number;
  missStreak: number;
  passes: number;
  masteredAtTarget: boolean;
}

export interface SpeedBuilderStepResult {
  state: SpeedBuilderState;
  action: "promote" | "hold" | "demote" | "target-complete";
  /** True only when at target tempo (100%) on the full un-sliced phrase. */
  countsTowardMastery: boolean;
}

const roundPct = (n: number): number => Math.round(n * 100) / 100;
const clamp = (n: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, n));

export function createSpeedBuilderState(cfg: SpeedBuilderConfig = {}): SpeedBuilderState {
  const minPct = clamp(cfg.minPct ?? 0.5, 0.4, 0.95);
  const targetPct = clamp(cfg.targetPct ?? 1.0, minPct, 1.25);
  const startPct = roundPct(clamp(cfg.startPct ?? 0.7, minPct, targetPct));
  return {
    tempoPct: startPct,
    stepUpPct: cfg.stepUpPct === 0.1 ? 0.1 : 0.05,
    stepDownPct: clamp(cfg.stepDownPct ?? 0.05, 0.05, 0.15),
    minPct,
    targetPct,
    barSlice: cfg.barSlice
      ? [Math.max(1, cfg.barSlice[0]), Math.max(cfg.barSlice[0], cfg.barSlice[1])]
      : null,
    cleanStreak: 0,
    missStreak: 0,
    passes: 0,
    masteredAtTarget: false,
  };
}

/**
 * Advances the Speed Builder tempo ramp after one completed pass:
 * - credit >= 0.85: clean pass; 2 in a row promotes tempo (or marks complete at 100%)
 * - 0.65 <= credit < 0.85: hold tempo and reset streaks
 * - credit < 0.65: miss; 2 in a row steps tempo down
 */
export function stepSpeedBuilder(state: SpeedBuilderState, credit: number): SpeedBuilderStepResult {
  const countsTowardMastery = state.tempoPct >= state.targetPct - 1e-6 && state.barSlice === null;
  const passes = state.passes + 1;

  if (credit >= 0.85) {
    const cleanStreak = state.cleanStreak + 1;
    if (cleanStreak >= 2) {
      if (state.tempoPct < state.targetPct - 1e-6) {
        const nextPct = roundPct(Math.min(state.targetPct, state.tempoPct + state.stepUpPct));
        return {
          state: { ...state, tempoPct: nextPct, cleanStreak: 0, missStreak: 0, passes },
          action: "promote",
          countsTowardMastery,
        };
      }
      return {
        state: {
          ...state,
          cleanStreak: 0,
          missStreak: 0,
          passes,
          masteredAtTarget: countsTowardMastery ? true : state.masteredAtTarget,
        },
        action: "target-complete",
        countsTowardMastery,
      };
    }
    return {
      state: { ...state, cleanStreak, missStreak: 0, passes },
      action: "hold",
      countsTowardMastery,
    };
  }

  if (credit < 0.65) {
    const missStreak = state.missStreak + 1;
    if (missStreak >= 2) {
      const nextPct = roundPct(Math.max(state.minPct, state.tempoPct - state.stepDownPct));
      return {
        state: { ...state, tempoPct: nextPct, cleanStreak: 0, missStreak: 0, passes },
        action: "demote",
        countsTowardMastery,
      };
    }
    return {
      state: { ...state, cleanStreak: 0, missStreak, passes },
      action: "hold",
      countsTowardMastery,
    };
  }

  return {
    state: { ...state, cleanStreak: 0, missStreak: 0, passes },
    action: "hold",
    countsTowardMastery,
  };
}

/** Infer total bars in a trial from `params.bars`, else from events and `tapTargets`. */
export function barsOfTrial(trial: Trial<Answer>): number {
  if (typeof trial.params.bars === "number" && Number.isFinite(trial.params.bars)) {
    return Math.max(1, Math.round(trial.params.bars));
  }
  let maxBar = 1;
  for (const e of trial.events) {
    const startBar = e.onset[0] / e.onset[1];
    // Event onset is in bars (0-based); add a tiny epsilon so exact bar starts belong to startBar + 1.
    maxBar = Math.max(maxBar, Math.floor(startBar + 1e-6) + 1);
  }
  if (Array.isArray(trial.params.tapTargets) && trial.cps > 0) {
    for (const t of trial.params.tapTargets as number[]) {
      if (typeof t === "number" && Number.isFinite(t)) {
        maxBar = Math.max(maxBar, Math.floor(t * trial.cps + 1e-6) + 1);
      }
    }
  }
  return Math.max(1, maxBar);
}

/** Infer effective BPM in a trial from `params.bpm`, else from `cps` and meter units per bar. */
export function bpmOfTrial(trial: Trial<Answer>): number {
  if (typeof trial.params.bpm === "number" && Number.isFinite(trial.params.bpm)) {
    return Math.round(trial.params.bpm);
  }
  const meterId = (trial.params.meter as MeterId | undefined) ?? "4/4";
  const units = (METERS[meterId] ?? METERS["4/4"]).unitsPerBar;
  return Math.max(20, Math.round(trial.cps * 60 * units));
}

/**
 * Scales a rhythm/tap trial's tempo (`cps`) and optionally slices it to a 1-based inclusive bar range
 * `[startBar, endBar]`, keeping `events`, `tapTargets`, and `tapLanes` aligned to the new clock.
 */
export function scaleTrialForSpeedBuilder(
  trial: Trial<Answer>,
  opts: { tempoPct: number; barSlice?: [number, number] | null },
): Trial<Answer> {
  const pct = clamp(opts.tempoPct, 0.4, 1.25);
  const origCps = trial.cps;
  const newCps = origCps * pct;
  const rawBars = barsOfTrial(trial);
  const origBpm = bpmOfTrial(trial);

  const slice = opts.barSlice ?? null;
  const startBar = slice ? clamp(Math.round(slice[0]), 1, rawBars) : 1;
  const endBar = slice ? clamp(Math.round(slice[1]), startBar, rawBars) : rawBars;
  const sliceCount = endBar - startBar + 1;

  const origBarSec = 1 / origCps;
  const startSec = (startBar - 1) * origBarSec;
  const endSec = endBar * origBarSec;

  const mapTime = (t: number): number => (t - startSec) / pct;
  const inWindow = (t: number): boolean => t >= startSec - 1e-4 && t < endSec - 1e-4;

  const events = trial.events
    .map((e) => {
      const onset = e.onset[0] / e.onset[1];
      return { e, onset };
    })
    .filter(({ onset }) => onset >= startBar - 1 - 1e-6 && onset < endBar - 1e-6)
    .map(({ e }) => ({
      ...e,
      onset: [e.onset[0] - (startBar - 1) * e.onset[1], e.onset[1]] as const,
    }));

  const params: Record<string, unknown> = {
    ...trial.params,
    bars: sliceCount,
    bpm: Math.round(origBpm * pct),
    speedBuilderPct: roundPct(pct),
    ...(slice ? { barSlice: [startBar, endBar] as [number, number] } : {}),
  };

  if (Array.isArray(trial.params.tapTargets)) {
    const rawTargets = trial.params.tapTargets as number[];
    if (slice) {
      params.tapTargets = rawTargets.filter(inWindow).map((t) => Math.max(0, mapTime(t)));
    } else {
      params.tapTargets = rawTargets.map((t) => t / pct);
    }
  }

  if (Array.isArray(trial.params.tapLanes)) {
    params.tapLanes = (trial.params.tapLanes as { label: string; key: string; targets: number[] }[]).map(
      (lane) => ({
        ...lane,
        targets: slice
          ? lane.targets.filter(inWindow).map((t) => Math.max(0, mapTime(t)))
          : lane.targets.map((t) => t / pct),
      }),
    );
  }

  return {
    ...trial,
    cps: newCps,
    events,
    params,
  };
}

// --- Microtiming pocket analyzer ------------------------------------------------------------------

export interface MicrotimingPass {
  targets: readonly number[];
  taps: readonly number[];
}

export interface SubdivisionOffset {
  passIndex: number;
  targetSec: number;
  /** Position inside a bar normalized to [0, 1). */
  barPos: number;
  /** Numeric slot label (`"1"`, `"e"`, `"&"`, `"a"`, `"2"`, …). */
  slotLabel: string;
  /** Descriptive label (`"beat 1"`, `"& of 2"`, `"the 'a' of 2"`, …). */
  beatLabel: string;
  /** Signed offset in ms: negative = early (rushing), positive = late (dragging). */
  offsetMs: number;
}

export interface SubdivisionPocketBucket {
  beatLabel: string;
  slotLabel: string;
  barPos: number;
  count: number;
  meanMs: number;
  sdMs: number;
}

export interface MicrotimingSummary {
  count: number;
  /** Mean signed offset in ms (negative = rushing, positive = dragging). */
  meanMs: number;
  medianMs: number;
  /** Standard deviation in ms. */
  sdMs: number;
  /** Interquartile range (Q3 − Q1) in ms. */
  iqrMs: number;
  /** Per-subdivision aggregated bias sorted by metric position. */
  buckets: SubdivisionPocketBucket[];
  /** Individual scatter points across all passes. */
  points: SubdivisionOffset[];
  /** Worst rushing/dragging subdivision bucket when |meanMs| >= 12 ms. */
  worstBucket: SubdivisionPocketBucket | null;
  /** Short calm coaching summary (e.g. "Rushing by ~18 ms on beat 3"). */
  headline: string;
}

function quantileSorted(sorted: readonly number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = (sorted.length - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  const a = sorted[lo] ?? 0;
  const b = sorted[hi] ?? a;
  return a + (b - a) * (idx - lo);
}

function meanOf(xs: readonly number[]): number {
  return xs.length === 0 ? 0 : xs.reduce((s, x) => s + x, 0) / xs.length;
}

function sdOf(xs: readonly number[], mu: number): number {
  if (xs.length < 2) return 0;
  const variance = xs.reduce((s, x) => s + (x - mu) * (x - mu), 0) / xs.length;
  return Math.sqrt(variance);
}

function labelForBarPos(barPos: number, meterId: MeterId): { slotLabel: string; beatLabel: string } {
  const meter = METERS[meterId] ?? METERS["4/4"];
  const quant960 = Math.round((((barPos % 1) + 1) % 1) * 960);
  const pos = barPosition([quant960, 960], meter);
  const raw = pos.label.trim();
  // Format friendly coaching phrases like "the 'a' of 2" or "beat 3".
  const beatMatch = /^(\d+)$/.exec(raw);
  const beatNum = beatMatch?.[1];
  if (beatNum) return { slotLabel: beatNum, beatLabel: `beat ${beatNum}` };
  const subMatch = /^(\d+)\s*([e&a]|la|li|trip|let)$/i.exec(raw);
  const subBeat = subMatch?.[1];
  const sub = subMatch?.[2];
  if (subBeat && sub) {
    return { slotLabel: sub, beatLabel: `the '${sub}' of ${subBeat}` };
  }
  return { slotLabel: raw, beatLabel: raw.startsWith("beat") ? raw : `beat ${raw}` };
}

/**
 * Aggregates signed tap offsets (`ms`, early = negative, late = positive) per beat/subdivision
 * across one or more tap passes, returning pocket statistics and scatter plot points.
 */
export function microtimingSummary(
  passes: readonly MicrotimingPass[],
  opts: { meter?: MeterId; cps: number; windowMs?: number },
): MicrotimingSummary {
  const meterId: MeterId = opts.meter ?? "4/4";
  const windowSec = (opts.windowMs ?? 160) / 1000;
  const points: SubdivisionOffset[] = [];

  passes.forEach((pass, passIndex) => {
    const targets = [...pass.targets].sort((a, b) => a - b);
    const taps = [...pass.taps].sort((a, b) => a - b);
    if (targets.length === 0 || taps.length === 0) return;
    // Match each target to its nearest unmatched tap within windowSec (no drift removal, so rushing/dragging stays visible).
    const usedTaps = new Set<number>();
    const pairs: [number, number][] = [];
    for (const [ti, targetSec] of targets.entries()) {
      let bestPi = -1;
      let bestDist = windowSec + 1e-9;
      for (const [pi, tapSec] of taps.entries()) {
        if (usedTaps.has(pi)) continue;
        const d = Math.abs(tapSec - targetSec);
        if (d <= bestDist) {
          bestDist = d;
          bestPi = pi;
        }
      }
      if (bestPi >= 0) {
        usedTaps.add(bestPi);
        pairs.push([ti, bestPi]);
      }
    }
    for (const [ti, pi] of pairs) {
      const targetSec = targets[ti];
      const tapSec = taps[pi];
      if (targetSec === undefined || tapSec === undefined) continue;
      const offsetMs = Math.round((tapSec - targetSec) * 1000);
      if (Math.abs(offsetMs) > Math.max(windowSec * 1000, 180)) continue;
      const rawBarPos = targetSec * opts.cps;
      const barPos = Math.round((((rawBarPos % 1) + 1) % 1) * 1000) / 1000;
      const { slotLabel, beatLabel } = labelForBarPos(barPos, meterId);
      points.push({ passIndex, targetSec, barPos, slotLabel, beatLabel, offsetMs });
    }
  });

  if (points.length === 0) {
    return {
      count: 0,
      meanMs: 0,
      medianMs: 0,
      sdMs: 0,
      iqrMs: 0,
      buckets: [],
      points: [],
      worstBucket: null,
      headline: "Tap a pass to see your timing pocket.",
    };
  }

  const allOffsets = points.map((p) => p.offsetMs);
  const sorted = [...allOffsets].sort((a, b) => a - b);
  const meanMs = Math.round(meanOf(allOffsets));
  const medianMs = Math.round(quantileSorted(sorted, 0.5));
  const sdMs = Math.round(sdOf(allOffsets, meanOf(allOffsets)));
  const iqrMs = Math.round(quantileSorted(sorted, 0.75) - quantileSorted(sorted, 0.25));

  const grouped = new Map<
    string,
    { barPos: number; slotLabel: string; beatLabel: string; values: number[] }
  >();
  for (const pt of points) {
    const key = pt.beatLabel;
    const prev = grouped.get(key) ?? {
      barPos: pt.barPos,
      slotLabel: pt.slotLabel,
      beatLabel: pt.beatLabel,
      values: [],
    };
    prev.values.push(pt.offsetMs);
    grouped.set(key, prev);
  }

  const buckets: SubdivisionPocketBucket[] = [...grouped.values()]
    .map((g) => {
      const mu = meanOf(g.values);
      return {
        beatLabel: g.beatLabel,
        slotLabel: g.slotLabel,
        barPos: g.barPos,
        count: g.values.length,
        meanMs: Math.round(mu),
        sdMs: Math.round(sdOf(g.values, mu)),
      };
    })
    .sort((a, b) => a.barPos - b.barPos);

  const biased = buckets
    .filter((b) => Math.abs(b.meanMs) >= 12)
    .sort((a, b) => Math.abs(b.meanMs) - Math.abs(a.meanMs));
  const worstBucket = biased[0] ?? null;

  let headline: string;
  if (worstBucket) {
    const verb = worstBucket.meanMs < 0 ? "Rushing" : "Dragging";
    headline = `${verb} by ~${Math.abs(worstBucket.meanMs)} ms on ${worstBucket.beatLabel}`;
  } else if (Math.abs(meanMs) >= 12) {
    const verb = meanMs < 0 ? "Rushing" : "Dragging";
    headline = `${verb} slightly overall (~${Math.abs(meanMs)} ms)`;
  } else {
    headline = `Steady in the pocket (±${Math.max(1, sdMs)} ms spread)`;
  }

  return {
    count: points.length,
    meanMs,
    medianMs,
    sdMs,
    iqrMs,
    buckets,
    points,
    worstBucket,
    headline,
  };
}
