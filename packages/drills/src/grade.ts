// Trial grading: identification answers (choice, degree pad, quality pad, RN palette, number, text,
// keyboard, staff), code answers (mini-notation and `note`/`n` strings, parsed by the same pattern model
// the generators print), taps (`gradeTaps`) and sung notes (`gradeSung`) from @oak/pitch.
import type {
  Answer,
  Degree,
  Diagnostic,
  FamilyDef,
  KeySpec,
  LearnerProfile,
  LevelParams,
  MeterId,
  SingMode,
  SingTolerance,
  TapTolerance,
  Trial,
  TrialResult,
} from "@oak/content-kit";
import { degreeSequenceCredit, rat } from "@oak/content-kit";
import type { SungTarget, TapResult } from "@oak/pitch";
import {
  barPosition,
  euclid,
  METERS,
  parseChordWithBass,
  parseRN,
  rnToChord,
  spelledPitchClass,
} from "@oak/theory";
import { degreeSemis, parsePc, spellMidi } from "./kernel.ts";
import { parseMiniCode } from "./mini.ts";
import { pitch } from "./pitch-seam.ts";
import type { TrialResponse } from "./types.ts";

/** The pad shows the matches the grader actually used, on the clock the learner heard. */
interface TapStats {
  key?: string;
  matched: number;
  total: number;
  extra: number;
  meanOffsetMs: number | null;
  /** Only present when some taps and targets both went unmatched. */
  spacing?: TapResult["spacing"];
  /** Whole take shifted with consistent spacing, even when the matcher paired adjacent hits. */
  startShift?: "early" | "late";
}

/** Trial feedback. The wire record stores the raw taps and the sung accuracy. */
export interface DrillTrialResult extends TrialResult {
  /** Mean |cents| of the graded sung notes; `null` when nothing was sung. */
  centsError?: number | null;
  /** One entry per tap lane, in trial order (one on a single pad). */
  tapStats?: TapStats[];
  /** The response was skipped (`Shift+S`): no evidence, no penalty. */
  skipped?: boolean;
}

const wrong = (exp: string, got: string, extra: Record<string, string | number> = {}): Diagnostic => ({
  id: "id.wrong",
  severity: "error",
  dim: "choice",
  params: { exp, got, ...extra },
});

/** Text normalization for typed answers: note names, chord symbols, intervals, keys, Roman numerals. */
export function normalizeAnswerText(text: string): string {
  return (
    text
      .trim()
      .replace(/♯/g, "#")
      .replace(/♭/g, "b")
      .replace(/𝄫/g, "bb")
      .replace(/𝄪/g, "##")
      .replace(/°/g, "o")
      .replace(/ø/g, "ø")
      // The half-diminished sign as some fonts and keyboards give it (∅, Ø).
      .replace(/[∅Ø]/g, "ø")
      // Figures as Oak prints them (V⁶, I⁶₄, V⁷): the same numbers written on the line.
      .replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹₀₁₂₃₄₅₆₇₈₉]/g, (c) => String("⁰¹²³⁴⁵⁶⁷⁸⁹₀₁₂₃₄₅₆₇₈₉".indexOf(c) % 10))
      .replace(/\s+/g, " ")
  );
}
/** Normalizes uppercase flat letters after a note letter (`EB` → `Eb`, `BB` → `Bb`, `EB4` → `Eb4`, `BBm` → `Bbm`) while preserving bare `B` and English words. */
const normalizeUpperNoteFlat = (s: string): string =>
  s.replace(
    /^([A-Ga-g])(B{1,2})(?=$|\s|-?\d|m(?:aj|in|Maj)?(?=$|\s|\d|[b#^+-])|M(?:\d|aj)|(?:dim|aug|sus|add)(?=$|\s|\d)|o(?=$|\s|\d)|[ø^∆+/]|-(?=$|\s|\d|\^))/,
    (_, l: string, f: string) => `${l}${f.toLowerCase()}`,
  );

/** Roman numeral tokens (e.g. I, iv, viio, bVI, V7): case carries chord quality and stays strict. */
const ROMAN_NUMERAL_RE = /^(?:[#b])?(?:iii|ii|iv|i|vii|vi|v)(?:[oø]|7|6|64|65|43|42)?$/i;
const CADENCE_ACRONYMS = new Set(["PAC", "IAC", "HC", "DC", "PC"]);

/** Whether a normalized fact-card answer is a plain English word/phrase or cadence acronym whose case is free. */
function isCaseFreeFact(a: string): boolean {
  if (a.startsWith(".") || /[()]/.test(a)) return false;
  if (ROMAN_NUMERAL_RE.test(a)) return false;
  if (CADENCE_ACRONYMS.has(a)) return true;
  if (/^[A-G](?:#{1,2}|b{1,2})?$/.test(a)) return false;
  if (/^[A-G]/.test(a) && parseChordWithBass(a) !== null) return false;
  if (a.includes(" ")) return true;
  return /^[a-z]{2,}(?:-[a-z]+)*$/i.test(a);
}

/** Note-name answers ignore the case of the letter: "eb", "Eb" and "E♭" are the same answer. */
function sameText(expected: string, got: string, kind: string | undefined): boolean {
  const a = normalizeAnswerText(expected);
  const b = normalizeAnswerText(got);
  if (a === b) return true;
  if (kind === "free") return a.replace(/\s+/g, "").toLowerCase() === b.replace(/\s+/g, "").toLowerCase();
  // Spelled-out names can start with a capital. Keep quality letters and Strudel strings case sensitive.
  if (kind === "interval" && /^[a-z]{3}/i.test(a)) return a.toLowerCase() === b.toLowerCase();
  if (kind === "fact") {
    if (ROMAN_NUMERAL_RE.test(a)) return false;
    if (isCaseFreeFact(a)) return a.toLowerCase() === b.toLowerCase();
  }
  // Only a note letter's case is free: "m3" and "M3" (minor and major 3rd) stay different answers.
  if (
    (kind === "note" || kind === "fact" || kind === "key" || kind === "lead-sheet") &&
    /^[a-g]/i.test(a) &&
    /^[a-g]/i.test(b)
  ) {
    const cap = (s: string): string => {
      const f = normalizeUpperNoteFlat(s);
      return f.length > 0 ? f[0]?.toUpperCase() + f.slice(1) : f;
    };
    return (
      cap(a).replace(/ (major|minor)$/i, (m) => m.toLowerCase()) ===
      cap(b).replace(/ (major|minor)$/i, (m) => m.toLowerCase())
    );
  }
  if (kind === "chord") {
    const capRoot = (s: string): string =>
      s
        .replace(
          /^([a-gA-G])(B{1,2})?/,
          (_, c: string, f?: string) => `${c.toUpperCase()}${f ? f.toLowerCase() : ""}`,
        )
        .replace(
          /\/([a-gA-G])(B{1,2})?(?=[^/]*$)/,
          (_, c: string, f?: string) => `/${c.toUpperCase()}${f ? f.toLowerCase() : ""}`,
        );
    const ca = parseChordWithBass(capRoot(a));
    const cb = parseChordWithBass(capRoot(b));
    if (ca && cb) return ca.root === cb.root && ca.quality === cb.quality && ca.bass === cb.bass;
  }
  if (kind === "pc") {
    try {
      return parsePc(normalizeUpperNoteFlat(a)).pc === parsePc(normalizeUpperNoteFlat(b)).pc;
    } catch {
      return false;
    }
  }
  return false;
}

/**
 * Two Roman numerals name the same chord in `key`: compared as (degree, alteration, quality, inversion) and the
 * applied target's root, never as strings (contracts §6.6, wave4.md §10 item 11), the same way the grader's
 * `sameRn` and the drills runner's step checks (`romanParts`) read them. "vii°" and "viio", "V6/5" and "V65"
 * are one answer; "II" is not "ii". Without a key, or when either side does not parse, the normalized texts
 * are compared.
 */
export function sameRnAnswer(expected: string, got: string, key: KeySpec | null): boolean {
  const same = normalizeAnswerText(expected) === normalizeAnswerText(got);
  if (!key) return same;
  const a = parseRN(normalizeAnswerText(expected), key);
  const b = parseRN(normalizeAnswerText(got), key);
  if (!a || !b) return same;
  if (a.degree !== b.degree || a.alt !== b.alt || a.quality !== b.quality || a.inversion !== b.inversion)
    return false;
  if (!a.of !== !b.of) return false;
  return !a.of || !b.of || rnToChord(a.of, key).rootPc === rnToChord(b.of, key).rootPc;
}
const keyParam = (v: unknown): KeySpec | null =>
  v &&
  typeof v === "object" &&
  typeof (v as KeySpec).tonic === "string" &&
  typeof (v as KeySpec).mode === "string"
    ? (v as KeySpec)
    : null;

/**
 * A sequence typed into one box ("F C G D A E B", "G, A, B"): split on spaces and commas when the key
 * expects several items and the response is a single string.
 */
export function splitTyped(
  expected: readonly string[] | undefined,
  got: readonly string[] | undefined,
): string[] | undefined {
  if (!expected || !got || expected.length < 2 || got.length !== 1) return got ? [...got] : undefined;
  return (got[0] as string)
    .trim()
    .split(/[\s,]+/)
    .filter((t) => t.length > 0);
}

function positional<T>(
  expected: readonly T[],
  got: readonly T[] | undefined,
  same: (a: T, b: T, index: number) => boolean,
): { credit: number; firstMiss: number } {
  if (!got || expected.length === 0) return { credit: 0, firstMiss: 0 };
  let hits = 0;
  let firstMiss = -1;
  expected.forEach((e, i) => {
    const g = got[i];
    if (g !== undefined && same(e, g, i)) hits++;
    else if (firstMiss < 0) firstMiss = i;
  });
  // Extra answers beyond the expected length cost like misses.
  const denom = Math.max(expected.length, got.length);
  if (firstMiss < 0 && got.length > expected.length) firstMiss = expected.length;
  return { credit: hits / denom, firstMiss };
}

/** Whether two Euclidean answers `[k, n]` / `[k, n, r]` make the same onsets (Strudel's `(k,n,r)`). */
export function sameEuclid(a: readonly number[], b: readonly number[] | undefined): boolean {
  if (!b || a.length < 2 || b.length < 2) return false;
  try {
    const x = euclid(a[0] as number, a[1] as number, a[2] ?? 0);
    const y = euclid(b[0] as number, b[1] as number, b[2] ?? 0);
    return x.length === y.length && x.every((v, i) => v === y[i]);
  } catch {
    return false;
  }
}

/**
 * A listening observation on a completed degree-pad dictation. Use scale
 * positions, not semitone distances. The pad doesn't specify octaves, so
 * with a wrapped, chromatic or ambiguous line say only which slots differ.
 * The observation never changes positional credit or a confusion pair.
 */
export function degreeLineReading(trial: Trial<Answer>, given: readonly Degree[] | undefined) {
  const want = trial.expected.degrees;
  const steps = trial.params.steps;
  if (
    trial.family !== "fam.mel.dictation" ||
    !want ||
    !given ||
    want.length < 3 ||
    given.length !== want.length ||
    !Array.isArray(steps) ||
    steps.length !== want.length ||
    !want.every((d, i) => /^[1-7]$/.test(d) && steps[i] === Number(d) - 1) ||
    !given.every((d) => /^[1-7]$/.test(d))
  )
    return null;
  const offsets = given.map((d, i) => Number(d) - Number(want[i]));
  const shift = offsets[0];
  if (shift === undefined || offsets.every((x) => x === 0)) return null;
  let sameContour = true;
  for (let i = 1; i < want.length; i++) {
    const expectedMove = degreeSemis(want[i] as Degree) - degreeSemis(want[i - 1] as Degree);
    const givenMove = degreeSemis(given[i] as Degree) - degreeSemis(given[i - 1] as Degree);
    // At a tritone or beyond, nearest-octave playback can move the other way.
    if (Math.abs(expectedMove) >= 6 || Math.abs(givenMove) >= 6) return null;
    if (Math.sign(expectedMove) !== Math.sign(givenMove)) sameContour = false;
  }
  if (shift && offsets.every((x) => x === shift)) return { degreeShape: "shift", degreeShift: shift };
  return { degreeShape: sameContour ? "contour" : "different" };
}

/**
 * Grades an identification answer against `expected`. Every field present in `expected` is graded; the
 * credit is the mean over fields. Sequences earn positional partial credit; a single choice is all or nothing.
 */
export function gradeAnswer(
  trial: Trial<Answer>,
  response: TrialResponse,
  def?: Pick<FamilyDef, "confusionTips">,
): DrillTrialResult {
  const base = { rtMs: response.rtMs, replays: response.replays };
  if (response.skipped) return { ...base, credit: 0, correct: false, diagnostics: [], skipped: true };
  const exp = trial.expected;
  const got = response.answer ?? {};
  const textKind = typeof trial.params.textKind === "string" ? trial.params.textKind : undefined;
  const scores: number[] = [];
  const diagnostics: Diagnostic[] = [];
  let confusion: [string, string] | undefined;
  const note = (e: string, g: string): void => {
    confusion ??= [e, g];
    diagnostics.push(wrong(e, g));
  };
  if (exp.choice) {
    const e = [...exp.choice].sort();
    // A grouping trial answered on the grouping widget (wave7.md §11): `[2, 2, 3]` is the choice "2+2+3".
    const fromGrouping =
      got.choice === undefined && got.grouping !== undefined && Array.isArray(trial.params.grouping)
        ? [got.grouping.join("+")]
        : undefined;
    const g = [...(got.choice ?? fromGrouping ?? [])].sort();
    const ok = e.length === g.length && e.every((x, i) => x === g[i]);
    scores.push(ok ? 1 : 0);
    if (!ok) {
      // The history stores one pair across levels. A “2” in 12/8 is the
      // last third of beat one, while on the early grid it means beat two.
      // An early bass on c3 is the & of 2 in eighths and the a of 1 in sixteenths.
      const prefix =
        trial.params.ui === "grid" && trial.params.meter === "12/8"
          ? "12/8:"
          : trial.family === "fam.rhy.groove-lock" && trial.params.ui === "click-cell"
            ? `${String(trial.params.stepsPerBar)}:`
            : "";
      note(prefix + e.join("+"), g.length ? prefix + g.join("+") : "—");
    }
  }
  const seq = <T extends string | number>(
    field: string,
    e: readonly T[] | undefined,
    g: readonly T[] | undefined,
    same: (a: T, b: T, index: number) => boolean = (a, b) => a === b,
  ): void => {
    if (!e) return;
    const r = positional(e, g, same);
    scores.push(field === "degrees" ? degreeSequenceCredit(trial, e.length, r.credit) : r.credit);
    if (r.credit < 1) {
      const i = Math.max(0, r.firstMiss);
      const target = e[i];
      const given = g?.[i];
      // Only a substitution is a confusion. A missing or extra note still costs
      // credit, but it does not form a pair to practise or send to the tutor.
      if (target !== undefined && given !== undefined) confusion ??= [String(target), String(given)];
      diagnostics.push({
        ...wrong(String(target ?? "—"), String(given ?? "—"), {
          field,
          ...(field === "degrees" ? degreeLineReading(trial, got.degrees) : null),
          expectedCount: e.length,
          givenCount: g?.length ?? 0,
        }),
        where: { slot: i + 1 },
      });
    }
  };
  seq("degrees", exp.degrees, got.degrees);
  seq("qualities", exp.qualities, got.qualities);
  const rnKey = keyParam(trial.params.key);
  seq("rn", exp.rn, got.rn, (a, b) => sameRnAnswer(a, b, rnKey));
  const typed = splitTyped(exp.text, got.text);
  const stripCircleWord = (t: string): string =>
    trial.family === "fam.key.circle" && textKind === "note"
      ? t.trim().replace(/(?:\s+(?:major|minor|key))+$/i, "")
      : t;
  const pitchClassOnly =
    textKind === "note" && exp.text !== undefined && exp.text.every((e) => !/\d$/.test(e.trim()));
  const text = typed?.map((t) => {
    const cleaned = stripCircleWord(t);
    return pitchClassOnly ? (spelledPitchClass(cleaned) ?? cleaned) : cleaned;
  });
  seq("text", exp.text, text, (a, b, i) =>
    sameText(a, b, textKind === "lead-sheet" ? (i === 0 ? "chord" : "note") : textKind),
  );
  if (exp.midi) {
    const pcOnly = trial.params.pcOnly === true;
    seq("midi", exp.midi, got.midi, (a, b) => (pcOnly ? (((a - b) % 12) + 12) % 12 === 0 : a === b));
  }
  if (exp.grouping) {
    // The sequence of group sizes; a rotation is another grouping (2+2+3 is not 3+2+2).
    const g = got.grouping ?? [];
    const ok = g.length === exp.grouping.length && g.every((x, i) => x === exp.grouping?.[i]);
    scores.push(ok ? 1 : 0);
    if (!ok) note(exp.grouping.join("+"), g.join("+") || "—");
  }
  if (exp.euclid) {
    // By the onsets the numbers make: two spellings of one rhythm are one answer ((3,8) and (3,8,0)).
    const ok = sameEuclid(exp.euclid, got.euclid);
    scores.push(ok ? 1 : 0);
    if (!ok) note(`(${exp.euclid.join(",")})`, got.euclid ? `(${got.euclid.join(",")})` : "—");
  }
  if (exp.number !== undefined) {
    const ok = got.number === exp.number;
    scores.push(ok ? 1 : 0);
    if (!ok) note(String(exp.number), String(got.number ?? "—"));
  }
  if (exp.stages) {
    for (const [stage, e] of Object.entries(exp.stages)) {
      const g = got.stages?.[stage as keyof typeof exp.stages];
      seq(stage, e as string[], g as string[] | undefined, (a, b) =>
        stage === "rn" ? sameRnAnswer(a, b, rnKey) : normalizeAnswerText(a) === normalizeAnswerText(b),
      );
    }
  }
  const credit = scores.length === 0 ? 0 : scores.reduce((s, x) => s + x, 0) / scores.length;
  if (confusion && def?.confusionTips) {
    const tip = def.confusionTips[`${confusion[0]}|${confusion[1]}`];
    if (tip)
      diagnostics.push({
        id: "id.confusion",
        severity: "info",
        params: { a: confusion[0], b: confusion[1], n: 1, tip },
      });
  }
  return {
    ...base,
    credit,
    correct: credit >= 0.999,
    diagnostics,
    ...(confusion ? { confusion } : {}),
  };
}

// --- taps ---------------------------------------------------------------------------------------

function tapStats(result: TapResult, taps: readonly number[], targets: readonly number[]): TapStats {
  // gradeTaps returns indices into sorted inputs, even after allowing for a
  // common offset. Keep the original times here so the words match the marks.
  const played = [...taps].sort((a, b) => a - b);
  const expected = [...targets].sort((a, b) => a - b);
  const matched = result.pairs.length;
  const sum = result.pairs.reduce((n, [i, j]) => n + ((played[j] as number) - (expected[i] as number)), 0);
  let startShift: TapStats["startShift"];
  if (!result.pass && matched < expected.length && played.length === expected.length && played.length >= 3) {
    // Give a direction only if every attack is on the same side by at least
    // 60 ms and the entire spread is small enough to rule out a change of pace.
    const offsets = played.map((t, i) => (t - (expected[i] as number)) * 1000);
    const min = Math.min(...offsets);
    const max = Math.max(...offsets);
    if (max - min <= 45) startShift = min >= 60 ? "late" : max <= -60 ? "early" : undefined;
  }
  return {
    matched,
    total: expected.length,
    extra: result.extra.length,
    meanOffsetMs: matched ? (sum * 1000) / matched : null,
    ...(result.spacing ? { spacing: result.spacing } : {}),
    ...(startShift ? { startShift } : {}),
  };
}

/**
 * Tap trials store `params.tapTargets`: seconds from the start of the response window (for an echo, the
 * bar after the stimulus; for tap-along, the stimulus itself). `response.taps` are on the same clock,
 * already minus the calibrated latency.
 */
export function gradeTapTrial(
  trial: Trial<Answer>,
  response: TrialResponse,
  profile: LearnerProfile,
): DrillTrialResult {
  const base = { rtMs: response.rtMs, replays: response.replays };
  if (response.skipped) return { ...base, credit: 0, correct: false, diagnostics: [], skipped: true };
  const targets = (trial.params.tapTargets as number[] | undefined) ?? [];
  const levels = typeof trial.params.levels === "number" ? trial.params.levels : trial.level;
  let minIoi = Number.POSITIVE_INFINITY;
  for (let i = 1; i < targets.length; i++)
    minIoi = Math.min(minIoi, (targets[i] as number) - (targets[i - 1] as number));
  const minIoiMs = Number.isFinite(minIoi) ? minIoi * 1000 : 500;
  const tol: TapTolerance = {
    windowMs: pitch.tapWindowMs(minIoiMs, trial.level, levels, profile),
    tempo: "locked",
    forgiveOffset: trial.level <= 2,
    passF1: 0.9,
    passTiming: 0.5,
  };
  // Two hands (`params.tapLanes`, `response.lanes`): @oak/pitch `gradeLaneTaps`, which forgives only the offset both
  // hands share and passes when both lanes pass (build-audio: grading each lane alone forgives a lane that leans).
  const lanes = tapLanesOfTrial(trial);
  if (lanes && response.lanes) {
    const all = lanes.flatMap((l) => l.targets).sort((a, b) => a - b);
    let ioi = Number.POSITIVE_INFINITY;
    for (let i = 1; i < all.length; i++)
      if ((all[i] as number) - (all[i - 1] as number) > 1e-6)
        ioi = Math.min(ioi, (all[i] as number) - (all[i - 1] as number));
    const laneTol: TapTolerance = {
      ...tol,
      windowMs: pitch.tapWindowMs(Number.isFinite(ioi) ? ioi * 1000 : 500, trial.level, levels, profile),
    };
    const hands = response.lanes;
    const r = pitch.gradeLaneTaps(hands, lanes, laneTol, profile, { level: trial.level, levels });
    return {
      ...base,
      credit: r.score,
      correct: r.pass,
      diagnostics: r.diagnostics,
      tapStats: r.lanes.map((lane, i) => ({
        ...tapStats(lane, hands[i] ?? [], lanes[i]?.targets ?? []),
        key: lane.key,
      })),
    };
  }
  const taps = response.taps ?? [];
  const res = pitch.gradeTaps(taps, targets, tol, profile, { level: trial.level, levels });
  return {
    ...base,
    credit: res.score,
    correct: res.pass,
    diagnostics: res.diagnostics,
    tapStats: [tapStats(res, taps, targets)],
  };
}

/** The two lanes a two-hand tap trial asks for (`params.tapLanes`: label, key, targets in seconds), or null. */
export function tapLanesOfTrial(
  trial: Trial<Answer>,
): { label: string; key: string; targets: number[] }[] | null {
  const own = trial.params.tapLanes;
  if (!Array.isArray(own) || own.length !== 2) return null;
  const lanes = own.map((l, i) => {
    const lane = l as { label?: unknown; key?: unknown; targets?: unknown };
    return {
      label: String(lane.label ?? `Lane ${i + 1}`),
      key: String(lane.key ?? (i === 0 ? "f" : "j")).toUpperCase(),
      targets: Array.isArray(lane.targets)
        ? (lane.targets as unknown[]).filter((t): t is number => typeof t === "number")
        : [],
    };
  });
  return lanes.every((l) => l.targets.length > 0) ? lanes : null;
}

// --- singing ------------------------------------------------------------------------------------

/**
 * Sung trials store `params.singTargets` (MIDI already inside the comfort range, on/off in seconds from
 * the start of the response window) and `params.singMode`.
 */
export function gradeSungTrial(
  trial: Trial<Answer>,
  response: TrialResponse,
  profile: LearnerProfile,
  targetsKey = "singTargets",
  modeKey = "singMode",
): DrillTrialResult {
  const base = { rtMs: response.rtMs, replays: response.replays };
  if (response.skipped)
    return { ...base, credit: 0, correct: false, diagnostics: [], skipped: true, centsError: null };
  const targets = (trial.params[targetsKey] as SungTarget[] | undefined) ?? [];
  const mode = (trial.params[modeKey] as SingMode | undefined) ?? "pitch";
  const tol: SingTolerance = {
    cents: "learner",
    octave: targets.length > 1 ? "global" : "per-note",
    driftCompCents: 30,
    minCoverage: 0.4,
    passHitRate: 0.8,
  };
  const res = pitch.gradeSung(response.frames ?? [], targets, tol, mode, profile);
  const graded = res.notes.filter((n) => n.cents !== null).map((n) => Math.abs(n.cents as number));
  const centsError = graded.length === 0 ? null : graded.reduce((s, x) => s + x, 0) / graded.length;
  return { ...base, credit: res.score, correct: res.pass, diagnostics: res.diagnostics, centsError };
}

// --- code answers -------------------------------------------------------------------------------

/**
 * A code answer: use the events played by Strudel (the mini reader for generated staff text) and compare onsets
 * (and pitches, when the trial has them) are compared with the expected events of `params.answerTrack`.
 * `answer.midi` is accepted too: the app may evaluate the code with the grader and send the pitches.
 *
 * With `params.gradeDurations` (reading from the staff, "Read it") the length of every note that is right in time
 * and pitch counts too, as the grader's `melody` matcher with `durations` does: the credit becomes
 * `onsets × (0.5 + 0.5 × lengths right)` and each wrong length reads `rhythm.duration`. A held note (`c4@2`,
 * `c4 _`) and the same note followed by a rest (`c4 ~`) are then different answers (U01.L05). Lengths are compared
 * on the onsets' grid (1/960 of a bar).
 */
export function gradeCodeTrial(trial: Trial<Answer>, response: TrialResponse): DrillTrialResult {
  const base = { rtMs: response.rtMs, replays: response.replays };
  if (response.skipped) return { ...base, credit: 0, correct: false, diagnostics: [], skipped: true };
  const track = (trial.params.answerTrack as string | undefined) ?? null;
  const fromBar = typeof trial.params.answerFromBar === "number" ? trial.params.answerFromBar : 0;
  const bars = typeof trial.params.answerBars === "number" ? trial.params.answerBars : 1;
  const durations = trial.params.gradeDurations === true;
  const target = trial.events
    .filter((e) => (track === null || e.track === track) && e.onset[0] / e.onset[1] >= fromBar)
    .map((e) => ({ t: e.onset[0] / e.onset[1] - fromBar, d: e.dur[0] / e.dur[1], midi: e.midi }));
  const text = response.answer?.text?.[0];
  // `d` is null when the answer carries no lengths (pitches sent as `answer.midi` or `performed`).
  let got: { t: number; d: number | null; midi: number | null }[] | null = null;
  if (response.performed !== undefined) {
    got = response.performed.map((e) => ({ ...e, d: null }));
  } else if (text !== undefined) {
    const parsed = parseMiniCode(text, bars, trial.params.answerKey as never);
    if (!parsed.ok) {
      return {
        ...base,
        credit: 0,
        correct: false,
        diagnostics: [
          { id: "eval.mini-parse", severity: "error", params: { line: 1, detail: parsed.error } },
        ],
      };
    }
    got = parsed.events;
  } else if (response.answer?.midi) {
    const midis = response.answer.midi;
    const lastT = target.length > 0 ? Math.max(...target.map((t) => t.t)) : 0;
    got = [
      ...target.map((t, i) => ({ t: t.t, d: null, midi: midis[i] ?? null })),
      ...midis.slice(target.length).map((midi, i) => ({ t: lastT + (i + 1) / 4, d: null, midi })),
    ];
  }
  if (!got) return { ...base, credit: 0, correct: false, diagnostics: [wrong("code", "—")] };
  const pitched = target.some((t) => t.midi !== null);
  const ticks = (x: number): number => Math.round(x * 960);
  const key = (e: { t: number; midi: number | null }): string =>
    `${ticks(e.t)}${pitched ? `|${e.midi}` : ""}`;
  // The target lengths still unmatched at each onset (and pitch).
  const want = new Map<string, number[]>();
  for (const e of target) want.set(key(e), [...(want.get(key(e)) ?? []), e.d]);
  let hits = 0;
  let lengthsRight = 0;
  const diagnostics: Diagnostic[] = [];
  let extra: (typeof got)[number] | undefined;
  for (const e of got) {
    const left = want.get(key(e)) ?? [];
    if (left.length === 0) {
      if (!extra || e.t < extra.t) extra = e;
      continue;
    }
    hits++;
    // The same length when one is left at this onset, else the first.
    const same = e.d === null ? 0 : left.findIndex((d) => ticks(d) === ticks(e.d as number));
    const d = left.splice(Math.max(0, same), 1)[0] as number;
    if (!durations || e.d === null || same >= 0) {
      lengthsRight++;
      continue;
    }
    const bar = Math.floor(e.t + 1e-9);
    const beat = Math.round((e.t - bar) * 4 * 100) / 100 + 1;
    diagnostics.push({
      id: "rhythm.duration",
      severity: "warn",
      dim: "duration",
      where: { bar: bar + 1, beat, beatLabel: String(beat) },
      params: { got: lengthLabel(e.d), expected: lengthLabel(d) },
    });
  }
  const f1 = target.length + got.length === 0 ? 1 : (2 * hits) / (target.length + got.length);
  const credit = durations && hits > 0 ? f1 * (0.5 + (0.5 * lengthsRight) / hits) : f1;
  // Keep the score over the whole passage, but give a learner somewhere concrete to begin.
  // Sort by onset, even when the mini-notation parser returned events in track order.
  const meterId = trial.params.meter as MeterId;
  const meter = METERS[meterId] ?? METERS["4/4"];
  const noteKey = keyParam(trial.params.key);
  const mark = (e: { t: number; midi: number | null }, missing: boolean) => {
    const { bar, beat, label } = barPosition(rat(Math.round(e.t * 960), 960), meter);
    const where = { bar, beat, beatLabel: label };
    const name = e.midi === null ? "rest" : spellMidi(e.midi, noteKey ?? null).name;
    diagnostics.push({
      id: pitched
        ? missing
          ? "melody.missing-note"
          : "melody.extra-note"
        : missing
          ? "rhythm.missing"
          : "rhythm.extra",
      severity: "error",
      where,
      params: {
        n: (missing ? target : got).length - hits,
        ...(pitched ? { [missing ? "exp" : "got"]: name } : {}),
        bar,
        beatLabel: `beat ${label}`,
      },
    });
  };
  const missing = target.filter((e) => (want.get(key(e))?.length ?? 0) > 0).sort((a, b) => a.t - b.t)[0];
  if (missing && (!extra || missing.t <= extra.t)) mark(missing, true);
  if (extra) mark(extra, false);
  if (missing && extra && missing.t > extra.t) mark(missing, true);
  return { ...base, credit, correct: credit >= 0.999, diagnostics };
}

/** A length in bars of 4/4 as a note value: 1/2 → "a half note", 3/8 → "a dotted quarter". */
function lengthLabel(bars: number): string {
  const names: Record<number, string> = {
    960: "a whole note",
    720: "a dotted half",
    480: "a half note",
    360: "a dotted quarter",
    240: "a quarter note",
    180: "a dotted 8th",
    120: "an 8th",
    60: "a 16th",
  };
  const t = Math.round(bars * 960);
  return names[t] ?? `${Math.round(bars * 4 * 100) / 100} beats`;
}

/** Dispatch on the trial's answer mode (`params.mode`): tap, sing, code, or an identification answer. */
export function gradeDefault<L extends LevelParams>(
  trial: Trial<Answer>,
  response: TrialResponse,
  profile: LearnerProfile,
  def: FamilyDef<L>,
): DrillTrialResult {
  switch (trial.params.mode) {
    case "tap":
      return gradeTapTrial(trial, response, profile);
    case "sing":
      return gradeSungTrial(trial, response, profile);
    case "code":
      return gradeCodeTrial(trial, response);
    default:
      return gradeAnswer(trial, response, def);
  }
}
