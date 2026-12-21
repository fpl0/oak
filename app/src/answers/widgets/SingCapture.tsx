// Sing capture (contracts §8, ux §4.3 PitchLane): the mic through `app/src/lib/mic.ts` only, a live trace of the
// tracked pitch folded onto the target lane, a ribbon per target at ±tolerance, a needle in words (never red or
// green), and the per-note credit from `gradeSungLive` while singing and `gradeSung` at the end: the fill, the tick
// and the grade come from the one rule. Wave 3: degree patterns and sight-singing — targets labelled with numbers or
// syllables (`SingEnv.labels`), the tolerance from the server's ladder (`tolCents`), a count-in with numerals, the
// reference (home, and a few chords that set it), "Hear it" (after the take in sight mode) and "Play my pitches" (the
// tracked pitches played back; never audio). Quiet mode or no usable mic: "listen and self-check" (contracts §8.5),
// which reports quiet evidence and records nothing. Wave 4: the live trace wears the degree colour of the target it is
// in band of (neutral out of band), each coloured run labelled with its degree.
import type { MicSession } from "@oak/audio";
import type { KeySpec, LearnerProfile } from "@oak/content-kit";
import { LENIENT_CENTS, type PitchFrame, type SungResult } from "@oak/pitch";
import { clsx } from "clsx";
import { Check, Ear, Home, Mic, Music2, Play, RotateCcw, Square, X } from "lucide-react";
import { type Ref, useEffect, useRef, useState } from "react";
import { isDesktopApp } from "../../lib/app-update.ts";
import { onAudioStop } from "../../lib/oak.ts";
import { Button, dbToLevel, MicLevelMeter } from "../../ui/kit/index.ts";
import { degreeStyle, type ThemeName } from "../../ui/theme/palette.ts";
import { useThemeName } from "../../ui/theme/use-theme-name.ts";
import { beginVoiceTake } from "../../voice/recheck.ts";
import {
  appAudio,
  NEUTRAL_PROFILE,
  type QuietEvidence,
  type SingPreparation,
  useAnswerEnv,
} from "../env.tsx";
import {
  cadenceChords,
  centsText,
  DEFAULT_SING_TOL,
  fitNotes,
  gradeLive,
  gradeTake,
  heardCents,
  liveNeedle,
  needleWords,
  noteIssue,
  noteMarkText,
  type SingNote,
  summarize,
  type TracePoint,
  takeNotes,
  takeProblem,
  takeSeconds,
  targetLabel,
  targetSpoken,
  traceKey,
  traceOf,
  traceSegments,
  tuningOffset,
  voiceOctave,
} from "../sing.ts";
import type { AnswerWidgetProps } from "../types.ts";
import {
  AnswerFrame,
  KeyHint,
  SubmitHint,
  TAKE_RETRY_PROPS,
  TakeRetryLabel,
  useTakeRetryKey,
} from "../ui.tsx";
import { FindHome } from "./FindHome.tsx";

type Phase = "idle" | "cue" | "opening" | "singing" | "done" | "quiet";

const LANE_H = 220;

function cssVar(el: Element, name: string, fallback: string): string {
  return getComputedStyle(el).getPropertyValue(name).trim() || fallback;
}

interface LaneColors {
  surface: string;
  border: string;
  text: string;
  text3: string;
  accent: string;
  amber: string;
  lane: string;
}

const laneColorCache = new WeakMap<Element, { theme: ThemeName; colors: LaneColors }>();

function readLaneColors(canvas: Element, theme: ThemeName): LaneColors {
  const hit = laneColorCache.get(canvas);
  if (hit && hit.theme === theme) return hit.colors;
  const colors: LaneColors = {
    surface: cssVar(canvas, "--oak-surface-2", "#efe9de"),
    border: cssVar(canvas, "--oak-border", "#ddd3c3"),
    text: cssVar(canvas, "--oak-text", "#1f1a14"),
    text3: cssVar(canvas, "--oak-text-3", "#6e6457"),
    accent: cssVar(canvas, "--oak-accent", "#2f6b45"),
    amber: cssVar(canvas, "--oak-accent-2", "#b7791f"),
    lane: cssVar(canvas, "--oak-lane-in", "rgba(47,107,69,.06)"),
  };
  laneColorCache.set(canvas, { theme, colors });
  return colors;
}

function drawLane(
  canvas: HTMLCanvasElement,
  notes: readonly SingNote[],
  trace: readonly TracePoint[],
  graded: readonly { cents: number | null; measuredCents?: number; credit: number }[] | null,
  tolCents: number,
  span: number,
  now: number | null,
  showTrace: boolean,
  key: KeySpec | null,
  theme: ThemeName,
) {
  const dpr = window.devicePixelRatio || 1;
  const w = canvas.clientWidth;
  const h = LANE_H;
  if (canvas.width !== Math.round(w * dpr)) canvas.width = Math.round(w * dpr);
  if (canvas.height !== Math.round(h * dpr)) canvas.height = Math.round(h * dpr);
  const g = canvas.getContext("2d");
  if (!g) return;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, w, h);
  const c = readLaneColors(canvas, theme);
  g.fillStyle = c.surface;
  g.fillRect(0, 0, w, h);
  const midis = notes.map((n) => n.midi);
  const lo = Math.min(...midis) - 2.5;
  const hi = Math.max(...midis) + 2.5;
  const y = (m: number) => h - 14 - ((m - lo) / (hi - lo)) * (h - 28);
  const x = (t: number) => 8 + (Math.max(0, Math.min(span, t)) / span) * (w - 16);
  // Semitone lines.
  g.strokeStyle = c.border;
  g.lineWidth = 1;
  for (let m = Math.ceil(lo); m <= hi; m++) {
    g.beginPath();
    g.moveTo(0, Math.round(y(m)) + 0.5);
    g.lineTo(w, Math.round(y(m)) + 0.5);
    g.stroke();
  }
  // Fill shows credit. The tick follows the measured pitch, like the live trace.
  notes.forEach((n, i) => {
    const top = y(n.midi + tolCents / 100);
    const bottom = y(n.midi - tolCents / 100);
    const x0 = x(n.at);
    const x1 = x(n.at + n.dur);
    const nr = graded?.[i];
    g.fillStyle = c.lane;
    g.fillRect(x0, top, x1 - x0, bottom - top);
    if (nr && nr.cents !== null) {
      g.globalAlpha = 0.15 + 0.45 * nr.credit;
      g.fillStyle = c.accent;
      g.fillRect(x0, top, x1 - x0, bottom - top);
      g.globalAlpha = 1;
      const ty = y(n.midi + Math.max(-100, Math.min(100, heardCents(nr) ?? nr.cents)) / 100);
      g.strokeStyle = c.text;
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(x1 - 14, ty);
      g.lineTo(x1 - 2, ty);
      g.stroke();
    }
    g.strokeStyle = c.accent;
    g.lineWidth = 1.5;
    g.strokeRect(x0 + 0.5, top + 0.5, x1 - x0 - 1, bottom - top - 1);
    g.fillStyle = c.text;
    g.font = "600 12px Inter Variable, system-ui, sans-serif";
    g.fillText(n.label ?? "", x0 + 4, top - 4);
  });
  // The live trace (ux §4.3): 3 px, in the degree colour while the voice is in a target's band, `--text-3` out of
  // it, gaps for unvoiced frames. A thin ink underlay keeps the light colours (3 on Paper) on their edge, and each
  // coloured run ends in its degree label: a degree colour never appears without its number.
  if (showTrace) {
    const segs = traceSegments(trace, notes, tolCents, key);
    const path = (pts: readonly { t: number; midi: number }[]) => {
      g.beginPath();
      let pen = false;
      let prevM: number | null = null;
      for (const pt of pts) {
        if (pt.t < 0 || pt.t > span) {
          pen = false;
          prevM = null;
          continue;
        }
        if (pen && prevM !== null && Math.abs(pt.midi - prevM) > 6) pen = false;
        const px = x(pt.t);
        const py = y(Math.max(lo, Math.min(hi, pt.midi)));
        if (pen) g.lineTo(px, py);
        else g.moveTo(px, py);
        pen = true;
        prevM = pt.midi;
      }
    };
    g.lineJoin = "round";
    g.lineCap = "round";
    for (const seg of segs) {
      const st = seg.degree ? degreeStyle(seg.degree, theme) : null;
      if (st) {
        path(seg.points);
        g.strokeStyle = c.text;
        g.globalAlpha = 0.55;
        g.lineWidth = 5;
        g.stroke();
        g.globalAlpha = 1;
      }
      path(seg.points);
      g.strokeStyle = st ? st.fill : c.text3;
      g.lineWidth = 3;
      g.stroke();
    }
    // The degrees drawn in colour, in order, for tests and for the text alternative's consistency.
    canvas.dataset.traceDegrees = [
      ...new Set(segs.filter((x) => x.degree && x.points.length > 1).map((x) => x.degree)),
    ].join(" ");
    g.font = "600 11px Inter Variable, system-ui, sans-serif";
    for (const seg of segs) {
      const end = seg.points[seg.points.length - 1];
      const start = seg.points[0];
      if (!seg.degree || !end || !start || end.t - start.t < 0.2 || end.t > span) continue;
      const st = degreeStyle(seg.degree, theme);
      const label = st.text;
      const w = g.measureText(label).width + 8;
      const lx = Math.min(x(end.t) + 4, canvas.clientWidth - w - 2);
      const ly = y(Math.max(lo, Math.min(hi, end.midi))) - 8;
      g.fillStyle = st.fill;
      g.fillRect(lx, ly, w, 16);
      g.strokeStyle = st.outline ?? c.text;
      g.lineWidth = 1;
      g.strokeRect(lx + 0.5, ly + 0.5, w - 1, 15);
      g.fillStyle = st.label;
      g.fillText(label, lx + 4, ly + 12);
    }
  }
  if (now !== null && now >= 0) {
    g.strokeStyle = c.amber;
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(x(now), 0);
    g.lineTo(x(now), h);
    g.stroke();
  }
}

export function SingNoteStatus({
  preparation,
  onRetry,
  retryRef,
}: {
  preparation: SingPreparation;
  onRetry?: () => void;
  retryRef?: Ref<HTMLButtonElement>;
}) {
  if (preparation.state === "loading")
    return (
      <p role="status" className="text-sm text-text-2">
        Preparing the notes…
      </p>
    );
  return (
    <div className="flex flex-wrap items-center gap-2">
      <p role="alert" className="text-sm text-issue">
        {preparation.state === "empty"
          ? "Oak couldn’t find any notes in this part."
          : "Oak couldn’t prepare the notes."}
      </p>
      <Button
        ref={retryRef ?? null}
        size="sm"
        data-enter="native"
        onClick={() => {
          onRetry?.();
          preparation.retry();
        }}
      >
        Retry loading notes
      </Button>
    </div>
  );
}

export function SingCaptureAnswer(p: AnswerWidgetProps<"mic">) {
  const { value, onChange, disabled, feedback } = p;
  const env = useAnswerEnv();
  const setup = env.sing;
  const baseProfile = env.profile ?? NEUTRAL_PROFILE;
  // The server's ladder decides the tolerance (wave3.md §5.3): it reaches the grade through the profile.
  const profile: LearnerProfile =
    setup?.tolCents !== undefined
      ? { ...baseProfile, singTolCents: setup.tolCents as LearnerProfile["singTolCents"] }
      : baseProfile;
  const audio = env.audio ?? appAudio;
  const tol = setup?.tol ?? DEFAULT_SING_TOL;
  const tolCents = tol.lenient ? LENIENT_CENTS : tol.cents === "learner" ? profile.singTolCents : tol.cents;
  const showTrace = setup?.showTrace ?? "live";
  const labels = setup?.labels ?? "numbers";
  const beat = setup?.countIn ? 60 / setup.countIn.bpm : 0;
  const leadIn = setup?.countIn ? setup.countIn.beats * beat : (setup?.leadIn ?? 1);
  const fitted = setup ? fitNotes(setup.notes, profile) : { notes: [], shift: 0 };
  const notes = fitted.notes.map((n) => ({ ...n, at: n.at + leadIn, label: targetLabel(n, labels) }));
  const span = takeSeconds(notes) + 0.4;
  const sight = setup?.mode === "sight";
  const ref = setup?.reference;
  const refTonic = ref ? ref.tonic + fitted.shift : null;
  // The key the trace is coloured in: the reference's home (moved with the notes), else read from a target.
  const laneKey = traceKey(
    notes,
    ref && refTonic !== null ? { tonic: refTonic, mode: ref.mode ?? "major" } : null,
  );

  const [phase, setPhase] = useState<Phase>(env.quiet ? "quiet" : value.length > 0 ? "done" : "idle");
  const onQuietChange = useRef(setup?.onQuietChange);
  onQuietChange.current = setup?.onQuietChange;
  useEffect(() => {
    onQuietChange.current?.(phase === "quiet");
  }, [phase]);
  // Why the self-check is showing: Quiet mode (server state), the learner's choice, or the mic.
  const [quietBy, setQuietBy] = useState<"mode" | "choice" | "mic">(env.quiet ? "mode" : "choice");
  const [problem, setProblem] = useState<string | null>(null);
  const [result, setResult] = useState<SungResult | null>(null);
  const [trace, setTrace] = useState<TracePoint[]>([]);
  const [now, setNow] = useState<number | null>(null);
  const [level, setLevel] = useState(0);
  const [selfCheck, setSelfCheck] = useState<QuietEvidence["selfCheck"] | null>(null);
  const [srLine, setSrLine] = useState("");
  const canvas = useRef<HTMLCanvasElement>(null);
  const session = useRef<MicSession | null>(null);
  const frames = useRef<PitchFrame[]>([]);
  const startAt = useRef(0);
  const ctxRef = useRef<AudioContext | null>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const retried = useRef(false);
  useEffect(() => {
    if (!retried.current || env.singPreparation?.state === "loading") return;
    retried.current = false;
    if (document.activeElement === document.body) btn.current?.focus();
  }, [env.singPreparation]);
  const request = useRef<AbortController | null>(null);
  const [playback, setPlayback] = useState<"target" | "take" | null>(null);
  const listening = playback !== null;
  const [heardTarget, setHeardTarget] = useState(false);
  // Two prompts can share a page. An earlier loop must not start a take
  // after a second prompt has already become active.
  const cancel = () => {
    if (!request.current) return;
    request.current.abort();
    request.current = null;
    setPlayback(null);
    session.current?.close();
    session.current = null;
    setPhase((ph) => (ph === "cue" || ph === "opening" || ph === "singing" ? "idle" : ph));
  };
  const begin = () => {
    window.dispatchEvent(new Event("oak:sing-start"));
    const active = new AbortController();
    request.current = active;
    onAudioStop(active, cancel);
    return active.signal;
  };
  useEffect(() => {
    window.addEventListener("oak:sing-start", cancel);
    return () => window.removeEventListener("oak:sing-start", cancel);
  }, []);

  useEffect(() => {
    if (env.quiet) {
      request.current?.abort();
      setPlayback(null);
      session.current?.close();
      session.current = null;
      setPhase("quiet");
      setQuietBy("mode");
    } else if (quietBy === "mode" && phase === "quiet") {
      // Quiet mode switched off (here or in another tab): the mic is offered again. A self-check the learner
      // chose ("Can't sing now") stays as it is.
      setPhase(value.length > 0 ? "done" : "idle");
      setQuietBy("choice");
    }
  }, [env.quiet]);
  // Playback (the target, the reference, the take): timers cleared on unmount and on every new playback.
  const timers = useRef<number[]>([]);
  const clearTimers = () => {
    for (const t of timers.current) window.clearTimeout(t);
    timers.current = [];
  };
  useEffect(() => clearTimers, []);
  const playSeq = (seq: readonly { midi: number | readonly number[]; at: number; dur: number }[]) => {
    clearTimers();
    for (const n of seq)
      timers.current.push(
        window.setTimeout(() => audio.playNote(n.midi, { dur: n.dur }), Math.max(0, n.at) * 1000),
      );
  };
  // The standalone widget has notes instead of a lesson player. Use the same
  // sequence timing, including the duration of its last note, before reporting.
  const playNotes = async (seq: readonly SingNote[], signal: AbortSignal) => {
    if (!seq.length) throw new Error("Missing notes");
    playSeq(seq);
    await new Promise<void>((resolve) => {
      const cancel = () => {
        clearTimers();
        resolve();
      };
      signal.addEventListener("abort", cancel, { once: true });
      timers.current.push(
        window.setTimeout(() => {
          signal.removeEventListener("abort", cancel);
          resolve();
        }, takeSeconds(seq) * 1000),
      );
    });
  };
  const listen = async (which: "target" | "take" = "target", automatic = false) => {
    if (playback === which) {
      cancel();
      return;
    }
    const signal = begin();
    setPlayback(which);
    setProblem(null);
    try {
      if (which === "take") {
        const captured = takeNotes(result?.notes ?? value, notes).map((n) => ({
          ...n,
          at: Math.max(0, n.at - leadIn),
        }));
        await (setup?.playPitches ?? playNotes)(captured, signal);
      } else {
        if (ref?.findHome) {
          if (!setup?.playCue) throw new Error("Missing loop");
          await setup.playCue(signal);
        } else if (setup?.playTarget) await setup.playTarget(signal, automatic);
        else
          await playNotes(
            notes.map((n) => ({ ...n, at: n.at - leadIn })),
            signal,
          );
        if (!signal.aborted) setHeardTarget(true);
      }
    } catch {
      if (!signal.aborted) setProblem("The music didn’t start. Try playing it again.");
    } finally {
      if (!signal.aborted) setPlayback(null);
    }
  };
  // Home and the chords that set it are the shared singing reference (@oak/strudel/reference) when the host
  // has it, so every sung step and trial hears the same home; else the piano.
  const playHome = () => {
    if (refTonic === null) return;
    window.dispatchEvent(new Event("oak:sing-start"));
    clearTimers();
    if (audio.reference) audio.reference("tonic", refTonic);
    else audio.playNote(refTonic, { dur: 1.2 });
  };
  const playChords = () => {
    if (refTonic === null) return;
    window.dispatchEvent(new Event("oak:sing-start"));
    if (ref?.tonicChord) {
      clearTimers();
      audio.playNote(ref.tonicChord, { dur: 1.5 });
      return;
    }
    if (audio.reference) {
      clearTimers();
      audio.reference("cadence", refTonic, ref?.mode ?? "major");
      return;
    }
    playSeq(
      cadenceChords(refTonic, ref?.mode ?? "major").map((c, i) => ({ midi: c, at: i * 0.75, dur: 0.7 })),
    );
  };
  useEffect(() => {
    if (p.autoFocus) btn.current?.focus();
  }, [p.autoFocus]);
  // The host's "Try again" (docs/design/retry.md §2.5): a new take starts at once, no second press.
  const retakes = useRef(p.retake ?? 0);
  useEffect(() => {
    const n = p.retake ?? 0;
    if (n <= retakes.current) return;
    retakes.current = n;
    if (phase !== "quiet" && phase !== "singing" && phase !== "opening" && phase !== "cue") void sing();
  }, [p.retake]);
  const locked = p.locked === true;
  useEffect(
    () => () => {
      request.current?.abort();
      session.current?.close();
    },
    [],
  );

  // What the lane and the chips show: the live or final result, else a stored take's summary (`value`).
  const hideVerdict = env.submitVerb === "save";
  const graded = result?.notes ?? (value.length > 0 ? value : null);
  const savedPattern = !result && value.length > 1;
  const matched = value.filter((n) => n.credit >= 1).length;
  const offset = tuningOffset(result);
  const takeIssue = result ? takeProblem(result.diagnostics) : null;
  const done = hideVerdict
    ? takeIssue
      ? `Take recorded. ${takeIssue.text}`
      : "Take recorded."
    : takeIssue
      ? `Done. ${takeIssue.text}`
      : savedPattern
        ? `Saved score. ${matched} of ${value.length} matched. Cents show the pitches used for scoring.`
        : offset
          ? `Done. ${matched} of ${value.length} matched. Cents show what Oak heard against each target. Oak allowed for the pattern being ${Math.abs(offset)}¢ ${offset < 0 ? "flat" : "sharp"} overall.`
          : `Done: ${matched} of ${value.length} in tune.`;
  // Redraw on every change (cheap: a few hundred points), a theme switch or canvas resize included: the canvas
  // reads the theme's tokens and clientWidth when it draws.
  const theme = useThemeName();
  const drawRef = useRef<() => void>(() => {});
  drawRef.current = () => {
    void theme;
    const el = canvas.current;
    if (!el || notes.length === 0) return;
    drawLane(
      el,
      notes,
      trace,
      hideVerdict ? null : graded,
      tolCents,
      span,
      phase === "singing" ? now : null,
      showTrace === "live" || (showTrace === "after" && phase === "done"),
      laneKey,
      theme,
    );
  };
  useEffect(() => {
    drawRef.current();
  }, [notes, trace, hideVerdict, graded, tolCents, span, phase, now, showTrace, laneKey, theme]);
  const hasCanvas = phase !== "quiet" && notes.length > 0;
  useEffect(() => {
    const el = canvas.current;
    if (!hasCanvas || !el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => drawRef.current());
    ro.observe(el);
    return () => ro.disconnect();
  }, [hasCanvas]);

  // Keep the count close to the click. Once the singing starts, update grade and trace ten times per second.
  const counting = !!setup?.countIn && (now ?? -1) < leadIn;
  const lastSr = useRef<{ index: number; at: number } | null>(null);
  const tick = useRef<() => void>(() => {});
  tick.current = () => {
    const s = session.current;
    const ctx = ctxRef.current;
    if (!ctx || !s) return;
    const t = ctx.currentTime - startAt.current;
    setNow(t);
    setLevel(dbToLevel(s.levelDb()));
    if (setup?.countIn && t < leadIn) return;
    const fs = frames.current;
    const tr = traceOf(fs, notes, startAt.current, profile, tol.octave);
    setTrace(tr);
    setResult(gradeLive(fs, notes, startAt.current, tol, setup?.mode ?? "pitch", profile, ctx.currentTime));
    const reading = liveNeedle(notes, tr, t);
    if (!reading) setSrLine("");
    else if (lastSr.current?.index !== reading.index || t - lastSr.current.at > 1.5) {
      const { cents, index } = reading;
      lastSr.current = { index, at: t };
      const target = targetSpoken(notes[index] as SingNote, labels, index);
      const octave = voiceOctave(reading.folded);
      setSrLine(
        `Target ${target}. You're ${needleWords(cents, tolCents).words}, ${centsText(cents)}.${octave ? ` ${octave}.` : ""}`,
      );
    }
    if (t >= span) stop(true);
  };
  useEffect(() => {
    if (phase !== "singing") return;
    const id = window.setInterval(() => tick.current(), counting ? 25 : 100);
    return () => window.clearInterval(id);
  }, [phase, counting]);

  const stop = (grade: boolean) => {
    request.current?.abort();
    const s = session.current;
    session.current = null;
    s?.close();
    setNow(null);
    setLevel(0);
    if (!grade) {
      frames.current = [];
      setTrace([]);
      setResult(null);
      setSrLine("");
      setPhase("idle");
      return;
    }
    const final = gradeTake(frames.current, notes, startAt.current, tol, setup?.mode ?? "pitch", profile);
    setResult(final);
    setTrace(traceOf(frames.current, notes, startAt.current, profile, tol.octave));
    setPhase("done");
    onChange(summarize(final));
    setup?.onTake?.({
      result: final,
      startAt: startAt.current,
      frames: frames.current.length,
      pitchFrames: frames.current,
    });
    // The mic is closed. Compare once per completed read, even without Check.
    // Saved results, aborted takes and changes of page never start a model.
    if (sight) void listen("target", true);
  };

  const sing = async () => {
    if (disabled || !setup || env.quiet) return;
    // A long call may still be playing when the learner changes steps,
    // switches to Quiet or starts another take. Never open a stale mic.
    const signal = begin();
    beginVoiceTake();
    lastSr.current = null;
    setSrLine("");
    setProblem(null);
    setResult(null);
    setTrace([]);
    setNow(null);
    onChange([]);
    let startCount: ((signal: AbortSignal, interrupted: () => void) => number) | undefined;
    if (setup.countIn && audio.prepareCountIn) {
      setPhase("cue");
      try {
        startCount = await audio.prepareCountIn(setup.countIn.beats, beat);
      } catch {
        if (!signal.aborted) {
          setProblem("The count-in couldn’t load. Check the audio status and press Sing to try again.");
          setPhase("idle");
        }
        return;
      }
      if (signal.aborted) return;
    }
    if (setup.playCue) {
      setPhase("cue");
      try {
        await setup.playCue(signal);
      } catch {
        if (!signal.aborted) {
          setProblem("The singing cue didn’t finish. Press Sing to try again.");
          setPhase("idle");
        }
        return;
      }
      if (signal.aborted) return;
    }
    try {
      setPhase("opening");
      const [{ openMic }, ctx] = await Promise.all([import("../../lib/mic.ts"), audio.context()]);
      if (signal.aborted) return;
      const s = await openMic();
      if (signal.aborted) {
        s.close();
        return;
      }
      session.current = s;
      const interrupted = () => {
        if (signal.aborted || session.current !== s) return;
        stop(false);
        setProblem(
          "The microphone stopped. This take didn’t count. Check your microphone and press Sing to try again.",
        );
      };
      if (s.interrupted?.aborted) return interrupted();
      s.interrupted?.addEventListener("abort", interrupted, { once: true });
      frames.current = [];
      s.onFrame((f) => frames.current.push(f));
      ctxRef.current = ctx;
      // The response window and the numerals must share the downbeat's clock, including scheduling lead.
      const countInterrupted = () => {
        if (signal.aborted || session.current !== s) return;
        stop(false);
        setProblem("The count-in stopped. This take didn’t count. Press Sing to try again.");
      };
      startAt.current = startCount
        ? startCount(signal, countInterrupted)
        : ctx.currentTime + (setup.countIn ? 0.12 : 0);
      for (const n of notes) s.singing?.({ on: startAt.current + n.at, off: startAt.current + n.at + n.dur });
      if (setup.countIn && !startCount)
        for (let i = 0; i < setup.countIn.beats; i++) audio.click(startAt.current + i * beat, i === 0);
      setPhase("singing");
    } catch (e) {
      if (signal.aborted) return;
      const reason = (e as { reason?: string }).reason;
      session.current?.close();
      session.current = null;
      if (reason === "denied" || reason === "no-device") {
        setProblem(
          reason === "denied"
            ? isDesktopApp()
              ? "Oak doesn't have microphone access. Open System Settings › Privacy & Security › Microphone, switch Oak on, and choose Sing it after all, or listen and self-check."
              : "The microphone is blocked for Oak. Allow microphone access in your browser and choose Sing it after all, or listen and self-check."
            : "The selected microphone is unavailable. Reconnect it, choose another in Settings › Voice or listen and self-check.",
        );
        setQuietBy("mic");
        setPhase("quiet");
      } else {
        setProblem(
          e instanceof Error ? `The microphone did not open: ${e.message}` : "The microphone did not open.",
        );
        setPhase("idle");
      }
    }
  };

  // The take's own Try again (before a verdict): Alt+R as the button, the same key as the host's row after one.
  useTakeRetryKey(phase === "done" && !locked && !disabled && !!setup, () => void sing());

  const canReport = !disabled && !listening && (sight || heardTarget);
  const report = (check: QuietEvidence["selfCheck"]) => {
    if (!canReport) return;
    setSelfCheck(check);
    setup?.onQuietEvidence?.({
      modality: quietBy === "mode" ? "quiet" : "fallback",
      selfCheck: check,
      at: Date.now(),
    });
  };
  const offerMic = () => {
    request.current?.abort();
    setPlayback(null);
    setSelfCheck(null);
    setProblem(null);
    setPhase(value.length > 0 ? "done" : "idle");
  };

  if (!setup)
    return (
      <AnswerFrame kind="mic" idBase={p.idBase} label={p.label} feedback={feedback} onSubmit={p.onSubmit}>
        {env.singPreparation ? (
          <SingNoteStatus
            preparation={env.singPreparation}
            retryRef={btn}
            onRetry={() => {
              retried.current = true;
            }}
          />
        ) : (
          <p role="alert" className="text-sm text-issue">
            Oak couldn’t find music for this exercise.
          </p>
        )}
      </AnswerFrame>
    );

  const quiet = phase === "quiet";
  // The staff is the sight-reading task. A second pitch diagram or a live
  // correction would supply the contour before an after-only take was done.
  const showLane = !sight || phase === "done" || (phase === "singing" && showTrace === "live" && !counting);
  const lastCents = showLane && phase === "singing" && now !== null ? liveNeedle(notes, trace, now) : null;
  const needle = needleWords(lastCents?.cents ?? null, tolCents);

  const countNum =
    phase === "singing" && setup.countIn && now !== null && now >= 0 && counting
      ? Math.min(setup.countIn.beats, Math.floor(now / beat) + 1)
      : null;
  const targets = (
    <ol
      className="flex min-h-7 flex-wrap items-start gap-2 text-sm"
      aria-label="Notes"
      data-testid={quiet ? undefined : "sing-targets"}
    >
      {notes.map((n, i) => {
        const r = graded?.[i];
        const settled = !hideVerdict && (phase === "done" || (phase !== "singing" && value.length > 0)) && r;
        const ok = settled && r.credit >= 1;
        const issue = settled ? noteIssue(r) : null;
        const markWord = !settled
          ? "open"
          : r.cents === null || ("feedback" in r && r.feedback === "sing.missed")
            ? "missed"
            : r.credit >= 1
              ? "on"
              : r.credit >= 0.5
                ? "close"
                : "off";
        const mark = settled ? (issue ?? noteMarkText(heardCents(r), ok)) : null;
        const adjusted =
          settled && !issue && offset && r.cents !== null ? `${centsText(r.cents)} after adjustment` : "";
        const verdict =
          !settled || issue ? "" : ok ? (adjusted ? ", matched" : ", in tune") : ", outside the band";
        return (
          <li
            key={i}
            data-target={i + 1}
            data-mark={markWord}
            aria-label={`${targetSpoken(n, labels, i)}${mark ? `, ${mark}${adjusted ? ` as sung, ${adjusted}` : ""}${verdict}` : ""}`}
            title={adjusted || undefined}
            className={clsx(
              "inline-flex items-center gap-1 rounded-control border px-2 py-0.5",
              settled ? (ok ? "border-accent" : "border-issue") : "border-border",
            )}
          >
            {settled ? (
              ok ? (
                <Check aria-hidden className="size-3.5 text-accent" />
              ) : (
                <X aria-hidden className="size-3.5 text-issue" />
              )
            ) : null}
            <span className="font-semibold">{n.label || i + 1}</span>
            {quiet ? null : <span className="text-text-2 tabular-nums">{mark ?? "·"}</span>}
          </li>
        );
      })}
    </ol>
  );
  const refButtons =
    refTonic !== null && (!ref?.findHome || phase === "done") ? (
      <>
        <Button
          size="sm"
          variant="ghost"
          data-enter="native"
          icon={<Home aria-hidden className="size-4" />}
          onClick={playHome}
          disabled={disabled || listening || phase === "singing" || phase === "opening" || phase === "cue"}
        >
          Home
        </Button>
        {ref?.chords ? (
          <Button
            size="sm"
            variant="ghost"
            data-enter="native"
            icon={<Music2 aria-hidden className="size-4" />}
            onClick={playChords}
            disabled={disabled || listening || phase === "singing" || phase === "opening" || phase === "cue"}
          >
            {ref.tonicChord ? "Home chord" : "Chords"}
          </Button>
        ) : null}
      </>
    ) : null;

  if (quiet && ref?.findHome && refTonic !== null)
    return (
      <FindHome
        id={`${p.idBase}-home`}
        tonic={ref.tonic}
        play={() => void listen()}
        listening={listening}
        heard={heardTarget}
        home={playHome}
        problem={problem}
        disabled={!!disabled}
        report={(correct) => report(correct ? "heard-it" : "not-sure")}
        sing={quietBy === "mode" ? null : offerMic}
      />
    );
  return (
    <AnswerFrame
      kind="mic"
      idBase={p.idBase}
      label={p.label}
      feedback={feedback}
      disabled={disabled}
      onSubmit={() => {
        if (!quiet) p.onSubmit();
      }}
      keys={
        quiet ? null : (
          <>
            <KeyHint keys={["⌘/Ctrl ⇧ M"]}>close the mic</KeyHint>
            <SubmitHint />
          </>
        )
      }
    >
      {quiet ? (
        <div
          className={clsx(
            "flex max-w-[40rem] flex-col gap-3",
            !setup.quietSet && "rounded-card border border-border bg-surface p-3",
          )}
          data-testid="sing-quiet"
          data-quiet-by={quietBy}
        >
          {!setup.quietSet && (
            <>
              <p className="flex items-center gap-2 font-medium">
                <Ear aria-hidden className="size-4 text-text-2" />
                Listen and self-check
              </p>
              <p className="text-sm text-text-2">
                {/* "Quiet mode" only when it is on; a blocked or missing mic says why below instead. */}
                {sight ? (
                  "Read the staff and sing the phrase in your head. Choose how it went to hear the music."
                ) : setup.cueLabel ? (
                  "Play the cue, sing the notes shown in your head, then say how it went."
                ) : (
                  <>
                    {quietBy === "mode" ? "In Quiet mode, play the whole phrase" : "Play the whole phrase"},
                    then hear it in your head and say how it went.
                  </>
                )}{" "}
                Nothing is recorded, and there is no penalty.
              </p>
            </>
          )}
          {problem ? (
            <p role="alert" className="text-sm text-text-2">
              {problem}
            </p>
          ) : null}
          {(!sight || selfCheck !== null) && (notes[0]?.degree || (!setup.quietSet && notes.length > 1))
            ? targets
            : null}
          <div className="flex flex-wrap items-center gap-2">
            {(!sight || selfCheck !== null) && (
              <Button
                ref={btn}
                data-enter="native"
                data-testid="quiet-play"
                data-playing={listening ? "1" : "0"}
                icon={
                  listening ? (
                    <Square aria-hidden className="size-4" />
                  ) : (
                    <Play aria-hidden className="size-4" />
                  )
                }
                onClick={() => void listen()}
                disabled={disabled}
              >
                {listening ? "Stop" : (setup.cueLabel ?? "Play it")}
              </Button>
            )}
            {setup.mode !== "echo" && refButtons}
            <Button
              data-enter="native"
              variant={selfCheck === "heard-it" ? "primary" : "secondary"}
              aria-pressed={selfCheck === "heard-it"}
              onClick={() => report("heard-it")}
              disabled={!canReport}
            >
              I heard it
            </Button>
            <Button
              data-enter="native"
              variant={selfCheck === "not-sure" ? "primary" : "secondary"}
              aria-pressed={selfCheck === "not-sure"}
              onClick={() => report("not-sure")}
              disabled={!canReport}
            >
              Not sure yet
            </Button>
          </div>
          <p className="min-h-5 text-sm text-text-2" aria-live="polite">
            {setup.cueLabel
              ? listening
                ? "Listen to the cue."
                : selfCheck
                  ? "Noted. Replay the cue to try again."
                  : heardTarget
                    ? "How did it go?"
                    : ""
              : listening
                ? "Listen to the whole phrase."
                : selfCheck === "heard-it"
                  ? "Noted. Replay to compare with what you imagined."
                  : selfCheck === "not-sure"
                    ? "Noted. Try holding just the first note in your head, then play it again."
                    : heardTarget
                      ? "Now hear it again in your head. How did it go?"
                      : ""}
          </p>
          {quietBy !== "mode" ? (
            <Button
              size="sm"
              variant="ghost"
              className="w-fit"
              data-enter="native"
              icon={<Mic aria-hidden className="size-4" />}
              onClick={offerMic}
              disabled={disabled}
            >
              Sing it after all
            </Button>
          ) : null}
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          <div className="flex min-h-10 flex-wrap items-center gap-2">
            {phase === "singing" ? (
              <Button
                data-enter="native"
                icon={<Square aria-hidden className="size-4" />}
                onClick={() => stop(false)}
              >
                Stop
              </Button>
            ) : locked && (phase === "done" || phase === "idle") ? null : (
              <Button
                ref={btn}
                data-enter="native"
                {...(phase === "done" ? TAKE_RETRY_PROPS : {})}
                variant={phase === "done" ? "secondary" : "primary"}
                icon={
                  phase === "done" ? (
                    <RotateCcw aria-hidden className="size-4" />
                  ) : (
                    <Mic aria-hidden className="size-4" />
                  )
                }
                onClick={() => void sing()}
                disabled={disabled || phase === "cue" || phase === "opening"}
                loading={phase === "opening"}
              >
                {phase === "done" ? <TakeRetryLabel /> : phase === "cue" ? "Listen…" : "Sing"}
              </Button>
            )}
            {refButtons}
            {!sight || phase === "done" ? (
              <Button
                size="sm"
                variant="ghost"
                data-enter="native"
                icon={
                  playback === "target" ? (
                    <Square aria-hidden className="size-4" />
                  ) : (
                    <Play aria-hidden className="size-4" />
                  )
                }
                onClick={() => void listen()}
                disabled={
                  (disabled && playback !== "target") ||
                  phase === "singing" ||
                  phase === "opening" ||
                  phase === "cue"
                }
              >
                {playback === "target"
                  ? "Stop"
                  : ref?.findHome
                    ? "Play the loop"
                    : (setup.cueLabel ?? "Hear it")}
              </Button>
            ) : null}
            {phase === "done" && value.some((n) => n.cents !== null) ? (
              <Button
                size="sm"
                variant="ghost"
                data-enter="native"
                icon={
                  playback === "take" ? (
                    <Square aria-hidden className="size-4" />
                  ) : (
                    <Ear aria-hidden className="size-4" />
                  )
                }
                onClick={() => void listen("take")}
                title={
                  savedPattern && !hideVerdict
                    ? "Hear the pitches used for scoring, in the exercise’s octave and rhythm."
                    : "Hear the notes Oak detected on piano, in the exercise’s octave and rhythm."
                }
                disabled={disabled && playback !== "take"}
              >
                {playback === "take"
                  ? "Stop"
                  : savedPattern && !hideVerdict
                    ? "Play graded pitches"
                    : "Play my pitches"}
              </Button>
            ) : null}
            {phase !== "singing" && !locked ? (
              <Button
                variant="ghost"
                size="sm"
                data-enter="native"
                onClick={() => {
                  cancel();
                  setQuietBy("choice");
                  setPhase("quiet");
                }}
                disabled={disabled}
              >
                Can't sing now
              </Button>
            ) : null}
          </div>
          <p className="min-h-5 text-sm text-text-2" aria-live="polite" data-testid="sing-phase">
            {phase === "idle"
              ? `${notes.length === 1 ? "One note" : `${notes.length} notes`}, within ±${tolCents}¢.${sight ? " Press Sing, wait for the count-in, then sing from the staff. Oak plays the music after you sing." : ""} Your voice is analysed live on this computer. Nothing is recorded or sent.`
              : phase === "cue"
                ? "Listen first."
                : phase === "opening"
                  ? "Opening the microphone…"
                  : phase === "singing"
                    ? (now ?? 0) < (notes[0]?.at ?? 0)
                      ? countNum !== null
                        ? `Count-in: ${countNum}`
                        : "Get ready…"
                      : "Sing now."
                    : playback === "take"
                      ? "Playing the pitches Oak heard."
                      : sight && playback === "target"
                        ? `${done} Playing the music on the staff.`
                        : done}
          </p>
          {problem ? (
            <p role="alert" className="text-sm text-issue">
              {problem}
            </p>
          ) : null}
          <div className={clsx("relative", !showLane && countNum !== null && "h-20")}>
            <canvas
              ref={canvas}
              role="img"
              aria-label={`Pitch lane: ${notes.map((n, i) => targetSpoken(n, labels, i)).join(", ")}; band ±${tolCents}¢`}
              className={clsx("w-full rounded-card border border-border", showLane ? "block" : "hidden")}
              style={{ height: LANE_H }}
            />
            {countNum !== null ? (
              <span
                aria-hidden
                data-testid="sing-count"
                className="pointer-events-none absolute inset-0 flex items-center justify-center font-display text-[4rem] leading-none text-text-3"
              >
                {countNum}
              </span>
            ) : null}
            <div className="pointer-events-none absolute top-2 right-2 flex flex-col items-end gap-1 text-sm">
              <span
                className={clsx(
                  "rounded-control bg-surface/90 px-2 py-0.5 font-medium tabular-nums",
                  (!showLane || phase !== "singing") && "invisible",
                )}
                data-testid="sing-needle"
              >
                {needle.arrow ? <span aria-hidden>{needle.arrow} </span> : null}
                {needle.words}
                {lastCents ? ` ${centsText(lastCents.cents)}` : ""}
              </span>
              {lastCents && lastCents.folded !== 0 ? (
                <span className="rounded-control bg-surface/90 px-1.5 text-[0.75rem] text-text-2">
                  {voiceOctave(lastCents.folded)}
                </span>
              ) : null}
            </div>
          </div>
          <div className="grid items-start gap-3 sm:grid-cols-[minmax(0,1fr)_14rem]">
            {showLane ? targets : <span />}
            <MicLevelMeter level={level} live={phase === "singing"} segments={16} />
          </div>
          <p className="sr-only" aria-live="polite">
            {showLane && phase === "singing" ? srLine : ""}
          </p>
        </div>
      )}
    </AnswerFrame>
  );
}
