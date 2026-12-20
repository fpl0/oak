// The key in force at each bar, for rules and matchers (contracts §6.8). A rule reads a piece in the brief's key
// (item 1); a piece that changes key says so in its own code, with a patterned `.scale()` after `arrange()` or a
// lifted section const (item 4), and from that bar on every degree and numeral is read in the new key. This is
// the conservative reading the rubric uses: the declared key stands until the scale context MOVES (its tonic
// changes, or it turns from major to minor), so a tune on `C4:major pentatonic` or `A4:minor` over a piece in C
// never changes how its chords are named. `keyPlanView` (wave6-views.ts) is the view for the lenses: it prefers
// the code's own scale name.
import type { KeyPlanEntry, KeySpec, NEvent } from "@oak/content-kit";
import { R } from "@oak/content-kit";
import {
  type ChordId,
  chromaticChordKind,
  isMinorish,
  keyFromScaleCtx,
  pcOf,
  transposeKey,
  triadCore,
  twoFiveTarget,
} from "@oak/theory";
import type { Normalized } from "../types.ts";
import type { ChordSlot } from "./chords.ts";
import { mod12, modeOf, pitched } from "./events.ts";
import { harmonySlots } from "./harmony-slots.ts";
import { keyEstimate, keyOf } from "./key.ts";
import { transposeAfterScaleTracks } from "./scale-context.ts";
import { sectionsFromAst } from "./sections.ts";

const stripOctave = (s: string): string => s.replace(/-?\d+(?=\s)/, "");

/** The scale context most notes of a bar carry, as a key (`null`: the bar has no note with one). */
function scaleKeyOf(events: readonly NEvent[]): KeySpec | null {
  const ctxs = events.map((e) => e.scaleCtx).filter((s): s is string => typeof s === "string");
  if (ctxs.length === 0) return null;
  const top = modeOf(ctxs.map(stripOctave));
  const full = ctxs.find((s) => stripOctave(s) === top);
  return full ? keyFromScaleCtx(full) : null;
}

export interface KeysByBarOptions {
  /** The brief's or the exercise's key: the key the piece starts in. Default: read from the piece. */
  key?: KeySpec | null;
  /** The learner's code: tracks with `.transpose()` after `.scale()` are not trusted (§6.8 item 3). */
  code?: string;
  /** An authored key plan (`ExBase.keyPlan`, `SongDef.keyPlan`): it wins over anything read from the notes. */
  keyPlan?: readonly KeyPlanEntry[];
  /** With a pickup, cycle 0 is bar 0 of an authored plan; without one, cycle 0 is bar 1. */
  pickup?: boolean;
}

/**
 * The key at every bar (index = 0-based cycle) of the first `bars` cycles. Empty when the piece has no pitch and
 * no key is declared.
 */
export function keysByBar(n: Normalized, bars: number, o: KeysByBarOptions = {}): KeySpec[] {
  const base = o.key ?? keyOf(n.all, null);
  if (!base) return [];
  if (o.keyPlan && o.keyPlan.length > 0) {
    const shift = o.pickup ? 0 : 1;
    return Array.from({ length: bars }, (_, b) => {
      let key = base;
      for (const e of o.keyPlan as readonly KeyPlanEntry[]) if (e.bar - shift <= b) key = e.key;
      return key;
    });
  }
  const distrust = new Set(o.code ? transposeAfterScaleTracks(o.code) : []);
  const notes = pitched(n.all).filter((e) => !distrust.has(e.track) && typeof e.scaleCtx === "string");
  const perBar: (KeySpec | null)[] = Array.from({ length: bars }, () => null);
  const buckets = new Map<number, NEvent[]>();
  for (const e of notes) {
    const b = R.floor(e.onset);
    if (b < 0 || b >= bars) continue;
    const list = buckets.get(b) ?? [];
    list.push(e);
    buckets.set(b, list);
  }
  for (const [b, list] of buckets) perBar[b] = scaleKeyOf(list);
  // §6.8 item 3: a section whose pitched tracks all carry `.transpose()` after `.scale()` has no context to
  // trust; it is read by ear, section by section, in the mode family of the piece (review:robustness, Wave 6).
  if (distrust.size > 0 && o.code) {
    const ast = sectionsFromAst(o.code);
    if (ast && "sections" in ast)
      for (const sec of ast.sections) {
        const from = sec.startBar;
        const to = Math.min(bars, sec.startBar + sec.bars);
        if (from >= bars) continue;
        if (perBar.slice(from, to).some((k) => k !== null)) continue;
        const ev = pitched(n.all).filter((e) => R.floor(e.onset) >= from && R.floor(e.onset) < to);
        const est = keyEstimate(ev);
        const k = (est.find((x) => isMinorish(x.key.mode) === isMinorish(base.mode)) ?? est[0])?.key;
        if (k) for (let b = from; b < to; b++) perBar[b] = k;
      }
  }
  const first = perBar.find((k) => k !== null) ?? null;
  if (!first)
    return (
      cadencePlan(n, base, bars, o.code) ??
      (!o.key ? twoFivePlan(n, bars, base) : null) ??
      Array.from({ length: bars }, () => base)
    );
  const out: KeySpec[] = [];
  let cur: KeySpec = first;
  for (let b = 0; b < bars; b++) {
    cur = perBar[b] ?? cur;
    out.push(keyMoved(base, first, cur));
  }
  return out;
}

export const MODULATION_MIN_BARS = 8;

/** A letter-name performance has no .scale() to tell us where the key changes.
 * A short pitch histogram can easily hear the dominant as home. Only infer a
 * section when the chords establish the new home twice and the notes support
 * it. A brief ii–V, a borrowed chord or a final change of chord is insufficient.
 * Authored key plans and explicit scale contexts take precedence.
 */
export function cadencePlan(n: Normalized, base: KeySpec, bars: number, code?: string): KeySpec[] | null {
  if (bars <= MODULATION_MIN_BARS || !code?.includes("arrange")) return null;
  const ast = sectionsFromAst(code);
  if (!ast || !("sections" in ast)) return null;
  const candidates = ast.sections.filter(
    (s) => s.startBar > 0 && s.bars >= MODULATION_MIN_BARS && s.startBar + s.bars <= bars,
  );
  if (!candidates.length) return null;
  const audible = pitched(n.all).filter((e) => e.gain > 0 && (e.clipDur ?? e.dur)[0] > 0);
  const heard = new Set<NEvent>(audible);
  const slots = harmonySlots({
    ...n,
    all: audible,
    byTrack: Object.fromEntries(
      Object.entries(n.byTrack).map(([k, v]) => [k, v.filter((e) => heard.has(e))]),
    ),
  }).filter((s): s is ChordSlot & { chord: ChordId } => !!s.chord);
  let plan: KeySpec[] | null = null;
  for (const section of candidates) {
    const start = section.startBar;
    const end = start + section.bars;
    const local = slots.filter((s) => R.floor(s.span[0]) >= start && R.floor(s.span[0]) < end);
    const first = local[0],
      last = local.at(-1);
    if (!first || !last || R.floor(first.span[0]) > start + 1 || R.floor(last.span[0]) < end - 2) continue;
    const target = triadCore(last.chord);
    if (!["maj", "min"].includes(target.quality)) continue;
    if (pcOf(base.tonic) === target.rootPc && isMinorish(base.mode) === (target.quality === "min")) continue;
    const arrivals: number[] = [];
    for (let i = 1; i < local.length; i++) {
      const now = local[i],
        prev = local[i - 1];
      if (!now || !prev || !sameCore(now.chord, last.chord)) continue;
      const dominant = triadCore(prev.chord);
      if (
        dominant.quality === "maj" &&
        dominant.rootPc === mod12(target.rootPc + 7) &&
        R.floor(now.span[0]) - R.floor(prev.span[0]) <= 2
      )
        arrivals.push(R.floor(now.span[0]));
    }
    const early = arrivals[0],
      late = arrivals.at(-1);
    if (
      early === undefined ||
      late === undefined ||
      early >= start + section.bars / 2 ||
      late < end - 2 ||
      late - early < 3
    )
      continue;
    const estimate = keyEstimate(audible, {
      window: [
        [start, 1],
        [end, 1],
      ],
    })
      .slice(0, 3)
      .find(
        (x) => pcOf(x.key.tonic) === target.rootPc && isMinorish(x.key.mode) === (target.quality === "min"),
      );
    if (!estimate || estimate.r < 0.5) continue;
    // Do not move a single apparent tonicization if the rest of the section stays elsewhere.
    const fits = local.filter(
      (s) => chromaticChordKind(rootPos(s.chord), estimate.key) === "diatonic",
    ).length;
    if (fits < local.length * 0.75) continue;
    plan ??= Array.from({ length: bars }, () => base);
    plan.fill(estimate.key, start, end);
  }
  return plan;
}

const pcName = (pc: number, mode: "major" | "minor"): string => transposeKey({ tonic: "C", mode }, pc).tonic;

/**
 * Infers a bar-by-bar key plan for key-free jazz progressions built from modulating ii–V pairs
 * (e.g. JC1 cycle, steps, chain). Returns `null` unless at least two distinct target keys appear.
 */
export function twoFivePlan(n: Normalized, bars: number, base?: KeySpec | null): KeySpec[] | null {
  if (bars <= 0) return null;
  const audible = pitched(n.all).filter((e) => e.gain > 0 && (e.clipDur ?? e.dur)[0] > 0);
  const heard = new Set<NEvent>(audible);
  const rawSlots = harmonySlots({
    ...n,
    all: audible,
    byTrack: Object.fromEntries(
      Object.entries(n.byTrack).map(([k, v]) => [k, v.filter((e) => heard.has(e))]),
    ),
  }).filter((s): s is ChordSlot & { chord: ChordId } => !!s.chord && R.floor(s.span[0]) < bars);
  const changes: (ChordSlot & { chord: ChordId })[] = [];
  for (const s of rawSlots) {
    const prev = changes[changes.length - 1];
    if (prev && prev.chord.rootPc === s.chord.rootPc && prev.chord.quality === s.chord.quality) continue;
    changes.push(s);
  }
  const spans: { startBar: number; key: KeySpec; id: string }[] = [];
  for (let i = 0; i + 1 < changes.length; i++) {
    const ii = changes[i] as ChordSlot & { chord: ChordId };
    const v = changes[i + 1] as ChordSlot & { chord: ChordId };
    const t = twoFiveTarget(ii.chord, v.chord);
    if (!t) continue;
    const startBar = Math.max(0, R.floor(ii.span[0]));
    if (startBar >= bars) continue;
    spans.push({
      startBar,
      key: { tonic: pcName(t.tonicPc, t.mode), mode: t.mode },
      id: `${t.tonicPc}:${t.mode}`,
    });
  }
  if (new Set(spans.map((s) => s.id)).size < 2) return null;
  const firstSpan = spans[0] as (typeof spans)[number];
  const fallback = base ?? keyOf(audible, null) ?? firstSpan.key;
  const plan: KeySpec[] = Array.from({ length: bars }, () => fallback);
  if (firstSpan.startBar > 0) {
    for (let b = 0; b < firstSpan.startBar; b++) {
      const pre = rawSlots.filter((s) => R.floor(s.span[0]) === b);
      if (pre.every((s) => chromaticChordKind(rootPos(s.chord), firstSpan.key) === "diatonic"))
        plan[b] = firstSpan.key;
    }
  }
  for (let i = 0; i < spans.length; i++) {
    const cur = spans[i] as (typeof spans)[number];
    const end = i + 1 < spans.length ? (spans[i + 1] as (typeof spans)[number]).startBar : bars;
    for (let b = cur.startBar; b < Math.min(bars, end); b++) plan[b] = cur.key;
  }
  return plan;
}

/** `base` moved as the scale context moved from `first` to `cur`. */
function keyMoved(base: KeySpec, first: KeySpec, cur: KeySpec): KeySpec {
  const minorNow = isMinorish(cur.mode);
  const shift = mod12(pcOf(cur.tonic) - pcOf(first.tonic));
  // Preserve explicit parallel mode changes on the same tonic (e.g. D minor → D dorian, E dorian → E minor).
  const MODAL_MODES = new Set(["dorian", "mixolydian", "lydian", "phrygian", "locrian"]);
  if (shift === 0 && cur.mode !== first.mode && (MODAL_MODES.has(cur.mode) || MODAL_MODES.has(first.mode))) {
    return cur;
  }
  if (minorNow !== isMinorish(first.mode)) return { tonic: cur.tonic, mode: minorNow ? "minor" : "major" };
  if (shift === 0) return base;
  // The learner's own spelling of the new tonic when the scale names the brief's mode (D♭ major, not C♯ major).
  if (cur.mode === base.mode && mod12(pcOf(base.tonic) + shift) === pcOf(cur.tonic)) return cur;
  return transposeKey(base, shift);
}

const sameKey = (a: KeySpec, b: KeySpec): boolean =>
  pcOf(a.tonic) === pcOf(b.tonic) && isMinorish(a.mode) === isMinorish(b.mode) && a.mode === b.mode;

/** The key changes of a bar-by-bar plan: the 0-based bar each new key starts on, and how long it lasts. */
export function keyChangesByBar(
  keys: readonly KeySpec[],
): { bar: number; from: KeySpec; to: KeySpec; bars: number }[] {
  const out: { bar: number; from: KeySpec; to: KeySpec; bars: number }[] = [];
  for (let b = 1; b < keys.length; b++) {
    const prev = keys[b - 1] as KeySpec;
    const cur = keys[b] as KeySpec;
    if (sameKey(prev, cur)) continue;
    let end = b + 1;
    while (end < keys.length && sameKey(keys[end] as KeySpec, cur)) end++;
    out.push({ bar: b, from: prev, to: cur, bars: end - b });
  }
  return out;
}

const rootPos = (c: ChordId): ChordId => ({ ...c, bassPc: c.rootPc });
const sameCore = (a: ChordId | null, b: ChordId | null): boolean =>
  !!a && !!b && triadCore(a).rootPc === triadCore(b).rootPc && triadCore(a).quality === triadCore(b).quality;
/**
 * The key each chord slot is read in (aligned with `slots`). A chord takes the key of its bar, with one exception:
 * a chord from outside that key that belongs to the key the NEXT chord is in is read there. That is the dominant
 * leading into a new key: the A7 before a chorus lifted to D is D's own V7, not a secondary dominant of C.
 */
export function chordKeys(slots: readonly ChordSlot[], keys: readonly KeySpec[], base: KeySpec): KeySpec[] {
  const at = (bar0: number): KeySpec => keys[Math.max(0, Math.min(keys.length - 1, bar0))] ?? base;
  return slots.map((slot, i) => {
    const key = at(R.floor(slot.span[0]));
    const nextSlot = slots.slice(i + 1).find((x) => x.chord && !sameCore(x.chord, slot.chord));
    if (!slot.chord || !nextSlot?.chord) return key;
    const nextKey = at(R.floor(nextSlot.span[0]));
    if (pcOf(nextKey.tonic) === pcOf(key.tonic) && nextKey.mode === key.mode) return key;
    const chord = rootPos(slot.chord);
    const next = rootPos(nextSlot.chord);
    return chromaticChordKind(chord, key, next) !== "diatonic" &&
      chromaticChordKind(chord, nextKey, next) === "diatonic"
      ? nextKey
      : key;
  });
}
