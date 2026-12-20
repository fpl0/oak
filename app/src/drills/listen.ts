// What the learner can hear after an answer (pure, no audio and no server): the passage again, the answer, yours
// then it, the key, the way home, and since Wave 5 the thing alone, the thing in context, and since Wave 6 the thing
// against its near miss. The machine's audition actor plays these plans; the lesson player uses `earAfterAnswer`
// for the two buttons every ear step offers once it is answered (d16: the note alone, the note in context).
import type { Answer, FamilyDef, LearnerProfile, Trial } from "@oak/api";
import { type AudioPlan, eventsToAudioPlan, trialAudio } from "@oak/drills";
import type { SungSummary } from "../answers/types.ts";
import { arpeggioPlan, bassPlan, contextPlan, isHarmonyTrial } from "./harmony.ts";
import type { Audition } from "./machine.ts";
import {
  answerPlan,
  comparePlan,
  cuePlan,
  gridTakePlan,
  homePlan,
  intervalReview,
  isFetTrial,
  isSungDegreeOrEcho,
  keyOfTrial,
  presentationPlan,
  resolutionOf,
  sequence,
  stagingOf,
  trialTonicMidi,
} from "./plans.ts";
import { stepExamples } from "./step-hearing.ts";
import {
  barPlan,
  isBassLineTrial,
  noteAlonePlan,
  otherFeelPlan,
  scalePlan,
  sectionPlan,
  tracksPlan,
  withoutSeventhPlan,
} from "./wave5.ts";
import { nearMissOf, wave6Alone } from "./wave6.ts";
import { lanesAnswerPlan, lanesComparePlan, wave7Alone, wave7Context, wave7Near } from "./wave7.ts";

type Captured = {
  taps: number[] | null;
  answer: Answer | null;
  voices?: (0 | 1)[] | null;
  sung?: readonly SungSummary[] | null;
};
type Comfort = Pick<LearnerProfile, "comfLow" | "comfHigh">;

/** Families whose "alone" has its own name; an FET trial's is "The note alone", anything else "Alone". */
const ALONE_LABELS: Readonly<Record<string, string>> = {
  "fam.pit.steps": "Original pair",
  "fam.rhy.swing": "Hats alone",
  "fam.rhy.groove-lock": "Kick, bass, then both",
  "fam.key.mode": "The tune alone",
  "fam.har.bass": "The bass alone",
  "fam.int.isolated": "The two notes",
};

/**
 * What "alone" means for a trial: the hats of a feel trial, the bass with the kick of a groove-lock trial, the asked
 * note of an FET trial, the bass line of a bass trial, the 3rd and 7th of a seventh chord, the outside chord and
 * where it goes, the two homes of a key change, the kick of a push, else the tune by itself.
 */
export function alonePlan(trial: Trial): AudioPlan | null {
  // Both notes belong to the pair, even when a change of instrument puts them on different tracks.
  if (
    trial.family === "fam.pit.steps" ||
    trial.family === "fam.pit.compare" ||
    trial.family === "fam.int.in-key" ||
    trial.family === "fam.int.isolated"
  )
    return trialAudio(trial).stimulus;
  // Wave 7: the 3rds and 7ths of a ii–V, the sung line, the colour note, the clave, the accents, the changed bar.
  const w7 = wave7Alone(trial);
  if (w7) return w7.plan;
  const w6 = wave6Alone(trial);
  if (w6) return w6.plan;
  if (trial.family === "fam.rhy.swing") return tracksPlan(trial, ["hats", "hatClosed", "hatOpen"]);
  if (trial.family === "fam.rhy.groove-lock") {
    // The target repeats. Isolate one bar at a time without breaking the pulse between passes.
    const pulse = gridTakePlan(trial, [], 8, 3);
    const solos = sequence(
      [["kick"], ["bass"], ["kick", "bass"]].map((tracks) =>
        eventsToAudioPlan(
          trial.events.filter((e) => tracks.includes(e.track ?? "")),
          trial.cps,
          { bars: 1 },
        ),
      ),
    );
    return {
      ...solos,
      events: [...solos.events, ...pulse.events].sort((a, b) => a.at - b.at),
      preload: [...new Set([...solos.preload, "hh"])],
    };
  }
  if (Array.isArray(trial.params.resolutionTargets)) return noteAlonePlan(trial);
  if (trial.family === "fam.har.bass" || isBassLineTrial(trial)) return bassPlan(trial);
  return tracksPlan(trial, ["mel"]);
}

/** The button's words for `alonePlan`. */
export function aloneLabel(trial: Trial): string {
  return (
    wave7Alone(trial)?.label ??
    wave6Alone(trial)?.label ??
    ALONE_LABELS[trial.family] ??
    (isFetTrial(trial) ? "The note alone" : "Alone")
  );
}

export function stepComparison(trial: Trial) {
  return trial.family === "fam.pit.steps" ? stepExamples(alonePlan(trial)) : null;
}

/** The passage again from its cue: the thing in context (Wave 7: a family's own context, the line over its chords). */
function againPlan(trial: Trial, profile: Comfort): AudioPlan {
  const own = wave7Context(trial);
  if (own) return own.plan;
  const st = stagingOf(trial, profile);
  if (isSungDegreeOrEcho(trial)) return presentationPlan(st);
  return sequence(
    [st.cue, st.stimulus ?? answerPlan(trial)],
    st.cue ? Math.max(0, st.stimulusAt - (st.cue.durationSec ?? 0)) : 0,
  );
}

/** The plan of an after-answer audition (pure apart from the profile's comfort range). */
export function auditionPlan(
  trial: Trial,
  what: Audition,
  captured: Captured,
  profile: Comfort,
  part: number | null = null,
  def: Pick<FamilyDef, "categories"> | null = null,
): AudioPlan | null {
  switch (what) {
    case "alone":
      return alonePlan(trial);
    case "near":
      return (
        wave7Near(trial, def as Parameters<typeof wave7Near>[1], captured.answer)?.plan ??
        nearMissOf(trial, def, captured.answer)?.plan ??
        null
      );
    case "other":
      return trial.family === "fam.rhy.swing" ? otherFeelPlan(trial) : withoutSeventhPlan(trial);
    case "scale":
      return scalePlan(trial);
    case "part": {
      if (part === null) return null;
      // A section of a form trial (0-based), else a bar of the passage (1-based).
      const section = sectionPlan(trial, part);
      return section ?? barPlan(trial, part);
    }
    case "answer":
      if (trial.family === "fam.pit.steps") return stepComparison(trial)?.plan ?? null;
      // A two-lane take (Wave 7): both pulses all the way through.
      return lanesAnswerPlan(trial) ?? answerPlan(trial);
    case "resolve": {
      // "Hear it resolve": the asked degree walks home to 1 (a chromatic degree: to the note it leans on).
      const own = resolutionOf(trial).plan;
      const tonic = trialTonicMidi(trial);
      const d = (trial.expected as { degrees?: string[] }).degrees?.at(-1);
      return own && own.events.length > 0
        ? own
        : tonic !== null && d
          ? homePlan(tonic, d as never, keyOfTrial(trial)?.mode ?? "major")
          : null;
    }
    case "cue":
      return cuePlan(trial, profile);
    case "compare":
      return (
        lanesComparePlan(trial, captured.taps, captured.voices) ??
        comparePlan(trial, captured, captured.sung ?? null)
      );
    case "bass":
      return bassPlan(trial);
    case "arpeggio":
      return arpeggioPlan(trial);
    case "context":
      return contextPlan(trial);
    default:
      return againPlan(trial, profile);
  }
}

/** One button of an answered ear step: its words and its sound. */
export interface EarListen {
  label: string;
  plan: AudioPlan;
}

/** In the opening close triads the fourth voice doubles the bass. The
 * diagnostic gap is between the second and third distinct voices. */
function inversionReplay(trial: Trial) {
  if (trial.family !== "fam.chd.inversion" || trial.level !== 1) return null;
  const broken = arpeggioPlan(trial);
  if (broken?.events.length !== 4) return null;
  const notes = broken.events.map((e) => Number(e.value.note));
  if (!notes.every(Number.isFinite) || Number(notes[3]) - Number(notes[0]) !== 12) return null;
  const part = (label: string, start: number, end: number): EarListen => {
    const events = broken.events.slice(start, end).map((e, i) => ({
      at: i * 0.68,
      dur: 0.58,
      value: { ...e.value, release: 0.05 },
    }));
    return { label, plan: { preload: broken.preload, events, durationSec: events.length * 0.68 } };
  };
  return { all: part("Low to high", 0, 3), bass: part("Lowest note", 0, 1), upper: part("Upper gap", 1, 3) };
}

/** The last voice doubles the bass. Hear the triad's fifth instead,
 * first as a reference and then with its actual distance from the root. */
function fifthComparison(trial: Trial, broken: AudioPlan | null) {
  if (!broken || (trial.level !== 3 && trial.level !== 4) || trial.params.inversion !== 0) return null;
  const [root, , fifth] = broken.events;
  if (!root || !fifth || typeof root.value.note !== "number" || typeof fifth.value.note !== "number")
    return null;
  const pair = (note: number): AudioPlan => ({
    events: [
      { ...root, at: 0, dur: 1.25 },
      { ...fifth, at: 0.55, dur: 0.7, value: { ...fifth.value, note } },
    ],
    preload: broken.preload,
    durationSec: 1.5,
  });
  const reference = pair(root.value.note + 7);
  const gap = 0.36;
  return {
    label: "Compare the 5th",
    plan: sequence([reference, pair(fifth.value.note)], gap),
    lines: [
      { at: 0, label: "Perfect 5th" },
      { at: reference.durationSec + gap, label: "From this chord" },
    ],
  };
}

/**
 * The two things every answered ear trial offers (d16; the same two buttons in a drill and in a lesson's ear step):
 * the thing by itself, and the thing in its context (a chord in its key with the way home; anything else as the
 * passage again from its cue). Either is null when the trial has nothing of that kind to play.
 */
export function earAfterAnswer(
  trial: Trial,
  profile: Comfort = { comfLow: 48, comfHigh: 72 },
): {
  alone: EarListen | null;
  context: EarListen | null;
  resolve?: EarListen;
  walk?: NonNullable<ReturnType<typeof intervalReview>>["walk"];
  fifth?: NonNullable<ReturnType<typeof fifthComparison>>;
  inversion?: NonNullable<ReturnType<typeof inversionReplay>>;
  steps?: EarListen & { wholeAt: number };
} {
  // The stimulus is already a lone chord. Spread its voices out slowly so a
  // beginner can sing the inner note while the bottom one is still sounding.
  const triad = trial.family === "fam.chd.quality-triad";
  const inversion = inversionReplay(trial);
  const alone = triad ? arpeggioPlan(trial, 0.55) : alonePlan(trial);
  const fifth = triad ? fifthComparison(trial, alone) : null;
  if (trial.family === "fam.pit.steps") {
    // There is no backing or home cue. Offer two distances instead of playing the same pair twice.
    const steps = stepExamples(alone);
    return {
      alone: alone?.events.length ? { label: aloneLabel(trial), plan: alone } : null,
      context: null,
      ...(steps ? { steps } : {}),
    };
  }
  const harmony = isHarmonyTrial(trial);
  const walk = intervalReview(trial)?.walk;
  const context = harmony ? contextPlan(trial) : againPlan(trial, profile);
  const resolution =
    trial.family === "fam.deg.fet-major" && isFetTrial(trial) && alone?.events.length === 1
      ? resolutionOf(trial).plan
      : null;
  return {
    alone:
      inversion?.all ??
      (alone && alone.events.length > 0
        ? { label: triad ? "Hear each note" : aloneLabel(trial), plan: alone }
        : null),
    ...(inversion ? { inversion } : {}),
    ...(resolution?.events.length ? { resolve: { label: "Hear the way home", plan: resolution } } : {}),
    ...(walk ? { walk } : {}),
    ...(fifth ? { fifth } : {}),
    context:
      context && context.events.length > 0
        ? {
            label: harmony ? "In its key" : isFetTrial(trial) ? "The note in context" : "In context",
            plan: context,
          }
        : null,
  };
}
