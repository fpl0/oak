// Wave 6 (docs/design/wave6.md §3.2; contracts §6.6 C6, C7, CF-A, CF-T and the U12–U17 Makes). The rule fields
// content-kit 5 added, built on the analyzers the views use (`keysByBar`, `outsideChordKind`, `appliedReading`,
// `guideTones`, `pivotChords`, `velocityGhosts`), so a rule, a lens and a checklist can never disagree:
//   mode             `anyOf` and `tonic: "declared"` (C6: Mixolydian or Dorian, the learner's own tonic)
//   contains-rn      `kind` (any secondary dominant, any borrowed chord) and `inOrder` (♭VI–♭VII–I); every chord
//                    read in the key in force at its bar
//   form             `contains` with the `*` pattern (a bridge somewhere), `@song` with `extra` (CF-T.S4)
//   guide-tones      `at` and `maxMoveSemis` (U12.L05)
//   modulation       the key plan first, and `via` (a pivot chord, or none; U17.L01)
//   velocity-ghosts  `drum` and `accents` (U13.L02)
//   reharmonize      the same tune over new chords (U16.L05)
//   key-change       the chords must move with the tune (C7's lift)
// Every detail names the fault in the course's words; none shames.
import type {
  KeySpec,
  NEvent,
  OutsideChordKind,
  Rat,
  RubricRule,
  ScaleMode,
  SchemaFeature,
} from "@oak/content-kit";
import { MODE_CHARACTERISTIC, R, rat } from "@oak/content-kit";
import type { ChordId } from "@oak/theory";
import {
  appliedReading,
  guideTones as chordGuideTones,
  chromaticChordKind,
  displayRN,
  isMinorish,
  keyDisplay,
  keyFromScaleCtx,
  METERS,
  outsideChordKind,
  parseChordSymbol,
  parseRN,
  pcOf,
  pivotChords,
  relativeKey,
  rnToChord,
  romanOf,
  scalePcs,
  spellMidi,
  toLeadSheet,
  transposeKey,
  triadCore,
} from "@oak/theory";
import type { ChordSlot } from "../analyze/chords.ts";
import { romanShown, slotAt } from "../analyze/chords.ts";
import { inCycles, locAt, mod12, modeOf, onsets, pitched, ratKey } from "../analyze/events.ts";
import { velocityGhosts } from "../analyze/groove.ts";
import { keyOf } from "../analyze/key.ts";
import { chordKeys, keyChangesByBar, keysByBar } from "../analyze/key-plan.ts";
import { barChordAt, isStrong, melodyLine, type Note } from "../analyze/melody.ts";
import { detectDevices } from "../analyze/piece.ts";
import { sectionsFromAst } from "../analyze/sections.ts";
import { straightenSwungLines } from "../analyze/swing.ts";
import { audiblePeriodOf, loopPassBars, selectTrack, tracksOfRole } from "../analyze/tracks.ts";
import { tupletsOf } from "../analyze/wave6-views.ts";
import { diag } from "../feedback/catalog.ts";
import { SILENT_GAIN } from "../normalize/nevent.ts";
import type { MatchResult, Normalized } from "../types.ts";
import type { RubricContext } from "./context.ts";
import { keyChangeParts } from "./key-change-parts.ts";
import {
  isDominantOnMajorTonic,
  linesOf,
  pieceBars,
  pieceSlots,
  type RuleEval,
  resolvesByRoot,
  rnChordFits,
  seventhFamily,
} from "./rules.ts";
import { sectionCopy } from "./section-copies.ts";
import { scopeToSection } from "./wave5-rules.ts";

type RuleOf<K extends RubricRule["rule"]> = Extract<RubricRule, { rule: K }>;

export interface UnbuiltRuleField {
  rule: RubricRule["rule"];
  /** The content-kit feature that names it (`SCHEMA_FEATURES`); `null` for a whole rule. */
  feature: SchemaFeature | null;
  /** What the learner-facing detail says is not checked yet. */
  what: string;
  uses(rule: RubricRule): boolean;
}
/**
 * Rule fields with no analyzer behind them. Empty since the Wave 6 Build: every field of content-kit 5 is graded
 * below. A field added to the schema before its analyzer goes here, so it fails with `rubric.unknown` and never
 * passes silently.
 */
export const WAVE6_UNBUILT: readonly UnbuiltRuleField[] = [];
/** The first field of `rule` that has no analyzer yet, or `null` when the rule can be evaluated. */
export function unbuiltWave6(rule: RubricRule): UnbuiltRuleField | null {
  return WAVE6_UNBUILT.find((f) => f.uses(rule)) ?? null;
}
/** The honest outcome of a rule that cannot be evaluated yet. */
export function notBuiltYet(rule: RubricRule, field: Pick<UnbuiltRuleField, "what">): RuleEval {
  return {
    ok: false,
    detail: `not built yet: ${field.what}`,
    extra: [diag("rubric.unknown", { rule: rule.rule })],
  };
}
/** Matcher fields with no implementation: none since `harmony.wrongQuality` was built (match/harmony.ts, d11). */
export function unbuiltWave6Matcher(_m: unknown): MatchResult | null {
  return null;
}

// --- shared readings ------------------------------------------------------------------------------------------

const pct = (x: number): string => `${Math.round(x * 100)}%`;
const times = (n: number): string => (n === 1 ? "once" : n === 2 ? "twice" : `${n} times`);
const flat = (s: string): string => s.replace(/^b/, "♭").replace(/^#/, "♯");
const noteWord = (name: string): string =>
  `${name.charAt(0).toUpperCase()}${name
    .slice(1)
    .replace(/-?\d+$/, "")
    .replace(/#/g, "♯")
    .replace(/b/g, "♭")}`;
const pcWord = (pc: number, key: KeySpec | null, chord?: ChordId): string =>
  noteWord(spellMidi(60 + mod12(pc), { key, ...(chord ? { chord } : {}) }).name);
const midiWord = (midi: number, key: KeySpec | null, chord?: ChordId): string => {
  const s = spellMidi(Math.round(midi), { key, ...(chord ? { chord } : {}) }).name;
  return `${s.charAt(0).toUpperCase()}${s.slice(1).replace(/#/g, "♯").replace(/b/g, "♭")}`;
};
const rootPos = (c: ChordId): ChordId => ({ ...c, bassPc: c.rootPc });
const coreEq = (a: ChordId | null | undefined, b: ChordId | null | undefined): boolean =>
  !!a && !!b && triadCore(a).rootPc === triadCore(b).rootPc && triadCore(a).quality === triadCore(b).quality;
const barOf = (at: Rat, ctx: RubricContext): number => R.floor(at) + (ctx.pickup ? 0 : 1);

/** The key at every bar of the piece a rule reads (the scoped section when the rule has one). */
export function ruleKeys(n: Normalized, ctx: RubricContext): KeySpec[] {
  if (ctx.keyByBar) return ctx.keyByBar;
  const reach = n.all.reduce((m, e) => Math.max(m, R.floor(e.onset) + 1), 0);
  const bars = Math.max(1, pieceBars(n, ctx), reach);
  return keysByBar(n, bars, {
    key: ctx.key ?? null,
    code: ctx.code,
    ...(ctx.keyPlan ? { keyPlan: ctx.keyPlan } : {}),
    pickup: !!ctx.pickup,
  });
}

/** One chord as a rule reads it: in root position, in the key in force where it sounds. */
export interface ChordRead {
  slot: ChordSlot;
  chord: ChordId;
  /** 1-based bar for messages (0 = the pickup bar). */
  bar: number;
  key: KeySpec;
  next: ChordId | undefined;
}
/**
 * The chords of the piece in order, a held or re-struck chord once, each with its key. A dominant that leads into
 * a new key belongs to that key: the A7 before a chorus lifted to D is D's own V7, not a secondary dominant of C
 * (so a lift is never also "a secondary dominant that resolves").
 */
export function readChords(n: Normalized, ctx: RubricContext, track?: string): ChordRead[] {
  const merged: ChordSlot[] = [];
  for (const s of pieceSlots(n, track)) {
    if (!s.chord) continue;
    const last = merged[merged.length - 1];
    if (last && coreEq(last.chord, s.chord) && last.chord?.quality === s.chord.quality) continue;
    merged.push(s);
  }
  const keys = slotKeys(n, ctx, merged);
  if (!keys) return [];
  return merged.map((slot, i) => {
    const nextSlot = merged[i + 1];
    return {
      slot,
      chord: rootPos(slot.chord as ChordId),
      bar: barOf(slot.span[0], ctx),
      key: keys[i] as KeySpec,
      next: nextSlot?.chord ? rootPos(nextSlot.chord) : undefined,
    };
  });
}
/**
 * The key each slot is read in (aligned with `slots`); `null` when the piece has no key to read. A dominant that
 * leads into a new key is read in that key.
 */
export function slotKeys(n: Normalized, ctx: RubricContext, slots: readonly ChordSlot[]): KeySpec[] | null {
  const base = keyOf(n.all, ctx.key ?? null);
  if (!base) return null;
  return chordKeys(slots, ruleKeys(n, ctx), base);
}
/** "V7/V (D7)": the numeral in root position and the symbol. */
const chordText = (c: ChordId, key: KeySpec, next?: ChordId): string =>
  `${romanShown(romanOf(c, key, next))} (${toLeadSheet(c)})`;
/** The same on the triad core, with no applied reading: "ii (Dm)". */
const plainText = (c: ChordId, key: KeySpec): string => {
  const core: ChordId = { ...c, quality: triadCore(c).quality, ext: [] };
  return `${romanShown(romanOf(core, key))} (${toLeadSheet(c)})`;
};
const barWord = (bar: number): string => (bar === 0 ? "the pickup bar" : `bar ${bar}`);

// --- mode (C6, U14.L06) ---------------------------------------------------------------------------------------

const CHARACTERISTIC: Record<string, number> = {
  dorian: 9,
  mixolydian: 10,
  lydian: 6,
  phrygian: 1,
  minor: 8,
  locrian: 6,
};
const AVOID: Record<string, number[]> = {
  mixolydian: [11],
  dorian: [8],
  lydian: [5],
  phrygian: [2],
  minor: [11, 9],
  major: [10],
};
/** The scale the piece's own code names most (`.scale("G4:mixolydian")`), `null` when no line has a scale. */
function statedScale(n: Normalized): KeySpec | null {
  const ctxs = pitched(n.all)
    .map((e) => e.scaleCtx)
    .filter((s): s is string => typeof s === "string");
  if (ctxs.length === 0) return null;
  const strip = (s: string): string => s.replace(/-?\d+(?=\s)/, "");
  const first = strip(ctxs[0] as string);
  // The first scale of the piece when it is as common as any other; else the most common one.
  const top = modeOf(ctxs.map(strip));
  const pick =
    ctxs.filter((s) => strip(s) === first).length >= ctxs.filter((s) => strip(s) === top).length
      ? first
      : top;
  return pick ? keyFromScaleCtx(pick) : null;
}
interface ModeTry {
  mode: ScaleMode;
  problems: string[];
  where?: RuleEval["where"];
  summary: string;
}
function tryMode(
  mode: ScaleMode,
  tonic: string,
  requireCharacteristic: boolean,
  n: Normalized,
  ctx: RubricContext,
  vampChords?: Normalized,
  requireHome = false,
): ModeTry {
  const tonicPc = pcOf(tonic);
  const key: KeySpec = { tonic, mode };
  const name = keyDisplay(key);
  const notes = pitched(n.all);
  const colour = (MODE_CHARACTERISTIC as Record<string, { tone: string; replaces: string } | undefined>)[
    mode
  ];
  const avoided = notes.filter((e) => (AVOID[mode] ?? []).includes(mod12(e.midi - tonicPc)));
  const ch = CHARACTERISTIC[mode];
  const colourNotes =
    ch === undefined
      ? []
      : notes.filter((e) => mod12(e.midi - tonicPc) === ch && isStrong(e.onset, ctx.meter, "strong"));
  // An octave doubling or a unison in two parts is still one attack on one beat.
  const strongChar = onsets(colourNotes).length;
  const toneName = ch === undefined ? "" : pcWord(tonicPc + ch, key);
  const toneText = colour ? `${flat(colour.tone)} (${toneName})` : toneName;
  const problems: string[] = [];
  let where: RuleEval["where"];
  const first = avoided[0];
  if (first) {
    const got = pcWord(first.midi, { tonic, mode: isMinorish(mode) ? "minor" : "major" });
    const at = locAt(first.onset, ctx, { track: first.track, noteIds: avoided.map((e) => e.id) });
    where = at;
    problems.push(
      colour
        ? `${got} in ${barWord(at.bar ?? 0)} is degree ${flat(colour.replaces)}; ${name} has ${toneText} in its place`
        : `${avoided.length} note(s) outside ${name}`,
    );
  }
  if (vampChords && !first) {
    const allowed = new Set<number>(scalePcs(key));
    const outside = notes.find((e) => !allowed.has(mod12(e.midi)));
    if (outside) {
      where = locAt(outside.onset, ctx, { track: outside.track });
      problems.push(
        `listen to ${pcWord(outside.midi, key)} on ${outside.track} in bar ${where.bar}, outside ${name}`,
      );
    }
  }
  if (requireCharacteristic && strongChar < 2)
    problems.push(
      colour
        ? `its colour note ${toneText} is on a strong beat ${strongChar === 0 ? "0 times" : times(strongChar)}; put it on beat 1 or 3 at least twice`
        : `its colour tone is on a strong beat ${strongChar}× (at least 2)`,
    );
  const home = homeShare(vampChords ?? n, ctx, tonicPc, isMinorish(mode) ? 3 : 4);
  // Corrections pass: the home chord carries the mode's own 3rd (D Dorian's is D minor, G Mixolydian's G major).
  if (home?.wrongThird) {
    const third = isMinorish(mode) ? 3 : 4;
    const at = locAt(rat(home.wrongThird.bar), ctx);
    where ??= at;
    problems.push(
      `the home chord in ${barWord(at.bar ?? 0)} is ${home.wrongThird.name}, with ${pcWord(tonicPc + 7 - third, key)}; ${name}'s home chord is ${third === 3 ? "minor" : "major"}, with ${pcWord(tonicPc + third, key)} as its 3rd`,
    );
  }
  if (requireHome && !home)
    problems.push(
      `Give the vamp a home. Try a ${noteWord(tonic)} bass pedal under your riff, or start at least 40% of the bars on the home chord`,
    );
  if (vampChords && (!home || home.share < 0.5) && !home?.wrongThird) {
    problems.push(
      `start at least four of the eight bars on ${tonic}${isMinorish(mode) ? " minor" : " major"}, the home chord`,
    );
  } else if (home !== null && home.share < 0.4 && !home.wrongThird)
    problems.push(
      `the ${noteWord(tonic)} ${home.what} is in ${pct(home.share)} of the bars; the home ${home.what} needs at least 40%`,
    );
  const summary = `${name}${colour && strongChar > 0 ? `: ${toneText} on a strong beat ${times(strongChar)}` : ""}${home ? `, home in ${pct(home.share)} of the bars` : ""}`;
  return { mode, problems, ...(where ? { where } : {}), summary };
}
/**
 * The share of bars that start on the home chord: read from the chord tracks; with no chord track, from the bass
 * (a riff over a pedal has its home in the bass); `null` when the piece has neither, so the test is not made.
 */
function homeShare(
  n: Normalized,
  ctx: RubricContext,
  tonicPc: number,
  third?: 3 | 4,
): { share: number; what: string; wrongThird?: { bar: number; name: string } } | null {
  const reach = n.all.reduce((m, e) => Math.max(m, R.floor(e.onset) + 1), 0);
  // An arranged piece is as long as its `arrange()` total, not the window the grader queried (an eight-bar vamp
  // graded over sixteen bars is home in 4 of its 8 bars, not 4 of 16).
  const window = Math.max(ctx.bars ?? 0, reach, 1);
  const bars = ctx.totalBars ? Math.max(1, Math.min(ctx.totalBars, window)) : window;
  const chordEvents =
    n.all.filter((e) => e.chordSymbol !== undefined).length > 0 || tracksOfRole(n, "chords").length > 0;
  if (chordEvents) {
    const slots = pieceSlots(n);
    // The chord of a bar: the one sounding on beat 1, else the bar's own (chords pushed with `.early()` or
    // comped off the beat leave beat 1 empty).
    const perBar = Array.from(
      { length: bars },
      (_, b) => slotAt(slots, rat(b))?.chord ?? barChordAt(slots, rat(b))?.chord ?? null,
    );
    if (perBar.some((c) => c)) {
      // A chord on the tonic with the other 3rd is not this mode's home chord (D major under D Dorian).
      const thirdOf = (c: ChordId): number | null => {
        const q = triadCore(c).quality;
        return q === "maj" || q === "aug" ? 4 : q === "min" || q === "dim" ? 3 : null;
      };
      const wrong = third
        ? perBar.findIndex((c) => !!c && c.rootPc === tonicPc && thirdOf(c) !== null && thirdOf(c) !== third)
        : -1;
      const isHome = (c: ChordId | null): boolean =>
        !!c && c.rootPc === tonicPc && (!third || thirdOf(c) === null || thirdOf(c) === third);
      return {
        share: perBar.filter(isHome).length / bars,
        what: "chord",
        ...(wrong >= 0
          ? { wrongThird: { bar: wrong, name: toLeadSheet(rootPos(perBar[wrong] as ChordId)) } }
          : {}),
      };
    }
  }
  const bass = pitched(tracksOfRole(n, "bass").flatMap((t) => n.byTrack[t] ?? []));
  if (bass.length === 0) return null;
  let homeBars = 0;
  for (let b = 0; b < bars; b++) {
    const inBar = bass.filter((e) => R.floor(e.onset) === b).sort((x, y) => R.cmp(x.onset, y.onset));
    const held = bass.find((e) => R.lt(e.onset, rat(b)) && R.lt(rat(b), R.add(e.onset, e.dur)));
    const lead = inBar[0] ?? held;
    if (lead && mod12(lead.midi) === tonicPc) homeBars++;
  }
  return { share: homeBars / bars, what: "bass note" };
}
/** Whether the piece's own 3rd above `tonicPc` is major or minor (`null`: neither, or as many of each). */
function thirdFamily(n: Normalized, tonicPc: number): "major" | "minor" | null {
  const notes = pitched(n.all);
  const maj = notes.filter((e) => mod12(e.midi - tonicPc) === 4).length;
  const min = notes.filter((e) => mod12(e.midi - tonicPc) === 3).length;
  return maj > min ? "major" : min > maj ? "minor" : null;
}
export function modeRule(r: RuleOf<"mode">, n: Normalized, ctx: RubricContext): RuleEval {
  if (pitched(n.all).length === 0) return { ok: false, detail: "no pitched notes" };
  const stated = statedScale(n);
  const declared = r.tonic === "declared";
  // With no scale in the code the piece is read on its first chord (a vamp starts at home), else on the brief's key.
  const firstChord = declared && !stated ? (pieceSlots(n).find((x) => x.chord)?.chord ?? null) : null;
  const tonic = declared
    ? (stated?.tonic ??
      (firstChord ? pcWord(firstChord.rootPc, null).replace("♯", "#").replace("♭", "b") : null) ??
      ctx.key?.tonic ??
      keyOf(n.all, null)?.tonic ??
      "C")
    : r.tonic;
  const modes: ScaleMode[] = r.anyOf && r.anyOf.length > 0 ? r.anyOf : [r.mode];
  // A choice of modes is settled by the piece's own 3rd: a vamp with a major 3rd is not Dorian, whatever its 6th.
  const family = modes.length > 1 ? thirdFamily(n, pcOf(tonic)) : null;
  const eligible = modes.filter(
    (m) => m === stated?.mode || family === null || (isMinorish(m) ? "minor" : "major") === family,
  );
  const pool = eligible.length > 0 ? eligible : modes;
  // The mode the code names leads (its faults are the ones the learner should read), then the brief's order.
  const order = [...pool].sort(
    (a, b) => Number(b === stated?.mode) - Number(a === stated?.mode) || modes.indexOf(a) - modes.indexOf(b),
  );
  const tries = order.map((m) =>
    tryMode(m, tonic, r.requireCharacteristic, n, ctx, undefined, r.requireHome),
  );
  const pass = tries.find((t) => t.problems.length === 0);
  if (pass) return { ok: true, detail: pass.summary };
  const shown = tries[0] as ModeTry;
  const names = modes.map((m) => keyDisplay({ tonic, mode: m }).replace(/^\S+\s/, ""));
  const asked =
    names.length > 1 ? `${names.slice(0, -1).join(", ")} or ${names[names.length - 1]}` : names[0];
  const lead: string[] = [];
  if (declared && !stated)
    lead.push(
      `no line names a scale, so this is read on ${noteWord(tonic)}${firstChord ? ", your first chord" : ""}: write \`.scale("${tonic}4:${shown.mode}")\``,
    );
  else if (stated && modes.length > 1 && !modes.includes(stated.mode))
    lead.push(`the scale in the code is ${keyDisplay(stated)}; the brief asks for ${asked}`);
  return {
    ok: false,
    detail: [...lead, ...shown.problems].join("; "),
    ...(shown.where ? { where: shown.where } : {}),
  };
}

/** A fixed home and two distinct parts for U14. C6 keeps the open tonic and pedal-bass option of `mode`. */
export function modalVamp(n: Normalized, ctx: RubricContext, p: Record<string, unknown>): RuleEval {
  const tonic = typeof p.tonic === "string" ? p.tonic : (ctx.key?.tonic ?? "D");
  // The evaluator may query sixteen bars. Only the eight-bar ending belongs to this task.
  const audible = pitched(inCycles(n.all, 0, 8)).filter(
    (e) => !e.drum && e.gain > 0 && R.lt(rat(0), e.clipDur ?? e.dur),
  );
  const chords = audible.filter((e) => e.track === "chords");
  const harmony = { ...n, all: chords, byTrack: { chords } };
  const miss = (track: string, detail: string) => ({
    ok: false,
    detail,
    where: locAt(rat(0), ctx, { track }),
  });
  if (!pieceSlots(harmony, "chords").some((x) => x.chord))
    return miss("chords", `Give the riff a chords line. Try ${tonic}m or ${tonic} major in bar 1`);
  // A parallel line or a reversed second stereo voice is welcome. Look for a change in the
  // pitches across attacks so that repeating one stack cannot substitute for a moving riff.
  const moving = ["gtr", "mel", "riff", "lead"].some((track) => {
    const events = audible.filter((e) => e.track === track);
    const attacks = new Map<string, Set<number>>();
    for (const e of events) {
      const key = ratKey(e.onset);
      const pcs = attacks.get(key) ?? new Set<number>();
      pcs.add(mod12(e.midi));
      attacks.set(key, pcs);
    }
    const shapes = new Set([...attacks.values()].map((pcs) => [...pcs].sort().join(",")));
    return shapes.size > 1 && new Set(events.map((e) => mod12(e.midi))).size > 1;
  });
  if (!moving)
    return miss("gtr", "Play a riff on the gtr line. Move to a second note name on a different beat");
  const piece = { ...n, all: audible };
  const preferred = statedScale(piece)?.mode;
  const modes: ScaleMode[] = ["dorian", "mixolydian", "phrygian", "lydian"];
  // A letter-name solution is just as good. If it misses, explain the closest scale.
  const distance = (mode: ScaleMode) => {
    const scale = new Set<number>(scalePcs({ tonic, mode }));
    return mode === preferred ? -1 : audible.filter((e) => !scale.has(mod12(e.midi))).length;
  };
  modes.sort((a, b) => distance(a) - distance(b));
  const ending = { ...ctx, bars: 8, totalBars: 8 };
  const tries = modes.map((mode) => tryMode(mode, tonic, true, piece, ending, harmony));
  const pass = tries.find((t) => t.problems.length === 0);
  if (pass) return { ok: true, detail: pass.summary };
  const best = tries[0] as ModeTry;
  return {
    ok: false,
    detail: `For ${keyDisplay({ tonic, mode: best.mode })}, ${best.problems.join("; ")}`,
    where:
      best.where ??
      locAt(rat(0), ctx, { track: best.problems.some((s) => s.includes("home chord")) ? "chords" : "gtr" }),
  };
}

// --- contains-rn: kind, inOrder, the key in force (C7, CF-A, U15, U16) --------------------------------------------

const KIND_WORDS: Record<OutsideChordKind, [string, string]> = {
  "secondary-dominant": ["a secondary dominant", "secondary dominant"],
  "applied-leading-tone": ["a leading-tone chord of another chord", "applied leading-tone chord"],
  borrowed: ["a borrowed chord", "borrowed chord"],
};
const rnShown = (rn: string, key: KeySpec): string => {
  const p = parseRN(rn, key);
  return p ? displayRN(p) : flat(rn);
};
const heardText = (chords: readonly ChordRead[]): string => {
  const heard = [...new Set(chords.map((c) => plainText(c.chord, c.key)))];
  return heard.length === 0
    ? "no chords here"
    : `the chords here: ${heard.slice(0, 4).join(", ")}${heard.length > 4 ? ", …" : ""}`;
};
/** Whether a dominant (plain or applied) goes where it points: V → I, V/x → x; by root, so a chain counts. */
function resolves(c: ChordRead): { applied: boolean; ok: boolean; target: ChordId | null } {
  const a = appliedReading(c.chord, c.key, c.next);
  if (a) return { applied: true, ok: a.resolves, target: a.target.chord };
  const ok = !!c.next && resolvesByRoot(c.chord, c.next);
  return { applied: false, ok, target: null };
}
function unresolvedText(c: ChordRead): string {
  const res = resolves(c);
  const self = chordText(c.chord, c.key, c.next);
  const goal = res.target
    ? plainText(res.target, c.key)
    : ["dim", "dim7"].includes(c.chord.quality)
      ? `the chord a half step above it (${pcWord(c.chord.rootPc + 1, c.key)})`
      : `the chord a 4th above it (${pcWord(c.chord.rootPc + 5, c.key)})`;
  return c.next
    ? `${self} in ${barWord(c.bar)} doesn't resolve: it goes to ${plainText(c.next, c.key)}, not to ${goal}`
    : `${self} in ${barWord(c.bar)} doesn't resolve: it is the last chord; follow it with ${goal}`;
}

/** `contains-rn` with `kind` and/or `inOrder` (the plain numeral list stays in rules.ts). */
export function containsRnWave6(r: RuleOf<"contains-rn">, n: Normalized, ctx: RubricContext): RuleEval {
  const chords = readChords(n, ctx, r.track);
  if (chords.length === 0)
    return {
      ok: false,
      value: 0,
      target: r.min,
      detail:
        r.track === "@chords"
          ? "Play the chords on their own line. Try naming the track chords and voice the changes there"
          : "no chords found",
    };
  const reach = n.all.reduce((m, e) => Math.max(m, R.floor(e.onset) + 1), 0);
  const passBars = loopPassBars(n.all, Math.max(ctx.bars ?? 0, reach));
  return r.inOrder ? containsRun(r, chords, ctx) : containsKind(r, chords, ctx, passBars);
}
function containsKind(
  r: RuleOf<"contains-rn">,
  chords: readonly ChordRead[],
  ctx: RubricContext,
  passBars: number,
): RuleEval {
  const kinds = r.kind ?? [];
  const hits: ChordRead[] = [];
  let unresolved: ChordRead | null = null;
  // "At least two" counts on one pass of the loop (a single door heard twice is one door; U15.L03–L06).
  const pass = r.min > 1 ? passBars : Number.POSITIVE_INFINITY;
  for (const c of chords) {
    if (R.floor(c.slot.span[0]) >= pass) continue;
    const kind = outsideChordKind(c.chord, c.key, c.next);
    const byKind = kind !== null && kinds.includes(kind);
    const byName = r.rn.some((x) => {
      const p = parseRN(x, c.key);
      if (!p || !rnChordFits(c.chord, p, rnToChord(p, c.key), c.key)) return false;
      return !p.of || !!romanOf(c.chord, c.key, c.next).of;
    });
    if (!byKind && !byName) continue;
    const dominantLike =
      kind === "secondary-dominant" || kind === "applied-leading-tone" || (byName && !byKind);
    if (r.mustResolve && dominantLike && !resolves(c).ok) {
      unresolved ??= c;
      continue;
    }
    hits.push(c);
  }
  const what = [
    ...kinds.map((k) => KIND_WORDS[k][1]),
    ...(r.rn.length ? [r.rn.map((x) => rnShown(x, (chords[0] as ChordRead).key)).join("/")] : []),
  ].join(" or ");
  const ok = hits.length >= r.min;
  const found = hits
    .slice(0, 3)
    .map((c) => {
      const res = appliedReading(c.chord, c.key, c.next);
      const to = res && c.next ? ` → ${chordText(c.next, c.key)}` : "";
      return `${chordText(c.chord, c.key, c.next)}${to} in ${barWord(c.bar)}`;
    })
    .join("; ");
  const need = r.min === 1 ? "" : ` (${hits.length} of ${r.min})`;
  const detail = ok
    ? found
    : unresolved
      ? `${unresolvedText(unresolved)}${need}`
      : hits.length > 0
        ? `${found}; the brief asks for ${r.min}`
        : `no ${what}${r.mustResolve ? " that resolves" : ""} yet (${heardText(chords)})`;
  const at = !ok && unresolved ? unresolved : null;
  return {
    ok,
    value: hits.length,
    target: r.min,
    detail,
    ...(at ? { where: locAt(at.slot.span[0], ctx, { slot: chords.indexOf(at) + 1 }) } : {}),
  };
}
function containsRun(r: RuleOf<"contains-rn">, chords: readonly ChordRead[], ctx: RubricContext): RuleEval {
  const len = r.rn.length;
  if (len === 0)
    return {
      ok: false,
      detail: "the rule names no chords",
      extra: [diag("rubric.unknown", { rule: "contains-rn" })],
    };
  // Each run is read in the key of its first chord: ♭VI–♭VII–I is one gesture in one key.
  const wantAt = (i: number) => {
    const key = (chords[i] as ChordRead).key;
    return r.rn.map((x) => {
      const parsed = parseRN(x, key);
      return parsed ? { parsed, want: rnToChord(parsed, key), key } : null;
    });
  };
  let count = 0;
  let best = { len: 0, at: -1 };
  let unresolved: ChordRead | null = null;
  // Corrections gate (AS-26): a numeral written with a 7 ("V7/ii", "Imaj7", "viio7") asks for that seventh
  // family (9ths/13ths keep their 7th family, while triads and 6/69/add9 have no 7th); otherwise compare triad core.
  let triadOnly: { at: ChordRead; rn: string } | null = null;
  let domTonic: { at: ChordRead; rn: string; want: ChordId } | null = null;
  const TRIAD_QUALITIES = new Set(["maj", "min", "dim", "aug"]);
  const fits = (
    c: ChordRead,
    target:
      | { parsed: NonNullable<ReturnType<typeof parseRN>>; want: ChordId; key: KeySpec }
      | null
      | undefined,
    k: number,
  ): boolean => {
    if (!target || !coreEq(c.chord, target.want)) return false;
    const wantFam = seventhFamily(target.want);
    if (wantFam !== null) {
      const gotFam = seventhFamily(c.chord);
      if (gotFam === null) {
        if (TRIAD_QUALITIES.has(c.chord.quality)) triadOnly ??= { at: c, rn: r.rn[k] as string };
        return false;
      }
      if (gotFam !== wantFam) return false;
    }
    if (isDominantOnMajorTonic(c.chord, target.parsed, target.want, target.key)) {
      domTonic ??= { at: c, rn: r.rn[k] as string, want: target.want };
      return false;
    }
    return rnChordFits(c.chord, target.parsed, target.want, target.key);
  };
  for (let i = 0; i < chords.length; i++) {
    const want = wantAt(i);
    let k = 0;
    while (k < len && i + k < chords.length && fits(chords[i + k] as ChordRead, want[k], k)) k++;
    if (k > best.len) best = { len: k, at: i };
    if (k < len) continue;
    const last = chords[i + len - 1] as ChordRead;
    if (r.mustResolve && !resolves(last).ok) {
      unresolved ??= last;
      continue;
    }
    count++;
    i += len - 1;
  }
  const key0 = (chords[Math.max(0, best.at)] as ChordRead).key;
  const run = r.rn.map((x) => rnShown(x, key0)).join(" → ");
  const ok = count >= r.min;
  if (ok) {
    const first = chords[best.at] as ChordRead;
    return {
      ok,
      value: count,
      target: r.min,
      detail: `${run} from ${barWord(first.bar)}${count > 1 ? ` (${times(count)})` : ""}`,
    };
  }
  let detail: string;
  let whereAt: ChordRead | null = null;
  const t = triadOnly as { at: ChordRead; rn: string } | null;
  const d = domTonic as { at: ChordRead; rn: string; want: ChordId } | null;
  if (unresolved) {
    detail = unresolvedText(unresolved);
    whereAt = unresolved;
  } else if (d && count === 0) {
    const home = toLeadSheet(rootPos(d.want));
    const homeMaj7 = toLeadSheet({ ...rootPos(d.want), quality: "maj7" });
    detail = `${plainText(d.at.chord, d.at.key)} in ${barWord(d.at.bar)} is a dominant seventh, which leans away from home instead of resting as ${rnShown(d.rn, d.at.key)}: try ${home} or ${homeMaj7}`;
    whereAt = d.at;
  } else if (t && count === 0) {
    detail = `${plainText(t.at.chord, t.at.key)} in ${barWord(t.at.bar)} is a plain triad: ${rnShown(t.rn, t.at.key)} is a seventh chord${(() => {
      const pr = parseRN(t.rn, t.at.key);
      return pr ? `, ${toLeadSheet(rootPos(rnToChord(pr, t.at.key)))}` : "";
    })()}. Add its 7th`;
    whereAt = t.at;
  } else if (count > 0) detail = `${run} ${times(count)}; the brief asks for ${r.min}`;
  else if (best.len === 0) {
    const want = wantAt(0)[0]?.want;
    detail = `no ${run} in a row yet: there is no ${rnShown(r.rn[0] as string, key0)}${want ? ` (${toLeadSheet(rootPos(want))})` : ""} (${heardText(chords)})`;
  } else {
    const start = chords[best.at] as ChordRead;
    const got = chords[best.at + best.len];
    const want = wantAt(best.at)[best.len]?.want;
    const had = r.rn
      .slice(0, best.len)
      .map((x) => rnShown(x, start.key))
      .join(" → ");
    const wantText = `${rnShown(r.rn[best.len] as string, start.key)}${want ? ` (${toLeadSheet(rootPos(want))})` : ""}`;
    detail = got
      ? `${had} is there from ${barWord(start.bar)}, but then comes ${plainText(got.chord, start.key)}, not ${wantText}`
      : `${had} is there from ${barWord(start.bar)}, but nothing follows it: go on to ${wantText}`;
    whereAt = got ?? start;
  }
  return {
    ok,
    value: count,
    target: r.min,
    detail,
    ...(whereAt ? { where: locAt(whereAt.slot.span[0], ctx, { slot: chords.indexOf(whereAt) + 1 }) } : {}),
  };
}

// --- form: contains, *, @song (CF-A, CF-T.S4) ---------------------------------------------------------------------

const lettersOf = (names: readonly string[]): string => {
  const seen: string[] = [];
  return names
    .map((x) => {
      if (!seen.includes(x)) seen.push(x);
      return String.fromCharCode(65 + seen.indexOf(x));
    })
    .join("");
};
/** `form` with `contains`, the `*` pattern, the `@song` pattern or `extra`. `plain` is the fixed-pattern check. */
export function formWave6(
  r: RuleOf<"form">,
  n: Normalized,
  ctx: RubricContext,
  plain: (pattern: string, sections: readonly { label: string; tag: string }[]) => boolean,
): RuleEval {
  const s = sectionsFromAst(ctx.code);
  if (!s)
    return {
      ok: false,
      detail: "no sections: write one `arrange()` per labelled track",
      extra: [diag("form.no-sections")],
    };
  if ("inconsistent" in s)
    return {
      ok: false,
      detail: s.inconsistent.detail,
      extra: [
        diag("form.inconsistent-arrange", { detail: s.inconsistent.detail }, { track: s.inconsistent.track }),
      ],
    };
  const got = s.sections.map((x) => x.tag).join(" ");
  const extra = new Set((r.extra ?? []).map((x) => x.toLowerCase()));
  const kept = s.sections.filter((x) => !extra.has(x.label) && !extra.has(x.tag));
  const problems: string[] = [];
  let expected = r.pattern;
  if (r.pattern === "@song") {
    const song = ctx.songForm;
    if (!song || song.length === 0)
      return {
        ok: false,
        detail: "the song's form is not known here",
        extra: [diag("rubric.unknown", { rule: "form @song" })],
      };
    const want = lettersOf(song.map((x) => x.label));
    const have = lettersOf(kept.map((x) => x.label));
    expected = `the song's form, ${want.split("").join(" ")}${extra.size ? ` (with ${[...extra].join(", ")} around it if you like)` : ""}`;
    if (want !== have)
      problems.push(
        kept.length < song.length
          ? `your arrangement has ${kept.length} of the song's ${song.length} sections (${have.split("").join(" ") || "none"}); the song goes ${want.split("").join(" ")}`
          : `your sections go ${have.split("").join(" ")}; the song goes ${want.split("").join(" ")}`,
      );
    else {
      const short = kept.findIndex((x, i) => x.bars !== (song[i] as { bars: number }).bars);
      if (short >= 0) {
        const mine = kept[short] as { tag: string; bars: number };
        problems.push(
          `your ${mine.tag} is ${mine.bars} bars; that section of the song is ${(song[short] as { bars: number }).bars}`,
        );
      }
    }
  } else if (r.pattern !== "*" && !plain(r.pattern, kept))
    problems.push(`the form is ${got}; the brief asks for ${r.pattern}`);
  const missing = (r.contains ?? []).filter(
    (w) => !s.sections.some((x) => x.label === w.toLowerCase() || x.tag === w.toLowerCase()),
  );
  if (missing.length > 0) {
    const list = missing.map((m) => `a ${m}`).join(" and ");
    problems.push(
      `the form is ${got}: there is no ${missing.join(", no ")} yet (name its section consts \`${"chords"}${cap(missing[0] as string)}\`, \`mel${cap(missing[0] as string)}\`)`,
    );
    if (r.pattern === "*") expected = `${list} somewhere in the form`;
  } else if (r.distinctMusic && r.contains && !problems.length) {
    const copy = sectionCopy(n.all, s.sections, r.contains, ctx.bars);
    if (copy) return { ok: false, detail: copy };
  }
  const ok = problems.length === 0;
  return {
    ok,
    detail: ok ? got : problems.join("; "),
    ...(ok ? {} : { extra: [diag("form.wrong", { got: got || "nothing", expected })] }),
  };
}
const cap = (s: string): string => `${s.charAt(0).toUpperCase()}${s.slice(1)}`;

// --- guide-tones: at, maxMoveSemis (U12.L05) ------------------------------------------------------------------

/** The notes of the line a guide-tone rule judges, each with the chord it is judged against. */
function judgedNotes(
  at: "change" | "strong" | "all" | "bar",
  line: readonly Note[],
  slots: readonly ChordSlot[],
  ctx: RubricContext,
  bass: readonly NEvent[],
): { note: Note | null; chord: ChordId; at: Rat }[] {
  const chordAt = (t: Rat): ChordId | null => slotAt(slots, t)?.chord ?? null;
  const sounding = (t: Rat): Note | null =>
    [...line].reverse().find((x) => R.lte(x.onset, t) && R.lt(t, R.add(x.onset, x.dur))) ?? null;
  if (at === "bar") {
    // Corrections pass: beat 1 of every bar, a repeated chord's bar included (U12.L05 "starts each bar").
    const reach = slots.reduce((m, s) => Math.max(m, Math.ceil(s.span[1][0] / s.span[1][1])), 0);
    const bars = Math.max(0, Math.min(ctx.totalBars ?? ctx.bars ?? reach, ctx.bars ?? reach, reach));
    const out: { note: Note | null; chord: ChordId; at: Rat }[] = [];
    for (let b = 0; b < bars; b++) {
      const t = rat(b);
      const chord = chordAt(t) ?? barChordAt(slots, t)?.chord ?? null;
      if (chord) out.push({ note: sounding(t), chord, at: t });
    }
    return out;
  }
  if (at === "change") {
    const out: { note: Note | null; chord: ChordId; at: Rat }[] = [];
    let prev: ChordId | null = null;
    for (const s of slots) {
      if (!s.chord) continue;
      // A chord struck again is no change.
      if (prev && coreEq(prev, s.chord) && prev.quality === s.chord.quality) continue;
      prev = s.chord;
      const at = s.span[0];
      const note = sounding(at);
      // The bass can announce the chord ahead of a backbeat stab. Hear a
      // guide on either attack, provided the root lands on beat 1 and this
      // is the bar's first chord, no later than beat 2 (JC3's bridge).
      const start = rat(R.floor(at));
      const chord = s.chord;
      if (
        (!note || !isGuide(note.midi, chord)) &&
        R.lt(start, at) &&
        R.lte(R.sub(at, start), rat(1, METERS[ctx.meter].unitsPerBar)) &&
        !slots.some((other) => other.chord && R.lte(start, other.span[0]) && R.lt(other.span[0], at)) &&
        bass.some((e) => R.eq(e.onset, start) && e.midi !== null && mod12(e.midi) === chord.rootPc)
      ) {
        const first = sounding(start);
        if (first && isGuide(first.midi, chord)) {
          out.push({ note: first, chord, at: start });
          continue;
        }
      }
      out.push({ note, chord, at });
    }
    return out;
  }
  return line
    .filter((x) => at === "all" || isStrong(x.onset, ctx.meter, "strong"))
    .flatMap((note) => {
      const chord = chordAt(note.onset);
      return chord ? [{ note, chord, at: note.onset }] : [];
    });
}
const isGuide = (midi: number, chord: ChordId): boolean => {
  const g = chordGuideTones(rootPos(chord));
  const pc = mod12(midi);
  return (g.third !== null && g.third.pc === pc) || (g.seventh !== null && g.seventh.pc === pc);
};
const guideWords = (chord: ChordId): string => {
  const g = chordGuideTones(rootPos(chord));
  const parts = [
    g.third ? `${noteWord(g.third.name)} (the 3rd)` : null,
    g.seventh ? `${noteWord(g.seventh.name)} (the 7th)` : null,
  ].filter((x): x is string => x !== null);
  return parts.join(" and ");
};
const memberWord = (midi: number, chord: ChordId): string => {
  const rel = mod12(midi - chord.rootPc);
  const q = triadCore(chord).quality;
  if (rel === 0) return "the root";
  if (rel === 1) return "the ♭9";
  if (rel === 2) return "the 9th";
  if (rel === 3) return q === "min" || q === "dim" ? "the 3rd" : "the ♯9";
  if (rel === 4) return q === "maj" || q === "aug" ? "the 3rd" : "not in the chord";
  if (rel === 5) return "the 4th";
  if (rel === 6) return q === "dim" ? "the ♭5" : "the ♯11";
  if (rel === 7) return q === "dim" || q === "aug" ? "not in the chord" : "the 5th";
  if (rel === 8) return q === "aug" ? "the ♯5" : "the ♭13";
  if (rel === 9) return chord.quality === "dim7" ? "the 7th" : "the 6th";
  return "not in the chord";
};
/** Read the same attacks for the JC1 and JC3 checklist as for the grade. */
export function guideChanges(
  n: Normalized,
  meter: RubricContext["meter"],
  melody: string,
  harmony: string,
  bars?: readonly [number, number],
) {
  const ctx: RubricContext = { meter, code: "", params: {} };
  const scoped = bars ? scopeToSection({ bars: [...bars] }, n, ctx) : { n, ctx, from: 0 };
  if ("error" in scoped) return [];
  const line = melodyLine(selectTrack(scoped.n, melody));
  const slots = pieceSlots(scoped.n, harmony, { exclude: melody });
  return judgedNotes("change", line, slots, scoped.ctx, selectTrack(scoped.n, "@bass")).map((j) => ({
    bar: R.floor(j.at) + 1 + scoped.from,
    hit: !!j.note && isGuide(j.note.midi, j.chord),
  }));
}

/**
 * The given cycle as chord slots, one bar each, looped over the piece (`guide-tones.changes`, corrections gate): the
 * line is judged against the changes the step gives, so a cycle rewritten under the tune cannot carry it.
 */
function givenChanges(
  changes: readonly string[],
  line: readonly Note[],
  n: Normalized,
  ctx: RubricContext,
): ChordSlot[] {
  const reach = Math.max(
    n.all.reduce((m, e) => Math.max(m, R.floor(e.onset) + 1), 0),
    line.reduce((m, x) => Math.max(m, R.floor(x.onset) + 1), 0),
  );
  const bars = Math.max(1, Math.min(ctx.bars ?? reach, reach || 1));
  const out: ChordSlot[] = [];
  for (let b = 0; b < bars; b++) {
    const chord = parseChordSymbol(changes[b % changes.length] as string);
    if (chord) out.push({ span: [rat(b), rat(b + 1)], chord, midis: [], ids: [] });
  }
  return out;
}
export function guideTonesWave6(r: RuleOf<"guide-tones">, n: Normalized, ctx: RubricContext): RuleEval {
  const line = melodyLine(selectTrack(n, r.track));
  const slots = r.changes
    ? givenChanges(r.changes, line, n, ctx)
    : pieceSlots(n, r.harmony, { exclude: r.track });
  // With the given changes, every bar the line plays is judged: a one-bar chords loop does not shorten the piece.
  const lineEvents = selectTrack(n, r.track);
  const lineReach = lineEvents.reduce((m, e) => Math.max(m, R.floor(e.onset) + 1), 0);
  const judged = judgedNotes(
    r.at ?? "change",
    line,
    slots,
    r.changes
      ? {
          ...ctx,
          // One pass of the line, and at least once round the given cycle.
          totalBars: Math.min(
            Math.max(1, ctx.bars ?? lineReach, lineReach),
            Math.max(
              r.changes.length,
              loopPassBars(lineEvents, Math.max(1, Math.min(ctx.bars ?? lineReach, lineReach || 1))),
            ),
          ),
        }
      : ctx,
    selectTrack(n, "@bass"),
  );
  if (judged.length === 0)
    return {
      ok: false,
      value: 0,
      target: r.minRatio,
      detail: line.length === 0 ? "no line to judge yet" : "no chord changes under the line",
    };
  const key = keyOf(n.all, ctx.key ?? null);
  const hit = judged.filter((j) => j.note && isGuide(j.note.midi, j.chord));
  const ratio = hit.length / judged.length;
  const miss = judged.find((j) => !j.note || !isGuide(j.note.midi, j.chord));
  let leap: { from: Note; to: Note; chord: ChordId; semis: number } | null = null;
  if (r.maxMoveSemis !== undefined) {
    // Moves inside one pass of the loop: the jump from its last chord back to its first is the loop starting
    // again, not a step of the line (an eight-bar cycle graded over sixteen bars; U12.L05).
    const reach = n.all.reduce((m, e) => Math.max(m, R.floor(e.onset) + 1), 0);
    const pass = loopPassBars(n.all, Math.max(ctx.bars ?? 0, reach));
    const sounded = judged.filter(
      (j): j is { note: Note; chord: ChordId; at: Rat } => j.note !== null && R.floor(j.at) < pass,
    );
    for (let i = 1; i < sounded.length && !leap; i++) {
      const a = (sounded[i - 1] as { note: Note }).note;
      const b = sounded[i] as { note: Note; chord: ChordId };
      const semis = Math.abs(b.note.midi - a.midi);
      if (semis > r.maxMoveSemis) leap = { from: a, to: b.note, chord: b.chord, semis };
    }
  }
  const ok = ratio >= r.minRatio - 1e-9 && !leap;
  const whereOf = (t: Rat) => locAt(t, ctx, { track: r.track.replace(/^@/, "") });
  const unit =
    (r.at ?? "change") === "change"
      ? "chord changes"
      : r.at === "strong"
        ? "strong-beat notes"
        : r.at === "bar"
          ? "bars"
          : "notes";
  let detail = `${hit.length} of ${judged.length} ${unit} meet a 3rd or a 7th (${pct(ratio)})`;
  let where: RuleEval["where"];
  if (ratio < r.minRatio - 1e-9 && miss) {
    const w = whereOf(miss.at);
    where = w;
    const sym = toLeadSheet(rootPos(miss.chord));
    detail += `; at least ${pct(r.minRatio)}. ${cap(barWord(w.bar ?? 0))}: over ${sym} the line ${
      miss.note
        ? `has ${pcWord(miss.note.midi, key, miss.chord)} (${memberWord(miss.note.midi, miss.chord)})`
        : "rests"
    }; ${sym}'s guide tones are ${guideWords(miss.chord)}`;
  } else if (leap) {
    const w = whereOf(leap.to.onset);
    where = w;
    const g = chordGuideTones(rootPos(leap.chord));
    const near = [g.third, g.seventh]
      .filter((x): x is NonNullable<typeof x> => x !== null)
      .map((x) => ({ x, d: Math.min(mod12(x.pc - leap.from.midi), mod12(leap.from.midi - x.pc)) }))
      .sort((a, b) => a.d - b.d)[0];
    const samePc = mod12(leap.from.midi) === mod12(leap.to.midi);
    const fromWord = samePc ? midiWord(leap.from.midi, key) : pcWord(leap.from.midi, key);
    const toWord = samePc ? midiWord(leap.to.midi, key, leap.chord) : pcWord(leap.to.midi, key, leap.chord);
    detail += `; into ${barWord(w.bar ?? 0)} the line moves ${leap.semis} half steps (${fromWord} to ${toWord}); a guide-tone line moves ${r.maxMoveSemis} at most${
      near
        ? `: the nearest guide tone of ${toLeadSheet(rootPos(leap.chord))} is ${noteWord(near.x.name)}`
        : ""
    }`;
  }
  return { ok, value: ratio, target: r.minRatio, detail, ...(where ? { where } : {}) };
}

// --- modulation: the key plan first, via (U17.L01, U17.L03) ---------------------------------------------------

const sameTonality = (a: KeySpec, b: KeySpec): boolean =>
  pcOf(a.tonic) === pcOf(b.tonic) && isMinorish(a.mode) === isMinorish(b.mode);
const isDominantOf = (c: ChordId, key: KeySpec): boolean =>
  mod12(c.rootPc - pcOf(key.tonic)) === 7 && triadCore(c).quality === "maj";
const inKeyChord = (c: ChordId, key: KeySpec): boolean => chromaticChordKind(rootPos(c), key) === "diatonic";
/**
 * Corrections pass (fix:leftovers): a chord that arrives in `key` is its home chord, root AND 3rd: G or Gmaj7 in
 * G major, Am in A minor (a sus chord, with no 3rd, still arrives). `D7 Gm` lands on G's root, in G minor.
 */
/** A dominant seventh (or its 9th, 13th, altered forms): G7 leans on to C, so in G it is no arrival (AS-29). */
const homeQualityText = (got: ChordId, key: KeySpec): string => {
  const minor = isMinorish(key.mode);
  const tonic = pcWord(pcOf(key.tonic), key);
  if (seventhFamily(got) === "dom")
    return `a dominant seventh, which leans on to the next key down a 5th and does not arrive in ${keyDisplay(key)}: end on ${tonic}${minor ? "m" : ""} itself, with no dominant 7th (try ${tonic}${minor ? "m" : ""} or ${tonic}${minor ? "m7" : "maj7"})`;
  return `which is not the home chord of ${keyDisplay(key)}: that is ${tonic}${minor ? "m" : ""}, ${minor ? "minor" : "major"}. Make the last chord ${tonic}${minor ? "m" : ""}`;
};
const isHomeChordOf = (c: ChordId, key: KeySpec): boolean =>
  c.rootPc === pcOf(key.tonic) &&
  !(isMinorish(key.mode) ? ["maj", "aug"] : ["min", "dim"]).includes(triadCore(c).quality) &&
  seventhFamily(c) !== "dom";

export function modulationRule(r: RuleOf<"modulation">, n: Normalized, ctx: RubricContext): RuleEval {
  const total = Math.max(1, pieceBars(n, ctx));
  const keys = ruleKeys(n, ctx);
  const start =
    keys[0] ??
    keyOf(
      n.all.filter((e) => R.floor(e.onset) < Math.min(4, total)),
      ctx.key ?? null,
    );
  if (!start) return { ok: false, detail: "no pitched notes" };
  const target: KeySpec =
    typeof r.to === "object"
      ? r.to
      : r.to === "up-step"
        ? transposeKey(start, 2)
        : r.to === "up-half"
          ? transposeKey(start, 1)
          : r.to === "dominant"
            ? transposeKey(start, 7)
            : relativeKey(start);
  const shift = ctx.pickup ? 0 : 1;
  const changes = keyChangesByBar(keys.slice(0, total));
  let changeBar: number | null = null;
  let landed: KeySpec | null = null;
  if (changes.length > 0) {
    // The piece ends in the key its plan ends in; the change is where that last key begins.
    const last = changes[changes.length - 1] as { bar: number; to: KeySpec };
    landed = last.to;
    if (sameTonality(last.to, target)) changeBar = last.bar;
  } else {
    // No key plan in the code: each 4-bar window's key by ear (the Wave 1 reading).
    for (let b = 4; b < total; b += 4) {
      const k = keyOf(
        n.all.filter((e) => R.floor(e.onset) >= b && R.floor(e.onset) < b + 4),
        null,
      );
      if (k && !sameTonality(k, start)) landed = k;
      if (k && sameTonality(k, target)) {
        changeBar = b;
        break;
      }
    }
  }
  const tName = keyDisplay(target);
  if (changeBar === null) {
    const wrong =
      landed && !sameTonality(landed, target) ? `it moves to ${keyDisplay(landed)}, not to ${tName}` : null;
    return {
      ok: false,
      detail:
        wrong ??
        `the piece stays in ${keyDisplay(start)}; the brief asks for a move to ${tName}${r.atBar ? ` from bar ${r.atBar}` : ""}`,
    };
  }
  const shownBar = changeBar + shift;
  if (r.atBar !== undefined && Math.abs(shownBar - r.atBar) > (changes.length > 0 ? 0 : 3)) {
    return {
      ok: false,
      detail: `the key changes in bar ${shownBar}, not bar ${r.atBar}`,
      where: { bar: shownBar },
    };
  }
  const base = `moves to ${tName} at bar ${shownBar}`;
  const trio = r.requireTrio ? pieceSlots(n, n.byTrack.chords ? "chords" : "@chords") : null;
  if (trio) {
    if (ctx.key && pcOf(start.tonic) !== pcOf(ctx.key.tonic))
      return { ok: false, detail: `Let the verse settle in ${keyDisplay(ctx.key)} before changing key` };
    const issue = keyChangeParts(n, trio, changeBar, total, target);
    if (issue) return issue;
  }
  // A pivot cadence at a named bar (U17.L01) asks for three specific bars.
  // An earlier V–I is just a visit. Other modulations can keep playing after the move.
  const pivotBar = r.cadence && r.via === "pivot" ? r.atBar : undefined;
  let harmony = trio ?? pieceSlots(n);
  if (pivotBar !== undefined) {
    const lastIn = (bar: number) => harmony.findLast((s) => s.chord && R.floor(s.span[0]) + shift === bar);
    const home = lastIn(pivotBar + 1);
    const v = lastIn(pivotBar);
    const shared = lastIn(pivotBar - 1);
    const tonic = pcWord(pcOf(target.tonic), target) + (isMinorish(target.mode) ? "m" : "");
    const dominant = `${pcWord(pcOf(target.tonic) + 7, target)}7`;
    if (!home?.chord || !isHomeChordOf(home.chord, target)) {
      const heard = home?.chord ? `lands on ${toLeadSheet(rootPos(home.chord))}` : "has no sounding chord";
      return {
        ok: false,
        detail: `Bar ${pivotBar + 1} ${heard}. Resolve ${dominant} to ${tonic} there.`,
        where: { bar: pivotBar + 1 },
      };
    }
    if (!v?.chord || !isDominantOf(v.chord, target) || seventhFamily(v.chord) !== "dom")
      return {
        ok: false,
        detail: `Play ${dominant} in bar ${pivotBar} to lead into ${tonic}.`,
        where: { bar: pivotBar },
      };
    if (!shared)
      return {
        ok: false,
        detail: `Play a chord both keys share in bar ${pivotBar - 1} before ${dominant}.`,
        where: { bar: pivotBar - 1 },
      };
    harmony = [shared, v, home];
  } else if (r.cadence) {
    const tonicPc = pcOf(target.tonic);
    const after: ChordSlot[] = [];
    for (const s of harmony)
      if (s.chord && R.floor(s.span[0]) >= changeBar && R.floor(s.span[0]) < total)
        if (!coreEq(after[after.length - 1]?.chord, s.chord)) after.push(s);
    const arrives = after.some((s, i) => {
      const next = after[i + 1]?.chord;
      return isDominantOf(s.chord as ChordId, target) && !!next && isHomeChordOf(next, target);
    });
    if (trio && arrives) {
      const penultimate = after.at(-2)?.chord;
      const last = after.at(-1)?.chord;
      if (!penultimate || !last || !isDominantOf(penultimate, target) || !isHomeChordOf(last, target))
        return {
          ok: false,
          detail: `You reached ${tName} and then moved away. End the bridge on its V going home`,
          where: { bar: total - 1 + shift },
        };
    }
    const wrongHome = after.find((s, i) => {
      const next = after[i + 1]?.chord;
      return (
        isDominantOf(s.chord as ChordId, target) && next?.rootPc === tonicPc && !isHomeChordOf(next, target)
      );
    });
    if (!arrives && wrongHome) {
      const next = after[after.indexOf(wrongHome) + 1]?.chord as ChordId;
      return {
        ok: false,
        value: 0,
        detail: `the tune ${base}, but ${toLeadSheet(rootPos(wrongHome.chord as ChordId))} goes to ${toLeadSheet(rootPos(next))}, ${homeQualityText(next, target)}`,
        where: { bar: R.floor(wrongHome.span[0]) + shift },
      };
    }
    if (!arrives) {
      const heard = [...new Set(after.map((s) => toLeadSheet(rootPos(s.chord as ChordId))))].slice(0, 6);
      const v = pcWord(tonicPc + 7, target);
      const i = keyDisplay({ tonic: target.tonic, mode: target.mode }).split(" ")[0] ?? target.tonic;
      return {
        ok: false,
        value: 0,
        detail: `the tune ${base}, but the chords do not: from bar ${shownBar} they are ${heard.join(", ") || "none"}, with no ${v} or ${v}7 going to ${i}${isMinorish(target.mode) ? "m" : ""}. Put the new key's V before its home chord`,
        where: { bar: shownBar },
      };
    }
  }
  if (!r.via) return { ok: true, detail: r.cadence ? `${base}, and its V goes home there` : base };
  // The pivot: the last chord before the new key's first dominant, when both keys own it (U17.L01).
  const slots = harmony.filter((s) => s.chord);
  const merged: ChordSlot[] = [];
  for (const s of slots) if (!coreEq(merged[merged.length - 1]?.chord, s.chord)) merged.push(s);
  const domAt = merged.findIndex(
    (s, i) =>
      R.floor(s.span[0]) >= changeBar - 2 &&
      R.floor(s.span[0]) <= changeBar &&
      isDominantOf(s.chord as ChordId, target) &&
      (!inKeyChord({ ...(s.chord as ChordId), ext: [] }, start) ||
        seventhFamily(s.chord as ChordId) === "dom") &&
      (() => {
        const next = merged[i + 1]?.chord;
        return !next || isHomeChordOf(next, target);
      })(),
  );
  // The new key's V goes to the right root with the wrong 3rd (`D7 Gm` for G major): say so.
  if (domAt < 0 && r.via === "pivot") {
    const w = merged.findIndex((s, i) => {
      const next = merged[i + 1]?.chord;
      return (
        R.floor(s.span[0]) >= changeBar - 2 &&
        R.floor(s.span[0]) <= changeBar &&
        isDominantOf(s.chord as ChordId, target) &&
        !!next &&
        next.rootPc === pcOf(target.tonic) &&
        !isHomeChordOf(next, target)
      );
    });
    if (w >= 0) {
      const next = merged[w + 1]?.chord as ChordId;
      return {
        ok: false,
        detail: `${base}, but ${toLeadSheet(rootPos(merged[w]?.chord as ChordId))} goes to ${toLeadSheet(rootPos(next))}, ${homeQualityText(next, target)}`,
        where: { bar: R.floor((merged[w] as ChordSlot).span[0]) + shift },
      };
    }
  }
  const dominant = domAt >= 0 ? (merged[domAt] as ChordSlot) : null;
  const before = dominant && domAt > 0 ? (merged[domAt - 1] as ChordSlot) : null;
  const shared = pivotChords(
    { tonic: start.tonic, mode: isMinorish(start.mode) ? "minor" : "major" },
    {
      tonic: target.tonic,
      mode: isMinorish(target.mode) ? "minor" : "major",
    },
  );
  const isShared = (c: ChordId): boolean => shared.some((p) => coreEq(p.chord, c));
  const pivot = before?.chord && isShared(before.chord) ? before : null;
  const sharedNames = shared.map((p) => p.symbol).join(", ");
  const domName = dominant?.chord ? toLeadSheet(rootPos(dominant.chord)) : "";
  const vName = `${pcWord(pcOf(target.tonic) + 7, target)} or ${pcWord(pcOf(target.tonic) + 7, target)}7`;
  if (r.via === "pivot") {
    if (pivot?.chord && dominant) {
      const p = shared.find((x) => coreEq(x.chord, pivot.chord)) as {
        symbol: string;
        from: string;
        to: string;
      };
      return {
        ok: true,
        detail: `${base}: ${p.symbol} is ${flat(p.from)} in ${keyDisplay(start)} and ${flat(p.to)} in ${tName}, then ${domName}`,
      };
    }
    const why = !dominant
      ? `the new key arrives with no V of ${tName} (${vName}) before it; go through a chord both keys own (${sharedNames}), then ${vName}`
      : !before
        ? `${domName} is the first chord: put a chord both keys own before it (${sharedNames})`
        : `${toLeadSheet(rootPos(before.chord as ChordId))} before ${domName} belongs to one key only; a pivot chord is in both (${sharedNames})`;
    return {
      ok: false,
      detail: `${base}, but not through a pivot chord: ${why}`,
      where: { bar: (dominant ? R.floor(dominant.span[0]) : changeBar) + shift },
    };
  }
  // via "direct": the new key simply starts, with no pivot and dominant to prepare it.
  if (!pivot) return { ok: true, detail: `${base}, directly` };
  return {
    ok: false,
    detail: `${base}, but through a pivot chord (${toLeadSheet(rootPos(pivot.chord as ChordId))}, then ${domName}); the brief asks for a direct change: start the new key with no chord to prepare it`,
    where: { bar: R.floor(pivot.span[0]) + shift },
  };
}

// --- velocity-ghosts: drum, accents (U13.L02) -----------------------------------------------------------------

/**
 * One pass of a line's own loop, dynamics included (bars that repeat note for note and level for level): a count
 * of ghost notes or accents is made on the idea, not on how long it was played (as `motif-reuse` reads a riff).
 */
function onePass(events: readonly NEvent[], bars: number): NEvent[] {
  const window = Math.max(1, bars);
  const period = audiblePeriodOf(events, window, window);
  return events.filter((e) => R.floor(e.onset) < period);
}

/** R1.L03 and R.CP. A loud strike masks a ghost at the same onset. Hear each
 * instrument separately, with either open or closed hats on the hat line. */
function ghostPhrase(
  line: NEvent[],
  phrase: NonNullable<RuleOf<"velocity-ghosts">["ghostPhrase"]>,
  r: RuleOf<"velocity-ghosts">,
  ctx: RubricContext,
): RuleEval {
  const { bars, part } = phrase;
  const beats = METERS[ctx.meter].unitsPerBar;
  const name = part === "snare" ? "snare" : "hi-hat";
  const hits = new Map<string, NEvent>();
  for (const e of line) {
    if (R.floor(e.onset) >= bars) continue;
    if (part === "snare" ? e.drum !== "snare" : e.drum !== "hatClosed" && e.drum !== "hatOpen") continue;
    const key = ratKey(e.onset);
    if (e.gain > (hits.get(key)?.gain ?? SILENT_GAIN)) hits.set(key, e);
  }
  const events = [...hits.values()];
  const loop = new Set(part === "snare" ? onePass(events, bars) : []);
  let snareGhosts = 0;
  for (let bar = 0; bar < bars; bar++) {
    const inBar = events.filter((e) => R.floor(e.onset) === bar);
    const loudest = Math.max(0, ...inBar.map((e) => e.gain));
    const fail = (detail: string, from = rat(bar)) => ({
      ok: false,
      detail: `Bar ${bar + 1}. ${detail}`,
      where: locAt(from, ctx, { track: r.track }),
    });
    for (let beat = 0; beat < beats; beat++) {
      if (part === "snare" && beat !== 1 && beat !== 3) continue;
      const at = rat(bar * beats + beat, beats);
      const hit = hits.get(ratKey(at));
      if (!hit || hit.gain < loudest * 0.8 - 1e-9)
        return fail(`Give beat ${beat + 1} a clear ${name} accent. Count the beats against the kick.`, at);
    }
    // Compare each quiet hit to this bar's backbeat. A quieter second bar
    // with uniform strokes cannot supply the first bar's ghost notes.
    const ghosts = velocityGhosts(inBar, {
      meter: ctx.meter,
      maxGain: Math.min(r.maxGain ?? 0.4, loudest * 0.5),
      on: "16th-offbeat",
    });
    if (part === "snare") {
      snareGhosts += ghosts.filter((e) => loop.has(e)).length;
      continue;
    }
    if (ghosts.length < r.min)
      return fail(
        `I hear ${ghosts.length} quiet hi-hat hits between the eighths. Aim for at least ${r.min} on the “e”s and “a”s in this bar.`,
      );
  }
  // The snare may leave space in one bar and answer in the next. Count
  // once through its pattern so repeating a single ghost does not earn four.
  if (part === "snare" && snareGhosts < r.min)
    return {
      ok: false,
      detail: `I hear ${snareGhosts} ghost notes before the snare pattern repeats. Aim for at least ${r.min} quiet hits on the “e”s and “a”s.`,
    };
  return {
    ok: true,
    detail: `Clear ${name} accents in all ${bars} bars with quiet ghost notes between them`,
  };
}

export function velocityGhostsRule(
  r: RuleOf<"velocity-ghosts">,
  n: Normalized,
  ctx: RubricContext,
): RuleEval {
  let line: NEvent[] = selectTrack(n, r.track);
  if (r.ghostPhrase) return ghostPhrase(line, r.ghostPhrase, r, ctx);
  if (r.drum) line = line.filter((e) => e.drum === r.drum);
  else if (r.track === "@bass" && line.length) {
    line = pitched(line).filter((e) => !e.drum);
    if (!line.length)
      return {
        ok: false,
        value: 0,
        target: r.min,
        detail: "Give the bass a pitch, then listen for those bass notes between the eighths",
      };
  }
  const reach = line.reduce((m, e) => Math.max(m, R.floor(e.onset) + 1), 0);
  line = onePass(line, Math.max(1, Math.min(ctx.bars ?? reach, reach || 1)));
  const maxGain = r.maxGain ?? 0.4;
  const where16 = r.on === "16th-offbeat" ? " on 16th off-beats" : "";
  // A rule that counts every note there (`maxGain` at full strength or above: RC1's bass between the eighths) is
  // not about ghost notes, and says so in the line's own words (W7 gate, review:teaching-rest).
  const anyLevel = maxGain >= 1;
  const noteWord = (k: number) => `${k} ${anyLevel ? "note" : "ghost note"}${k === 1 ? "" : "s"}`;
  if (r.drum === undefined && r.accents === undefined) {
    const ghosts = velocityGhosts(line, { meter: ctx.meter, maxGain, ...(r.on ? { on: r.on } : {}) });
    const count = r.track === "@bass" ? onsets(ghosts).length : ghosts.length;
    const base = anyLevel
      ? `${noteWord(count)} on \`${r.track.replace(/^@/, "")}\`${r.on === "16th-offbeat" ? " on the 16ths between the eighths" : ""}; at least ${r.min}`
      : `${ghosts.length} ghost note(s)${where16}; at least ${r.min}`;
    return { ok: count >= r.min, value: count, target: r.min, detail: base };
  }
  const what = r.drum ? `${DRUM_WORDS[r.drum] ?? r.drum} hit` : "hit";
  if (line.length === 0)
    return {
      ok: false,
      value: 0,
      target: r.min,
      detail: `no ${what}s on \`${r.track.replace(/^@/, "")}\` yet`,
    };
  // An accent is one of the line's loudest hits (a line mixed down with `.gain(.2)`–`.5` never reaches full
  // level), provided it stands above `maxGain` or clears an audible floor (> 2× SILENT_GAIN) with clear dynamic
  // contrast over the ghosts (≥ 2× the quietest hit): a line flatly quiet throughout has no accents.
  const loudest = Math.max(...line.map((e) => e.gain));
  const quietest = Math.min(...line.map((e) => e.gain));
  const needAccents = r.accents ?? 0;
  const hasAccentLevel =
    loudest > maxGain + 1e-9 || (loudest > SILENT_GAIN * 2 && quietest <= loudest * 0.5 + 1e-9);
  const accents = hasAccentLevel ? line.filter((e) => e.gain >= loudest * 0.8 - 1e-9) : [];
  const ghostMax =
    !anyLevel && (hasAccentLevel || needAccents === 0) ? Math.min(maxGain, loudest * 0.5) : maxGain;
  const ghosts = velocityGhosts(line, { meter: ctx.meter, maxGain: ghostMax, ...(r.on ? { on: r.on } : {}) });
  const quietAnywhere = velocityGhosts(line, { meter: ctx.meter, maxGain: ghostMax, on: "any" });
  const base = anyLevel
    ? `${noteWord(ghosts.length)} on \`${r.track.replace(/^@/, "")}\`${r.on === "16th-offbeat" ? " on the 16ths between the eighths" : ""}; at least ${r.min}`
    : `${ghosts.length} ghost note(s)${where16}; at least ${r.min}`;
  const okGhosts = ghosts.length >= r.min;
  const okAccents = accents.length >= needAccents;
  const parts: string[] = [];
  if (!okGhosts) {
    // Corrections gate (now-fails A.3): quiet hits on another drum of the same line (`rim`) are not this drum's
    // ghost notes; say so rather than "every hit is at the same strength".
    const others = r.drum
      ? velocityGhosts(
          selectTrack(n, r.track).filter((e) => e.drum !== r.drum),
          { meter: ctx.meter, maxGain, on: "any" },
        )
      : [];
    if (quietAnywhere.length === 0 && others.length > 0)
      parts.push(
        `your quiet hits are on \`${others[0]?.s ?? "another drum"}\`, not the ${DRUM_WORDS[r.drum as string] ?? r.drum}: ghost notes here are ${what}s played softly, such as \`sd\` with \`.velocity()\` values of .4 or less (${ghosts.length} ghost notes${where16}; at least ${r.min})`,
      );
    else if (quietAnywhere.length === 0)
      parts.push(
        `every ${what} you can hear is at the same strength: a ghost note sounds at .4 of full strength or less (${ghosts.length} ghost notes${where16}; at least ${r.min})`,
      );
    else if (r.on === "16th-offbeat" && quietAnywhere.length > ghosts.length) {
      const onBeat = quietAnywhere.find((e) => !ghosts.includes(e)) as NEvent;
      const at = locAt(onBeat.onset, ctx);
      parts.push(
        `${ghosts.length} ghost note(s) on 16th off-beats; at least ${r.min} (the quiet ${what} at ${barWord(at.bar ?? 0)}, ${at.beatLabel} is on the eighth-note grid: a ghost note sits on a sixteenth between the eighths)`,
      );
    } else parts.push(base);
  }
  if (!okAccents)
    parts.push(
      accents.length === 0
        ? `every ${what} is quiet (the loudest is ${Math.round(loudest * 100) / 100}): keep the accents at full strength, \`.velocity()\` 1`
        : `${accents.length} accent(s) at full strength; at least ${needAccents}`,
    );
  const ok = okGhosts && okAccents;
  const firstBad =
    !okGhosts && quietAnywhere.length > ghosts.length
      ? quietAnywhere.find((e) => !ghosts.includes(e))
      : undefined;
  return {
    ok,
    value: ghosts.length,
    target: r.min,
    ...(okGhosts && !okAccents
      ? { credit: needAccents > 0 ? 0.5 + 0.5 * Math.min(1, accents.length / needAccents) * 0.99 : 1 }
      : {}),
    detail: ok
      ? `${ghosts.length} ghost note(s)${where16}${needAccents ? ` beside ${accents.length} accent(s)` : ""}`
      : parts.join("; "),
    ...(firstBad ? { where: locAt(firstBad.onset, ctx, { track: firstBad.track }) } : {}),
  };
}
const DRUM_WORDS: Record<string, string> = {
  kick: "kick",
  snare: "snare",
  hatClosed: "hi-hat",
  hatOpen: "open hi-hat",
  ride: "ride",
  clap: "clap",
  rim: "rim",
};

// --- tuplets (U13.L05) ----------------------------------------------------------------------------------------

/** `tuplets`: a triplet (or any tuplet) somewhere in the line, counted on one pass of its loop. */
export function tupletsRule(r: RuleOf<"tuplets">, n: Normalized, ctx: RubricContext): RuleEval {
  // A swung line is long–short eighths, not triplets (U13.L05 teaches the difference): it is read straightened.
  const all = straightenSwungLines(selectTrack(n, r.track), ctx.code);
  const reach = all.reduce((m, e) => Math.max(m, R.floor(e.onset) + 1), 0);
  const line = onePass(all, Math.max(1, Math.min(ctx.bars ?? reach, reach || 1)));
  if (line.length === 0)
    return { ok: false, value: 0, target: r.min, detail: `nothing on \`${r.track.replace(/^@/, "")}\` yet` };
  // Each line on its own (a track, a drum of a kit): on `*` a beat that holds a triplet in one line and eighths in
  // another is still a triplet. The same group in two lines counts once.
  const seen = new Set<string>();
  const groups = linesOf(line)
    .flatMap((l) => tupletsOf(l, ctx.meter))
    .filter((t) => r.division === undefined || t.division === r.division)
    .filter((t) => {
      const k = `${t.bar}|${t.beat}|${t.division}|${t.span}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .sort((a, b) => a.bar - b.bar || a.beat - b.beat);
  const what = r.division === 3 ? "triplet" : r.division === undefined ? "tuplet" : `group of ${r.division}`;
  const first = groups[0];
  const ok = groups.length >= r.min;
  const compound = METERS[ctx.meter].tempoUnit === "dottedQuarter";
  return {
    ok,
    value: groups.length,
    target: r.min,
    detail: ok
      ? `${groups.length} ${what}${groups.length === 1 ? "" : "s"}${first ? `, the first in bar ${first.bar}, beat ${first.beat}` : ""}`
      : groups.length === 0
        ? compound
          ? `no ${what} yet: in this meter the beat already divides in three; a duplet cuts it in two`
          : `no ${what} yet: cut a beat into three equal notes, \`[x x x]\` inside one beat or \`.ply(3)\``
        : `${groups.length} ${what}${groups.length === 1 ? "" : "s"}; at least ${r.min}`,
    ...(first ? { where: { bar: first.bar, beat: first.beat } } : {}),
  };
}

// --- reharmonize (U16.L05) ------------------------------------------------------------------------------------

export function reharmonizeRule(r: RuleOf<"reharmonize">, n: Normalized, ctx: RubricContext): RuleEval {
  const ref = ctx.resolveReference?.(r.reference);
  if (!ref)
    return {
      ok: false,
      detail: "the reference could not be evaluated",
      extra: [diag("rubric.unknown", { rule: "reharmonize" })],
    };
  const bars = Math.max(1, r.reference.bars);
  const inRef = (e: NEvent): boolean => R.floor(e.onset) < bars;
  const tuneOf = (x: Normalized): Note[] => {
    const own = selectTrack(x, r.melody).filter(inRef);
    return melodyLine(own.length > 0 ? own : selectTrack(x, "@melody").filter(inRef));
  };
  const want = tuneOf(ref);
  const got = tuneOf(n);
  const key = keyOf(ref.all, ctx.key ?? null);
  const name = (m: number): string => pcWord(m, key);
  // 1. The tune, note for note: pitch, onset and length.
  let tuneFault: { text: string; at: Rat } | null = null;
  const k = (x: Note): string => `${x.onset[0]}/${x.onset[1]}`;
  const gotAt = new Map(got.map((x) => [k(x), x]));
  const wantAt = new Map(want.map((x) => [k(x), x]));
  for (const w of want) {
    const g = gotAt.get(k(w));
    if (!g) tuneFault = { text: `the tune's ${name(w.midi)} is missing`, at: w.onset };
    else if (Math.round(g.midi) !== Math.round(w.midi)) {
      if (mod12(g.midi) === mod12(w.midi)) {
        const diff = Math.round(g.midi) - Math.round(w.midi);
        const shift =
          diff === 12 ? ", an octave higher" : diff === -12 ? ", an octave lower" : ", in another octave";
        tuneFault = {
          text: `the tune has ${midiWord(w.midi, key)} here; yours has ${midiWord(g.midi, key)}${shift}`,
          at: w.onset,
        };
      } else {
        tuneFault = { text: `the tune has ${name(w.midi)} here; yours has ${name(g.midi)}`, at: w.onset };
      }
    } else if (!R.eq(g.dur, w.dur))
      tuneFault = { text: `the tune's ${name(w.midi)} has another length`, at: w.onset };
    if (tuneFault) break;
  }
  if (!tuneFault) {
    const added = got.find((g) => !wantAt.has(k(g)));
    if (added) tuneFault = { text: `${name(added.midi)} is not in the tune`, at: added.onset };
  }
  if (want.length === 0)
    return {
      ok: false,
      detail: "the reference has no tune to keep",
      extra: [diag("rubric.unknown", { rule: "reharmonize" })],
    };
  if (tuneFault) {
    const w = locAt(tuneFault.at, ctx, { track: r.melody.replace(/^@/, "") });
    return {
      ok: false,
      value: 0,
      target: r.min,
      detail: `${cap(barWord(w.bar ?? 0))}, ${w.beatLabel}: ${tuneFault.text}. The tune stays as it is; only the chords change`,
      where: w,
    };
  }
  // 2. Wave 7 (feature `reharmonize.devices`, J5.L01–L04, JC4): the new chords count only as the jazz devices
  // named, each detected as `device-count` detects it (every chord of a bar is read, not only its downbeat), in a bar
  // where a chord differs from the reference's; `min` counts DIFFERENT devices.
  if (r.devices && r.devices.length > 0) {
    const theirs = pieceSlots(sliceBars(ref, bars), r.harmony);
    const own = pieceSlots(sliceBars(n, bars), r.harmony);
    const differs = (b: number): boolean => {
      const was = new Set(
        theirs
          .filter((x) => R.floor(x.span[0]) === b && x.chord)
          .map((x) => `${x.chord?.rootPc}|${x.chord?.quality}`),
      );
      return own.some(
        (x) => R.floor(x.span[0]) === b && x.chord && !was.has(`${x.chord.rootPc}|${x.chord.quality}`),
      );
    };
    const shift = ctx.pickup ? 0 : 1;
    const found = detectDevices(sliceBars(n, bars), { ...ctx, bars }).filter(
      (d) => (r.devices as string[]).includes(d.device) && differs(d.bar - shift),
    );
    const kinds = [...new Set(found.map((d) => d.device))];
    // The new chords arrive with the bar, as the original's do (review:robustness: the right devices with the whole
    // harmony moved a beat late passed). Where the reference changes chord on a downbeat, the learner's harmony
    // sounds there too: a chord, or the bass under comping on 2 and 4, on the bar line or up to an eighth before it
    // (a push); three in four of those bar lines at least.
    const eighth = 1 / (2 * METERS[ctx.meter].unitsPerBar);
    const harmonyOnsets = [
      ...own.filter((x) => x.chord).map((x) => R.toNum(x.span[0])),
      ...pitched(selectTrack(n, "@bass")).map((e) => R.toNum(e.onset)),
    ];
    const lines: number[] = [];
    for (let b = 1; b < bars; b++) {
      const before =
        theirs.find((x) => x.chord && R.lt(x.span[0], rat(b)) && R.lte(rat(b), x.span[1]))?.chord ?? null;
      const at = theirs.find((x) => R.eq(x.span[0], rat(b)) && x.chord)?.chord ?? null;
      if (at && !(before && coreEq(before, at))) lines.push(b);
    }
    const kept = lines.filter((b) => harmonyOnsets.some((t) => t >= b - eighth - 1e-9 && t <= b + 1e-9));
    if (lines.length >= 2 && kept.length < 0.75 * lines.length) {
      const late = lines.find((b) => !kept.includes(b)) as number;
      return {
        ok: false,
        value: kinds.length,
        target: r.min,
        detail: `the tune is unchanged, but your harmony changes after the bar line, not on it: ${lines.length - kept.length} of the ${lines.length} bars where the original moves to a new chord on beat 1 (first ${barWord(late + (ctx.pickup ? 0 : 1))}). The harmony moves with the bar`,
      };
    }
    const ok = kinds.length >= r.min;
    const list = kinds.map((k) => `${k} (bar ${found.find((d) => d.device === k)?.bar})`).join(", ");
    return {
      ok,
      value: kinds.length,
      target: r.min,
      detail: ok
        ? `the tune is unchanged; ${list}`
        : kinds.length === 0
          ? `the tune is unchanged, but none of the new chords works as ${r.devices.join(" or ")} against the original's chord in its bar`
          : `the tune is unchanged; ${kinds.length} different device${kinds.length === 1 ? "" : "s"} (${list}); the brief asks for ${r.min}`,
    };
  }
  // 2. The chords: new ones, of the kinds the brief names.
  const mine = readChords(sliceBars(n, bars), { ...ctx, bars, totalBars: bars }, r.harmony);
  if (mine.length === 0)
    return { ok: false, value: 0, target: r.min, detail: "no chords under the tune yet" };
  if (r.kinds && r.kinds.length > 0) {
    const kinds = r.kinds;
    const hits = mine.filter((c) => {
      const kind = outsideChordKind(c.chord, c.key, c.next);
      return kind !== null && kinds.includes(kind);
    });
    const asked = kinds.map((x) => KIND_WORDS[x][0]).join(" or ");
    const found = hits
      .slice(0, 4)
      .map((c) => `${chordText(c.chord, c.key, c.next)} in ${barWord(c.bar)}`)
      .join(", ");
    const ok = hits.length >= r.min;
    return {
      ok,
      value: hits.length,
      target: r.min,
      detail: ok
        ? `the tune is unchanged; new colours: ${found}`
        : hits.length === 0
          ? `the tune is unchanged, and every chord is still the key's own (${heardText(mine)}): bring in ${asked}, ${r.min === 1 ? "once" : `${r.min} of them`}`
          : `the tune is unchanged; ${hits.length} chord(s) from outside the key (${found}); the brief asks for ${r.min}`,
    };
  }
  const theirs = pieceSlots(sliceBars(ref, bars), r.harmony);
  const own = pieceSlots(sliceBars(n, bars), r.harmony);
  let changed = 0;
  for (let b = 0; b < bars; b++) {
    const a = slotAt(theirs, rat(b))?.chord ?? null;
    const c = slotAt(own, rat(b))?.chord ?? null;
    if (c && !coreEq(a, c)) changed++;
  }
  const ok = changed >= r.min;
  return {
    ok,
    value: changed,
    target: r.min,
    detail: ok
      ? `the tune is unchanged over new chords in ${changed} bar(s)`
      : `the tune is unchanged; ${changed} bar(s) have a new chord, the brief asks for ${r.min}`,
  };
}
function sliceBars(n: Normalized, bars: number): Normalized {
  const keep = (events: readonly NEvent[]): NEvent[] => events.filter((e) => R.floor(e.onset) < bars);
  const byTrack: Record<string, NEvent[]> = {};
  for (const [t, ev] of Object.entries(n.byTrack)) byTrack[t] = keep(ev);
  return { ...n, byTrack, all: keep(n.all), band: keep(n.band) };
}

// --- key-change: the chords move with the tune (C7) ---------------------------------------------------------------

/**
 * A lifted section whose chords are still the old key's (the tune moved through `.scale()`, the chord names never
 * did): the first bar where the new section's chord is the earlier section's chord unmoved. `null` when the chords
 * moved, differ, or one of the sections has none.
 */
export function chordsLeftBehind(
  n: Normalized,
  earlier: { startBar: number; bars: number },
  here: { startBar: number; bars: number },
  semitones: number,
): { bar: number; got: ChordId; want: ChordId; same: number; of: number } | null {
  const slots = pieceSlots(n).filter((s) => s.chord);
  if (slots.length === 0 || semitones % 12 === 0) return null;
  const len = Math.min(earlier.bars, here.bars);
  let same = 0;
  let moved = 0;
  let of = 0;
  let first: { bar: number; got: ChordId; want: ChordId } | null = null;
  for (let b = 0; b < len; b++) {
    const a = slotAt(slots, rat(earlier.startBar + b))?.chord ?? null;
    const c = slotAt(slots, rat(here.startBar + b))?.chord ?? null;
    if (!a || !c) continue;
    of++;
    const lifted: ChordId = {
      ...a,
      rootPc: mod12(a.rootPc + semitones) as ChordId["rootPc"],
      bassPc: mod12(a.bassPc + semitones) as ChordId["bassPc"],
    };
    if (coreEq(c, lifted)) moved++;
    else if (coreEq(c, a)) {
      same++;
      first ??= { bar: here.startBar + b, got: c, want: lifted };
    }
  }
  if (!first || of === 0 || same / of < 0.75 || moved > 0) return null;
  return { ...first, same, of };
}
export const liftedChordName = (want: ChordId, key: KeySpec): string => {
  const root = pcWord(want.rootPc, key);
  const sym = toLeadSheet(rootPos(want));
  // The lead-sheet symbol with the root spelled in the new key.
  return sym.replace(/^[A-G](?:♯|♭|#|b)?/, root);
};
