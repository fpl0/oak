// Custom rubric rules of the corrections pass (before the learner starts the course): checks of the musical EFFECT a
// step asks for, where a rule that sees only the syntax let a no-op through (a `~` under hats that still play, `@1`,
// `<[one bar]>`, `.slow(1)`, `.transpose(0)`, a "second key" that is the first, `.orbit(2)` on both parts, a call
// doubled instead of answered, a "third" a sixth below, a progression whose bars are all one chord).
//
// Content uses them as `{ rule: "custom", fn: "<name>", params: { … } }` (contracts §5.6 `custom`), each listed in
// `IMPLEMENTED.customRules` and unit-tested on a right and a wrong piece in corrections-rules.test.ts. Every rule
// returns a detail line a learner can act on; the step's own label says what was asked.
import type { KeySpec, NEvent, Rat } from "@oak/content-kit";
import { R, rat } from "@oak/content-kit";
import type { ChordId } from "@oak/theory";
import {
  chordPcs,
  keyFromScaleCtx,
  METERS,
  noteToMidi,
  parseChordSymbol,
  scalePcs,
  toLeadSheet,
  triadCore,
} from "@oak/theory";
import type { ChordSlot } from "../analyze/chords.ts";
import { chordsOfRomans, seventhFamily } from "../analyze/chords.ts";
import { locAt, mod12, onsets, pitched, ratKey, simultaneities } from "../analyze/events.ts";
import { soundingNotes } from "../analyze/instrument-pitch.ts";
import { syncopation } from "../analyze/meter.ts";
import { periodOf, selectTrack, selectTracks } from "../analyze/tracks.ts";
import { isMiniLiteral, parseProgram, stringArgs } from "../lint/ast.ts";
import { readMini } from "../lint/mini.ts";
import { noteName } from "../match/common.ts";
import { envelopeOf, isFmCapable } from "../match/controls.ts";
import { drumRole, SILENT_GAIN } from "../normalize/nevent.ts";
import type { Normalized } from "../types.ts";
import type { RubricContext } from "./context.ts";
import { voicedChords } from "./harmony-rules.ts";
import { usesMethodOnTracks } from "./oak2-pitch.ts";
import { namedShift } from "./phrase-goals.ts";
import { oscillatorOf, waveParts } from "./wave-parts.ts";

/** What a custom rule returns (the `RuleEval` of rules.ts, restated to keep this module free of a cycle). */
export interface CorrectionEval {
  ok: boolean;
  /** Which choices actually sounded in a rule with alternatives. */
  matches?: string[];
  value?: number;
  target?: number;
  credit?: number;
  detail: string;
  where?: { bar?: number; beat?: number; beatLabel?: string; track?: string };
}
export type CorrectionRule = (
  n: Normalized,
  ctx: RubricContext,
  params: Record<string, unknown>,
) => CorrectionEval;

/** What the rules need from rules.ts, passed in so the two modules do not import each other. */
export interface CorrectionDeps {
  pieceSlots: (n: Normalized, track?: string, opts?: { exclude?: string }) => ChordSlot[];
  ruleKeys: (n: Normalized, ctx: RubricContext) => KeySpec[];
  pieceBars: (n: Normalized, ctx: RubricContext) => number;
  /** Whether the code uses one of these toolbox IDs, and their names for the learner (the `uses` rule's reading). */
  toolUse: (ctx: RubricContext, tools: readonly string[], n?: Normalized) => { used: boolean; label: string };
}

// --- params -----------------------------------------------------------------------------------------

const num = (p: Record<string, unknown>, k: string, d: number): number =>
  typeof p[k] === "number" && Number.isFinite(p[k]) ? (p[k] as number) : d;
const str = (p: Record<string, unknown>, k: string, d: string): string =>
  typeof p[k] === "string" && (p[k] as string).length > 0 ? (p[k] as string) : d;
const strs = (p: Record<string, unknown>, k: string): string[] | undefined =>
  Array.isArray(p[k]) && (p[k] as unknown[]).every((x) => typeof x === "string")
    ? (p[k] as string[])
    : undefined;
const nums = (p: Record<string, unknown>, k: string): number[] | undefined =>
  Array.isArray(p[k]) && (p[k] as unknown[]).every((x) => typeof x === "number")
    ? (p[k] as number[])
    : undefined;
const rats = (p: Record<string, unknown>, k: string): Rat[] | undefined =>
  Array.isArray(p[k]) &&
  (p[k] as unknown[]).every(
    (x) => Array.isArray(x) && x.length === 2 && x.every((y) => typeof y === "number") && x[1] !== 0,
  )
    ? (p[k] as [number, number][]).map(([a, b]) => rat(a, b))
    : undefined;

// --- shared helpers ---------------------------------------------------------------------------------

const plural = (k: number, word: string): string => `${k} ${word}${k === 1 ? "" : "s"}`;
/** A track for the learner: `mel`, or "your lines" for every learner track (`*`). */
const ROLE_WORDS: Record<string, string> = {
  "@melody": "the tune",
  "@bass": "the bass",
  "@drums": "the drums",
  "@chords": "the chords",
};
const trackWord = (ref: string): string =>
  ref === "*" ? "your lines" : (ROLE_WORDS[ref] ?? `\`${ref.replace(/^@/, "")}\``);

/** Bars of the events' reach, capped by the bars the grader queried. */
function windowOf(events: readonly NEvent[], ctx: RubricContext): number {
  const reach = events.reduce((m, e) => Math.max(m, R.floor(e.onset) + 1), 0);
  return Math.max(1, Math.min(ctx.bars ?? reach, reach || 1));
}
/** One pass of the line's own loop (a 1-bar groove queried for 16 bars is read as its 1 bar). */
function passBars(events: readonly NEvent[], ctx: RubricContext): number {
  return periodOf(events, 16, windowOf(events, ctx));
}
const beatOf = (ctx: RubricContext): Rat => rat(1, METERS[ctx.meter].unitsPerBar);
/** "bar 2, beat 1" (a beat's own number), "bar 2, 1&" (a place inside a beat). */
export const placeText = (at: Rat, ctx: Pick<RubricContext, "meter" | "pickup">): string => {
  const l = locAt(at, ctx);
  const label = String(l.beatLabel ?? "");
  return `bar ${l.bar}, ${/^\d+$/.test(label) ? `beat ${label}` : label}`;
};
const where = placeText;
/** What starts or still sounds in [from, to): onsets of every event, plus pitched notes held into it. */
function heardIn(events: readonly NEvent[], from: Rat, to: Rat): NEvent[] {
  return events.filter((e) => {
    const end = R.add(e.onset, e.clipDur ?? e.dur);
    if (R.lte(from, e.onset) && R.lt(e.onset, to)) return true;
    // A drum hit is heard where it starts; a pitched note for as long as it is written to last.
    return e.midi !== null && R.lt(e.onset, from) && R.lt(from, end);
  });
}
const nameOf = (e: NEvent, key: KeySpec | null): string =>
  e.midi !== null ? noteName(e.midi, key) : (e.s ?? "a sound");

// --- silent-beat ---------------------------------------------------------------------------------------

interface BusyBeat {
  from: Rat;
  got: NEvent[];
  tracks: string[];
  busyAtStart: boolean;
}

// For feedback only. Prefer a gap with fewer parts left playing, then a beat that already
// starts quietly, then fewer sounds. A tie gives no basis for marking a particular location.
function compareBusy(a: BusyBeat, b: BusyBeat): number {
  return (
    a.tracks.length - b.tracks.length ||
    Number(a.busyAtStart) - Number(b.busyAtStart) ||
    a.got.length - b.got.length
  );
}

function describeBusy({ from, got, tracks }: BusyBeat, ctx: RubricContext): string {
  const sound = (e: NEvent) => {
    const name = nameOf(e, ctx.key ?? null);
    if (R.lt(e.onset, from)) return `${name} held from ${where(e.onset, ctx)}`;
    const label = locAt(e.onset, ctx).beatLabel ?? "";
    if (/^\d+$/.test(label)) return `${name} at beat ${label}`;
    if (/^\d+&$/.test(label)) return `${name} at ${label} (halfway through the beat)`;
    return `${name} ${/^(after|between) /.test(label) ? "" : "at "}${label}`;
  };
  return tracks
    .map((track) => {
      const sounds = got.filter((e) => e.track === track).map(sound);
      return `In ${trackWord(track)}, listen for ${sounds.join(", ")}.`;
    })
    .join(" ");
}

/**
 * `silent-beat` (U01.L02 "at least one silent beat"; U02.L07 "keep the rest at the end"). A beat is silent when no
 * listed track starts a sound in it and no pitched note is still sounding there. Read on one pass of the loop.
 * params: `tracks` (default every learner track: a rest in the drums under hats that still play is no silent
 * beat); `min` silent beats (default 1); `at`: `"end"` (the last beat of the pass) or in-bar beat starts as
 * `[n, d]` cycles (`[[3, 4]]` = beat 4 of every bar), each of which must be silent.
 */
const silentBeat: CorrectionRule = (n, ctx, p) => {
  const refs = strs(p, "tracks");
  const events = refs ? selectTracks(n, refs) : n.all;
  if (events.length === 0) return { ok: false, value: 0, target: 1, detail: "nothing plays yet" };
  const beat = beatOf(ctx);
  const units = METERS[ctx.meter].unitsPerBar;
  const bars = passBars(events, ctx);
  const key = ctx.key ?? null;
  const at = p.at === "end" ? "end" : rats(p, "at");
  const busy = (from: Rat): NEvent[] => heardIn(events, from, R.add(from, beat));
  const say = (from: Rat, got: NEvent[]): string => {
    const first = got[0] as NEvent;
    const held = R.lt(first.onset, from);
    return `${where(from, ctx)} is not silent: ${nameOf(first, key)} ${held ? "still sounds there" : "plays there"}`;
  };
  if (at === "end") {
    const from = R.sub(rat(bars), beat);
    const got = busy(from);
    return got.length === 0
      ? { ok: true, detail: `the last beat (${where(from, ctx)}) is silent` }
      : {
          ok: false,
          value: 0,
          target: 1,
          detail: `${say(from, got)}; leave the last beat empty with \`~\``,
          where: locAt(from, ctx),
        };
  }
  if (at) {
    for (let b = 0; b < bars; b++)
      for (const pos of at) {
        const from = R.add(rat(b), R.frac(pos));
        const got = busy(from);
        if (got.length > 0)
          return {
            ok: false,
            value: 0,
            target: 1,
            detail: `${say(from, got)}; keep that beat empty with \`~\``,
            where: locAt(from, ctx),
          };
      }
    return {
      ok: true,
      detail: `beat ${at.map((x) => R.floor(R.mul(R.frac(x), [units, 1])) + 1).join(", ")} silent`,
    };
  }
  const min = num(p, "min", 1);
  const silent: Rat[] = [];
  const candidates: BusyBeat[] = [];
  for (let b = 0; b < bars; b++)
    for (let u = 0; u < units; u++) {
      const from = rat(b * units + u, units);
      const got = busy(from);
      if (got.length === 0) silent.push(from);
      else
        candidates.push({
          from,
          got,
          tracks: [...new Set(got.map((e) => e.track))],
          busyAtStart: got.some((e) => R.lte(e.onset, from)),
        });
    }
  const result = { ok: silent.length >= min, value: silent.length, target: min };
  const count = plural(silent.length, "silent beat");
  if (result.ok)
    return { ...result, detail: silent[0] ? `${count} (${where(silent[0], ctx)} first)` : count };
  const tracksText = refs ? refs.map(trackWord).join(", ") : "every part";
  const guidance =
    new Set(events.map((e) => e.track)).size === 1
      ? "Leave a whole beat empty, including every smaller step."
      : `A silent beat is empty in ${tracksText}. A \`~\` in one part does not silence the others.`;
  const detail = `Your loop has ${count}. Aim for at least ${min}. ${guidance}`;
  const [best, next] = candidates.sort(compareBusy);
  if (!best) return { ...result, detail };
  const example = `${where(best.from, ctx)}. ${describeBusy(best, ctx)}`;
  if (next && compareBusy(best, next) === 0)
    return { ...result, detail: `${detail} You can choose the beat. One example is ${example}` };
  return {
    ...result,
    detail: `${detail} One option is ${example}`,
    where: locAt(best.from, ctx, {
      ...(best.tracks.length === 1 ? { track: best.tracks[0] } : {}),
      noteIds: best.got.map((e) => e.id),
    }),
  };
};

// --- split-beat ----------------------------------------------------------------------------------------

/** A hit already on an "and" does not demonstrate subdivision just because it was wrapped in [ ]. */
function subdivisionHits(events: readonly NEvent[], code: string): NEvent[] {
  const parsed = parseProgram(code);
  if (!parsed.ok) return [];
  const starts = new Set<number>();
  for (const { value, contentStart } of stringArgs(parsed.ast)) {
    if (!value.includes("[")) continue;
    const { ops, atoms, error } = readMini(value, contentStart);
    if (error) continue;
    for (const group of ops.filter((op) => op.op === "sub")) {
      // Only a later item in the group can be the new hit. A rest counts as an earlier item.
      const seq = ops.some((op) => op.op === "seq" && op.start === group.start && op.end === group.end);
      if (seq) {
        const items = atoms.filter((a) => a.start > group.start && a.start < group.end);
        items.sort((a, b) => a.start - b.start);
        for (const a of items.slice(1)) if (/^[a-z]/i.test(a.text)) starts.add(a.start);
      }
      // A repeated sound in the group shares one source location, e.g. [bd*2].
      for (const op of ops) {
        if (op.op !== "repeat" || op.start <= group.start || op.end > group.end) continue;
        if (Number(code.slice(op.start, op.end).match(/\*\s*(\d+)/)?.[1]) > 1) starts.add(op.start);
      }
    }
  }
  return events.filter((e) => isDrumSound(e) && e.locs.some((loc) => starts.has(loc.from)));
}

/**
 * `split-beat` (U01.L04 "splits a beat with `[ ]`"): at least `min` (default 1) beats in which `track` (default
 * every learner track) starts a sound after the beat's own start: two or more sounds in one beat (`[sd sd]`), or
 * one off the beat (`[~ sd]`). `[hh hh hh hh]` over a whole bar is four quarter notes: no beat is split.
 */
const splitBeat: CorrectionRule = (n, ctx, p) => {
  const ref = str(p, "track", "*");
  const events = selectTrack(n, ref);
  if (events.length === 0)
    return { ok: false, value: 0, target: 1, detail: `nothing plays in ${trackWord(ref)}` };
  const units = METERS[ctx.meter].unitsPerBar;
  const bars = passBars(events, ctx);
  const min = num(p, "min", 1);
  const beatsSplit = new Set<number>();
  const check = p.halves ? subdivisionHits(events, ctx.code) : events;
  for (const o of onsets(check, { dedupe: true })) {
    if (R.floor(o) >= bars) continue;
    const pos = R.mul(o, [units, 1]);
    if (p.halves ? pos[1] === 2 : pos[1] !== 1) beatsSplit.add(R.floor(pos));
  }
  const split = beatsSplit.size;
  const first = split > 0 ? rat(Math.min(...beatsSplit), units) : null;
  const ok = split >= min;
  return {
    ok,
    value: split,
    target: min,
    detail: ok
      ? `${plural(split, "beat")} split (${where(first as Rat, ctx)} first)`
      : p.halves
        ? "no beat is split with a drum hit on the second half. Put two sounds inside the brackets, or use a rest followed by a sound"
        : `no beat is split: every sound in ${trackWord(ref)} starts on a beat. Put two sounds inside one beat, such as \`[hh hh]\` in place of one \`hh\``,
  };
};

// --- held --------------------------------------------------------------------------------------------

/**
 * `held` (U01.L05 "holds a sound with `@` or `_`"): at least `min` (default 1) sounds in `track` (default every
 * learner track) that last two beats or more, or at least twice as long as another sound of the same track in the
 * same bar. `cr@1 bd sd sd` holds nothing: every sound is one beat.
 */
const held: CorrectionRule = (n, ctx, p) => {
  const ref = str(p, "track", "*");
  const events = selectTrack(n, ref);
  if (events.length === 0)
    return { ok: false, value: 0, target: 1, detail: `nothing plays in ${trackWord(ref)}` };
  const bars = passBars(events, ctx);
  const beat = beatOf(ctx);
  const min = num(p, "min", 1);
  const inPass = events.filter((e) => R.floor(e.onset) < bars);
  const longOnes = inPass.filter((e) => {
    if (p.contrast) {
      // A hold belongs to the hit the player lengthened. An @1 on a
      // different drum, or a long empty slot, cannot lengthen this one.
      const written = e.locs.some((loc) => {
        if (!/^[a-z]/i.test(ctx.code.slice(loc.from, loc.to))) return false;
        const tail = ctx.code.slice(loc.to).replace(/^(\s*\])+/, "");
        if (/^\s*_/.test(tail)) return true;
        const weight = /^\s*@\s*(\d+(?:\.\d+)?)/.exec(tail)?.[1];
        return weight !== undefined && Number(weight) > 1;
      });
      if (!written || !inPass.some((o) => R.floor(o.onset) === R.floor(e.onset) && R.lt(o.dur, e.dur)))
        return false;
    }
    if (R.lte(R.mul(beat, [2, 1]), e.dur)) return true;
    const sameBar = inPass.filter(
      (o) => o !== e && o.track === e.track && R.floor(o.onset) === R.floor(e.onset),
    );
    return sameBar.some((o) => R.lte(R.mul(o.dur, [2, 1]), e.dur));
  });
  const ok = longOnes.length >= min;
  const first = longOnes[0];
  return {
    ok,
    value: longOnes.length,
    target: min,
    detail: ok
      ? `${plural(longOnes.length, "held sound")} (${where((first as NEvent).onset, ctx)}: ${nameOf(first as NEvent, ctx.key ?? null)})`
      : p.contrast
        ? "Mix a longer sound with a shorter one. `@1` keeps a sound one step long; write `@2` or more, or put `_` after it. Try `cr@2 bd sd`"
        : `no sound lasts longer than the others: each one takes one step of its bar. \`@1\` keeps a sound one step long; write \`@2\` or more, or \`_\` after it`,
  };
};

// --- bars-differ ---------------------------------------------------------------------------------------

/**
 * `bars-differ` (U01.L07 "changes a bar with `< >`"): `track` (default every learner track) plays at least `min`
 * (default 2) different bars before its loop repeats. `<[~ sd ~ sd]>` holds one choice: every bar is the same.
 */
const barsDiffer: CorrectionRule = (n, ctx, p) => {
  const ref = str(p, "track", "*");
  const events = selectTrack(n, ref);
  if (events.length === 0)
    return { ok: false, value: 0, target: 1, detail: `nothing plays in ${trackWord(ref)}` };
  const min = num(p, "min", 2);
  const bars = passBars(events, ctx);
  // The song may be four bars while one part loops every bar. Listen to the named
  // part at the song's actual ending, even when another line sets its length.
  if (p.last === true || p.pair === true) {
    const length = ctx.totalBars ?? passBars(n.all, ctx);
    const line: string[][] = Array.from({ length }, () => []);
    for (const e of events) {
      const row = line[R.floor(e.onset)];
      const time = ratKey(R.frac(e.onset));
      if (p.last === true) {
        if (e.drum !== undefined) row?.push(`${time}:${e.s}`);
      } else if (e.midi !== null) {
        row?.push(`${time}:${e.midi}:${ratKey(e.dur)}`);
      }
    }
    if (p.last === true) {
      const end = line.at(-1) ?? [];
      const before = new Set(line.at(-2));
      if (p.fill && length > 1) {
        const beats = onsets(
          events.filter((e) => e.drum && R.floor(e.onset) === length - 1),
          { dedupe: true },
        );
        if (!before.size || beats.length < 2)
          return {
            ok: false,
            value: 0,
            target: 1,
            detail: !before.size
              ? `Play a beat in bar ${length - 1} so you can hear how the fill answers it.`
              : `Give the fill in bar ${length} at least two hits at different times. Try two quick taps on the last beat.`,
            where: locAt(rat(!before.size ? length - 2 : length - 1), ctx),
          };
      }
      const ok = length > 1 && end.some((hit) => !before.has(hit));
      return {
        ok,
        value: Number(ok),
        target: 1,
        detail: ok
          ? `The drums play a fill in bar ${length}.`
          : length < 2
            ? "The groove repeats after one bar. Copy one drum bar into four [ ] groups inside `< >`. Change a hit in the fourth group."
            : `In bar ${length}, add a hit or change a drum or its timing so the fill stands out from bar ${length - 1}.`,
      };
    }
    // C1. A two-bar shape can start late, repeat exactly, or develop over all four
    // bars. A different note length, pitch or onset is enough to hear the answer.
    const pair = line.findIndex((a, i) => {
      const b = line[i + 1];
      return a.length > 0 && b && b.length > 0 && a.slice().sort().join(",") !== b.slice().sort().join(",");
    });
    return {
      ok: pair >= 0,
      value: Number(pair >= 0),
      target: 1,
      detail:
        pair >= 0
          ? `The riff changes across bars ${pair + 1} and ${pair + 2}.`
          : "Give the riff two neighbouring bars with notes in both. Keep a little of the first bar and change a pitch, timing or length in the second.",
    };
  }
  const ok = bars >= min;
  if (ok && p.fourth) {
    // A two-bar answer repeated twice can fill bar 4 as well.
    const drumHits = (bar: number) => events.filter((e) => e.drum && R.floor(e.onset) === bar);
    const key = (e: NEvent) => `${ratKey(R.frac(e.onset))}:${e.s}`;
    const before = new Set(drumHits(2).map(key));
    const end = drumHits(3);
    const varied = end.some((e) => !before.has(key(e)));
    const noteCount = onsets(end, { dedupe: true }).length;
    if (!before.size || !varied || noteCount < 2)
      return {
        ok: false,
        value: 0,
        target: 1,
        detail:
          "Play drums in bar 3. In bar 4, use at least two hits at different times and add a new hit or change a drum. Try `[sd sd]` on beat 4",
        where: locAt(rat(3), ctx),
      };
    return { ok: true, value: 1, target: 1, detail: "A new hit in bar 4 answers the groove in bar 3" };
  }
  return {
    ok,
    value: bars,
    target: min,
    detail: ok
      ? `${trackWord(ref)} change${ref === "*" ? "" : "s"} over a ${bars}-bar loop`
      : `every bar of ${trackWord(ref)} plays the same thing: a \`< >\` with one choice repeats it. Put two or more bars inside \`< >\``,
  };
};

// --- speed-change --------------------------------------------------------------------------------------

/** The factors written in `.slow(…)`, `.fast(…)`, `.hurry(…)` calls, comments left out. */
export function speedFactors(code: string): { fn: string; arg: string; values: number[] | null }[] {
  const clean = code.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "");
  const out: { fn: string; arg: string; values: number[] | null }[] = [];
  const re = /\.(slow|fast|hurry)\s*\(\s*([^()]*?)\s*\)/g;
  for (let m = re.exec(clean); m; m = re.exec(clean)) {
    const arg = m[2] as string;
    const quoted = /^(["'`])(.*)\1$/.exec(arg);
    const text = quoted ? (quoted[2] as string) : arg;
    // Numbers, fractions and mini-notation atoms; anything else (a variable, a signal) cannot be read.
    if (!/^[\d\s./<>[\]~!*,]+$/.test(text) || text.trim() === "") {
      out.push({ fn: m[1] as string, arg, values: null });
      continue;
    }
    const values = (text.match(/\d+(?:\.\d+)?(?:\s*\/\s*\d+(?:\.\d+)?)?/g) ?? []).map((t) => {
      const [a, b] = t.split("/").map((x) => Number(x.trim()));
      return b === undefined ? (a as number) : (a as number) / b;
    });
    out.push({ fn: m[1] as string, arg, values: quoted ? values : values.slice(0, 1) });
  }
  return out;
}

/** A labelled line of the code (`kick: …` and its indented continuation), or the whole code when it has no label. */
function codeBlocks(code: string): { label: string | null; text: string }[] {
  const clean = code.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "");
  const out: { label: string | null; text: string }[] = [];
  let cur: { label: string | null; text: string } = { label: null, text: "" };
  for (const line of clean.split("\n")) {
    const m = /^([A-Za-z_$][\w$]*)\s*:(?!:)/.exec(line);
    if (m) {
      out.push(cur);
      cur = { label: m[1] as string, text: line };
    } else if (cur.label !== null && /^\s/.test(line)) cur.text += `\n${line}`;
    else {
      out.push(cur);
      cur = { label: null, text: line };
    }
  }
  out.push(cur);
  return out.filter((b) => b.text.trim() !== "");
}

/** A tempo factor that is heard as a new feel: half-time, double-time, 1.5 … not 1.01 (|log2 f| ≥ 0.4). */
const FELT_SPEED = 0.4;
const felt = (f: number): boolean => f > 0 && Math.abs(Math.log2(f)) >= FELT_SPEED;

/**
 * `speed-change` (U01.L09 "`.slow(2)` for half-time or `.fast(2)` for double-time"): at least `min` (default 1)
 * heard lines whose `.slow()` / `.fast()` / `.hurry()` calls, taken together, change their speed by a factor you
 * can feel (2, ½, 1.5; not 1 or 1.01). `.slow(2).fast(2)` cancels out; a line that is muted (`_x:`), silent
 * (`.gain(0)`, only rests) or masked does not count. A factor written as a variable or a signal counts (it cannot
 * be read without playing), and so does a call outside a labelled line (a `const` a line plays).
 */
const speedChange: CorrectionRule = (n, ctx, p) => {
  const min = num(p, "min", 1);
  const heard = (label: string | null): boolean => {
    if (label === null) return true;
    if (label.startsWith("_")) return false;
    if (label === "$") return Object.entries(n.byTrack).some(([t, es]) => /^\$\d*$/.test(t) && es.length > 0);
    return (n.byTrack[label]?.length ?? 0) > 0;
  };
  let real = 0;
  let still: { fn: string; arg: string } | null = null;
  let silent: string | null = null;
  for (const b of codeBlocks(ctx.code)) {
    const calls = speedFactors(b.text);
    if (calls.length === 0) continue;
    if (!heard(b.label)) {
      silent ??= b.label;
      continue;
    }
    let net = 1;
    let changes = false;
    for (const c of calls) {
      if (c.values === null) changes = true;
      else if (c.values.length > 1) changes ||= c.values.some((v) => felt(c.fn === "slow" ? 1 / v : v));
      else if (c.values.length === 1)
        net *= c.fn === "slow" ? 1 / (c.values[0] as number) : (c.values[0] as number);
    }
    if (changes || felt(net)) real++;
    else still ??= calls.length === 1 ? (calls[0] as { fn: string; arg: string }) : { fn: "", arg: "" };
  }
  const ok = real >= min;
  return {
    ok,
    value: real,
    target: min,
    detail: ok
      ? `${plural(real, "line")} changes speed`
      : still && still.fn !== ""
        ? `\`.${still.fn}(${still.arg})\` keeps the speed it had, or nearly: a factor of 1 changes nothing you can feel. Use \`.slow(2)\` for half-time or \`.fast(2)\` for double-time`
        : still
          ? "the speed calls on that line cancel out: `.slow(2).fast(2)` plays it as fast as before. Keep one of them"
          : silent !== null
            ? `the line that changes speed (\`${silent}\`) is not heard: it is muted, silent or only rests. Add \`.slow(2)\` or \`.fast(2)\` to a line that plays`
            : "no line changes speed yet: add `.slow(2)` or `.fast(2)` to one",
  };
};

// --- transposed-copy -----------------------------------------------------------------------------------

/** A note() before s("bd") still plays a drum sample. */
export const isDrumSound = (e: NEvent) => !!e.drum || (e.s !== undefined && !!drumRole(e.s));

interface Unit {
  track: string;
  /** First bar of the unit (0-based). */
  bar: number;
  /** Onset in the unit → MIDI notes there, ascending. */
  times: string[];
  midis: number[][];
  /** The sounds (`s`) the unit plays. */
  sounds: Set<string>;
  /** The key each onset is read in (its own `.scale()`, else the key of its bar). */
  keys: (KeySpec | null)[];
}
function unitsOf(
  events: readonly NEvent[],
  bars: number,
  unitBars = 1,
  keyAt: (e: NEvent) => KeySpec | null = () => null,
): Unit[] {
  const out: Unit[] = [];
  const byTrack = new Map<string, NEvent[]>();
  for (const e of pitched(events)) byTrack.set(e.track, [...(byTrack.get(e.track) ?? []), e]);
  for (const [track, list] of byTrack)
    for (let b = 0; b + unitBars <= bars; b += unitBars) {
      const here = list.filter((e) => R.floor(e.onset) >= b && R.floor(e.onset) < b + unitBars);
      if (here.length === 0) continue;
      const at = new Map<string, NEvent[]>();
      const pos = new Map<string, Rat>();
      for (const e of here) {
        const rel = R.sub(e.onset, rat(b));
        const k = ratKey(rel);
        at.set(k, [...(at.get(k) ?? []), e]);
        pos.set(k, rel);
      }
      const keys = [...at.keys()].sort((x, y) => R.cmp(pos.get(x) as Rat, pos.get(y) as Rat));
      const sorted = keys.map((k) =>
        [...(at.get(k) as NEvent[])].sort((x, y) => (x.midi as number) - (y.midi as number)),
      );
      out.push({
        track,
        bar: b,
        times: keys,
        midis: sorted.map((es) => es.map((e) => e.midi as number)),
        sounds: new Set(here.map((e) => e.s ?? "triangle")),
        keys: sorted.map((es) => keyAt(es[0] as NEvent)),
      });
    }
  return out;
}
/** The note's place on its key's ladder of scale steps (7 to the octave), or `null` for a note outside the key. */
function stepIndex(midi: number, key: KeySpec | null): number | null {
  if (!key) return null;
  const pcs = [...new Set(scalePcs(key).map(mod12))].sort((a, b) => a - b);
  const i = pcs.indexOf(mod12(midi));
  return i < 0 ? null : pcs.length * Math.floor(midi / 12) + i;
}
/**
 * The constant interval that moves `a` onto `b`, or `null` when no single interval does. In half steps; with
 * `diatonic`, in scale steps of each note's key (C E G moved up a step is D F A).
 */
function shiftBetween(a: Unit, b: Unit, sameRhythm: boolean, diatonic = false): number | null {
  if (a.midis.length !== b.midis.length || a.midis.length === 0) return null;
  if (sameRhythm && a.times.join() !== b.times.join()) return null;
  const val = (u: Unit, i: number, j: number): number | null => {
    const m = u.midis[i]?.[j] as number;
    return diatonic ? stepIndex(m, u.keys[i] ?? null) : m;
  };
  const a0 = val(a, 0, 0);
  const b0 = val(b, 0, 0);
  if (a0 === null || b0 === null) return null;
  const k = b0 - a0;
  for (let i = 0; i < a.midis.length; i++) {
    const x = a.midis[i] as number[];
    const y = b.midis[i] as number[];
    if (x.length !== y.length) return null;
    for (let j = 0; j < x.length; j++) {
      const p = val(a, i, j);
      const q = val(b, i, j);
      if (p === null || q === null || q - p !== k) return null;
    }
  }
  return k;
}

/** The size stays constant while major and minor colours may alternate.
 * The in-key goal is separate. Comparing indices in two independent scales
 * can reward a different sounding interval, or reject a borrowed note. */
function movingInterval(a: Unit, b: Unit): number | null {
  if (a.times.join() !== b.times.join()) return null;
  let distance: number | null = null;
  for (const [i, left] of a.midis.entries()) {
    const right = b.midis[i];
    if (!right || right.length !== left.length) return null;
    for (const [j, first] of left.entries()) {
      const second = right[j] as number;
      const prevA = a.midis[i - 1]?.[j];
      const prevB = b.midis[i - 1]?.[j];
      if (
        prevA !== undefined &&
        prevB !== undefined &&
        Math.sign(first - prevA) !== Math.sign(second - prevB)
      )
        return null;
      const semis = second - first;
      const size = Math.abs(semis);
      if (![0, 3, 4, 8, 9].includes(size)) return null;
      const steps = Math.sign(semis) * (size <= 4 ? 2 : 5);
      if (distance !== null && steps !== distance) return null;
      distance = steps;
    }
  }
  return distance;
}

/**
 * `transposed-copy` (U02.L05 "play it again higher or lower"; U04.L04 "every distance keeps its size"): a bar of
 * one line comes back, in a later bar or on another line, with every note moved by the same interval of at least
 * `minSemis` (default 1) half steps. params: `track` (default every pitched learner track), `min` copies (default
 * 1), `rhythm`: `"same"` (default: the copy keeps the rhythm) or `"any"`. `.transpose(0)` moves nothing.
 *
 * Leftovers of the corrections pass, each optional:
 * - `unitBars` (default 1): the unit compared is this many bars, starting on a multiple of it (U03.L10: bars 3–4
 *   answer bars 1–2 with ONE move for both bars, so `[5 5 5 7] [1 0 1 2]` is no answer).
 * - `steps: "diatonic"`: the move is counted in scale steps of each note's key (a tonal sequence: `n` numbers
 *   moved by the same amount); `minSemis` then counts steps. `"either"`: in scale steps, or else in half steps
 *   (an exact transposition out of the key), as `motif-reuse` reads `shape: "either"`.
 * - `pairs: [[from, to], …]` (1-based bars where the units start): only these copies count (U03.L11: bar 5 brings
 *   back bar 1, not bar 2 or 3). `fromTrack` and `toTrack` pin the parts that trade an idea.
 * - `hook: true`: a moving motif in a later bar. Read a two-bar hook over four bars, but reject one-bar loops.
 * - `movingPair: true`: compare two moving voices in the same bar (U04.L01). Each needs a change of pitch.
 * - `namedHarmony: true`: match the sounding displacement to the named transpositions on the two voices.
 *   This and `movingPair` imply `soundingVoices`, which also reads pitch changes on samples.
 * - `together: true`: only a copy on ANOTHER line in the SAME bars counts (a doubling, U02.L06); `semis` lists
 *   the moves allowed (`[0, 12, -12]`: the same height or an octave apart), `otherSound: true` asks the copy to
 *   play other sounds than the line it doubles, and `minRatio` the share of the bars with a pitched note that are
 *   doubled (default: `min` copies). With `semis` that leave out 0 the copy is a harmony (U04.L02), and the
 *   learner reads about a harmony, not a doubling.
 * - `alone: true` (corrections gate): the copy is what its bar plays (U04.L04: bar 2 answers bar 1; a copy on a
 *   second line under a bar 2 of another shape, heard at the same time, is no answer).
 */
const transposedCopy: (deps: CorrectionDeps) => CorrectionRule = (deps) => (n, ctx, p) => {
  const ref = str(p, "track", "*");
  const movingPair = p.movingPair === true;
  const named = p.namedHarmony === true;
  const voices = movingPair || named || p.soundingVoices === true;
  const piece = voices ? soundingNotes(n) : n;
  const notes = pitched(selectTrack(piece, ref));
  const events = voices ? notes.filter((e) => !isDrumSound(e) && e.gain > SILENT_GAIN) : notes;
  if (events.length === 0) return { ok: false, value: 0, target: 1, detail: "no pitched notes yet" };
  const duet = movingPair || named;
  if (duet && new Set(events.map((e) => e.track)).size < 2)
    return {
      ok: false,
      detail: "Only one line plays pitches. Give the second voice its own notes and listen to it alone first",
    };
  const minSemis = num(p, "minSemis", 1);
  const min = num(p, "min", 1);
  const same = str(p, "rhythm", "same") !== "any";
  const unitBars = Math.max(1, Math.round(num(p, "unitBars", 1)));
  const stepsMode = str(p, "steps", "semitones");
  const diatonic = stepsMode === "diatonic" || stepsMode === "either";
  const together = p.together === true;
  const otherSound = p.otherSound === true;
  const alone = p.alone === true;
  const hook = p.hook === true;
  const fromTrack = str(p, "fromTrack", duet && n.byTrack.mel ? "mel" : "");
  const toTrack = str(p, "toTrack", duet && n.byTrack.vox ? "vox" : "");
  const allowed = nums(p, "semis");
  const pairs = Array.isArray(p.pairs)
    ? (p.pairs as unknown[])
        .filter(
          (x): x is [number, number] =>
            Array.isArray(x) && x.length === 2 && x.every((y) => typeof y === "number"),
        )
        .map(([a, b]) => [a - 1, b - 1] as [number, number])
    : null;
  const minRatio = typeof p.minRatio === "number" ? (p.minRatio as number) : null;
  const ruleKeys = diatonic ? deps.ruleKeys(n, ctx) : [];
  const keyAt = (e: NEvent): KeySpec | null =>
    (e.scaleCtx ? keyFromScaleCtx(e.scaleCtx) : null) ??
    ruleKeys[Math.max(0, Math.min(ruleKeys.length - 1, R.floor(e.onset)))] ??
    ctx.key ??
    null;
  // One pass of the piece's loop (a 2-bar riff played 4 times is read as its 2 bars, so a repeat is no copy).
  const own = passBars(hook ? events : selectTrack(piece, "*"), ctx);
  if (hook && own === 1)
    return {
      ok: false,
      value: 0,
      target: min,
      detail: "Give the hook a contrasting bar before it comes round again",
    };
  const pass = hook ? Math.max(4, own) : own;
  // A hook must change pitch class. Two voices can move by octave jumps.
  const units = unitsOf(events, pass, unitBars, keyAt).filter(
    (unit) =>
      (!hook && !movingPair) ||
      new Set(unit.midis.map((slot) => (hook ? mod12(slot[slot.length - 1] as number) : slot.at(-1)))).size >=
        2,
  );
  const fits = (k: number): boolean => (allowed ? allowed.includes(k) : Math.abs(k) >= minSemis);
  if (!movingPair && fromTrack && !units.some((u) => u.track === fromTrack))
    return {
      ok: false,
      detail: `Play the original tune on ${trackWord(fromTrack)} first`,
      where: locAt(rat(0), ctx, { track: fromTrack }),
    };
  // For U02.L05, the written pitches on the copy must become the heard
  // pitches by the same shift. A hand-written answer plus transpose(0)
  // elsewhere doesn't show how to use the tool.
  const shifted = (u: Unit, amount: number) =>
    events
      .filter((e) => e.track === u.track && R.floor(e.onset) === u.bar)
      .every((e) => {
        const loc = e.locs.at(-1);
        if (!loc) return false;
        const token = ctx.code.slice(loc.from, loc.to);
        const written = /^\d+$/.test(token) ? Number(token) : noteToMidi(token);
        return written !== null && written + amount === e.midi;
      });
  if (
    p.moveRiff &&
    !units.some((u) => u.track === fromTrack && new Set(u.midis.flat()).size >= 2 && u.times.length >= 2)
  )
    return {
      ok: false,
      detail: "Play two different pitches in one bar on `mel:` before you make the copy",
      where: locAt(rat(0), ctx, { track: fromTrack }),
    };
  // A riff can be written by hand or with transpose. The learner needs
  // a melodic interval to preserve, even if they choose to leave space.
  const moves = (u: Unit) => u.times.length >= 2 && new Set(u.midis.map((slot) => slot.at(-1))).size >= 2;
  if (p.movingPhrase && !units.some((u) => u.bar === 0 && moves(u)))
    return {
      ok: false,
      detail:
        "Start with two different notes in succession. Keep the distance between them when you move the phrase",
      where: locAt(rat(0), ctx),
    };
  const copies = new Set<string>();
  const coveredBars = new Set<number>();
  const shifts = new Map<string, number | null>();
  if (named)
    for (const track of new Set(events.map((e) => e.track)))
      shifts.set(
        track,
        namedShift(
          track,
          events.filter((e) => e.track === track),
          ctx.code,
        ),
      );
  let missingName = false;
  let k0: number | null = null;
  let k0Steps = false;
  let sameOnly = false;
  let sameSound: { a: Unit; b: Unit } | null = null;
  let notAllowed: { a: Unit; b: Unit; k: number } | null = null;
  for (let i = 0; i < units.length; i++)
    for (let j = 0; j < units.length; j++) {
      if (i === j) continue;
      const a = units[i] as Unit;
      const b = units[j] as Unit;
      if ((fromTrack && a.track !== fromTrack) || (toTrack && b.track !== toTrack)) continue;
      if (hook && b.bar <= a.bar) continue;
      if (p.movingPhrase && (!moves(a) || !moves(b))) continue;
      if (together) {
        if (b.bar !== a.bar || b.track === a.track || (!fromTrack && !toTrack && j < i)) continue;
      } else {
        // The copy comes later, or at the same time on another line.
        if (b.bar < a.bar || (b.bar === a.bar && b.track === a.track)) continue;
        if (!fromTrack && b.bar === a.bar && j < i) continue;
        // `alone` (corrections gate, U04.L04 "answer it in bar 2"): the answer is what that bar plays; a copy
        // under another line that plays a different shape at the same time is no answer.
        if (
          alone &&
          units.some(
            (u) =>
              u !== b &&
              u !== a &&
              u.bar === b.bar &&
              shiftBetween(a, u, same, false) === null &&
              shiftBetween(b, u, same, false) === null,
          )
        )
          continue;
      }
      if (pairs && !pairs.some(([x, y]) => x === a.bar && y === b.bar)) continue;
      let k = movingPair ? movingInterval(a, b) : diatonic ? shiftBetween(a, b, same, true) : null;
      const inSteps = k !== null;
      if (!movingPair && k === null && stepsMode !== "diatonic") k = shiftBetween(a, b, same, false);
      if (k === null) continue;
      if (fits(k)) {
        if (named) {
          const first = shifts.get(a.track);
          const second = shifts.get(b.track);
          if (first == null || second == null || second - first !== k) {
            missingName = true;
            continue;
          }
        }
        if (p.moveRiff) {
          if (new Set(a.midis.flat()).size < 2 || a.times.length < 2) continue;
          if (!shifted(b, k) && !(a.bar === b.bar && shifted(a, -k))) continue;
        }
        if (otherSound && [...b.sounds].some((s) => a.sounds.has(s))) {
          sameSound ??= { a, b };
          continue;
        }
        copies.add(`${b.track}|${b.bar}`);
        for (let x = 0; x < unitBars; x++) coveredBars.add(b.bar + x);
        if (k0 === null) {
          k0 = k;
          k0Steps = inSteps;
        }
      } else {
        if (k === 0 && (b.bar !== a.bar || b.track !== a.track)) sameOnly = true;
        notAllowed ??= { a, b, k };
      }
    }
  const unitText = (bar: number): string =>
    unitBars === 1 ? `bar ${bar + 1}` : `bars ${bar + 1}–${bar + unitBars}`;
  const moveText = (k: number): string =>
    k0Steps
      ? `${Math.abs(k)} step${Math.abs(k) === 1 ? "" : "s"} ${k > 0 ? "higher" : "lower"}`
      : `${Math.abs(k)} half step${Math.abs(k) === 1 ? "" : "s"} ${k > 0 ? "higher" : "lower"}`;
  if (together) {
    // A harmony (corrections gate, U04.L02): the allowed moves leave out the unison, so the copy is a second voice.
    const harmony = allowed !== undefined && !allowed.includes(0);
    const playing = new Set(
      units
        .filter((u) => !fromTrack || u.track === fromTrack || (named && (!toTrack || u.track === toTrack)))
        .flatMap((u) => Array.from({ length: unitBars }, (_, x) => u.bar + x)),
    );
    const ratio = playing.size === 0 ? 0 : coveredBars.size / playing.size;
    const ok = minRatio !== null ? ratio >= minRatio - 1e-9 : copies.size >= min;
    if (!ok && missingName)
      return {
        ok: false,
        detail:
          "The lines move together. Name the distance in quotes inside `.transpose()` on the harmony line and keep it the same throughout",
      };
    if (movingPair && !ok) {
      return {
        ok: false,
        detail: sameOnly
          ? "The lines play the same notes. Move the second line up or down by the same number of scale steps"
          : "Start with a bar where both lines move. Keep the rests together and count the distance between each pair, including both notes",
      };
    }
    const pair = [...copies][0]?.split("|")[0];
    const kText = (k: number): string =>
      k % 12 === 0
        ? `${k === 0 ? "at the same height" : `${Math.abs(k / 12) === 1 ? "an octave" : "two octaves"} ${k > 0 ? "above" : "below"}`}, which only doubles it`
        : `${moveText(k)}, a distance this step does not count`;
    return {
      ok,
      value: minRatio !== null ? ratio : copies.size,
      target: minRatio ?? min,
      detail: ok
        ? harmony
          ? `${trackWord(pair ?? "copy")} follows the line ${moveText(k0 as number)} in ${plural(coveredBars.size, "bar")}`
          : `${trackWord(pair ?? "copy")} doubles the line in ${plural(coveredBars.size, "bar")}`
        : copies.size > 0
          ? harmony
            ? `the harmony moves with the line in ${coveredBars.size} of its ${plural(playing.size, "bar")}: keep every note of it with the line, the same distance away, all the way through`
            : `the line is doubled in ${coveredBars.size} of its ${plural(playing.size, "bar")}: double it all the way through`
          : sameSound
            ? `${trackWord(sameSound.b.track)} doubles ${trackWord(sameSound.a.track)} on the same sound: give the copy another sound with \`.s()\``
            : harmony && notAllowed
              ? `${trackWord(notAllowed.b.track)} moves with ${trackWord(notAllowed.a.track)} ${kText(notAllowed.k)}: put it a 3rd, a 4th, a 5th or a 6th away`
              : harmony
                ? "no line moves with the riff: a harmony plays every note of it, in its rhythm and at the same time, on a second line a named distance away"
                : "no line doubles another: a doubling plays the same notes, in the same rhythm, at the same time on a second line, at the same height or an octave apart",
    };
  }
  const ok = copies.size >= min;
  if (hook)
    return {
      ok,
      value: copies.size,
      target: min,
      detail: ok
        ? "The hook returns in a later bar"
        : minSemis === 0
          ? "Write a bar with two different note names and bring its shape back in a later bar"
          : "Bring the hook back higher or lower by moving each note the same number of steps",
    };
  // `.transpose(0)` (or `"0"`) in the code: the copy it was meant to make sounds where the riff does.
  const zero = /\.transpose\(\s*(["'`]?)\s*0\s*\1\s*\)/.test(ctx.code.replace(/\/\/[^\n]*/g, ""));
  if (pairs) {
    const [from, to] = pairs[0] as [number, number];
    const repeats = to >= pass && pass < windowOf(selectTrack(n, "*"), ctx);
    return {
      ok,
      value: copies.size,
      target: min,
      detail: ok
        ? `${unitText(to)} bring${unitBars === 1 ? "s" : ""} back ${unitText(from)}${k0 ? `, ${moveText(k0)}` : " as it was"}`
        : toTrack && minSemis === 0
          ? `Start ${unitText(to)} with the rhythm and shape of ${unitText(from)}, at the same height or moved together`
          : repeats || sameOnly
            ? `${unitText(to)} play${unitBars === 1 ? "s" : ""} ${unitText(from)} again at the same height: move every note by the same amount`
            : `${unitText(to)} do${unitBars === 1 ? "es" : ""} not bring back ${unitText(from)}: keep the rhythm and move every note by the same ${diatonic ? "number of scale steps (in `n`, add the same amount to every number)" : "number of half steps"}`,
    };
  }
  return {
    ok,
    value: copies.size,
    target: min,
    detail: ok
      ? `the riff comes back ${moveText(k0 as number)}`
      : sameOnly || zero
        ? "the riff comes back at the same pitch: `.transpose(0)` moves nothing. Move the copy up or down by a number of half steps"
        : `no bar comes back moved: a copy keeps the riff's ${same ? "rhythm and " : ""}shape, with every note moved by the same number of half steps`,
  };
};

// --- distinct-keys -------------------------------------------------------------------------------------

/**
 * `distinct-keys` (U03.L05 "visit a second key"): the pitched notes of `track` (default every learner line) are in at least `min`
 * (default 2) different keys, read from their own `.scale()` (else the key of each bar). `<C4:major!2
 * C4:major!2>` names one key twice. `differentNotes: true` asks for different notes too (C major and A minor
 * then count once).
 */
const distinctKeys: (deps: CorrectionDeps) => CorrectionRule = (deps) => (n, ctx, p) => {
  const min = num(p, "min", 2);
  // Corrections gate (AS-06): `track` (default every learner line); U03.L05 reads the tune, not a bass line.
  const ref = str(p, "track", "*");
  const notes = pitched(selectTrack(n, ref));
  if (notes.length === 0)
    return {
      ok: false,
      value: 0,
      target: min,
      detail: `no pitched notes${ref === "*" ? "" : ` in ${trackWord(ref)}`} yet`,
    };
  const byNotes = p.differentNotes === true;
  const seen = new Map<string, string>();
  const add = (k: KeySpec | null): void => {
    if (!k) return;
    const pcs = [...scalePcs(k)]
      .map(mod12)
      .sort((a, b) => a - b)
      .join(",");
    const id = byNotes ? pcs : `${mod12(scalePcs(k)[0] as number)}|${k.mode}`;
    if (!seen.has(id)) seen.set(id, `${k.tonic} ${k.mode}`);
  };
  const ctxKeys = notes.map((e) => e.scaleCtx).filter((s): s is string => typeof s === "string");
  if (ctxKeys.length > 0) for (const s of new Set(ctxKeys)) add(keyFromScaleCtx(s));
  else {
    const keys = deps.ruleKeys(n, ctx);
    for (const e of notes) add(keys[Math.max(0, Math.min(keys.length - 1, R.floor(e.onset)))] ?? null);
  }
  const names = [...seen.values()];
  const ok = names.length >= min;
  return {
    ok,
    value: names.length,
    target: min,
    detail: ok
      ? `${names.length} keys: ${names.join(", ")}`
      : `the tune stays in ${names[0] ?? "one key"}: every \`.scale()\` names the same key. Make one of them another key, such as \`G4:major\``,
  };
};

// --- orbits-differ -------------------------------------------------------------------------------------

/**
 * `orbits-differ` (A1.L04 "two rooms"): tracks `a` and `b` never share an orbit, so their reverb and delay are
 * apart. An event without `.orbit()` is on orbit 1. `.orbit(2)` on both, or on a third part, keeps them together.
 */
const orbitsDiffer: CorrectionRule = (n, _ctx, p) => {
  if (p.own === true) {
    // An explicitly moved part needs an orbit that no other audible line
    // uses. Ignore muted lines and calls later overwritten by another orbit.
    const parts = new Map<string, Set<string>>();
    for (const e of n.all) {
      const routes = parts.get(e.track) ?? new Set<string>();
      routes.add(String(e.controls?.orbit ?? 1));
      parts.set(e.track, routes);
    }
    if (parts.size > 1)
      for (const [part, routes] of parts) {
        if (routes.has("1")) continue;
        const shared = [...parts].some(
          ([other, used]) => other !== part && [...routes].some((route) => used.has(route)),
        );
        if (!shared) return { ok: true, detail: `${trackWord(part)} has its own orbit` };
      }
    return { ok: false, detail: "Give one audible part an orbit the others do not use." };
  }
  const a = str(p, "a", "");
  const b = str(p, "b", "");
  if (!a || !b) return { ok: false, detail: "the rule needs two tracks, `a` and `b`" };
  const orbitsOf = (ref: string): Set<string> =>
    new Set(selectTrack(n, ref).map((e) => String(e.controls?.orbit ?? 1)));
  const oa = orbitsOf(a);
  const ob = orbitsOf(b);
  if (typeof p.maxOrbit === "number") {
    const max = p.maxOrbit;
    for (const [part, routes] of [
      [a, oa],
      [b, ob],
    ] as const) {
      if (
        [...routes].some(
          (route) => !Number.isInteger(Number(route)) || Number(route) < 1 || Number(route) > max,
        )
      )
        return { ok: false, detail: `Use a whole orbit number from 1 to ${max} on ${trackWord(part)}.` };
    }
  }
  if (oa.size === 0 || ob.size === 0)
    return { ok: false, detail: `nothing plays in ${trackWord(oa.size === 0 ? a : b)}` };
  const shared = [...oa].filter((o) => ob.has(o));
  return shared.length === 0
    ? {
        ok: true,
        detail: `${trackWord(a)} on orbit ${[...oa].join(", ")}, ${trackWord(b)} on ${[...ob].join(", ")}`,
      }
    : {
        ok: false,
        value: 0,
        target: 1,
        detail: `${trackWord(a)} and ${trackWord(b)} share orbit ${shared[0]}, so they share one reverb: give one of them an \`.orbit()\` the other does not use`,
      };
};

// --- call-response -------------------------------------------------------------------------------------

/**
 * `call-response` (U07.L07 "two parts that take turns"): tracks `a` and `b` each play, and they start notes together
 * in at most `maxOverlap` (default 0.25) of the beats where either of them starts one; each has at least
 * `minTurns` (default 1) beats of its own. `unit: "bar"` reads whole bars instead of beats. Copying the call onto a
 * second line doubles it: they play together everywhere. `held` counts notes ringing over a beat as well.
 * `handoffBar` instead asks for two equal-length phrases, the reply starting in the named bar.
 */
const callResponse: CorrectionRule = (n, ctx, p) => {
  const a = str(p, "a", "");
  const b = str(p, "b", "");
  if (!a || !b) return { ok: false, detail: "the rule needs two tracks, `a` and `b`" };
  const ea = selectTrack(n, a);
  const eb = selectTrack(n, b);
  if (ea.length === 0 || eb.length === 0)
    return {
      ok: false,
      value: 0,
      target: 1,
      detail: `nothing plays in ${trackWord(ea.length === 0 ? a : b)}`,
    };
  // Corrections gate (AS-18): a reply to a tune is a line of notes; hi-hats in the gaps take turns but answer nothing.
  for (const [ref, es] of [
    [a, ea],
    [b, eb],
  ] as const)
    if (pitched(es).length === 0)
      return {
        ok: false,
        value: 0,
        target: 1,
        detail: `${trackWord(ref)} plays no notes, only ${es[0]?.s ?? "drum hits"}: a call and its reply are both tunes. Give it notes on a pitched sound`,
      };
  const handoff = num(p, "handoffBar", 0);
  if (handoff > 1) {
    const split = rat(handoff - 1);
    const end = rat((handoff - 1) * 2);
    const call = pitched(ea);
    const reply = pitched(eb);
    const fail = (detail: string, track: string, at: Rat): CorrectionEval => ({
      ok: false,
      value: 0,
      target: 1,
      detail,
      where: locAt(at, ctx, { track }),
    });
    const early = heardIn(reply, rat(0), split)[0];
    if (early) return fail(`Wait until bar ${handoff} before starting ${trackWord(b)}`, b, early.onset);
    if (!heardIn(call, rat(0), split).length || heardIn(call, split, end).length)
      return fail(`Let ${trackWord(a)} play the call and rest from bar ${handoff} onward`, a, split);
    const answer = heardIn(reply, split, end);
    if (!answer[0] || R.floor(answer[0].onset) !== handoff - 1)
      return fail(`Start the reply on ${trackWord(b)} in bar ${handoff}`, b, split);
    if (onsets(answer).length < 2)
      return fail(`Give ${trackWord(b)} a line of notes in the gap left by ${trackWord(a)}`, b, split);
    return { ok: true, value: 1, target: 1, detail: `${trackWord(b)} takes over in bar ${handoff}` };
  }
  const unit = str(p, "unit", "beat") === "bar" ? rat(1) : beatOf(ctx);
  const maxOverlap = num(p, "maxOverlap", 0.25);
  const minTurns = num(p, "minTurns", 1);
  const bars = Math.max(passBars(ea, ctx), passBars(eb, ctx));
  const slotsOf = (es: readonly NEvent[]): Set<number> => {
    if (p.held === true) {
      const slots = new Set<number>();
      const notes = pitched(es);
      for (let i = 0; R.lt(R.mul(unit, rat(i)), rat(bars)); i++)
        if (heardIn(notes, R.mul(unit, rat(i)), R.mul(unit, rat(i + 1))).length) slots.add(i);
      return slots;
    }
    return new Set(
      onsets(es, { dedupe: true })
        .filter((o) => R.floor(o) < bars)
        .map((o) => R.floor(R.div(o, unit))),
    );
  };
  const sa = slotsOf(ea);
  const sb = slotsOf(eb);
  const both = [...sa].filter((x) => sb.has(x));
  const either = new Set([...sa, ...sb]).size;
  const aloneA = sa.size - both.length;
  const aloneB = sb.size - both.length;
  const overlap = either === 0 ? 1 : both.length / either;
  const ok = overlap <= maxOverlap + 1e-9 && aloneA >= minTurns && aloneB >= minTurns;
  const word = str(p, "unit", "beat") === "bar" ? "bar" : "beat";
  const firstBoth = both.length ? Math.min(...both) : null;
  if (p.held === true && !ok)
    return {
      ok: false,
      value: 0,
      target: 1,
      detail:
        firstBoth !== null
          ? `Let one part rest where they overlap in ${where(R.mul(unit, rat(firstBoth)), ctx)}`
          : `Give each part at least ${plural(minTurns, word)} of its own`,
    };
  return {
    ok,
    value: ok ? 1 : Math.max(0, 1 - overlap),
    target: 1,
    detail: ok
      ? `${trackWord(a)} and ${trackWord(b)} take turns: together in ${both.length} of ${plural(either, word)}`
      : aloneB < minTurns && aloneA >= minTurns
        ? `${trackWord(b)} never plays in ${trackWord(a)}'s gaps: put the reply where the call rests`
        : `${trackWord(a)} and ${trackWord(b)} play together in ${both.length} of the ${plural(either, word)} where either plays${firstBoth !== null ? ` (${where(R.mul(unit, [firstBoth, 1]), ctx)} first)` : ""}: a reply waits for the call to stop, then answers in its gap`,
  };
};

// --- stack-intervals -----------------------------------------------------------------------------------

// A comma can also layer a kit, two gains, a rest or a unison. Trace both
// attacks back to distinct atoms of the same mini-notation stack. A comma
// between two whole phrases works just as well as a stack on each beat.
function miniPairs(
  events: NEvent[],
  ctx: RubricContext,
  every: boolean,
  minDistinct: number,
): CorrectionEval {
  const parsed = parseProgram(ctx.code);
  const stacks = parsed.ok
    ? stringArgs(parsed.ast).flatMap((lit) => {
        if (
          !isMiniLiteral(lit) ||
          !lit.value.includes(",") ||
          (lit.callee && !["note", "n", "freq"].includes(lit.callee))
        )
          return [];
        const mini = readMini(lit.value, lit.contentStart);
        return mini.error ? [] : mini.ops.filter((op) => op.op === "stack");
      })
    : [];
  const attacks = new Map<string, NEvent[]>();
  for (const e of events) {
    const id = `${e.track}|${ratKey(e.onset)}`;
    const notes = attacks.get(id);
    if (notes) notes.push(e);
    else attacks.set(id, [e]);
  }
  const distinct = (notes: NEvent[]) => new Set(notes.map((e) => e.midi)).size;
  const isPair = (notes: NEvent[]) => {
    if (distinct(notes) !== 2) return false;
    return stacks.some(({ start, end }) => {
      const source = (e: NEvent) => e.locs.find((l) => l.from >= start && l.to <= end)?.from;
      const a = notes.find((e) => source(e) !== undefined);
      return a && notes.some((b) => a.midi !== b.midi && source(b) !== undefined && source(a) !== source(b));
    });
  };
  const played = [...attacks.values()];
  const pairs = played.filter(isPair);
  if (minDistinct > 0) {
    const lines = new Set(pairs.flatMap((notes) => notes.map((e) => e.track)));
    const count = Math.max(0, ...[...lines].map((line) => distinct(events.filter((e) => e.track === line))));
    return {
      ok: count >= minDistinct,
      value: count,
      target: minDistinct,
      detail:
        count >= minDistinct
          ? `The line with the pair uses ${count} different pitches.`
          : `Try at least ${minDistinct} different pitches on the line with the pair.`,
    };
  }
  if (pairs.length && (!every || played.length === pairs.length))
    return {
      ok: true,
      value: 1,
      target: 1,
      detail: "Two different notes start together in the same pattern",
    };
  const miss = every ? played.find((notes) => !isPair(notes))?.[0] : undefined;
  const explain = miss
    ? `At ${placeText(miss.onset, ctx)}, start both notes together`
    : played.some((notes) => distinct(notes) > 2)
      ? "Try just two pitches at one time"
      : played.some((notes) => notes.length > 1 && distinct(notes) === 1)
        ? "Both notes have the same pitch. Start two different pitches together"
        : "Start two different pitched notes together";
  return {
    ok: false,
    value: 0,
    target: 1,
    detail: `${explain} with a comma inside one \`note()\` or \`n()\` pattern${every ? "" : "."}`,
    ...(miss ? { where: locAt(miss.onset, ctx, { track: miss.track }) } : {}),
  };
}

/**
 * `stack-intervals` (U04.CP "a second note a 3rd above"): every group of notes `track` (default every pitched learner
 * track) starts together has its notes this many half steps apart (`semitones`, required: `[3, 4]` for a third).
 * By default the intervals are read between neighbours from the lowest note up; `above: true` reads them from the
 * note written first in each `[a,b]` to the others, which must lie above it ("a 3rd above the tune": `[0,-5]` is a
 * sixth below). `minRatio` (default 1) of the groups must fit; single notes are not groups.
 * `miniPair` asks for a real two-pitch stack at "some" or "every" attack.
 * The "some" mode can omit semitones to let the learner choose the interval.
 * Its optional `minDistinct` counts pitches on the part that plays the pair.
 */
const stackIntervals: CorrectionRule = (n, ctx, p) => {
  const ref = str(p, "track", "*");
  const want = nums(p, "semitones");
  const pair = p.miniPair === "some" || p.miniPair === "every";
  const events = pair
    ? pitched(selectTrack(soundingNotes(n), ref)).filter(
        (e) => e.gain > SILENT_GAIN && R.lt(rat(0), e.clipDur ?? e.dur),
      )
    : selectTrack(n, ref);
  if (pair) {
    const reading = miniPairs(events, ctx, p.miniPair === "every", num(p, "minDistinct", 0));
    if (!reading.ok || (p.miniPair === "some" && !want?.length)) return reading;
  }
  if (!want || want.length === 0) return { ok: false, detail: "the rule needs `semitones`" };
  const above = p.above === true;
  const minRatio = num(p, "minRatio", 1);
  const bars = passBars(events, ctx);
  const groups = voicedChords(events.filter((e) => R.floor(e.onset) < bars)).filter(
    (c) => c.voices.length > 1,
  );
  if (groups.length === 0)
    return {
      ok: false,
      value: 0,
      target: minRatio,
      detail: `no two notes start together in ${trackWord(ref)}`,
    };
  const key = ctx.key ?? null;
  const name = (m: number): string => noteName(m, key);
  const formatSemitones = (xs: readonly number[]): string => {
    const s = [...new Set(xs)].sort((a, b) => a - b);
    if (
      s.length >= 4 &&
      s.every((v, i) => Number.isInteger(v) && (i === 0 || v === (s[i - 1] as number) + 1))
    ) {
      return `${s[0]} to ${s[s.length - 1]}`;
    }
    return xs.join(" or ");
  };
  let good = 0;
  let firstBad: { at: Rat; text: string } | null = null;
  for (const g of groups) {
    const sorted = [...g.voices].sort((x, y) => x - y);
    const gaps = above
      ? g.voices.slice(1).map((m) => m - (g.voices[0] as number))
      : sorted.slice(1).map((m, i) => m - (sorted[i] as number));
    if (gaps.every((d) => want.includes(d))) good++;
    else {
      const badIdx = gaps.findIndex((d) => !want.includes(d));
      const bad = gaps[badIdx] as number;
      const lo = above ? (g.voices[0] as number) : (sorted[badIdx] as number);
      firstBad ??= {
        at: g.at,
        text:
          above && bad < 0
            ? `${name(lo + bad)} is ${-bad} half steps below ${name(lo)}, not above it`
            : `${name(lo)} to ${name(lo + bad)} is ${bad} half steps`,
      };
    }
  }
  const ratio = good / groups.length;
  const ok = ratio >= minRatio - 1e-9;
  const wantText = formatSemitones(want);
  return {
    ok,
    value: ratio,
    target: minRatio,
    detail: ok
      ? `${good} of ${groups.length} stacks are ${wantText} half steps apart`
      : `${good} of ${groups.length} stacks are ${wantText} half steps apart${firstBad ? ` (${where(firstBad.at, ctx)}: ${firstBad.text})` : ""}`,
    ...(firstBad ? { where: locAt(firstBad.at, ctx) } : {}),
  };
};

// --- chords-per-bar ------------------------------------------------------------------------------------

const coreOf = (c: ChordId): string => {
  const t = triadCore(c);
  return `${t.rootPc}|${t.quality}`;
};

/**
 * `chords-per-bar` (U06.L08 "one chord in some bars, two in others"): one pass of the harmony is read bar by bar;
 * a bar's chords are the ones sounding in it, in order, with a repeated neighbour counted once (a chord that starts
 * in the bar before and is still sounding counts for this bar too; a bar's last chord never merges with the next
 * bar's first). params: `one` (at least this many bars with a single chord), `two` (at least this many bars with two
 * or more), `max` (no bar has more), `harmony` (the chord track; default the piece's chords).
 */
const chordsPerBar: (deps: CorrectionDeps) => CorrectionRule = (deps) => (n, ctx, p) => {
  const harmony = typeof p.harmony === "string" ? p.harmony : undefined;
  const slots = deps.pieceSlots(n, harmony).filter((s) => s.chord);
  if (slots.length === 0) return { ok: false, value: 0, target: 1, detail: "no chords found" };
  const chordEvents = harmony ? selectTrack(n, harmony) : n.all;
  const bars = passBars(chordEvents, ctx);
  const counts: number[] = [];
  for (let b = 0; b < bars; b++) {
    const inBar = slots.filter((s) => R.lt(s.span[0], rat(b + 1)) && R.lt(rat(b), s.span[1]));
    let k = 0;
    let last: string | null = null;
    for (const s of inBar) {
      const c = coreOf(s.chord as ChordId);
      if (c !== last) k++;
      last = c;
    }
    counts.push(k);
  }
  const ones = counts.filter((c) => c === 1).length;
  const twos = counts.filter((c) => c >= 2).length;
  const most = Math.max(0, ...counts);
  const wantOne = num(p, "one", 0);
  const wantTwo = num(p, "two", 0);
  const max = num(p, "max", Number.POSITIVE_INFINITY);
  const problems: string[] = [];
  if (ones < wantOne) problems.push(`at least ${plural(wantOne, "bar")} with one chord`);
  if (twos < wantTwo) problems.push(`at least ${plural(wantTwo, "bar")} with two chords`);
  if (most > max)
    problems.push(`no bar with more than ${max} chords (bar ${counts.indexOf(most) + 1} has ${most})`);
  const summary = `over ${plural(bars, "bar")}: ${ones} with one chord, ${twos} with two or more`;
  return {
    ok: problems.length === 0,
    value: problems.length === 0 ? 1 : 0,
    target: 1,
    detail: problems.length === 0 ? summary : `${summary}; the brief asks for ${problems.join(" and ")}`,
  };
};

// --- last-chord ----------------------------------------------------------------------------------------

const coreSame = (a: ChordId | null | undefined, b: ChordId | null | undefined): boolean =>
  !!a && !!b && coreOf(a) === coreOf(b);

/**
 * `last-chord` (U16.L04 "make the last chord A major", a Picardy ending): the last chord that sounds in the piece is
 * one of `rn` (numerals read in the key in force there: `["I"]` in A minor is A major), compared on the triad core.
 * `[A Am]` ends on A minor, `[A E]` on E: neither is the major home chord, though bar 8 contains it. params: `rn`
 * (required), `harmony` (the chord track; default the piece's chords).
 */
const lastChord: (deps: CorrectionDeps) => CorrectionRule = (deps) => (n, ctx, p) => {
  const want = strs(p, "rn");
  if (!want || want.length === 0) return { ok: false, detail: "the rule needs `rn`" };
  const harmony = typeof p.harmony === "string" ? p.harmony : undefined;
  const end = deps.pieceBars(n, ctx);
  const slots = deps.pieceSlots(n, harmony).filter((s) => s.chord && R.lt(s.span[0], rat(end)));
  const final = slots[slots.length - 1];
  if (!final?.chord) return { ok: false, value: 0, target: 1, detail: "no chords found" };
  // Corrections gate (AS-27): the chord the last bar rests on, not a 16th tucked in at its end: the last chord in
  // that bar that lasts a beat or more (else the longest one).
  const lastBar = R.floor(final.span[0]);
  const inBar = slots.filter((s) => R.floor(s.span[0]) === lastBar);
  const len = (s: ChordSlot): number => R.toNum(R.sub(s.span[1], s.span[0]));
  const beat = R.toNum(beatOf(ctx));
  const long = inBar.filter((s) => len(s) >= beat - 1e-9);
  const last = long[long.length - 1] ?? [...inBar].sort((x, y) => len(y) - len(x))[0] ?? (final as ChordSlot);
  if (!last.chord) return { ok: false, value: 0, target: 1, detail: "no chords found" };
  const keys = deps.ruleKeys(n, ctx);
  const bar = R.floor(last.span[0]);
  const key = keys[Math.min(bar, keys.length - 1)] ?? ctx.key ?? null;
  if (!key) return { ok: false, detail: "no key to read the numerals in" };
  const chords = chordsOfRomans(want, key);
  // A dominant seventh on the home root leans on to the next key (A7 → D): it is no resting home chord unless the
  // numeral asks for a 7th (AS-27).
  const dominant = seventhFamily(last.chord) === "dom";
  const ok =
    chords.some((c) => coreSame(c, last.chord)) && !(dominant && !want.some((w) => /7|9|13/.test(w)));
  const name = toLeadSheet({ ...last.chord, bassPc: last.chord.rootPc });
  const asked = want
    .map((rn, i) => {
      const c = chords[i];
      return c ? `${rn.replace(/^b/, "♭")} (${toLeadSheet({ ...c, ext: [], bassPc: c.rootPc })})` : rn;
    })
    .join(" or ");
  return ok
    ? { ok: true, detail: `the piece ends on ${name}` }
    : {
        ok: false,
        value: 0,
        target: 1,
        detail:
          dominant && chords.some((c) => coreSame(c, last.chord))
            ? `the last chord is ${name}, a dominant seventh: it leans on to the chord a 5th below and does not rest. The brief asks the piece to end on ${asked}, with no 7th`
            : `the last chord ${last === final ? "that sounds" : "the last bar rests on"} is ${name}, in bar ${bar + 1}; the brief asks the piece to end on ${asked}`,
        where: locAt(last.span[0], ctx),
      };
};

// --- song-kept -----------------------------------------------------------------------------------------

/**
 * `song-kept` (CF-T.S4 "the arrangement keeps the song"): the song's changes, bar by bar, are in the arrangement.
 * The song's chords come from `ctx.songForm` (`songFormOf`: each section's lead-sheet symbols per bar). The
 * arrangement is laid against the song at every whole-bar offset (an intro is free) and the best one counts; a bar
 * matches when one of its chords has the triad core of one of the song bar's chords (E7 or E for E7). params:
 * `minRatio` (default 0.75), `harmony` (the chord track; default the piece's chords). Without a song chart the rule
 * cannot read: it fails and says so.
 */
const songKept: (deps: CorrectionDeps) => CorrectionRule = (deps) => (n, ctx, p) => {
  const minRatio = num(p, "minRatio", 0.75);
  const song = (ctx.songForm ?? []).flatMap((s) => (s.chords ? [...s.chords] : []));
  if (song.length === 0 || song.every((b) => b.length === 0))
    return { ok: false, detail: "the song's chart is not available to compare with" };
  const songCores = song.map((b) =>
    b.map((sym) => parseChordSymbol(sym)).filter((c): c is ChordId => c !== null),
  );
  const harmony = typeof p.harmony === "string" ? p.harmony : undefined;
  const slots = deps.pieceSlots(n, harmony).filter((s) => s.chord);
  const total = Math.max(1, deps.pieceBars(n, ctx));
  const barChords = Array.from({ length: total }, (_, b) =>
    slots
      .filter((s) => R.lt(s.span[0], rat(b + 1)) && R.lt(rat(b), s.span[1]))
      .map((s) => s.chord as ChordId),
  );
  const counted = songCores.filter((b) => b.length > 0).length;
  let best = { offset: 0, hits: -1, miss: -1 };
  for (let o = 0; o <= Math.max(0, total - song.length); o++) {
    let hits = 0;
    let miss = -1;
    songCores.forEach((want, i) => {
      if (want.length === 0) return;
      const got = barChords[o + i] ?? [];
      if (got.some((g) => want.some((w) => coreSame(g, w)))) hits++;
      else if (miss < 0) miss = i;
    });
    if (hits > best.hits) best = { offset: o, hits, miss };
  }
  const ratio = counted === 0 ? 0 : best.hits / counted;
  // Corrections gate (AS-30): every section of the song keeps its changes too (default half its bars), so a whole
  // bridge replaced by one chord cannot hide under a 75% total.
  const sectionMin = num(p, "sectionRatio", 0.5);
  let weak: { label: string; from: number; bars: number; hits: number; counted: number } | null = null;
  let at = 0;
  for (const sec of ctx.songForm ?? []) {
    const n0 = sec.chords?.length ?? 0;
    let hits = 0;
    let c = 0;
    for (let i = at; i < at + n0; i++) {
      const want = songCores[i] ?? [];
      if (want.length === 0) continue;
      c++;
      const got = barChords[best.offset + i] ?? [];
      if (got.some((g) => want.some((w) => coreSame(g, w)))) hits++;
    }
    if (c > 0 && hits / c < sectionMin - 1e-9 && !weak)
      weak = { label: sec.label, from: at, bars: n0, hits, counted: c };
    at += n0;
  }
  const ok = ratio >= minRatio - 1e-9 && !weak;
  const missText = (): string => {
    const i = best.miss;
    if (i < 0) return "";
    const got = barChords[best.offset + i] ?? [];
    const gotText = got.length
      ? [...new Set(got.map((c) => toLeadSheet({ ...c, bassPc: c.rootPc })))].join(" ")
      : "no chord";
    return ` (bar ${i + 1} of the song is ${(song[i] ?? []).join(" ")}; your bar ${best.offset + i + 1} plays ${gotText})`;
  };
  return {
    ok,
    value: ratio,
    target: minRatio,
    detail: ok
      ? `${best.hits} of the song's ${counted} bars keep its chords${best.offset ? `, after a ${plural(best.offset, "bar")} intro` : ""}`
      : ratio >= minRatio - 1e-9 && weak
        ? `${best.hits} of the song's ${counted} bars keep its chords, but its ${weak.label} section (song bars ${weak.from + 1}–${weak.from + weak.bars}) keeps only ${weak.hits} of ${weak.counted}: an arrangement keeps every section's changes (bar ${weak.from + 1} of the song is ${(song[weak.from] ?? []).join(" ")})`
        : `${best.hits} of the song's ${counted} bars keep its chords; at least ${Math.round(minRatio * 100)}%${missText()}. An arrangement keeps the song's changes`,
  };
};

// --- tuplets-every-bar ---------------------------------------------------------------------------------

/**
 * `tuplets-every-bar` (U13.L05 "set the piano or the hats in triplets and keep them going through every bar"): one
 * line (`track`, default: any one learner line) starts a note on every one of the `division` (default 3) equal
 * places of at least `min` beats (default every beat) in every bar of one pass of its loop. Two hits near the start
 * of each bar are not a triplet line.
 */
const tupletsEveryBar: CorrectionRule = (n, ctx, p) => {
  const division = Math.max(2, Math.round(num(p, "division", 3)));
  const units = METERS[ctx.meter].unitsPerBar;
  const min = Math.min(units, num(p, "min", units));
  // `track`: one line, or (corrections gate, AS-25) a list of lines any one of which may carry the triplets.
  const refs = typeof p.track === "string" ? [p.track] : (strs(p, "track") ?? null);
  const ref = refs ? refs.map(trackWord).join(" or ") : null;
  // `drums`: also any line played on these drum roles (a ride line in triplets is the hats' job done on a cymbal).
  const drums = strs(p, "drums");
  const byDrum = drums
    ? Object.entries(n.byTrack)
        .filter(([t, es]) => !t.startsWith("band.") && !refs?.includes(t) && es.length > 0)
        .filter(([, es]) => es.every((e) => e.drum !== undefined && drums.includes(e.drum)))
        .map(([t, es]) => ({ name: t, events: es }))
    : [];
  const candidates = refs
    ? [...refs.map((x) => ({ name: x.replace(/^@/, ""), events: selectTrack(n, x) })), ...byDrum]
    : Object.entries(n.byTrack)
        .filter(([t, es]) => !t.startsWith("band.") && es.length > 0)
        .map(([t, es]) => ({ name: t, events: es }));
  if (candidates.every((c) => c.events.length === 0))
    return { ok: false, value: 0, target: 1, detail: `nothing plays${ref ? ` in ${ref}` : ""}` };
  let best: {
    name: string;
    fullBars: number;
    bars: number;
    firstShort: number;
    firstShortCount: number;
  } | null = null;
  for (const c of candidates) {
    const bars = Math.max(passBars(c.events, ctx), Math.min(num(p, "minBars", 1), ctx.bars ?? 1));
    const on = new Set(onsets(c.events, { dedupe: true }).map(ratKey));
    let fullBars = 0;
    let firstShort = -1;
    let firstShortCount = 0;
    for (let b = 0; b < bars; b++) {
      let groups = 0;
      for (let u = 0; u < units; u++) {
        const all = Array.from({ length: division }, (_, k) =>
          ratKey(R.add(rat(b), rat(u * division + k, units * division))),
        ).every((x) => on.has(x));
        if (all) groups++;
      }
      if (groups >= min) fullBars++;
      else if (firstShort < 0) {
        firstShort = b;
        firstShortCount = groups;
      }
    }
    const cand = { name: c.name, fullBars, bars, firstShort, firstShortCount };
    if (!best || cand.fullBars / cand.bars > best.fullBars / best.bars) best = cand;
  }
  const b = best as NonNullable<typeof best>;
  const ok = b.fullBars === b.bars;
  const word = division === 3 ? "triplet" : `${division}-note group`;
  return {
    ok,
    value: b.fullBars / Math.max(1, b.bars),
    target: 1,
    detail: ok
      ? `\`${b.name}\` plays ${word}s through every bar`
      : `no line keeps ${word}s going through every bar: in \`${b.name}\`, bar ${b.firstShort + 1} has ${b.firstShortCount} beat${b.firstShortCount === 1 ? "" : "s"} of ${division} even notes; ${min === units ? "every beat" : `at least ${min} beats`} of every bar needs ${division}, as \`.ply(${division})\` on a line of quarter notes gives`,
  };
};

// --- swung-offbeats ------------------------------------------------------------------------------------

/**
 * `swung-offbeats` (U13.L06 "the kick and the hats both need swinging"): every note `track` starts between two
 * beats sits late in its beat, long–short, at a ratio in `ratio` (default [1.6, 2.4]: 2:1 is the triplet shuffle);
 * at least `min` (default 1) such notes. Unlike `swing` it needs no steady 8ths, so a sparse kick is read: its
 * "and" of 2 at 3/8 of the bar (1:1) is straight, at 5/12 (2:1) it shuffles.
 */
const swungOffbeats: CorrectionRule = (n, ctx, p) => {
  const ref = str(p, "track", "*");
  const events = selectTrack(n, ref);
  if (events.length === 0)
    return { ok: false, value: 0, target: 1, detail: `nothing plays in ${trackWord(ref)}` };
  const [lo, hi] = ((): [number, number] => {
    const r = nums(p, "ratio");
    return r && r.length === 2 ? [r[0] as number, r[1] as number] : [1.6, 2.4];
  })();
  const min = num(p, "min", 1);
  const minSync = num(p, "minSyncopation", 0);
  const minPcs = num(p, "minPitchClasses", 0);
  const units = METERS[ctx.meter].unitsPerBar;
  const bars = passBars(events, ctx);
  // Check the groups before the feel. A swing transform can even split
  // long events across its grid. Count sounding attacks, not typed tokens.
  const groups = nums(p, "hitsPerBeat");
  if (groups?.length === units) {
    const hits = onsets(events, { dedupe: true });
    for (let b = 0; b < bars; b++) {
      const counts = Array<number>(units).fill(0);
      for (const hit of hits) {
        if (R.floor(hit) !== b) continue;
        const beat = R.floor(R.mul(R.frac(hit), rat(units)));
        counts[beat] = (counts[beat] ?? 0) + 1;
      }
      const wrong = counts.findIndex((v, i) => v !== groups[i]);
      if (wrong !== -1) {
        const at = rat(b * units + wrong, units);
        return {
          ok: false,
          value: 0,
          target: 1,
          where: locAt(at, ctx, { track: ref }),
          detail: `In bar ${b + 1}, beat ${wrong + 1} needs ${groups[wrong] === 1 ? "one hit" : plural(groups[wrong] ?? 0, "hit")}. A row of separate sounds divides the whole bar before swing. Make ${units} groups first. Use square brackets to share a beat between two hits.`,
        };
      }
    }
  }
  const offs = onsets(events, { dedupe: true })
    .filter((o) => R.floor(o) < bars)
    .map((o) => {
      const pos = R.mul(o, [units, 1]);
      const f = R.toNum(R.frac(pos));
      return { at: o, ratio: f === 0 ? null : f / (1 - f) };
    })
    .filter((x): x is { at: Rat; ratio: number } => x.ratio !== null);
  const bad = offs.find((x) => x.ratio < lo - 1e-6 || x.ratio > hi + 1e-6);
  const ratioText = (x: number): string => `${Number(x.toFixed(2))}:1`;
  if (bad)
    return {
      ok: false,
      value: 0,
      target: 1,
      detail: `${placeText(bad.at, ctx)} in ${trackWord(ref)} divides its beat ${ratioText(bad.ratio)}${bad.ratio < lo ? ", straight" : ""}; a shuffle plays it later, ${ratioText(lo)} to ${ratioText(hi)}`,
      where: locAt(bad.at, ctx),
    };
  // Count voiced attacks at the swung positions themselves. A chord on
  // beat one cannot turn a later single note into a comping stroke.
  const chords = new Set(
    minPcs
      ? simultaneities(events)
          .filter((hit) => new Set(hit.midis.map(mod12)).size >= minPcs)
          .map((hit) => ratKey(hit.onset))
      : [],
  );
  const qualifying = minPcs ? offs.filter((x) => chords.has(ratKey(x.at))) : offs;
  if (qualifying.length < min)
    return {
      ok: false,
      value: 0,
      target: 1,
      detail: minPcs
        ? `I hear ${plural(qualifying.length, "chord")} between the beats in ${trackWord(ref)}. Play at least ${min}, each with ${minPcs} or more different notes together. Octave doubles count once`
        : `${trackWord(ref)} has no note between the beats to swing`,
    };
  if (minSync > 0) {
    const byLine = new Map<string, NEvent[]>();
    for (const e of events) {
      const k = `${e.track}|${e.drum ?? ""}`;
      const list = byLine.get(k) ?? [];
      list.push(e);
      byLine.set(k, list);
    }
    const starts = new Set(qualifying.map((hit) => ratKey(hit.at)));
    const syncAt = new Set<string>();
    for (const line of byLine.values())
      for (const x of syncopation(line, ctx.meter).at)
        if (!minPcs || starts.has(ratKey(x))) syncAt.add(ratKey(x));
    if (syncAt.size < minSync)
      return {
        ok: false,
        value: syncAt.size,
        target: minSync,
        detail: `${syncAt.size} syncopated note(s) in ${trackWord(ref)}; at least ${minSync} with the next beat left open`,
      };
  }
  return {
    ok: true,
    value: 1,
    target: 1,
    detail: `${plural(qualifying.length, minPcs ? "chord" : "note")} between the beats in ${trackWord(ref)}, all long–short`,
  };
};

// --- voiced-with ---------------------------------------------------------------------------------------

/**
 * `voiced-with` (U12.L06 "the chords are voiced for the left hand"): the chords of `track` (default `@chords`) are
 * voiced by `voicing()` reading `dict` (`.dict("lefthand")` written before `.voicing()`), at least `minRatio`
 * (default 1) of their notes. A `.dict()` after `.voicing()`, or on another line, voices nothing.
 */
const voicedWith: CorrectionRule = (n, _ctx, p) => {
  const ref = str(p, "track", "@chords");
  const dict = str(p, "dict", "");
  if (!dict) return { ok: false, detail: "the rule needs `dict`" };
  const minRatio = num(p, "minRatio", 1);
  // A line that voices chord names: notes from a chord symbol, two or more at once (a bass on `rootNotes` is one).
  const voicedIn = (es: readonly NEvent[]): NEvent[] => {
    const v = es.filter((e) => e.chordSymbol !== undefined && e.midi !== null);
    const at = new Map<string, number>();
    for (const e of v) at.set(ratKey(e.onset), (at.get(ratKey(e.onset)) ?? 0) + 1);
    return [...at.values()].some((k) => k >= 2) ? v : [];
  };
  let voiced = selectTrack(n, ref).filter((e) => e.chordSymbol !== undefined && e.midi !== null);
  // Corrections gate (now-fails A.1): the brief lets the chords be comped on the jazz guitar too, under a line the
  // learner may label `gtr:`. With nothing voiced in `track`, the learner line that voices chord names is read.
  if (voiced.length === 0) {
    const lines = Object.entries(n.byTrack)
      .filter(([t]) => !t.startsWith("band."))
      .map(([, es]) => voicedIn(es))
      .filter((es) => es.length > 0)
      .sort(
        (a, b) =>
          b.filter((e) => e.voicedWith === dict).length / b.length -
          a.filter((e) => e.voicedWith === dict).length / a.length,
      );
    voiced = lines[0] ?? [];
  }
  if (voiced.length === 0)
    return {
      ok: false,
      value: 0,
      target: minRatio,
      detail: `no chord in ${trackWord(ref)} is voiced from a chord name with the \`${dict}\` dictionary yet`,
    };
  const good = voiced.filter((e) => e.voicedWith === dict).length;
  const ratio = good / voiced.length;
  const ok = ratio >= minRatio - 1e-9;
  const other = voiced.find((e) => e.voicedWith !== dict)?.voicedWith;
  const shown = voiced[0]?.track ?? ref;
  return {
    ok,
    value: ratio,
    target: minRatio,
    detail: ok
      ? `${trackWord(shown)} is voiced with \`${dict}\``
      : `${trackWord(shown)} is voiced with ${other ? `\`${other}\`` : "the default dictionary"}, not \`${dict}\`: \`.dict("${dict}")\` goes before \`.voicing()\` on that line, since a dictionary written after it changes nothing`,
  };
};

// --- broken-chord --------------------------------------------------------------------------------------

/**
 * `broken-chord` (corrections gate, AS-41; U05.L04 "break the chords with `.arp()`"): in at least `minRatio`
 * (default .5) of the bars of one pass, `track` (default `chords`) plays two or more different notes at two or more
 * different times, and never three or more notes at once. `.arp("0")` plays one note a chord and `.arp("[0,1,2]")`
 * stacks the block again: neither breaks the chord.
 */
const brokenChord: CorrectionRule = (n, ctx, p) => {
  const ref = str(p, "track", "chords");
  const chart = strs(p, "chart");
  const events = pitched(selectTrack(chart ? soundingNotes(n) : n, ref));
  if (events.length === 0) {
    const hint = chart?.length
      ? ". Check the line and its gain. A position in `.arp()` can only play a note if a stack is there when it starts"
      : "";
    return { ok: false, value: 0, target: 1, detail: `no notes in ${trackWord(ref)}${hint}` };
  }
  if (chart?.length) {
    // A prescribed accompaniment may skip a position, change octave, or
    // leave rests. Check each sounded note against the stack for this bar.
    const miss = (at: Rat, detail: string): CorrectionEval => ({
      ok: false,
      value: 0,
      target: 1,
      detail,
      where: locAt(at, ctx, { track: ref }),
    });
    for (const [b, symbol] of chart.entries()) {
      const chord = parseChordSymbol(symbol);
      if (!chord) return miss(rat(b), `Check the chord name in bar ${b + 1}`);
      const allowed = new Set<number>(chordPcs(chord));
      const notes = events.filter((e) => R.floor(e.onset) === b);
      const heard = new Set<number>();
      const attacks = new Set<string>();
      for (const note of notes) {
        const onset = ratKey(note.onset);
        if (attacks.has(onset))
          return miss(
            note.onset,
            `In bar ${b + 1}, two or more notes start together. Separate the positions in \`.arp()\` with spaces`,
          );
        attacks.add(onset);
        const pc = mod12(note.midi);
        if (!allowed.has(pc))
          return miss(
            note.onset,
            `In bar ${b + 1}, keep the starter’s stack and change the order inside \`.arp()\``,
          );
        heard.add(pc);
      }
      if (heard.size < 2) {
        // The chord rhythm and .arp() share a timeline. A saved sketch can
        // leave only one attack even with several positions in the pattern.
        const detail =
          notes.length === 0
            ? "no note starts on this line. Check that the stack is playing when each `.arp()` position starts"
            : notes.length === 1
              ? "only one note starts. Use two different positions in `.arp()`. For a short stack, group both inside its beat or let the stack last longer"
              : "the same chord note repeats. Try two positions that pick different notes while the stack plays";
        return miss(rat(b), `In bar ${b + 1}, ${detail}`);
      }
    }
    if (!usesMethodOnTracks(ctx.code, new Set([ref]), ["arp"]))
      return {
        ...miss(rat(0), `Put \`.arp()\` on ${trackWord(ref)} itself, after its stacks`),
        value: 0.5,
        credit: 0.5,
      };
    return { ok: true, value: 1, target: 1, detail: `The ${chart.length} chords play one note at a time` };
  }
  const minRatio = num(p, "minRatio", 0.5);
  const bars = passBars(events, ctx);
  let broken = 0;
  let block: number | null = null;
  let single: number | null = null;
  for (let b = 0; b < bars; b++) {
    const here = events.filter((e) => R.floor(e.onset) === b);
    if (here.length === 0) continue;
    const at = new Map<string, Set<number>>();
    for (const e of here)
      at.set(ratKey(e.onset), (at.get(ratKey(e.onset)) ?? new Set()).add(e.midi as number));
    const stacked = [...at.values()].some((m) => m.size >= 3);
    const pitches = new Set(here.map((e) => e.midi));
    if (stacked) block ??= b;
    else if (at.size < 2 || pitches.size < 2) single ??= b;
    else broken++;
  }
  const ratio = bars === 0 ? 0 : broken / bars;
  const ok = ratio >= minRatio - 1e-9;
  return {
    ok,
    value: ratio,
    target: minRatio,
    detail: ok
      ? `${trackWord(ref)} plays its chords one note at a time in ${broken} of ${plural(bars, "bar")}`
      : block !== null
        ? `in bar ${block + 1} ${trackWord(ref)} still plays three notes at once: the chord is a block again. Give \`.arp()\` one position at a time, such as \`.arp("0 1 2 1")\``
        : single !== null
          ? `in bar ${single + 1} ${trackWord(ref)} plays one note of each chord over and over: name two or more positions in \`.arp()\`, such as \`.arp("0 1 2 1")\``
          : `${trackWord(ref)} does not break its chords: play their notes one after another with \`.arp("0 1 2 1")\``,
  };
};

// --- black-keys ----------------------------------------------------------------------------------------

/**
 * `black-keys` (corrections gate, AS-38; U02.L03 "one black key"): at least `min` (default 1) notes of `track`
 * (default every learner line) land on a black key (C♯/D♭, D♯/E♭, F♯/G♭, G♯/A♭, A♯/B♭). `e#4` is spelt with a sharp
 * but sounds F, a white key.
 */
const BLACK_PCS: readonly number[] = [1, 3, 6, 8, 10];
const blackKeys: CorrectionRule = (n, _ctx, p) => {
  const ref = str(p, "track", "*");
  const notes = pitched(selectTrack(n, ref));
  if (notes.length === 0) return { ok: false, value: 0, target: 1, detail: "no notes yet" };
  const min = num(p, "min", 1);
  const black = notes.filter((e) => BLACK_PCS.includes(mod12(Math.round(e.midi as number))));
  const ok = black.length >= min;
  if (ok && p.riff && new Set(notes.map((e) => e.midi)).size < 2)
    return {
      ok: false,
      value: 0,
      target: 1,
      detail: "Move from the black key to a different pitch. Try `f#4 g4`",
      where: locAt(notes[0]?.onset ?? rat(0), _ctx, { track: ref }),
    };
  const spelt = notes.find((e) => /^[a-gA-G](#|b|♯|♭)/.test(String(e.written ?? "")));
  return {
    ok,
    value: black.length,
    target: min,
    detail: ok
      ? `${plural(black.length, "note")} on a black key`
      : spelt
        ? `\`${spelt.written}\` is written with a sharp or a flat, but it sounds ${noteName(spelt.midi as number, null)}, a white key. Choose one that lands on a black key, such as \`f#4\` or \`bb4\``
        : "every note is on a white key: add a sharp or a flat that lands on a black key, such as `f#4` or `bb4`",
  };
};

// --- chance-varies -------------------------------------------------------------------------------------

/**
 * `chance-varies` (corrections gate, AS-44; U07.L10 "let chance change a repeat"): over the bars graded, `track`
 * (default every learner line) never settles into a repeating loop: chance changed at least one pass. A chance tool
 * that changes nothing (`.degradeBy(0)`, `.sometimesBy(.25, x => x)`, a `?` on a rest) leaves the written loop
 * repeating exactly. params: `bars` (the written loop, default 4).
 */
const chanceVaries: CorrectionRule = (n, ctx, p) => {
  const ref = str(p, "track", "*");
  const events = selectTrack(n, ref);
  if (events.length === 0) return { ok: false, value: 0, target: 1, detail: "nothing plays yet" };
  const loop = Math.max(1, Math.round(num(p, "bars", 4)));
  const window = windowOf(events, ctx);
  const sig = (b: number): string =>
    events
      .filter((e) => R.floor(e.onset) === b)
      .map((e) => `${ratKey(R.sub(e.onset, rat(b)))}:${e.midi ?? e.s}`)
      .sort()
      .join(",");
  let changed: number | null = null;
  // Compared from the second pass on when the window allows: Strudel's random stream is 0 at time 0, so the very
  // first note of a piece can drop even under `.degradeBy(0)`; a real chance changes later passes too.
  const from = window >= 3 * loop ? 2 * loop : loop;
  for (let b = from; b < window && changed === null; b++) if (sig(b) !== sig(b - loop)) changed = b;
  const ok = changed !== null;
  return {
    ok,
    value: ok ? 1 : 0,
    target: 1,
    detail: ok
      ? `chance changes bar ${(changed as number) + 1} from bar ${(changed as number) - loop + 1}`
      : window <= loop
        ? "the loop is not played twice yet, so no repeat can change"
        : `every repeat of the ${plural(loop, "bar")} loop is the same: the chance you added changes nothing. Give it an amount above 0, such as \`.degradeBy(.2)\`, on notes that play`,
  };
};

// --- echo ------------------------------------------------------------------------------------------------

/**
 * `echo` (corrections gate, AS-43; U07.L07 "the call echoes itself with `.off()`"): `track` (default every learner
 * line) plays its notes again later, by one delay that is not a whole number of loops, each moved by the same
 * number of scale steps (or half steps): most of the call's notes have their echo. `.off(0, …)` sounds with the
 * call, `.off(4, …)` in a four-bar loop lands on the next pass of the call itself, and an echo at `.gain(0)` is not
 * heard: none of them is an echo.
 */
const echo: (deps: CorrectionDeps) => CorrectionRule = (deps) => (n, ctx, p) => {
  const ref = str(p, "track", "*");
  const all = pitched(selectTrack(n, ref));
  if (all.length === 0) return { ok: false, value: 0, target: 1, detail: "no notes yet" };
  const window = windowOf(all, ctx);
  const pass = passBars(all, ctx);
  const notes = [
    ...new Map(
      all.filter((e) => R.floor(e.onset) < window).map((e) => [`${ratKey(e.onset)}|${e.midi}`, e]),
    ).values(),
  ];
  const keys = deps.ruleKeys(n, ctx);
  const keyAt = (e: NEvent): KeySpec | null =>
    (e.scaleCtx ? keyFromScaleCtx(e.scaleCtx) : null) ??
    keys[Math.min(R.floor(e.onset), keys.length - 1)] ??
    ctx.key ??
    null;
  const at = new Map<string, NEvent[]>();
  for (const e of notes) at.set(ratKey(e.onset), [...(at.get(ratKey(e.onset)) ?? []), e]);
  const tally = new Map<string, number>();
  for (const a of notes)
    for (const b of notes) {
      const d = R.sub(b.onset, a.onset);
      if (!R.lt(rat(0), d) || !R.lt(d, rat(Math.max(1, pass)))) continue;
      const semis = (b.midi as number) - (a.midi as number);
      const sa = stepIndex(a.midi as number, keyAt(a));
      const sb = stepIndex(b.midi as number, keyAt(b));
      const tag = ratKey(d);
      tally.set(`${tag}|h${semis}`, (tally.get(`${tag}|h${semis}`) ?? 0) + 1);
      if (sa !== null && sb !== null)
        tally.set(`${tag}|s${sb - sa}`, (tally.get(`${tag}|s${sb - sa}`) ?? 0) + 1);
    }
  const best = [...tally.entries()].sort((x, y) => y[1] - x[1])[0];
  const pairs = best?.[1] ?? 0;
  const originals = Math.max(1, notes.length - pairs);
  const ok = pairs >= 2 && pairs >= 0.75 * originals - 1e-9;
  return {
    ok,
    value: ok ? 1 : pairs / originals,
    target: 1,
    detail: ok
      ? `${plural(pairs, "note")} of the call come back later as its echo`
      : "no echo is heard: the copy `.off()` makes must sound later than the call, and be heard. A delay of 0, or of a whole loop, puts it on top of the call; try `.off(1/4, x => x.scaleTranspose(2))`",
  };
};

// --- control-set ---------------------------------------------------------------------------------------

/**
 * `control-set` (U02.L08 "put the tune in a room with `.room()`"; the A1 Makes): at least one sound of `track`
 * (default every learner track) has the sound control `control` (Strudel's value key, as `NEvent.controls` keeps it:
 * `room`, `lpenv`, `attack`, `delaytime`, …) set to a number that changes the sound: above `above` (default 0), or,
 * with `not`, any number other than `not` (the control's neutral value). `.room(0)` is a dry sound. params: `call`
 * (the method name the learner writes, default `control`), `example` (a value to suggest; none by default, so the
 * detail names no answer below rung 4 unless the content chooses to), `share`
 * (corrections gate: at least this share of the line's notes must have it, so `"<0 0 0 .4>"` is three bars dry;
 * default any one note).
 */
/**
 * Wave 7 Build (A1.L01–L07, AC1; the A1 spec's grader request 2): a control set to a value that is heard is not
 * enough when another control silences it. superdough builds the vibrato only with depth (`vibmod`), the phaser and
 * the tremolo only with depth, the filter LFO (`lprate`, `lpdepth`) only on a filtered sound, the delay's time and
 * feedback only with a delay level, the reverb's size only with a reverb level, FM only on a synth (a sample has no
 * oscillator to modulate). `partials` sounds when it holds two or more harmonics (one is a sine).
 */
const NOISE_SOUNDS = new Set(["white", "pink", "brown", "crackle"]);
function silencedBy(control: string, e: NEvent): string | null {
  const c = e.controls ?? {};
  const v = (k: string): number | null => (typeof c[k] === "number" ? (c[k] as number) : null);
  const zero = (k: string) => v(k) !== null && Math.abs(v(k) as number) < 1e-9;
  const nonPositive = (k: string) => v(k) !== null && (v(k) as number) <= 1e-9;
  if (control === "vib") {
    if (e.s === "sbd") return "`sbd` has no vibrato";
    if (e.s && NOISE_SOUNDS.has(e.s)) return "noise has no pitch to bend";
    if (zero("vibmod")) return "the vibrato has no depth";
  }
  if (control === "phaserrate" && nonPositive("phaserdepth")) return "the phaser has no depth";
  if (control === "tremolosync" && nonPositive("tremolodepth")) return "the tremolo has no depth";
  if ((control === "lprate" || control === "lpdepth") && (v("cutoff") ?? 0) <= 0)
    return "there is no filter for it to move";
  // superdough builds the lowpass, and with it the filter envelope, only when a cutoff is set (superdough@1.3.0
  // superdough.mjs `if (fx.cutoff !== undefined)`): `.lpenv(4)` on an unfiltered sound changes nothing
  // (review:robustness).
  if (control === "lpenv" && (v("cutoff") ?? 0) <= 0) return "there is no filter for the envelope to open";
  if (control === "resonance" && (v("cutoff") ?? 0) <= 0)
    return "this part needs a low-pass filter with a positive cutoff";
  if (control === "drive") {
    if ((v("cutoff") ?? 0) <= 0) return "there is no filter for it to drive";
    if (c.ftype !== "ladder" && c.ftype !== 1) return '`.drive()` only works with `.ftype("ladder")`';
  }
  if (control === "wt" || control === "wtenv" || control === "wtrate" || control === "wtdepth") {
    if (!e.s || !/^wt_/.test(e.s)) return "wavetable controls only work on a `wt_*` sound";
    if (control === "wtrate" && zero("wtdepth")) return "the wavetable sweep has no depth";
    if (control === "wtdepth" && zero("wtrate")) return "the wavetable sweep has zero speed";
  }
  if (control === "lprate" && zero("lpdepth")) return "the filter's movement has no depth";
  // With only lpdepth, superdough defaults the rate to one sweep per cycle.
  // An explicit zero freezes that sweep.
  if (control === "lpdepth" && zero("lprate")) return "the sweep has zero speed";
  // SuperDough gates the entire delay send on all three values, not just
  // the repeats. The default feedback and delay time are both positive.
  if (["delay", "delaytime", "delayfeedback", "delaysync"].includes(control)) {
    const level = v("delay") ?? 0;
    if (level <= 0) return "the delay itself is off";
    if (level * e.gain <= SILENT_GAIN) return "the delay level is too low to hear";
    if ((v("delayfeedback") ?? 0.5) <= 0) return "feedback is at zero or below, so there are no echoes";
    if ((v("delaytime") ?? v("delaysync") ?? 1) <= 0) return "the echo time must be positive";
  }
  if (control === "roomsize") {
    const level = v("room") ?? 0;
    if (level <= 0) return "the reverb itself is off";
    if (level * e.gain <= SILENT_GAIN) return "the room level is too low to hear";
  }
  if (control === "fmi" && !isFmCapable(e.s))
    return e.s === "sbd" ? "`sbd` has no FM modulation" : "a sample has no oscillator to modulate";
  if (control === "fmh") {
    if (!isFmCapable(e.s))
      return e.s === "sbd" ? "`sbd` has no FM modulation" : "a sample has no oscillator to modulate";
    if ((v("fmi") ?? 0) <= 0) return "FM depth is off, so the ratio is not heard";
  }
  return null;
}
/** The number a control holds on an event (`partials` as its count of harmonics), or null. */
function controlNumber(control: string, e: NEvent): number | null {
  const raw = e.controls?.[control];
  if (raw === undefined) return null;
  if (control === "partials") {
    // The harmonics superdough builds (synth.mjs `getOscillator`/`waveformN`, @1.3.0): none on a sine (the stock
    // oscillator) or a sample; on a square or a triangle only the odd harmonics have a level; on a sawtooth or
    // `user` wave every one (build-author-A1a: `.s("sine").partials([1,1,1,1])` is a plain sine).
    const wave = oscillatorOf(e);
    if (!["triangle", "square", "sawtooth", "user"].includes(wave)) return 0;
    const oddOnly = wave === "square" || wave === "triangle";
    const parts = String(raw)
      .split(",")
      .map(Number)
      .filter((x, i) => Number.isFinite(x) && Math.abs(x) > 1e-9 && (!oddOnly || i % 2 === 0));
    return parts.length;
  }
  const x = typeof raw === "number" ? raw : Number(String(raw).split(",")[0]);
  return Number.isFinite(x) ? x : null;
}
interface ControlWant {
  control: string;
  above?: number;
  below?: number;
  not?: number;
  /** Require the control's heard values to move across events on the same track (e.g. `.lpf(sine.range(...))`). */
  varies?: boolean;
}
const CONTROL_WORDS: Record<string, string> = {
  cutoff: "the filter sweep",
  lpenv: "the filter envelope",
  distort: "the distortion",
  crush: "the bit crusher",
  coarse: "the sample-rate reducer",
  vib: "the vibrato",
  phaserrate: "the phaser",
  tremolosync: "the tremolo",
  lprate: "the filter's movement",
  lpdepth: "the filter depth",
  drive: "the filter drive",
  wt: "the wavetable position",
  wtenv: "the wavetable envelope",
  wtrate: "the wavetable sweep",
  wtdepth: "the wavetable depth",
  fmi: "the FM",
  fmh: "the FM ratio",
  roomsize: "the reverb's size",
  room: "the reverb",
  delaytime: "the delay",
  delaysync: "the delay",
  delay: "the echo level",
  partials: "the harmonics",
  attack: "the attack",
  release: "the release",
  decay: "the decay",
  sustain: "the sustain",
};
/** `control-set` with `anyOf` (Wave 7 Build): any one of the controls set to a value that is heard. */
const controlSetAnyOf = (
  events: readonly NEvent[],
  wants: readonly ControlWant[],
  ref: string,
): CorrectionEval => {
  let firstMuted: string | null = null;
  const matches: string[] = [];
  for (const w of wants) {
    const matchesWant = (e: NEvent): number | null => {
      const x = controlNumber(w.control, e);
      if (x === null) return null;
      const changes =
        w.not !== undefined
          ? Math.abs(x - w.not) > 1e-9
          : (w.above === undefined || x > w.above + 1e-9) && (w.below === undefined || x < w.below - 1e-9);
      if (!changes) return null;
      const why = w.control === "lpenv" ? blockedSweep(e) : silencedBy(w.control, e);
      if (why) {
        firstMuted ??= `${CONTROL_WORDS[w.control] ?? w.control} is set, but ${why}`;
        return null;
      }
      return x;
    };
    let heard = false;
    if (w.varies) {
      const byTrack = new Map<string, number[]>();
      for (const e of events) {
        const x = matchesWant(e);
        if (x === null) continue;
        const list = byTrack.get(e.track) ?? [];
        list.push(x);
        byTrack.set(e.track, list);
      }
      heard = [...byTrack.values()].some((xs) => xs.length >= 2 && Math.max(...xs) - Math.min(...xs) > 1e-9);
    } else {
      heard = events.some((e) => matchesWant(e) !== null);
    }
    if (heard) matches.push(w.control);
  }
  const first = matches[0];
  if (first)
    return {
      ok: true,
      value: 1,
      target: 1,
      matches,
      detail: `${CONTROL_WORDS[first] ?? first} shapes the sound`,
    };
  return {
    ok: false,
    value: 0,
    target: 1,
    detail: firstMuted
      ? `${firstMuted}: you do not hear it yet`
      : `no sound${ref === "*" ? "" : ` in ${trackWord(ref)}`} has one of the sound-design controls set far enough to hear`,
  };
};
/**
 * `control-set` with `envelope: true` (Wave 7 Build, carry f4: A1.L03): the amplitude envelope superdough plays for
 * what the code set (`adsrValues`) is shaped beyond the synth's default: a slow attack (20 ms or more), a release you
 * hear (100 ms or more), or a fall to a sustain at .4 or under (a pluck). `.attack(.001)` or `.sustain(.6)` is where
 * the sound already is.
 */
function envelopeShape(e: NEvent, cps: number): string | null {
  // SuperDough's synth kick has its own exponential decay and a fixed attack.
  // The other amplitude stages do not control this instrument.
  if (e.s === "sbd") {
    const d = controlNumber("decay", e);
    return d !== null && d > 0 && Math.abs(d - 0.5) > 1e-9 ? `kick:${d}` : null;
  }
  const { attack, decay, sustain, release } = envelopeOf(e, cps);
  if (attack < 0.02 && release < 0.1 && sustain > 0.4) return null;
  // A decay to full volume does nothing. Explicit and implicit silence
  // should count as the same shape when comparing separate parts.
  const held = Math.abs(sustain) <= 0.001 ? 0 : sustain;
  return [attack, held === 1 ? 0 : decay, held, release].map((n) => n.toFixed(3)).join(",");
}

const envelopeShaped = (
  events: readonly NEvent[],
  ref: string,
  cps: number,
  contrast: boolean,
): CorrectionEval => {
  const parts = new Map<string, Set<string>>();
  for (const e of events) {
    const shape = envelopeShape(e, cps);
    if (!shape) continue;
    const shapes = parts.get(e.track) ?? new Set<string>();
    shapes.add(shape);
    parts.set(e.track, shapes);
  }
  if (contrast) {
    const distinct = new Set([...parts.values()].map((s) => [...s].sort().join("|")));
    const ok = distinct.size >= 2;
    return {
      ok,
      value: distinct.size,
      target: 2,
      detail: ok
        ? "two parts have different envelope shapes"
        : parts.size < 2
          ? "try shaping a second part, such as a slow swell over a plucked bass"
          : "the parts use the same shape. Try changing the start or tail of one part",
    };
  }
  return parts.size > 0
    ? {
        ok: true,
        value: 1,
        target: 1,
        detail: "one part has a distinct start, fall or tail",
      }
    : {
        ok: false,
        value: 0,
        target: 1,
        detail: events.some(
          (e) =>
            e.s === "sbd" &&
            (e.controls?.attack !== undefined ||
              e.controls?.sustain !== undefined ||
              e.controls?.release !== undefined),
        )
          ? "`sbd` uses its own decay. Change `.decay()` there or shape the bass or riff"
          : `try a slower start, a longer tail or a fall to a lower level${ref === "*" ? " on a part you can hear" : ` in ${trackWord(ref)}`}`,
      };
};
/** superdough createFilter clamps both ends of a low-pass envelope to 0–20 kHz.
 * A negative depth swaps the ends. An anchor can bring a high cutoff back into range. */
function blockedSweep(e: NEvent): string | null {
  const hz = controlNumber("cutoff", e);
  if (hz === null) return silencedBy("lpenv", e);
  const octaves = Math.abs(controlNumber("lpenv", e) ?? 0);
  const offset = octaves * (controlNumber("fanchor", e) ?? 0);
  const endpoint = (n: number) => Math.min(20_000, Math.max(0, hz * 2 ** n));
  if (endpoint(-offset) < endpoint(octaves - offset)) return null;
  return "the cutoff cannot move at this setting. Try a low-pass between 100 and 2000 Hz";
}

const CONTROL_CALLS: Readonly<Record<string, string>> = {
  fmi: "fm",
  cutoff: "lpf",
  hcutoff: "hpf",
  resonance: "lpq",
  phaserrate: "phaser",
};

const controlSet: CorrectionRule = (n, _ctx, p) => {
  if (p.control === "partials" && p.waveParts === true) return waveParts(n, _ctx);
  if (p.envelope === true) {
    const refE = str(p, "track", "*");
    const evs = selectTrack(n, refE);
    if (evs.length === 0)
      return { ok: false, value: 0, target: 1, detail: `nothing plays in ${trackWord(refE)}` };
    return envelopeShaped(evs, refE, n.cps, p.contrast === true);
  }
  if (Array.isArray(p.anyOf)) {
    const ref0 = str(p, "track", "*");
    const events0 = selectTrack(n, ref0);
    if (events0.length === 0)
      return { ok: false, value: 0, target: 1, detail: `nothing plays in ${trackWord(ref0)}` };
    const wants = (p.anyOf as unknown[]).filter(
      (x): x is ControlWant =>
        typeof x === "object" && x !== null && typeof (x as ControlWant).control === "string",
    );
    return controlSetAnyOf(events0, wants, ref0);
  }
  const control = str(p, "control", "");
  if (!control) return { ok: false, detail: "the rule needs `control`" };
  const call = str(p, "call", CONTROL_CALLS[control] ?? control);
  // A value is suggested only where the content names one (`example`): by default the detail names no answer.
  const example = typeof p.example === "string" && p.example !== "" ? p.example : null;
  const ref = str(p, "track", "*");
  const neutral = typeof p.not === "number" ? (p.not as number) : null;
  const above = num(p, "above", 0);
  const events = selectTrack(n, p.opening ? "mel" : ref);
  if (events.length === 0)
    return { ok: false, value: 0, target: 1, detail: `nothing plays in ${trackWord(ref)}` };
  if (typeof p.orSound === "string" && events.some((e) => e.s === p.orSound))
    return { ok: true, value: 1, target: 1, detail: `the \`${p.orSound}\` sound is playing` };
  if (p.opening) {
    const tune = pitched(events).filter((e) => R.floor(e.onset) < 8);
    const first = tune[0]?.midi;
    const song =
      first !== undefined &&
      [
        [0, 0, 1, 3],
        [0, 4, 5, 7],
      ].some((shape) => shape.every((offset, i) => tune[i]?.midi === first + offset));
    if (!song)
      return {
        ok: false,
        value: 0,
        target: 1,
        detail:
          "Keep the first four notes on mel. Try `e4 e4 f4 g4` or `c4 e4 f4 g4`, then choose your rhythm and sound",
        where: locAt(rat(0), _ctx, { track: "mel" }),
      };
  }
  const below = typeof p.below === "number" ? (p.below as number) : null;
  const set = events.filter((e) => controlNumber(control, e) !== null);
  const values = set.map((e) => controlNumber(control, e) as number);
  const changes = (v: number): boolean =>
    neutral !== null
      ? Math.abs(v - neutral) > 1e-9
      : below !== null
        ? v < below - 1e-9 && (typeof p.above !== "number" || v > above + 1e-9)
        : v > above + 1e-9;
  // Wave 7 Build: a value that changes the sound counts only where no other control silences it.
  const blocked = (e: NEvent) => (control === "lpenv" ? blockedSweep(e) : silencedBy(control, e));
  const muted = set.find((e) => changes(controlNumber(control, e) as number) && blocked(e));
  const good = set
    .filter((e) => changes(controlNumber(control, e) as number) && !blocked(e))
    .map((e) => controlNumber(control, e) as number);
  if (good.length === 0 && muted)
    return {
      ok: false,
      value: 0,
      target: 1,
      detail: `\`.${call}()\` is set, but ${blocked(muted)}${control === "lpenv" || control === "resonance" ? "" : ": you do not hear it yet"}`,
    };
  const fmtNum = (v: number): string => String(Number(v.toFixed(3))).replace(/^0\./, ".");
  const share = num(p, "share", 0);
  if (good.length > 0 && good.length / events.length < share)
    return {
      ok: false,
      value: good.length / events.length,
      target: share,
      detail: `only ${good.length} of ${events.length} notes in ${trackWord(ref)} have \`.${call}()\` you can hear; the rest are dry. Set it for the whole line${example ? `, such as \`.${call}(${example})\`` : ""}`,
    };
  if (p.opening && good.length > 0) {
    const opening = events.filter((e) => R.floor(e.onset) < 8);
    const wet = opening.filter((e) => changes(controlNumber(control, e) ?? 0) && !silencedBy(control, e));
    if (wet.length < opening.length * share)
      return {
        ok: false,
        detail: "Put the room on mel in the first eight bars. Only those bars play in the song",
        where: locAt(rat(0), _ctx, { track: "mel" }),
      };
  }
  if (good.length > 0)
    return { ok: true, value: 1, target: 1, detail: `\`.${call}()\` set to ${fmtNum(good[0] as number)}` };
  if (values.length === 0)
    return {
      ok: false,
      value: 0,
      target: 1,
      detail: `no sound${ref === "*" ? "" : ` in ${trackWord(ref)}`} has \`.${call}()\` yet${example ? `: add \`.${call}(${example})\` to the line` : ""}`,
    };
  const v = values[0] as number;
  return {
    ok: false,
    value: 0,
    target: 1,
    detail: `\`.${call}(${fmtNum(v)})\` changes nothing you can hear: ${neutral !== null ? `${fmtNum(neutral)} is where the sound already is` : `at ${fmtNum(v)} it adds nothing`}${example ? `. Try \`.${call}(${example})\`` : ""}`,
  };
};

// --- parts-enter ---------------------------------------------------------------------------------------

/**
 * `parts-enter` (U09.L05 "an intro that brings the parts in one at a time"): at least `min` (default 2) times, a
 * learner part is silent for one whole bar or more while another part plays, and plays elsewhere in the piece: a
 * part coming in late, or dropping out and back. Read over the piece's bars (an `arrange()` total). `.mask("1")`
 * silences nothing, so it counts for nothing. params: `min`.
 */
const partsEnter: (deps: CorrectionDeps) => CorrectionRule = (deps) => (n, ctx, p) => {
  const min = num(p, "min", 2);
  const tracks = Object.entries(n.byTrack).filter(([t, es]) => !t.startsWith("band.") && es.length > 0);
  if (tracks.length === 0) return { ok: false, value: 0, target: min, detail: "nothing plays yet" };
  const bars = Math.max(1, Math.min(deps.pieceBars(n, ctx), windowOf(n.all, ctx)));
  const active = new Map<string, boolean[]>(
    tracks.map(([t, es]) => [
      t,
      Array.from({ length: bars }, (_, b) => heardIn(es, rat(b), rat(b + 1)).length > 0),
    ]),
  );
  const runs: { track: string; from: number; to: number; entry: boolean }[] = [];
  for (const [t, act] of active) {
    if (!act.some(Boolean)) continue;
    for (let b = 0; b < bars; b++) {
      if (act[b]) continue;
      let e = b;
      while (e + 1 < bars && !act[e + 1]) e++;
      let othersPlay = false;
      for (let x = b; x <= e && !othersPlay; x++)
        for (const [u, a2] of active) if (u !== t && a2[x]) othersPlay = true;
      if (othersPlay) runs.push({ track: t, from: b, to: e, entry: e + 1 < bars && !!act[e + 1] });
      b = e;
    }
  }
  const barsText = (r: { from: number; to: number }): string =>
    r.from === r.to ? `bar ${r.from + 1}` : `bars ${r.from + 1}–${r.to + 1}`;
  const ok = runs.length >= min;
  const list = runs
    .slice(0, 3)
    .map((r) => `\`${r.track}\` waits ${barsText(r)}`)
    .join(", ");
  return {
    ok,
    value: runs.length,
    target: min,
    detail: ok
      ? `${runs.length} ${runs.length === 1 ? "entry or drop-out" : "entries or drop-outs"}: ${list}`
      : runs.length === 0
        ? "every part plays in every bar: no part comes in late or drops out. A `.mask()` with a 0 in it mutes a part for that bar"
        : `a part comes in late or drops out ${runs.length === 1 ? "once" : `${runs.length} times`} (${list}); the brief asks for ${min}. Mask another part, so the parts come in one at a time`,
  };
};

/**
 * Every correction rule also takes `alsoUses` (toolbox IDs): once the effect is there, the code must also write it
 * with one of these tools ("splits a beat, written with `[ ]`"), so one required rule carries both the effect and
 * the notation the step teaches. The effect is checked first; the notation only after it.
 */
export function withAlsoUses(rule: CorrectionRule, deps: CorrectionDeps): CorrectionRule {
  return (n, ctx, p) => {
    const res = rule(n, ctx, p);
    const also = strs(p, "alsoUses");
    if (!also || also.length === 0 || !res.ok) return res;
    const u = deps.toolUse(ctx, also, n);
    return u.used
      ? res
      : {
          ok: false,
          value: 0.5,
          target: 1,
          credit: 0.5,
          detail: `${res.detail}; now write it with ${u.label}, as the step asks`,
        };
  };
}

/** The custom rules of the corrections pass, by name (merged into `CUSTOM_RULES`). */
export function correctionRules(deps: CorrectionDeps): Record<string, CorrectionRule> {
  const rules = correctionRuleTable(deps);
  return Object.fromEntries(Object.entries(rules).map(([k, r]) => [k, withAlsoUses(r, deps)]));
}
function correctionRuleTable(deps: CorrectionDeps): Record<string, CorrectionRule> {
  return {
    "last-chord": lastChord(deps),
    "song-kept": songKept(deps),
    "tuplets-every-bar": tupletsEveryBar,
    "swung-offbeats": swungOffbeats,
    "voiced-with": voicedWith,
    "silent-beat": silentBeat,
    "split-beat": splitBeat,
    held,
    "bars-differ": barsDiffer,
    "speed-change": speedChange,
    "broken-chord": brokenChord,
    "black-keys": blackKeys,
    "chance-varies": chanceVaries,
    echo: echo(deps),
    "transposed-copy": transposedCopy(deps),
    "distinct-keys": distinctKeys(deps),
    "orbits-differ": orbitsDiffer,
    "call-response": callResponse,
    "stack-intervals": stackIntervals,
    "chords-per-bar": chordsPerBar(deps),
    "control-set": controlSet,
    "parts-enter": partsEnter(deps),
  };
}
