// Piano-roll layout math (ux §3.4 "Piano roll"): the time window zoomed to the content, the pitch rows
// auto-ranged to the events ±2 semitones (at least 13 rows, 10–18 px each), drum lanes for unpitched
// tracks, the bar/beat grid of the meter, note rectangles and hit testing. Pure numbers: the canvas
// component only paints what this returns.
import type { KeySpec, MeterSpec } from "@oak/content-kit";
import type { ViewEvent } from "./model.ts";
import { inKey, rowLabel } from "./music.ts";

export interface RollInputEvent {
  id: string;
  onset: number;
  end: number;
  midi: number | null;
  /** Note name as spelled in the key at this event. */
  pitchName?: string;
  s?: string;
  drum?: string;
  track: string;
}

export interface RollOptions {
  pickup?: boolean;
  width: number;
  meter: MeterSpec;
  key: KeySpec | null;
  /** Pitch rows span several keys. Degrees and scale membership are local to each note. */
  keyChanges?: boolean;
  /** Bars analysed: the window never runs past them. */
  bars: number;
  /** Smallest window, in bars. Default 1. */
  minBars?: number;
  /** Fixed window instead of zoom-to-content: [from cycle, number of bars]. */
  window?: [number, number];
  labels?: "none" | "note" | "degree" | "solfege" | "degree+solfege";
  gutter?: number;
  rulerHeight?: number;
  /** Height the pitch rows aim for. Default 180. */
  pitchHeight?: number;
  /** Maximum total height (px) for pitch rows before compacting row height down to ROW_COMPACT_MIN. */
  maxPitchHeight?: number;
  laneHeight?: number;
  /** Draw the space allotted to a drum hit as well as its onset. */
  drumLengths?: boolean;
  /** Extra events (ghost notes) that widen the pitch range. */
  extra?: readonly RollInputEvent[];
  /**
   * Wave 6: false before chromatic solfège is taught (U15.L01): a row outside the key shows its degree without a
   * chromatic syllable ("♯4", not "♯4 fi"). Default true.
   */
  lateSyllables?: boolean;
}

export interface RollRect {
  id: string;
  kind: "note" | "drum";
  x: number;
  y: number;
  w: number;
  h: number;
  /** Right edge of a visible drum duration, clipped to this page. */
  durationEnd?: number;
}

export interface DegreeCell {
  id: string;
  x: number;
  w: number;
  degree: string;
  syllable?: string;
  bar: number;
  beat: string;
}

/** Keep a single melody on the time axis, or group combined degree and syllable labels by bar
 * when space is tight. Leave other arrangements and overlapping notes on the regular roll. */
export function degreeLine(
  rects: readonly RollRect[],
  byId: ReadonlyMap<string, Pick<ViewEvent, "band" | "track" | "bar" | "beatLabel" | "label">>,
  withSyllables = false,
): { track: string; cells: DegreeCell[]; grouped: boolean } | null {
  const cells: DegreeCell[] = [];
  let track: string | undefined;
  let grouped = false;
  for (const { id, kind, x, w } of rects) {
    if (kind !== "note") continue;
    const e = byId.get(id);
    if (e?.band) continue;
    const degree = e?.label?.degree?.label;
    if (!e || !degree || (track !== undefined && track !== e.track)) return null;
    // At 16px a monospace digit occupies about 10px. Allow the same room for an accidental and a little padding.
    const minWidth = 10 * degree.length + 2;
    const syllable = withSyllables ? e.label?.degree?.syllable : "";
    if (withSyllables) {
      // Narrow views keep the complete roll. Wrap the reading line at bar boundaries
      // rather than squeezing three-letter syllables into a tight beat.
      const syllableMin = syllable ? Math.max(24, syllable.length * 9 + 4) : 24;
      if (w < Math.max(minWidth, syllableMin)) grouped = true;
    } else if (w < minWidth) return null;
    track = e.track;
    cells.push({ id, x, w, degree, bar: e.bar, beat: e.beatLabel, ...(syllable ? { syllable } : {}) });
  }
  cells.sort((a, b) => a.x - b.x);
  for (const [i, cell] of cells.entries()) {
    const previous = cells[i - 1];
    if (previous && cell.x < previous.x + previous.w) return null;
  }
  return track === undefined ? null : { track, cells, grouped };
}

export interface DegreeStack {
  bar: number;
  beat: string;
  notes: { id: string; degree: string; x: number; y: number; w: number }[];
}

/** Place readable text on sparse, simultaneous stacks. Keep the compact canvas
 * labels for mixed parts, short notes and pitches too close to label separately. */
export function chordDegrees(
  rects: readonly RollRect[],
  byId: ReadonlyMap<string, Pick<ViewEvent, "track" | "band" | "bar" | "beatLabel" | "label" | "onset">>,
): { track: string; stacks: DegreeStack[] } | null {
  const groups = new Map<number, DegreeStack>();
  let track: string | undefined;
  for (const rect of rects) {
    if (rect.kind !== "note") continue;
    const e = byId.get(rect.id);
    if (e?.band) continue;
    const degree = e?.label?.degree?.label;
    if (!e || !degree || (track !== undefined && track !== e.track)) return null;
    track = e.track;
    // At 16px each digit or accidental takes about 10px. Keep the attack
    // visible to the left of the label and part of the duration on the right.
    const w = 10 * degree.length + 10;
    if (rect.w < w + 12) return null;
    const group: DegreeStack = groups.get(e.onset) ?? { bar: e.bar, beat: e.beatLabel, notes: [] };
    group.notes.push({ id: rect.id, degree, x: rect.x + 5, y: rect.y + rect.h / 2, w });
    groups.set(e.onset, group);
    if (groups.size > 8) return null;
  }
  const stacks = [...groups].sort(([a], [b]) => a - b).map(([, group]) => group);
  let right = 0;
  for (const { notes } of stacks) {
    notes.sort((a, b) => b.y - a.y);
    const first = notes[0];
    if (!first || notes.length < 2 || first.x < right) return null;
    for (const [i, note] of notes.entries()) {
      const prev = notes[i - 1];
      if (prev && prev.y - note.y < 20) return null;
      right = Math.max(right, note.x + note.w + 2);
    }
  }
  return track === undefined ? null : { track, stacks };
}
export interface RowInfo {
  midi: number;
  y: number;
  label: string;
  inKey: boolean;
  tonic: boolean;
}
export interface LaneInfo {
  sound: string;
  y: number;
}
export interface GridLine {
  x: number;
  kind: "bar" | "group" | "beat" | "sub";
  /** Bar number on bar lines. 0 is the pickup. */
  bar?: number;
  /** Draw the bar number (thinned out when bars are narrow, so the numbers never overlap). */
  label?: boolean;
}

/** Bar-number step (1, 2, 4, 8 …) that leaves at least `minPx` per printed number. */
export function barLabelStep(pxPerBar: number, minPx = 26): number {
  for (let step = 1; step <= 1024; step *= 2) if (pxPerBar * step >= minPx) return step;
  return 1024;
}

/** Grid lines closer than this are dropped (a 64-bar roll would otherwise be a grey wash). */
export const MIN_GRID_PX = 6;

export interface RollLayout {
  width: number;
  height: number;
  gutter: number;
  rulerHeight: number;
  /** Window, in cycles. */
  from: number;
  to: number;
  pxPerCycle: number;
  pitch: { lo: number; hi: number; rowH: number; top: number; rows: RowInfo[] } | null;
  drums: { top: number; laneH: number; lanes: LaneInfo[] } | null;
  grid: GridLine[];
  rects: RollRect[];
}

const MIN_ROWS = 13;
const ROW_MIN = 10;
const ROW_COMPACT_MIN = 7;
const ROW_MAX = 18;
const MIN_LANE_H = 14;
/** Maximum automatic left-gutter width (px) when long drum/sample lane names appear. */
const MAX_DRUM_GUTTER = 68;

/** Conventional top-to-bottom order of drum lanes. */
const DRUM_ORDER = [
  "crash",
  "ride",
  "hatOpen",
  "hatClosed",
  "tom",
  "perc",
  "shaker",
  "clap",
  "rim",
  "snare",
  "kick",
];

export function laneOrder(a: { sound: string; drum?: string }, b: { sound: string; drum?: string }): number {
  const ia = a.drum ? DRUM_ORDER.indexOf(a.drum) : -1;
  const ib = b.drum ? DRUM_ORDER.indexOf(b.drum) : -1;
  const ra = ia < 0 ? DRUM_ORDER.length : ia;
  const rb = ib < 0 ? DRUM_ORDER.length : ib;
  return ra - rb || a.sound.localeCompare(b.sound);
}

/** The window to draw: whole bars around the content, at least `minBars`, inside the analysed bars. */
export function contentWindow(
  events: readonly RollInputEvent[],
  bars: number,
  minBars = 1,
): [number, number] {
  if (events.length === 0) return [0, Math.max(1, Math.min(bars || 1, minBars))];
  let lo = Number.POSITIVE_INFINITY;
  let hi = Number.NEGATIVE_INFINITY;
  for (const e of events) {
    lo = Math.min(lo, e.onset);
    hi = Math.max(hi, e.end);
  }
  let from = Math.max(0, Math.floor(lo + 1e-9));
  let to = Math.max(from + 1, Math.ceil(hi - 1e-9));
  if (bars > 0) to = Math.min(to, Math.max(bars, from + 1));
  if (to - from < minBars) {
    to = from + minBars;
    if (bars > 0 && to > bars) {
      to = Math.max(bars, minBars);
      from = Math.max(0, to - minBars);
    }
  }
  return [from, to];
}

/** Pitch range: events ±2 semitones, widened symmetrically to at least 13 rows. */
export function pitchRange(midis: readonly number[]): { lo: number; hi: number } | null {
  if (midis.length === 0) return null;
  let lo = Math.min(...midis) - 2;
  let hi = Math.max(...midis) + 2;
  while (hi - lo + 1 < MIN_ROWS) {
    if ((hi - lo) % 2 === 0) hi++;
    else lo--;
  }
  return { lo, hi };
}

/** Default maximum vertical pitch area (px) before row heights compact below ROW_MIN. */
export const MAX_PITCH_HEIGHT = 312;

/**
 * Computes the pitch-area height cap for `layoutRoll`, scaling down when a compact target
 * `height` is requested (e.g. target rolls and Roll+Staff "both" view at `height=140`) and
 * reserving vertical room for any drum lanes so combined pitch+drum rolls stay compact.
 */
export function pitchHeightCap(targetHeight?: number, drumLanes = 0, laneHeight = 16): number {
  const compact = targetHeight !== undefined && targetHeight < 180;
  const base = compact ? Math.min(MAX_PITCH_HEIGHT, Math.max(96, targetHeight + 10)) : MAX_PITCH_HEIGHT;
  if (drumLanes <= 0) return base;
  const drumHeight = 6 + drumLanes * Math.max(MIN_LANE_H, laneHeight);
  return Math.max(compact ? 84 : 120, base - drumHeight);
}

export function rowHeight(rows: number, target: number, maxPitchHeight?: number): number {
  const base = Math.max(ROW_MIN, Math.min(ROW_MAX, Math.floor(target / Math.max(1, rows))));
  if (maxPitchHeight !== undefined && rows * base > maxPitchHeight) {
    return Math.max(ROW_COMPACT_MIN, Math.floor(maxPitchHeight / Math.max(1, rows)));
  }
  return base;
}

/**
 * Computes whether a beat-grid ruler count label has enough horizontal space to draw without overlapping
 * the next drawn label in the bar, using the actual distance between neighboring grid lines rather than
 * the bar average (which overestimates spacing on bars with triplets on only some beats).
 */
export function beatGridLabelSlot(
  lines: readonly { at: number; level: "beat" | "sub"; label: string }[],
  index: number,
  pxPerBar: number,
  beats: number,
): { show: boolean; maxWidth: number } {
  const line = lines[index];
  if (!line?.label) return { show: false, maxWidth: 0 };
  const nextAt = index + 1 < lines.length ? (lines[index + 1]?.at ?? 1) : 1;
  const span = Math.max(0, (nextAt - line.at) * pxPerBar);
  const beatSpan = pxPerBar / Math.max(1, beats);
  const canShow = span >= 13 || (line.level === "beat" && beatSpan >= 13);
  if (!canShow) return { show: false, maxWidth: 0 };
  let nextShownAt = 1;
  for (let j = index + 1; j < lines.length; j++) {
    const cand = lines[j];
    if (!cand?.label) continue;
    const candNext = j + 1 < lines.length ? (lines[j + 1]?.at ?? 1) : 1;
    const candSpan = Math.max(0, (candNext - cand.at) * pxPerBar);
    if (candSpan >= 13 || (cand.level === "beat" && beatSpan >= 13)) {
      nextShownAt = cand.at;
      break;
    }
  }
  const avail = Math.max(0, (nextShownAt - line.at) * pxPerBar);
  return { show: true, maxWidth: Math.max(8, avail - 3) };
}

/** Grid lines inside one bar, as fractions of the bar: groups (felt beats), tempo units, subdivisions. */
export function barGrid(meter: MeterSpec): { at: number; kind: "group" | "beat" | "sub" }[] {
  const out = new Map<string, { at: number; kind: "group" | "beat" | "sub" }>();
  const put = (at: number, kind: "group" | "beat" | "sub") => {
    if (at <= 0 || at >= 1) return;
    const k = at.toFixed(9);
    const rank = { group: 0, beat: 1, sub: 2 };
    const prev = out.get(k);
    if (!prev || rank[kind] < rank[prev.kind]) out.set(k, { at, kind });
  };
  const total = meter.grouping.reduce((a, b) => a + b, 0);
  let acc = 0;
  for (const g of meter.grouping) {
    acc += g;
    put(acc / total, "group");
  }
  for (let k = 1; k < meter.unitsPerBar; k++) put(k / meter.unitsPerBar, "beat");
  const subs = meter.den === 8 ? meter.num : meter.unitsPerBar * 2;
  for (let k = 1; k < subs; k++) put(k / subs, "sub");
  return [...out.values()].sort((a, b) => a.at - b.at);
}

/** Default left gutter width (px) for the piano roll's Y-axis labels. */
export function defaultGutter(labels?: RollOptions["labels"]): number {
  return labels === "degree+solfege" ? 60 : 44;
}

export function layoutRoll(events: readonly RollInputEvent[], opts: RollOptions): RollLayout {
  const unpitched = events.filter((e) => e.midi === null);
  let drumGutter = 0;
  if (opts.gutter === undefined && unpitched.length > 0) {
    let maxLen = 0;
    for (const e of unpitched) maxLen = Math.max(maxLen, (e.s ?? e.track).length);
    if (maxLen > 0) {
      drumGutter = Math.min(MAX_DRUM_GUTTER, Math.ceil(maxLen * 6.5) + GUTTER_LEFT_PAD + GUTTER_RIGHT_PAD);
    }
  }
  const gutter = opts.gutter ?? Math.max(defaultGutter(opts.labels), drumGutter);
  const rulerHeight = opts.rulerHeight ?? 18;
  const laneH = Math.max(MIN_LANE_H, opts.laneHeight ?? 16);
  const [from, to] = opts.window
    ? [opts.window[0], opts.window[0] + opts.window[1]]
    : contentWindow(events, opts.bars, opts.minBars ?? 1);
  const plotW = Math.max(1, opts.width - gutter);
  const pxPerCycle = plotW / Math.max(1e-9, to - from);
  const x = (c: number) => gutter + (c - from) * pxPerCycle;

  const pitched = events.filter((e) => e.midi !== null);
  const all = [...pitched, ...(opts.extra ?? []).filter((e) => e.midi !== null)];
  const range = pitchRange(all.map((e) => Math.round(e.midi as number)));
  let y = rulerHeight;
  let pitch: RollLayout["pitch"] = null;
  if (range) {
    const rows = range.hi - range.lo + 1;
    const rowH = rowHeight(rows, opts.pitchHeight ?? 180, opts.maxPitchHeight);
    const rowInfo: RowInfo[] = [];
    const key = opts.keyChanges ? null : opts.key;
    const labels = opts.labels ?? (key ? "degree" : "note");
    // Keep the passage's spelling where it is unambiguous. For a row shared by
    // enharmonic spellings, use the same neutral name as the unkeyed keyboard.
    const names = new Map<number, string | null>();
    if (opts.keyChanges && labels !== "none")
      for (const e of pitched) {
        if (!e.pitchName || e.midi === null || e.onset >= to || e.end <= from) continue;
        const m = Math.round(e.midi);
        const previous = names.get(m);
        names.set(m, previous === undefined || previous === e.pitchName ? e.pitchName : null);
      }
    for (let m = range.hi; m >= range.lo; m--) {
      rowInfo.push({
        midi: m,
        y: y + (range.hi - m) * rowH,
        label: names.get(m) ?? rowLabel(m, key, labels, opts.lateSyllables ?? true),
        inKey: key ? inKey(m, key) : true,
        tonic: key ? rowLabel(m, key, "degree") === "1" : false,
      });
    }
    pitch = { lo: range.lo, hi: range.hi, rowH, top: y, rows: rowInfo };
    y += rows * rowH;
  }

  let drums: RollLayout["drums"] = null;
  if (unpitched.length > 0) {
    const seen = new Map<string, { sound: string; drum?: string }>();
    for (const e of unpitched) {
      const sound = e.s ?? e.track;
      if (!seen.has(sound)) seen.set(sound, e.drum === undefined ? { sound } : { sound, drum: e.drum });
    }
    const ordered = [...seen.values()].sort(laneOrder);
    const top = y + (pitch ? 6 : 0);
    drums = { top, laneH, lanes: ordered.map((l, i) => ({ sound: l.sound, y: top + i * laneH })) };
    y = top + ordered.length * laneH;
  }
  const height = Math.max(y, rulerHeight + 4 * ROW_MIN) + 6;

  const grid: GridLine[] = [];
  const fullGrid = barGrid(opts.meter);
  // Keep a kind of line only if the lines of that kind and coarser are at least MIN_GRID_PX apart.
  const spacing = (kinds: readonly GridLine["kind"][]) =>
    pxPerCycle / (fullGrid.filter((g) => kinds.includes(g.kind)).length + 1);
  const keep = new Set<GridLine["kind"]>(["bar"]);
  if (spacing(["group"]) >= MIN_GRID_PX) keep.add("group");
  if (keep.has("group") && spacing(["group", "beat"]) >= MIN_GRID_PX) keep.add("beat");
  if (keep.has("beat") && spacing(["group", "beat", "sub"]) >= MIN_GRID_PX) keep.add("sub");
  const inBar = fullGrid.filter((g) => keep.has(g.kind));
  const step = barLabelStep(pxPerCycle);
  for (let b = Math.floor(from); b <= Math.ceil(to); b++) {
    if (b >= from - 1e-9 && b <= to + 1e-9)
      grid.push({ x: x(b), kind: "bar", bar: b + (opts.pickup ? 0 : 1), label: b % step === 0 });
    for (const g of inBar) {
      const c = b + g.at;
      if (c > from && c < to) grid.push({ x: x(c), kind: g.kind });
    }
  }

  const rects: RollRect[] = [];
  const laneY = new Map(drums?.lanes.map((l) => [l.sound, l.y] as const) ?? []);
  for (const e of events) {
    if (e.end <= from || e.onset >= to) continue;
    if (e.midi !== null && e.end <= e.onset) continue;
    const x0 = x(Math.max(from, e.onset));
    const x1 = x(Math.min(to, e.end));
    if (e.midi !== null && pitch) {
      const m = Math.round(e.midi);
      rects.push({
        id: e.id,
        kind: "note",
        x: x0,
        y: pitch.top + (pitch.hi - m) * pitch.rowH + 1,
        w: Math.max(2, x1 - x0 - 1),
        h: pitch.rowH - 2,
      });
    } else if (e.midi === null && drums) {
      const ly = laneY.get(e.s ?? e.track) ?? drums.top;
      const size = Math.min(drums.laneH - 2, 12);
      rects.push({
        id: e.id,
        kind: "drum",
        x: x0 - size / 2 + 1,
        y: ly + (drums.laneH - size) / 2,
        w: size,
        h: size,
        ...(opts.drumLengths ? { durationEnd: x1 } : {}),
      });
    }
  }

  return { width: opts.width, height, gutter, rulerHeight, from, to, pxPerCycle, pitch, drums, grid, rects };
}

/** Cycle under an x position. */
export function cycleAtX(layout: RollLayout, px: number): number {
  return layout.from + (px - layout.gutter) / layout.pxPerCycle;
}
/** x position of a cycle (the playhead). */
export function xOfCycle(layout: RollLayout, cycle: number): number {
  return layout.gutter + (cycle - layout.from) * layout.pxPerCycle;
}

/** The rectangle under a point; drum diamonds get a few pixels of slack. Topmost (last drawn) wins. */
export function hitTest(
  layout: RollLayout,
  px: number,
  py: number,
  stacks?: readonly DegreeStack[],
): string | null {
  // The text uses an 18px line even on an 8px note. Its full visible
  // rectangle belongs to that note for hover, selection and audition.
  if (stacks) {
    for (const { notes } of stacks) {
      for (const note of notes)
        if (px >= note.x && px <= note.x + note.w && Math.abs(py - note.y) <= 9) return note.id;
    }
  }
  for (let i = layout.rects.length - 1; i >= 0; i--) {
    const r = layout.rects[i] as RollRect;
    const slack = r.kind === "drum" ? 3 : 0;
    if (px >= r.x - slack && px <= r.x + r.w + slack && py >= r.y - slack && py <= r.y + r.h + slack)
      return r.id;
    if (r.durationEnd !== undefined && px >= r.x && px < r.durationEnd && py >= r.y && py <= r.y + r.h)
      return r.id;
  }
  return null;
}

export interface LabelBox {
  x: number;
  y: number;
  right: number;
  bottom: number;
}

/**
 * Picks text for a label sitting above a thin/narrow note on the piano roll without colliding
 * with previously placed above-note labels or other note rectangles. When a combined
 * `degree syllable` label does not fit, falls back to the degree alone; skips if still blocked.
 */
export function placeAboveNoteLabel(
  label: string,
  rect: RollRect,
  measure: (text: string) => number,
  placed: readonly LabelBox[],
  rects: readonly RollRect[],
  rulerHeight: number,
): { text: string; box: LabelBox } | null {
  if (!label || rect.y - rulerHeight < 9) return null;
  const candidates = label.includes(" ") ? [label, label.split(" ")[0] as string] : [label];
  for (const text of candidates) {
    if (!text) continue;
    const tw = measure(text);
    const box: LabelBox = {
      x: rect.x + 1,
      y: rect.y - 10,
      right: rect.x + 1 + tw,
      bottom: rect.y - 0.5,
    };
    const hitsLabel = placed.some(
      (p) => box.x < p.right + 2 && box.right + 2 > p.x && box.y < p.bottom && box.bottom > p.y,
    );
    if (hitsLabel) continue;
    const hitsNote = rects.some(
      (o) =>
        o.id !== rect.id && box.x < o.x + o.w && box.right > o.x && box.y < o.y + o.h && box.bottom > o.y,
    );
    if (hitsNote) continue;
    return { text, box };
  }
  return null;
}

export interface FallbackNoteLabel {
  text: string;
  x: number;
  y: number;
  inside: boolean;
  box: LabelBox;
}

/**
 * Fallback placement when an above-note label is blocked (for example by an adjacent semitone note bar above).
 * Draws cleanly inside the bar when wide/tall enough, else in the right or left margin without colliding with
 * other note rects or previously placed labels.
 */
export function placeFallbackNoteLabel(
  label: string,
  rect: RollRect,
  measure: (text: string) => number,
  placed: readonly LabelBox[],
  rects: readonly RollRect[],
  gutter: number,
  width: number,
  reserveRight = 0,
): FallbackNoteLabel | null {
  if (!label) return null;
  const text = label.includes(" ") ? (label.split(" ")[0] as string) : label;
  if (!text) return null;
  const tw = measure(text);
  if (rect.w - reserveRight >= tw + 4 && rect.h >= 8) {
    const box: LabelBox = {
      x: rect.x + 2,
      y: rect.y,
      right: rect.x + 2 + tw,
      bottom: rect.y + rect.h,
    };
    return { text, x: rect.x + 3, y: rect.y + rect.h / 2 + 0.5, inside: true, box };
  }
  const midY = rect.y + rect.h / 2;
  for (const x of [rect.x + rect.w + 3, rect.x - tw - 3]) {
    if (x < gutter + 1 || x + tw > width - 1) continue;
    const box: LabelBox = { x, y: midY - 5, right: x + tw, bottom: midY + 5 };
    const hitsLabel = placed.some(
      (p) => box.x < p.right + 2 && box.right + 2 > p.x && box.y < p.bottom && box.bottom > p.y,
    );
    if (hitsLabel) continue;
    const hitsNote = rects.some(
      (o) =>
        o.id !== rect.id && box.x < o.x + o.w && box.right > o.x && box.y < o.y + o.h && box.bottom > o.y,
    );
    if (hitsNote) continue;
    return { text, x, y: midY + 0.5, inside: false, box };
  }
  return null;
}

function overlapsLabel(box: LabelBox, placed: readonly LabelBox[], padX = 2): boolean {
  return placed.some(
    (p) => box.x < p.right + padX && box.right + padX > p.x && box.y < p.bottom && box.bottom > p.y,
  );
}

function overlapsRect(box: LabelBox, rects: readonly RollRect[], skipId?: string): boolean {
  return rects.some(
    (o) => o.id !== skipId && box.x < o.x + o.w && box.right > o.x && box.y < o.y + o.h && box.bottom > o.y,
  );
}

/**
 * Places a tension badge above a note without overflowing past its bar boundary or colliding with
 * previously placed labels/badges or other note bars.
 * Shortens "avoid 11" → "av 11" → "!11" when the full label is wider than the bar or blocked.
 */
export function placeTensionBadge(
  rect: Pick<RollRect, "x" | "w"> & Partial<Pick<RollRect, "id" | "y" | "h">>,
  tag: string,
  avoid: boolean,
  measure: (text: string) => number,
  barLeft: number,
  barRight: number,
  placed: readonly LabelBox[] = [],
  rects: readonly RollRect[] = [],
  rulerHeight = 18,
): { text: string; x: number; y: number; w: number; box: LabelBox } | null {
  const barW = barRight - barLeft;
  if (barW < 10) return null;
  const baseBottom = rect.y !== undefined ? rect.y - 3 : 0;
  const candidates = avoid ? [`avoid ${tag}`, `av ${tag}`, `!${tag}`] : [tag];
  const tiers =
    rect.y !== undefined && baseBottom - 21 >= rulerHeight ? [baseBottom, baseBottom - 11] : [baseBottom];
  for (const cand of candidates) {
    const w = measure(cand) + 4;
    if (w > barW) continue;
    const preferred = rect.w >= w + 24 ? rect.x + rect.w - w : rect.x;
    const clampX = (raw: number) => Math.max(barLeft, Math.min(raw, barRight - w));
    const isTethered = (x: number) => x <= rect.x + rect.w + 1e-6 && x + w >= rect.x - 1e-6;
    const tryTier = (bottom: number, xTries: number[]) => {
      const top = bottom - 10;
      if (rect.y !== undefined && top < rulerHeight) return null;
      const tried = new Set<number>();
      for (const x of xTries) {
        const rx = Math.round(x * 10) / 10;
        if (tried.has(rx) || x < barLeft - 1e-6 || x + w > barRight + 1e-6) continue;
        tried.add(rx);
        const box: LabelBox = { x: x - 1, y: top, right: x - 1 + w, bottom };
        if (overlapsLabel(box, placed, 1)) continue;
        if (overlapsRect(box, rects, rect.id)) continue;
        return { text: cand, x, y: bottom, w, box };
      }
      return null;
    };
    // Pass 1: Note-anchored positions across ALL vertical tiers first (stack above existing badges before sliding).
    for (const bottom of tiers) {
      const hit = tryTier(bottom, [clampX(preferred), clampX(rect.x + rect.w - w), clampX(rect.x)]);
      if (hit) return hit;
    }
    // Pass 2: Tethered horizontal slides across vertical tiers (must still horizontally overlap `rect`).
    for (const bottom of tiers) {
      const top = bottom - 10;
      if (rect.y !== undefined && top < rulerHeight) continue;
      const slides: number[] = [];
      for (const p of placed) {
        if (top < p.bottom && bottom > p.y) {
          const after = p.right + 3;
          if (after + w <= barRight + 1e-6 && isTethered(after)) slides.push(after);
          const before = p.x - w - 2;
          if (before >= barLeft - 1e-6 && isTethered(before)) slides.push(before);
        }
      }
      const hit = tryTier(bottom, slides);
      if (hit) return hit;
    }
  }
  return null;
}

/**
 * Shared collision-aware placement for small above-note tag badges (chord-tone, blue-note, mode-tone).
 * Avoids colliding with previously placed note labels/badges and other note rectangles.
 */
export function placeTagBadge(
  rect: RollRect,
  text: string,
  measure: (s: string) => number,
  placed: readonly LabelBox[],
  rects: readonly RollRect[],
  rulerHeight: number,
  gutter: number,
  width: number,
): { x: number; y: number; w: number; box: LabelBox } | null {
  if (!text) return null;
  const tw = measure(text);
  const w = tw + 2;
  const minX = gutter + 1;
  const maxX = width - 1 - tw;
  if (maxX < minX) return null;
  const clampX = (raw: number) => Math.max(minX, Math.min(raw, maxX));
  const isTethered = (x: number) => x <= rect.x + rect.w + 1e-6 && x + w >= rect.x - 1e-6;
  const tiers: number[] = [];
  if (rect.y - rulerHeight >= 11) tiers.push(rect.y - 3);
  if (rect.y - rulerHeight >= 22) tiers.push(rect.y - 14);
  const tryTier = (bottom: number, xTries: number[]) => {
    const top = bottom - 10;
    const tried = new Set<number>();
    for (const x of xTries) {
      const rx = Math.round(x * 10) / 10;
      if (tried.has(rx)) continue;
      tried.add(rx);
      const box: LabelBox = { x: x - 1, y: top, right: x - 1 + w, bottom: bottom + 1 };
      if (overlapsLabel(box, placed, 1)) continue;
      if (overlapsRect(box, rects, rect.id)) continue;
      return { x, y: bottom, w, box };
    }
    return null;
  };
  // Pass 1: Note-anchored positions across ALL vertical tiers first.
  for (const bottom of tiers) {
    const hit = tryTier(bottom, [clampX(rect.x), clampX(rect.x + rect.w - tw)]);
    if (hit) return hit;
  }
  // Pass 2: Tethered horizontal slides across vertical tiers (must still horizontally overlap `rect`).
  for (const bottom of tiers) {
    const top = bottom - 10;
    const slides: number[] = [];
    for (const p of placed) {
      if (top < p.bottom && bottom > p.y) {
        const after = p.right + 3;
        if (after <= maxX && isTethered(after)) slides.push(after);
        const before = p.x - tw - 3;
        if (before >= minX && isTethered(before)) slides.push(before);
      }
    }
    const hit = tryTier(bottom, slides);
    if (hit) return hit;
  }
  return null;
}

/**
 * Places a bass-role pill (R, 5, 8, 3, 7, →) without clamping upward onto its own note rect or colliding with
 * placed labels or other notes: tries below the note first (when within `pitchBottom`), then on the right edge
 * inside wide notes (`rect.w >= w + 18 + guideReserve`), then above or beside the note.
 */
export function placeBassRolePill(
  rect: RollRect,
  w: number,
  pitchBottom: number,
  placed: readonly LabelBox[],
  rects: readonly RollRect[],
  rulerHeight: number,
  gutter: number,
  width: number,
  guideReserve = 0,
): { x: number; y: number; h: number; inside: boolean; box: LabelBox } | null {
  const minX = gutter + 1;
  const maxX = width - 1 - w;
  if (maxX < minX) return null;
  const clampX = (raw: number) => Math.max(minX, Math.min(raw, maxX));
  const pillH = 12;

  // 1. Below the note (preferred when it stays cleanly inside the pitch area).
  if (rect.y + rect.h + 13 <= pitchBottom) {
    const y = rect.y + rect.h + 7;
    const x = clampX(rect.x);
    const box: LabelBox = { x, y: y - pillH / 2, right: x + w, bottom: y + pillH / 2 };
    if (!overlapsLabel(box, placed, 1) && !overlapsRect(box, rects)) {
      return { x, y, h: pillH, inside: false, box };
    }
  }

  // 2. Inside the right edge of a wide note (leaving >= 18px on the left for the note's own degree label).
  if (rect.w >= w + 18 + guideReserve) {
    const insideH = Math.min(pillH, Math.max(8, rect.h));
    const y = rect.y + rect.h / 2;
    const x = rect.x + rect.w - w - 2 - guideReserve;
    const box: LabelBox = { x, y: y - insideH / 2, right: x + w, bottom: y + insideH / 2 };
    if (x >= minX && x <= maxX && !overlapsLabel(box, placed, 1) && !overlapsRect(box, rects, rect.id)) {
      return { x, y, h: insideH, inside: true, box };
    }
  }

  // 3. Above the note (preferring right-aligned so it stays clear of left-aligned degree labels).
  if (rect.y - 13 >= rulerHeight) {
    const y = rect.y - 7;
    for (const rawX of [rect.x + rect.w - w, rect.x]) {
      const x = clampX(rawX);
      const box: LabelBox = { x, y: y - pillH / 2, right: x + w, bottom: y + pillH / 2 };
      if (!overlapsLabel(box, placed, 1) && !overlapsRect(box, rects)) {
        return { x, y, h: pillH, inside: false, box };
      }
    }
  }

  // 4. Beside the note (right, then left) within the pitch area.
  const midY = rect.y + rect.h / 2;
  if (midY - pillH / 2 >= rulerHeight && midY + pillH / 2 <= pitchBottom) {
    for (const x of [rect.x + rect.w + 2, rect.x - w - 2]) {
      if (x < minX || x > maxX) continue;
      const box: LabelBox = { x, y: midY - pillH / 2, right: x + w, bottom: midY + pillH / 2 };
      if (!overlapsLabel(box, placed, 1) && !overlapsRect(box, rects)) {
        return { x, y: midY, h: pillH, inside: false, box };
      }
    }
  }

  return null;
}

/** Picks the longest dictionary-voicing label that fits inside a bar width ("dictionary voicing" → "auto voicing"), or "" if neither fits. */
export function voicingBadgeText(label: string, barWidth: number, measure: (text: string) => number): string {
  if (label !== "dictionary voicing") return label;
  for (const cand of ["dictionary voicing", "auto voicing"]) {
    if (measure(cand) + 4 <= barWidth) return cand;
  }
  return "";
}

/**
 * Places a chord voicing label above its top note without colliding with note bars or already-placed
 * above-note labels (e.g. "dictionary voicing" must never cover the top note's own "C5" label), and
 * keeps the label inside its bar bounds (`[minLeft, maxRight]`).
 */
export function placeVoicingLabel(
  x: number,
  textWidth: number,
  yRow: number,
  isDict: boolean,
  rulerHeight: number,
  rollWidth: number,
  rects: readonly RollRect[],
  placedLabels: readonly LabelBox[],
  maxRight = rollWidth,
  minLeft = 0,
): { x: number; y: number } | null {
  const limit = Math.min(rollWidth, maxRight);
  const overlapsRect = (lx: number, topY: number) =>
    rects.some((o) => o.x < lx + textWidth + 4 && o.x + o.w > lx && o.y < topY + 2 && o.y + o.h > topY - 11);
  const overlappingLabels = (lx: number, topY: number) =>
    placedLabels.filter(
      (b) => b.x < lx + textWidth + 4 && b.right + 2 > lx && b.y < topY && b.bottom > topY - 10,
    );
  const fitsBounds = (lx: number) => lx >= minLeft && lx + textWidth + 4 <= limit;
  const tryX = (baseX: number, topY: number): number | null => {
    const lx = Math.max(minLeft, Math.min(baseX, limit - textWidth - 4));
    if (fitsBounds(lx) && !overlapsRect(lx, topY) && overlappingLabels(lx, topY).length === 0) return lx;
    return null;
  };
  const lifted = yRow - 10;
  if (lifted - rulerHeight >= 10) {
    const lx = tryX(x, lifted);
    if (lx !== null) return { x: lx, y: lifted };
  }
  if (yRow - rulerHeight < 10) return null;
  const hitLabels = overlappingLabels(x, yRow);
  if (hitLabels.length > 0) {
    const shiftedX = Math.max(...hitLabels.map((b) => b.right)) + 6;
    if (
      fitsBounds(shiftedX) &&
      !overlapsRect(shiftedX, yRow) &&
      overlappingLabels(shiftedX, yRow).length === 0
    ) {
      return { x: shiftedX, y: yRow };
    }
    return null;
  }
  const directX = tryX(x, yRow);
  if (directX !== null) return { x: directX, y: yRow };
  if (isDict || !fitsBounds(x)) return null;
  return { x, y: yRow };
}

/**
 * Computes the initial vertical scroll position for an overflowing piano roll so the focused/editable
 * track (pitched or drum) — or the highest non-bass pitched track when no focus track is given —
 * sits centered in the visible viewport.
 */
export function rollFocusScrollTop(
  layout: RollLayout,
  events: readonly { track: string; midi: number | null; band?: boolean; s?: string | null }[],
  clientHeight: number,
  scrollHeight: number,
  canvasOffsetTop = 0,
  focusTrack?: string | null,
  stickyHeadHeight = 0,
): number | null {
  if ((!layout.pitch && !layout.drums) || scrollHeight <= clientHeight + 1) return null;
  const head = Math.max(0, Math.min(stickyHeadHeight, clientHeight));
  const visibleH = clientHeight - head;
  const maxScroll = scrollHeight - clientHeight;
  const scrollForBand = (topY: number, botY: number): number => {
    const bandMid = (topY + botY) / 2;
    let target = Math.round(bandMid - head - visibleH / 2);
    // When the focused band fits inside the unobscured viewport, nudge so neither edge is clipped.
    if (botY - topY <= visibleH) {
      if (botY > target + clientHeight) target = Math.ceil(botY - clientHeight);
      if (topY < target + head) target = Math.floor(topY - head);
    }
    return Math.max(0, Math.min(maxScroll, target));
  };
  const pitched = events.filter((e) => e.midi !== null && !e.band);
  if (focusTrack) {
    const focusedPitched = pitched.filter((e) => e.track === focusTrack);
    if (focusedPitched.length === 0 && layout.drums) {
      const focusedDrums = events.filter((e) => e.track === focusTrack && e.midi === null && !e.band);
      if (focusedDrums.length > 0) {
        const sounds = new Set(focusedDrums.map((e) => e.s).filter((s): s is string => Boolean(s)));
        const matched =
          sounds.size > 0 ? layout.drums.lanes.filter((l) => sounds.has(l.sound)) : layout.drums.lanes;
        const lanes = matched.length > 0 ? matched : layout.drums.lanes;
        const topY =
          canvasOffsetTop + (lanes.length > 0 ? Math.min(...lanes.map((l) => l.y)) : layout.drums.top);
        const botY =
          canvasOffsetTop +
          (lanes.length > 0
            ? Math.max(...lanes.map((l) => l.y)) + layout.drums.laneH
            : layout.drums.top + layout.drums.lanes.length * layout.drums.laneH);
        return scrollForBand(topY, botY);
      }
    }
  }
  if (!layout.pitch || pitched.length === 0) return null;
  let midis: number[] = [];
  if (focusTrack) {
    midis = pitched.filter((e) => e.track === focusTrack).map((e) => Math.round(e.midi as number));
  }
  if (midis.length === 0) {
    const byTrack = new Map<string, number[]>();
    for (const e of pitched) {
      const m = Math.round(e.midi as number);
      const list = byTrack.get(e.track);
      if (list) list.push(m);
      else byTrack.set(e.track, [m]);
    }
    if (byTrack.size > 1) {
      const nonBass = [...byTrack.entries()].filter(([name]) => !/^bass\b|\bbass$/i.test(name));
      const pool = nonBass.length > 0 ? nonBass : [...byTrack.entries()];
      let highest: number[] | null = null;
      let highestMax = Number.NEGATIVE_INFINITY;
      for (const [, list] of pool) {
        const max = Math.max(...list);
        if (max > highestMax) {
          highestMax = max;
          highest = list;
        }
      }
      if (highest) midis = highest;
    }
    if (midis.length === 0) midis = pitched.map((e) => Math.round(e.midi as number));
  }
  const topY =
    canvasOffsetTop + layout.pitch.top + (layout.pitch.hi - Math.max(...midis)) * layout.pitch.rowH;
  const botY =
    canvasOffsetTop + layout.pitch.top + (layout.pitch.hi - Math.min(...midis) + 1) * layout.pitch.rowH;
  return scrollForBand(topY, botY);
}

/** Playhead position inside the window for an ever-growing clock: wraps by the analysed bars. */
export function playheadCycle(audibleCycle: number, bars: number): number {
  if (bars <= 0 || !Number.isFinite(audibleCycle) || audibleCycle < 0) return 0;
  return ((audibleCycle % bars) + bars) % bars;
}

/** Default page length of a following roll: longer loops are shown this many bars at a time. */
export const FOLLOW_PAGE_BARS = 16;

/** Minimum chord-band cell width (px) targeted when paging dense half-bar progressions. */
export const MIN_CHORD_CELL_PX = 48;

/**
 * Computes the piano roll's page length (`followBars`) from the plot width and peak chord density across
 * the whole piece (not only its opening bars). Pieces with at most one chord per bar keep `maxPage` (16);
 * pieces with dense half-bar (or faster) changes anywhere choose the largest musical page size (16, 8, 4, 2)
 * that leaves at least `MIN_CHORD_CELL_PX` per chord cell.
 */
export function followBarsFor(
  regions: readonly { from: number; to: number }[] | null | undefined,
  totalBars: number,
  plotWidth: number,
  maxPage = FOLLOW_PAGE_BARS,
): number {
  if (!regions || regions.length === 0 || totalBars <= 4) return maxPage;
  const perBar = new Map<number, number>();
  let peakPerBar = 1;
  for (const r of regions) {
    const bar = Math.floor(r.from + 1e-9);
    const count = (perBar.get(bar) ?? 0) + 1;
    perBar.set(bar, count);
    if (count > peakPerBar) peakPerBar = count;
  }
  if (peakPerBar < 2) return maxPage;
  const maxBars = Math.floor(Math.max(120, plotWidth) / (MIN_CHORD_CELL_PX * peakPerBar));
  for (const size of [16, 8, 4, 2] as const) {
    if (size <= maxPage && size <= maxBars) return size;
  }
  return Math.min(maxPage, 4);
}

/**
 * The window of a roll that follows the playhead on a long loop (a page of `pageBars` bars instead of the
 * whole loop squeezed into the panel). `content` is the zoom-to-content window `[from, to)`; returns null
 * when it already fits. Pages turn at whole pages so the notes never slide: while playing, the page holds the
 * playhead; while stopped, the page the learner chose (clamped). Every page has the same width, so the last
 * one starts early enough to end at `to`.
 */
export function followWindow(
  content: [number, number],
  pageBars: number,
  at: { playhead: number | null; page: number },
): { window: [number, number]; page: number; pages: number } | null {
  const [from, to] = content;
  const size = Math.max(1, Math.floor(pageBars));
  if (to - from <= size) return null;
  const pages = Math.ceil((to - from) / size);
  const page =
    at.playhead !== null && Number.isFinite(at.playhead)
      ? Math.max(0, Math.min(pages - 1, Math.floor((at.playhead - from + 1e-9) / size)))
      : Math.max(0, Math.min(pages - 1, Math.floor(at.page)));
  const start = Math.min(from + page * size, to - size);
  return { window: [start, size], page, pages };
}

/**
 * Wave 7, the microtiming view: where a note's "+48 ms" label goes (its left edge and vertical middle), or null when
 * there is no free room near the note. Tried in order: on the note's own row before where it should have started
 * (or the note, whichever is earlier), after the later of the two, then just under the note. A place is free when it
 * crosses no note and no note's label (degree labels stand just above their notes) and stays inside the plot.
 */
export function microLabelAt(
  rects: readonly RollRect[],
  r: RollRect,
  gridX: number,
  textW: number,
  gutter: number,
  width: number,
  bounds?: { top?: number; bottom?: number; placed?: readonly LabelBox[] },
): { x: number; y: number } | null {
  const PAD = 4;
  const mid = r.y + r.h / 2;
  const tries = [
    { x: Math.min(gridX, r.x) - PAD - textW, y: mid },
    { x: Math.max(gridX, r.x + r.w) + PAD, y: mid },
    { x: Math.min(gridX, r.x), y: r.y + r.h + 7 },
  ];
  const hits = (x0: number, y0: number, x1: number, y1: number, o: RollRect): boolean => {
    const note = o.x < x1 && o.x + o.w > x0 && o.y < y1 && o.y + o.h > y0;
    const label = o.kind === "note" && o.x < x1 && o.x + Math.max(o.w, 24) > x0 && o.y - 10 < y1 && o.y > y0;
    return note || label;
  };
  const top = bounds?.top;
  const bottom = bounds?.bottom;
  const placed = bounds?.placed;
  for (const t of tries) {
    const [x0, x1, y0, y1] = [t.x - 2, t.x + textW + 2, t.y - 6, t.y + 6];
    if (x0 < gutter + 1 || x1 > width - 1) continue;
    if (top !== undefined && y0 < top) continue;
    if (bottom !== undefined && y1 > bottom) continue;
    if (placed?.some((b) => x0 < b.right && x1 > b.x && y0 < b.bottom && y1 > b.y)) continue;
    if (rects.some((o) => o !== r && hits(x0, y0, x1, y1, o))) continue;
    return t;
  }
  return null;
}

/** Padding inside the piano roll's left gutter so row/drum labels stay clear of the bar 1 axis line. */
export const GUTTER_LEFT_PAD = 9;
export const GUTTER_RIGHT_PAD = 6;
/** Minimum left-sidebearing reserve (px) for leading Unicode accidentals whose fallback font can under-report actualBoundingBoxLeft on macOS. */
const LEADING_ACCIDENTAL_OVERHANG = 4;

/**
 * Fits a gutter label into `maxWidth` px by truncating cleanly with an ellipsis instead of
 * overflowing or compressing against the bar 1 vertical grid axis line.
 */
export function fitGutterLabel(text: string, maxWidth: number, measure: (s: string) => number): string {
  if (maxWidth <= 0 || text === "" || measure(text) <= maxWidth) return text;
  const ellipsis = "…";
  if (measure(ellipsis) > maxWidth) return "";
  let lo = 0;
  let hi = text.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (measure(text.slice(0, mid) + ellipsis) <= maxWidth) lo = mid;
    else hi = mid - 1;
  }
  return lo > 0 ? text.slice(0, lo) + ellipsis : ellipsis;
}

export interface GutterTextMetrics {
  width: number;
  /** Pixels a leading glyph inks to the left of the draw origin (`Math.max(0, actualBoundingBoxLeft)`). */
  leftOverhang?: number;
}

export interface GutterLabelPlacement {
  text: string;
  x: number;
  maxWidth: number;
  /** Leftmost inked x coordinate (guaranteed >= GUTTER_LEFT_PAD). */
  inkLeft: number;
  /** Rightmost inked x coordinate (guaranteed <= gutter - GUTTER_RIGHT_PAD). */
  inkRight: number;
}

/**
 * Computes a safe left-gutter draw position and fitted label so no leading accidental (`♯` / `♭`)
 * can clip at the left edge (`x < GUTTER_LEFT_PAD`) and no label overflows into the bar 1 axis line.
 */
export function placeGutterLabel(
  raw: string,
  gutter: number,
  measure: (s: string) => GutterTextMetrics,
): GutterLabelPlacement | null {
  if (!raw) return null;
  const overhangOf = (s: string, measured?: number) =>
    Math.max(Math.ceil(measured ?? 0), /^[♭♯]/.test(s) ? LEADING_ACCIDENTAL_OVERHANG : 0);
  const initialOverhang = overhangOf(raw, measure(raw).leftOverhang);
  const initialX = GUTTER_LEFT_PAD + initialOverhang;
  const maxWidth = Math.max(8, gutter - initialX - GUTTER_RIGHT_PAD);
  const text = fitGutterLabel(raw, maxWidth, (s) => measure(s).width);
  if (!text) return null;
  const m = measure(text);
  const leftOverhang = overhangOf(text, m.leftOverhang);
  const x = GUTTER_LEFT_PAD + leftOverhang;
  const availWidth = Math.max(8, gutter - x - GUTTER_RIGHT_PAD);
  return {
    text,
    x,
    maxWidth: availWidth,
    inkLeft: x - leftOverhang,
    inkRight: x + Math.min(m.width, availWidth),
  };
}

/** Minimum vertical center-to-center spacing (px) between drawn pitch-gutter labels so semitones never collide. */
export const MIN_GUTTER_LABEL_PX = 12;

const BLACK_PC = new Set([1, 3, 6, 8, 10]);

/**
 * Picks which pitch rows draw a left-gutter label without vertical overlap.
 * When `rowH >= minGap`, every labelled row is shown (narrow-span rolls are unchanged).
 * On wide spans (`rowH < minGap`, e.g. 3-octave rolls), selects rows greedily by priority
 * (tonic → octave C → in-key / natural notes → chromatic) while enforcing `|cy_a - cy_b| >= minGap`.
 */
export function visiblePitchGutterRows(
  rows: readonly RowInfo[],
  rowH: number,
  hasKey: boolean,
  minGap = MIN_GUTTER_LABEL_PX,
): Set<number> {
  const out = new Set<number>();
  if (rowH >= minGap) {
    for (let i = 0; i < rows.length; i++) {
      if (rows[i]?.label) out.add(i);
    }
    return out;
  }
  const candidates: { idx: number; cy: number; priority: number }[] = [];
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    if (!row?.label) continue;
    const pc = ((row.midi % 12) + 12) % 12;
    const priority = row.tonic ? 3 : pc === 0 ? 2 : (hasKey ? row.inKey : !BLACK_PC.has(pc)) ? 1 : 0;
    candidates.push({ idx: i, cy: row.y + rowH / 2, priority });
  }
  candidates.sort((a, b) => b.priority - a.priority || a.idx - b.idx);
  const pickedYs: number[] = [];
  for (const c of candidates) {
    if (pickedYs.every((y) => Math.abs(c.cy - y) >= minGap - 1e-6)) {
      pickedYs.push(c.cy);
      out.add(c.idx);
    }
  }
  return out;
}
