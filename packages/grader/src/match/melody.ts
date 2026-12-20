// The melody matcher (exercises §3.4 `alignMelody`; contracts §6.8): sequence alignment with a weighted
// edit distance on pitch, onset F1 for rhythm, and a Needleman–Wunsch backtrace for per-note findings.
// Pitch modes: absolute, octave-free, key-relative (degrees in each side's own key) and
// transposition-invariant (the answer moved by the most common interval first).
import type { Diagnostic, KeySpec, Matcher, NEvent, Rat } from "@oak/content-kit";
import { R } from "@oak/content-kit";
import { degreeOf, pcOf } from "@oak/theory";
import { locAt, locOf, median, mod12, modeOf } from "../analyze/events.ts";
import { inScale, keyFromContext, keyOf } from "../analyze/key.ts";
import type { Note } from "../analyze/melody.ts";
import { contourScore, editDistance, melodyLine, parsons } from "../analyze/melody.ts";
import { lineWord, selectTrack } from "../analyze/tracks.ts";
import { diag } from "../feedback/catalog.ts";
import type { MatchResult, NormalizeContext, Normalized } from "../types.ts";
import { alignFeel, clampScore, f1, keyAtOnset, noteName, noteValueLabel, pitchLabel } from "./common.ts";
import { matchOnsets, pickupShift } from "./rhythm.ts";

export type MelodyMatcher = Extract<Matcher, { m: "melody" }>;

/** Find one register for the entire transcription. Compare simultaneous
 * attacks, so an inserted note cannot shift every subsequent comparison.
 * If several octaves fit equally well, prefer the source register. */
function lineOffset(
  target: readonly Note[],
  answer: readonly Note[],
  pairs: readonly (readonly [number, number])[],
  keyShift: number,
) {
  const count = new Map<number, number>();
  for (const [i, j] of pairs) {
    const t = target[i],
      a = answer[j];
    if (!t || !a) continue;
    const k = t.midi - a.midi;
    if (mod12(k - keyShift) !== 0) continue;
    count.set(k, (count.get(k) ?? 0) + 1);
  }
  let best = keyShift,
    hits = 0;
  for (const [k, n] of count) {
    if (n > hits || (n === hits && Math.abs(k) < Math.abs(best))) {
      best = k;
      hits = n;
    }
  }
  return best;
}

/**
 * `transcription` (by-ear steps, `DictationEx.byEar`): report like a transcription teacher. The first
 * difference by bar and beat (`melody.first-difference`), a right note at the wrong time
 * (`melody.rhythm-note`), "only the pitches differ" (`melody.pitch-only`), and a whole tune moved where
 * the step does not allow it (`melody.wrong-key`, `melody.wrong-octave`) instead of one finding per note.
 */
export interface MelodyReportOptions {
  transcription?: boolean;
  /**
   * d12 (decision of 2026-11-13; ladder L5 and every later level): the answer must be in the recording's key.
   * A `key-relative` matcher then reads both sides in the reference key, and a tune that is right in another key
   * fails with `melody.wrong-key`, which names both keys.
   */
  requireKey?: boolean;
}

/** The events a melody matcher reads: the named track or `@melody`, else every learner track. */
export function melodyEvents(n: Normalized, track?: string): NEvent[] {
  const ev = selectTrack(n, track ?? "@melody");
  if (ev.length === 0 && track === "@bass") {
    // A bass stage answered with one unlabelled line in a higher register (`note("f3 c3 …")`): the role is only
    // inferred below C3, but the line is the bass the learner wrote, and the whole part may move up an octave.
    const lines = Object.entries(n.byTrack).filter(
      ([t, es]) => !t.startsWith("band.") && es.some((e) => e.midi !== null && e.chordSymbol === undefined),
    );
    if (lines.length === 1) return selectTrack(n, (lines[0] as [string, NEvent[]])[0]);
  }
  return ev.length > 0 || track ? ev : selectTrack(n, "*");
}

/** The interval that moves `a` onto `t`: the most common difference over notes that start together, else the median. */
export function bestTransposition(t: readonly Note[], a: readonly Note[]): number {
  const diffs: number[] = [];
  for (const x of t) for (const y of a) if (R.eq(x.onset, y.onset)) diffs.push(Math.round(x.midi - y.midi));
  if (diffs.length > 0) return modeOf(diffs) ?? 0;
  const n = Math.min(t.length, a.length);
  if (n === 0) return 0;
  return Math.round(median(Array.from({ length: n }, (_, i) => (t[i] as Note).midi - (a[i] as Note).midi)));
}

/**
 * The shift that moves a transposition-invariant answer onto the reference. With the answer's own
 * `.scale()` key, its tonic goes onto the reference's (in the octave nearest the best fit), so its degrees
 * are compared as the learner wrote them: a tune moved by scale steps in C then reads as wrong degrees in C,
 * not as a half-matching tune in E♭. The best-fitting interval wins only when it fits (nearly) every note
 * and the key's shift does not: then the notes really are the tune in another key.
 */
export function transpositionOf(
  t: readonly Note[],
  a: readonly Note[],
  tKey: KeySpec | null,
  aKey: KeySpec | null,
): number {
  const best = bestTransposition(t, a);
  if (!tKey || !aKey) return best;
  const base = mod12(pitchClassOfKey(tKey) - pitchClassOfKey(aKey));
  const byKey = [-36, -24, -12, 0, 12, 24, 36]
    .map((o) => base + o)
    .reduce((x, y) => (Math.abs(y - best) < Math.abs(x - best) ? y : x));
  if (byKey === best) return best;
  const misses = (k: number): number =>
    editDistance(
      t.map((n) => Math.round(n.midi)),
      a.map((n) => Math.round(n.midi + k)),
    );
  const room = Math.floor(0.1 * Math.max(t.length, a.length));
  return misses(best) <= room && misses(byKey) > misses(best) ? best : byKey;
}

type Op = { op: "match" | "sub"; i: number; j: number } | { op: "del"; i: number } | { op: "ins"; j: number };

/** Needleman–Wunsch with a gap cost of 1 and a caller-supplied pair cost; returns the alignment, target order. */
export function needlemanWunsch(n: number, m: number, cost: (i: number, j: number) => number): Op[] {
  const D: number[][] = Array.from({ length: n + 1 }, (_, i) =>
    Array.from({ length: m + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)),
  );
  for (let i = 1; i <= n; i++)
    for (let j = 1; j <= m; j++)
      (D[i] as number[])[j] = Math.min(
        ((D[i - 1] as number[])[j - 1] as number) + cost(i - 1, j - 1),
        ((D[i - 1] as number[])[j] as number) + 1,
        ((D[i] as number[])[j - 1] as number) + 1,
      );
  const ops: Op[] = [];
  let i = n;
  let j = m;
  while (i > 0 || j > 0) {
    const here = (D[i] as number[])[j] as number;
    if (
      i > 0 &&
      j > 0 &&
      Math.abs(here - (((D[i - 1] as number[])[j - 1] as number) + cost(i - 1, j - 1))) < 1e-9
    ) {
      ops.push({ op: cost(i - 1, j - 1) === 0 ? "match" : "sub", i: i - 1, j: j - 1 });
      i--;
      j--;
    } else if (i > 0 && Math.abs(here - (((D[i - 1] as number[])[j] as number) + 1)) < 1e-9) {
      ops.push({ op: "del", i: i - 1 });
      i--;
    } else {
      ops.push({ op: "ins", j: j - 1 });
      j--;
    }
  }
  return ops.reverse();
}

/** Diatonic step index of a note in a key: 7 per octave, chromatic notes counted with their letter degree. */
export const stepIndex = (midi: number, key: KeySpec): number => {
  const d = degreeOf(midi, key);
  const tonicPc = mod12(midi - d.semitones);
  const octave = Math.floor((midi - tonicPc) / 12);
  return octave * 7 + d.num - 1;
};

/**
 * Aligns the answer melody with the reference (exercises §3.4 `alignMelody`).
 */
export function melodyMatch(
  reference: Normalized,
  answer: Normalized,
  cfg: MelodyMatcher,
  ctx: NormalizeContext & MelodyReportOptions,
): MatchResult {
  const [tEv, aEv] = alignFeel(melodyEvents(reference, cfg.track), melodyEvents(answer, cfg.track), ctx);
  const T = melodyLine(tEv);
  let A = melodyLine(aEv);
  const pos = { meter: ctx.meter, ...(ctx.pickup ? { pickup: ctx.pickup } : {}) };
  const diagnostics: Diagnostic[] = [];
  if (T.length === 0 && A.length === 0) return { score: 1, dims: {}, diagnostics };
  if (A.length === 0) {
    const ROLE_LINE: Record<string, string> = {
      "@bass": "bass line",
      "@melody": "melody line",
      "@chords": "chord line",
      "@drums": "drum line",
    };
    const roleLine = cfg.track ? ROLE_LINE[cfg.track] : undefined;
    const line = roleLine ?? "melody line";
    const track = cfg.track && !roleLine ? ` in \`${cfg.track.replace(/^@/, "")}\`` : "";
    diagnostics.push(diag("melody.no-line", { line, track }, undefined, "pitch"));
    return {
      score: 0,
      dims: { pitch: { score: 0, weight: cfg.wPitch }, rhythm: { score: 0, weight: cfg.wRhythm } },
      diagnostics,
      overlay: { answer: [], missing: T.map((n) => n.event) },
    };
  }

  const tKey = keyOf(tEv, ctx.key ?? null);
  // The answer's key: its own `.scale()` context; otherwise the reference key moved by the transposition
  // the notes show. A bare key estimate is not used: a C-major tune that leans on A and E reads as A minor.
  const aCtxKey = keyFromContext(aEv);
  let aKey: KeySpec | null = aCtxKey ?? tKey;
  if (!aCtxKey && tKey) {
    const k = mod12(bestTransposition(T, A));
    if (k !== 0)
      aKey = {
        tonic: noteName(60 + mod12(pitchClassOfKey(tKey) - k), tKey).replace(/-?\d+$/, ""),
        mode: tKey.mode,
      };
  } else if (!aCtxKey) aKey = keyOf(aEv, null);
  // d12 (ladder L5 and later): the recording's key is required, so both sides are read in it; a tune moved to
  // another key is `melody.wrong-key`, a failure, in place of the `melody.transposed` note.
  const strictKey = !!ctx.requireKey && cfg.pitch === "key-relative" && !!tKey;
  if (strictKey) aKey = tKey;
  // Wave 6 (`key-plan`): the exercise says which key each bar is in; nothing is inferred from the answer.
  const planned = !!tKey && (ctx.keyPlan?.length ?? 0) > 1;
  if (planned) aKey = tKey;
  const om = matchOnsets(
    T.map((n) => n.onset),
    A.map((n) => n.onset),
    cfg.rhythmTol,
  );
  // Pitch values per mode.
  let value: (n: Note, side: "t" | "a") => number;
  let octaveAware = false;
  // "Right tune, but in another key": said only once the tune is known to be right (step 6).
  let transposed: Diagnostic | null = null;
  if (cfg.pitch === "transposition-invariant") {
    const k = transpositionOf(T, A, tKey, aCtxKey);
    if (mod12(k) !== 0 && tKey) {
      const gotKey = {
        tonic: noteName(60 + mod12(pitchClassOfKey(tKey) - k), tKey).replace(/-?\d+$/, ""),
        mode: tKey.mode,
      };
      transposed = diag(
        "melody.transposed",
        { gotKey: keyText(gotKey), expKey: keyText(tKey) },
        undefined,
        "pitch",
      );
    }
    A = A.map((n) => ({ ...n, midi: n.midi + k }));
    value = (n) => n.midi;
    octaveAware = true;
  } else if (cfg.lineRegister && (cfg.pitch === "key-relative" || cfg.pitch === "octave-free")) {
    const keyShift =
      cfg.pitch === "key-relative" && tKey && aKey ? pitchClassOfKey(tKey) - pitchClassOfKey(aKey) : 0;
    const k = lineOffset(T, A, om.pairs, keyShift);
    // Keep actual MIDI values for the explanation and editor highlights.
    value = (n, side) => n.midi + (side === "a" ? k : 0);
    octaveAware = true;
    if (keyShift && tKey && aKey)
      diagnostics.push(
        diag("melody.transposed", { gotKey: keyText(aKey), expKey: keyText(tKey) }, undefined, "pitch"),
      );
  } else if (cfg.pitch === "key-relative" && planned) {
    // A key plan is given (U17): both sides are read bar by bar in the key in force, so the degrees of a lifted
    // chorus are the degrees of its own key and a note is right when its pitch class is.
    value = (n) => mod12(n.midi - pitchClassOfKey(keyAtOnset(ctx, n.onset, tKey) as KeySpec));
  } else if (cfg.pitch === "key-relative") {
    const tTonic = tKey ? pitchClassOfKey(tKey) : 0;
    const aTonic = aKey ? pitchClassOfKey(aKey) : tTonic;
    if (tKey && aKey && mod12(aTonic - tTonic) !== 0)
      diagnostics.push(
        diag("melody.transposed", { gotKey: keyText(aKey), expKey: keyText(tKey) }, undefined, "pitch"),
      );
    value = (n, side) => mod12(n.midi - (side === "t" ? tTonic : aTonic));
  } else if (cfg.pitch === "octave-free" && !/bass/.test(String(cfg.track ?? ""))) {
    // Corrections gate (AS-17): a melody is free in ONE octave for the whole line (a dictation written an octave
    // lower is right), not note by note: B3 G4 D5 for B4 G4 D4 turns a falling reply into a rising one. The
    // answer is moved by the octave that brings its middle nearest the target's, then compared note for note.
    // A bass line keeps per-note octaves (players jump octaves on the same root; ladder L2).
    const mid = (xs: readonly Note[]): number => {
      const m = xs.map((x) => x.midi).sort((a, b) => a - b);
      return m.length === 0 ? 0 : (m[Math.floor((m.length - 1) / 2)] as number);
    };
    const k = 12 * Math.round((mid(T) - mid(A)) / 12);
    A = A.map((n) => ({ ...n, midi: n.midi + k }));
    value = (n) => n.midi;
    octaveAware = true;
  } else if (cfg.pitch === "octave-free") value = (n) => mod12(n.midi);
  else {
    value = (n) => n.midi;
    octaveAware = true;
  }
  const tv = T.map((n) => value(n, "t"));
  const av = A.map((n) => value(n, "a"));
  // Once an entire line is free to move to a comfortable octave,
  // jumping only alternate notes changes the contour. Half-cost let
  // every other note jump registers and still pass a melody at 85%.
  const octaveCost = cfg.lineRegister ? 0.75 : 0.5;
  const pitchCost = (i: number, j: number): number => {
    const x = tv[i] as number;
    const y = av[j] as number;
    if (x === y) return 0;
    return octaveAware && mod12(x - y) === 0 ? octaveCost : 1;
  };

  // 2. Pitch score: weighted Levenshtein over pitch order.
  const d = editDistance(
    tv.map((_, i) => i),
    av.map((_, j) => j),
    (i, j) => pitchCost(i, j),
  );
  const count = Math.max(T.length, A.length);
  // 3. Rhythm score: onset F1 with the matcher's tolerance.
  const Sr = f1(om.pairs.length, T.length, A.length);
  // A transcription can preserve both the pitch sequence and the attacks
  // separately yet put the wrong note on every beat between two rests.
  // Only charge substitutions at shared attacks here. Gaps are already
  // counted by edit distance and rhythm, so take the larger cost once.
  const substitutions =
    (strictKey || cfg.lineRegister) && cfg.wRhythm > 0
      ? om.pairs.reduce((sum, [i, j]) => sum + pitchCost(i, j), 0)
      : 0;
  const Sp = clampScore(1 - Math.max(d, substitutions) / count);
  const onsetDiffers = (i: number, j: number): boolean =>
    !R.lte(R.abs(R.sub((A[j] as Note).onset, (T[i] as Note).onset)), cfg.rhythmTol);

  // 4. Joint alignment for the per-note findings.
  // Pitch order and rhythm are scored separately above. For feedback, pairing
  // attacks two bars apart tells the learner to repair a note in the wrong
  // phrase. Prefer two local gaps over a substitution more than a third of a
  // bar away. Nearby slips can still name both the written and source beats.
  // An entire phrase entered on the call instead of the reply can be much
  // farther away. Only join distant attacks if the whole line supplies
  // evidence for exactly one displacement, including every pitch and rest.
  const shift =
    T.length >= 2 && T.length === A.length && onsetDiffers(0, 0)
      ? R.sub((A[0] as Note).onset, (T[0] as Note).onset)
      : null;
  const displaced =
    shift !== null &&
    T.every((t, i) => pitchCost(i, i) === 0 && R.eq(R.sub((A[i] as Note).onset, t.onset), shift));
  const ops: Op[] = displaced
    ? T.map((_, i) => ({ op: "sub" as const, i, j: i }))
    : needlemanWunsch(T.length, A.length, (i, j) => {
        if (!onsetDiffers(i, j)) return pitchCost(i, j);
        const gap = Math.abs(R.toNum((T[i] as Note).onset) - R.toNum((A[j] as Note).onset));
        return gap > 1 / 3 + 1e-9 ? 2.25 : pitchCost(i, j) + 0.5;
      });
  // Independent gaps in the traceback have no relative order. Start with
  // whichever the learner will hear first.
  const at = (op: Op) =>
    op.op === "ins"
      ? (A[op.j] as Note).onset
      : op.op === "del"
        ? (T[op.i] as Note).onset
        : R.lt((A[op.j] as Note).onset, (T[op.i] as Note).onset)
          ? (A[op.j] as Note).onset
          : (T[op.i] as Note).onset;
  ops.sort((a, b) => R.cmp(at(a), at(b)));
  const perNote: Diagnostic[] = [];
  const overlay: NonNullable<MatchResult["overlay"]> = { answer: [], missing: [] };
  const subs: { i: number; j: number; octave: boolean }[] = [];
  let otherErrors = 0;
  // Transposition-invariant answers were moved into the reference's key above, so both sides read in it.
  // Where a note of its line goes next (up or down): what names a note from outside the key.
  const dirOf = (n: Note, side: "t" | "a"): 1 | -1 | undefined => {
    const lineOf = side === "t" ? T : A;
    const i = lineOf.indexOf(n);
    const next = i >= 0 ? lineOf[i + 1] : undefined;
    if (!next || next.midi === n.midi) return undefined;
    return next.midi > n.midi ? 1 : -1;
  };
  const label = (n: Note, key: KeySpec | null, side: "t" | "a"): { name: string; syl: string } =>
    planned
      ? // The degree a note is in the key in force at its bar ("5" in D after the lift, not "6" in C).
        pitchLabel(n.midi, keyAtOnset(ctx, n.onset, tKey), dirOf(n, side))
      : cfg.pitch === "absolute" || cfg.pitch === "octave-free" || cfg.pitch === "transposition-invariant"
        ? pitchLabel(n.midi, tKey, dirOf(n, side))
        : pitchLabel(n.midi, side === "t" ? tKey : key, dirOf(n, side));
  const locationText = (n: Note) => {
    const p = locAt(n.onset, pos);
    return `${p.bar === 0 ? "the pickup" : `bar ${p.bar}`}, beat ${p.beatLabel}`;
  };
  // Compare held lengths only on correct pitches at the right time. Use the
  // same findings for the score, the editor marks and the first difference.
  const lengths = new Map<number, Diagnostic>();
  let durPairs = 0;
  for (const o of ops) {
    if (o.op === "match") {
      const a = A[o.j] as Note;
      const t = T[o.i] as Note;
      const onTime = !onsetDiffers(o.i, o.j);
      if (cfg.durations && onTime) {
        durPairs++;
        if (R.lt(cfg.rhythmTol, R.abs(R.sub(a.dur, t.dur))))
          lengths.set(
            o.j,
            diag(
              "rhythm.duration",
              { got: noteValueLabel(a.dur, ctx.meter), expected: noteValueLabel(t.dur, ctx.meter) },
              locOf(a.event, pos),
              "duration",
            ),
          );
      }
      overlay.answer.push({ id: a.id, ok: onTime && !lengths.has(o.j) });
      continue;
    }
    if (o.op === "sub") {
      const t = T[o.i] as Note;
      const a = A[o.j] as Note;
      overlay.answer.push({ id: a.id, ok: false });
      const pc = pitchCost(o.i, o.j);
      if (pc === 0) continue; // same pitch, only the onset differs: a rhythm matter.
      // The target note was not played either: it is the ghost the roll and staff show from rung 3.
      overlay.missing.push(t.event);
      // An alignment can pair a wrong note with a source note at a different
      // time. Point to what the learner actually wrote and name both beats.
      const shifted = onsetDiffers(o.i, o.j);
      const where = locAt(shifted ? a.onset : t.onset, pos, {
        track: a.event.track,
        noteIds: [a.id],
        ...(a.event.locs.length ? { code: a.event.locs } : {}),
      });
      if (pc === octaveCost) {
        subs.push({ i: o.i, j: o.j, octave: true });
        otherErrors++;
        perNote.push(
          diag(
            "melody.octave",
            {
              dir: (av[o.j] as number) > (tv[o.i] as number) ? "higher" : "lower",
              ...(shifted ? { targetAt: `. In the source it starts in ${locationText(t)}` } : {}),
            },
            where,
            "pitch",
          ),
        );
      } else {
        subs.push({ i: o.i, j: o.j, octave: false });
        const g = label(a, aKey, "a");
        const e = label(t, tKey, "t");
        perNote.push(
          diag(
            "melody.wrong-degree",
            {
              got: g.name,
              gotSyl: g.syl,
              exp: e.name,
              expSyl: e.syl,
              line: lineWord(reference, cfg.track ?? t.event.track),
              ...(shifted ? { targetAt: ` in ${locationText(t)}` } : {}),
            },
            where,
            "pitch",
          ),
        );
      }
      continue;
    }
    if (o.op === "del") {
      const t = T[o.i] as Note;
      otherErrors++;
      overlay.missing.push(t.event);
      perNote.push(
        diag(
          "melody.missing-note",
          { exp: label(t, tKey, "t").name },
          locAt(t.onset, pos, { track: t.event.track }),
          "pitch",
        ),
      );
      continue;
    }
    const a = A[o.j] as Note;
    otherErrors++;
    overlay.answer.push({ id: a.id, ok: false });
    perNote.push(diag("melody.extra-note", { got: label(a, aKey, "a").name }, locOf(a.event, pos), "pitch"));
  }

  // 4b. A key plan (U17): a stretch the answer left in the key before it. The notes there are the tune moved back
  // by the lift, which is one finding ("from bar 9 the tune is in D major"), never one per note and never the
  // n-from-0 slip.
  let leftBehind: Diagnostic | null = null;
  if (planned && tKey) {
    const plan = ctx.keyPlan ?? [];
    const shiftBar = ctx.pickup ? 0 : 1;
    for (let k = 1; k < plan.length && !leftBehind; k++) {
      const from = (plan[k] as { bar: number }).bar - shiftBar;
      const to = plan[k + 1] ? (plan[k + 1] as { bar: number }).bar - shiftBar : Number.POSITIVE_INFINITY;
      const inSpan = (n: Note): boolean => R.floor(n.onset) >= from && R.floor(n.onset) < to;
      const ts = T.filter(inSpan);
      const as = A.filter(inSpan);
      const prev = (plan[k - 1] as { key: KeySpec }).key;
      const here = (plan[k] as { key: KeySpec }).key;
      const lift = mod12(pitchClassOfKey(here) - pitchClassOfKey(prev));
      if (lift === 0 || ts.length < 2 || ts.length !== as.length) continue;
      if (!ts.every((t, i) => mod12(t.midi - (as[i] as Note).midi) === lift)) continue;
      const semis = lift <= 6 ? lift : 12 - lift;
      leftBehind = diag(
        "melody.key-plan",
        {
          expKey: keyText(here),
          gotKey: keyText(prev),
          semis: `${semis} half step${semis === 1 ? "" : "s"}`,
          dir: lift <= 6 ? "up" : "down",
        },
        { bar: from + shiftBar },
        "pitch",
      );
      for (let x = perNote.length - 1; x >= 0; x--) {
        const b = (perNote[x] as Diagnostic).where?.bar;
        if (b !== undefined && b >= from + shiftBar && b < to + shiftBar) perNote.splice(x, 1);
      }
    }
  }
  // 5. Index shift: every wrong note one scale step off in the same direction.
  const real = subs.filter((s) => !s.octave);
  let indexShift = false;
  if (leftBehind) diagnostics.push(leftBehind);
  const stepDelta = (aMidi: number, tMidi: number, keyA: KeySpec, keyT: KeySpec): number => {
    const raw = stepIndex(aMidi, keyA) - stepIndex(tMidi, keyT);
    if (!octaveAware && cfg.pitch === "octave-free") {
      const m = ((raw % 7) + 7) % 7;
      return m === 1 ? 1 : m === 6 ? -1 : raw;
    }
    return raw;
  };
  const diatonicTarget = !!tKey && T.every((n) => inScale(n.midi, tKey));
  // An explicit `.scale()` on a different tonic (e.g. `.scale("D2:major")` against C major) is a wrong key,
  // never the n-from-0 index slip, even when the transposed notes happen to fall inside the target key.
  const explicitWrongKey =
    !!aCtxKey && !!tKey && mod12(pitchClassOfKey(aCtxKey) - pitchClassOfKey(tKey)) !== 0;
  if (!leftBehind && !explicitWrongKey && tKey && real.length > 0 && otherErrors === 0) {
    const keyA = cfg.pitch === "key-relative" ? (aKey ?? tKey) : tKey;
    const staysInScale = !diatonicTarget || real.every((s) => inScale((A[s.j] as Note).midi, keyA));
    const deltas = real.map((s) => stepDelta((A[s.j] as Note).midi, (T[s.i] as Note).midi, keyA, tKey));
    const up = deltas.filter((x) => x === 1).length;
    const down = deltas.filter((x) => x === -1).length;
    const dir = up >= down ? 1 : -1;
    if (
      staysInScale &&
      Math.max(up, down) / real.length >= 0.7 &&
      Math.max(up, down) / T.length >= 0.7 &&
      real.length >= Math.max(2, Math.ceil(T.length / 2))
    ) {
      const first = real.find((_, k) => deltas[k] === dir) as { i: number };
      const deg = degreeOf((T[first.i] as Note).midi, tKey);
      diagnostics.push(
        diag(
          "melody.index-shift",
          { dir: dir > 0 ? "too high" : "too low", deg: deg.degree, idx: deg.num - 1 },
          undefined,
          "pitch",
        ),
      );
      indexShift = true;
    }
  }
  // Index shift on a tune with repeated notes (Ode to Joy): the alignment can pair shifted notes with
  // neighbours and hide the pattern, so test it note by note too. Same number of notes, same onsets, and
  // nearly every note one scale step off in the same direction.
  if (!leftBehind && !explicitWrongKey && !indexShift && tKey && T.length >= 3 && T.length === A.length) {
    const keyA = cfg.pitch === "key-relative" ? (aKey ?? tKey) : tKey;
    const staysInScale = !diatonicTarget || A.every((n) => inScale(n.midi, keyA));
    const sameTimes = T.every((t, i) => R.eq(t.onset, (A[i] as Note).onset));
    const deltas = T.map((t, i) => stepDelta((A[i] as Note).midi, t.midi, keyA, tKey));
    const up = deltas.filter((x) => x === 1).length;
    const down = deltas.filter((x) => x === -1).length;
    const dir = up >= down ? 1 : -1;
    const off = deltas.filter((x) => x !== 0).length;
    if (
      staysInScale &&
      sameTimes &&
      off > 0 &&
      Math.max(up, down) / T.length >= 0.7 &&
      Math.max(up, down) === off
    ) {
      const i = deltas.indexOf(dir);
      const deg = degreeOf((T[i] as Note).midi, tKey);
      diagnostics.push(
        diag(
          "melody.index-shift",
          { dir: dir > 0 ? "too high" : "too low", deg: deg.degree, idx: deg.num - 1 },
          undefined,
          "pitch",
        ),
      );
      indexShift = true;
    }
  }
  // Moved into another key and right there: say so. Not when the notes are not the tune (a tune moved by
  // scale steps keeps its contour, not its intervals) or when they are the index slip.
  if (transposed && !indexShift && Sp >= 0.75) diagnostics.push(transposed);
  // By ear: a whole tune moved where the step wants it as heard is one finding, not one per note.
  let moved: Diagnostic | null = null;
  // Every answer note in the key and one scale step off is the n-from-0 slip, not a tune in another key, even
  // when the slip happens to equal a chromatic transposition (C G A F typed as D A B G).
  const keyIdx = cfg.pitch === "key-relative" ? (aKey ?? tKey) : tKey;
  const slipInKey = !explicitWrongKey && indexShift && !!keyIdx && A.every((n) => inScale(n.midi, keyIdx));
  if (
    (ctx.transcription || ctx.requireKey) &&
    !slipInKey &&
    (cfg.pitch === "absolute" || cfg.pitch === "octave-free" || strictKey) &&
    tKey
  ) {
    const k = bestTransposition(T, A);
    const shifted = A.map((n) => (cfg.pitch === "absolute" ? n.midi + k : mod12(n.midi + k)));
    const ref = T.map((n) => (cfg.pitch === "absolute" ? n.midi : mod12(n.midi)));
    // The whole tune moved (with a required key: nearly all of it, so one slip does not hide the wrong key).
    const same = shifted.filter((x, i) => x === ref[i]).length;
    const fits =
      k !== 0 &&
      (cfg.pitch === "absolute" || mod12(k) !== 0) &&
      shifted.length === ref.length &&
      (ctx.requireKey ? same >= Math.ceil(ref.length * 0.9) : same === ref.length);
    if (fits && mod12(k) === 0)
      moved = diag("melody.wrong-octave", { dir: k < 0 ? "higher" : "lower" }, undefined, "pitch");
    else if (fits) {
      const gotKey = {
        tonic: noteName(60 + mod12(pitchClassOfKey(tKey) - k), tKey).replace(/-?\d+$/, ""),
        mode: tKey.mode,
      };
      let shift = k;
      if (cfg.pitch !== "absolute") {
        const r = mod12(k);
        shift = r < 6 ? r : r > 6 ? r - 12 : k >= 0 ? 6 : -6;
      }
      const abs = Math.abs(shift);
      const octs = Math.floor(abs / 12);
      const rem = abs % 12;
      const semis =
        cfg.pitch === "absolute" && abs > 12
          ? `${abs} half steps (${octs === 1 ? "an octave" : `${octs} octaves`} and ${rem} half step${rem === 1 ? "" : "s"})`
          : `${abs} half step${abs === 1 ? "" : "s"}`;
      moved = diag(
        "melody.wrong-key",
        {
          gotKey: keyText(gotKey),
          expKey: keyText(tKey),
          semis,
          dir: shift > 0 ? "up" : "down",
        },
        undefined,
        "pitch",
      );
    }
  }
  if (moved) {
    // A whole tune moved out of the key: the transposition is the finding, not a step slip.
    if (indexShift) {
      const at = diagnostics.findIndex((d) => d.id === "melody.index-shift");
      if (at >= 0) diagnostics.splice(at, 1);
    }
    diagnostics.push(moved);
  } else if (!indexShift) diagnostics.push(...perNote);
  if ((ctx.transcription || strictKey) && !moved) {
    const say = (x: { name: string; syl: string }): string =>
      x.syl && x.syl !== x.name ? `${x.name} (${x.syl})` : x.name;
    // Right pitch, wrong time: the matcher's alignment already paired them; say where the note belongs.
    for (const o of ops) {
      if (o.op !== "sub" || pitchCost(o.i, o.j) !== 0) continue;
      const t = T[o.i] as Note;
      const a = A[o.j] as Note;
      const p = locAt(t.onset, pos);
      diagnostics.push(
        diag(
          "melody.rhythm-note",
          { got: say(label(a, aKey, "a")), expAt: `bar ${p.bar}, ${p.beatLabel}` },
          locOf(a.event, pos),
          "rhythm",
        ),
      );
      if (displaced) break;
    }
    const first = ops.find((o) => o.op !== "match" || lengths.has(o.j));
    if (first) {
      let what = "";
      let onset = (T[0] as Note | undefined)?.onset ?? [0, 1];
      if (first.op === "match") {
        const { got, expected } = (lengths.get(first.j) as Diagnostic).params;
        onset = (A[first.j] as Note).onset;
        what = `your note lasts ${got}. Listen for the source holding it for ${expected}`;
      } else if (first.op === "sub") {
        const t = T[first.i] as Note;
        const a = A[first.j] as Note;
        onset = R.lt(a.onset, t.onset) ? a.onset : t.onset;
        const cost = pitchCost(first.i, first.j);
        const shifted = onsetDiffers(first.i, first.j);
        const later = shifted
          ? `. Yours starts in ${locationText(a)}. The source starts in ${locationText(t)}`
          : "";
        what =
          cost === 0
            ? displaced
              ? `the whole line starts ${R.lt(a.onset, t.onset) ? "early" : "late"}. Keep the pitches and spacing. Move the start from ${locationText(a)} to ${locationText(t)}`
              : `${say(label(a, aKey, "a"))} is the right note at the wrong time`
            : cost === octaveCost
              ? `${say(label(a, aKey, "a"))} is the right note, but an octave ${(av[first.j] as number) > (tv[first.i] as number) ? "higher" : "lower"} than the source${later}`
              : shifted
                ? `you played ${say(label(a, aKey, "a"))} in ${locationText(a)}. Listen for ${say(label(t, tKey, "t"))} in ${locationText(t)}`
                : `${say(label(a, aKey, "a"))} where the source has ${say(label(t, tKey, "t"))}`;
      } else if (first.op === "del") {
        const t = T[first.i] as Note;
        onset = t.onset;
        what = `the source has ${say(label(t, tKey, "t"))}, and yours has no note there`;
      } else {
        const a = A[first.j] as Note;
        onset = a.onset;
        what = `yours has an extra ${say(label(a, aKey, "a"))}`;
      }
      diagnostics.push(
        diag(
          "melody.first-difference",
          { what },
          locAt(onset as Rat, pos),
          first.op === "match" ? "duration" : "pitch",
        ),
      );
    }
    if (substitutions > d && !displaced) {
      const pair = om.pairs.find(([i, j]) => pitchCost(i, j) > 0);
      if (pair)
        diagnostics.push(diag("melody.alignment", {}, locAt((T[pair[0]] as Note).onset, pos), "pitch"));
    } else if (Sr === 1 && Sp < 1 && !lengths.size)
      diagnostics.push(diag("melody.pitch-only", {}, undefined, "pitch"));
  }

  // 6. Summary findings.
  const contour = contourScore(parsons(T), parsons(A));
  if (!leftBehind && !indexShift && T.length >= 4 && real.length >= 2 && Sp < 0.8 && contour >= 0.8)
    diagnostics.push(diag("melody.contour-right", {}, undefined, "contour"));
  if (Sp === 1 && Sr < 1) diagnostics.push(diag("melody.rhythm-only", {}, undefined, "rhythm"));

  // A note written half as long with a rest after it is another rhythm.
  // The rhythm credit falls by up to half.
  const durAcc = durPairs === 0 ? 1 : (durPairs - lengths.size) / durPairs;
  diagnostics.push(...[...lengths.values()].slice(0, 3));
  const SrLen = Sr * (cfg.durations ? 0.5 + 0.5 * durAcc : 1);

  const wSum = cfg.wPitch + cfg.wRhythm || 1;
  let score = (cfg.wPitch * Sp + cfg.wRhythm * SrLen) / wSum;
  // A pickup put on the downbeat (contracts §6.11 item 5): one finding in place of the per-note rhythm ones,
  // and the displacement credit when the notes are right.
  if (ctx.pickup && Sr < 1) {
    const shift = pickupShift(
      T.map((x) => x.onset),
      A.map((x) => x.onset),
      ctx.pickup,
      ctx.meter,
    );
    if (shift) {
      for (let i = diagnostics.length - 1; i >= 0; i--)
        if ((diagnostics[i] as Diagnostic).dim === "rhythm") diagnostics.splice(i, 1);
      diagnostics.unshift(
        diag("rhythm.pickup-missing", { units: R.str(ctx.pickup.units) }, undefined, "rhythm"),
      );
      if (Sp >= 0.999) score = Math.max(score, PICKUP_CREDIT);
    }
  }
  return {
    score: clampScore(score),
    dims: {
      pitch: { score: Sp, weight: cfg.wPitch, n: T.length },
      rhythm: { score: SrLen, weight: cfg.wRhythm, n: T.length },
      contour: { score: contour, weight: 0 },
      ...(cfg.durations ? { duration: { score: durAcc, weight: 0, n: durPairs } } : {}),
    },
    diagnostics,
    overlay,
  };
}

/** Credit for a melody whose only fault is a pickup put on the downbeat (the rhythm matcher's default). */
const PICKUP_CREDIT = 0.5;

/** Pitch class of a key's tonic. */
export const pitchClassOfKey = (key: KeySpec): number => pcOf(key.tonic);
export const keyText = (k: KeySpec): string => `${k.tonic} ${k.mode}`;
