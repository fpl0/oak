// The drill machine's side effects in the browser: the server calls (start, per-trial upserts, finish), the
// trial source (planned SRS sets, composite sets, and the free-practice staircase), audio through the app's one
// OakStrudel (`lib/oak.ts`), taps through `@oak/audio`'s TapInput, and singing through the app's one mic graph
// (`lib/mic.ts`, so the "Mic live" indicator is always right). High-frequency live data (taps, pitch frames)
// goes to a small store the panels read; the machine only gets the result.
import type {
  DrillFinish,
  DrillSession,
  DrillTrialRecord,
  FamilyDef,
  FamilyId,
  FamilyState,
  LearnerProfile,
  Trial,
} from "@oak/api";
import type { MicSession } from "@oak/audio";
import { type AudioPlan, type DrillRegistry, gradeSungResolution, setPreload } from "@oak/drills";
import { gradeSung, type PitchFrame, type SungTarget } from "@oak/pitch";
import type { OakStrudel, PlaybackHandle } from "@oak/strudel";
import { freqToMidi, noteToMidi } from "@oak/theory";
import { fromCallback, fromPromise } from "xstate";
import { create } from "zustand";
import type { SungSummary } from "../answers/types.ts";
import { callApi } from "../lib/api.ts";
import { isDesktopApp } from "../lib/app-update.ts";
import {
  interruptListeningPlan,
  onTargetStart,
  requireListeningSound,
  stopListeningPlan,
} from "../lib/listening-plan.ts";
import { openMic } from "../lib/mic.ts";
import { getOak } from "../lib/oak.ts";
import { devOpenAll } from "./dev.ts";
import {
  alignNotes,
  bassSingTargets,
  chordsOnlyPlan,
  gradeStep,
  isBassTrial,
  singCuePlan,
  stagedKeyOf,
  sungBassDegrees,
} from "./harmony.ts";
import { clearInflight, resumeFromServer, saveInflight } from "./inflight.ts";
import { alonePlan, auditionPlan } from "./listen.ts";
import type {
  AuditionInput,
  DrillContext,
  DrillDeps,
  DrillEvent,
  FinishInput,
  PresentInput,
  ResolveInput,
  ResumeState,
  SingPartInput,
  TrialSource,
} from "./machine.ts";
import { gradeDrillTrial } from "./model.ts";
import { practicePiano } from "./piano-levels.ts";
import {
  COUNT_REVIEW_RATE,
  cuePlan,
  intervalReview,
  pitchLineTime,
  presentationPlan,
  resolutionOf,
  sequence,
  stagingOf,
} from "./plans.ts";
import { asAsked, compositeSource, plannedSource, staircaseSource } from "./sources.ts";
import { labelStepExamples } from "./step-hearing.ts";
import { gradeRoots, isBassLineTrial } from "./wave5.ts";
import { tapLanesOf } from "./wave7.ts";

export { alonePlan, auditionPlan };

// --- live data for the panels -------------------------------------------------------------------

export interface LiveFrame {
  /** Seconds from the start of the response window. */
  t: number;
  /** Fractional MIDI, or null when unvoiced. */
  midi: number | null;
}
interface Live {
  taps: number[];
  /** Wave 7: the hand of each live tap of a two-lane take (0: F, 1: J), in the order of `taps`. */
  voices: (0 | 1)[];
  frames: LiveFrame[];
  /** Seconds the response window lasts (0: none open). */
  windowSec: number;
  /** AudioContext time of the window start, and the context to read the clock from. */
  windowStart: number | null;
  clock: (() => number) | null;
  /** Input level, dBFS (singing). */
  levelDb: number;
  /** A pointer tap on the on-screen pad while armed (`timeStamp` from the DOM event; `voice` 1 is the J lane). */
  tapNow: ((timeStamp: number, voice?: 0 | 1) => void) | null;
  /**
   * Wave 5: where the passage is while it plays (the twelve-bar chart lights the bar that sounds): its start on the
   * AudioContext clock, the clock, its tempo, the passage bar it starts at (0-based) and how many bars it plays.
   */
  playhead: { start: number; clock: () => number; cps: number; fromBar: number; bars: number } | null;
  exampleLabel: string | null;
  reset(): void;
}
export const useLive = create<Live>((set) => ({
  taps: [],
  voices: [],
  frames: [],
  windowSec: 0,
  windowStart: null,
  clock: null,
  levelDb: -100,
  tapNow: null,
  playhead: null,
  exampleLabel: null,
  reset: () =>
    set({
      taps: [],
      voices: [],
      frames: [],
      windowSec: 0,
      windowStart: null,
      clock: null,
      levelDb: -100,
      tapNow: null,
      exampleLabel: null,
    }),
}));

// --- audio helpers ------------------------------------------------------------------------------

/** `["piano", "RolandTR909_bd:2"]` → a PreloadSpec. */
export function preloadSpec(names: readonly string[]) {
  return {
    sounds: names.map((name) => {
      const [s, n] = name.split(":") as [string, string | undefined];
      return n !== undefined && /^\d+$/.test(n) ? { s, n: Number(n) } : { s };
    }),
  };
}

async function preload(
  oak: OakStrudel,
  names: readonly string[],
  targets?: readonly string[],
): Promise<void> {
  if (names.length === 0) return;
  try {
    const report = await oak.preload(preloadSpec(names));
    if (targets) requireListeningSound(targets, report.missing);
  } catch (error) {
    // Warming a set is best-effort. An ear question needs an audible target.
    if (targets?.length) throw error;
  }
}

/** End the previous listening tail before a new plan claims the bus, including
 * the first count-in of another set. Capture plans retain their own lifecycle. */
function play(
  oak: OakStrudel,
  plan: AudioPlan | null,
  at: number,
  { listening = false } = {},
): PlaybackHandle | null {
  if (!plan || plan.events.length === 0) return null;
  interruptListeningPlan(oak);
  return playSettled(oak, plan, { at }, listening);
}

/** Also settle by the audio clock if the browser delays the player's end callback. */
export function playSettled(
  oak: OakStrudel,
  plan: AudioPlan,
  opts: Parameters<OakStrudel["playEvents"]>[1] = {},
  listening = false,
): PlaybackHandle {
  const h = oak.playEvents(practicePiano(plan), opts);
  const endsIn = Math.max(0, h.startTime - oak.ctx.currentTime + plan.durationSec) * 1000 + 150;
  let timer: ReturnType<typeof setTimeout> | null = null;
  const byClock = new Promise<void>((resolve) => {
    timer = setTimeout(resolve, endsIn);
  });
  const done = Promise.race([h.done, byClock]).then(() => {
    if (timer !== null) clearTimeout(timer);
  });
  // Spreading a handle freezes its interrupted getter at playback start.
  return {
    startTime: h.startTime,
    done,
    get interrupted() {
      return h.interrupted === true;
    },
    stop: listening ? stopListeningPlan(oak, h, { trackRelease: true }) : () => h.stop(),
  };
}

/** Schedules `fn` at context time `t` (a timer; the audio itself is sample-accurate). */
function atTime(oak: OakStrudel, t: number, fn: () => void): ReturnType<typeof setTimeout> {
  return setTimeout(fn, Math.max(0, (t - oak.ctx.currentTime) * 1000));
}

const LEAD_S = 0.15;
// A quick Next should cancel the automatic degree comparison before its first
// attack. Explicit replay and the next question keep their normal response time.
const AUTO_FEEDBACK_LEAD_S = 0.45;

export function micMessage(e: unknown): string {
  const reason = (e as { reason?: string } | null)?.reason;
  if (reason === "denied")
    return isDesktopApp()
      ? "Oak doesn't have microphone access. Open System Settings › Privacy & Security › Microphone, switch Oak on, or skip the sung part with Shift+S."
      : "Microphone access is blocked. Allow it in the browser, or skip the sung part with Shift+S.";
  if (reason === "no-device")
    return "The selected microphone is unavailable. Reconnect it or choose another in Settings › Voice. Shift+S skips singing.";
  return "The microphone did not start. Skip the sung part with Shift+S, or try again.";
}

// Loss of input ends the actor through the same recovery path as a refused mic.
// Leaving that actor clears its playback and the pending capture timer.
function watchTake(mic: MicSession, cleanups: (() => void)[], sendBack: (event: DrillEvent) => void) {
  const interrupted = () => {
    useLive.getState().reset();
    sendBack({ type: "MIC_ERROR", message: "The microphone stopped. Check your microphone and try again." });
  };
  if (mic.interrupted?.aborted) {
    interrupted();
    return false;
  }
  mic.interrupted?.addEventListener("abort", interrupted, { once: true });
  cleanups.push(() => {
    mic.interrupted?.removeEventListener("abort", interrupted);
    mic.close();
  });
  return true;
}

export function framesToSummary(frames: readonly PitchFrame[]): SungSummary[] {
  const voiced = frames.filter((f) => f.hz > 0 && f.clarity >= 0.85).map((f) => freqToMidi(f.hz));
  if (voiced.length === 0) return [{ midi: null, cents: null, credit: 0 }];
  const sorted = [...voiced].sort((a, b) => a - b);
  const med = sorted[Math.floor(sorted.length / 2)] as number;
  return [{ midi: Math.round(med), cents: Math.round((med - Math.round(med)) * 100), credit: 0 }];
}

let previewId = 0;
/** A drill choice is a single note (`note(65).s("piano")`). A short envelope leaves
 * a gap for comparisons. Claim before loading so Stop also cancels a cold sample. */
export function auditionCode(code: string, _bars?: number, onEnd?: (ok: boolean) => void): () => void {
  let active = true;
  let clip: PlaybackHandle | undefined;
  let release: (() => void) | undefined;
  let silence: (() => void) | undefined;
  function finish(ok: boolean, cut = false) {
    if (!active) return;
    active = false;
    if (cut && silence) silence();
    else clip?.stop();
    release?.();
    onEnd?.(ok);
  }
  void (async () => {
    const match = /^note\(\s*("?)([A-Ga-g][#b]?\d|\d{1,3})\1\s*\)(?:\.s\(\s*"([\w-]+)"\s*\))?$/.exec(
      code.trim(),
    );
    const token = match?.[2];
    if (!token) throw new Error("Invalid preview");
    const note = /^\d+$/.test(token) ? Number(token) : noteToMidi(token);
    if (note === null || !Number.isInteger(note) || note < 0 || note > 127)
      throw new Error("Invalid preview");
    const s = match?.[3] ?? "piano";
    const oak = await getOak();
    if (!active) return;
    if (oak.recorder.recording) return finish(false);
    interruptListeningPlan(oak);
    release = oak.coordinator.claim({
      kind: "plan",
      id: `choice:${++previewId}`,
      stop: () => finish(true),
    });
    if (!(await oak.unlock())) return finish(false);
    if (!active) return;
    const report = await oak.preload({ sounds: [{ s, notes: [note] }] });
    if (!active) return;
    requireListeningSound([s], report.missing);
    const plan: AudioPlan = {
      events: [{ at: 0, dur: 0.5, value: { s, note, release: 0.06 } }],
      durationSec: 0.58,
      preload: [],
    };
    silence = stopListeningPlan(oak, { stop: () => clip?.stop() }, { trackRelease: true });
    // A sampler can drop a late trigger without rejecting its plan. Give a silent
    // attack one retry with more lead time before offering a manual retry.
    for (const lead of [0.1, 0.18]) {
      clip = playSettled(oak, plan, { at: oak.ctx.currentTime + lead, exclusive: false });
      await new Promise((resolve) => setTimeout(resolve, (lead + 0.16) * 1000));
      if (!active) return;
      // A stalled audio clock can leave the first note queued. Never add a second one over it.
      if (oak.ctx.state !== "running" || oak.ctx.currentTime < clip.startTime) return finish(false, true);
      if (oak.master.level().peak > 0) {
        await clip.done;
        return finish(oak.ctx.currentTime >= clip.startTime + plan.durationSec - 0.1);
      }
      clip.stop();
    }
    finish(false, true);
  })().catch(() => finish(false, true));
  return () => finish(true, true);
}

// --- the environment of one runner ---------------------------------------------------------------

export interface DrillEnv {
  registry: DrillRegistry;
  defs: ReadonlyMap<string, FamilyDef>;
  states: ReadonlyMap<string, FamilyState>;
  profile: LearnerProfile;
  /** The warm-up opens with an easy win (a level-down trial first). */
  easyFirst: boolean;
  sightLines?: readonly string[];
  /** First FET set of the day sings 3 resolutions, later ones 2 (contracts §8.3). */
  sungResolutions: number;
  /** Free practice: the level to start the staircase at. */
  practiceLevel: number | null;
  practiceSkill?: string | null;
  /** Inflight key (resume after reload). */
  inflightKey: string;
  /** Targeted 6-trial A/B contrast rehab micro-set flags. */
  rehab?: boolean;
  rehabPair?: [string, string] | null;
  initialSession?: DrillSession | null;
  /** Called after a set finishes (query invalidation). */
  onFinished?(finish: DrillFinish): void;
}

/**
 * Per-note summaries of a sung take against its targets (contracts §8.1, the one `gradeSung` rule): what the
 * trial record stores, never audio. Falls back to one median note when the trial has no targets.
 */
export function sungNotes(
  trial: Trial,
  frames: readonly PitchFrame[],
  profile: LearnerProfile,
  targetsKey: "singTargets" | "resolutionTargets" = "singTargets",
  modeKey: "singMode" | "resolutionMode" = "singMode",
  own?: { targets: SungTarget[]; mode: Parameters<typeof gradeSung>[3]; octave?: "per-note" | "global" },
): SungSummary[] {
  const targets = own?.targets ?? (trial.params[targetsKey] as SungTarget[] | undefined) ?? [];
  if (targets.length === 0) return framesToSummary(frames);
  // Per-degree results: one summary per target, in order (a note never reached is a miss, not dropped).
  const octave = own?.octave ?? (targets.length > 1 ? "global" : "per-note");
  return alignNotes(
    gradeNotes(frames, profile, targets, own?.mode ?? modeOf(trial, modeKey), octave),
    targets.length,
  );
}

function modeOf(trial: Trial, modeKey: "singMode" | "resolutionMode"): Parameters<typeof gradeSung>[3] {
  return (trial.params[modeKey] as Parameters<typeof gradeSung>[3] | undefined) ?? "pitch";
}

function gradeNotes(
  frames: readonly PitchFrame[],
  profile: LearnerProfile,
  targets: SungTarget[],
  mode: Parameters<typeof gradeSung>[3],
  octave: "per-note" | "global",
): SungSummary[] {
  try {
    const res = gradeSung(
      frames,
      targets,
      {
        cents: "learner",
        octave,
        driftCompCents: 30,
        minCoverage: 0.4,
        passHitRate: 0.8,
      },
      mode,
      profile,
    );
    return res.notes.map((n) => ({
      midi: n.sungMidi === null ? null : Math.round(n.sungMidi),
      cents: n.cents === null ? null : Math.round(n.cents),
      credit: n.credit,
    }));
  } catch {
    return framesToSummary(frames);
  }
}

export function drillDeps(env: Pick<DrillEnv, "registry" | "profile">): DrillDeps {
  return {
    grade: (trial, response) =>
      gradeDrillTrial(env.registry.family(trial.family), trial, response, env.profile),
    // Chord dictation: bass → quality → numerals. Bass-line dictation (Wave 5): the roots first, then the line.
    stepsOf: (trial) =>
      stagedKeyOf(trial) ? ["bass", "quality", "rn"] : isBassLineTrial(trial) ? ["bass", "line"] : null,
    gradeStep: (trial, step, answer) =>
      isBassLineTrial(trial)
        ? gradeRoots(trial, (answer.degrees ?? []).map(String))
        : step === "line"
          ? { credit: 0, passed: false, marks: [] }
          : gradeStep(trial, step, answer),
    hasSungPart: (trial) => isBassTrial(trial),
    gradeSungPart: (trial, frames) => {
      const targets = bassSingTargets(trial, env.profile);
      // Each root is its own note: folded to the nearest octave one by one (a bass line leaps).
      const notes = sungNotes(trial, frames, env.profile, "singTargets", "singMode", {
        targets,
        mode: "bassline",
        octave: "per-note",
      });
      return { notes, degrees: sungBassDegrees(trial, notes) };
    },
    gradeResolution: (trial, frames) => {
      const r = gradeSungResolution(trial, { frames, rtMs: 0, replays: 0 }, env.profile);
      return {
        credit: r.credit,
        passed: r.correct,
        sung: sungNotes(trial, frames, env.profile, "resolutionTargets", "resolutionMode"),
      };
    },
    sungOf: (trial, frames) => sungNotes(trial, frames, env.profile),
    now: () => (typeof performance !== "undefined" ? performance.now() : Date.now()),
    iso: () => new Date().toISOString(),
  };
}

// --- actors ---------------------------------------------------------------------------------------

async function postRecords(session: DrillSession, records: readonly DrillTrialRecord[]): Promise<void> {
  for (let i = 0; i < records.length; i += 50)
    await callApi("drills.trials", {
      params: { id: session.id },
      body: { trials: records.slice(i, i + 50) },
    });
}

function startActor(env: DrillEnv) {
  // Each runner owns one set. React StrictMode can start its actor twice.
  // Only retry the POST if opening the session itself failed.
  let opening: Promise<DrillSession> | undefined;
  const open = (input: DrillContext["input"]) => {
    if (env.initialSession) return Promise.resolve(env.initialSession);
    if (!opening) {
      opening = callApi("drills.start", {
        body: {
          sessionId: input.sessionId,
          purpose: input.purpose,
          familyIds: input.familyIds,
          warmupItemId: input.warmupItemId,
          ...(env.rehab ? { rehab: true } : {}),
          ...(env.rehab && env.rehabPair ? { rehabPair: env.rehabPair } : {}),
        },
      }).catch((error) => {
        opening = undefined;
        throw error;
      });
    }
    return opening;
  };
  return fromPromise<
    { session: DrillSession; source: TrialSource; resumed?: Omit<ResumeState, "session"> },
    { input: DrillContext["input"]; resume: ResumeState | null }
  >(async ({ input: { input, resume } }) => {
    const same =
      resume !== null &&
      resume.session.familyIds.join(",") === input.familyIds.join(",") &&
      resume.session.purpose === input.purpose;
    const session = same ? resume.session : await open(input);
    // drills.start returns the set already open for this warm-up item (wave3.md §5): a second browser picks it up
    // where the first one left it, from the server's trials.
    let resumed: Omit<ResumeState, "session"> | undefined;
    if (!same && input.sessionId !== null && input.warmupItemId !== null) {
      const detail = await callApi("drills.get", { params: { id: session.id } }).catch(() => undefined);
      const back = detail ? resumeFromServer({ session, outcomes: [], records: [] }, detail) : null;
      if (back && back.records.length > 0) resumed = { outcomes: back.outcomes, records: back.records };
    }
    let source: TrialSource;
    if (session.familyIds.length > 1) source = compositeSource(env, session);
    else {
      const family = env.registry.family(session.familyIds[0] as FamilyId);
      const history =
        family.def.generator === "melody-sight" ||
        family.def.generator === "melody-dictation" ||
        family.def.generator === "interval-spell"
          ? { heard: env.sightLines ?? [], answered: same ? resume.records : (resumed?.records ?? []) }
          : undefined;
      if (input.purpose === "practice" && env.practiceLevel !== null) {
        const state = env.states.get(family.def.id);
        const max = devOpenAll()
          ? family.def.levels.length
          : Math.max(env.practiceLevel, state?.maxOpenLevel ?? 1);
        source = staircaseSource(
          family,
          session,
          env.profile,
          env.practiceLevel,
          max,
          env.sungResolutions,
          env.practiceSkill,
          history,
        );
      } else source = plannedSource(env, family, session, history);
    }
    source = asAsked(source);
    // A recovered summary never plays a trial or needs a sound download.
    if (session.finishedAt) return { session, source };
    // Preload every sound of a planned set before trial 1 (a staircase preloads per trial).
    const firstTrials = Array.from({ length: Math.min(source.total, 12) }, (_, i) => {
      try {
        return source.at(i, []).trial;
      } catch {
        return null;
      }
    }).filter((t): t is Trial => t !== null);
    const oak = await getOak();
    await preload(oak, setPreload(firstTrials));
    return { session, source, ...(resumed ? { resumed } : {}) };
  });
}

function presentActor(env: DrillEnv) {
  return fromCallback<DrillEvent, PresentInput>(({ input, sendBack }) => {
    const { trial, mode } = input;
    const needsCall = trial.family === "fam.mel.echo" || trial.family === "fam.int.sing";
    let cancelled = false;
    const handles: (PlaybackHandle | null)[] = [];
    const timers: ReturnType<typeof setTimeout>[] = [];
    const cleanups: (() => void)[] = [];
    const live = useLive.getState();
    const retrySound = () => {
      if (cancelled) return;
      live.reset();
      sendBack({ type: "PLAYBACK_FAILED" });
    };

    void (async () => {
      const oak = await getOak();
      if (cancelled) return;
      if (mode === "cue") {
        const plan = cuePlan(trial, env.profile);
        await preload(oak, plan?.preload ?? []);
        if (cancelled) return;
        const h = play(oak, plan, oak.ctx.currentTime + LEAD_S, { listening: true });
        handles.push(h);
        sendBack({ type: "STAGE", stage: trial.cue.countInBars > 0 ? "count-in" : "cue" });
        await h?.done;
        if (!cancelled) sendBack({ type: "PRESENTED" });
        return;
      }
      const st = stagingOf(trial, env.profile);
      const presentation = presentationPlan(st);
      const kind = trial.params.mode;
      const listening = (needsCall || (kind !== "tap" && kind !== "sing")) && st.stimulus !== null;
      if (listening && !(await oak.unlock())) throw new Error("Audio is suspended");
      const [tapModule] = await Promise.all([
        kind === "tap" ? import("@oak/audio") : null,
        preload(
          oak,
          [...new Set([...trial.preload, ...presentation.preload])],
          listening ? st.stimulus?.preload : undefined,
        ),
      ]);
      if (cancelled) return;
      const t0 = oak.ctx.currentTime + LEAD_S;
      if (tapModule) {
        const { createTapInput } = tapModule;
        const tap = createTapInput(oak.ctx, { latencyMs: env.profile.tapLatencyMs });
        cleanups.push(() => tap.dispose());
        const origin = t0 + st.responseAt;
        live.reset();
        useLive.setState({
          windowSec: st.responseSec,
          windowStart: origin,
          clock: () => oak.ctx.currentTime,
        });
        // Wave 7: a two-lane take (one hand per pulse) taps with F and J; each tap keeps its hand.
        const lanes = tapLanesOf(trial);
        tap.arm({ twoVoices: trial.params.twoVoices === true || lanes !== null });
        useLive.setState({ tapNow: (ts, voice) => void tap.tapAt(voice ?? 0, ts) });
        cleanups.push(() => useLive.setState({ tapNow: null }));
        cleanups.push(
          tap.onTap((e) =>
            useLive.setState((s) => ({ taps: [...s.taps, e.time - origin], voices: [...s.voices, e.voice] })),
          ),
        );
        handles.push(play(oak, presentation, t0));
        // The pulse trial measures time from the first sound. The first bar belongs to listening.
        // Keep that origin for the taps, timeline and grading. Move only the instruction.
        const tapFrom = trial.family === "fam.rhy.pulse" ? origin + 1 / trial.cps : origin;
        const listenFirst = st.stimulus && t0 + st.stimulusAt + 0.01 < tapFrom;
        sendBack({
          type: "STAGE",
          stage: st.cue ? "count-in" : listenFirst ? "listen" : "respond",
          startedAt: origin,
        });
        if (listenFirst && st.cue)
          timers.push(
            atTime(oak, t0 + st.stimulusAt, () =>
              sendBack({ type: "STAGE", stage: "listen", startedAt: origin }),
            ),
          );
        timers.push(
          atTime(oak, tapFrom, () => sendBack({ type: "STAGE", stage: "respond", startedAt: origin })),
        );
        timers.push(
          atTime(oak, t0 + st.endAt, () => {
            const kept = tap
              .taps()
              .map((e) => ({ t: e.time - origin, voice: e.voice }))
              .filter((e) => e.t >= -0.25 && e.t <= st.responseSec + 0.3);
            const taps = kept.map((e) => e.t);
            tap.disarm();
            useLive.setState({ tapNow: null });
            sendBack(
              lanes
                ? { type: "CAPTURED", taps, voices: kept.map((e) => e.voice) }
                : { type: "CAPTURED", taps },
            );
          }),
        );
        return;
      }
      // Wave 7: a sung trial in Quiet mode is heard in the head while it plays: the mic never opens (contracts §8.5).
      if (kind === "sing" && input.quiet) {
        const stim = play(oak, presentation, t0, { listening: true });
        handles.push(stim);
        sendBack({ type: "STAGE", stage: "listen" });
        if (stim) await stim.done;
        if (
          needsCall &&
          (!stim || stim.interrupted || oak.ctx.currentTime < t0 + presentation.durationSec - 0.08)
        )
          return retrySound();
        if (!cancelled) sendBack({ type: "PRESENTED" });
        return;
      }
      if (kind === "sing") {
        let mic: Awaited<ReturnType<typeof openMic>>;
        try {
          mic = await openMic();
        } catch (e) {
          if (!cancelled) sendBack({ type: "MIC_ERROR", message: micMessage(e) });
          return;
        }
        if (cancelled) {
          mic.close();
          return;
        }
        if (!watchTake(mic, cleanups, sendBack)) return;
        const t1 = oak.ctx.currentTime + LEAD_S;
        const origin = t1 + st.responseAt;
        // The take window: the session's live bleed check never calls singing along there bleed.
        mic.singing?.({ on: origin, off: origin + st.responseSec });
        live.reset();
        useLive.setState({
          windowSec: st.responseSec,
          windowStart: origin,
          clock: () => oak.ctx.currentTime,
        });
        {
          let pending: LiveFrame[] = [];
          let lastFlush = 0;
          cleanups.push(
            mic.onFrame((f) => {
              if (f.t >= origin - 0.2) {
                const voiced = f.hz > 0 && f.clarity >= 0.85;
                pending.push({
                  t: pitchLineTime(f.t - origin, oak.ctx.sampleRate, env.profile.singLatencyMs),
                  midi: voiced ? freqToMidi(f.hz) : null,
                });
              }
              const now = performance.now();
              if (now - lastFlush < 33) return;
              lastFlush = now;
              const batch = pending;
              pending = [];
              const levelDb = mic.levelDb();
              useLive.setState((s) => ({
                frames: batch.length > 0 ? [...s.frames.slice(-(600 - batch.length)), ...batch] : s.frames,
                levelDb,
              }));
            }),
          );
        }
        const model = play(oak, presentation, t1, { listening: true });
        handles.push(model);
        let complete = !needsCall;
        if (needsCall) {
          // A stopped plan resolves done too. Do not collect a graded take
          // without the full call, even if the wall-clock timer still runs.
          if (!model) return retrySound();
          if (st.cue) {
            sendBack({ type: "STAGE", stage: "cue", startedAt: origin });
            timers.push(
              atTime(oak, t1 + st.stimulusAt, () =>
                sendBack({ type: "STAGE", stage: "listen", startedAt: origin }),
              ),
            );
          } else sendBack({ type: "STAGE", stage: "listen", startedAt: origin });
          void model.done.then(() => {
            if (cancelled) return;
            if (model.interrupted || oak.ctx.currentTime < t1 + presentation.durationSec - 0.08)
              return retrySound();
            complete = true;
            sendBack({ type: "STAGE", stage: "breath", startedAt: origin });
          });
        } else sendBack({ type: "STAGE", stage: "listen", startedAt: origin });
        timers.push(
          atTime(oak, origin, () => {
            if (!complete) return retrySound();
            sendBack({ type: "STAGE", stage: "sing", startedAt: origin });
          }),
        );
        timers.push(
          atTime(oak, t1 + st.endAt, () => {
            const frames = mic
              .frames()
              .filter((f) => f.t >= origin - 0.2 && f.t <= origin + st.responseSec + 0.3)
              .map((f) => ({ ...f, t: f.t - origin }));
            mic.close();
            sendBack({ type: "CAPTURED", frames });
          }),
        );
        return;
      }
      // An answer trial: cue, then stimulus. A contour can turn on the
      // final note. Give that note a short attack before accepting a pick.
      const stim = play(oak, presentation, t0, { listening });
      handles.push(stim);
      let heard = false;
      if (stim && st.stimulus) {
        const last = trial.params.ui === "contour" ? st.stimulus.events.at(-1) : null;
        const target = t0 + st.stimulusAt + (last ? last.at + Math.min(0.08, last.dur / 2) : 0);
        onTargetStart(oak.ctx, target, stim.done, () => {
          if (cancelled) return;
          heard = true;
          sendBack({ type: "TARGET_STARTED" });
        });
        useLive.setState({ playhead: playheadOf(oak, trial, t0 + st.stimulusAt) });
        cleanups.push(() => useLive.setState({ playhead: null }));
      }
      sendBack({
        type: "STAGE",
        stage: st.cue ? (trial.cue.countInBars > 0 ? "count-in" : "cue") : "listen",
      });
      if (st.cue && st.stimulus)
        timers.push(atTime(oak, t0 + st.stimulusAt, () => sendBack({ type: "STAGE", stage: "listen" })));
      if (stim) await stim.done;
      if (!cancelled) sendBack(listening && !heard ? { type: "PLAYBACK_FAILED" } : { type: "PRESENTED" });
    })().catch((e: unknown) => {
      // Audio failed to start: the trial can still be answered (and replayed once sound wakes).
      console.warn("oak: drill audio", e);
      if (needsCall) return retrySound();
      if (!cancelled)
        sendBack(
          trial.params.mode === "sing"
            ? { type: "MIC_ERROR", message: micMessage(e) }
            : mode === "cue" || trial.params.mode === "tap"
              ? { type: "PRESENTED" }
              : { type: "PLAYBACK_FAILED" },
        );
    });

    return () => {
      cancelled = true;
      for (const t of timers) clearTimeout(t);
      for (const h of handles) h?.stop();
      for (const c of cleanups.splice(0)) c();
    };
  });
}

/** The playhead of a passage that starts at `start` (from passage bar `fromBar`, for `bars` bars). */
function playheadOf(oak: OakStrudel, trial: Trial, start: number, fromBar = 0, bars?: number) {
  const cue = Number(trial.params.cueBars ?? 0);
  const all = Math.max(1, Number(trial.params.bars ?? 1) - cue);
  return { start, clock: () => oak.ctx.currentTime, cps: trial.cps, fromBar, bars: bars ?? all - fromBar };
}

function auditionActor(env: DrillEnv) {
  return fromCallback<DrillEvent, AuditionInput>(({ input, sendBack }) => {
    let cancelled = false;
    let handle: PlaybackHandle | null = null;
    void (async () => {
      const oak = await getOak();
      if (cancelled) return;
      const plan = auditionPlan(
        input.trial,
        input.what,
        input.captured,
        env.profile,
        input.part ?? null,
        env.defs.get(input.trial.family) ?? null,
      );
      if (plan) await preload(oak, plan.preload);
      if (cancelled) return;
      const at = oak.ctx.currentTime + (input.automatic ? AUTO_FEEDBACK_LEAD_S : LEAD_S);
      handle = play(oak, plan, at, { listening: true });
      if (handle && input.what === "answer" && input.trial.family === "fam.pit.steps" && plan?.events[2]) {
        labelStepExamples(oak.ctx, handle.startTime, plan.events[2].at, handle.done, (exampleLabel) => {
          if (!cancelled) useLive.setState({ exampleLabel });
        });
      }
      if (handle && input.what === "answer" && input.trial.family === "fam.int.in-key" && plan?.events[2]) {
        const label = (exampleLabel: string) => {
          if (!cancelled) useLive.setState({ exampleLabel });
        };
        onTargetStart(oak.ctx, handle.startTime, handle.done, () => label("The pair"));
        const start = handle.startTime + plan.events[2].at;
        for (const line of intervalReview(input.trial)?.walk.lines ?? [])
          onTargetStart(oak.ctx, start + line.at, handle.done, () => label(line.label));
      }
      if (handle && input.what === "answer" && input.trial.family === "fam.rhy.count") {
        const head = playheadOf(oak, input.trial, handle.startTime);
        useLive.setState({ playhead: { ...head, cps: head.cps * COUNT_REVIEW_RATE } });
      }
      if (handle && input.what === "near" && input.trial.family === "fam.rhy.meter") {
        // The two counts may have different lengths. Their drum events are
        // timed in seconds from the player's actual start, after preload.
        useLive.setState({ playhead: playheadOf(oak, input.trial, handle.startTime) });
      }
      // The passage again, or one bar of it: the chart follows (Wave 5, the twelve bars).
      if (handle && (input.what === "again" || (input.what === "part" && typeof input.part === "number"))) {
        const st = stagingOf(input.trial, env.profile);
        useLive.setState({
          playhead:
            input.what === "part"
              ? playheadOf(oak, input.trial, at, (input.part as number) - 1, 1)
              : playheadOf(oak, input.trial, handle.startTime + (st.cue ? st.stimulusAt : 0)),
        });
      }
      await handle?.done;
      if (!cancelled) sendBack({ type: "AUDITION_DONE" });
    })().catch(() => {
      if (!cancelled) sendBack({ type: "AUDITION_DONE" });
    });
    return () => {
      cancelled = true;
      handle?.stop();
      useLive.setState({ playhead: null, exampleLabel: null });
    };
  });
}

function resolveActor(env: DrillEnv) {
  return fromCallback<DrillEvent, ResolveInput>(({ input, sendBack }) => {
    let cancelled = false;
    const handles: (PlaybackHandle | null)[] = [];
    const timers: ReturnType<typeof setTimeout>[] = [];
    const cleanups: (() => void)[] = [];
    void (async () => {
      const oak = await getOak();
      if (cancelled) return;
      const { plan, targets, playFirst } = resolutionOf(input.trial);
      const t0 = oak.ctx.currentTime + LEAD_S;
      if (input.quiet || targets.length === 0) {
        // Quiet mode: hear the resolution, then hear it in your head (contracts §8.5).
        handles.push(play(oak, plan, t0, { listening: true }));
        sendBack({ type: "STAGE", stage: "resolution" });
        await handles[0]?.done;
        if (!cancelled) sendBack({ type: "PRESENTED" });
        return;
      }
      let mic: Awaited<ReturnType<typeof openMic>>;
      try {
        mic = await openMic();
      } catch (e) {
        if (!cancelled) sendBack({ type: "MIC_ERROR", message: micMessage(e) });
        return;
      }
      if (cancelled) {
        mic.close();
        return;
      }
      if (!watchTake(mic, cleanups, sendBack)) return;
      const pathSec = plan?.durationSec ?? 0;
      const singSec = Math.max(...targets.map((t) => t.off)) + 0.6;
      // Singing first (level 3+), home is set again by the reference cadence in the octave to sing in
      // (`@oak/strudel/reference`); played first, the path itself ends at home.
      const reference = playFirst ? null : singCuePlan(input.trial, env.profile, "resolutionTargets");
      if (reference) await preload(oak, reference.preload);
      if (cancelled) return;
      const start = oak.ctx.currentTime + LEAD_S;
      const refSec = reference ? reference.durationSec + 0.4 : 0;
      const origin = playFirst ? start + pathSec + 0.3 : start + refSec;
      mic.singing?.({ on: origin, off: origin + singSec });
      handles.push(play(oak, playFirst ? plan : reference, start, { listening: true }));
      useLive.getState().reset();
      useLive.setState({ windowSec: singSec, windowStart: origin, clock: () => oak.ctx.currentTime });
      {
        let pending: LiveFrame[] = [];
        let lastFlush = 0;
        cleanups.push(
          mic.onFrame((f) => {
            if (f.t < origin - 0.2) return;
            const voiced = f.hz > 0 && f.clarity >= 0.85;
            pending.push({
              t: pitchLineTime(f.t - origin, oak.ctx.sampleRate, env.profile.singLatencyMs),
              midi: voiced ? freqToMidi(f.hz) : null,
            });
            const now = performance.now();
            if (now - lastFlush < 33) return;
            lastFlush = now;
            const batch = pending;
            pending = [];
            const levelDb = mic.levelDb();
            useLive.setState((s) => ({
              frames: [...s.frames.slice(-(600 - batch.length)), ...batch],
              levelDb,
            }));
          }),
        );
      }
      sendBack({
        type: "STAGE",
        stage: playFirst ? "resolution" : reference ? "cue" : "sing",
        startedAt: origin,
      });
      if (playFirst || reference)
        timers.push(atTime(oak, origin, () => sendBack({ type: "STAGE", stage: "sing", startedAt: origin })));
      timers.push(
        atTime(oak, origin + singSec, () => {
          const frames = mic
            .frames()
            .filter((f) => f.t >= origin - 0.2 && f.t <= origin + singSec)
            .map((f) => ({ ...f, t: f.t - origin }));
          mic.close();
          // CAPTURED disposes this actor. The result owns any listen-back.
          sendBack({ type: "CAPTURED", frames });
        }),
      );
    })().catch((e: unknown) => {
      if (!cancelled) sendBack({ type: "MIC_ERROR", message: micMessage(e) });
    });
    return () => {
      cancelled = true;
      for (const t of timers) clearTimeout(t);
      for (const h of handles) h?.stop();
      for (const c of cleanups.splice(0)) c();
    };
  });
}

/**
 * Singing the bass line before picking it: the key (the reference cadence, in the octave to sing in), then the
 * chords without their bass while the learner sings the roots, one per chord. Quiet mode never opens the mic.
 */
function singPartActor(env: DrillEnv) {
  return fromCallback<DrillEvent, SingPartInput>(({ input, sendBack }) => {
    let cancelled = false;
    const handles: (PlaybackHandle | null)[] = [];
    const timers: ReturnType<typeof setTimeout>[] = [];
    const cleanups: (() => void)[] = [];
    const targets = bassSingTargets(input.trial, env.profile);
    if (input.quiet || targets.length === 0) {
      queueMicrotask(() => {
        if (!cancelled) sendBack({ type: "PRESENTED" });
      });
      return () => {
        cancelled = true;
      };
    }
    void (async () => {
      const oak = await getOak();
      if (cancelled) return;
      const cue = singCuePlan(
        input.trial,
        env.profile,
        "singTargets",
        targets.map((t) => t.midi),
      );
      const chords = chordsOnlyPlan(input.trial);
      await preload(oak, [...(cue?.preload ?? []), ...chords.preload]);
      if (cancelled) return;
      let mic: Awaited<ReturnType<typeof openMic>>;
      try {
        mic = await openMic();
      } catch (e) {
        if (!cancelled) sendBack({ type: "MIC_ERROR", message: micMessage(e) });
        return;
      }
      if (cancelled) {
        mic.close();
        return;
      }
      if (!watchTake(mic, cleanups, sendBack)) return;
      const t0 = oak.ctx.currentTime + LEAD_S;
      const origin = t0 + (cue ? cue.durationSec + 0.5 : 0);
      const windowSec = Math.max(...targets.map((t) => t.off)) + 0.6;
      mic.singing?.({ on: origin, off: origin + windowSec });
      useLive.getState().reset();
      useLive.setState({ windowSec, windowStart: origin, clock: () => oak.ctx.currentTime });
      {
        let pending: LiveFrame[] = [];
        let lastFlush = 0;
        cleanups.push(
          mic.onFrame((f) => {
            if (f.t < origin - 0.2) return;
            const voiced = f.hz > 0 && f.clarity >= 0.85;
            pending.push({
              t: pitchLineTime(f.t - origin, oak.ctx.sampleRate, env.profile.singLatencyMs),
              midi: voiced ? freqToMidi(f.hz) : null,
            });
            const now = performance.now();
            if (now - lastFlush < 33) return;
            lastFlush = now;
            const batch = pending;
            pending = [];
            const levelDb = mic.levelDb();
            useLive.setState((s) => ({
              frames: [...s.frames.slice(-(600 - batch.length)), ...batch],
              levelDb,
            }));
          }),
        );
      }
      handles.push(play(oak, sequence([cue, chords], 0.5), t0));
      sendBack({ type: "STAGE", stage: cue ? "cue" : "sing", startedAt: origin });
      timers.push(atTime(oak, origin, () => sendBack({ type: "STAGE", stage: "sing", startedAt: origin })));
      timers.push(
        atTime(oak, origin + windowSec, () => {
          const frames = mic
            .frames()
            .filter((f) => f.t >= origin - 0.2 && f.t <= origin + windowSec)
            .map((f) => ({ ...f, t: f.t - origin }));
          mic.close();
          sendBack({ type: "CAPTURED", frames });
        }),
      );
    })().catch((e: unknown) => {
      if (!cancelled) sendBack({ type: "MIC_ERROR", message: micMessage(e) });
    });
    return () => {
      cancelled = true;
      for (const t of timers) clearTimeout(t);
      for (const h of handles) h?.stop();
      for (const c of cleanups.splice(0)) c();
    };
  });
}

function finishActor(env: DrillEnv) {
  return fromPromise<DrillFinish | null, FinishInput>(async ({ input }) => {
    if (input.records.length > 0) await postRecords(input.session, input.records);
    const finish = await callApi("drills.finish", { params: { id: input.session.id } });
    env.onFinished?.(finish);
    return finish;
  });
}

/** Everything `drillMachine.provide()` needs, bound to one runner's environment. */
export function drillImplementations(env: DrillEnv) {
  return {
    actors: {
      start: startActor(env),
      present: presentActor(env),
      audition: auditionActor(env),
      resolve: resolveActor(env),
      singPart: singPartActor(env),
      finish: finishActor(env),
    },
    actions: {
      persist: (_: unknown, p: { ctx: DrillContext }) => {
        if (!p.ctx.session) return;
        saveInflight(env.inflightKey, {
          session: p.ctx.session,
          ...(p.ctx.session.purpose === "practice" && env.practiceLevel !== null
            ? { practiceLevel: env.practiceLevel }
            : {}),
          outcomes: p.ctx.outcomes.slice(0, p.ctx.index),
          records: p.ctx.records.slice(0, p.ctx.index),
        });
      },
      send: (_: unknown, p: { session: DrillSession; record: DrillTrialRecord }) => {
        if (!p.session || !p.record) return;
        void postRecords(p.session, [p.record]).catch(() => {
          // `finish` sends every record again (upserts); nothing is lost.
        });
      },
      done: (_: unknown, p: { ctx: DrillContext }) => {
        // A lost finish reply left just the in-flight ID. Keep that ID until
        // Next, so another reload still finds the server's committed summary.
        if (p.ctx.session?.finishedAt && !p.ctx.finish) return;
        clearInflight(env.inflightKey);
      },
    },
  };
}
