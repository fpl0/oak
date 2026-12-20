// The runner's words (ux §7.11: second person, short, musical, no exclamation marks, no blame). Prompts by
// generator for trials whose generator does not write one.
import type { DrillTrialRecord, FamilyDef, KeySpec, MeterId, SungResolution, Trial } from "@oak/api";
import { cpsToBpm, keyDisplay, METERS } from "@oak/theory";
import type { SungSummary } from "../answers/types.ts";
import type { Stage } from "./machine.ts";
import { choiceOptionsOf } from "./model.ts";
import { stageEPrompt, swingPrompt } from "./wave5.ts";
import { chromaticAskedOf, clickCellsOf, meterLine } from "./wave6.ts";
import { stageGPrompt } from "./wave7.ts";

/** The prompt of a Wave 6 trial where the runner asks it its own way, else null. */
function stageFPrompt(trial: Trial<unknown>, def: FamilyDef): string | null {
  // Find the push: marked on the grid, not clicked among thirty-two buttons.
  const cells = clickCellsOf(trial);
  if (cells && def.generator === "rhythm-syncopation")
    return cells.expected.length > 1
      ? "Mark the two kicks that land off the beat."
      : "Mark the kick that lands off the beat.";
  if (
    def.id === "fam.deg.fet-chromatic" &&
    ((trial.expected as { degrees?: unknown[] }).degrees ?? []).length === 1
  )
    return chromaticAskedOf(trial) !== null || trial.params.key
      ? "After the cadence: which degree was the last note? Some come from outside the key."
      : null;
  return null;
}

const PROMPTS: Record<string, string> = {
  "rhythm-pulse": "Tap along on the beat from the second bar.",
  "rhythm-read": "After the count-in, tap the written rhythm.",
  "rhythm-count": "On which count does it land?",
  "rhythm-meter": "How are the beats grouped?",
  "rhythm-dictation": "Mark the hits you hear on the grid.",
  "rhythm-subdivision": "How do the hats divide the beat?",
  "rhythm-swing": "Straight or swung?",
  "rhythm-clave": "Which pattern is it?",
  "rhythm-odd-grouping": "How is the bar grouped?",
  "pitch-match": "Listen, then sing the note on any vowel.",
  "pitch-compare": "Is the second note higher, lower or the same?",
  "pitch-steps": "Half step or whole step?",
  "pitch-keyboard": "Name the highlighted key.",
  "degree-tonic": "Which note feels like home?",
  "degree-id": "Which degree was the last note?",
  "degree-sing": "Sing the degree after the cadence.",
  "degree-resolve": "Sing the line home to 1.",
  "melody-dictation": "After the chords, does the tune keep going one way or turn? Follow each note.",
  "melody-echo": "Listen, then sing it back.",
  "melody-sight": "Sing what the staff shows.",
  "interval-in-key": "Which two degrees did you hear?",
  "interval-sing": "Sing the interval in the direction shown.",
  "interval-isolated": "Which interval?",
  "chord-quality": "After the key, one chord: what quality is it?",
  "chord-inversion": "Which chord tone is in the bass: which inversion?",
  "chord-spell": "Spell the chord from the root up.",
  "harmony-cadence": "How does the phrase end?",
  "harmony-bass": "Which degrees does the bass play in order?",
  "harmony-schema": "Which loop is it?",
  "harmony-function": "Home, away or tension: what is the chord's job?",
  "harmony-progression": "Bass first, then each chord's quality, then the numerals.",
  "key-mode": "Which mode?",
  "notation-read": "Write these bars as code.",
};

export function promptOf(trial: Trial<unknown>, def: FamilyDef, staged = true): string {
  const p = trial.params;
  if (trial.family === "fam.pit.match" && p.responseAt === 0) return "Sing with the note on any vowel.";
  if (def.generator === "code-mini") {
    const bars = Number(p.bars ?? p.answerBars);
    // Older in-flight Mini trials only have the operator and total playback length.
    const patternBars = p.patternBars ?? (p.op === "alt" || p.op === "polymeter" ? bars : 1);
    if (patternBars === 1 && bars === 2)
      return p.mode === "code"
        ? "One bar plays twice. Write one pass in mini-notation."
        : "One bar plays twice. Which code plays that bar?";
    if (bars === patternBars && bars > 1)
      return p.mode === "code"
        ? `${bars} bars play once. Write the whole pattern in mini-notation.`
        : `${bars} bars play once. Which code plays the whole pattern?`;
  }
  // Stage E (Wave 5): form by ear on the form widget, major or minor, which minor, scale colours, degrees in minor.
  // A mode trial that brings its own question (Wave 6: the engine says how to listen for the one changed note)
  // asks it; the runner's own words are for a generator that gives none.
  const ownMode =
    (def.generator === "key-mode" || def.generator === "key-minor") &&
    typeof p.prompt === "string" &&
    p.prompt.trim() !== "" &&
    Array.isArray(p.options);
  const stageE = ownMode ? null : stageEPrompt(trial, def);
  if (stageE) return stageE;
  const stageF = stageFPrompt(trial, def);
  if (stageF) return stageF;
  const stageG = stageGPrompt(trial, def);
  if (stageG) return stageG;
  if (def.generator === "rhythm-swing" && typeof p.prompt !== "string")
    return swingPrompt(choiceOptionsOf(trial, def).length);
  // Chord dictation names its key in its own prompt; the runner says how it is answered (bass first).
  if (def.generator === "harmony-progression" && p.key && typeof p.key === "object") {
    const key = keyDisplay(p.key as KeySpec);
    return staged
      ? `In ${key}, find the bass first, then each chord's quality, then the numerals.`
      : `In ${key}, listen for the bass and choose one Roman numeral per chord.`;
  }
  const own = p.prompt;
  if (typeof own === "string" && own.trim() !== "") return own;
  if (def.generator === "rhythm-echo") {
    // The response starts after the call. The count-in and the learner's turn are separate.
    const bars = Math.round(Number(p.responseAt) * trial.cps);
    const cue =
      bars === 2
        ? "Listen to both bars, then tap them back over the click."
        : "Listen to the bar, then tap it back over the click.";
    return meterLine(trial) ? `${cue} Count two beats per bar, each in three.` : cue;
  }
  if (def.generator === "melody-dictation") {
    if (p.ui === "degree-pad") return dictationPrompt(trial, "degrees");
    if (p.ui === "code") return dictationPrompt(trial, "code");
    if (p.ui === "staff-input") return dictationPrompt(trial, "staff");
  }
  if (def.generator === "rhythm-dictation" && p.ui === "grid")
    return p.meter === "12/8"
      ? "Count four clicks, then mark the hits. Each beat divides into three. Count 1 la li, 2 la li."
      : "Count four clicks, then mark the hits. The & falls halfway between beats.";
  if (def.generator === "rhythm-dictation" && p.ui === "code")
    return "After the count-in, write the hits and rests in Strudel. Put the hits within one beat inside [ ].";
  if (def.generator === "rhythm-dictation" && p.ui === "staff-input")
    return "Write the rhythm on the staff. Use note lengths and rests to put each hit in the right place.";
  if (def.generator === "interval-in-key")
    return p.shape === "harmonic"
      ? "Which two degrees sounded together? Lower first. For an octave, enter the same degree twice."
      : "Which two degrees did you hear? For an octave, enter the same degree twice.";
  if (def.generator === "degree-id" && Number(p.steps && (p.steps as unknown[]).length) > 1)
    return "Which degrees, in order?";
  return PROMPTS[def.generator] ?? def.title;
}

/** Give one place to restart, even if the opening note was missing. */
export function sungRetryText(sung: readonly SungSummary[] | null, micAdvice: boolean): string {
  if (!sung?.some((note) => note.midi !== null))
    return micAdvice ? "No voice heard." : "No steady note reached the mic. Hum a little louder next time.";
  const i = sung.findIndex((note) => note.credit < 1);
  const miss = sung[i];
  if (miss?.midi === null) return `Note ${i + 1} was missing. Give it a clear start on “la”.`;
  if (miss?.cents && Math.abs(miss.cents) >= 25) {
    const which = sung.length === 1 ? "the note" : `note ${i + 1}`;
    return `Try ${which} ${miss.cents < 0 ? "higher" : "lower"}. Listen to the target, then hum it back.`;
  }
  return "Hear the target, then compare.";
}

type ResolutionTake = Pick<SungResolution, "notes" | "passed">;

function matchedPhrase(take: ResolutionTake): boolean {
  return take.passed && take.notes.length > 0 && take.notes.every((n) => n.midi !== null && n.credit === 1);
}

/** The live trace closes with the mic. Give one correction from the actual take. */
export function resolutionText(take: ResolutionTake, lean: boolean): string {
  if (!take.notes.some((n) => n.midi !== null)) return sungRetryText(take.notes, false);
  if (matchedPhrase(take)) return lean ? "Sung, and it leaned where it should." : "Sung home, in tune.";
  const hits = take.notes.filter((n) => n.midi !== null && n.credit === 1).length;
  return `Your singing matched ${hits} of ${take.notes.length}. ${sungRetryText(take.notes, false)}`;
}

export function resolutionSummary(
  outcomes: readonly { sungResolution?: SungResolution | null }[],
): string | null {
  const heard = outcomes.flatMap(({ sungResolution: take }) =>
    take && !take.quiet && !take.skipped && take.notes.some((n) => n.midi !== null) ? [take] : [],
  );
  if (!heard.length) return null;
  const matched = heard.filter(matchedPhrase).length;
  return `Heard your voice on ${heard.length} ${heard.length === 1 ? "trial" : "trials"}.${
    matched ? ` You matched every note on ${matched}.` : ""
  }`;
}

/** Use the saved first take, even after practice or reload. Each silent phrase counts once.
 * The optional singing after a listening answer has its own record and score. */
export function voiceAbsenceSummary(records: readonly DrillTrialRecord[]) {
  let first = 0;
  let follow = 0;
  for (const r of records) {
    if (r.response.skipped || r.revealed || (r.modality ?? "normal") !== "normal") continue;
    const take = r.sungResolution;
    const notes = take ? take.notes : r.response.sung;
    if (!notes?.length || notes.some((n) => n.midi !== null)) continue;
    if (take) {
      if (!take.skipped && !take.quiet && !take.passed) follow++;
    } else if (r.params.mode === "sing" && !r.correct) first++;
  }
  const tip = " If this keeps happening, check the mic in Settings → Voice.";
  return {
    firstTries: first
      ? `Oak couldn’t detect a steady pitch on ${first} first ${first === 1 ? "try" : "tries"}.${first > 1 ? tip : ""}`
      : null,
    followUps: follow
      ? `Oak couldn’t detect a steady pitch on ${follow} singing ${follow === 1 ? "follow-up" : "follow-ups"}. This doesn’t affect your listening score.${follow > 1 ? tip : ""}`
      : null,
  };
}

/** Keep the cue (R) distinct from the example of what to sing (A). */
export function sungListenLabels(trial: Trial<unknown>) {
  switch (trial.family) {
    case "fam.int.sing":
      return {
        again: "Hear the starting note",
        answer: "Hear both notes",
        listen: "Listen to the starting note.",
      };
    case "fam.deg.sing":
      return {
        again: "Hear the key again",
        answer: "Hear the degree",
        listen: "Listen for home in the chords.",
      };
    case "fam.deg.resolve":
      return {
        again: "Hear the key and first note",
        answer: "Hear the whole line",
        listen: "Listen for the first note after the chords.",
      };
    case "fam.mel.echo":
      return {
        again: "Hear the key and melody",
        answer: "Hear the melody alone",
        listen: `Listen to the ${(trial.params.singTargets as unknown[]).length} notes.`,
      };
    default:
      return null;
  }
}

const CLICK_WORDS: Readonly<Record<number, string>> = {
  1: "one",
  2: "two",
  3: "three",
  4: "four",
  5: "five",
  6: "six",
  7: "seven",
  8: "eight",
};

function trialMeter(trial: Trial<unknown>): MeterId {
  const m = trial.params.meter;
  return typeof m === "string" && m in METERS ? (m as MeterId) : "4/4";
}

function countInClicksText(trial: Trial<unknown>, meter: MeterId): string {
  const bars = Number(trial.cue.countInBars ?? 1);
  const clicks = Math.max(1, Math.round(METERS[meter].unitsPerBar * (bars > 0 ? bars : 1)));
  return `${CLICK_WORDS[clicks] ?? clicks}-click count-in`;
}

/** Explain what will happen before the learner starts a timed response. */
export function readyPrompt(trial: Trial<unknown>, twoHands: boolean): string {
  if (trial.family === "fam.deg.sing")
    return "Press Start. Find home in the chords. Wait one quiet beat, then sing the degree shown.";
  if (trial.family === "fam.deg.resolve")
    return "Press Start to hear the chords and the first note. Wait one quiet beat, then sing the notes shown, one per beat.";
  if (trial.family === "fam.mel.echo") {
    const notes = (trial.params.singTargets as unknown[]).length;
    const guide = trial.level === 1 ? "with the pitch guide" : "by ear";
    const bpm = Math.round(cpsToBpm(trial.cps, trialMeter(trial)));
    return `Press Start. After the chords, listen to ${notes} notes at ${bpm} BPM. Wait one quiet beat, then sing them back ${guide} in the same rhythm.`;
  }
  if (trial.family === "fam.int.sing") {
    const guide = trial.level === 1 ? "with the pitch guide" : "by ear";
    return `Press Start to hear the starting note. Wait one quiet beat, then sing the second note ${guide}.`;
  }
  if (trial.family === "fam.pit.match") {
    if (trial.params.responseAt === 0) return "Press Start when ready. Sing with the note as it plays.";
    if (Number(trial.params.responseAt) > 1 / trial.cps)
      return "Press Start when ready. Hold the note in your head for one second, then sing it back.";
  }
  if (trial.params.mode === "tap") {
    if (twoHands) return "Press Start when ready. Tap with F for the left hand and J for the right.";
    if (trial.params.showStaff === true)
      return "Take your time reading the rhythm. Press Start for the count-in, then tap with Space or the Tap button.";
    return "Press Start when ready. Use Space or the Tap button to tap.";
  }
  if (trial.params.singMode === "sight" && trial.params.showStaff === true) {
    const meter = trialMeter(trial);
    const bpm = Math.round(cpsToBpm(trial.cps, meter));
    return `Take your time reading the melody. Press Start for the chords and ${countInClicksText(trial, meter)}, then sing the written notes at ${bpm} BPM. Keep the beat of the clicks.`;
  }
  if (trial.params.showStaff === true && trial.params.playFirst === false)
    return "Take your time reading the melody. Press Start for the count-in, then sing the written notes.";
  return "Press Start when ready. Listen, then sing it back.";
}

/** What the stimulus panel says during a stage. */
export function stageText(stage: Stage, mode: unknown): string | null {
  switch (stage) {
    case "cue":
      return "Setting the key…";
    case "count-in":
      return "Count-in…";
    case "listen":
      return mode === "sing" ? "Listen…" : "Listening…";
    case "breath":
      return "One quiet beat. Sing next.";
    case "respond":
      return "Your turn: tap with Space.";
    case "sing":
      return "Your turn: sing now.";
    case "resolution":
      return "The way home…";
    default:
      return null;
  }
}

/** What a written dictation asks in each answer mode (level 4 and beyond). */
export function dictationPrompt(trial: Trial<unknown>, mode: "degrees" | "code" | "staff"): string {
  if (mode === "degrees") return "Write the tune as degrees, in order.";
  const bars = Number(trial.params.answerBars ?? 1);
  const span = bars === 1 ? "one bar" : `${bars} bars`;
  if (mode === "staff")
    return `After the opening chords, write ${span} on the staff. Match the pitches and where they start.`;
  return `After the opening chords, write only the tune (${span}). Keep the scale. In n(), home is 0. Put two notes on one beat in brackets.`;
}

/** A chord inversion and a passing tone may both put a non-root in the bass. */
export function bassLinePrompt(
  mode: "degrees" | "code" | "staff",
  noteNames: boolean,
  rootsOnly: boolean,
): string {
  if (rootsOnly) return "Listen for the bass at each chord change.";
  if (mode === "degrees") return "Which degrees does the bass play in order?";
  if (mode === "staff") return "Write the bass line on the bass staff. Any octave counts.";
  return noteNames
    ? "Write the bass in note() with note names and octaves. Listen for changes of a half step."
    : "Write the bass in n(). Home is 0. Put two notes in the same bar in brackets. Any octave counts.";
}

/** What a staged trial's open step asks. */
export const STEP_PROMPTS: Readonly<Record<"bass" | "quality" | "rn", string>> = {
  bass: "Step 1 · The bass: the degree under each chord.",
  quality: "Step 2 · The quality of each chord.",
  rn: "Step 3 · The Roman numerals.",
};

/** A bass-line dictation's two steps (Wave 5): root motion first, then the whole line. */
export const LINE_STEP_PROMPTS: Readonly<Record<"bass" | "line", string>> = {
  bass: "Step 1 · The root under each chord.",
  line: "Step 2 · The whole line, passing notes and all.",
};

/** The line after a step check that did not pass yet (never shaming: what is right, and what to do). */
export function stepRetryText(step: "bass" | "quality" | "rn" | "line", marks: readonly boolean[]): string {
  const right = marks.filter(Boolean).length;
  const what =
    step === "bass"
      ? "bass notes"
      : step === "quality"
        ? "qualities"
        : step === "line"
          ? "notes"
          : "numerals";
  return `${right} of ${marks.length} ${what} right so far. Hear it again, change the marked ones, and check again.`;
}

/** A planned set mixes in earlier material without moving the learner down. */
export function mixedLevelText(setLevel: number, trialLevel: number): string | null {
  return trialLevel < setLevel ? `This trial reviews level ${trialLevel}.` : null;
}

/** Calm copy when free practice moves the level (never shaming). */
export function levelMoveText(from: number, to: number): string | null {
  if (to > from) return `Up to level ${to}: a little more to tell apart.`;
  if (to < from) return `Back to level ${to} for a few trials. The ear settles there, then climbs.`;
  return null;
}
