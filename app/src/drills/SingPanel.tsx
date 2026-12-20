// The PitchLane of a sing trial (ux §4.3): target ribbons as tall as the learner's tolerance, the live trace
// folded to the target's octave (an octave off is never wrong), a needle in words, and a text alternative.
// Drawn on a canvas from the live store, so the trace never re-renders React per frame.
import type { Trial } from "@oak/api";
import { useEffect, useMemo, useRef, useState } from "react";
import { dbToLevel, MicLevelMeter } from "../ui/kit/Meters.tsx";
import { useThemeName } from "../ui/theme/use-theme-name.ts";
import { useLive } from "./runtime.ts";

export interface SingTarget {
  midi: number;
  on: number;
  off: number;
}

const NOTE_NAMES = ["C", "C♯", "D", "E♭", "E", "F", "F♯", "G", "A♭", "A", "B♭", "B"];
export const noteName = (midi: number): string =>
  `${NOTE_NAMES[((Math.round(midi) % 12) + 12) % 12]}${Math.floor(Math.round(midi) / 12) - 1}`;

/** Folds a sung pitch to the octave nearest the target (contracts §8.1: per-note octave folding). */
export function fold(midi: number, target: number): number {
  return midi + 12 * Math.round((target - midi) / 12);
}

/** The target sounding at `t`, else the nearest one in time. */
export function targetAt(targets: readonly SingTarget[], t: number): SingTarget | null {
  let best: SingTarget | null = null;
  let bestD = Number.POSITIVE_INFINITY;
  for (const g of targets) {
    const d = t < g.on ? g.on - t : t > g.off ? t - g.off : 0;
    if (d < bestD) {
      best = g;
      bestD = d;
    }
  }
  return best;
}

/** "a little low (−30¢)", "spot on", "a little high (+40¢)". */
export function needleText(cents: number, tol: number): string {
  const c = Math.round(cents);
  if (Math.abs(c) <= Math.max(10, tol / 3)) return "spot on";
  const word = Math.abs(c) > tol ? "" : "a little ";
  return `${word}${c < 0 ? "low" : "high"} (${c > 0 ? "+" : "−"}${Math.abs(c)}¢)`;
}

function cssVar(name: string, fallback: string): string {
  if (typeof document === "undefined") return fallback;
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;
}

export function SingPanel({
  trial,
  targets,
  tolCents,
  active,
  micOpen,
  label,
  labels,
  guideOnly,
  blind,
  compact,
}: {
  trial: Trial;
  targets: readonly SingTarget[];
  tolCents: number;
  /** Ribbon labels per target ("5", "5 · sol"); note names when absent (an unkeyed trial). */
  labels?: readonly string[] | undefined;
  /** Show the tuning ribbon and live needle without naming the pitch to find. */
  guideOnly?: boolean;
  /** The sung window is open (the trace and needle are live). */
  active: boolean;
  /** The microphone is open (the level meter is live). */
  micOpen: boolean;
  label: string;
  /**
   * Singing what is still to be answered: the lane shows only when each
   * note is sung (one column per chord or written note) over the learner's range, never the target pitches, and
   * the trace is not folded toward a target. `[low, high]` is the range drawn.
   */
  blind?: readonly [number, number] | undefined;
  /** Shorter pitch lane when stacked under an answered drill prompt (e.g. sung resolution). */
  compact?: boolean;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const lastNeedleRef = useRef(0);
  const reading = trial.params.singMode === "sight";
  const echo = trial.family === "fam.mel.echo";
  const interval = trial.family === "fam.int.sing";
  const isBlind = blind !== undefined;
  const labelText = useMemo(
    () =>
      isBlind
        ? targets.map((_, i) => `${reading || echo || interval ? "Note" : "Chord"} ${i + 1}`)
        : guideOnly
          ? targets.map(() => "Pitch guide")
          : (labels ?? targets.map((t) => noteName(t.midi))),
    [isBlind, targets, reading, echo, interval, guideOnly, labels],
  );
  const [needle, setNeedle] = useState<string | null>(null);
  const levelDb = useLive((s) => s.levelDb);
  const theme = useThemeName();
  const delayed = trial.params.liveTrace === false && micOpen;
  const span = Math.max(1, ...targets.map((t) => t.off)) + 0.4;
  const lo = blind ? blind[0] : targets.length > 0 ? Math.min(...targets.map((t) => t.midi)) - 3 : 57;
  const hi = blind ? blind[1] : targets.length > 0 ? Math.max(...targets.map((t) => t.midi)) + 3 : 63;

  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const draw = () => {
      const ctx = el.getContext("2d");
      if (!ctx) return;
      const dpr = window.devicePixelRatio || 1;
      const w = el.clientWidth;
      const h = el.clientHeight;
      if (el.width !== Math.round(w * dpr)) el.width = Math.round(w * dpr);
      if (el.height !== Math.round(h * dpr)) el.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      const x = (t: number) => (Math.max(0, Math.min(span, t)) / span) * w;
      const y = (m: number) => h - ((m - lo) / Math.max(1, hi - lo)) * h;
      const accent = cssVar("--oak-accent", "#2f6b45");
      const text2 = cssVar("--oak-text-3", "#6e6457");
      const lane = cssVar("--oak-lane-in", "rgba(47,107,69,0.08)");
      const font = `12px ${cssVar("--oak-font-sans", "system-ui")}`;
      // Blind: one column per note to sing, no pitch shown.
      if (isBlind)
        for (const [i, g] of targets.entries()) {
          ctx.fillStyle = lane;
          ctx.fillRect(x(g.on), 0, x(g.off) - x(g.on), h);
          ctx.fillStyle = text2;
          ctx.font = font;
          const width = x(g.off) - x(g.on);
          ctx.fillText(echo && width < 54 ? String(i + 1) : (labelText[i] ?? ""), x(g.on) + 4, 14);
        }
      // Ribbons: ±tolerance around each target.
      for (const g of isBlind ? [] : targets) {
        const band = tolCents / 100;
        ctx.fillStyle = lane;
        ctx.strokeStyle = accent;
        ctx.lineWidth = 1;
        const top = y(g.midi + band);
        const bot = y(g.midi - band);
        ctx.fillRect(x(g.on), top, x(g.off) - x(g.on), bot - top);
        ctx.strokeRect(x(g.on) + 0.5, top + 0.5, x(g.off) - x(g.on) - 1, bot - top - 1);
        ctx.fillStyle = text2;
        ctx.font = font;
        ctx.fillText(labelText[targets.indexOf(g)] ?? noteName(g.midi), x(g.on) + 4, top - 4);
      }
      // The live trace, folded to the target octave; gaps where unvoiced.
      const frames = delayed ? [] : useLive.getState().frames;
      ctx.strokeStyle = accent;
      ctx.lineWidth = 3;
      ctx.lineJoin = "round";
      ctx.beginPath();
      let pen = false;
      let prevM: number | null = null;
      let latest: { t: number; m: number } | null = null;
      for (const f of frames) {
        if (f.midi === null || f.t < 0) {
          pen = false;
          prevM = null;
          continue;
        }
        const g = isBlind ? null : targetAt(targets, f.t);
        const m = g ? fold(f.midi, g.midi) : f.midi;
        if (pen && prevM !== null && Math.abs(m - prevM) > 6) pen = false;
        const px = x(f.t);
        const py = y(Math.max(lo, Math.min(hi, m)));
        if (pen) ctx.lineTo(px, py);
        else ctx.moveTo(px, py);
        pen = true;
        prevM = m;
        latest = { t: f.t, m };
      }
      ctx.stroke();
      if (echo && active) {
        const { clock, windowStart } = useLive.getState();
        if (clock && windowStart !== null) {
          ctx.fillStyle = accent;
          ctx.fillRect(x(clock() - windowStart), 0, 2, h);
        }
      }
      const now = performance.now();
      // Short unvoiced gaps are normal. A rest or a fresh take must clear the old verdict.
      if (!active || isBlind || !latest || (frames.at(-1)?.t ?? 0) - latest.t > 0.15) {
        setNeedle(null);
      } else if (now - lastNeedleRef.current > 250) {
        lastNeedleRef.current = now;
        const g = targetAt(targets, latest.t);
        if (g) setNeedle(needleText((latest.m - g.midi) * 100, tolCents));
      }
    };
    draw();
    const unsub = useLive.subscribe(draw);
    const onResize = () => draw();
    window.addEventListener("resize", onResize);
    return () => {
      unsub();
      window.removeEventListener("resize", onResize);
    };
  }, [targets, tolCents, span, lo, hi, labelText, isBlind, active, delayed, echo, theme]);

  const first = targets[0];
  return (
    <div className="flex flex-col gap-3">
      <canvas
        ref={canvas}
        className={`${compact ? "h-28" : "h-36"} w-full rounded-control border border-border bg-surface-2`}
        aria-hidden
        data-testid="pitch-lane"
      />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-text-2" aria-live="polite" data-testid="sing-needle">
          {guideOnly
            ? "Aim for the shaded band. The guide shows how close you are as you sing."
            : blind && interval
              ? "Find the note by ear. The target appears after your turn."
              : blind
                ? echo
                  ? `Sing ${targets.length} notes by ear. The boxes show the rhythm. Pitches appear after your turn.`
                  : reading
                    ? "Sing from the staff. The numbered boxes show when each note starts."
                    : `${label} ${targets.length} ${targets.length === 1 ? "note" : "notes"}, one per chord.`
                : first
                  ? `Target ${targets.length > 1 ? labelText.join(", ") : (labelText[0] ?? noteName(first.midi))}.`
                  : label}{" "}
          {delayed ? (
            <span>Your pitch line appears after you sing.</span>
          ) : active && needle ? (
            `You are ${needle}.`
          ) : (
            ""
          )}
        </p>
        <MicLevelMeter
          className="w-56"
          live={micOpen}
          level={dbToLevel(levelDb)}
          label="Your voice"
          segments={16}
        />
      </div>
      {trial.params.mode === "sing" && !active && (
        <p className="text-sm text-text-3">
          {interval
            ? "Try the leap in the direction shown. Oak checks the note in any octave."
            : "Any vowel works. An octave higher or lower counts."}
        </p>
      )}
    </div>
  );
}
