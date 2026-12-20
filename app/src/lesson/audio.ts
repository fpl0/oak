// Sound for steps that are not a Workbench: a stimulus played on the AudioContext clock (ear, tap and sing
// steps, checkpoint items), with a count-in and the time of bar 1 for the tap pad, and authored examples played
// at full fidelity through a hidden pattern player. Everything goes through the app's one adapter (`getOak`).
import type { Cue, KeySpec, MeterId, Trial } from "@oak/api";
import { type AudioPlan, eventsToAudioPlan, soundContrast, trialAudio } from "@oak/drills";
import type { OakStrudel, ScopePanel } from "@oak/strudel";
import { useEffect, useRef, useState } from "react";
import { auditionCode } from "../lib/audition.ts";
import { analyzeCode } from "../lib/grader-client.ts";
import { interruptListeningPlan, requireListeningSound, stopListeningPlan } from "../lib/listening-plan.ts";
import { getOak } from "../lib/oak.ts";
import { authoredEvents } from "./authored-audio.ts";
import { countPlan, homeCuePlan } from "./cue-plan.ts";
import { slicePlan } from "./plan-span.ts";
import { atListeningRate, questionPlan } from "./stimulus-timing.ts";
import { tapPlan } from "./tap-plan.ts";

export { countPlan, homeCuePlan };

export interface StimulusSource {
  code?: string;
  signal?: AbortSignal;
  trial?: Trial | null;
  bars: number;
  meter: MeterId;
  key: KeySpec | null;
  countInBars?: number;
  /** Slower review of an authored listening contrast or generated sound pair. */
  rate?: number;
  /** A singer needs the pitch before a take can open the microphone. */
  matchPitch?: boolean;
  click?: boolean;
  /** Group a tap pad's count-in only. A blind listening task gets a neutral count. */
  groupCount?: boolean;
  /**
   * What sets home before a code stimulus (a generator trial carries its own cue): "a few chords that set
   * home" for `cadence`/`short-cadence`, the tonic chord for `tonic-chord` and `drone`. Default none.
   */
  context?: Cue["context"];
  /**
   * Plays only these bars of the stimulus (`fromBar` 0-based, may be fractional): "hear this slot" on a slot strip.
   * No count-in or home cue is played before a span.
   */
  span?: { fromBar: number; bars: number };
  /**
   * Plays only these tracks of a code stimulus ("the tune alone" after an ear step, ear-after.ts): the labels of
   * the code's own lines (`mel`, `chords`, `bass`). No Band, no count-in, no home cue.
   */
  tracks?: readonly string[];
}

/** Read the stimulus once after checking. Preserve its exact timing and sound
 * when making a second version with the learner's submitted pitches. */
export async function stimulusTracks(src: Pick<StimulusSource, "code" | "bars" | "meter" | "key">) {
  const res = await analyzeCode(src.code ?? "", {
    mode: "lesson",
    bars: src.bars,
    lint: null,
    meter: src.meter,
  });
  if (!res.ok) return null;
  const events = authoredEvents(res);
  return {
    tracks: res.tracks.filter((t) => !t.startsWith("band.")),
    isolate(tracks: readonly string[]) {
      return eventsToAudioPlan(
        events.filter((e) => tracks.includes(e.track)),
        res.cps,
        { bars: src.bars, authoredControls: true },
      );
    },
  };
}

export interface Playing {
  /** AudioContext time of bar 1 of the stimulus (after the count-in). */
  startAt: number;
  /** First scheduled question sound, after any cue and opening rests. */
  firstSoundAt?: number;
  /** Seconds per bar. */
  barSec: number;
  done: Promise<void>;
  readonly interrupted?: boolean;
  stop(): void;
}

async function planOf(src: StimulusSource): Promise<{ plan: AudioPlan; cue: AudioPlan | null; cps: number }> {
  if (src.trial) {
    if (src.trial.family === "fam.snd.params" && src.rate && src.rate > 0 && src.rate < 1 && !src.span)
      return {
        plan: soundContrast(src.trial, "both", src.rate),
        cue: null,
        cps: src.trial.cps * src.rate,
      };
    if (src.trial.params.mode === "tap" && !src.span)
      return tapPlan(
        src.trial,
        src.countInBars ?? src.trial.cue.countInBars,
        src.click ?? src.trial.cue.click,
      );
    const a = trialAudio(src.trial, src.key ?? undefined);
    return { plan: a.stimulus, cue: a.cue, cps: src.trial.cps };
  }
  const code = src.code ?? "";
  const res = await analyzeCode(code, { mode: "lesson", bars: src.bars, lint: null, meter: src.meter });
  if (!res.ok) throw new Error("the example did not run");
  const events = authoredEvents(res);
  const tracks = src.tracks;
  const cue =
    !tracks && src.key && src.context ? homeCuePlan(src.key, src.context, res.cps, src.meter) : null;
  return {
    plan: eventsToAudioPlan(tracks ? events.filter((e) => tracks.includes(e.track)) : events, res.cps, {
      bars: src.bars,
      authoredControls: true,
    }),
    cue,
    cps: res.cps,
  };
}

/** One plan after another. */
export function joinPlans(a: AudioPlan, b: AudioPlan): AudioPlan {
  return {
    events: [...a.events, ...b.events.map((e) => ({ ...e, at: e.at + a.durationSec }))],
    durationSec: a.durationSec + b.durationSec,
    preload: [...new Set([...a.preload, ...b.preload])].sort(),
  };
}

/** Plays a stimulus once (count-in first when asked) and says when bar 1 sounds. */
export async function playStimulus(src: StimulusSource): Promise<Playing> {
  const oak = await getOak();
  if (!(await oak.unlock())) throw new Error("Audio is suspended");
  const whole = await planOf(src);
  const rate = src.rate && src.rate > 0 && src.rate < 1 && !src.trial && !src.span ? src.rate : 1;
  const cps = whole.cps * rate;
  const plan = src.span
    ? slicePlan(whole.plan, src.span.fromBar / cps, src.span.bars / cps)
    : atListeningRate(whole.plan, rate);
  const cue = src.span ? null : whole.cue;
  const countIn = src.span ? 0 : (src.countInBars ?? 0);
  // The chords that set home, then the count-in clicks (both when asked: a sung take after a cadence).
  const clicks = countIn > 0 ? countPlan(countIn, cps, src.meter, src.groupCount) : null;
  const lead = cue && clicks && !src.trial ? joinPlans(cue, clicks) : (cue ?? clicks);
  const pulse = src.click && !cue ? countPlan(src.bars, cps, src.meter, src.groupCount) : null;
  const all = questionPlan(plan, lead, pulse);
  const report = await oak.preload({ sounds: all.preload.map((s) => ({ s })) });
  if (src.trial?.params.mode !== "tap") requireListeningSound(plan.preload, report.missing);
  // An older call may finish loading after a new gesture. Scheduling it
  // even briefly would cut off the current part on the exclusive player.
  const start = (ahead: number): Playing => {
    src.signal?.throwIfAborted();
    interruptListeningPlan(oak);
    const t0 = oak.ctx.currentTime + ahead;
    const handle = oak.playEvents(all, { at: t0 });
    const startAt = t0 + (lead?.durationSec ?? 0);
    return {
      startAt,
      firstSoundAt: startAt + Math.max(0, plan.events[0]?.at ?? 0),
      barSec: 1 / cps,
      done: handle.done,
      get interrupted() {
        return handle.interrupted === true;
      },
      stop: stopListeningPlan(oak, handle, { trackRelease: true }),
    };
  };
  const first = plan.events[0];
  if (
    !src.matchPitch ||
    lead ||
    pulse ||
    plan.events.length !== 1 ||
    first?.at !== 0 ||
    first.value.s !== "piano" ||
    first.dur < 0.3
  )
    return start(0.12);

  // A sampler can drop a late trigger while its plan's timer still runs. For a single piano
  // downbeat, verify the post-limiter output before counting a listen or opening the mic.
  // A silent attack gets one more chance. A stop or replacement must cancel that retry too.
  for (const ahead of [0.12, 0.19]) {
    const playing = start(ahead);
    const owner = oak.coordinator.get();
    const deadline = performance.now() + 1200;
    while (true) {
      if (
        src.signal?.aborted ||
        oak.coordinator.get() !== owner ||
        oak.ctx.state !== "running" ||
        performance.now() > deadline
      ) {
        playing.stop();
        throw new Error("The reference note was interrupted.");
      }
      const elapsed = oak.ctx.currentTime - playing.startAt;
      if (elapsed >= 0.05 && oak.master.level().peak > 0) return playing;
      if (elapsed >= 0.22) break;
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    playing.stop();
  }
  throw new Error("The reference note was silent.");
}

/** Plays one ready plan (a drill trial's "the note alone") on the same clock as a stimulus. */
export async function playPlan(plan: AudioPlan, signal?: AbortSignal): Promise<Playing> {
  const oak = await getOak();
  if (!(await oak.unlock())) throw new Error("Audio is suspended");
  const report = await oak.preload({ sounds: plan.preload.map((s) => ({ s })) });
  requireListeningSound(plan.preload, report.missing);
  signal?.throwIfAborted();
  interruptListeningPlan(oak);
  const startAt = oak.ctx.currentTime + 0.12;
  const handle = oak.playEvents(plan, { at: startAt });
  return {
    startAt,
    barSec: plan.durationSec,
    done: handle.done.then(() => undefined),
    get interrupted() {
      return handle.interrupted === true;
    },
    stop: stopListeningPlan(oak, handle, { trackRelease: true }),
  };
}

/**
 * What a sung take hears before it starts: the chords that set home and the count-in clicks, without the
 * target (`null` when there is neither). Resolves when it has been scheduled; `done` when it has sounded.
 */
export async function playLead(o: {
  key: KeySpec;
  signal?: AbortSignal;
  context: Cue["context"];
  countInBars: number;
  meter: MeterId;
  cps: number;
}): Promise<Playing | null> {
  const home = homeCuePlan(o.key, o.context, o.cps, o.meter);
  const clicks = o.countInBars > 0 ? countPlan(o.countInBars, o.cps, o.meter) : null;
  const plan = home && clicks ? joinPlans(home, clicks) : (home ?? clicks);
  return plan ? playPlan(plan, o.signal) : null;
}

/** A hidden pattern player for authored examples. Shared cancellation also covers a load in flight. */
export function useExamplePlayer() {
  const cancel = useRef<(() => void) | null>(null);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [scope, setScope] = useState<{ oak: OakStrudel; panels: ScopePanel[] } | null>(null);
  useEffect(() => () => cancel.current?.(), []);
  const stop = () => cancel.current?.();
  const play = (id: string, code: string, bars: number) =>
    new Promise<boolean>((resolve) => {
      cancel.current = auditionCode(
        code,
        bars,
        (ok) => {
          cancel.current = null;
          setPlayingId(null);
          setScope(null);
          resolve(ok);
        },
        "example",
        (oak, panels) => setScope({ oak, panels }),
      );
      setPlayingId(id);
    });
  return { play, stop, playingId, scope };
}
