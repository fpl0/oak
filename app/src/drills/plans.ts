// AudioPlans the runner builds itself (pure): how a trial is staged in time (cue, stimulus, response window),
// "hear the answer", and "compare" (yours, then it). `@oak/drills` gives the trial's own plans
// (`trialAudio`); this file only arranges them and adds the learner's side. Tested without audio.
import type { Answer, Degree, KeySpec, LearnerProfile, MeterId, Trial } from "@oak/api";
import {
  type AudioPlan,
  clickPlan,
  eventsToAudioPlan,
  GENERIC_INTERVALS,
  MODE_STEPS,
  parseMiniCode,
  resolutionSteps,
  soundContrast,
  stepForDegree,
  stepToMidi,
  tonicMidi,
  trialAudio,
} from "@oak/drills";
import { type SungTarget, windowSizeFor } from "@oak/pitch";
import { degreeSemitones, labelPitch, METERS } from "@oak/theory";
import type { SungSummary } from "../answers/types.ts";
import { codeDifference, codeReference } from "./code-hearing.ts";
import { chordComparePlan, harmonyCuePlan, isHarmonyTrial, singCuePlan } from "./harmony.ts";
import { intervalAnswer } from "./interval-replay.ts";
import { leanPath } from "./wave6.ts";

/** The comfortable range the reference cadence of a sung part is placed in (contracts §8.1 rule 3). */
export type ComfortRange = Pick<LearnerProfile, "comfLow" | "comfHigh">;

/** Pitch frames are timestamped at the end of analysis. Only the displayed trace needs
 * this correction here. The grader centres its own copy of the raw frames. */
export function pitchLineTime(relativeSec: number, sampleRate: number, latencyMs: number): number {
  return (
    relativeSec -
    windowSizeFor(sampleRate) / 2 / sampleRate -
    (Number.isFinite(latencyMs) ? latencyMs : 0) / 1000
  );
}

const EMPTY: AudioPlan = { events: [], durationSec: 0, preload: [] };

export function keyOfTrial(trial: Trial<unknown>): KeySpec | undefined {
  const k = trial.params.key as KeySpec | undefined;
  return k && typeof k.tonic === "string" ? k : undefined;
}

/** Concatenates plans with an optional gap between them. */
export function sequence(plans: readonly (AudioPlan | null)[], gapSec = 0): AudioPlan {
  const out: AudioPlan["events"] = [];
  const preload = new Set<string>();
  let t = 0;
  let first = true;
  for (const p of plans) {
    if (!p || p.events.length === 0) continue;
    if (!first) t += gapSec;
    first = false;
    for (const e of p.events) out.push({ ...e, at: e.at + t });
    for (const s of p.preload) preload.add(s);
    t += p.durationSec;
  }
  const cps = plans.find((p) => p?.cps !== undefined)?.cps;
  return { events: out, durationSec: t, preload: [...preload].sort(), ...(cps !== undefined ? { cps } : {}) };
}

/** Audition only the cells the learner chose, with a quiet pulse beneath the hits.
 * The loop uses the generated tempo even when it opens on a rest. */
export function gridTakePlan(
  trial: Trial<unknown>,
  hits: readonly boolean[],
  stepsPerBar: number,
  bars: number,
): AudioPlan {
  const pulse = clickPlan(bars, trial.cps, unitsPerBar(trial));
  const events: AudioPlan["events"] = pulse.events.map((e) => ({ ...e, value: { s: "hh", gain: 0.23 } }));
  for (const [step, on] of hits.entries()) {
    if (on && step < stepsPerBar * bars)
      events.push({ at: step / stepsPerBar / trial.cps, dur: 0.12, value: { s: "cp", gain: 0.85 } });
  }
  return { events: events.sort((a, b) => a.at - b.at), preload: ["hh", "cp"], durationSec: bars / trial.cps };
}

/** Single notes in a row (piano by default). */
export function notesPlan(midis: readonly number[], durSec = 0.6, sound = "piano", gain = 0.7): AudioPlan {
  return {
    events: midis.map((note, i) => ({ at: i * durSec, dur: durSec * 0.9, value: { s: sound, note, gain } })),
    durationSec: midis.length * durSec,
    preload: midis.length ? [sound] : [],
  };
}

/** Without an envelope a sample rings through the next response or
 * comparison. Fit a short release inside each model note's original time. */
function articulatedModel(plan: AudioPlan): AudioPlan {
  return {
    ...plan,
    events: plan.events.map((event) => {
      if (event.value.note === undefined || event.value.release !== undefined) return event;
      const release = Math.min(0.06, event.dur / 4);
      return { ...event, dur: event.dur - release, value: { ...event.value, release } };
    }),
  };
}

/** Clicks at the given times (the learner's taps, or the targets), on a rim sound. */
export function clicksPlan(times: readonly number[], sound = "rim", gain = 0.8): AudioPlan {
  const sorted = [...times].filter((t) => Number.isFinite(t)).sort((a, b) => a - b);
  const start = Math.min(0, sorted[0] ?? 0);
  return {
    events: sorted.map((t) => ({ at: t - start, dur: 0.08, value: { s: sound, gain } })),
    durationSec: sorted.length ? (sorted[sorted.length - 1] as number) - start + 0.3 : 0,
    preload: sorted.length ? [sound] : [],
  };
}

export interface Staging {
  /** Played from t0 (the count-in click, the cadence, a tonic chord), or null. */
  cue: AudioPlan | null;
  /** Played right after the cue (null when the trial is shown, not played: rhythm and note reading). */
  stimulus: AudioPlan | null;
  /** Seconds from t0 to the stimulus. */
  stimulusAt: number;
  /** Seconds from t0 to the start of the response window (tap and sing trials). */
  responseAt: number;
  /** Length of the response window, seconds. */
  responseSec: number;
  /** A click under the response window (echo and reading), or null. */
  windowClick: AudioPlan | null;
  /** Seconds from t0 until the trial has been fully presented or captured. */
  endAt: number;
}

/** Schedule the whole trial in one player. Starting a second exclusive player would
 * silence the first one's unplayed events, even when their times don't overlap.
 * Some prompts deliberately keep playing under the response, so retain offsets. */
export function presentationPlan(st: Staging): AudioPlan {
  const events: AudioPlan["events"] = [];
  const preload = new Set<string>();
  let durationSec = 0;
  for (const [part, at] of [
    [st.cue, 0],
    [st.stimulus, st.stimulusAt],
    [st.windowClick, st.responseAt],
  ] as const) {
    if (!part) continue;
    for (const ev of part.events) events.push({ ...ev, at: ev.at + at });
    for (const name of part.preload) preload.add(name);
    durationSec = Math.max(durationSec, at + part.durationSec);
  }
  const cps = st.stimulus?.cps ?? st.cue?.cps ?? st.windowClick?.cps;
  return {
    events: events.sort((a, b) => a.at - b.at),
    preload: [...preload].sort(),
    durationSec,
    ...(cps !== undefined ? { cps } : {}),
  };
}

const unitsPerBar = (trial: Trial<unknown>): number =>
  (METERS[(trial.params.meter as MeterId | undefined) ?? "4/4"] ?? METERS["4/4"]).unitsPerBar;

/**
 * The reference cadence (`@oak/strudel/reference`) a trial opens with, when it has one: a sung trial in a key
 * hears it in the octave it sings in (its count-in, if any, follows); a harmony trial (stage D and the chord
 * families) always hears its key first. Null: the trial keeps its own cue.
 */
export function referenceCueOf(trial: Trial<unknown>, comfort?: ComfortRange | null): AudioPlan | null {
  if (trial.params.mode === "sing") {
    const ref = singCuePlan(trial, comfort);
    if (!ref) return null;
    if (trial.cue.countInBars > 0) {
      const own = trialAudio(trial, keyOfTrial(trial)).cue;
      return own ? sequence([ref, own], 0.4) : ref;
    }
    return ref;
  }
  // A harmony trial always hears its key first through the reference cadence, unless its own events carry the
  // cadence bars (then those are the cue) or it counts in.
  if (isHarmonyTrial(trial) && !(Number(trial.params.cueBars ?? 0) > 0) && trial.cue.countInBars === 0)
    return harmonyCuePlan(trial);
  return null;
}

/** These sung trials use the comfortable reference in place of their generated key context.
 * Sight singing keeps its count-in, and singing over a backing keeps that backing. */
export function isSungDegreeOrEcho(trial: Trial<unknown>): boolean {
  return (
    trial.family === "fam.deg.sing" || trial.family === "fam.deg.resolve" || trial.family === "fam.mel.echo"
  );
}

/** Keep only the given note (resolution), the phrase (echo) or silence (degree).
 * Match the octave of the take, keeping the generated tone, rhythm and dynamics.
 * Trailing rests fill out the generated score but aren't part of the call. */
function sungPrompt(trial: Trial<unknown>): AudioPlan {
  const melody = trial.events.filter((e) => e.track === "mel");
  if (!melody.length) return EMPTY;
  const first = melody[0]?.midi;
  const target = singTargetsOf(trial)[0];
  const plan = eventsToAudioPlan(melody, trial.cps, {
    fromBar: Number(trial.params.cueBars ?? 1),
    transpose: first != null && target !== undefined ? target - first : 0,
  });
  return { ...plan, durationSec: Math.max(0, ...plan.events.map((e) => e.at + e.dur)) };
}

/**
 * How a trial unfolds in time. Tap targets and sung targets are seconds from the start of the response
 * window (`@oak/drills` grade.ts); the window starts `responseAt` after the stimulus, or after the count-in
 * when the trial is read from the page (`playFirst: false`).
 */
export function stagingOf(trial: Trial<unknown>, comfort?: ComfortRange | null): Staging {
  const audio = trialAudio(trial, keyOfTrial(trial));
  const reference = referenceCueOf(trial, comfort);
  const cue = reference ?? audio.cue;
  // Follow the reference pulse, including its tempo limit. Let the final chord
  // release on the quiet beat, then play the call or start the singer's turn.
  const breath = reference && isSungDegreeOrEcho(trial) ? reference.events.find((e) => e.at > 0)?.at : null;
  if (breath) audio.stimulus = sungPrompt(trial);
  // A tonic-chord or reference cue leaves a short breath before the target (ux §4.2: a gap, then the target).
  const tonicCue =
    reference !== null
      ? trial.cue.countInBars === 0
      : cue !== null && !(Number(trial.params.cueBars ?? 0) > 0) && trial.cue.countInBars === 0;
  const cueDur = cue ? cue.durationSec + (tonicCue ? (reference ? 0.5 : 0.4) : 0) : 0;
  const shown = trial.params.playFirst === false;
  const hasStimulus = !shown && audio.stimulus.events.length > 0;
  const stimulusAt = breath && reference ? Math.ceil(reference.durationSec / breath) * breath : cueDur;
  const responseAtParam = typeof trial.params.responseAt === "number" ? trial.params.responseAt : 0;
  const mode = trial.params.mode;
  const bars = Number(trial.params.bars ?? 1);
  const cps = trial.cps;
  let responseAt = shown ? cueDur : stimulusAt + responseAtParam;
  let responseSec = 0;
  let windowClick: AudioPlan | null = null;
  if (mode === "tap") {
    const targets = (trial.params.tapTargets as number[] | undefined) ?? [];
    responseSec = Math.max(bars / cps, (targets[targets.length - 1] ?? 0) + 0.3);
    // Echo and reading are tapped over a click; tap-along has the groove itself.
    if (shown || responseAtParam > 0)
      windowClick = clickPlan(Math.ceil(responseSec * cps - 1e-6), cps, unitsPerBar(trial));
  } else if (mode === "sing") {
    // The last beat is the singer's breath. Finish the playback handle at
    // the end of the starting pitch, while keeping the response on beat one.
    if (trial.family === "fam.int.sing")
      audio.stimulus.durationSec = Math.max(0, ...audio.stimulus.events.map((e) => e.at + e.dur));
    audio.stimulus = articulatedModel(audio.stimulus);
    if (breath) responseAt = stimulusAt + (hasStimulus ? audio.stimulus.durationSec + breath : 0);
    const targets = (trial.params.singTargets as { off: number }[] | undefined) ?? [];
    responseSec = Math.max(0.5, ...targets.map((t) => t.off)) + 0.6;
  } else {
    responseAt = stimulusAt + (hasStimulus ? audio.stimulus.durationSec : 0);
  }
  const stimEnd = hasStimulus ? stimulusAt + audio.stimulus.durationSec : stimulusAt;
  return {
    cue,
    stimulus: hasStimulus ? audio.stimulus : null,
    stimulusAt,
    responseAt,
    responseSec,
    windowClick,
    endAt: Math.max(stimEnd, responseAt + responseSec) + (mode === "tap" || mode === "sing" ? 0.3 : 0),
  };
}

/** The pitched notes of the asked part (after the cue bars; melody track first). */
export function targetMidisOf(trial: Trial<unknown>): number[] {
  if (isSungDegreeOrEcho(trial) || trial.family === "fam.int.sing") return singTargetsOf(trial);
  const cueBars = Number(trial.params.cueBars ?? 0);
  const pitched = trial.events.filter((e) => e.midi !== null && e.onset[0] / e.onset[1] >= cueBars);
  const mel = pitched.filter((e) => e.track === "mel");
  return (mel.length ? mel : pitched).map((e) => e.midi as number);
}

function noteOfAudio(code: string | undefined): number | null {
  const m = code ? /note\(\s*"?(\d{2,3})"?\s*\)/.exec(code) : null;
  return m ? Number(m[1]) : null;
}

function singTargetsOf(trial: Trial<unknown>): number[] {
  return ((trial.params.singTargets as { midi: number }[] | undefined) ?? []).map((t) => t.midi);
}

/** Model the real phrase in both review buttons, including unequal note lengths in echoes. */
function sungAnswer(trial: Trial<unknown>, singleSec: number): AudioPlan {
  const targets = (trial.params.singTargets as SungTarget[] | undefined) ?? [];
  if (targets.length > 1 && isSungDegreeOrEcho(trial)) {
    return articulatedModel({
      events: targets.map(({ on, off, midi }) => ({
        at: on,
        dur: off - on,
        value: { s: "piano", note: midi, gain: 0.7 },
      })),
      durationSec: Math.max(...targets.map((t) => t.off)),
      preload: ["piano"],
    });
  }
  const step = trial.family === "fam.har.sing-bass" ? 0.5 / trial.cps : 0.55;
  return articulatedModel(notesPlan(singTargetsOf(trial), targets.length > 1 ? step : singleSec));
}

export const COUNT_REVIEW_RATE = 0.75;
export const SOUND_REVIEW_RATE = 0.75;
export const CODE_REVIEW_RATE = 0.75;

/** "Hear the answer": the asked sound with what it is (the resolution of a degree, the pattern, the sung notes). */
export function answerPlan(trial: Trial<unknown>): AudioPlan {
  const interval = intervalReview(trial);
  if (interval) return sequence([interval.pair, interval.walk.plan], 0.48);
  if (trial.family === "fam.code.functions")
    return trialAudio({ ...trial, cps: trial.cps * CODE_REVIEW_RATE }).stimulus;
  if (trial.family === "fam.snd.params") return soundContrast(trial, "both", SOUND_REVIEW_RATE);
  const audio = trialAudio(trial, keyOfTrial(trial));
  const mode = trial.params.mode;
  if (trial.family === "fam.rhy.count") {
    // Slow the spacing while keeping each attack short. The first bar establishes the
    // beat. The same click continues through the second bar under the clap.
    const click = clickPlan(2, trial.cps * COUNT_REVIEW_RATE, unitsPerBar(trial));
    return {
      events: [
        ...audio.stimulus.events.map((e) => ({ ...e, at: e.at / COUNT_REVIEW_RATE })),
        ...click.events.map((e) => ({ ...e, value: { ...e.value, gain: (e.value.gain ?? 1) * 0.42 } })),
      ].sort((a, b) => a.at - b.at),
      durationSec: click.durationSec,
      preload: [...new Set([...audio.stimulus.preload, ...click.preload])].sort(),
    };
  }
  if (trial.family === "fam.int.sing") {
    // Use the full bar here, including the rest, just like Just listen.
    const sound = audio.stimulus.events[0]?.value.s;
    return articulatedModel(sequence([audio.stimulus, notesPlan(singTargetsOf(trial), 1.2, sound)]));
  }
  if (mode === "sing") return sungAnswer(trial, 1.2);
  if (mode === "tap") {
    // The pattern over its own click, so the learner hears where each hit sits.
    const bars = Number(trial.params.bars ?? 1);
    const click = clickPlan(bars, trial.cps, unitsPerBar(trial));
    const stim = audio.stimulus;
    const merged: AudioPlan = {
      events: [
        ...stim.events,
        ...click.events.map((e) => ({ ...e, value: { ...e.value, gain: 0.35 } })),
      ].sort((a, b) => a.at - b.at),
      durationSec: Math.max(stim.durationSec, click.durationSec),
      preload: [...new Set([...stim.preload, ...click.preload])].sort(),
    };
    return merged;
  }
  // Keyboard naming: the highlighted key itself.
  if (typeof trial.params.showKey === "number") return notesPlan([trial.params.showKey], 1);
  const expected = trial.expected as Answer;
  const audioOf = new Map(
    ((trial.params.choiceAudio as { id: string; audio: string }[] | undefined) ?? []).map((c) => [
      c.id,
      c.audio,
    ]),
  );
  const chosen = expected.choice?.[0];
  const note = chosen ? noteOfAudio(audioOf.get(chosen)) : null;
  if (note !== null) return sequence([audio.stimulus, notesPlan([note], 1.2)], 0.5);
  if (audio.resolution) return sequence([audio.stimulus, audio.resolution], 0.3);
  return audio.stimulus.events.length ? audio.stimulus : EMPTY;
}

/**
 * "Compare": what the learner gave, then what it was. Null when there is nothing meaningful to compare (the
 * button is then not shown).
 */
export function comparePlan(
  trial: Trial<unknown>,
  captured: { taps: number[] | null; answer: Answer | null },
  sung: readonly SungSummary[] | null,
): AudioPlan | null {
  if (trial.family === "fam.code.functions") {
    const diff = codeDifference(trial, captured.answer?.choice?.[0]);
    return diff ? sequence([diff.choice, diff.target], 0.55) : null;
  }
  const expected = trial.expected as Answer;
  const mode = trial.params.mode;
  // A lone chord: your quality (or inversion) on the same voicing, then the chord itself.
  if (isHarmonyTrial(trial) && Array.isArray(trial.params.midis))
    return chordComparePlan(trial, captured.answer);
  if (mode === "tap") {
    const taps = captured.taps ?? [];
    const targets = (trial.params.tapTargets as number[] | undefined) ?? [];
    if (taps.length === 0 || targets.length === 0) return null;
    // Give both takes the same quiet beat and the same amount of lead time. A
    // missing pickup or an early first tap must not move either take's downbeat.
    const lead = Math.max(0, -Math.min(...taps, ...targets));
    const bars = Number(trial.params.bars ?? 1);
    const pulse = clickPlan(bars, trial.cps, unitsPerBar(trial));
    const span = lead + Math.max(pulse.durationSec, Math.max(...taps, ...targets) + 0.15);
    const take = (times: number[]): AudioPlan => ({
      events: [
        ...pulse.events.map((e, i) => ({
          ...e,
          at: e.at + lead,
          value: { s: "hh", gain: i % unitsPerBar(trial) === 0 ? 0.34 : 0.22 },
        })),
        ...times.map((t) => ({ at: t + lead, dur: 0.09, value: { s: "rim", gain: 0.82 } })),
      ].sort((a, b) => a.at - b.at),
      durationSec: span,
      preload: ["hh", "rim"],
    });
    return sequence([take(taps), take(targets)], 0.65);
  }
  if (mode === "sing") {
    const target = singTargetsOf(trial);
    if (!sung || target.length === 0) return null;
    const model = sungAnswer(trial, 1);
    // Leave silence for a missed note, so the next note still falls on its own beat.
    const events = model.events.flatMap((e, i) => {
      const take = sung[i];
      if (!take || take.midi === null) return [];
      // The summary rounds MIDI to the nearest key. Keep the measured tuning
      // relative to the target so a slightly flat note sounds flat in Compare.
      const note = take.cents === null ? take.midi : (target[i] as number) + take.cents / 100;
      return [{ ...e, value: { ...e.value, note } }];
    });
    return events.length ? sequence([{ ...model, events }, model], 0.6) : null;
  }
  const got = captured.answer;
  if (!got) return null;
  if ((trial.params.ui === "grid" || trial.params.ui === "click-cell") && got.choice && expected.choice) {
    const steps = Number(trial.params.stepsPerBar ?? 8);
    const bars = Number(trial.params.gridBars ?? 1);
    const play = (ids: readonly string[]) => {
      const chosen = new Set(ids.map((s) => s.replace(/^c/, "")));
      return gridTakePlan(
        trial,
        Array.from({ length: steps * bars }, (_, i) => chosen.has(String(i))),
        steps,
        bars,
      );
    };
    return sequence([play(got.choice), play(expected.choice)], 0.65);
  }
  if (expected.degrees && got.degrees && got.degrees.length === expected.degrees.length) {
    if (trial.family === "fam.int.in-key") {
      const key = keyOfTrial(trial);
      if (!key) return null;
      const { cue, stimulus } = trialAudio(trial, key);
      const mine = intervalAnswer(stimulus, key, got.degrees);
      return mine ? sequence([cue, articulatedModel(mine), stimulus], 0.55) : null;
    }
    const targets = targetMidisOf(trial);
    const first = targets[0];
    const exp0 = expected.degrees[0];
    if (first === undefined || exp0 === undefined) return null;
    const tonic = first - degreeSemitones(exp0);
    const yours = got.degrees.map((d) => tonic + degreeSemitones(d));
    const its = expected.degrees.map((d) => tonic + degreeSemitones(d));
    if (yours.every((m, i) => m === its[i])) return null;
    const audio = trialAudio(trial, keyOfTrial(trial));
    // One FET degree: yours and it, each walking home (ux §4.2: "yours (6) vs it (4), each resolving").
    const g = got.degrees[0];
    if (isFetTrial(trial) && expected.degrees.length === 1 && g) {
      const mode = keyOfTrial(trial)?.mode ?? "major";
      return sequence([audio.cue, homePlan(tonic, g, mode), homePlan(tonic, exp0, mode)], 0.6);
    }
    return sequence([audio.cue, notesPlan(yours, 0.6), notesPlan(its, 0.6)], 0.5);
  }
  if (expected.choice && got.choice) {
    if (trial.family === "fam.pit.compare") {
      const choice = got.choice[0];
      if (choice === expected.choice[0] || !choice) return null;
      const pair = trialAudio(trial).stimulus;
      const [a, b] = pair.events;
      if (!a || !b || typeof a.value.note !== "number" || typeof b.value.note !== "number") return null;
      // Mirror the original distance. A repeated pitch has no distance to mirror,
      // so demonstrate the mistaken direction with a whole step.
      const distance = Math.abs(b.value.note - a.value.note) || 2;
      const offset = choice === "higher" ? distance : choice === "lower" ? -distance : 0;
      const second = { ...b, value: { ...b.value, note: a.value.note + offset } };
      return sequence([{ ...pair, events: [a, second] }, pair], 0.6);
    }
    const audioOf = new Map(
      ((trial.params.choiceAudio as { id: string; audio: string }[] | undefined) ?? []).map((c) => [
        c.id,
        c.audio,
      ]),
    );
    const mine = noteOfAudio(audioOf.get(got.choice[0] ?? ""));
    const its = noteOfAudio(audioOf.get(expected.choice[0] ?? ""));
    if (mine === null || its === null || mine === its) return null;
    return sequence([notesPlan([mine], 1), notesPlan([its], 1)], 0.5);
  }
  return null;
}

// --- functional ear training: the way home -------------------------------------------------------

/**
 * Semitones above the tonic of the path from `degree` home (ux §4.2), using `@oak/drills`'s `resolutionSteps`
 * so minor `♭6` descends (`♭6 → 5 → 4 → ♭3 → 2 → 1`), raised `6` in minor climbs through raised `7` (`la ti do`),
 * chromatic degrees lean by half step first, and modal keys resolve within their own scale. `1` is `[0]`.
 */
export function homeSemitones(degree: Degree, mode = "major"): number[] {
  const resolvedMode: KeySpec["mode"] =
    mode in MODE_STEPS && MODE_STEPS[mode as KeySpec["mode"]].length === 7
      ? (mode as KeySpec["mode"])
      : /minor|aeolian|blues/.test(mode)
        ? "minor"
        : "major";
  const key: KeySpec = { tonic: "C", mode: resolvedMode };
  const origin = tonicMidi(key.tonic, 4);
  const step = stepForDegree(degree, key);
  return resolutionSteps(step, key).map((s) => stepToMidi(s, key, 4) - origin);
}

/** The degrees of an FET trial's resolution path, labelled in its key ("4" "3" "2" "1"). */
export function resolutionPath(trial: Trial<unknown>): Degree[] {
  const key = keyOfTrial(trial);
  const targets = (trial.params.resolutionTargets as { midi: number }[] | undefined) ?? [];
  if (!key || targets.length === 0) return [];
  // A chromatic lean is recorded as it was asked (♯5 6, never ♭6 6): the spelling is the degree's, not the pitch's.
  const lean = leanPath(trial);
  if (lean) return lean;
  return targets.map((t) => labelPitch(t.midi, key).degree);
}

/** The tonic of a keyed trial in the register of its first asked note (from the expected first degree). */
export function trialTonicMidi(trial: Trial<unknown>): number | null {
  const expected = trial.expected as Answer;
  const first = targetMidisOf(trial)[0];
  const exp0 = expected.degrees?.[0];
  if (first === undefined || exp0 === undefined) return null;
  return first - degreeSemitones(exp0);
}

/** "Hear it resolve": a degree, then its way home, in the trial's register. */
export function homePlan(tonic: number, degree: Degree, mode = "major", dur = 0.5): AudioPlan {
  return articulatedModel(
    notesPlan(
      homeSemitones(degree, mode).map((s) => tonic + s),
      dur,
    ),
  );
}

/** After an answer only. Derive register, order and tone from the actual
 * played pair. The two paths can reach do in different octaves. */
export function intervalReview(trial: Trial<unknown>) {
  if (trial.family !== "fam.int.in-key") return null;
  const key = keyOfTrial(trial);
  const size = GENERIC_INTERVALS[trial.category];
  if (key?.mode !== "major" || !size) return null;
  const pair = trialAudio(trial).stimulus;
  const [first, second] = pair.events;
  if (!first || !second || pair.events.length !== 2) return null;
  const together = first.at === second.at;
  const [one, two] =
    together && Number(first.value.note) > Number(second.value.note) ? [second, first] : [first, second];
  const a = one.value.note;
  const b = two.value.note;
  if (typeof a !== "number" || typeof b !== "number" || a === b) return null;
  const direction = together
    ? `The notes sound together, ${size} apart.`
    : `The second note is ${size} ${b > a ? "higher" : "lower"}.`;
  const scale = [0, 2, 4, 5, 7, 9, 11, 12];
  const between = trial.params.shape === "from-tonic" || trial.params.shape === "to-tonic";
  const lines: { label: string; at: number; plan: AudioPlan }[] = [];
  const gap = 0.57;
  if (between) {
    const last = scale.indexOf(Math.abs(a - b));
    if (last < 1) return null;
    const steps = scale.slice(0, last + 1).map((s) => Math.min(a, b) + s);
    if (a > b) steps.reverse();
    lines.push({
      label: "Steps between",
      at: 0,
      plan: articulatedModel(notesPlan(steps, 0.52, one.value.s)),
    });
  } else {
    // When the notes sound together, the learner enters the lower one first.
    const names = together ? ["Lower note", "Higher note"] : ["First note", "Second note"];
    for (const [i, pitch] of [a, b].entries()) {
      const degree = labelPitch(pitch, key).degree;
      if (!/^[1-7]$/.test(degree)) return null;
      const home = pitch - degreeSemitones(degree);
      const steps = scale
        .slice(0, Number(degree))
        .reverse()
        .map((s) => home + s);
      const sound = i === 0 ? one.value.s : two.value.s;
      const plan = articulatedModel(notesPlan(steps, 0.51, sound));
      lines.push({ label: names[i] as string, at: lines[0] ? lines[0].plan.durationSec + gap : 0, plan });
    }
  }
  const differentHomes =
    lines.length === 2 &&
    lines[0]?.plan.events.at(-1)?.value.note !== lines[1]?.plan.events.at(-1)?.value.note;
  const explanation =
    Math.abs(b - a) === 12
      ? "Both notes have the same degree."
      : differentHomes
        ? "Degree numbers start again at 1. The two lines end on do an octave apart."
        : "";
  return {
    pair,
    description: [direction, explanation].filter(Boolean).join(" "),
    answerLabel: between ? "Hear the pair, then the steps" : "Hear the pair, then each down to do",
    walk: {
      label: between ? "Hear the steps between" : "Hear each down to do",
      lines,
      plan: sequence(
        lines.map((l) => l.plan),
        gap,
      ),
    },
  };
}

/** True for a functional-ear trial: a single asked degree after a key context, with a way home. */
export function isFetTrial(trial: Trial<unknown>): boolean {
  return Array.isArray(trial.params.resolutionTargets) && trial.params.mode !== "sing";
}

// --- dictation: the learner's answer as sound, and A/B by bar -----------------------------------------

/** The asked melody's events (after the context bars; the `mel` track when there is one). */
function melodyEvents(trial: Trial<unknown>) {
  const cueBars = Number(trial.params.cueBars ?? 0);
  const pitched = trial.events.filter((e) => e.midi !== null && e.onset[0] / e.onset[1] >= cueBars);
  // The answer track when the trial names one (a bass line: `bass`), else the tune.
  const own = typeof trial.params.answerTrack === "string" ? trial.params.answerTrack : "mel";
  const mel = pitched.filter((e) => e.track === own);
  return (mel.length ? mel : pitched).sort((a, b) => a.onset[0] / a.onset[1] - b.onset[0] / b.onset[1]);
}

/** Bars of the asked melody (not counting the context bars). */
export function melodyBarsOf(trial: Trial<unknown>): number {
  const cueBars = Number(trial.params.cueBars ?? 0);
  const total = Number(trial.params.answerBars ?? 0);
  if (total > 0) return total;
  const last = melodyEvents(trial).at(-1);
  return last ? Math.max(1, Math.floor(last.onset[0] / last.onset[1] - cueBars) + 1) : 1;
}

export interface MineNote {
  /** Cycles from the start of the asked melody (bar 0 = the first asked bar). */
  t: number;
  /** Cycles. */
  dur: number;
  midi: number;
}

/**
 * The learner's degrees as notes: slot i takes the rhythm of the i-th heard note, and each degree sits in the
 * octave nearest the note before it (the first near the tonic), so the octave of the source is never leaked.
 * Empty slots are rests.
 */
export function mineFromDegrees(trial: Trial<unknown>, degrees: readonly (Degree | null)[]): MineNote[] {
  const tonic = trialTonicMidi(trial);
  if (tonic === null) return [];
  const cueBars = Number(trial.params.cueBars ?? 0);
  const src = melodyEvents(trial);
  const out: MineNote[] = [];
  let prev = tonic;
  degrees.forEach((d, i) => {
    const e = src[i];
    if (!d || !e) return;
    const base = tonic + degreeSemitones(d);
    // The first entered note sits on or above the tonic (a tune opens on 1, 3 or 5 above it); each later one
    // takes the octave nearest the note before it.
    const midi = out.length === 0 ? base : base + 12 * Math.round((prev - base) / 12);
    prev = midi;
    out.push({ t: e.onset[0] / e.onset[1] - cueBars, dur: e.dur[0] / e.dur[1], midi });
  });
  return out;
}

/** The learner's code answer as notes (the drills' own mini-notation reader; null when it does not parse). */
export function mineFromCode(trial: Trial<unknown>, code: string): MineNote[] | null {
  const bars = melodyBarsOf(trial);
  const key = trial.params.answerKey as { key: KeySpec; octave: number } | undefined;
  const parsed = parseMiniCode(code, bars, key);
  if (!parsed.ok) return null;
  const evs = parsed.events.filter((e) => e.midi !== null).sort((a, b) => a.t - b.t);
  return evs.map((e, i) => {
    const next = evs[i + 1]?.t ?? Math.ceil(e.t + 1e-9);
    return { t: e.t, dur: Math.max(0.0625, Math.min(0.5, next - e.t)), midi: e.midi as number };
  });
}

/** Notes of one bar (or all of them) as a plan at the trial's tempo. */
export function minePlan(
  trial: Trial<unknown>,
  notes: readonly MineNote[],
  bar: number | null = null,
): AudioPlan {
  const from = bar ?? 0;
  const to = bar === null ? Number.POSITIVE_INFINITY : bar + 1;
  const cps = trial.cps;
  const inBar = notes.filter((n) => n.t >= from - 1e-9 && n.t < to - 1e-9);
  return {
    events: inBar.map((n) => ({
      at: (n.t - from) / cps,
      dur: (n.dur / cps) * 0.9,
      value: { s: "piano", note: n.midi, gain: 0.7 },
    })),
    durationSec: bar === null ? Math.max(0, ...inBar.map((n) => (n.t + n.dur) / cps)) : 1 / cps,
    preload: inBar.length ? ["piano"] : [],
  };
}

/** The source melody: one bar of it (0-based, after the context), or all of it. */
export function sourcePlan(trial: Trial<unknown>, bar: number | null = null): AudioPlan {
  const cueBars = Number(trial.params.cueBars ?? 0);
  const melTrack = melodyEvents(trial)[0]?.track;
  const events = trial.events.filter((e) => melTrack === undefined || e.track === melTrack);
  return eventsToAudioPlan(
    events,
    trial.cps,
    bar === null ? { fromBar: cueBars, bars: melodyBarsOf(trial) } : { fromBar: cueBars + bar, bars: 1 },
  );
}

/** A/B at the bar: the source's bar, a breath, then yours. */
export function abBarPlan(trial: Trial<unknown>, notes: readonly MineNote[], bar: number): AudioPlan {
  return sequence([sourcePlan(trial, bar), minePlan(trial, notes, bar)], 0.6);
}

/** The FET resolution plan and its sung targets (levels 1–2 play the path first; from level 3 the learner sings first). */
export function resolutionOf(trial: Trial<unknown>): {
  plan: AudioPlan | null;
  targets: { midi: number; on: number; off: number }[];
  playFirst: boolean;
} {
  const audio = trialAudio(trial, keyOfTrial(trial));
  const targets =
    (trial.params.resolutionTargets as { midi: number; on: number; off: number }[] | undefined) ?? [];
  const playFirst =
    typeof trial.params.playPathFirst === "boolean" ? trial.params.playPathFirst : trial.level <= 2;
  const plan =
    audio.resolution && (trial.params.sungResolution || isFetTrial(trial))
      ? articulatedModel(audio.resolution)
      : audio.resolution;
  return { plan, targets, playFirst };
}

/** A plan from absolute note events (used for the cue-only replay). */
export function cuePlan(trial: Trial<unknown>, comfort?: ComfortRange | null): AudioPlan | null {
  if (trial.family === "fam.code.functions") return codeReference(trial)?.plan ?? null;
  const reference = referenceCueOf(trial, comfort);
  if (reference) return reference;
  const audio = trialAudio(trial, keyOfTrial(trial));
  if (audio.cue) return audio.cue;
  const key = keyOfTrial(trial);
  if (!key) return null;
  // No cue of its own: a tonic chord sets the key (the generator's context bars are part of the stimulus).
  const t = { ...trial, cue: { ...trial.cue, context: "tonic-chord" as const } };
  return trialAudio(t, key).cue ?? eventsToAudioPlan([], trial.cps);
}
