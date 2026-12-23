// From a GradeResult to what the learner sees, redacted to the server's rung (contracts §10.5 through
// `toIssueView`): the answer widgets' per-part marks, the summary line, the catalog copy of each issue (with
// the exercise's own `feedbackText` overrides) and the value a reveal shows. Pure: `bun test`.
import {
  type Diagnostic,
  diagnosticMessage,
  type Exercise,
  type GradeResult,
  type GradeView,
  type HintRung,
  type Trial,
  toIssueView,
} from "@oak/api";
import { signatureOf, spelledPitchClass } from "@oak/theory";
import { formMapOf } from "../answers/form-map.ts";
import { takeProblem } from "../answers/sing.ts";
import type { AnswerFeedback, AnswerSpec, AnswerValue, PartMark } from "../answers/types.ts";
import { STEP_HINT } from "../drills/step-hearing.ts";
import { hitDescription, plainBeats, spellingCue, summaryText, whereText } from "../workbench/feedback.ts";
import { isWaveChoice } from "./ear-after.ts";
import { listeningRetry } from "./listening-retry.ts";
import { revealBlanks } from "./model.ts";

/** Catalog text with the exercise's overrides; the result's own message, then the ID, as fallbacks. */
export function renderer(
  catalog: ((d: Diagnostic, overrides?: Exercise["feedbackText"]) => string) | null,
  result: GradeResult | null,
  ex: Exercise | undefined,
  /** The code form of a toolbox ID (`tb.mini.alt` → `< >`), for locked-tool copy. */
  toolCode?: (id: string) => string | null,
): (d: Diagnostic) => string {
  return (raw) => {
    const d = lockedParams(raw, toolCode);
    if (catalog) {
      try {
        // A grouped ear check places each finding on a 1-based clip number.
        // Follow the displayed order, which can change between sets.
        const part = ex?.kind === "all" && d.where?.slot ? ex.parts[d.where.slot - 1] : undefined;
        const cue = part?.kind === "identify" ? part.feedbackText : undefined;
        const t = catalog(d, cue ? { ...ex?.feedbackText, ...cue } : ex?.feedbackText);
        if (t && t !== d.id) return plainBeats(degreeSigns(t));
      } catch {
        // fall through
      }
    }
    return plainBeats(degreeSigns((result ? diagnosticMessage(result, d) : null) ?? d.id));
  };
}

/**
 * Chromatic degrees as the course prints them (U15.L01 on): `#4` → `♯4`, `b7` → `♭7`. Only an accidental that
 * stands in front of a degree number on its own: a chord name (`Bb7`, `F#7`), a Strudel step (`3#`, `6b`) and
 * code inside backticks keep their spelling.
 */
export function degreeSigns(text: string): string {
  return text
    .split(/(`[^`]*`)/)
    .map((seg) =>
      seg.startsWith("`")
        ? seg
        : seg.replace(
            /(^|[^\w♯♭#])([#b])(?=[1-7](?![\w#]))/g,
            (_m, pre: string, acc: string) => `${pre}${acc === "#" ? "♯" : "♭"}`,
          ),
    )
    .join("");
}

/**
 * The lint reports a locked tool as `{ name, id, at }` while the catalog template reads `{tool}` and `{lesson}`:
 * fill the template's slots from the lint's, so the copy says which tool and which lesson.
 */
export function lockedParams(d: Diagnostic, toolCode?: (id: string) => string | null): Diagnostic {
  if (!d.id.startsWith("code.locked") || d.params.tool !== undefined) return d;
  const id = typeof d.params.id === "string" ? d.params.id : "";
  const name = (id && toolCode?.(id)) || (typeof d.params.name === "string" ? d.params.name : id);
  const lesson = typeof d.params.at === "string" ? d.params.at : "a later lesson";
  return { ...d, params: { ...d.params, tool: name, lesson, alt: "what you have so far" } };
}

/**
 * What a finding is, in words, before the hint ladder gives its fix (rung 2: "the kind, never the answer", contracts
 * §10.5). The default reads the bare code, so a chord with the wrong note at the bottom said only "bass" (Wave 7
 * review: J3.L01's rootless A voicing answered as the B). The keyboard's findings are said as sentences here.
 */
const KIND_WORDS: Readonly<Record<string, string>> = {
  "kb.bass": "The lowest note is not the one this chord stands on.",
  "kb.missing-note": "A note of the chord is missing.",
  "kb.extra-note": "A note that does not belong is in the chord.",
  "kb.wrong-note": "A note is not the one asked for.",
  "kb.octave": "The right note, in another octave.",
  "kb.order": "The right notes, in another order.",
  "kb.voicing": "The notes are right; the shape of the voicing is not the one asked for.",
  "parsons.swap": "Check the order of the blocks.",
  "parsons.distractor": "This block does not belong in the order.",
  "parsons.missing": "There are still blocks to place.",
  "harmony.rn-degree": "Check which scale degree this chord is built on.",
  "harmony.rn-quality": "Right scale degree, but check the chord quality.",
  "harmony.rn-case": "Right scale degree, but check the case (upper case for major, lower for minor).",
  "harmony.rn-inversion": "Right chord, but check which note is in the bass.",
  "harmony.rn-applied": "Right chord notes, but check how it is named in this key.",
  "harmony.rn-target": "Check which chord this applied chord leads to.",
  "harmony.rn": "Check this Roman numeral.",
};

export function describeIssue(d: Diagnostic): string | undefined {
  // The direction belongs to rung 2. A numbered offset would effectively
  // reveal the whole answer, so leave that for post-answer drill feedback.
  if (d.id === "id.wrong" && d.params.degreeShape === "shift" && typeof d.params.degreeShift === "number")
    return `Your line starts too ${d.params.degreeShift > 0 ? "high" : "low"}.`;
  return hitDescription(d.id) ?? KIND_WORDS[d.id as string];
}

export function viewFor(
  result: GradeResult,
  rung: HintRung,
  passed: boolean,
  render: (d: Diagnostic) => string,
): GradeView {
  return toIssueView(result, rung, {
    passed,
    render,
    describe: (d) => describeIssue(d) ?? defaultKind(d),
  });
}

/** content-kit's default description: the code's words and, when given, the direction ("wrong degree (up)"). */
function defaultKind(d: Diagnostic): string {
  const code = (d.id as string).split(".").slice(1).join(".") || (d.id as string);
  const kind = code.replace(/[.-]/g, " ");
  const dir = d.params.dir ?? d.params.shiftLabel;
  return dir === undefined ? kind : `${kind} (${dir})`;
}

/**
 * One calm line: "That's it." / "2 notes differ: bars 2 and 4." / "Code didn't run." A sung or tapped answer
 * that could not be graded is not code: it says what Oak did not hear (the grader's error for no voice, mic
 * bleed or no taps), never "Code didn't run."
 */
/**
 * What a step's answer is, for its wording: code in the editor (notes and bars), an answer picked or typed
 * (`answer`; `questions` when an investigate asks several; `listen` when it answers a sound), or a sung take.
 */
export interface AnswerShape {
  /** `notes`: notes written on a staff, each answer slot a note. */
  /** `tapped` (Wave 5): taps along with a groove; each finding names its own note, so no "Answer n" in front. */
  kind: "code" | "notes" | "answer" | "questions" | "sung" | "tapped" | "order";
  listen?: boolean;
  listeningSkill?: string;
  comparePitch?: boolean;
  compareStepSize?: boolean;
  compareTriad?: boolean;
  compareFifth?: boolean;
  inversionGap?: boolean;
  spellInterval?: boolean;
  homePair?: "up" | "down";
  freePair?: "together" | "separate";
  compareWaves?: boolean;
  compareBrightness?: boolean;
  majorDegree?: "triad" | "five" | "seven" | "syllables";
  echo?: boolean;
  backbeat?: boolean;
  /** An answer of several slots (a numeral or a function per bar): one wrong slot is named, not "this one". */
  slotted?: boolean;
  /**
   * What a slot is called: "bar" for the RN palette, one numeral a bar in a lesson or a checkpoint, whose slots
   * read "bar 1" … (review:journey: the verdict said "Answer 3" under a slot labelled "bar 3"); else "answer".
   */
  slotNoun?: "bar" | "section" | "part" | "note" | "block" | "chord";
}

/** The answer kinds an `all` step checks together and names by part (grading.ts `isAnswerAll`). */
const ANSWER_PARTS = new Set(["identify", "fact", "staff-read", "keyboard"]);

export function shapeOf(ex: Exercise | undefined): AnswerShape {
  if (!ex) return { kind: "code" };
  if (ex.kind === "sing" || (ex.kind === "all" && ex.parts.every((p) => p.kind === "sing")))
    return { kind: "sung" };
  if (ex.kind === "tap")
    return {
      kind: "tapped",
      listen: true,
      echo: ex.mode === "echo",
      backbeat: ex.id === "snap-two-and-four",
    };
  if (ex.kind === "parsons")
    return {
      kind: "order",
      slotNoun: ex.assemble === "bar-seq" ? "bar" : ex.assemble === "chord-seq" ? "chord" : "block",
    };
  if (ex.kind === "run-investigate")
    return ex.questions.length > 1 ? { kind: "questions" } : { kind: "answer" };
  if (ex.kind === "staff-write" && ex.answer.ui === "staff-input" && ex.answer.mode !== "key-signature")
    return { kind: "notes" };
  const code = ["code-modify", "error-hunt", "code-make", "compose-brief", "transcribe-step", "code-fill"];
  if (code.includes(ex.kind) || (ex.kind === "dictation" && ex.byEar)) return { kind: "code" };
  // Several answers checked together (four chords by ear): each part is named ("Part 2 is not right yet").
  if (ex.kind === "all" && ex.parts.length > 1 && ex.parts.every((p) => ANSWER_PARTS.has(p.kind))) {
    const heard = ex.parts.some((p) => "stimulus" in p && p.stimulus !== undefined);
    return { kind: "answer", listen: heard, slotted: true, slotNoun: "part" };
  }
  if (ex.kind === "all") return { kind: "code" };
  // A sound to answer (an ear step, a dictation, cards to play); a question to reason out (a drawn spelling or
  // circle question has a stimulus too, but nothing to hear) reads "Look again".
  const stim = "stimulus" in ex ? ex.stimulus : undefined;
  if (stim?.src === "generator" && stim.family === "fam.pit.compare")
    return { kind: "answer", listen: true, comparePitch: true };
  if (stim?.src === "generator" && stim.family === "fam.pit.steps")
    return { kind: "answer", listen: true, compareStepSize: true };
  if (stim?.src === "generator" && stim.family === "fam.chd.quality-triad" && stim.level === 1)
    return { kind: "answer", listen: true, compareTriad: true };
  if (stim?.src === "generator" && stim.family === "fam.chd.inversion" && stim.level === 1)
    return { kind: "answer", listen: true, inversionGap: true };
  if (
    stim?.src === "generator" &&
    stim.family === "fam.chd.quality-triad" &&
    (stim.level === 3 || stim.level === 4)
  )
    return { kind: "answer", listen: true, compareFifth: true };
  if (stim?.src === "generator" && stim.family === "fam.int.spell")
    return { kind: "answer", listen: false, spellInterval: true };
  if (stim?.src === "generator" && stim.family === "fam.int.in-key" && (stim.level === 1 || stim.level === 2))
    return { kind: "answer", listen: true, homePair: stim.level === 1 ? "up" : "down" };
  if (stim?.src === "generator" && stim.family === "fam.int.in-key")
    return { kind: "answer", listen: true, freePair: stim.level === 5 ? "together" : "separate" };
  if (stim?.src === "generator" && stim.family === "fam.snd.params" && stim.level === 1)
    return { kind: "answer", listen: true, compareBrightness: true };
  if (isWaveChoice(ex)) return { kind: "answer", listen: true, compareWaves: true };
  const spec = "answer" in ex && ex.answer && typeof ex.answer === "object" ? ex.answer : null;
  const ui = spec?.ui;
  if (
    stim?.src === "generator" &&
    stim.family === "fam.deg.fet-major" &&
    spec?.ui === "degree-pad" &&
    (spec.sequenceLen ?? 1) === 1
  ) {
    const pads: Record<string, AnswerShape["majorDegree"]> = {
      "135": "triad",
      "12345": "five",
      "1234567": spec.syllables ? "syllables" : "seven",
    };
    const majorDegree = pads[[...spec.set].sort().join("")];
    if (majorDegree) return { kind: "answer", listen: true, majorDegree };
  }
  if (ex.kind === "dictation" && ex.domain === "melody" && ui === "degree-pad")
    return { kind: "answer", listen: true, slotted: true, slotNoun: "note" };
  const heard =
    ex.kind === "dictation" ||
    stim?.src === "code" ||
    (stim?.src === "generator" && ui !== "text" && ui !== "number");
  const slots = spec && "slots" in spec ? spec.slots : 1;
  // A slot strip defaults to one bar per slot. Authored labels can instead name
  // cadences, beats or phrases, so only number bars when that matches the strip.
  const byBar =
    (spec?.ui === "slot-choice" || spec?.ui === "rn-palette") &&
    (!spec.labels || spec.labels.every((label, i) => label.toLowerCase() === `bar ${i + 1}`));
  // Wave 5: a chart answers bar by bar, a form section by section; their slots are named so ("Bar 10").
  if (ui === "bar-grid") return { kind: "answer", listen: heard, slotted: true, slotNoun: "bar" };
  if (ui === "form") return { kind: "answer", listen: heard, slotted: true, slotNoun: "section" };
  return {
    kind: "answer",
    listen: heard,
    ...(heard && ex.kind === "identify" && ex.skills?.[0] ? { listeningSkill: ex.skills[0].skill } : {}),
    ...(typeof slots === "number" && slots > 1 ? { slotted: true } : {}),
    ...(byBar && typeof slots === "number" && slots > 1 ? { slotNoun: "bar" as const } : {}),
  };
}

/** "answers 2 and 3", "question 1". */
function slotList(noun: string, slots: readonly number[]): string {
  if (slots.length === 1) return `${noun} ${slots[0]}`;
  return `${noun}s ${slots.slice(0, -1).join(", ")} and ${slots[slots.length - 1]}`;
}

/** Before the first correction is released, ask the learner to hear the
 * difference. Only read the two degree numbers from the redacted view. */
function degreeComparison(view: GradeView, kind: NonNullable<AnswerShape["majorDegree"]>): string {
  const prompt = "Play “Yours, then target”.";
  const issue = view.issues.find((i) => i.id === "id.wrong");
  const from = Number(issue?.got);
  const to = Number(issue?.expected);
  if (
    Number.isInteger(from) &&
    Number.isInteger(to) &&
    from >= 1 &&
    from <= 7 &&
    to >= 1 &&
    to <= 7 &&
    from !== to
  ) {
    const distance = Math.abs(to - from);
    const direction = to > from ? "up" : "down";
    const step = Math.min(from, to) === 3 ? "a half step" : "a whole step";
    return `${prompt} Listen for ${distance === 1 ? step : `${distance} scale steps`} ${direction} from your note.`;
  }
  if (kind === "triad")
    return `${prompt} Hum 1, 3, 5 with the chords. Which of those notes matches the second sound?`;
  if (kind === "syllables")
    return `${prompt} Then choose “Hear the way home” and sing along to do. Which syllable did you start on?`;
  if (kind === "seven")
    return `${prompt} Does the second note go up or down? Sing from low 1 or high 1 until you match it.`;
  return `${prompt} Do you hear one step or a larger jump? Count up from home, 1 to 5, and stop on the target.`;
}

/** The answer slots (1-based) the issues point at, in order. */
function wrongSlots(view: GradeView): number[] {
  return [
    ...new Set(
      view.issues
        .filter((i) => i.severity === "error" || i.severity === "warn")
        .map((i) => i.where.slot)
        .filter((s): s is number => s !== undefined),
    ),
  ].sort((a, b) => a - b);
}

// Misses have target slots. Extra taps do not, and a timing warning describes the whole take.
// Both the pad and the step verdict count the same two kinds of unmatched events.
function tapDifferences(issues: readonly { id?: string | undefined }[]) {
  const missed = issues.filter((d) => d.id === "tap.missed").length;
  const extra = issues.filter((d) => d.id === "tap.extra").length;
  const parts: string[] = [];
  if (missed) parts.push(`${missed} missed ${missed === 1 ? "hit" : "hits"}`);
  if (extra) parts.push(`${extra} extra ${extra === 1 ? "tap" : "taps"}`);
  return {
    count: missed + extra,
    text: parts.length ? `${parts.join(" and ")}.` : "Check the timing of your taps.",
  };
}

export function summaryOf(
  view: GradeView,
  result?: Pick<GradeResult, "status" | "diagnostics"> & { dims?: GradeResult["dims"] },
  shape: AnswerShape = { kind: "code" },
): string {
  if (result?.status === "error") {
    const ids = result.diagnostics.map((d) => d.id as string);
    // No voice, too noisy, only short blips: each says why and what to do next.
    const problem = takeProblem(result.diagnostics as { id: string; params?: Record<string, unknown> }[]);
    if (problem && problem.kind !== "clipped") return problem.text;
    if (ids.includes("sing.bleed"))
      return "The microphone picked up the music. Try wired headphones, then sing again.";
    if (ids.some((id) => id.startsWith("sing.")))
      return "Oak couldn't follow your singing. Sing it again, one steady note at a time.";
    if (ids.some((id) => id.startsWith("tap.")))
      return "Oak didn't catch your taps. Start again and wait for the count-in before you tap.";
  }
  // A key signature is not "notes": it says which part of the signature is off, never the answer.
  const ids = (result?.diagnostics ?? []).map((d) => d.id as string);
  if (view.status === "fail" && result) {
    if (shape.spellInterval) {
      if (ids.includes("spell.enharmonic"))
        return "Your pitch is right. Count letters from the starting note, including both ends. Change the letter and keep the same sound.";
      const slip = result.diagnostics.find((d) => d.id === "spell.wrong");
      if (slip) {
        const got = spelledPitchClass(String(slip.params.got));
        if (!got) return "Write one note name. Use # for sharp or b for flat.";
        if (got[0] === String(slip.params.exp)[0])
          return "Your letter is right. Count half steps from the starting note to check whether it needs a sharp or flat.";
      }
      return "Count letters from the starting note, including both ends. Then count half steps to check the sound.";
    }
    const spelling = spellingCue(result.diagnostics);
    if (spelling) return spelling;
  }
  if (view.status === "fail" && shape.kind === "order") {
    const slots = wrongSlots(view);
    const places = slots.length ? slotList(shape.slotNoun ?? "block", slots) : "the unwanted block";
    const steps: string[] = [];
    if (ids.includes("parsons.distractor"))
      steps.push(`Select ${places} and press Backspace to remove ${slots.length > 1 ? "each one" : "it"}.`);
    if (ids.includes("parsons.missing")) steps.push("Select an unused block and press Alt+→ to place it.");
    if (steps.length) return steps.join(" ");
    const where = slots.length ? `Check ${places}.` : "Check how the blocks fit together.";
    return `${where} Select a block and press Alt+↑ or Alt+↓ to move it.`;
  }
  if (view.status === "fail" && ids.some((id) => id.startsWith("keysig."))) {
    if (ids.includes("keysig.type")) return "Check whether this key uses sharps or flats.";
    if (ids.includes("keysig.count")) return "Count the sharps or flats in this key again.";
    if (ids.includes("keysig.order"))
      return "You chose the right signs. Check their order from left to right.";
    return "Not this signature yet.";
  }
  // A fail with nothing itemised (a sung take the grader scored without diagnostics) never reads "0 things to
  // look at": it points at the marks the step already shows.
  if (view.status === "fail" && view.issues.length === 0) {
    const sung = result?.dims?.pitch !== undefined;
    return sung
      ? "Check the marks above each note. Hum the home note, then try again."
      : "Compare your answer with the target. Where do they first differ?";
  }
  // An answer picked or typed is not "notes that differ": it says which answer (or question) to look at again.
  if (view.status === "fail" && shape.kind !== "code" && shape.kind !== "notes") {
    if (shape.kind === "sung") {
      // Notes, not lines: a take-wide finding (the input clipped) is not a note to sing again.
      const n = new Set(
        view.issues.flatMap((i) =>
          i.severity !== "praise" &&
          i.id !== "sing.octave-folded" &&
          i.id !== "sing.unstable" &&
          i.where.slot !== undefined
            ? [i.where.slot]
            : [],
        ),
      ).size;
      if (!n) return "Listen again, then sing the whole pattern.";
      if (n === 1 && result?.dims?.pitch?.n === 1 && result.diagnostics.some((d) => d.params.pitchWords))
        return "Listen once more, then hum the note.";
      return `Sing ${n === 1 ? "the marked note" : `the ${n} marked notes`} again.`;
    }
    if (shape.kind === "tapped") {
      const { count: n, text } = tapDifferences(result?.diagnostics ?? view.issues);
      if (shape.echo)
        return `${text} Listen for the rhythm after the count-in. Wait for your turn to tap it back.`;
      if (!n) return "Not in time yet. Listen, then tap along again.";
      const cue = shape.backbeat
        ? "Say one quietly and tap on two. Say three quietly and tap on four."
        : "Listen, then tap along again.";
      return `Not in time yet. ${text} ${cue}`;
    }
    const slots = wrongSlots(view);
    if (shape.freePair === "separate") {
      const focus =
        slots.length === 1
          ? slots[0] === 1
            ? "Focus on the first note."
            : "Focus on the second note."
          : "Compare the two starting notes first.";
      return `${focus} Try Yours, then target. If you’re still unsure, choose Hear each down to do and hum each line back.`;
    }
    if (shape.freePair === "together") {
      const focus =
        slots.length === 1
          ? slots[0] === 1
            ? "Listen for the lower note."
            : "Listen for the higher note."
          : "Separate the two voices.";
      return `${focus} Choose Hear each down to do. Hum the lower line, then the higher one. Each ends on do. A single note is already there.`;
    }
    if (shape.slotNoun === "note" && slots.length) {
      const first = slots[0] as number;
      const reading = result?.diagnostics.find((d) => d.params.degreeShape)?.params.degreeShape;
      if (reading === "shift")
        return "You kept the pattern of scale steps. Move the whole line to a new starting note.";
      if (reading === "contour")
        return "You followed the tune’s direction at every move. Check the size of each step or leap.";
      if (first === 1) return "Start with the first note. How far is it from home?";
      return first === 2
        ? "Your first note matches. Listen to the next move."
        : `Your first ${first - 1} notes match. Listen to the next move.`;
    }
    const noun = shape.kind === "questions" ? "question" : (shape.slotNoun ?? "answer");
    if (slots.length > 1 || (slots.length === 1 && (shape.kind === "questions" || shape.slotted))) {
      const list = slotList(noun, slots);
      return `${list.charAt(0).toUpperCase()}${list.slice(1)} ${slots.length === 1 ? "is" : "are"} not right yet.`;
    }
    if (shape.compareStepSize) return STEP_HINT;
    if (shape.inversionGap)
      return "Choose Low to high and hum the lowest note. Then play Upper gap. A 3rd means root position. A wider 4th means first inversion.";
    if (shape.compareFifth)
      return "Choose Compare the 5th. Is the second jump smaller, larger or the same? If it matches, listen for a major or minor 3rd above the root.";
    if (shape.compareTriad)
      return "Choose Hear each note. Hum the first two notes from the bottom. Is the gap three half steps (minor) or four (major)?";
    if (shape.homePair === "down")
      return "Choose Hear the steps between. Count the notes down to do, including both ends. That count gives the first degree. For eight notes, start on the higher do (1).";
    if (shape.homePair === "up")
      return "Hum the two notes. Choose Hear the steps between and count every note from do, including both ends. For the higher do, enter 1 again.";
    if (shape.compareBrightness)
      return "Listen to the first note of each bar. Does bar 2 have more high buzz (brighter) or less (darker)?";
    if (shape.majorDegree) return degreeComparison(view, shape.majorDegree);
    if (shape.compareWaves)
      return "Play your wave, then the target. Listen above the low note. Is the sound smooth, hollow, or bright and buzzy?";
    if (shape.comparePitch)
      return "Hum the first note as you listen again. To match the second, does your voice move up, move down or stay still?";
    return shape.listen
      ? (listeningRetry(shape.listeningSkill) ??
          "Listen again. Can you sing or tap what you heard before you choose?")
      : "Check the question again. What would you change about your answer?";
  }
  // A code step whose one finding is about the code, not the notes ("Nothing changed yet. Edit the highlighted
  // part…", a locked tool, an edit outside the region) says that finding in the step's verdict: "1 thing to look
  // at." alone sent the learner hunting for the Workbench's list. The Workbench list says it too, at every rung.
  if (view.status !== "pass" && shape.kind === "code") {
    // A tool that is not open yet comes first (contracts §3.3: an error in a graded step): "8 notes differ" or
    // "Code didn't run" would send the learner to the notes when the fix is to use the tools they have.
    const locked = view.issues.find((i) => (i.id as string | undefined)?.startsWith("code.locked") && i.what);
    if (locked?.what) return locked.what;
  }
  if (view.status === "fail" && shape.kind === "code") {
    const notes = view.counts.missing + view.counts.extra + view.counts.wrong;
    const said = view.issues.filter((i) => i.severity !== "praise" && i.what);
    const only = said.length === 1 && view.issues.length === 1 ? said[0] : null;
    if (notes === 0 && only?.what) return only.what;
  }
  return summaryText(view);
}

/** A place without its track name. */
function withoutTrack(w: GradeView["issues"][number]["where"]): GradeView["issues"][number]["where"] {
  const { track: _track, ...rest } = w;
  return rest;
}

/** Bare generic code suffixes (`id.wrong`, `investigate.wrong`, `harmony.bar`, `grid.bar`, `chart.bar`) hidden once an authored fix is shown. */
const BARE_ISSUE_WHAT = new Set(["wrong", "bar"]);

export function issueLines(
  view: GradeView,
  shape: AnswerShape = { kind: "code" },
): { key: string; where: string; what: string | null; fix: string | null }[] {
  // A passed check says "That's it." once: a praise line ("Exactly right.") would only repeat it. A line
  // with no place in the music (a key signature, a sung take) has no "where" — never "Somewhere in the piece".
  // A sung note names itself ("Note 2: …"), so it carries no "Answer n" in front, and the notes come in order.
  // An answer slot with nothing to say yet (rung 0 hides the words) is already named by the summary.
  const sung = shape.kind === "sung" || shape.kind === "tapped";
  // `chord()` itself locked says it once: a line per chord name it was given would only repeat it.
  const chordLocked = view.issues.some((i) => i.id === "code.locked-tool" && /\bchord\b/.test(i.what ?? ""));
  const issues = view.issues.filter(
    (i) =>
      !(view.status === "pass" && i.severity === "praise") && !(chordLocked && i.id === "code.locked-chord"),
  );
  const ordered = sung ? [...issues].sort((a, b) => (a.where.slot ?? 0) - (b.where.slot ?? 0)) : issues;
  const noun =
    shape.kind === "questions" ? "question" : shape.kind === "notes" ? "note" : (shape.slotNoun ?? "answer");
  const label = noun.charAt(0).toUpperCase() + noun.slice(1);
  const lines = ordered
    .filter(
      (i) =>
        !(
          shape.kind !== "code" &&
          shape.kind !== "notes" &&
          !sung &&
          i.where.slot !== undefined &&
          !i.what &&
          !i.fix
        ),
    )
    // Degree-pad marks already locate each miss. Keep the specific
    // direction or correction, and skip a repeated "wrong" per note.
    .filter((i) => (!shape.majorDegree && shape.slotNoun !== "note") || i.what !== "wrong" || i.fix)
    .map((i, n) => {
      const w = i.where;
      const placed = Object.values(w).some((v) => v !== undefined);
      const slotOnly = w.slot !== undefined && w.bar === undefined;
      const rawWhere = slotOnly
        ? sung
          ? ""
          : `${label} ${w.slot}`
        : placed && !(sung && w.bar === undefined)
          ? // Notes on a staff have one voice, which the grader calls "main": the place is the bar and beat
            // ("main, Bar 1, beat 1" read as a raw label to the learner; Wave 6 review).
            whereText(shape.kind === "notes" ? { where: withoutTrack(w) } : i)
          : "";
      const fix = i.fix ?? null;
      const dropBareWhat = fix !== null && i.what !== undefined && BARE_ISSUE_WHAT.has(i.what);
      const what =
        ((shape.majorDegree || shape.slotNoun === "note") && i.what === "wrong") || dropBareWhat
          ? null
          : (i.what ?? null);
      const where =
        rawWhere && !what && fix?.toLowerCase().startsWith(`${rawWhere.toLowerCase()}:`) ? "" : rawWhere;
      return {
        key: `${n}-${w.bar ?? ""}-${w.slot ?? ""}-${i.id ?? ""}`,
        where,
        what,
        fix,
      };
    });
  return collapseRepeats(lines, shape.kind === "tapped" ? "taps" : "times");
}

/**
 * The same finding said once with how often it happened: 24 taps between the kicks read as one line "(24 taps)",
 * not 24 identical lines. Lines that name their own place (a bar, a note) stay apart.
 */
export function collapseRepeats<L extends { where: string; what: string | null; fix: string | null }>(
  lines: readonly L[],
  noun: string,
): L[] {
  const out: { line: L; n: number }[] = [];
  for (const l of lines) {
    const same = out.find((o) => o.line.where === l.where && o.line.what === l.what && o.line.fix === l.fix);
    if (same && l.where === "") same.n += 1;
    else out.push({ line: l, n: 1 });
  }
  return out.map(({ line, n }) =>
    n > 1 && line.what ? { ...line, what: `${line.what} (${n} ${noun})` } : line,
  );
}

/** Per-part marks: a slot, blank or choice with a finding is wrong; rung 0 may say where (contracts §10.5). */
export function partMarks(result: GradeResult | null, spec: AnswerSpec | null): PartMark[] {
  if (!result || result.status === "ungraded") return [];
  const marks: PartMark[] = [];
  const wrongSlots = new Set<number>();
  const wrongBlanks = new Set<string>();
  for (const d of result.diagnostics) {
    if (d.severity !== "error" && d.severity !== "warn") continue;
    if (d.where?.slot !== undefined) wrongSlots.add(d.where.slot - 1);
    if (d.where?.blank !== undefined) wrongBlanks.add(d.where.blank);
  }
  if (spec?.ui === "blanks") {
    for (const b of spec.blanks)
      marks.push({ part: b.id, ok: !wrongBlanks.has(b.id) && result.status === "pass" });
    return marks;
  }
  for (const s of wrongSlots) marks.push({ part: s, ok: false });
  return marks;
}

/** What a reveal (rung 4) shows next to the learner's answer, when the exercise says it plainly. */
export function revealValue(ex: Exercise, spec: AnswerSpec | null, trial: Trial | null): AnswerValue | null {
  if (!spec) return null;
  const correct =
    ex.kind === "identify"
      ? (trial?.expected ?? ex.correct)
      : ex.kind === "fact" || ex.kind === "staff-read"
        ? ex.correct
        : null;
  switch (spec.ui) {
    case "choice":
      if (ex.kind === "predict" && Array.isArray(ex.correct)) return ex.correct;
      return correct?.choice ?? null;
    case "slot-choice":
    case "same-different":
      return correct?.choice ?? null;
    case "bar-grid":
      return (spec.entry === "rn" ? correct?.rn : correct?.text) ?? null;
    case "scale-builder":
      return correct?.degrees ?? correct?.midi ?? null;
    case "form": {
      if (!correct?.sections) return null;
      if (spec.input !== "map") return correct.sections;
      if (correct.bars && correct.bars.length > 0) return formMapOf(correct.sections, correct.bars);
      if (spec.sectionBars?.length === correct.sections.length) {
        const starts: number[] = [];
        let bar = 1;
        for (const len of spec.sectionBars) {
          starts.push(bar);
          bar += Math.max(1, len);
        }
        return formMapOf(correct.sections, starts);
      }
      return null;
    }
    case "degree-pad":
      // A generated melody is graded as identify but rendered as dictation.
      // Only its own draw can supply the answer, never the example reference.
      if (ex.kind === "dictation" && ex.stimulus.src === "generator" && trial?.family === ex.stimulus.family)
        return trial.expected.degrees ?? null;
      return correct?.degrees ?? null;
    case "quality-pad":
      return correct?.qualities ?? null;
    case "rn-palette":
      return correct?.rn ?? null;
    case "number":
    case "slider":
      if (ex.kind === "predict" && typeof ex.correct === "number") return ex.correct;
      return correct?.number ?? null;
    // Wave 7: an odd-meter bar's grouping (R2.L01–L02) and a Euclidean rhythm's numbers (R3.L01–L03).
    case "grouping":
      return correct?.grouping ?? null;
    case "euclid":
      return correct?.euclid ?? null;
    case "bar-buttons":
      // "Which bar?" (U09.L01 S6, U09.L05 S6, U11.L08 S5): the bar the answer names.
      return typeof correct?.number === "number" ? [correct.number] : null;
    case "text":
      // A several-part answer (a scale spelled letter by letter) is revealed whole, not its first letter.
      return correct?.text && correct.text.length > 0 ? correct.text.join(" ") : null;
    case "keyboard":
      return ex.kind === "keyboard"
        ? (ex.expect.midi ?? ex.expect.sequence ?? null)
        : (correct?.midi ?? null);
    case "order":
      return ex.kind === "parsons" ? (ex.accept.orders?.[0] ?? null) : null;
    case "blanks":
      return revealBlanks(ex);
    case "staff-input":
      if (ex.kind === "staff-write" && ex.expect.e === "key-signature") {
        const sig = signatureOf(ex.expect.key);
        return [...sig.sharps, ...sig.flats].join(" ");
      }
      return ex.kind === "staff-write" && ex.expect.e === "pitches" ? ex.expect.spelled.join(" ") : null;
    default:
      return null;
  }
}

/** The feedback an answer widget shows for the latest result at the current rung. */
export function answerFeedback(o: {
  result: GradeResult | null;
  checking: boolean;
  rung: HintRung;
  spec: AnswerSpec | null;
  reveal: AnswerValue | null;
  message?: string;
}): AnswerFeedback {
  if (o.checking) return { state: "pending" };
  const r = o.result;
  if (o.rung >= 4 && o.reveal !== null)
    return { state: "revealed", correct: o.reveal, marks: partMarks(r, o.spec) };
  if (!r || r.status === "error" || r.status === "ungraded") return { state: "idle" };
  if (r.status === "pass") return { state: "correct" };
  if (o.spec?.ui === "tap")
    return { state: "wrong", message: o.message ?? tapDifferences(r.diagnostics).text };
  if (o.spec?.ui === "order") {
    const play = [...o.spec.blocks, ...o.spec.distractors].every((b) => b.audition);
    return {
      state: "wrong",
      marks: partMarks(r, o.spec),
      message:
        o.message ??
        (play
          ? "Try again. Select a block and press P to hear it."
          : "Try again. Check the sequence from the first block to the last."),
    };
  }
  const miss = o.spec?.ui === "degree-pad" ? r.diagnostics.find((d) => d.params.degreeShape) : null;
  if (miss?.where?.slot) {
    const first = miss.where.slot;
    const shifted = miss.params.degreeShape === "shift";
    // A single starting-point error needs one place to restart. Keep
    // every mark for the side-by-side reveal above, and all grading data.
    return {
      state: "wrong",
      marks: shifted ? [{ part: first - 1, ok: false, note: "Start here" }] : partMarks(r, o.spec),
      message:
        o.message ??
        (first === 1
          ? "Hum home, then the tune’s first note. Count the steps between them."
          : `Hum notes ${first - 1} and ${first} in order before trying the whole line.`),
    };
  }
  return {
    state: "wrong",
    marks: partMarks(r, o.spec),
    ...(o.message !== undefined ? { message: o.message } : {}),
  };
}

/**
 * Parts of an `all` share the step's verdict; a pass marks them all correct. A fail marks the parts the grading
 * placed a finding on (grading.ts `withPartSlots`: several answers checked together) and leaves the others as they
 * are; with no part named (code parts), none is marked.
 */
export function partFeedback(fb: AnswerFeedback, r: GradeResult | null, part: number): AnswerFeedback {
  if (fb.state === "correct" || fb.state === "pending") return fb;
  if (r && r.status === "fail") {
    const off = r.diagnostics.find(
      (d) => (d.severity === "error" || d.severity === "warn") && d.where?.slot === part + 1,
    );
    if (!off || fb.state !== "wrong") return { state: "idle" };
    if (off.id === "kb.octave")
      return { state: "wrong", message: "Right note, different octave. The number changes at each C." };
    if (off.id === "kb.wrong-note")
      return {
        state: "wrong",
        message:
          "The boxed letters are computer shortcuts. Find C just left of two black keys, then count from there.",
      };
    return { state: "wrong" };
  }
  return fb.state === "revealed" ? ({ state: "idle" } as const) : fb;
}
