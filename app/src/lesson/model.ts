// The lesson player's pure rules: which steps show at a target (contracts §9.1, §9.2 item 7), the 15-minute
// split at `wrapAt` (§9.4), where a learner resumes, when Continue is allowed (ux §3.1: graded steps need a
// pass, a reveal or a disputed result; ungraded steps can be skipped), the answer surface of every exercise
// kind (contracts §5.4), the rail, and the Workbench set-up a step asks for. No DOM, no Vite: `bun test`.
import {
  type AllEx,
  type CodeRange,
  drawExerciseParams,
  type Exercise,
  type ExerciseKind,
  type GradeResult,
  type HintLadder,
  type HintRung,
  type InvestigateQ,
  type LessonDef,
  type LessonProgress,
  lessonBudget,
  MODE_DEGREES,
  type ParamValues,
  resolveExerciseParams,
  type StepDef,
  type StepKind,
  type StepState,
  type SwingSpec,
  stripMarkers,
  type TargetMinutes,
} from "@oak/api";
import { hashSeed, lessonPartToPlay, mulberry32, pastLessonWrap } from "@oak/content-kit";
import { barGridStart } from "../answers/bar-grid.ts";
import type { AnswerSpec } from "../answers/types.ts";
import { type GateState, gateAllowsContinue } from "./gate.ts";
import { isSungStep } from "./rules.ts";

export type SplitPart = "A" | "B";

/** Steps shown at a target: optional stretch steps only at 25 minutes (contracts §9.2 item 7). */
export function visibleSteps(def: Pick<LessonDef, "steps">, target: TargetMinutes): StepDef[] {
  return def.steps.filter((s) => target === 25 || !s.optional);
}

/**
 * The part of a split lesson played today: at the 15-minute target a lesson whose scaled content exceeds 10
 * minutes is split at `wrapAt`. Part B is played once part A is stored on the server.
 */
export function splitPartFor(
  def: Pick<LessonDef, "steps" | "wrapAt">,
  target: TargetMinutes,
  progress:
    | (Pick<LessonProgress, "splitPart" | "status"> & Partial<Pick<LessonProgress, "currentStep">>)
    | null,
): SplitPart | null {
  return lessonPartToPlay(
    target === 15 && lessonBudget(def).splitsAt15,
    progress && { ...progress, pastWrap: pastLessonWrap(def, progress.currentStep) },
  );
}

/** Index range `[from, to]` (inclusive) of the steps played in a part. */
export function partRange(
  steps: readonly StepDef[],
  wrapAt: string,
  part: SplitPart | null,
): [number, number] {
  const wrap = steps.findIndex((s) => s.id === wrapAt);
  const last = steps.length - 1;
  if (part === null || wrap < 0) return [0, last];
  return part === "A" ? [0, wrap] : [Math.min(wrap + 1, last), last];
}

/**
 * Where the player opens: an explicit `?step=` wins (a revisit), then the server's current step, then the first
 * step of today's part. The result is clamped to the part.
 */
export function startIndex(
  steps: readonly StepDef[],
  opts: { search?: string | undefined; currentStep?: string | null; range: [number, number] },
): number {
  const [from, to] = opts.range;
  const at = (id: string | null | undefined) => (id ? steps.findIndex((s) => s.id === id) : -1);
  const search = at(opts.search);
  if (search >= 0) return search;
  const current = at(opts.currentStep);
  if (current >= from && current <= to) return current;
  return from;
}

export const globalExerciseId = (ownerId: string, ex: Pick<Exercise, "id">) => `${ownerId}/${ex.id}`;

/** Params of the attempt series (`drawExerciseParams`); `{}` when the exercise declares none. */
export function stepParams(ownerId: string, ex: Exercise, seriesNo: number): ParamValues {
  if (!ex.params && !(ex.kind === "all" && ex.listeningRetakes)) return {};
  return drawExerciseParams(ex, globalExerciseId(ownerId, ex), seriesNo);
}

/** The exercise with its params substituted (prompt, starter, solutions, stimulus, hint text). */
export function withParams<E extends Exercise>(ex: E, params: ParamValues): E {
  return resolveExerciseParams(ex, params);
}

/** Kinds whose answer is the code in the Workbench editor. */
export const EDITOR_KINDS: ReadonlySet<ExerciseKind> = new Set<ExerciseKind>([
  "code-modify",
  "error-hunt",
  "code-make",
  "compose-brief",
  "run-investigate",
]);

/**
 * The starter of an answer written in code that is not a code exercise: a dictation written as code (by ear or
 * from the page) or a staff read back in code (U13.L05 S6: "write the bar in code"). `null` otherwise.
 */
export function codeAnswerStarter(ex: Exercise | undefined): string | null {
  // A generated checkpoint dictation is represented as an identification, with its own code answer.
  // It still needs the score editor's tempo and loop length, just like dictation in the lesson.
  if (
    !ex ||
    (ex.kind !== "dictation" &&
      ex.kind !== "staff-read" &&
      !(ex.kind === "identify" && ex.stimulus.src === "generator"))
  )
    return null;
  const a = ex.answer as { ui?: string; starter?: string } | undefined;
  return a?.ui === "code" ? (a.starter ?? "") : null;
}

/** The step's starter as the editor shows it: clean code and the editable regions (`null` = all editable). */
export interface EditorStart {
  code: string;
  editable: CodeRange[] | null;
}
export function editorStart(ex: Exercise | undefined, example: StepDef["example"]): EditorStart | null {
  if (ex && "code" in ex && typeof ex.code === "object" && ex.code !== null && "starter" in ex.code) {
    const clean = stripMarkers(ex.code.starter);
    return { code: clean.code, editable: clean.editable };
  }
  if (ex?.kind === "transcribe-step") return { code: "", editable: null };
  const coded = codeAnswerStarter(ex);
  if (coded !== null) {
    const clean = stripMarkers(coded);
    return { code: clean.code, editable: clean.editable };
  }
  if (example) return { code: example.code, editable: [] };
  return null;
}

/** What the step plays in the Workbench (listen items and predict code are shown read-only). */
export function showsWorkbench(step: StepDef): boolean {
  const ex = step.exercise;
  if (!ex) return step.example !== undefined;
  if (EDITOR_KINDS.has(ex.kind) || ex.kind === "code-fill" || ex.kind === "transcribe-step") return true;
  if ((ex.kind === "dictation" && ex.byEar) || codeAnswerStarter(ex) !== null) return true;
  if (ex.kind === "listen" || ex.kind === "predict") return true;
  if (ex.kind === "all") return ex.parts.some((p) => EDITOR_KINDS.has(p.kind) || p.kind === "code-fill");
  // Keep the published preview available elsewhere. Showing the code of one
  // card beside the blind comparison would identify the changed version.
  if (step.kind === "compare" && step.example?.preview && comparisonCards(ex)) return false;
  return step.example !== undefined;
}

/**
 * A choice answer whose stimulus is a drawn trial that brings its own options (`params.options`, e.g. Find home's
 * note names in the trial's key, with `optionLabels` and `choiceAudio` when given) shows those options, not the
 * authored ones: the trial's expected answer is one of its own options (contracts §5.4, wave3 integration).
 */
export function withTrialOptions(
  spec: AnswerSpec | null,
  trial: { params: Record<string, unknown>; family?: string } | null,
): AnswerSpec | null {
  // A drawn melody is as long as the trial draws it: the pad takes that many degrees (U03.L10 S2 drew three or
  // four notes and the authored pad took one).
  if (spec?.ui === "degree-pad" && trial) {
    const len = trial.params.sequenceLen;
    const sized =
      typeof len === "number" && Number.isInteger(len) && len > 0 && len !== (spec.sequenceLen ?? 1)
        ? { ...spec, sequenceLen: len }
        : spec;
    // A chromatic pad deliberately mixes scale tones and alterations in one key.
    // The accidentals do not imply a change of mode (U15.L01 / U17.CP).
    return trial.family === "fam.deg.fet-chromatic" ? sized : withTrialMode(sized, trial);
  }
  if (spec?.ui === "bar-buttons" && trial) {
    // A marked bar can ask for its chord instead of its location.
    if (trial.params.ui !== "choice") return barTrialSpec(spec, trial);
    spec = { ui: "choice", options: [] };
  }
  if (spec?.ui !== "choice" || !trial) return spec;
  const own = trial.params.options;
  if (!Array.isArray(own) || own.length === 0 || !own.every((o) => typeof o === "string")) return spec;
  const labels =
    trial.params.optionLabels && typeof trial.params.optionLabels === "object"
      ? (trial.params.optionLabels as Record<string, unknown>)
      : {};
  const audio = new Map<string, string>();
  if (Array.isArray(trial.params.choiceAudio))
    for (const r of trial.params.choiceAudio as { id?: unknown; audio?: unknown }[])
      if (typeof r?.id === "string" && typeof r.audio === "string") audio.set(r.id, r.audio);
  const authored = new Map(spec.options.map((o) => [o.id, o]));
  return {
    ...spec,
    options: (own as string[]).map((id) => {
      const a = authored.get(id);
      const label = typeof labels[id] === "string" ? (labels[id] as string) : (a?.label ?? noteLabel(id));
      const sound = audio.get(id) ?? a?.audio;
      return { id, label, ...(sound !== undefined ? { audio: sound } : {}) };
    }),
  };
}

/**
 * A "which bar" step whose question is a drawn trial (U15.L06 S2, U16.L05 S5, U17.L03 S4): the trial brings its
 * own bars, and "No key change" for a modulation trial, as `params.options` with "Bar n" labels, and its expected
 * answer is one of them (`choice`). The step shows those as a choice, which the answers draw as the same bar
 * timeline, and is graded as the drill grades it. A trial without its own bars keeps the authored buttons.
 */
function barTrialSpec(
  spec: Extract<AnswerSpec, { ui: "bar-buttons" }>,
  trial: { params: Record<string, unknown> },
): AnswerSpec {
  const own = trial.params.options;
  if (!Array.isArray(own) || own.length === 0) return spec;
  if (!own.every((o) => typeof o === "string" && (/^\d+$/.test(o) || o === "none"))) return spec;
  const labels =
    trial.params.optionLabels && typeof trial.params.optionLabels === "object"
      ? (trial.params.optionLabels as Record<string, unknown>)
      : {};
  // The timeline reads left to right: the bars in order, "No key change" after them.
  const ids = [...(own as string[])].sort((a, b) =>
    a === "none" ? 1 : b === "none" ? -1 : Number(a) - Number(b),
  );
  return {
    ui: "choice",
    options: ids.map((id) => ({
      id,
      label:
        typeof labels[id] === "string"
          ? (labels[id] as string)
          : id === "none"
            ? "No key change"
            : `Bar ${id}`,
    })),
  } as AnswerSpec;
}

/** Degrees in pad order, chromatic from home. */
const PAD_ORDER = ["1", "b2", "2", "#2", "b3", "3", "4", "#4", "b5", "5", "#5", "b6", "6", "b7", "7"];

/**
 * A pad authored for one mode while the drawn trial is in another (U10.L04 S6: a minor pad, "a new key each time,
 * often minor", and a major trial whose bass is on 3): the pad also offers the trial's own scale degrees, so every
 * drawn answer can be entered. Nothing is taken away from the authored set. A pad that is a deliberate choice
 * within the trial's own mode (U10.L03 S2 "Do, me or sol?": 1 ♭3 5 over minor trials, U03's three-degree pads) is
 * not a pad for another mode and stays as authored (review:journey: it had grown to all seven degrees).
 */
export function withTrialMode<S extends Extract<AnswerSpec, { ui: "degree-pad" }>>(
  spec: S,
  trial: { params: Record<string, unknown> },
): S {
  const key = trial.params.key as { mode?: unknown } | undefined;
  const mode = typeof key?.mode === "string" ? key.mode : null;
  const own = mode !== null ? (MODE_DEGREES as Record<string, readonly string[]>)[mode] : undefined;
  if (!own || own.every((d) => spec.set.includes(d as never))) return spec;
  // Authored for this very mode (every degree on the pad is one of the trial's own): a chosen subset, kept.
  if (spec.set.every((d) => d === "1" || own.includes(d))) return spec;
  const set = PAD_ORDER.filter((d) => spec.set.includes(d as never) || own.includes(d));
  return { ...spec, set: set as S["set"] };
}

/**
 * The value a chart starts from (U11.CP "bar 1, I7, is filled in"): a bar grid's given bars are printed filled, so
 * the given box shows its chord and the answer sent carries it (review:journey: it showed "given", empty, and the
 * answer went with an empty bar 1). `null` for every other answer.
 */
export function givenStart(ex: Exercise | { kind: string }, spec: AnswerSpec | null): string[] | null {
  if (spec?.ui !== "bar-grid") return null;
  const c = "correct" in ex ? (ex.correct as { rn?: string[]; text?: string[] } | undefined) : undefined;
  return barGridStart(spec, c?.rn ?? c?.text);
}

/** `Bb` → `B♭`, `F#` → `F♯`; anything else as it is. */
function noteLabel(id: string): string {
  const m = /^([A-G])(bb|b|##|#)?$/.exec(id);
  if (!m) return id;
  const acc = { "": "", b: "♭", bb: "𝄫", "#": "♯", "##": "𝄪" }[m[2] ?? ""] ?? "";
  return `${m[1]}${acc}`;
}

/** Authored distractors often follow the intended answer. Draw the display
 * order from the question alone so the IDs still grade and the same digits
 * work after a pause, hint, retry or reload. Keep musical timelines in order. */
function displayOptions<T extends { id: string; label: string }>(prompt: string, options: T[]): T[] {
  const timeline =
    /^(?:(?:bars?|beats?|cards?|takes?|phrases?|sections?)\s+\d+\b|(?:the )?(?:first|second|third|fourth)\b|\d+$)/i;
  if (options.length < 2 || options.every((o) => timeline.test(o.label))) return options;
  const copy = options.slice();
  const random = mulberry32(hashSeed("lesson-choice", prompt, ...options.map((o) => o.id)));
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j] as T, copy[i] as T];
  }
  return copy;
}

/** Some authored comparisons store a copy of one of their cards as the
 * stimulus. That copy is not a target to match. Keep a distinct reference,
 * count-in or home cue, and leave generated trials and play limits alone. */
export function comparisonCards(ex: Exercise, purpose: "reference" | "review" = "reference") {
  if (ex.kind !== "identify" || ex.answer.ui !== "choice" || ex.answer.layout !== "audio-cards") return null;
  const {
    stimulus,
    cue,
    answer: { options },
  } = ex;
  if (
    stimulus.src !== "code" ||
    stimulus.showCode ||
    cue.context !== "none" ||
    cue.click ||
    cue.countInBars ||
    cue.replays !== -1
  )
    return null;
  // An exercise can play an introductory phrase before a choice of two endings.
  // Keep the introduction, then isolate the requested part in the endings when reviewing.
  const review = purpose === "review" && ex.reviewPart;
  if (
    options.length < 2 ||
    (!review && !options.some((o) => o.audio === stimulus.code && o.audioBars === stimulus.bars))
  )
    return null;
  const cards = options.flatMap((o) =>
    o.audio && o.audioBars
      ? [{ id: o.id, label: o.label, stimulus: { ...stimulus, code: o.audio, bars: o.audioBars } }]
      : [],
  );
  return cards.length === options.length ? cards : null;
}

/** The answer surface of one non-code exercise (contracts §5.4), or `null` for editor and listen kinds. */
export function answerSpecOf(ex: Exercise): AnswerSpec | null {
  switch (ex.kind) {
    case "fact":
      return ex.answer.ui === "choice"
        ? { ...ex.answer, options: displayOptions(ex.prompt, ex.answer.options) }
        : ex.answer;
    case "identify":
    case "staff-read":
      return ex.answer;
    case "dictation":
      // A by-ear transcription is written in the Workbench (its answer is the code there).
      return ex.byEar ? null : ex.answer;
    case "keyboard":
    case "staff-write":
      return ex.answer;
    case "tap":
      return { ui: "tap" };
    case "sing":
      return { ui: "mic" };
    case "predict":
      if (ex.mode === "hum")
        return { ui: "hum", bars: ex.bars, ...(ex.humTrack !== undefined ? { track: ex.humTrack } : {}) };
      if (ex.mode === "count") return { ui: "number" };
      return { ui: "choice", options: displayOptions(ex.prompt, ex.choices ?? []) };
    case "parsons":
      return { ui: "order", blocks: ex.blocks, distractors: ex.distractors ?? [], assemble: ex.assemble };
    case "code-fill":
      return { ui: "blanks", starter: ex.code.starter, blanks: ex.blanks };
    default:
      return null;
  }
}

/** The answer surface of one investigate question. */
export function questionSpec(q: InvestigateQ): AnswerSpec {
  if (q.q === "choice") return { ui: "choice", options: displayOptions(q.prompt, q.options) };
  if (q.q === "number") return { ui: "number" };
  return { ui: q.q, target: q.target };
}

/** A part of an `all` step, or the step's exercise itself. */
export function partsOf(ex: Exercise): Exclude<Exercise, AllEx>[] {
  return ex.kind === "all" ? ex.parts : [ex];
}

/** Whether the exercise is checked against an answer at all (listen and plain run steps are not). */
export function isCheckable(ex: Exercise): boolean {
  if (ex.kind === "listen") return false;
  if (ex.kind === "run-investigate") return ex.questions.length > 0;
  return true;
}

/** Whether the hint ladder exists for this exercise (`hints: null` for predict, listen, checkpoint items). */
export function ladderOf(ex: Exercise | undefined): HintLadder | null {
  if (!ex || ex.hints === null) return null;
  if (ex.kind === "predict" || ex.kind === "listen") return null;
  return ex.hints;
}

export interface StepProgress {
  state: StepState | null;
  result: GradeResult | null;
  /** Completed without a graded pass: an ungraded step played or answered, or a disputed grading. */
  done: boolean;
  disputed: boolean;
  /** Wave 5: the step's answer widget cannot be drawn in this app yet (Continue opens; never a pass). */
  unavailable?: boolean;
  /** Already reached a later step, including replays from a previous lesson version. */
  reviewing?: boolean;
}

/** A draw is a new piece of music, never a retry. The server counts answered draws
 * independently of the single graded pass or the number of times Play was pressed. */
export function earProgress(step: StepDef, p: StepProgress) {
  const total = step.earTrials;
  if (!total || p.disputed || p.unavailable || p.done || (p.state?.rung ?? 0) >= 4) return null;
  const { answered, firstCorrect, currentAnswered } = p.state?.earSet ?? {
    answered: 0,
    firstCorrect: 0,
    currentAnswered: false,
  };
  const complete = answered >= total;
  if (p.reviewing && !complete && p.state?.passed) return null;
  return {
    number: answered + (currentAnswered ? 0 : 1),
    total,
    answered,
    firstCorrect,
    complete,
    next: !complete && currentAnswered,
    required: !complete && step.graded === true && !p.reviewing,
  };
}

/**
 * Whether Continue is open on a step (ux §3.1). The Make has its own "Save sketch" instead. U05.L08's `gateCheck`
 * step is the course's one hard gate (contracts §3.1 rule 6): only a gate pass opens it, never a reveal or a
 * report.
 */
export function canContinue(step: StepDef, p: StepProgress, gate: GateState | null = null): boolean {
  if (step.kind === "make") return false;
  if (step.gateCheck === true) return gateAllowsContinue(step, p.result, gate);
  if (!step.graded) return true;
  // Singing never gates anything (contracts §7.6, §8): a sung step can always be left, a graded one too.
  if (isSungStep(step)) return true;
  if (p.disputed || p.unavailable) return true;
  if (earProgress(step, p)?.required) return false;
  if (p.state?.passed || (p.state?.rung ?? 0) >= 4) return true;
  return p.result?.status === "pass";
}

/**
 * Whether a step shows a result the learner can try again after (docs/design/retry.md §2.2): a verdict from this
 * visit, or a predict's outcome (a guess already locked in, here or before a reload) until "Try again" re-opens the
 * guess. A Make's live checklist is not a result (Save completes it), nor is a step without an exercise.
 */
export function resultOnScreen(step: StepDef, p: StepProgress, retried: number): boolean {
  if (step.kind === "make" || !step.exercise) return false;
  if (p.result !== null) return true;
  return step.exercise.kind === "predict" && (p.state?.attempts ?? 0) > 0 && retried === 0;
}

/** "Continue" on an ungraded step the learner did not finish reads "Skip" (it can always be skipped). */
export function continueLabel(step: StepDef, p: StepProgress): "Continue" | "Skip" {
  if (step.exercise && step.graded && isSungStep(step)) return stepDone(step, p) ? "Continue" : "Skip";
  if (step.exercise && step.graded && p.unavailable && !stepDone(step, p)) return "Skip";
  if (!step.exercise || step.graded) return "Continue";
  return stepDone(step, p) ? "Continue" : "Skip";
}

/** Whether a step counts as done on the rail. */
export function stepDone(step: StepDef, p: StepProgress): boolean {
  const ear = earProgress(step, p);
  if (ear && !p.reviewing && !ear.complete) return false;
  if (ear?.complete && !step.graded) return true;
  if (p.done || p.disputed || p.state?.passed) return true;
  if (p.result?.status === "pass") return true;
  return step.graded === true && (p.state?.rung ?? 0) >= 4;
}

export interface RailItem {
  id: string;
  label: string;
  state: "done" | "current" | "todo" | "optional";
  /** A hint was used (a small dot; informational, never shaming). */
  assisted: boolean;
}

export function railOf(
  steps: readonly StepDef[],
  index: number,
  progress: (id: string) => StepProgress,
): RailItem[] {
  return steps.map((s, i) => {
    const p = progress(s.id);
    const state: RailItem["state"] =
      i === index ? "current" : stepDone(s, p) ? "done" : s.optional ? "optional" : "todo";
    return {
      id: s.id,
      label: `${STEP_KIND_LABEL[s.kind]}: ${s.title}`,
      state,
      assisted: (p.state?.rung ?? 0) > 0,
    };
  });
}

export const STEP_KIND_LABEL: Record<StepKind, string> = {
  listen: "Listen",
  predict: "Predict",
  run: "Run",
  investigate: "Investigate",
  see: "See",
  concept: "Concept",
  modify: "Modify",
  parsons: "Order",
  quiz: "Quiz",
  ear: "Ear",
  sing: "Sing",
  tap: "Tap",
  dictate: "Dictate",
  notate: "Notate",
  compare: "Compare",
  make: "Make",
  reflect: "Reflect",
};

/** In a treble listening task a tall band roll can push the whole score below the fold. */
function followScore(step: StepDef): boolean {
  return step.kind === "listen" && step.ui.panels.staff === "treble" && step.ui.panels.roll;
}

/** The music views a step asks for, in reading order. */
export function viewsOf(step: StepDef): ("roll" | "staff" | "keyboard")[] {
  const p = step.ui.panels;
  const out: ("roll" | "staff" | "keyboard")[] = [];
  if (followScore(step)) out.push("staff");
  if (p.roll) out.push("roll");
  if (p.staff && !followScore(step)) out.push("staff");
  if (p.keyboard) out.push("keyboard");
  return out;
}

/**
 * The Workbench tab a step opens on when its roll and staff have to be tabs: Both for a step that shows the roll
 * with the bass clef or the grand staff, or a treble score to follow as the audio plays.
 */
export function initialTabOf(step: StepDef): "both" | undefined {
  const p = step.ui.panels;
  return p.roll && (p.staff === "grand" || p.staff === "bass" || followScore(step)) ? "both" : undefined;
}

/** The scale argument a Band's `{{key}}` takes: `"C4:major"`, `"A4:harmonic:minor"`. */
export function keyArg(key: { tonic: string; mode: string }): string {
  return `${key.tonic}4:${key.mode.trim().replace(/\s+/g, ":")}`;
}

/** Rung after a hint request when the server is not asked (preview): +1 up to 3; reveal is 4. */
export function localRung(rung: HintRung, reveal: boolean): HintRung {
  if (reveal) return 4;
  return Math.min(3, rung + 1) as HintRung;
}

/** Reveal opens after 2 graded attempts (3 for sing and tap), contracts §5.3. */
export function revealNeeds(ex: Exercise | undefined): number {
  return ex && (ex.kind === "sing" || ex.kind === "tap") ? 3 : 2;
}

/** The text a hint rung shows ("auto" reveal renders the solution). */
export function hintText(ladder: HintLadder, rung: HintRung): string | null {
  if (rung < 1) return null;
  const h = ladder[rung - 1];
  if (h === undefined) return null;
  return h === "auto" ? null : h.text;
}

/** The solution the reveal shows for an exercise (`reference.solutions[0]`, or the rung-4 patch). */
export function revealCode(ex: Exercise): string | null {
  const four = ex.hints?.[3];
  if (four && four !== "auto" && four.patch) return four.patch;
  if ("reference" in ex && ex.reference && "solutions" in ex.reference)
    return ex.reference.solutions[0] ?? null;
  if (ex.kind === "transcribe-step" && ex.grading.mode === "auto")
    return ex.grading.reference.solutions[0] ?? null;
  return null;
}

/** The revealed blanks map for a `code-fill` exercise, from its first passing test with `blanks`. */
export function revealBlanks(ex: Exercise): Record<string, string> | null {
  if (ex.kind !== "code-fill") return null;
  const pass = ex.tests.find(
    (t) => t.expect === "pass" && "blanks" in t.response && t.response.blanks !== undefined,
  );
  if (!pass || !("blanks" in pass.response) || !pass.response.blanks) return null;
  const src = pass.response.blanks;
  return Object.fromEntries(ex.blanks.map((b) => [b.id, src[b.id] ?? ""]));
}

/** Resolve a static staff's declared swing: explicit prop, else the step's exercise or lesson env. */
export function codeMusicSwing(
  swing: SwingSpec | null | undefined,
  host:
    | {
        exercise?: { swing?: SwingSpec | undefined } | undefined;
        env?: { swing?: SwingSpec | undefined } | undefined;
      }
    | null
    | undefined,
): SwingSpec | null {
  return swing !== undefined ? swing : (host?.exercise?.swing ?? host?.env?.swing ?? null);
}

/**
 * Derives the target track(s) to scope and focus on "The target, on the roll":
 * 1. `ex.matcher.tracks`,
 * 2. singular `ex.matcher.track` (e.g. `controls` matcher on U09.L04 S4),
 * 3. track names in `ex.matcher.rules` (`rule.track`, `rule.melody`, `rule.tracks` — U07.L04 S4, R1.L03 S4–S5),
 * 4. track label(s) of lines containing editable `⟪...⟫` markers in `ex.code.starter`.
 */
export function targetRollTracks(ex: Exercise): readonly string[] | undefined {
  const found: string[] = [];
  const add = (name: unknown) => {
    if (typeof name === "string" && name.length > 0 && !found.includes(name)) found.push(name);
  };
  if ("matcher" in ex && ex.matcher && typeof ex.matcher === "object") {
    const m = ex.matcher as Record<string, unknown>;
    if (Array.isArray(m.tracks)) {
      for (const t of m.tracks) add(t);
    }
    add(m.track);
    if (found.length === 0 && Array.isArray(m.rules)) {
      for (const rule of m.rules) {
        if (!rule || typeof rule !== "object") continue;
        const r = rule as Record<string, unknown>;
        add(r.track);
        add(r.melody);
        if (Array.isArray(r.tracks)) {
          for (const t of r.tracks) add(t);
        }
      }
    }
  }
  if (
    found.length === 0 &&
    "code" in ex &&
    ex.code &&
    typeof ex.code === "object" &&
    "starter" in ex.code &&
    typeof ex.code.starter === "string"
  ) {
    for (const line of ex.code.starter.split("\n")) {
      if (!line.includes("⟪")) continue;
      const match = /^\s*([A-Za-z_][\w.-]*)\s*:/.exec(line);
      if (match?.[1]) add(match[1]);
    }
  }
  return found.length > 0 ? found : undefined;
}
