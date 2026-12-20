// The Wave 6 views of the Workbench (docs/design/wave6.md §3.2, §4.3, §4.4): what U12–U17 add to the roll, the
// chord band and the key panel. Sevenths, applied and borrowed chords and the two guide-tone lines come from the
// grader's `chromaticHarmonyView`; the key in force bar by bar from `keyPlanView`; pushes, ghost notes and
// triplets from `rhythmView`; mode colours, borrowed chords and the beat grid from `@oak/theory`. Nothing is named
// from a table here, and how deep a label writes is decided by `harmonyDepth` (app/src/lib/harmony-lens.ts): a
// seventh, an applied numeral, a borrowed chord's numeral and a chromatic syllable appear only once taught.
// Pure and synchronous: built with the model (model.ts), applied per depth by `applyDepth`, tested in wave6.test.ts.
import type { KeySpec, MeterId, NEvent, PickupSpec } from "@oak/content-kit";
import { R } from "@oak/content-kit";
import {
  type ChordColourView,
  type ChromaticHarmonyView,
  chromaticHarmonyView,
  type KeyPlanView,
  keyPlanView,
  type Normalized,
  type RhythmView,
  rhythmView,
  swingView,
} from "@oak/grader";
import {
  appliedReading,
  barPosition,
  beatGrid,
  type ChordId,
  type ChromaticChordKind,
  characteristicTonesOf,
  chordOfRoman,
  chordPcs,
  chromaticChordKind,
  type GuideToneStep,
  keyDisplay,
  keyDistance,
  keyFromScaleCtx,
  METERS,
  modeColour,
  noteToMidi,
  parallelKey,
  parseKeyPlan,
  pcOf,
  romanText,
  toLeadSheet,
  transposeKey,
  triadCore,
  twoFiveTarget,
} from "@oak/theory";
import { chordLensText, degreeLensText, type HarmonyDepth } from "../lib/harmony-lens.ts";
import { type ChordRegion, rnDisplay, type WorkbenchHarmony } from "./harmony.ts";
import { LATE_SYLLABLES, type PitchLabel } from "./music.ts";

// --- the key ribbon ------------------------------------------------------------------------------------------

/** One stretch of the piece in one key, in cycles, as the key ribbon draws it. */
export interface KeyRibbonSpan {
  /** [from, to) in cycles (bars). */
  from: number;
  to: number;
  key: KeySpec;
  /** "D major", "G Mixolydian". */
  text: string;
  /** How this key was reached from the one before it; `null` on the first span. */
  change: { text: string; words: string; semitones: number } | null;
}

const RELATION_WORDS: Readonly<Record<string, string>> = {
  same: "the same key",
  relative: "to the relative key",
  parallel: "to the parallel key",
  dominant: "the dominant key, one step clockwise on the circle of fifths",
  subdominant: "the subdominant key, one step anticlockwise on the circle of fifths",
  "up-half": "up a half step",
  "up-step": "up a step",
  "down-step": "down a step",
  other: "",
};

/**
 * The shorter way from one tonic to the other, signed: `keyDistance` counts 0–11 half steps up, so a step down
 * (+10) reads −2 and B♭ after D (+8) reads −4, as Transcribe writes them; a tritone stays +6.
 */
export function signedSemitones(semitones: number): number {
  const s = ((Math.round(semitones) % 12) + 12) % 12;
  return s > 6 ? s - 12 : s;
}

export function signedMove(s: number): string {
  return s > 0 ? `+${s}` : s < 0 ? `−${-s}` : "0";
}

/** A key relationship alone cannot say which octave the tune moved to. */
function keyMove(d: { semitones: number; relation: string }, move?: number) {
  const nearest = signedSemitones(d.semitones);
  const semitones = move ?? nearest;
  const relation = RELATION_WORDS[d.relation] ?? "";
  const fifth = d.relation === "dominant" || d.relation === "subdominant";
  if (move !== undefined && (fifth || move !== nearest)) {
    const text = `${Math.abs(move)} half steps ${move < 0 ? "lower" : "higher"}`;
    return { text, semitones, description: fifth ? `${text} (${relation})` : text };
  }
  const n = signedMove(nearest);
  const steps = Math.abs(nearest);
  return {
    text: relation && !fifth ? `${n}: ${relation}` : n,
    semitones,
    description: relation || `${steps} half step${steps === 1 ? "" : "s"} ${nearest < 0 ? "down" : "up"}`,
  };
}

export function keyChangeText(d: { semitones: number; relation: string }, move?: number): string {
  return keyMove(d, move).text;
}

/** The ribbon's spans from a key plan (1-based inclusive bars → cycles), the last one running to `bars`. */
export function keyRibbonOf(
  plan: Pick<KeyPlanView, "spans" | "changes">,
  bars: number,
  track: readonly NEvent[] = [],
): KeyRibbonSpan[] {
  // Use the scale root, not the melody's first note (it might start on any degree). A key plan
  // omits octaves. Only a trusted scale on its own track tells us which direction the home moved.
  const homes = new Map<number, number>();
  if (plan.changes.length) {
    for (const e of track) {
      if (e.midi === null || !e.scaleCtx) continue;
      const bar = R.floor(e.onset) + 1;
      if (homes.has(bar)) continue;
      // Strudel uses octave 3 when the scale names only a pitch class.
      const root = noteToMidi(e.scaleCtx.split(" ")[0] ?? "");
      if (root !== null) homes.set(bar, root);
    }
  }
  const anchors = plan.spans.map((s) => {
    if (s.source !== "scale" || !homes.size) return null;
    // Consecutive bars in the same key share one span even when the octave changes.
    const tonic = pcOf(s.key.tonic);
    let first: number | undefined;
    let last: number | undefined;
    for (let b = s.fromBar; b <= s.toBar; b++) {
      const root = homes.get(b);
      if (root === undefined || root % 12 !== tonic) continue;
      first ??= root;
      last = root;
    }
    return { first, last };
  });
  return plan.spans.map((s, i) => {
    const change = plan.changes.find((c) => c.bar === s.fromBar) ?? null;
    const next = plan.spans[i + 1];
    const from = anchors[i - 1]?.last;
    const to = anchors[i]?.first;
    const move = from !== undefined && to !== undefined ? to - from : undefined;
    let mark: KeyRibbonSpan["change"] = null;
    if (i > 0 && change) {
      const { distance } = change;
      const { text, semitones, description } = keyMove(distance, move);
      mark = {
        text,
        words: `${keyDisplay(change.from)} to ${keyDisplay(change.to)}, ${description}. ${distance.commonTones} note${distance.commonTones === 1 ? "" : "s"} in common.`,
        semitones,
      };
    }
    return {
      from: s.fromBar - 1,
      to: next ? next.fromBar - 1 : Math.max(s.toBar, bars),
      key: s.key,
      text: keyDisplay(s.key),
      change: mark,
    };
  });
}

const PATTERNED_SCALE = /\.scale\(\s*(["'`])(<[^"'`]*>)\1\s*\)/g;

/**
 * The bars a key plan runs for: the longest `.scale("<C4:major!4 D4:major!4>")` of the code that changes key
 * (`parseKeyPlan`), 0 when no line has one. The Workbench analyses and loops that many bars, so a lift written
 * into a four-bar loop is seen and heard instead of never being reached. The code is read, never run.
 */
export function keyPlanBars(code: string): number {
  if (!code.includes(".scale(")) return 0;
  let most = 0;
  PATTERNED_SCALE.lastIndex = 0;
  for (let m = PATTERNED_SCALE.exec(code); m; m = PATTERNED_SCALE.exec(code)) {
    try {
      const plan = parseKeyPlan(m[2] as string);
      if (plan && plan.changes.length > 0) most = Math.max(most, Math.ceil(plan.totalBars));
    } catch {
      // not a key plan this reader knows: the loop keeps its own length
    }
  }
  return most;
}

/** The key in force at a cycle of the ribbon. */
export function keyOfRibbon(spans: readonly KeyRibbonSpan[], cycle: number): KeySpec | null {
  let found: KeyRibbonSpan | null = null;
  for (const s of spans) if (s.from <= cycle + 1e-9) found = s;
  return (found ?? spans[0] ?? null)?.key ?? null;
}

// --- guide tones ---------------------------------------------------------------------------------------------

export interface GuideMark {
  role: "third" | "seventh";
  /** "3" or "7". */
  tag: string;
  /** "the 3rd of Dm7 (F)". */
  words: string;
}

/** One chord's stretch of a guide-tone line: the note that carries it, when the code plays one. */
export interface GuidePoint {
  from: number;
  to: number;
  midi: number;
  role: "third" | "seventh";
  name: string;
  chord: string;
  /** The sounding event on that pitch class; `null` when the voicing leaves the guide tone out. */
  eventId: string | null;
  /** Half steps from the point before it (0: held as a common tone). */
  move: number;
}

export interface GuideTones {
  marks: ReadonlyMap<string, GuideMark>;
  /** One line from the 3rd of the first chord and one from its 7th (a single line when every chord is a triad). */
  lines: GuidePoint[][];
}

const mod12 = (m: number) => ((Math.round(m) % 12) + 12) % 12;

function glyph(name: string): string {
  return name.replace(/#/g, "♯").replace(/(?<=[A-G]b*)b/g, "♭");
}

/**
 * The guide tones of the piece: every learner note that is the 3rd or the 7th of the chord under it, and the two
 * lines those notes make across the changes (`guideToneLine`: the nearest guide tone at each change), placed on the
 * notes the code really plays.
 */
export function guideTonesOf(
  view: Pick<ChromaticHarmonyView, "chords" | "guideLines">,
  events: readonly NEvent[],
  bars: number,
): GuideTones {
  const marks = new Map<string, GuideMark>();
  const chords = view.chords;
  if (chords.length === 0) return { marks, lines: [] };
  const spans = chords.map((c, i) => ({
    from: R.toNum(c.at),
    to: chords[i + 1] ? R.toNum((chords[i + 1] as ChordColourView).at) : Math.max(bars, R.toNum(c.at) + 1),
  }));
  const learner = events.filter((e) => e.midi !== null && !e.track.startsWith("band."));
  const spanOf = (e: NEvent): number => {
    const on = R.toNum(e.onset);
    return spans.findIndex((s) => on >= s.from - 1e-9 && on < s.to - 1e-9);
  };
  const roleOf = (e: NEvent, i: number): "third" | "seventh" | null => {
    const c = chords[i];
    if (!c) return null;
    const pc = mod12(e.midi as number);
    if (c.guide.third && pc === pcOf(c.guide.third)) return "third";
    if (c.guide.seventh && pc === pcOf(c.guide.seventh)) return "seventh";
    return null;
  };
  // Whose notes can be guide tones: the notes of a chord (a `chord()` voicing, or notes stacked on one onset),
  // and a single line that is a guide-tone line (four notes in five are a 3rd or a 7th of their chord). A tune
  // that touches a 3rd in passing is not marked: the lens shows the chords' inner line, not every chord tone.
  const stacked = new Map<string, number>();
  const slot = (e: NEvent) => `${e.track}|${e.onset[0]}/${e.onset[1]}`;
  for (const e of learner) stacked.set(slot(e), (stacked.get(slot(e)) ?? 0) + 1);
  const inChord = (e: NEvent) => e.chordSymbol !== undefined || (stacked.get(slot(e)) ?? 0) > 1;
  const lineTracks = new Set<string>();
  const byTrack = new Map<string, NEvent[]>();
  for (const e of learner) if (!inChord(e)) byTrack.set(e.track, [...(byTrack.get(e.track) ?? []), e]);
  for (const [track, list] of byTrack) {
    const under = list.filter((e) => spanOf(e) >= 0);
    const hits = under.filter((e) => roleOf(e, spanOf(e)) !== null).length;
    if (under.length >= 2 && hits / under.length >= 0.8) lineTracks.add(track);
  }
  const pitched = learner.filter((e) => inChord(e) || lineTracks.has(e.track));
  const inSpan = spans.map((_s, i) => pitched.filter((e) => spanOf(e) === i));
  chords.forEach((c, i) => {
    for (const e of inSpan[i] ?? []) {
      const role = roleOf(e, i);
      if (role === "third")
        marks.set(e.id, {
          role,
          tag: "3",
          words: `the 3rd of ${c.symbol} (${glyph(c.guide.third as string)})`,
        });
      else if (role === "seventh")
        marks.set(e.id, {
          role,
          tag: "7",
          words: `the 7th of ${c.symbol} (${glyph(c.guide.seventh as string)})`,
        });
    }
  });
  // One line: at each chord the sounding note of the step's pitch class nearest the note before it. Where the
  // first chord sounds that pitch class in several octaves, the start that makes the smoothest line is taken.
  const walk = (steps: readonly (GuideToneStep | null)[], startMidi: number | null): GuidePoint[] => {
    const out: GuidePoint[] = [];
    let prev: number | null = startMidi;
    let first = true;
    steps.forEach((st, i) => {
      const span = spans[i];
      if (!st || !span) return;
      const pc = mod12(st.midi);
      const sounding = (inSpan[i] ?? []).filter((e) => mod12(e.midi as number) === pc);
      const want: number = prev ?? st.midi;
      const near = [...sounding].sort(
        (a, b) =>
          Math.abs((a.midi as number) - want) - Math.abs((b.midi as number) - want) ||
          R.cmp(a.onset, b.onset),
      )[0];
      const midi = near ? Math.round(near.midi as number) : nearestOctave(st.midi, want);
      out.push({
        from: span.from,
        to: span.to,
        midi,
        role: st.role,
        name: glyph(st.name),
        chord: (chords[i] as ChordColourView).symbol,
        eventId: near?.id ?? null,
        move: first || prev === null ? 0 : midi - prev,
      });
      first = false;
      prev = midi;
    });
    return out;
  };
  const lineOf = (steps: readonly (GuideToneStep | null)[]): GuidePoint[] => {
    const at = steps.findIndex((st) => st !== null);
    const st = steps[at];
    if (at < 0 || !st) return [];
    const starts = [
      ...new Set(
        (inSpan[at] ?? [])
          .filter((e) => mod12(e.midi as number) === mod12(st.midi))
          .map((e) => Math.round(e.midi as number)),
      ),
    ];
    let best = walk(steps, null);
    const cost = (l: GuidePoint[]) => l.reduce((sum, p) => sum + Math.abs(p.move), 0);
    for (const m of starts) {
      const l = walk(steps, m);
      if (cost(l) < cost(best)) best = l;
    }
    return best;
  };
  const a = lineOf(view.guideLines.fromThird);
  const b = lineOf(view.guideLines.fromSeventh);
  const same = a.length === b.length && a.every((p, i) => p.midi === b[i]?.midi && p.role === b[i]?.role);
  return { marks, lines: same ? [a] : [a, b].filter((l) => l.length > 0) };
}

function nearestOctave(midi: number, near: number): number {
  let m = midi;
  while (m - near > 6) m -= 12;
  while (near - m > 6) m += 12;
  return m;
}

/** Collapse consecutive restrikes of the same chord so comping stabs don't flood the guide-tone summary. */
function collapseGuideRestrikes(line: readonly GuidePoint[]): GuidePoint[] {
  const out: GuidePoint[] = [];
  for (const p of line) {
    const prev = out[out.length - 1];
    if (prev && prev.chord === p.chord && prev.name === p.name && prev.role === p.role) continue;
    out.push(p);
  }
  return out;
}

/** "F → F → E": a guide line in words (the roll's accessible summary and the fact over it). */
export function guideLineText(line: readonly GuidePoint[]): string {
  // Written as everywhere else on screen: F♯, B♭ (the points keep the code's "F#", "Bb").
  return collapseGuideRestrikes(line)
    .map((p) => glyph(p.name))
    .join(" → ");
}

/** Name the two parts only when both lines sound and never cross. */
export function guideLineLabels(lines: GuideTones["lines"], short = false): string[] {
  const name = short ? guideLineShort : guideLineText;
  const [a, b] = lines;
  const below = (lo: GuidePoint[], hi: GuidePoint[]) =>
    lo.every((l, i) => {
      const h = hi[i];
      return (
        h && l.from === h.from && l.to === h.to && l.eventId !== null && h.eventId !== null && l.midi < h.midi
      );
    });
  if (
    lines.length === 2 &&
    a &&
    b &&
    a.length === b.length &&
    collapseGuideRestrikes(a).length > 1 &&
    collapseGuideRestrikes(b).length > 1
  ) {
    if (below(a, b)) return [`Upper · ${name(b)}`, `Lower · ${name(a)}`];
    if (below(b, a)) return [`Upper · ${name(a)}`, `Lower · ${name(b)}`];
  }
  return lines.filter((line) => collapseGuideRestrikes(line).length > 1).map((line) => name(line));
}

/** The same, short enough for the line over the roll: the first four notes and the last of a long line. */
export function guideLineShort(line: readonly GuidePoint[], most = 6): string {
  const collapsed = collapseGuideRestrikes(line);
  if (collapsed.length <= most) return collapsed.map((p) => glyph(p.name)).join(" → ");
  const names = collapsed.map((p) => glyph(p.name));
  return `${names.slice(0, 4).join(" → ")} → … → ${names[names.length - 1]}`;
}

// --- the mode's colour tone ----------------------------------------------------------------------------------

export interface ModeMark {
  /** "♭7". */
  display: string;
  syllable: string;
  /** "F". */
  name: string;
  /** "Mixolydian". */
  mode: string;
}

/** The four colour modes of U14 (major and minor have no single colour tone to ring). */
export function isColourMode(key: KeySpec | null): boolean {
  if (!key || key.mode === "major" || key.mode === "minor") return false;
  return modeColour(key.mode) !== null;
}

/** The mode's characteristic tone of a key as a mark, when `midi` is it. */
export function modeMarkOf(midi: number, key: KeySpec | null): ModeMark | null {
  if (!key || !isColourMode(key)) return null;
  const tone = characteristicTonesOf(key).find((t) => t.pc === mod12(midi));
  if (!tone) return null;
  return {
    display: tone.display,
    syllable: tone.syllable,
    name: glyph(tone.name),
    mode: modeColour(key.mode)?.name ?? key.mode,
  };
}

// --- rhythm II on the roll -----------------------------------------------------------------------------------

export interface PushMark {
  /** How early the note comes: an eighth or a sixteenth. */
  by: 8 | 16;
  /** The beat it anticipates, in cycles. */
  beat: number;
  acrossBar: boolean;
}

/** One line of the beat grid inside a bar. */
export interface RollBeatLine {
  /** Position in the bar, 0 … 1. */
  at: number;
  level: "beat" | "sub";
  /** "1", "la", "li", "&", "trip", "let" (empty for a line with no count). */
  label: string;
  /** A third of a beat in a simple meter (a triplet). */
  triplet: boolean;
}

export interface RollBeatGrid {
  /** The beat is the dotted quarter (6/8, 9/8, 12/8). */
  compound: boolean;
  beats: number;
  /** "2 beats of three eighths (count 1 la li 2 la li)". */
  text: string;
  /** The lines of one bar (0-based); `[]` where the lens has nothing to add to the plain grid. */
  linesOf(bar: number): readonly RollBeatLine[];
}

export interface RhythmMarks {
  view: RhythmView;
  pushes: ReadonlyMap<string, PushMark>;
  /** Ghost notes (effective gain at most 0.4), by event ID. */
  ghosts: ReadonlySet<string>;
  /** Beats cut in three in a simple meter (a triplet, or a third of a quarter-note triplet): "bar:beat", 0-based. */
  triplets: ReadonlySet<string>;
  /** What the beat-grid lens draws; `null` in a simple meter with no triplets (the plain grid says it all). */
  grid: RollBeatGrid | null;
}

/**
 * The beat grid the lens draws (wave6.md §4.3): in a compound meter the dotted-quarter beats, each in three
 * ("1 la li"); in a simple meter the plain counts with a triplet's beat cut in three ("1 trip let") where the
 * code plays one. `null` when neither applies.
 */
export function rollBeatGrid(meter: MeterId, triplets: ReadonlySet<string>): RollBeatGrid | null {
  const m = METERS[meter];
  if (m.tempoUnit === "eighth") return null;
  const base = beatGrid(meter);
  const line = (l: (typeof base.lines)[number], triplet: boolean): RollBeatLine => ({
    at: R.toNum(l.at),
    level: l.level,
    label: l.label,
    triplet,
  });
  if (base.compound) {
    const lines = base.lines.map((l) => line(l, false));
    return {
      compound: true,
      beats: base.beats,
      text: `${base.beats} beats of three eighths (count ${base.lines.map((l) => l.label).join(" ")})`,
      linesOf: () => lines,
    };
  }
  if (triplets.size === 0) return null;
  const tri = beatGrid(meter, { triplets: true });
  const cache = new Map<number, RollBeatLine[]>();
  return {
    compound: false,
    beats: base.beats,
    text: "Triplets: a beat cut in three (count 1 trip let)",
    linesOf: (bar) => {
      const hit = cache.get(bar);
      if (hit) return hit;
      const out: RollBeatLine[] = [];
      let any = false;
      for (let beat = 0; beat < base.beats; beat++) {
        const cut = triplets.has(`${bar}:${beat}`);
        if (cut) any = true;
        const src = cut ? tri.lines : base.lines;
        const lo = beat / base.beats;
        const hi = (beat + 1) / base.beats;
        for (const l of src) {
          const at = R.toNum(l.at);
          if (at >= lo - 1e-9 && at < hi - 1e-9) out.push(line(l, cut && l.level === "sub"));
        }
      }
      const lines = any ? out.sort((a, b) => a.at - b.at) : [];
      cache.set(bar, lines);
      return lines;
    },
  };
}

/**
 * The beats of a simple meter that some learner line cuts in three: an onset a third (or a sixth, a ninth) of the
 * way through the beat. An eighth-note triplet marks its beat; a quarter-note triplet marks both of its beats (its
 * notes fall on thirds of each). Where the grader's `tupletsOf` reports a group, this says which beats to draw.
 */
export function tripletBeats(events: readonly NEvent[], meter: MeterId): Set<string> {
  const m = METERS[meter];
  const out = new Set<string>();
  if (m.tempoUnit !== "quarter") return out;
  for (const e of events) {
    if (e.track.startsWith("band.")) continue;
    // Position in beats: a denominator divisible by 3 is a third of a beat.
    const inBeats = R.mul(e.onset, [m.unitsPerBar, 1]);
    if (inBeats[1] % 3 !== 0) continue;
    const bar = R.floor(e.onset);
    const beat = Math.floor(R.toNum(inBeats) - bar * m.unitsPerBar + 1e-9);
    out.add(`${bar}:${beat}`);
  }
  return out;
}

/** The same consistent subdivision drives both the beat grid and the staff. */
export function swungOnly(n: Normalized, meter: MeterId): Set<string> {
  return new Set(
    swingView(n, meter)
      .filter((t) => t.swung !== null)
      .map((t) => t.track),
  );
}

/**
 * Pushes and ghost notes from the grader's `rhythmView`; the beats cut in three from the events themselves.
 * `swung` names the tracks that swing (`swingView`): a swung eighth sits on a triplet's place, but it is written
 * and counted as swing (contracts §6.10), so those lines never ask for the triplet grid.
 */
export function rhythmMarksOf(
  view: RhythmView,
  events: readonly NEvent[] = [],
  swung: ReadonlySet<string> = new Set(),
): RhythmMarks {
  const pushes = new Map<string, PushMark>();
  const ghosts = new Set<string>();
  for (const t of view.tracks) {
    for (const p of t.pushes) pushes.set(p.id, { by: p.by, beat: R.toNum(p.beat), acrossBar: p.acrossBar });
    for (const id of t.ghosts) ghosts.add(id);
  }
  // Only where the grader hears tuplets at all, in a line that does not swing.
  const tuplets = view.tracks.some(
    (t) => !swung.has(t.track) && t.tuplets.some((tu) => tu.division % 3 === 0),
  );
  const triplets =
    tuplets && !view.compound
      ? tripletBeats(
          events.filter((e) => !swung.has(e.track)),
          view.meter,
        )
      : new Set<string>();
  return { view, pushes, ghosts, triplets, grid: rollBeatGrid(view.meter, triplets) };
}

/** "pushed an eighth: it lands before beat 3 and holds through it". */
export function pushWords(p: PushMark, beatsPerBar: number): string {
  const beat = Math.round((p.beat - Math.floor(p.beat + 1e-9)) * beatsPerBar) + 1;
  return `pushed ${p.by === 8 ? "an eighth" : "a sixteenth"}: it comes in ahead of beat ${beat}${p.acrossBar ? " of the next bar" : ""}`;
}

// --- the piece's Wave 6 views, built with the model ----------------------------------------------------------

export interface WorkbenchColour {
  /** Every chord with its seventh, kind, target and guide tones; `null` when the piece plays no chords. */
  harmony: ChromaticHarmonyView | null;
  /** One colour per region of `WorkbenchHarmony.regions`, by index; `null` where no chord was read there. */
  regions: readonly (ChordColourView | null)[];
  keyPlan: KeyPlanView;
  /** The key ribbon; one span for a piece in one key (the ribbon then draws nothing). */
  keys: KeyRibbonSpan[];
  guide: GuideTones;
  rhythm: RhythmMarks | null;
  /** The colour tone of the mode in force, per event ID (set by the model, which knows each note's key). */
  mode: ReadonlyMap<string, ModeMark>;
}

export interface ColourContext {
  code: string;
  meter: MeterId;
  key: KeySpec | null;
  bars: number;
  pickup?: PickupSpec | null;
}

const TONIC_MAJOR_MODES = new Set(["major", "ionian", "lydian"]);
const TONIC_MINOR_MODES = new Set(["minor", "aeolian"]);

/** Maps a diatonic chord-scale to the home major/minor key it belongs to, plus whether it states the tonic itself. */
function parentHomeKey(k: KeySpec): { home: KeySpec; isTonic: boolean } | null {
  if (TONIC_MAJOR_MODES.has(k.mode)) return { home: { tonic: k.tonic, mode: "major" }, isTonic: true };
  if (TONIC_MINOR_MODES.has(k.mode)) return { home: { tonic: k.tonic, mode: "minor" }, isTonic: true };
  if (k.mode === "dorian")
    return { home: transposeKey({ tonic: k.tonic, mode: "major" }, 10), isTonic: false };
  if (k.mode === "mixolydian")
    return { home: transposeKey({ tonic: k.tonic, mode: "major" }, 5), isTonic: false };
  if (k.mode === "phrygian")
    return { home: transposeKey({ tonic: k.tonic, mode: "major" }, 8), isTonic: false };
  if (k.mode === "locrian")
    return { home: transposeKey({ tonic: k.tonic, mode: "major" }, 1), isTonic: false };
  return null;
}

/**
 * Recovers multi-key modulations written with per-bar jazz chord-scales (e.g. `J2.L04` S6:
 * `<A4:dorian D5:mixolydian G4:major G4:major C5:dorian F5:mixolydian Bb5:major Bb5:major>`),
 * which `keyPlanView` collapses to the declared key because each bar's scale follows its chord root.
 * Only triggers when ≥ 2 distinct tonal centres appear, each lasting ≥ 2 bars and naming its own tonic scale.
 */
function chordScaleKeyPlan(n: Normalized, track: string, ctx: ColourContext): KeyPlanView | null {
  const events = n.byTrack[track] ?? [];
  const barScale = new Map<number, KeySpec>();
  for (const e of events) {
    if (e.midi === null || !e.scaleCtx) continue;
    const bar = barPosition(e.onset, ctx.meter, ctx.pickup ?? undefined).bar;
    if (bar < 1 || bar > ctx.bars || barScale.has(bar)) continue;
    const parsed = keyFromScaleCtx(e.scaleCtx);
    if (parsed) barScale.set(bar, parsed);
  }
  if (barScale.size < 4) return null;
  const bars = [...barScale.keys()].sort((a, b) => a - b);
  const groups: { fromBar: number; toBar: number; key: KeySpec; hasTonic: boolean }[] = [];
  for (const b of bars) {
    const mapped = parentHomeKey(barScale.get(b) as KeySpec);
    if (!mapped) return null;
    const last = groups[groups.length - 1];
    if (last && pcOf(last.key.tonic) === pcOf(mapped.home.tonic) && last.key.mode === mapped.home.mode) {
      last.toBar = b;
      if (mapped.isTonic) {
        last.hasTonic = true;
        // Prefer the explicit tonic's spelling (e.g. Bb major over A# major).
        last.key = mapped.home;
      }
    } else {
      groups.push({ fromBar: b, toBar: b, key: mapped.home, hasTonic: mapped.isTonic });
    }
  }
  const distinctKeys = new Set(groups.map((g) => `${pcOf(g.key.tonic)}:${g.key.mode}`));
  if (distinctKeys.size < 2) return null;
  if (!groups.every((g) => g.hasTonic && g.toBar - g.fromBar + 1 >= 2)) return null;
  const spans = groups.map((g, i) => ({
    fromBar: g.fromBar,
    toBar:
      i + 1 < groups.length
        ? (groups[i + 1] as (typeof groups)[number]).fromBar - 1
        : Math.max(g.toBar, ctx.bars),
    key: g.key,
    source: "scale" as const,
  }));
  const changes = spans.slice(1).map((s, i) => {
    const from = (spans[i] as (typeof spans)[number]).key;
    return {
      bar: s.fromBar,
      from,
      to: s.key,
      distance: keyDistance(from, s.key),
      barsAfter: s.toBar - s.fromBar + 1,
    };
  });
  return { track, spans, changes };
}

/** The key plan of the piece (never throws: a view is an aid). */
export function keyPlanOf(n: Normalized, ctx: ColourContext): KeyPlanView {
  try {
    const plan = keyPlanView(n, {
      meter: ctx.meter,
      code: ctx.code,
      ...(ctx.key ? { key: ctx.key } : {}),
      ...(ctx.pickup ? { pickup: ctx.pickup } : {}),
    });
    if (plan.track && plan.spans.length === 1 && plan.spans[0]?.source === "declared") {
      const recovered = chordScaleKeyPlan(n, plan.track, ctx);
      if (recovered) return recovered;
    }
    return plan;
  } catch {
    return { track: null, spans: [], changes: [] };
  }
}

/**
 * The Wave 6 views of a normalized piece. `chordPiece` is the piece the chord band was read from (the learner's
 * chords, or the Band's read as the learner's under a melody: harmony.ts), so the colours line up with its regions.
 */
export function workbenchColour(
  n: Normalized,
  chordPiece: Normalized,
  harmony: Pick<WorkbenchHarmony, "regions"> | null,
  plan: KeyPlanView,
  ctx: ColourContext,
): WorkbenchColour {
  const base = {
    meter: ctx.meter,
    ...(ctx.key ? { key: ctx.key } : {}),
    ...(ctx.pickup ? { pickup: ctx.pickup } : {}),
  };
  let view: ChromaticHarmonyView | null = null;
  if (harmony && harmony.regions.length > 0) {
    try {
      view = chromaticHarmonyView(chordPiece, { ...base, code: ctx.code, bars: ctx.bars });
    } catch {
      view = null;
    }
  }
  // Reconcile `chromaticHarmonyView`'s per-chord keys against the resolved `plan`:
  // 1. Explicit modal scales (`.scale("F4:lydian")`, `.scale("<F4:major!2 F4:lydian!2>")`) where `keysByBar`
  //    flattens same-tonic mode changes back to the declared lesson key (`F major`).
  // 2. Per-bar jazz chord-scales (e.g. `J2.L04` S6) where `keysByBar` misreads `D5:mixolydian` as `D major`
  //    or misses a multi-key chord-scale modulation recovered in `plan`.
  // Preserves valid modulation-dominant lookaheads into a following span.
  if (view && plan.spans.length > 0) {
    const spanAt = (cycle: number) =>
      plan.spans.find((sp) => cycle >= sp.fromBar - 1 - 1e-9 && cycle < sp.toBar - 1e-9) ??
      plan.spans[plan.spans.length - 1] ??
      null;
    const reread = (
      c: ChordColourView,
      key: KeySpec,
      nextChord: ChordColourView | undefined,
    ): ChordColourView => {
      const root: ChordId = { ...c.chord, bassPc: c.chord.rootPc };
      const nextRoot: ChordId | undefined = nextChord
        ? { ...nextChord.chord, bassPc: nextChord.chord.rootPc }
        : undefined;
      const applied = appliedReading(root, key, nextRoot);
      return {
        ...c,
        key,
        rn: romanText(root, key, nextRoot),
        kind: chromaticChordKind(root, key, nextRoot),
        target: applied ? applied.target.rn : null,
        resolves: applied ? applied.resolves : null,
      };
    };
    const reconciled = view.chords.map((c, i) => {
      const span = spanAt(R.toNum(c.at));
      if (!span) return c;
      if (span.key.tonic === c.key.tonic && span.key.mode === c.key.mode) return c;
      const nextChord = view?.chords[i + 1];
      const nextSpan = nextChord ? spanAt(R.toNum(nextChord.at)) : null;
      if (
        nextSpan &&
        nextSpan !== span &&
        nextSpan.key.tonic === c.key.tonic &&
        nextSpan.key.mode === c.key.mode
      ) {
        const root: ChordId = { ...c.chord, bassPc: c.chord.rootPc };
        const nextRoot: ChordId | undefined = nextChord
          ? { ...nextChord.chord, bassPc: nextChord.chord.rootPc }
          : undefined;
        // Only preserve a modulation-dominant lookahead into `nextSpan` when the chord is actually outside
        // `span.key` and belongs to `nextSpan.key` (never misattribute a Dorian IV like A7 in E Dorian to E minor).
        if (
          chromaticChordKind(root, span.key, nextRoot) !== "diatonic" &&
          chromaticChordKind(root, nextSpan.key, nextRoot) === "diatonic"
        ) {
          return c;
        }
      }
      return reread(c, span.key, nextChord);
    });
    // When a single-key plan accompanies a modulating chord chart containing a resolved foreign ii–V–I
    // (e.g. `Cm7 – F7 – B♭maj7` in `G major`, `Am7 – D7 – Gmaj7` / `Gm7 – C7 – Fmaj7` in `J2.L01` or `J1.L03 S5`),
    // read that ii–V–I in its target tonic key rather than mislabelling V7 as borrowed or dropping numerals.
    if (plan.spans.length === 1 && reconciled.length >= 3) {
      for (let i = 0; i + 2 < reconciled.length; i++) {
        const cIi = reconciled[i] as ChordColourView;
        const cV = reconciled[i + 1] as ChordColourView;
        const cI = reconciled[i + 2] as ChordColourView;
        const rIi: ChordId = { ...cIi.chord, bassPc: cIi.chord.rootPc };
        const rV: ChordId = { ...cV.chord, bassPc: cV.chord.rootPc };
        const rI: ChordId = { ...cI.chord, bassPc: cI.chord.rootPc };
        const target = twoFiveTarget(rIi, rV);
        if (!target) continue;
        const coreI = triadCore(rI);
        const matchesI =
          coreI.rootPc === target.tonicPc &&
          (target.mode === "major" ? coreI.quality === "maj" : coreI.quality === "min");
        if (!matchesI) continue;
        const targetKey: KeySpec = { tonic: rI.root, mode: target.mode };
        if (pcOf(targetKey.tonic) === pcOf(cI.key.tonic) && targetKey.mode === cI.key.mode) continue;
        const iiDiatonic = chromaticChordKind(rIi, cIi.key, rV) === "diatonic";
        const vDiatonic = chromaticChordKind(rV, cV.key, rI) === "diatonic";
        const iDiatonic = chromaticChordKind(rI, cI.key) === "diatonic";
        // Re-key when the target tonic is outside the current key (with a non-diatonic ii or V),
        // OR when both ii and V are outside the current key and the whole progression sits in targetKey
        // (e.g. J1.L03 S5 `Gm7 – C7 – Fmaj7` inside a C-major lesson, or J2.L01 circle-of-fifths tour).
        const wholeFitsTarget =
          !iiDiatonic &&
          !vDiatonic &&
          reconciled.every((ch) => {
            const rootCh: ChordId = { ...ch.chord, bassPc: ch.chord.rootPc };
            return chromaticChordKind(rootCh, targetKey) === "diatonic";
          });
        const foreignDestination = !iDiatonic && (!iiDiatonic || !vDiatonic);
        if (!foreignDestination && !wholeFitsTarget) continue;
        reconciled[i] = reread(cIi, targetKey, cV);
        reconciled[i + 1] = reread(cV, targetKey, cI);
        reconciled[i + 2] = reread(cI, targetKey, reconciled[i + 3]);
        i += 2;
      }
    }
    view = {
      ...view,
      chords: reconciled,
      applied: reconciled.filter((c) => c.kind === "applied").length,
      appliedResolved: reconciled.filter((c) => c.kind === "applied" && c.resolves).length,
      borrowed: reconciled.filter((c) => c.kind === "borrowed").length,
    };
  }
  const byOnset = new Map<string, ChordColourView>();
  for (const c of view?.chords ?? []) byOnset.set(R.toNum(c.at).toFixed(6), c);
  const regions = (harmony?.regions ?? []).map((r) => byOnset.get(r.from.toFixed(6)) ?? null);
  let rhythm: RhythmMarks | null = null;
  try {
    let swung = new Set<string>();
    try {
      swung = swungOnly(n, ctx.meter);
    } catch {
      swung = new Set<string>();
    }
    rhythm = rhythmMarksOf(rhythmView(n, { ...base, bars: ctx.bars }), n.all, swung);
  } catch {
    rhythm = null;
  }
  return {
    harmony: view,
    regions,
    keyPlan: plan,
    keys: keyRibbonOf(plan, ctx.bars, plan.track ? n.byTrack[plan.track] : undefined),
    guide: view
      ? guideTonesOf(view, chordPiece.all, ctx.bars)
      : { marks: new Map<string, GuideMark>(), lines: [] },
    rhythm,
    mode: new Map<string, ModeMark>(),
  };
}

// --- what the chord band writes at a depth -------------------------------------------------------------------

/** One region of the chord band as it is written for this learner. */
export interface BandChord {
  symbol: string;
  rn: string | null;
  /** Something was held back (a seventh, or the numeral of a chord not taught yet): drawn quieter, never a lock. */
  reduced: boolean;
  kind: ChromaticChordKind | null;
  /** An applied chord: the numeral it points at, and whether the next chord is that chord. */
  arrow: { target: string; resolves: boolean } | null;
  /** A borrowed chord, in words: "borrowed from C minor". */
  borrowed: string | null;
  /** The key the numeral is read in (the key in force at its bar). */
  key: KeySpec | null;
}

const BORROWED_KINDS: readonly ChromaticChordKind[] = ["borrowed", "picardy", "dorian-iv"];

function borrowedWords(c: ChordColourView): string {
  if (c.kind === "picardy") return "Picardy third: the major home chord ending a minor piece";
  if (c.kind === "dorian-iv") return "the major IV in a minor key, borrowed from Dorian";
  return `borrowed from ${keyDisplay(parallelKey(c.key))}`;
}

/** The triad of a seventh chord, spelled as the key spells it and kept over its bass (unless the 7th is the bass). */
function heldTriad(c: ChordColourView): ChordId {
  const core = triadCore(c.chord);
  const keepBass = chordPcs({ ...c.chord, quality: core.quality, ext: [], bassPc: c.chord.rootPc }).includes(
    c.chord.bassPc,
  );
  const triad: ChordId = {
    ...c.chord,
    quality: core.quality,
    ext: [],
    bassPc: keepBass ? c.chord.bassPc : c.chord.rootPc,
  };
  // The key's own spelling (C♯m in A major, never D♭m), when the numeral names the same chord.
  const spelled = chordOfRoman(romanText({ ...triad, bassPc: triad.rootPc }, c.key), c.key);
  return spelled && spelled.rootPc === triad.rootPc && spelled.quality === triad.quality
    ? { ...spelled, bassPc: triad.bassPc }
    : triad;
}

const DOMINANT_QUALITIES = new Set(["7", "9", "13", "7b9", "7#9", "7#11", "7b13", "7alt", "7sus4"]);

/**
 * Functional jazz/blues chords that `chromaticChordKind` buckets as `"other"` (not diatonic, applied, or
 * parallel-minor borrowed) yet carry a standard taught Roman numeral on the Chord Band:
 * - Blues dominant `I7` / `IV7` (U11 / C5 / J4.L02 / JC2)
 * - Passing diminished `♯iv°7` / `°7` (J4.L02 / J4.L03 / J5.L03)
 * - Tritone substitution `♭II7` resolving down a half step (J5.L02 / J5.L04)
 * - Related `ii7` preceding an applied `V7/x` (e.g. `Cm7 → F7 → B♭7` in J4.L02, `Fm7 → B♭7 → E♭maj7` in J4.L03)
 */
function functionalJazzOrBluesRn(
  c: ChordColourView,
  next: ChordColourView | null,
  depth: HarmonyDepth,
): string | null {
  if (c.kind !== "other" || !c.rn) return null;
  const tonicPc = pcOf(c.key.tonic);
  const semis = mod12(c.chord.rootPc - tonicPc);
  const isDom = DOMINANT_QUALITIES.has(c.chord.quality);
  // Blues I7 / IV7 in major keys (e.g. C7 / F7 in C major, F7 / B♭7 in F major).
  if (depth.sevenths && isDom && (semis === 0 || semis === 5)) {
    return rnDisplay(c.rn, c.key);
  }
  if (!depth.applied) return null;
  // Passing diminished seventh/triad (e.g. B°7 in F major → ♯iv°7, E°7 in B♭ major → ♯iv°7).
  if (c.chord.quality === "dim7" || c.chord.quality === "dim") {
    return rnDisplay(c.rn, c.key);
  }
  // Tritone sub (dominant resolving down a half step to the next chord, e.g. D♭7 → C, B7 → B♭).
  if (isDom && next && mod12(c.chord.rootPc - next.chord.rootPc) === 1) {
    return rnDisplay(c.rn, c.key);
  }
  // Related ii7 before an applied V7/x (e.g. Cm7 → F7 in F major, Fm7 → B♭7 in B♭ major).
  if (next) {
    const rThis: ChordId = { ...c.chord, bassPc: c.chord.rootPc };
    const rNext: ChordId = { ...next.chord, bassPc: next.chord.rootPc };
    if (twoFiveTarget(rThis, rNext)) {
      return rnDisplay(c.rn, c.key);
    }
  }
  return null;
}

/**
 * The chord band at a depth: one entry per region of the harmony. A region keeps what the grader's `harmonyView`
 * wrote (its inversion figure, its spelling in the key) wherever the depth changes nothing; a seventh closed to
 * this learner is written as its triad, an applied or borrowed chord not taught yet keeps its symbol and has no
 * numeral (`chordLensText`).
 */
export function bandChords(
  regions: readonly ChordRegion[],
  colours: readonly (ChordColourView | null)[],
  depth: HarmonyDepth,
): BandChord[] {
  return regions.map((r, i) => {
    const c = colours[i] ?? null;
    if (!c)
      return {
        symbol: r.symbol,
        rn: r.rn,
        reduced: false,
        kind: null,
        arrow: null,
        borrowed: null,
        key: null,
      };
    const t = chordLensText(c, depth);
    const held = !depth.sevenths && c.chord.quality !== triadCore(c.chord).quality;
    let symbol = r.symbol;
    let rn: string | null =
      t.rn === null ? functionalJazzOrBluesRn(c, colours[i + 1] ?? colours[0] ?? null, depth) : r.rn;
    // When a chord was re-keyed by a resolved foreign ii–V–I (e.g. Cm7 – F7 – B♭maj7 in G major) while
    // `harmony.regions` stayed in the single piece key, adopt the re-keyed diatonic numeral so the band
    // prints `ii7 – V7 – Imaj7` consistently instead of mixing `iv7` / `♭VII7` with a diatonic reading.
    if (rn !== null && c.kind === "diatonic" && r.inversion === 0 && c.rn) {
      const localRn = rnDisplay(c.rn, c.key);
      if (localRn && localRn !== rn) rn = localRn;
    }
    let reduced = t.reduced;
    let kind: ChromaticChordKind = c.kind;
    // A diatonic chord read as applied only by its resolution (e.g. G7 → Cmaj7 as V7/III in A minor) still
    // carries its diatonic numeral (VII7) before secondary dominants are taught in U15.L02.
    if (t.rn === null && c.kind === "applied" && !depth.applied) {
      const rootPos: ChordId = { ...c.chord, bassPc: c.chord.rootPc };
      if (chromaticChordKind(rootPos, c.key) === "diatonic") {
        const chordForRn = held ? heldTriad(c) : c.chord;
        rn = rnDisplay(romanText(chordForRn, c.key), c.key);
        reduced = held;
        kind = "diatonic";
      }
    }
    if (held) {
      const triad = heldTriad(c);
      symbol = toLeadSheet(triad);
      if (t.rn !== null) {
        const next = colours[i + 1]?.chord;
        rn = rnDisplay(romanText(triad, c.key, next ? { ...next, bassPc: next.rootPc } : undefined), c.key);
      }
    }
    const applied = kind === "applied" && depth.applied && c.target !== null;
    const lent = BORROWED_KINDS.includes(kind) && depth.borrowed;
    return {
      symbol,
      rn,
      reduced,
      kind,
      arrow: applied
        ? { target: rnDisplay(c.target, c.key) ?? (c.target as string), resolves: c.resolves === true }
        : null,
      borrowed: lent ? borrowedWords(c) : null,
      key: c.key,
    };
  });
}

// --- a chromatic note's label at a depth ---------------------------------------------------------------------

/**
 * A note's label before chromatic solfège is taught: the label the earlier units gave it, without a syllable the
 * learner has not met (♯4 shows as "♯4", not "♯4 fi"). Notes of the key and the raised 6 and 7 of a minor key
 * (la, ti: U10.L06) are untouched.
 */
export function closedLabel(label: PitchLabel | null): PitchLabel | null {
  const d = label?.degree;
  if (!label || !d || d.inKey || !LATE_SYLLABLES.has(d.syllable)) return label;
  return { ...label, degree: { ...d, syllable: "" } };
}

/**
 * Whether a chromatic note under a chord reads raised or lowered once chromatic degrees are taught
 * (`degreeLensText`: G♯ under E7 is ♯5 "si", under A♭ it is ♭6 "le"); `null` when the chord does not decide.
 */
export function chordReading(midi: number, key: KeySpec, chord: ChordId, current: string): 1 | -1 | null {
  const t = degreeLensText(midi, key, { chromatic: true }, { chord });
  if (!t.chromatic || t.degree === current) return null;
  return t.degree.startsWith("♯") ? 1 : t.degree.startsWith("♭") ? -1 : null;
}
