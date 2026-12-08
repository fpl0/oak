// Voice leading by hand, written (review finding D-02): U05.L07 S5 grades hand voice leading once, and after it
// the course only hears it ("Parallel or voice-led", U06.L13). Here Oak names a short progression of triads in a
// key, writes the first chord out as three notes, and the learner writes the others as note lists. Each answer is
// graded as U05.L07 S5 grades its gate (`hand-voiced-cadence`): every chord has its own three notes, and at each
// change the `voice-leading` rule with S5's fields (three voices, a note two chords share stays put, every other
// voice moves three half steps at most, no crossing; the voices read from the bottom up). The drills package may
// not import the grader (types/import-boundaries.test.ts), so the rule's checks are restated below; a test runs
// the grader's own `voicingGateCheck` on the same answers, evaluated by Strudel, and requires the same verdict.
// Chords are derived with @oak/theory (`chordOfRoman`, `chordPcs`, `spellMidi`), never from a hand table.
import type { Diagnostic, KeySpec, TrialResult } from "@oak/content-kit";
import {
  type ChordId,
  chordOfRoman,
  chordPcs,
  type Pc,
  spellMidi as spellInKey,
  toLeadSheet,
} from "@oak/theory";
import { buildPiece } from "../build.ts";
import { mod } from "../kernel.ts";
import { parseMiniCode } from "../mini.ts";
import { alt, chordOf, print, rest } from "../pat.ts";
import type { TrialResponse } from "../types.ts";
import { cueOf, type Generator, list, pickKey, pickSound, pickTempo, trialOf } from "./common.ts";

/** The `voice-leading` fields of U05.L07 S5's rule (`hand-voiced`); a test checks they are the lesson's. */
export const HAND_VOICED_RULE = {
  maxMovePerVoice: 3,
  voices: 3,
  commonTones: true,
  noCrossing: true,
} as const;

/**
 * Progressions by key mode and length, as Roman numerals of the key: the chords the course has by U05.L07 (I IV V
 * vi ii in major), and from U10.L06 the minor key's i iv and its major V. Each is resolved with `chordOfRoman`.
 */
export const VOICE_LEAD_PROGRESSIONS: Readonly<
  Record<"major" | "minor", Readonly<Record<3 | 4, string[][]>>>
> = {
  major: {
    3: [
      ["I", "IV", "V"],
      ["I", "vi", "IV"],
      ["I", "V", "vi"],
      ["I", "ii", "V"],
      ["I", "vi", "ii"],
      ["I", "IV", "ii"],
    ],
    4: [
      ["I", "IV", "V", "I"],
      ["I", "vi", "IV", "V"],
      ["I", "V", "vi", "IV"],
      ["I", "vi", "ii", "V"],
      ["I", "IV", "ii", "V"],
      ["I", "ii", "V", "I"],
      ["vi", "IV", "I", "V"],
    ],
  },
  minor: {
    3: [
      ["i", "iv", "V"],
      ["i", "V", "i"],
      ["i", "iv", "i"],
    ],
    4: [
      ["i", "iv", "V", "i"],
      ["i", "iv", "i", "V"],
      ["i", "V", "i", "iv"],
    ],
  },
};

/** Where the written chords may sit: the reference never leaves G2–A5. */
const RANGE: readonly [number, number] = [43, 81];
/** The lowest note of the given first chord: G3 to F♯4 (every pitch class once), round middle C, as U05.L07 writes. */
const FIRST_LOW: readonly [number, number] = [55, 66];

export type VoiceFaultKind = "voice-count" | "voice-leap" | "common-tone" | "voice-crossing";
export interface VoiceFault {
  kind: VoiceFaultKind;
  params: Record<string, string | number>;
}

const sorted = (xs: readonly number[]): number[] => [...xs].sort((a, b) => a - b);

/**
 * The faults of one chord change under U05.L07 S5's rule, read as the grader's `voicingGateCheck` reads it: voices
 * from the bottom up (the order a stack is written in is not a voice), each voice to the same voice of the next
 * chord; a pitch class both chords hold must be kept by one voice at the same note; no voice moves more than
 * `maxMovePerVoice`; no two voices swap order. `name` spells a MIDI note for the diagnostics.
 */
export function changeFaults(
  from: readonly number[],
  to: readonly number[],
  name: (midi: number) => string = String,
): VoiceFault[] {
  const a = sorted(from);
  const b = sorted(to);
  const r = HAND_VOICED_RULE;
  if (a.length !== b.length || a.length === 0)
    return [{ kind: "voice-count", params: { got: b.length, exp: a.length, notes: b.map(name).join(" ") } }];
  const out: VoiceFault[] = [];
  for (let v = 0; v < a.length; v++) {
    const x = a[v] as number;
    const y = b[v] as number;
    if (Math.abs(y - x) <= r.maxMovePerVoice) continue;
    // The nearest note of the new chord to where this voice was.
    let nearest = y;
    for (const pc of new Set(b.map((m) => mod(m, 12))))
      for (const cand of [x - 12, x, x + 12].map((c) => c - mod(c, 12) + pc))
        if (Math.abs(cand - x) < Math.abs(nearest - x)) nearest = cand;
    out.push({
      kind: "voice-leap",
      params: {
        from: name(x),
        to: name(y),
        semis: Math.abs(y - x),
        nearest: name(nearest),
        max: r.maxMovePerVoice,
      },
    });
  }
  const shared = [...new Set(a.map((m) => mod(m, 12)))].filter((pc) => b.some((m) => mod(m, 12) === pc));
  for (const pc of shared) {
    if (a.some((m, v) => mod(m, 12) === pc && b[v] === m)) continue;
    const held = a.find((m) => mod(m, 12) === pc) as number;
    out.push({ kind: "common-tone", params: { note: name(held), pc: name(held).replace(/-?\d+$/, "") } });
  }
  for (let x = 0; x < a.length; x++)
    for (let y = 0; y < a.length; y++)
      if ((a[x] as number) < (a[y] as number) && (b[x] as number) > (b[y] as number)) {
        out.push({
          kind: "voice-crossing",
          params: {
            low: name(a[x] as number),
            high: name(a[y] as number),
            lowTo: name(b[x] as number),
            highTo: name(b[y] as number),
          },
        });
        return out;
      }
  return out;
}

/** Every voicing of `pcs` (one note of each, lowest first, inside `RANGE`) that follows `from` with no fault. */
export function smoothNext(from: readonly number[], pcs: readonly number[]): number[][] {
  const a = sorted(from);
  const max = HAND_VOICED_RULE.maxMovePerVoice;
  const out: number[][] = [];
  const walk = (v: number, notes: number[]): void => {
    if (v === a.length) {
      const got = new Set(notes.map((m) => mod(m, 12)));
      if (got.size === pcs.length && pcs.every((pc) => got.has(pc)) && changeFaults(a, notes).length === 0)
        out.push(notes);
      return;
    }
    const x = a[v] as number;
    for (let m = x - max; m <= x + max; m++) {
      if (m < RANGE[0] || m > RANGE[1] || !pcs.includes(mod(m, 12))) continue;
      if (notes.length > 0 && m <= (notes.at(-1) as number)) continue;
      walk(v + 1, [...notes, m]);
    }
  };
  walk(0, []);
  return out;
}

/** Total motion of a path of voicings (sum over changes of every voice's distance). */
export const pathMotion = (path: readonly (readonly number[])[]): number =>
  path.slice(1).reduce((s, c, i) => {
    const a = sorted(path[i] as number[]);
    const b = sorted(c);
    return s + b.reduce((t, m, v) => t + Math.abs(m - (a[v] as number)), 0);
  }, 0);

/**
 * Every smooth path from `first` through the chords `pcs[1..]` (each a list of voicings), in the order of their
 * total motion, the least first; ties keep the order of the search (lower notes first).
 */
export function smoothPaths(first: readonly number[], pcs: readonly (readonly number[])[]): number[][][] {
  const out: number[][][] = [];
  const walk = (path: number[][]): void => {
    if (path.length === pcs.length) {
      out.push(path);
      return;
    }
    for (const next of smoothNext(path.at(-1) as number[], pcs[path.length] as number[]))
      walk([...path, next]);
  };
  walk([sorted(first)]);
  return out
    .map((p, i) => ({ p, i, m: pathMotion(p) }))
    .sort((x, y) => x.m - y.m || x.i - y.i)
    .map((x) => x.p);
}

/** The given first chord: the triad in a random inversion, close position, its lowest note in `FIRST_LOW`. */
function firstVoicing(rng: Parameters<Generator["generate"]>[0]["rng"], pcs: readonly Pc[]): number[] {
  const inv = rng.int(0, 2);
  const order = [...pcs.slice(inv), ...pcs.slice(0, inv)];
  const lows: number[] = [];
  for (let m = FIRST_LOW[0]; m <= FIRST_LOW[1]; m++) if (mod(m, 12) === order[0]) lows.push(m);
  const notes = [rng.pick(lows)];
  for (const pc of order.slice(1)) {
    const prev = notes.at(-1) as number;
    notes.push(prev + 1 + mod(pc - prev - 1, 12));
  }
  return notes;
}

/** A note as Strudel code, spelled in the chord and the key ("f#4", "bb3", "b#3"). */
const noteCode = (midi: number, key: KeySpec, chord: ChordId): string =>
  spellInKey(midi, { key, chord }).name.toLowerCase();

export const voiceLead: Generator = {
  name: "chord-voice-lead",
  generate(ctx) {
    const mode = ctx.category === "minor" ? "minor" : "major";
    const lengths = list<number>(ctx.level, "lengths", [3]).filter((n): n is 3 | 4 => n === 3 || n === 4);
    for (let attempt = 0; attempt < 64; attempt++) {
      const key = pickKey(ctx, mode);
      const n: 3 | 4 = ctx.rng.pick<3 | 4>(lengths.length > 0 ? lengths : [3]);
      const rns = ctx.rng.pick(VOICE_LEAD_PROGRESSIONS[mode][n]);
      const chords = rns.map((rn) => chordOfRoman(rn, key));
      if (chords.some((c) => c === null)) continue;
      const ids = chords as ChordId[];
      const pcs = ids.map((c) => chordPcs(c));
      const first = firstVoicing(ctx.rng, pcs[0] as Pc[]);
      const reference = smoothPaths(first, pcs)[0];
      if (!reference) continue;
      const codes = reference.map((voicing, i) => voicing.map((m) => noteCode(m, key, ids[i] as ChordId)));
      const sound = pickSound(ctx);
      const piece = buildPiece({
        bpm: pickTempo(ctx),
        bars: n,
        tracks: [
          { label: "chords", src: "note", pat: alt(codes.map((c) => chordOf(c))), s: sound, gain: 0.65 },
        ],
      });
      const names = ids.map((c) => toLeadSheet(c));
      const keyName = `${key.tonic.replace("#", "♯").replace(/(?<=.)b/, "♭")} ${mode}`;
      const given = print(
        alt([chordOf(codes[0] as string[]), ...Array.from({ length: n - 1 }, () => rest)]),
      ).text;
      return trialOf(piece, {}, cueOf(ctx, { replays: -1 }), {
        mode: "code",
        ui: "code",
        key,
        rns,
        chordNames: names,
        given: first,
        reference,
        // Read from the page: the reference is heard only after the answer, as the reveal.
        playFirst: false,
        answerBars: n,
        starter: `chords: note("${given}").s("${sound}")`,
        prompt: `In ${keyName}: ${names.join(", ")}, one chord a bar. Bar 1 is written: replace each ~ with three notes. A note two neighbouring chords share stays in its place; every other note moves three half steps at most.`,
      });
    }
    throw new Error("chord-voice-lead: no smooth path from the first chord");
  },
  grade(trial, response) {
    return gradeVoiceLead(trial, response);
  },
};

const diag = (
  id: Diagnostic["id"],
  bar: number,
  params: Record<string, string | number>,
  dim: Diagnostic["dim"] = "rubric",
): Diagnostic => ({ id, severity: "error", dim, where: { bar }, params: { bar, ...params } });

/**
 * Grades a written answer: the code is read with the drills' pattern model (`note`, `n` with `.scale()`, `< >`,
 * stacks, repeats in a bar), one chord a bar. All or nothing, like the gate's pass mark: bar 1 must be the given
 * chord (in any octave), every bar must have its chord's three notes, and every change must meet S5's rule.
 */
export function gradeVoiceLead(
  trial: { params: Record<string, unknown> },
  response: TrialResponse,
): TrialResult & {
  skipped?: boolean;
} {
  const base = { rtMs: response.rtMs, replays: response.replays };
  if (response.skipped) return { ...base, credit: 0, correct: false, diagnostics: [], skipped: true };
  const p = trial.params;
  const key = p.key as KeySpec;
  const rns = p.rns as string[];
  const given = p.given as number[];
  const bars = rns.length;
  const ids = rns.map((rn) => chordOfRoman(rn, key) as ChordId);
  const name = (m: number) => spellInKey(m, { key }).name;
  const fail = (diagnostics: Diagnostic[]) => ({ ...base, credit: 0, correct: false, diagnostics });
  const text = response.answer?.text?.[0];
  if (text === undefined)
    return fail([{ id: "eval.mini-parse", severity: "error", params: { line: 1, detail: "no code" } }]);
  const parsed = parseMiniCode(text, bars);
  if (!parsed.ok)
    return fail([{ id: "eval.mini-parse", severity: "error", params: { line: 1, detail: parsed.error } }]);
  // One chord a bar: every onset of a bar plays the same notes.
  const chords: number[][] = [];
  const diagnostics: Diagnostic[] = [];
  for (let b = 0; b < bars; b++) {
    const inBar = parsed.events.filter((e) => e.t >= b - 1e-9 && e.t < b + 1 - 1e-9 && e.midi !== null);
    const onsets = [...new Set(inBar.map((e) => Math.round(e.t * 960)))];
    const at = onsets.map((o) =>
      sorted(inBar.filter((e) => Math.round(e.t * 960) === o).map((e) => e.midi as number)),
    );
    const one = at[0] ?? [];
    if (at.some((c) => c.join() !== one.join()))
      diagnostics.push(
        diag("harmony.bar", b + 1, {
          exp: "one chord",
          got: `${at.length} different chords`,
          why: "Write one chord a bar.",
        }),
      );
    chords.push(one);
  }
  // Bar 1: the given voicing, in this octave or another.
  const g = sorted(given);
  const c1 = chords[0] ?? [];
  const shift = (c1[0] ?? 0) - (g[0] as number);
  if (c1.length !== g.length || shift % 12 !== 0 || c1.some((m, i) => m - (g[i] as number) !== shift))
    diagnostics.push(
      diag("harmony.bar", 1, {
        exp: g.map(name).join(" "),
        got: c1.map(name).join(" ") || "nothing",
        why: "Keep the first chord as it is written.",
      }),
    );
  // Each bar's notes are its chord's (the pcset of S5, no bass).
  chords.forEach((c, i) => {
    const want = chordPcs(ids[i] as ChordId);
    const got = new Set(c.map((m) => mod(m, 12)));
    if (c.length !== HAND_VOICED_RULE.voices)
      diagnostics.push(
        diag(
          "harmony.voice-count",
          i + 1,
          { got: c.length, exp: HAND_VOICED_RULE.voices, notes: c.map(name).join(" ") },
          "quality",
        ),
      );
    if (got.size !== want.length || !want.every((pc) => got.has(pc)))
      diagnostics.push(
        diag(
          "harmony.pcset",
          i + 1,
          {
            beatLabel: "beat 1",
            got: [...got].map((pc) => name(pc + 60).replace(/-?\d+$/, "")).join(" ") || "nothing",
            exp: `${toLeadSheet(ids[i] as ChordId)} (${want.map((pc) => name(pc + 60).replace(/-?\d+$/, "")).join(" ")})`,
          },
          "quality",
        ),
      );
  });
  for (let i = 1; i < chords.length; i++)
    for (const f of changeFaults(chords[i - 1] as number[], chords[i] as number[], name))
      if (f.kind !== "voice-count" || chords[i - 1]?.length === HAND_VOICED_RULE.voices)
        diagnostics.push(diag(`harmony.${f.kind}`, i + 1, f.params));
  return diagnostics.length === 0
    ? { ...base, credit: 1, correct: true, diagnostics: [] }
    : fail(diagnostics);
}
