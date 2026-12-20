// The buttons a lesson ear step shows once it is answered, as a drill does (decision of 2026-11-13, d16): the
// thing alone, and the thing in context. The rules are in ear-after.ts; a drawn trial's "alone" is the drill
// engine's own plan, a code stimulus plays the asked line only. Shown under the verdict, never before an answer
// (it would give the listening away) and never in a checkpoint.
import type { AllEx, Answer, Exercise, Trial } from "@oak/api";
import type { AudioPlan } from "@oak/drills";
import { useEffect, useRef, useState } from "react";
import { earAfterAnswer } from "../drills/listen.ts";
import { keyOfTrial, sequence } from "../drills/plans.ts";
import { labelStepExamples } from "../drills/step-hearing.ts";
import { nearMissOf } from "../drills/wave6.ts";
import { wave7Near } from "../drills/wave7.ts";
import { onTargetStart } from "../lib/listening-plan.ts";
import { getOak, onAudioStop } from "../lib/oak.ts";
import { Button } from "../ui/kit/Button.tsx";
import { type Playing, playPlan, playStimulus, stimulusTracks } from "./audio.ts";
import { degreeReplay } from "./degree-replay.ts";
import {
  earAfterPlan,
  earAfterShown,
  IN_CONTEXT_LABEL,
  isEarAnswer,
  isWaveChoice,
  isWaveSound,
} from "./ear-after.ts";
import { useStepHost } from "./frame.tsx";
import { comparisonCards } from "./model.ts";

type Part = Exclude<Exercise, AllEx>;

/** The lines of a code stimulus, read once per stimulus. */
function useStimulusTracks(ex: EarPart) {
  const h = useStepHost();
  const stim = ex.stimulus.src === "code" ? ex.stimulus : null;
  const meter = ex.meter ?? h.env.meter;
  const key = ex.key ?? h.env.key;
  const id = stim ? `${stim.code}|${stim.bars}|${meter}|${key.tonic}|${key.mode}` : null;
  const [tracks, setTracks] = useState<{
    for: string;
    source: Awaited<ReturnType<typeof stimulusTracks>>;
  } | null>(null);
  useEffect(() => {
    if (!stim || !id) return;
    let live = true;
    void stimulusTracks({ code: stim.code, bars: stim.bars, meter, key })
      .then((t) => {
        if (live) setTracks({ for: id, source: t });
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [id]);
  return tracks && tracks.for === id ? tracks.source : null;
}

/**
 * The learner's pick as the drill engine reads an answer, for the near miss ("Against a major 7th" plays the chord
 * as they heard it, then as it is). Only the shapes a near miss reads: a quality, a choice, degrees.
 */
export function pickedAnswer(ex: Part, value: unknown): Answer | null {
  if (!Array.isArray(value) || value.length === 0 || !value.every((v) => typeof v === "string")) return null;
  const ui = "answer" in ex && ex.answer && typeof ex.answer === "object" ? ex.answer.ui : null;
  if (ui === "quality-pad") return { qualities: value } as Answer;
  if (ui === "degree-pad") return { degrees: value } as Answer;
  if (ui === "choice" || ui === "bar-buttons") return { choice: value } as Answer;
  return null;
}

type EarPart = Extract<Part, { kind: "identify" | "dictation" }>;

/** Keep the same pitches, rhythm and articulation. Only the oscillator changes. */
function waveReplay(target: AudioPlan, wave: string) {
  if (
    !isWaveSound(wave) ||
    !target.events.length ||
    target.events.some(
      ({ value }) => !isWaveSound(value.s) || value.s === wave || typeof value.note !== "number",
    )
  )
    return null;
  const yours = {
    ...target,
    events: target.events.map((e) => ({ ...e, value: { ...e.value, s: wave } })),
    preload: [wave],
  };
  const gap = 0.55;
  return { yours, compare: sequence([yours, target], gap), targetAt: yours.durationSec + gap };
}
type Listen =
  | "alone"
  | "context"
  | "near"
  | "yours"
  | "compare"
  | "steps"
  | "resolve"
  | "walk"
  | "fifth"
  | "bass"
  | "upper";
type AfterProps = { ex: Part; trial: Trial | null; value?: unknown; onHearTarget: () => void };

export function EarAfter({ ex, trial, value, onHearTarget }: AfterProps) {
  const h = useStepHost();
  const answered = h.result?.status === "pass" || h.result?.status === "fail";
  // A past pass keeps Continue available. It says nothing about whether the
  // learner has tried the current draw. Never audition a newly edited guess.
  if (
    !isEarAnswer(ex) ||
    !earAfterShown({ mode: h.mode, answered: answered || h.rung >= 4, checking: h.checking })
  )
    return null;
  // The card buttons can already play the full mix. After a response, let
  // the student hear the relevant line in *each* card, without presenting
  // one arbitrarily as the target.
  const cards = comparisonCards(ex, "review");
  if (cards)
    return (
      <div className="flex flex-wrap gap-2">
        {cards.map((card) => (
          <AfterControls
            key={card.id}
            ex={{ ...ex, stimulus: card.stimulus }}
            trial={null}
            card={card.label}
            onHearTarget={onHearTarget}
          />
        ))}
      </div>
    );
  return (
    <AfterControls ex={ex} trial={trial} value={answered ? value : undefined} onHearTarget={onHearTarget} />
  );
}

/** Loading sound can outlive a verdict. Cancel the request on retry, navigation
 * and replacement, before calling the exclusive player. */
export function useEarAudition() {
  const active = useRef<AbortController | null>(null);
  const [playing, setPlaying] = useState<Listen | null>(null);
  const [phase, setPhase] = useState("");
  useEffect(() => () => active.current?.abort(), []);
  const start = async (
    what: Listen,
    sound: (signal: AbortSignal) => Promise<Playing>,
    onHearTarget: () => void,
    secondAt?: number,
    lines?: readonly { at: number; label: string }[],
  ) => {
    active.current?.abort();
    active.current = null;
    setPhase("");
    if (playing === what) {
      setPlaying(null);
      return;
    }
    const controller = new AbortController();
    active.current = controller;
    const { signal } = controller;
    const unsubscribe = onAudioStop(controller, () => {
      setPlaying(null);
      setPhase("");
    });
    setPlaying(what);
    try {
      const p = await sound(signal);
      if (signal.aborted) {
        p.stop();
        return;
      }
      signal.addEventListener("abort", () => p.stop(), { once: true });
      if (what === "steps") {
        // These are reference examples. Playing them never records a replay of the question.
        const oak = await getOak();
        if (signal.aborted) return;
        if (secondAt !== undefined)
          labelStepExamples(oak.ctx, p.startAt, secondAt, p.done, (label) => {
            if (!signal.aborted) setPhase(label);
          });
      } else if (what !== "yours") {
        const comparing = (what === "compare" || what === "near") && secondAt !== undefined;
        if (comparing) setPhase("Your answer");
        const oak = await getOak();
        if (signal.aborted) return;
        for (const line of lines ?? [])
          onTargetStart(oak.ctx, p.startAt + line.at, p.done, () => {
            if (!signal.aborted) setPhase(line.label);
          });
        const targetOffset = what === "fifth" ? (lines?.[1]?.at ?? 0) : comparing ? secondAt : 0;
        onTargetStart(oak.ctx, p.startAt + targetOffset, p.done, () => {
          if (signal.aborted) return;
          if (comparing) setPhase("Target");
          onHearTarget();
        });
      }
      await p.done;
      if (!signal.aborted) setPhase("");
    } catch {
      if (!signal.aborted) setPhase("Playback failed. Try again.");
    } finally {
      unsubscribe();
      if (active.current === controller) {
        active.current = null;
        setPlaying(null);
      }
    }
  };
  return { playing, phase, start };
}

function AfterControls({
  ex,
  trial,
  value,
  onHearTarget,
  card,
}: AfterProps & { ex: EarPart; card?: string }) {
  const h = useStepHost();
  const authored = useStimulusTracks(ex);
  const { playing, phase, start } = useEarAudition();
  const stim = ex.stimulus;
  const drill =
    trial && stim.src === "generator"
      ? earAfterAnswer(trial, { comfLow: h.env.profile.comfLow, comfHigh: h.env.profile.comfHigh })
      : null;
  const plan = earAfterPlan(ex, { trial, tracks: authored?.tracks ?? [], trialAlone: !!drill?.alone });
  if (!plan) return null;
  const picked = pickedAnswer(ex, value);
  const soundPair = trial?.family === "fam.snd.params";
  // On the first level keep the comparison available after a correct answer
  // too. Hold both roots and the fifth steady, moving just the third.
  const quality = picked?.qualities?.[0];
  const alternate =
    trial?.family === "fam.chd.quality-triad" && trial.level === 1 && h.result?.status === "pass"
      ? quality === "maj"
        ? "min"
        : quality === "min"
          ? "maj"
          : null
      : null;
  const near =
    trial && stim.src === "generator"
      ? soundPair
        ? wave7Near(trial, null, picked)
        : nearMissOf(trial, null, alternate ? { qualities: [alternate] } : picked)
      : null;
  const meter = ex.meter ?? h.env.meter;
  const key = (trial ? keyOfTrial(trial) : undefined) ?? ex.key ?? h.env.key;
  const chordChange =
    !alternate && trial?.family === "fam.chd.quality-triad" && quality
      ? near?.plan.events.find((event) => event.at > 0)?.at
      : undefined;
  const target = plan.alone.from === "code" ? authored?.isolate(plan.alone.tracks) : drill?.alone?.plan;
  if (!target) return null;
  const wave = h.result?.status === "fail" && isWaveChoice(ex) ? picked?.choice?.[0] : undefined;
  const own = picked?.degrees
    ? degreeReplay(target, key, picked.degrees, {
        interval: trial?.family === "fam.int.in-key",
        bass:
          trial?.family === "fam.har.bass" ||
          (plan.alone.from === "code" && plan.alone.tracks.includes("bass")),
      })
    : wave
      ? waveReplay(target, wave)
      : null;
  const aloneLabel =
    drill?.alone?.label === "Alone" && own ? "Target alone" : (drill?.alone?.label ?? plan.aloneLabel);
  const sound = (what: Listen, signal: AbortSignal) => {
    if (what === "alone") return playPlan(target, signal);
    if ((what === "bass" || what === "upper") && drill?.inversion)
      return playPlan(drill.inversion[what].plan, signal);
    if (what === "resolve" && drill?.resolve) return playPlan(drill.resolve.plan, signal);
    if (what === "walk" && drill?.walk) return playPlan(drill.walk.plan, signal);
    if (what === "fifth" && drill?.fifth) return playPlan(drill.fifth.plan, signal);
    if (what === "steps" && drill?.steps) return playPlan(drill.steps.plan, signal);
    if (what === "yours" && own) return playPlan(own.yours, signal);
    if (what === "compare" && own) return playPlan(own.compare, signal);
    if (what === "near" && near) return playPlan(near.plan, signal);
    if (drill?.context) return playPlan(drill.context.plan, signal);
    return playStimulus({
      ...(stim.src === "code" ? { code: stim.code, context: ex.cue.context } : { trial }),
      bars: stim.src === "code" ? stim.bars : Number(trial?.params.bars ?? 1),
      meter,
      key,
      signal,
    });
  };
  const button = (what: Listen, label: string, testId: string) => (
    <Button
      size="sm"
      aria-pressed={playing === what}
      onClick={() =>
        void start(
          what,
          (signal) => sound(what, signal),
          onHearTarget,
          what === "steps" ? drill?.steps?.wholeAt : what === "near" ? chordChange : own?.targetAt,
          what === "walk" ? drill?.walk?.lines : what === "fifth" ? drill?.fifth?.lines : undefined,
        )
      }
      data-testid={testId}
    >
      {playing === what ? "Stop" : label}
    </Button>
  );
  return (
    <fieldset className="flex flex-wrap items-center gap-2" data-testid="ear-after">
      <legend className="sr-only">Listen again</legend>
      {own ? button("yours", wave ? "Your wave" : "Your answer", "hear-yours") : null}
      {button("alone", card ? `${card} · ${aloneLabel}` : aloneLabel, "hear-alone")}
      {drill?.inversion && button("bass", drill.inversion.bass.label, "hear-lowest")}
      {drill?.inversion && button("upper", drill.inversion.upper.label, "hear-upper")}
      {own ? button("compare", wave ? "Your wave, then target" : "Yours, then target", "hear-compare") : null}
      {drill?.steps && button("steps", drill.steps.label, "hear-step-sizes")}
      {drill?.resolve && button("resolve", drill.resolve.label, "hear-way-home")}
      {drill?.walk && button("walk", drill.walk.label, "hear-interval-walk")}
      {drill?.fifth && button("fifth", drill.fifth.label, "hear-fifth")}
      {!card &&
        !soundPair &&
        trial?.family !== "fam.pit.steps" &&
        button("context", drill?.context?.label ?? IN_CONTEXT_LABEL, "hear-in-context")}
      {near
        ? button(
            "near",
            alternate === "maj"
              ? "Major, then minor"
              : alternate === "min"
                ? "Minor, then major"
                : chordChange
                  ? "Your chord, then target"
                  : near.label,
            "hear-near",
          )
        : null}
      <span className="text-sm text-text-2" role="status" aria-atomic="true">
        {phase}
      </span>
    </fieldset>
  );
}
