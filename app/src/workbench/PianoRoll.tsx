// The piano roll (ux §3.4, architecture §2.2): an own canvas. Rows auto-ranged to the events, 1-based
// degree labels and degree colours when a key exists (note names otherwise), chord-tone emphasis, drum
// lanes for unpitched tracks, the meter's bar/beat grid, the playhead from the adapter's clock, hover
// tooltips and the link to code and staff through the HighlightBus. Layout maths: ./roll-layout.ts.
import type { KeySpec, MeterSpec } from "@oak/content-kit";
import type { BlueNote } from "@oak/theory";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { phraseLength } from "../lib/pickup.ts";
import { degreeCanvasFill, functionStyle } from "../ui/theme/palette.ts";
import type { AnnotationKinds } from "./annotate.ts";
import type { WorkbenchClock } from "./clock.ts";
import {
  type BandChord,
  type GuideTones,
  guideLineLabels,
  guideLineText,
  type KeyRibbonSpan,
  type ModeMark,
  type PushMark,
  pushWords,
  type RollBeatGrid,
} from "./colour.ts";
import { type ChordRegion, type MelodyMark, type RangeLine, ROLE_TAG, ROLE_WORDS } from "./harmony.ts";
import type { BusState, HighlightBus } from "./highlight-bus.ts";
import { KeyRibbon } from "./KeyRibbon.tsx";
import { isBlack } from "./keyboard-layout.ts";
import { noteText, type RollColorMode, type RollLabelMode } from "./lens-view.ts";
import { type BassMark, blueTag, blueWords } from "./lines.ts";
import type { ViewEvent, WorkbenchModel } from "./model.ts";
import { pitchLabel, tooltipText } from "./music.ts";
import { degreeStyle, neutralSwatch, partColor, studioPart, type ThemeName, themeOf } from "./palette.ts";
import {
  beatGridLabelSlot,
  chordDegrees,
  contentWindow,
  type DegreeCell,
  type DegreeStack,
  degreeLine,
  followWindow,
  hitTest,
  type LabelBox,
  layoutRoll,
  microLabelAt,
  pitchHeightCap,
  placeAboveNoteLabel,
  placeBassRolePill,
  placeFallbackNoteLabel,
  placeGutterLabel,
  placeTagBadge,
  placeTensionBadge,
  placeVoicingLabel,
  playheadCycle,
  type RollInputEvent,
  type RollLayout,
  type RollRect,
  rollFocusScrollTop,
  visiblePitchGutterRows,
  voicingBadgeText,
  xOfCycle,
} from "./roll-layout.ts";
import { ScaleGuide } from "./ScaleGuide.tsx";
import { SectionRibbon, type SectionRibbonProps } from "./SectionRibbon.tsx";
import { type ScaleStep, scaleSteps } from "./scale-guide.ts";
import { ClaveStrip, DensityStrip, JazzRow, PulseLanes } from "./TrackStrips.tsx";
import type {
  ClaveLens,
  DensitySpan,
  MicroLens,
  OddMeterGrid,
  PolyLanes,
  RegionJazz,
  TensionMark,
  TwoFiveBracket,
  VoicedChord,
} from "./track-lens.ts";

export type { RollColorMode, RollLabelMode };

export interface GhostNote extends RollInputEvent {}

export interface PianoRollProps {
  studio?: boolean;
  model: WorkbenchModel;
  bus: HighlightBus;
  clock: WorkbenchClock;
  color?: RollColorMode;
  /** The gutter's row labels (and, without `noteLabels`, each note's label). */
  labels?: RollLabelMode;
  /** What each note prints (Wave 3 lenses: degree, syllable, note name, any combination). */
  noteLabels?: AnnotationKinds;
  /** Degree and syllable in hover text and the notes table (their unlocks). Default both. */
  hover?: { degree: boolean; solfege: boolean };
  /** Link the actual n() steps of a visible lesson example or draft to the roll. */
  scaleGuide?: "open" | "available" | "off";
  /** The lesson explicitly pairs a visible melody with its printed labels. */
  readMelody?: boolean;
  /** Show the enabled degree numbers directly on a single part's stacks. */
  readStacks?: boolean;
  /** The staff already names each of these notes for assistive technology. */
  staffReadsMelody?: boolean;
  /** Show the written length behind the onset diamond in percussion lessons. */
  drumLengths?: boolean;
  /** Target notes drawn as dashed outlines (rung ≥ 3). */
  ghosts?: readonly GhostNote[];
  /** Issues without note IDs: a marker at the bar (and beat) on the ruler. */
  barMarks?: readonly { bar: number; beat: number | null; severity: "error" | "warn" | "info" }[];
  /** Tracks silenced by mute or solo: drawn faint. */
  silenced?: (track: string) => boolean;
  /** Alt+click on a note. */
  onAudition?: (e: ViewEvent) => void;
  /** Smallest window in bars (zoom to content otherwise). */
  minBars?: number;
  pickupStart?: number;
  /** Show the analysis is not what is playing. */
  stale?: false | string;
  /**
   * The loop region while the loop is on (0-based first bar, length in bars): the bars outside it are dimmed and an
   * accent bracket spans it on the ruler, so `[` `]` `Shift+[` `Shift+]` move something the learner can see.
   */
  loop?: { from: number; bars: number } | null;
  height?: number;
  /**
   * Long loops: show this many bars at a time and turn the page with the playhead (and by hand while
   * stopped) instead of squeezing the whole loop into the panel. Off when absent.
   */
  followBars?: number;
  /**
   * Wave 4: the chord band under the roll (ux §3.4 "Chord band"): one region per chord, labelled with its
   * symbol and (with the numeral lens) its Roman numeral, coloured by function with the function lens.
   */
  chordBand?: ChordBandProps;
  /** Wave 4: the chord-tone lens: chord tones of the melody ringed, non-chord tones dashed and tagged. */
  chordTones?: {
    marks: ReadonlyMap<string, MelodyMark>;
    percent: number | null;
    strong: { total: number; chordTones: number } | null;
  };
  /** Wave 4: the range lens: each line's lowest and highest note marked, its span in half steps. */
  ranges?: readonly RangeLine[];
  /** Wave 5: the section ribbon over the roll, on the roll's own time axis (the section lens). */
  ribbon?: Omit<SectionRibbonProps, "axis">;
  /** Wave 5: the bass-role lens (R, 5, 8, →) under each bass note. */
  bassMarks?: ReadonlyMap<string, BassMark>;
  /** Wave 5: the blue-note lens: blue notes ringed and tagged (♭3, ♭5, ♭7). */
  blueNotes?: ReadonlyMap<string, BlueNote>;
  /** Wave 6: guide tones, the beat grid with pushes, the key ribbon, the mode's colour tone (colour.ts). */
  music?: RollMusic;
  /** Wave 7: the advanced tracks' lenses on the roll (track-lens.ts). Each part is drawn only when given. */
  track?: RollTrack;
  /** Track to center vertically when the roll overflows its scroll container (e.g. an editable track or "bass"). */
  focusTrack?: string | null;
  /** Identity key for initial auto-scroll (e.g. step/workbench id): resets auto-scroll when the step changes. */
  scrollKey?: string;
  /** Optional compact title folded into the left side of the roll header (e.g. "The target, on the roll"). */
  title?: string;
}

/** What the advanced tracks add to the roll (docs/design/wave7.md §4.2). */
export interface RollTrack {
  /** The tension lens: each melody note's 9, 11, 13 against its chord; held avoid notes ringed. */
  tensions?: ReadonlyMap<string, TensionMark> | null;
  /** The voicing lens: the type of each hand-voiced chord over its top note. */
  voicings?: readonly VoicedChord[] | null;
  /** The clave lens: its strokes behind the roll and its two-bar grid under it. */
  clave?: ClaveLens | null;
  /** Pulse lanes: a lane per pulse of a polyrhythm, or a polymeter's cycle against the bar. */
  poly?: PolyLanes | null;
  /** The microtiming view: each onset's distance from the grid in ms; swung notes against their straight place. */
  micro?: MicroLens | null;
  /** The density strip, one bar per section. */
  density?: DensitySpan[] | null;
  /** An odd meter's groups, drawn firm and counted on the ruler (always, like the bar lines). */
  odd?: OddMeterGrid | null;
  /** Under the chord band: voicings, chord-scales, substitutions taught, ii–V brackets. */
  jazz?: {
    regions: readonly RegionJazz[];
    show: { voicings: boolean; scales: boolean };
    subs: ReadonlySet<string>;
    twoFives: readonly TwoFiveBracket[] | null;
  } | null;
}

/** What U12–U17 add to the roll (docs/design/wave6.md §4.3). Each part is drawn only when given. */
export interface RollMusic {
  /** The guide-tone lens: 3rds and 7ths marked and joined into their lines across the changes. */
  guide?: GuideTones | null;
  /** The beat-grid lens: the meter's beats with their counts (dotted-quarter beats in 6/8), triplets in thirds. */
  grid?: RollBeatGrid | null;
  /** With the beat grid: each anticipation drawn against the beat it comes in ahead of. */
  pushes?: ReadonlyMap<string, PushMark> | null;
  /** Ghost notes (the grader's `velocityGhosts`): drawn hollow and small. Loudness is always drawn by size. */
  ghosts?: ReadonlySet<string> | null;
  /** The colour tone of the mode in force, ringed and tagged (the key panel is open on a mode). */
  modeTones?: ReadonlyMap<string, ModeMark> | null;
  /** The key lens: the key in force along the timeline (drawn only when the piece changes key). */
  keys?: readonly KeyRibbonSpan[] | null;
  /** Show the existing degree labels clearly for a key comparison, without opening the code guide. */
  compareKeys?: boolean;
  /** The bar that plays (0-based), for the ribbon's current key; `null` when stopped. */
  currentBar?: number | null;
  /** False before U15.L01: a gutter row outside the key shows its degree without a chromatic syllable. */
  chromaticSyllables?: boolean;
}

export interface ChordBandProps {
  regions: readonly ChordRegion[];
  /** The learner's chords, or the Band's under a learner melody. */
  source: "learner" | "band";
  symbols: boolean;
  romans: boolean;
  fn: boolean;
  /** A declared pickup: cycle 0 is bar 0, so a region's bar number is its cycle (contracts §6.11). */
  pickup?: boolean;
  /**
   * Wave 6: what each region is in its key, by index (`bandChords`): an applied chord's arrow to its target, a
   * borrowed chord's mark, a label written quieter because something is not taught yet.
   */
  chords?: readonly BandChord[];
  /**
   * Wave 7: each region's symbol in jazz glyphs ("D–7", "C∆7", "Bø7"), by index, once the learner reads them
   * (`tb.feature.jazz-glyphs`, J1.L02). Absent: the lead-sheet spelling.
   */
  jazz?: readonly string[] | null;
}

/** Height of the chord band (ux §3.4: 28 px at the bottom of the roll). */
export const CHORD_BAND_PX = 28;
const FN_WORDS = { T: "tonic", PD: "predominant", D: "dominant", chromatic: "chromatic" } as const;
interface Colors {
  surface: string;
  surface2: string;
  border: string;
  text: string;
  text2: string;
  text3: string;
  link: string;
  issue: string;
  laneIn: string;
  accent: string;
  blue: string;
}

function readColors(el: Element): Colors {
  const cs = getComputedStyle(el);
  const v = (name: string, fallback: string) => cs.getPropertyValue(name).trim() || fallback;
  return {
    surface: v("--wb-surface", "#FFFDF8"),
    surface2: v("--wb-surface-2", "#EFE9DE"),
    border: v("--wb-border", "#DDD3C3"),
    text: v("--wb-text", "#1F1A14"),
    text2: v("--wb-text-2", "#5C5247"),
    text3: v("--wb-text-3", "#8A7F72"),
    link: v("--wb-link", "#2F6B45"),
    issue: v("--wb-issue", "#B4532A"),
    laneIn: v("--wb-lane-in", "rgba(47,107,69,.06)"),
    accent: v("--wb-accent", "#2F6B45"),
    blue: v("--wb-blue", "#0B5F8A"),
  };
}

function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const rr = Math.min(r, w / 2, h / 2);
  g.beginPath();
  g.moveTo(x + rr, y);
  g.arcTo(x + w, y, x + w, y + h, rr);
  g.arcTo(x + w, y + h, x, y + h, rr);
  g.arcTo(x, y + h, x, y, rr);
  g.arcTo(x, y, x + w, y, rr);
  g.closePath();
}

function diamond(g: CanvasRenderingContext2D, r: RollRect): void {
  const cx = r.x + r.w / 2;
  const cy = r.y + r.h / 2;
  g.beginPath();
  g.moveTo(cx, r.y);
  g.lineTo(r.x + r.w, cy);
  g.lineTo(cx, r.y + r.h);
  g.lineTo(r.x, cy);
  g.closePath();
}

interface NoteStyle {
  fill: string | CanvasPattern;
  stroke: string | null;
  dashed: boolean;
  hollow: boolean;
  label: string;
  labelColor: string;
}

function noteStyle(
  e: ViewEvent,
  mode: RollColorMode,
  labels: RollLabelMode,
  theme: ThemeName,
  c: Colors,
  g: CanvasRenderingContext2D,
  kinds?: AnnotationKinds,
  studio = false,
): NoteStyle {
  const deg = e.label?.degree;
  const labelText = (): string => {
    if (kinds) return noteText(e.label, kinds);
    if (labels === "none") return "";
    if (labels === "note" || !deg) return e.label?.display ?? e.s ?? "";
    if (labels === "solfege") return deg.syllable;
    if (labels === "degree+solfege") return `${deg.label} ${deg.syllable}`;
    return deg.label;
  };
  if (e.midi === null) {
    return {
      fill: studio ? studioPart(e.trackIndex, theme) : partColor(e.trackIndex),
      stroke: null,
      dashed: false,
      hollow: false,
      label: "",
      labelColor: c.surface,
    };
  }
  if (mode === "part") {
    return {
      fill: studio ? studioPart(e.trackIndex, theme) : partColor(e.trackIndex),
      stroke: null,
      dashed: false,
      hollow: false,
      label: labelText(),
      labelColor: studio && theme === "bark" ? "#101014" : "#FFFFFF",
    };
  }
  if (mode === "mono") {
    return {
      fill: c.text2,
      stroke: null,
      dashed: false,
      hollow: false,
      label: labelText(),
      labelColor: c.surface,
    };
  }
  const style = deg
    ? degreeStyle(deg.raw, theme)
    : { ...neutralSwatch(theme), hatchAngle: null as number | null };
  const base: NoteStyle = {
    fill: deg ? degreeCanvasFill(degreeStyle(deg.raw, theme), g) : style.fill,
    stroke: style.outline ?? null,
    dashed: false,
    hollow: false,
    label: labelText(),
    labelColor: style.label,
  };
  if (mode === "chordTone" && e.chordTone) {
    const role = e.chordTone;
    base.label = labels === "none" ? "" : role.label;
    if (role.kind === "tension")
      return { ...base, fill: c.surface, stroke: style.fill, labelColor: c.text, hollow: true };
    if (role.kind === "non")
      return {
        ...base,
        fill: c.surface,
        stroke: style.fill,
        dashed: true,
        hollow: true,
        labelColor: c.text2,
      };
    if (role.label === "5")
      return { ...base, fill: style.fill, stroke: style.outline ?? null, labelColor: style.label };
  }
  return base;
}

export function PianoRoll(props: PianoRollProps) {
  const { model, bus, clock } = props;
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [width, setWidth] = useState(600);
  const [tip, setTip] = useState<{ x: number; y: number; text: string } | null>(null);
  const tipRef = useRef<HTMLDivElement>(null);
  const [table, setTable] = useState(false);
  const [guideChoice, setGuideChoice] = useState<boolean | null>(null);
  const hasGuide = props.scaleGuide === "open" || props.scaleGuide === "available";
  const steps = useMemo(
    () => (hasGuide ? scaleSteps(model.code, model.events) : null),
    [hasGuide, model.code, model.events],
  );
  const guideOpen = guideChoice ?? props.scaleGuide === "open";
  const busState = useRef<BusState>(bus.get());
  const playPageRef = useRef<number | null>(null);
  const frame = useRef(0);
  const propsRef = useRef(props);
  propsRef.current = props;

  // The hover point is relative to the canvas. The tooltip sits inside the roll, below its toolbar.
  useLayoutEffect(() => {
    const tag = tipRef.current;
    const canvas = canvasRef.current;
    if (!tip || !tag || !canvas) return;
    const x = canvas.offsetLeft + tip.x;
    const y = canvas.offsetTop + tip.y;
    const right = width - tag.offsetWidth - 4;
    tag.style.left = `${Math.max(4, x + 12 <= right ? x + 12 : Math.min(right, x - tag.offsetWidth - 12))}px`;
    const below = canvas.getBoundingClientRect().top + tip.y + 12 + tag.offsetHeight <= window.innerHeight;
    tag.style.top = `${below ? y + 12 : Math.max(0, y - 12 - tag.offsetHeight)}px`;
  }, [tip, width]);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const w = Math.floor(entries[0]?.contentRect.width ?? 600);
      if (w > 0) setWidth(w);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // A fixed axis cannot describe several keys with the degrees of the first.
  // Keep the same pitch reference when the key ribbon is switched off.
  const keyChanges = model.keySpans.length > 1 || (model.colour?.keys.length ?? 0) > 1;
  const inputs = useMemo<RollInputEvent[]>(
    () =>
      model.events.map((e) => {
        const r: RollInputEvent = { id: e.id, onset: e.onset, end: e.end, midi: e.midi, track: e.track };
        if (keyChanges && e.label) r.pitchName = e.label.display;
        if (e.s !== undefined) r.s = e.s;
        if (e.drum !== undefined) r.drum = e.drum;
        return r;
      }),
    [model, keyChanges],
  );

  // Long loops: a page of `followBars` bars that follows the playhead (manual page while stopped).
  const [manualPage, setManualPage] = useState(0);
  const [playPage, setPlayPage] = useState<number | null>(null);
  // A page the learner asked for while it plays (the ribbon's arrows reaching a section on another page): shown
  // until the playhead next turns the page.
  const [heldPage, setHeldPage] = useState<number | null>(null);
  const content = useMemo(
    () => contentWindow(inputs, model.bars, props.minBars ?? 1),
    [inputs, model.bars, props.minBars],
  );
  const follow =
    props.followBars && props.followBars > 0
      ? followWindow(content, props.followBars, {
          playhead: playPage === null || heldPage !== null ? null : content[0] + playPage * props.followBars,
          page: heldPage ?? manualPage,
        })
      : null;
  const followRef = useRef(follow);
  followRef.current = follow;
  // A new loop region turns the page to its first bar, stopped or not (a unit song's Make opens looping its last
  // section: page 1 showed Oak's intro and none of the learner's bars). A page turned by hand stays until the region
  // moves again; while playing, the playhead pages as before.
  const loopFrom = props.loop?.from ?? null;
  const followBars = props.followBars ?? 0;
  const contentStart = content[0];
  useEffect(() => {
    if (loopFrom === null || followBars <= 0) return;
    setManualPage(Math.max(0, Math.floor((loopFrom - contentStart + 1e-9) / followBars)));
    setHeldPage(null);
  }, [loopFrom, followBars, contentStart]);

  const maxPitchHeight = useMemo(() => {
    const drumSounds = new Set<string>();
    for (const e of inputs) {
      if (e.midi === null) drumSounds.add(e.s ?? e.track);
    }
    const cap = pitchHeightCap(props.height, drumSounds.size);
    // A tall Studio roll can use the space beneath the last lane to
    // show pitches at a legible size. Keep the compact score cap elsewhere.
    return props.studio && props.height ? Math.max(cap, props.height - 6 - 16 * drumSounds.size) : cap;
  }, [inputs, props.height, props.studio]);

  const layout: RollLayout = useMemo(
    () =>
      layoutRoll(inputs, {
        width,
        meter: model.meter as MeterSpec,
        key: model.key as KeySpec | null,
        keyChanges,
        bars: model.bars,
        pickup: !!model.pickup,
        minBars: props.minBars ?? 1,
        ...(props.pickupStart && (!follow || follow.window[0] === 0)
          ? { window: [props.pickupStart, (follow?.window[1] ?? model.bars) - props.pickupStart] as const }
          : follow
            ? { window: follow.window }
            : {}),
        labels: props.labels ?? (model.key ? "degree" : "note"),
        extra: props.ghosts ?? [],
        pitchHeight: props.height ?? 180,
        maxPitchHeight,
        drumLengths: !!props.drumLengths,
        // The beat grid writes its counts on a second line of the ruler.
        ...(props.music?.grid || props.track?.odd ? { rulerHeight: COUNT_RULER_PX } : {}),
        ...(props.music?.chromaticSyllables === false ? { lateSyllables: false } : {}),
      }),
    [
      inputs,
      width,
      model,
      keyChanges,
      props.minBars,
      props.pickupStart,
      props.labels,
      props.ghosts,
      props.height,
      maxPitchHeight,
      props.drumLengths,
      follow?.window[0],
      follow?.window[1],
      props.music?.grid,
      props.track?.odd,
      props.music?.chromaticSyllables,
    ],
  );
  // Loudness by track: a note is drawn against the loudest of its own line.
  const loudest = useMemo(() => {
    const out = new Map<string, number>();
    for (const e of model.events) out.set(e.track, Math.max(out.get(e.track) ?? 0, e.gain));
    return out;
  }, [model]);
  const layoutRef = useRef(layout);
  layoutRef.current = layout;
  // Use only visible teaching labels. An investigation can ask for a reading without
  // showing the mapping from the learner's code or any hidden reference melody.
  const paired = props.labels === "degree+solfege" && (hasGuide || props.readMelody === true);
  const showDegrees = paired || (props.labels === "degree" && (hasGuide || props.music?.compareKeys));
  const degrees = useMemo(
    () => (showDegrees && !props.chordTones ? degreeLine(layout.rects, model.byId, paired) : null),
    [showDegrees, paired, props.chordTones, layout, model],
  );
  const stacks = useMemo(
    () =>
      props.readStacks &&
      props.labels === "degree" &&
      props.noteLabels?.degree &&
      !props.noteLabels.noteName &&
      !props.noteLabels.solfege &&
      !props.chordTones &&
      !props.ghosts?.length &&
      !degrees
        ? chordDegrees(layout.rects, model.byId)
        : null,
    [
      props.readStacks,
      props.labels,
      props.noteLabels,
      props.chordTones,
      props.ghosts,
      degrees,
      layout,
      model,
    ],
  );
  const hasDegreeLine = degrees !== null || stacks !== null;
  const ghostLayout = useMemo(
    () =>
      props.ghosts && props.ghosts.length > 0
        ? layoutRoll(props.ghosts, {
            width: layout.width,
            gutter: layout.gutter,
            meter: model.meter,
            key: model.key,
            bars: model.bars,
            window: [layout.from, layout.to - layout.from],
            extra: inputs,
            pitchHeight: props.height ?? 180,
            maxPitchHeight: pitchHeightCap(props.height, layout.drums?.lanes.length ?? 0),
          })
        : null,
    [props.ghosts, layout, model.meter, model.key, model.bars, inputs, props.height],
  );
  const ghostLayoutRef = useRef(ghostLayout);
  ghostLayoutRef.current = ghostLayout;
  const colorsRef = useRef<Colors | null>(null);
  const themeRef = useRef<ThemeName | null>(null);

  const draw = useCallback(() => {
    frame.current = 0;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const L = layoutRef.current;
    const p = propsRef.current;
    const dpr = window.devicePixelRatio || 1;
    if (canvas.width !== Math.round(L.width * dpr) || canvas.height !== Math.round(L.height * dpr)) {
      canvas.width = Math.round(L.width * dpr);
      canvas.height = Math.round(L.height * dpr);
      canvas.style.width = `${L.width}px`;
      canvas.style.height = `${L.height}px`;
    }
    const g = canvas.getContext("2d");
    if (!g) return;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (!colorsRef.current) colorsRef.current = readColors(canvas);
    if (!themeRef.current) themeRef.current = themeOf(document.documentElement);
    const c = colorsRef.current;
    const theme = themeRef.current;
    const s = busState.current;
    g.clearRect(0, 0, L.width, L.height);
    g.fillStyle = c.surface;
    g.fillRect(0, 0, L.width, L.height);
    g.font = "10px var(--font-mono, ui-monospace, monospace)";
    g.textAlign = "left";
    g.textBaseline = "middle";
    const measureGutter = (s: string) => {
      const m = g.measureText(s);
      return {
        width: Math.max(m.width, m.actualBoundingBoxRight ?? 0),
        leftOverhang: Math.max(0, m.actualBoundingBoxLeft ?? 0),
      };
    };

    // scale lanes
    if (L.pitch) {
      if (keyChanges && p.labels !== "none") {
        g.fillStyle = c.text;
        g.font = "bold 11px ui-monospace, monospace";
        g.fillText("Pitch", 4, L.rulerHeight / 2);
      } else if (hasDegreeLine) {
        g.fillStyle = c.text2;
        g.font = "bold 12px ui-monospace, monospace";
        g.fillText("Bar", 4, L.rulerHeight / 2);
      }
      const pitchFont = Math.min(10, Math.max(8, L.pitch.rowH));
      const visibleGutter = visiblePitchGutterRows(
        L.pitch.rows,
        L.pitch.rowH,
        Boolean(model.key) && !keyChanges,
      );
      for (let i = 0; i < L.pitch.rows.length; i++) {
        const row = L.pitch.rows[i];
        if (!row) continue;
        if (keyChanges) {
          // A neutral piano-key stripe. A note can belong to one key and lie outside the next.
          if (isBlack(row.midi)) {
            g.fillStyle = c.surface2;
            g.fillRect(L.gutter, row.y, L.width - L.gutter, L.pitch.rowH);
          }
        } else if (model.key && row.inKey) {
          g.fillStyle = c.laneIn;
          g.fillRect(L.gutter, row.y, L.width - L.gutter, L.pitch.rowH);
        } else if (model.key) {
          // 6% diagonal hatch on out-of-key rows
          g.save();
          g.beginPath();
          g.rect(L.gutter, row.y, L.width - L.gutter, L.pitch.rowH);
          g.clip();
          g.strokeStyle = c.text3;
          g.globalAlpha = p.studio ? 0.06 : 0.12;
          g.lineWidth = 1;
          for (let x = L.gutter - L.pitch.rowH; x < L.width; x += 6) {
            g.beginPath();
            g.moveTo(x, row.y + L.pitch.rowH);
            g.lineTo(x + L.pitch.rowH, row.y);
            g.stroke();
          }
          g.restore();
        }
        if (row.tonic) {
          g.strokeStyle = c.text3;
          g.globalAlpha = 0.6;
          g.beginPath();
          g.moveTo(L.gutter, row.y + L.pitch.rowH - 0.5);
          g.lineTo(L.width, row.y + L.pitch.rowH - 0.5);
          g.stroke();
          g.globalAlpha = 1;
        }
        g.fillStyle = row.tonic ? c.text : c.text2;
        g.font = `${row.tonic ? "bold " : ""}${pitchFont}px ui-monospace, "SF Mono", Menlo, "Segoe UI Symbol", monospace`;
        if (row.label && visibleGutter.has(i)) {
          const cy = row.y + L.pitch.rowH / 2;
          const placed = placeGutterLabel(row.label, L.gutter, measureGutter);
          if (placed) g.fillText(placed.text, placed.x, cy, placed.maxWidth);
        }
      }
    }
    if (L.drums) {
      const drumFont = Math.min(10, Math.max(8, L.drums.laneH - 5));
      g.font = `${drumFont}px ui-monospace, monospace`;
      for (const lane of L.drums.lanes) {
        g.fillStyle = c.surface2;
        g.globalAlpha = 0.5;
        g.fillRect(L.gutter, lane.y, L.width - L.gutter, L.drums.laneH - 1);
        g.globalAlpha = 1;
        g.fillStyle = c.text2;
        const placed = placeGutterLabel(lane.sound, L.gutter, measureGutter);
        if (placed) g.fillText(placed.text, placed.x, lane.y + L.drums.laneH / 2, placed.maxWidth);
      }
    }

    // grid
    for (const line of L.grid) {
      g.strokeStyle = line.kind === "bar" ? c.text3 : c.border;
      g.globalAlpha = line.kind === "sub" ? 0.35 : line.kind === "beat" ? 0.7 : 1;
      g.lineWidth = line.kind === "bar" ? 1 : 1;
      g.beginPath();
      g.moveTo(Math.round(line.x) + 0.5, line.kind === "bar" ? 0 : L.rulerHeight);
      g.lineTo(Math.round(line.x) + 0.5, L.height);
      g.stroke();
      g.globalAlpha = 1;
      if (line.kind === "bar" && line.bar !== undefined && line.label && line.x < L.width - 8) {
        g.fillStyle = hasDegreeLine ? c.text : c.text2;
        g.font = hasDegreeLine ? "bold 14px ui-monospace, monospace" : "10px ui-monospace, monospace";
        g.fillText(String(line.bar), line.x + 3, Math.min(L.rulerHeight / 2, 9));
      }
    }
    const counts: string[] = [];
    // Wave 7: an odd meter's groups firm, every count of the bar on the ruler's second line (1 2 | 1 2 | 1 2 3)
    const odd = p.track?.odd ?? null;
    if (odd && !p.music?.grid) {
      const pxPerBar = L.pxPerCycle;
      const gap = pxPerBar / Math.max(1, odd.lines.length);
      g.save();
      for (let b = Math.floor(L.from); b < Math.ceil(L.to); b++) {
        for (const line of odd.lines) {
          const cyc = b + line.at;
          if (cyc < L.from - 1e-9 || cyc >= L.to - 1e-9) continue;
          const x = Math.round(xOfCycle(L, cyc)) + 0.5;
          if (line.at > 1e-9 && line.level === "group") {
            g.strokeStyle = c.text3;
            g.globalAlpha = 0.95;
            g.lineWidth = 1.5;
            g.beginPath();
            g.moveTo(x, L.rulerHeight);
            g.lineTo(x, L.height);
            g.stroke();
            g.globalAlpha = 1;
          }
          if (gap >= 11 || line.level === "group") {
            g.fillStyle = line.level === "group" ? c.text : c.text2;
            g.font = `${line.level === "group" ? "bold " : ""}9px ui-monospace, monospace`;
            g.fillText(line.label, x + 2, L.rulerHeight - 7, Math.max(8, gap - 3));
          }
          if (b === Math.floor(L.from)) counts.push(line.label);
        }
      }
      g.restore();
    }
    // Wave 7: the clave's strokes behind the notes, an eighth wide, on its two-bar grid from bar 1
    const clave = p.track?.clave ?? null;
    if (clave) {
      g.save();
      g.fillStyle = c.accent;
      g.globalAlpha = 0.13;
      const eighth = L.pxPerCycle / 8;
      const pickupShift = model.pickup ? 1 : 0;
      for (let b = Math.floor(L.from); b < Math.ceil(L.to); b++) {
        if (pickupShift && b < pickupShift) continue;
        const inWindow = (b - pickupShift) % 2;
        for (const step of clave.steps) {
          if (Math.floor(step / 8) !== inWindow) continue;
          const cyc = b + (step % 8) / 8;
          if (cyc < L.from - 1e-9 || cyc >= L.to - 1e-9) continue;
          g.fillRect(xOfCycle(L, cyc), L.rulerHeight, Math.max(2, eighth - 1), L.height - L.rulerHeight);
        }
      }
      g.restore();
    }
    // the beat-grid lens: the felt beats firm, their divisions light, the counts on the ruler's second line
    const beatGridOn = p.music?.grid ?? null;
    if (beatGridOn) {
      const pxPerBar = L.pxPerCycle;
      g.save();
      g.font = "9px ui-monospace, monospace";
      for (let b = Math.floor(L.from); b < Math.ceil(L.to); b++) {
        const lines = beatGridOn.linesOf(b);
        if (lines.length === 0) continue;
        for (let i = 0; i < lines.length; i++) {
          const line = lines[i];
          if (!line) continue;
          const cyc = b + line.at;
          if (cyc < L.from - 1e-9 || cyc >= L.to - 1e-9) continue;
          const x = Math.round(xOfCycle(L, cyc)) + 0.5;
          if (line.at > 1e-9) {
            g.strokeStyle = line.triplet ? c.accent : line.level === "beat" ? c.text3 : c.border;
            g.globalAlpha = line.level === "beat" ? 0.9 : line.triplet ? 0.55 : 0.6;
            g.lineWidth = line.level === "beat" ? 1.5 : 1;
            if (line.triplet) g.setLineDash([2, 2]);
            g.beginPath();
            g.moveTo(x, L.rulerHeight);
            g.lineTo(x, L.height);
            g.stroke();
            g.setLineDash([]);
            g.globalAlpha = 1;
          }
          const slot = beatGridLabelSlot(lines, i, pxPerBar, beatGridOn.beats);
          if (slot.show) {
            g.fillStyle = line.level === "beat" ? c.text : line.triplet ? c.accent : c.text2;
            g.font = `${line.level === "beat" ? "bold " : ""}9px ui-monospace, monospace`;
            g.fillText(line.label, x + 2, L.rulerHeight - 7, slot.maxWidth);
            if (b === Math.floor(L.from)) counts.push(line.label);
          } else if (b === Math.floor(L.from) && line.label) counts.push(line.label);
        }
      }
      g.restore();
    }
    g.strokeStyle = c.border;
    g.beginPath();
    g.moveTo(L.gutter, L.rulerHeight - 0.5);
    g.lineTo(L.width, L.rulerHeight - 0.5);
    g.stroke();

    // ghost notes (target, rung ≥ 3): dashed outline in the target's degree colour
    const gLayout = ghostLayoutRef.current;
    if (p.ghosts && p.ghosts.length > 0 && gLayout) {
      g.save();
      g.setLineDash([4, 3]);
      g.lineWidth = 1.5;
      for (const r of gLayout.rects) {
        const ghost = p.ghosts.find((x) => x.id === r.id);
        const deg =
          ghost?.midi != null && model.key ? degreeStyle(degreeKey(ghost.midi, model), theme).fill : c.text2;
        g.strokeStyle = deg;
        const y =
          L.pitch && ghost?.midi != null
            ? L.pitch.top + (L.pitch.hi - Math.round(ghost.midi)) * L.pitch.rowH + 1
            : r.y;
        roundRect(g, r.x, y, r.w, r.h, 3);
        g.stroke();
      }
      g.restore();
    }

    // the guide-tone lens: connecting lines drawn behind note rectangles so they never cross note label text
    const guide = p.music?.guide;
    if (guide && L.pitch) {
      const pitchTop = L.pitch.top;
      const hi = L.pitch.hi;
      const lo = L.pitch.lo;
      const rowH = L.pitch.rowH;
      const yOf = (midi: number) => pitchTop + (hi - midi) * rowH + rowH / 2;
      guide.lines.forEach((line, li) => {
        const path = () => {
          g.beginPath();
          let pen = false;
          for (const pt of line) {
            // A chord whose voicing leaves the guide tone out breaks the line; so does a row off the roll.
            if (pt.eventId === null || pt.midi > hi || pt.midi < lo || pt.to <= L.from) {
              pen = false;
              continue;
            }
            if (pt.from >= L.to) break;
            const x0 = xOfCycle(L, Math.max(L.from, pt.from));
            const x1 = xOfCycle(L, Math.min(L.to, pt.to));
            const y = yOf(pt.midi);
            if (pen) g.lineTo(x0, y);
            else g.moveTo(x0, y);
            g.lineTo(x1, y);
            pen = true;
          }
        };
        g.save();
        g.lineJoin = "round";
        // A light edge under the line keeps it readable across the grid and gaps between notes.
        g.strokeStyle = c.surface;
        g.lineWidth = 5;
        g.globalAlpha = 0.9;
        path();
        g.stroke();
        g.strokeStyle = c.text;
        g.lineWidth = 2;
        g.globalAlpha = 1;
        if (li === 1) g.setLineDash([6, 3]);
        path();
        g.stroke();
        g.restore();
      });
    }

    // notes
    const hover = new Set(s.hover.events);
    const selected = new Set(s.selected.events);
    const placedAbove: LabelBox[] = [];
    for (const r of L.rects) {
      const e = model.byId.get(r.id);
      if (!e) continue;
      const st = noteStyle(
        e,
        p.color ?? (model.key ? "degree" : "part"),
        p.labels ?? (model.key ? "degree" : "note"),
        theme,
        c,
        g,
        p.noteLabels,
        p.studio,
      );
      const silent = p.silenced?.(e.track) ?? false;
      const playing = s.playing.has(e.id);
      // Loudness (Wave 6, `.velocity()`): a quieter hit of a line is drawn smaller and lighter, a ghost note
      // hollow. A line played at one level looks as it always did.
      const level = loudnessOf(e.gain, loudest.get(e.track) ?? e.gain);
      const ghost = p.music?.ghosts?.has(e.id) === true && level < 1;
      const base = silent ? 0.22 : e.band ? 0.55 : playing || p.studio ? 1 : 0.8;
      g.globalAlpha = base * (level < 1 ? 0.5 + 0.5 * level : 1);
      if (r.durationEnd !== undefined) {
        const x = r.x + r.w / 2;
        const w = r.durationEnd - x - 1;
        if (w > 0) {
          g.save();
          g.globalAlpha *= 0.65;
          g.fillStyle = st.fill;
          roundRect(g, x, r.y + r.h / 4, w, r.h / 2, 2);
          g.fill();
          g.restore();
        }
      }
      const drawn = r.kind === "drum" && level < 1 ? shrink(r, 0.5 + 0.5 * level) : r;
      if (r.kind === "drum") diamond(g, drawn);
      else roundRect(g, r.x, r.y, r.w, r.h, 3);
      g.fillStyle = ghost && r.kind === "drum" ? c.surface : st.fill;
      g.fill();
      if (playing && !silent) {
        g.save();
        g.lineWidth = 2;
        g.strokeStyle = typeof st.fill === "string" ? st.fill : c.accent;
        g.globalAlpha = 0.55;
        g.stroke();
        g.restore();
      }
      if (ghost && r.kind === "drum") {
        g.lineWidth = 1.5;
        g.strokeStyle = typeof st.fill === "string" ? st.fill : c.text2;
        g.stroke();
      }
      if (st.stroke) {
        g.save();
        if (st.dashed) g.setLineDash([3, 2]);
        g.lineWidth = st.hollow && !st.dashed ? 2.5 : 1;
        g.strokeStyle = st.stroke;
        g.stroke();
        g.restore();
      }
      // The tonic is "home": a firm dark edge on every degree-1 note, whatever the theme.
      const home =
        r.kind === "note" &&
        e.label?.degree?.tonic === true &&
        (p.color ?? (model.key ? "degree" : "part")) === "degree";
      if (home) {
        g.save();
        g.globalAlpha = silent ? 0.3 : 0.9;
        g.lineWidth = 2;
        g.strokeStyle = c.text;
        roundRect(g, r.x + 1, r.y + 1, Math.max(0, r.w - 2), Math.max(0, r.h - 2), 2.5);
        g.stroke();
        g.restore();
      }
      // When a part has dedicated labels, leave the notes and pitch axis in place without
      // interleaving tiny backing degrees and melody labels. Every part remains in the notes table.
      const guideReserve = p.music?.guide?.marks.has(r.id) ? 14 : 0;
      const maxW = r.w - 4 - guideReserve;
      let drewInside = false;
      if (!hasDegreeLine && st.label && r.kind === "note" && r.w >= 18 && r.h >= 8 && maxW >= 10) {
        g.fillStyle = st.labelColor;
        const spaceAt = st.label.indexOf(" ");
        const minFont = r.h < 9 ? 8 : 9;
        g.font = `bold ${minFont}px ui-monospace, monospace`;
        const minMeasured = g.measureText(st.label).width;
        if (spaceAt > 0 && minMeasured > maxW && r.h >= 19) {
          // Tall enough for stacked degree + solfège without crushing them onto one narrow line.
          const top = st.label.slice(0, spaceAt);
          const bottom = st.label.slice(spaceAt + 1);
          g.font = "bold 9px ui-monospace, monospace";
          g.fillText(top, r.x + 3, r.y + r.h / 2 - 4.5, maxW);
          g.font = "500 8.5px ui-monospace, monospace";
          g.fillText(bottom, r.x + 3, r.y + r.h / 2 + 5, maxW);
          drewInside = true;
        } else {
          // If combined `degree syllable` would squash below 75% width inside a tight bar, show degree cleanly.
          const drawnLabel = spaceAt > 0 && minMeasured > maxW / 0.75 ? st.label.slice(0, spaceAt) : st.label;
          const drawnMeasured = drawnLabel === st.label ? minMeasured : g.measureText(drawnLabel).width;
          // Skip extreme horizontal squashing on dense 16-bar notes; let collision-checked above/beside placement try instead.
          if (drawnMeasured <= maxW / 0.75) {
            // Scale a short name with the available note height. Dense arrangements
            // retain their compact labels and longer text still fits inside its note.
            const size =
              r.h < 9
                ? 8
                : Math.max(
                    9,
                    Math.min(13, Math.floor(r.h - 2), Math.floor(maxW / (drawnLabel.length * 0.65))),
                  );
            g.font = `bold ${size}px ui-monospace, monospace`;
            g.fillText(drawnLabel, r.x + 3, r.y + r.h / 2 + 0.5, maxW);
            drewInside = true;
          }
        }
      }
      if (!drewInside && !hasDegreeLine && st.label && r.kind === "note" && r.w >= 10) {
        // Rows too thin to hold the text: place the label above its note only when it will not collide.
        g.font = "bold 9px ui-monospace, monospace";
        const placement = placeAboveNoteLabel(
          st.label,
          r,
          (t) => g.measureText(t).width,
          placedAbove,
          L.rects,
          L.rulerHeight,
        );
        if (placement) {
          placedAbove.push(placement.box);
          g.fillStyle = c.text;
          g.textBaseline = "bottom";
          g.fillText(placement.text, r.x + 1, r.y - 0.5);
          g.textBaseline = "middle";
        } else {
          // Blocked above (e.g. a chord tone 1 semitone under another note): fall back inside or beside the bar.
          const fontSize = r.h >= 10 ? 9 : 8;
          g.font = `bold ${fontSize}px ui-monospace, monospace`;
          const fb = placeFallbackNoteLabel(
            st.label,
            r,
            (t) => g.measureText(t).width,
            placedAbove,
            L.rects,
            L.gutter,
            L.width,
            guideReserve,
          );
          if (fb) {
            placedAbove.push(fb.box);
            g.fillStyle = fb.inside ? st.labelColor : c.text;
            g.textBaseline = "middle";
            g.fillText(fb.text, fb.x, fb.y);
          }
        }
      }
      g.globalAlpha = 1;
      const issue = s.issues.get(e.id);
      if (issue) {
        g.save();
        g.strokeStyle = c.issue;
        g.lineWidth = 2;
        if (r.kind === "drum") diamond(g, { ...r, x: r.x - 3, y: r.y - 3, w: r.w + 6, h: r.h + 6 });
        else roundRect(g, r.x - 3, r.y - 3, r.w + 6, r.h + 6, 5);
        g.stroke();
        g.restore();
      }
      if (selected.has(e.id) || hover.has(e.id)) {
        g.save();
        g.strokeStyle = c.link;
        g.lineWidth = selected.has(e.id) ? 3 : 2;
        if (selected.has(e.id)) g.globalAlpha = 0.85;
        if (r.kind === "drum") diamond(g, { ...r, x: r.x - 2, y: r.y - 2, w: r.w + 4, h: r.h + 4 });
        else roundRect(g, r.x - 1.5, r.y - 1.5, r.w + 3, r.h + 3, 4);
        g.stroke();
        g.restore();
      }
    }

    // the chord-tone lens: chord tones ringed, non-chord tones dashed with their kind above
    if (p.chordTones) {
      for (const r of L.rects) {
        const m = p.chordTones.marks.get(r.id);
        if (!m || m.role === "no-chord" || r.kind !== "note") continue;
        g.save();
        if (m.role === "chord-tone") {
          g.strokeStyle = c.accent;
          g.lineWidth = 2;
          roundRect(g, r.x - 2.5, r.y - 2.5, r.w + 5, r.h + 5, 4.5);
          g.stroke();
        } else {
          g.strokeStyle = c.text2;
          g.lineWidth = 1.5;
          g.setLineDash([3, 2]);
          roundRect(g, r.x - 2.5, r.y - 2.5, r.w + 5, r.h + 5, 4.5);
          g.stroke();
          const tag = ROLE_TAG[m.role];
          if (tag) {
            g.setLineDash([]);
            g.font = "bold 9px ui-monospace, monospace";
            const badge = placeTagBadge(
              r,
              tag,
              (s) => g.measureText(s).width,
              placedAbove,
              L.rects,
              L.rulerHeight,
              L.gutter,
              L.width,
            );
            if (badge) {
              placedAbove.push(reserveBadgeBox(badge.box));
              tagChip(g, tag, badge.x, badge.y, c.surface);
              g.fillStyle = c.text;
              g.textBaseline = "bottom";
              g.fillText(tag, badge.x, badge.y);
              g.textBaseline = "middle";
            }
          }
        }
        g.restore();
      }
    }

    // the blue-note lens: a ring in the blue colour and the note's flat degree over it
    if (p.blueNotes && p.blueNotes.size > 0) {
      for (const r of L.rects) {
        const b = p.blueNotes.get(r.id);
        if (!b || r.kind !== "note") continue;
        g.save();
        g.strokeStyle = c.blue;
        g.lineWidth = 2;
        roundRect(g, r.x - 2, r.y - 2, r.w + 4, r.h + 4, 4);
        g.stroke();
        const tag = blueTag(b);
        g.font = "bold 9px ui-monospace, monospace";
        const badge = placeTagBadge(
          r,
          tag,
          (s) => g.measureText(s).width,
          placedAbove,
          L.rects,
          L.rulerHeight,
          L.gutter,
          L.width,
        );
        if (badge) {
          placedAbove.push(reserveBadgeBox(badge.box));
          tagChip(g, tag, badge.x, badge.y, c.surface);
          g.fillStyle = c.blue;
          g.textBaseline = "bottom";
          g.fillText(tag, badge.x, badge.y);
          g.textBaseline = "middle";
        }
        g.restore();
      }
    }

    // the mode's colour tone (the key panel open on a mode): ringed, with its degree over it
    const modeTones = p.music?.modeTones;
    if (modeTones && modeTones.size > 0) {
      for (const r of L.rects) {
        const m = modeTones.get(r.id);
        if (!m || r.kind !== "note") continue;
        g.save();
        g.strokeStyle = c.issue;
        g.lineWidth = 2;
        roundRect(g, r.x - 2, r.y - 2, r.w + 4, r.h + 4, 4);
        g.stroke();
        g.font = "bold 9px ui-monospace, monospace";
        const badge = placeTagBadge(
          r,
          m.display,
          (s) => g.measureText(s).width,
          placedAbove,
          L.rects,
          L.rulerHeight,
          L.gutter,
          L.width,
        );
        if (badge) {
          placedAbove.push(reserveBadgeBox(badge.box));
          tagChip(g, m.display, badge.x, badge.y, c.surface);
          g.fillStyle = c.issue;
          g.textBaseline = "bottom";
          g.fillText(m.display, badge.x, badge.y);
          g.textBaseline = "middle";
        }
        g.restore();
      }
    }

    // the guide-tone lens: 3rd/7th tag chips on the right end of each guide-tone note
    if (guide && L.pitch) {
      for (const r of L.rects) {
        const m = guide.marks.get(r.id);
        if (!m || r.kind !== "note") continue;
        g.save();
        const w = 11;
        const x = r.x + r.w - w - 1;
        if (r.w >= w + 4 && r.h >= 8) {
          g.fillStyle = c.text;
          roundRect(g, x, r.y + 1, w, Math.max(6, r.h - 2), 2.5);
          g.fill();
          g.fillStyle = c.surface;
          g.font = "bold 8px ui-monospace, monospace";
          g.fillText(m.tag, x + 3, r.y + r.h / 2 + 0.5);
        } else {
          g.strokeStyle = c.text;
          g.lineWidth = 2;
          roundRect(g, r.x - 1.5, r.y - 1.5, r.w + 3, r.h + 3, 4);
          g.stroke();
        }
        g.restore();
      }
    }

    // Wave 7, the tension lens: the tension's name over each note; a held avoid note ringed in the issue colour
    const tensions = p.track?.tensions;
    if (tensions && tensions.size > 0) {
      for (const r of L.rects) {
        const t = tensions.get(r.id);
        if (!t || r.kind !== "note") continue;
        g.save();
        g.strokeStyle = t.avoid ? c.issue : c.blue;
        g.lineWidth = t.avoid ? 2 : 1.5;
        if (t.avoid) g.setLineDash([3, 2]);
        roundRect(g, r.x - 2, r.y - 2, r.w + 4, r.h + 4, 4);
        g.stroke();
        if (r.y - L.rulerHeight >= 11) {
          // On a chip of the roll's own surface, constrained inside the note's bar so it never bleeds into the next bar.
          g.setLineDash([]);
          g.font = "bold 9px ui-monospace, monospace";
          const barIdx = Math.max(0, Math.floor((r.x - L.gutter) / L.pxPerCycle + 1e-6));
          const barLeft = L.gutter + barIdx * L.pxPerCycle + 1;
          const barRight = Math.min(L.width - 1, L.gutter + (barIdx + 1) * L.pxPerCycle - 1);
          const badge = placeTensionBadge(
            r,
            t.tag,
            t.avoid,
            (s) => g.measureText(s).width,
            barLeft,
            barRight,
            placedAbove,
            L.rects,
            L.rulerHeight,
          );
          if (badge) {
            placedAbove.push(reserveBadgeBox(badge.box));
            g.fillStyle = c.surface;
            g.globalAlpha = 0.92;
            roundRect(g, badge.x - 1, badge.y - 10, badge.w, 10, 2);
            g.fill();
            g.globalAlpha = 1;
            g.fillStyle = t.avoid ? c.issue : c.blue;
            g.textBaseline = "bottom";
            g.fillText(badge.text, badge.x + 1, badge.y);
            g.textBaseline = "middle";
          }
        }
        g.restore();
      }
    }
    // Wave 7, the voicing lens: the type of each hand-voiced chord over its top note (when there is room for it)
    const voicings = p.track?.voicings;
    if (voicings && voicings.length > 0 && L.pitch) {
      const hasHandVoiced = voicings.some((v) => v.label !== "dictionary voicing");
      g.save();
      g.font = "bold 9px ui-monospace, monospace";
      g.textBaseline = "bottom";
      let lastRight = Number.NEGATIVE_INFINITY;
      let lastText = "";
      let lastChord = "";
      let lastAt = Number.NEGATIVE_INFINITY;
      let drawnDict = false;
      for (const v of voicings) {
        if (v.at < L.from - 1e-9 || v.at >= L.to - 1e-9 || v.top > L.pitch.hi || v.top < L.pitch.lo) continue;
        const isDict = v.label === "dictionary voicing";
        // Skip drawing canvas voicing badges for default .voicing() dictionary chords when the piece has no hand-voiced chords.
        if (isDict && !hasHandVoiced) continue;
        // Avoid stamping the default dictionary-voicing label repeatedly across every bar on the page.
        if (isDict && drawnDict) continue;
        const barLeft = Math.max(L.gutter + 1, xOfCycle(L, Math.floor(v.at)) + 1);
        const barRight = Math.min(L.width - 1, xOfCycle(L, Math.floor(v.at) + 1) - 1);
        const text = voicingBadgeText(v.label, barRight - barLeft, (s) => g.measureText(s).width);
        if (!text) continue;
        const baseX = xOfCycle(L, v.at);
        const w = g.measureText(text).width;
        const yRow = L.pitch.top + (L.pitch.hi - v.top) * L.pitch.rowH - 2;
        const placed = placeVoicingBadgeSafe(
          baseX,
          w,
          yRow,
          isDict,
          L.rulerHeight,
          L.width,
          L.height,
          L.rects,
          placedAbove,
          barRight,
          barLeft,
        );
        if (!placed) continue;
        const { x, y } = placed;
        // Repeated comping hits of the same chord within one bar are labelled once; every new bar or chord gets its label.
        if (
          (text === lastText && v.chord === lastChord && v.at - lastAt < 1 - 1e-6) ||
          x < lastRight + 4 ||
          y - L.rulerHeight < 10
        )
          continue;
        placedAbove.push(reserveBadgeBox({ x, y: y - 10, right: x + w + 4, bottom: y }));
        g.fillStyle = c.surface;
        g.fillRect(x, y - 10, w + 4, 10);
        g.fillStyle = isDict ? c.text2 : c.text;
        g.fillText(text, x + 2, y);
        lastRight = x + w + 4;
        lastText = text;
        lastChord = v.chord;
        lastAt = v.at;
        if (isDict) drawnDict = true;
      }
      g.restore();
    }
    // Wave 7, the microtiming view: from the grid place to the note, the distance in ms once per track (or when offset shifts)
    const micro = p.track?.micro;
    if (micro && micro.marks.size > 0) {
      const labelled = new Set<string>();
      const lastLabelledMs = new Map<string, number>();
      for (const r of L.rects) {
        const mk = micro.marks.get(r.id);
        const e = model.byId.get(r.id);
        if (!mk || !e) continue;
        const xg = xOfCycle(L, mk.gridAt);
        const y = r.y + r.h / 2;
        g.save();
        g.strokeStyle = mk.kind === "swing" ? c.accent : c.issue;
        g.lineWidth = 1.5;
        g.beginPath();
        g.moveTo(xg, y - 4);
        g.lineTo(xg, y + 4);
        g.moveTo(xg, y);
        g.lineTo(r.x, y);
        g.stroke();
        const key = `${e.track}:${e.bar}`;
        const roundedMs = Math.round(mk.ms);
        const prevMs = lastLabelledMs.get(e.track);
        const sameOffset = prevMs !== undefined && Math.abs(roundedMs - prevMs) < 2;
        if (!labelled.has(key) && !sameOffset) {
          // On the note's own row, in the free space before where it should have started or after it ends:
          // above the note it sat on the note's degree label ("+48 ms" over "1 do"). With no free space on either
          // side the next note of the bar takes the label (the facts line under the roll says it in words).
          const text = `${mk.ms >= 0 ? "+" : "−"}${Math.round(Math.abs(mk.ms))} ms`;
          g.font = "bold 9px ui-monospace, monospace";
          const tw = g.measureText(text).width;
          const at = microLabelAt(L.rects, r, xg, tw, L.gutter, L.width, {
            top: L.rulerHeight + 1,
            bottom: L.height - 1,
            placed: placedAbove,
          });
          if (at) {
            labelled.add(key);
            lastLabelledMs.set(e.track, roundedMs);
            placedAbove.push(
              reserveBadgeBox({ x: at.x - 2, y: at.y - 6, right: at.x + tw + 2, bottom: at.y + 6 }),
            );
            g.fillStyle = c.surface;
            g.fillRect(at.x - 2, at.y - 6, tw + 4, 12);
            g.fillStyle = mk.kind === "swing" ? c.accent : c.issue;
            g.textBaseline = "middle";
            g.fillText(text, at.x, at.y);
          }
        }
        g.restore();
      }
    }

    // pushes against the grid: a bracket from where the note comes in to the beat it anticipates
    const pushes = beatGridOn || p.music?.pushes ? (p.music?.pushes ?? null) : null;
    if (pushes && pushes.size > 0) {
      const seen = new Set<string>();
      for (const r of L.rects) {
        const pm = pushes.get(r.id);
        if (!pm || pm.beat < L.from || pm.beat > L.to) continue;
        const xb = Math.round(xOfCycle(L, pm.beat)) + 0.5;
        // One bracket per pushed onset and row, not one per note of a chord drawn on the same row.
        const key = `${Math.round(r.x)}:${Math.round(r.y)}`;
        if (seen.has(key)) continue;
        seen.add(key);
        g.save();
        g.strokeStyle = c.issue;
        g.fillStyle = c.issue;
        g.lineWidth = 1.5;
        const y = r.y - 2.5;
        g.beginPath();
        g.moveTo(r.x, y + 3);
        g.lineTo(r.x, y);
        g.lineTo(xb, y);
        g.stroke();
        // the beat it comes in ahead of: a tick through the note
        g.setLineDash([2, 2]);
        g.beginPath();
        g.moveTo(xb, y);
        g.lineTo(xb, r.y + r.h + 2);
        g.stroke();
        g.restore();
      }
    }

    // the key lens: a line through the roll where the key changes
    for (const k of p.music?.keys ?? []) {
      if (!k.change || k.from <= L.from || k.from >= L.to) continue;
      const x = Math.round(xOfCycle(L, k.from)) + 0.5;
      g.save();
      g.strokeStyle = c.blue;
      g.lineWidth = 2;
      g.setLineDash([6, 3]);
      g.beginPath();
      g.moveTo(x, 0);
      g.lineTo(x, L.height);
      g.stroke();
      g.restore();
    }

    // the bass-role lens: R, 5, 8, 3, 7 or → cleanly placed under, inside (right edge), above, or beside each bass note
    if (p.bassMarks && p.bassMarks.size > 0) {
      const pitchBottom = L.pitch ? L.pitch.top + L.pitch.rows.length * L.pitch.rowH : L.height;
      for (const r of L.rects) {
        const m = p.bassMarks.get(r.id);
        if (!m || r.kind !== "note") continue;
        g.save();
        g.font = "bold 9px ui-monospace, monospace";
        g.textBaseline = "middle";
        const w = g.measureText(m.tag).width + 6;
        const guideReserve = p.music?.guide?.marks.has(r.id) ? 14 : 0;
        const pill = placeBassRolePill(
          r,
          w,
          pitchBottom,
          placedAbove,
          L.rects,
          L.rulerHeight,
          L.gutter,
          L.width,
          guideReserve,
        );
        if (pill) {
          placedAbove.push(pill.box);
          g.fillStyle = c.surface;
          g.globalAlpha = 0.9;
          roundRect(g, pill.x, pill.y - pill.h / 2, w, pill.h, 3);
          g.fill();
          g.globalAlpha = 1;
          g.strokeStyle = m.role === "approach" ? c.accent : c.text3;
          g.lineWidth = 1;
          g.stroke();
          g.fillStyle = c.text;
          g.fillText(m.tag, pill.x + 3, pill.y + 0.5);
        }
        g.restore();
      }
    }

    // the range lens: a flag over each line's high point, a mark under its low point
    for (const line of p.ranges ?? []) {
      const hi = L.rects.find((r) => r.id === line.high.id);
      const lo = L.rects.find((r) => r.id === line.low.id);
      g.save();
      g.fillStyle = c.accent;
      if (hi) {
        g.beginPath();
        g.moveTo(hi.x + hi.w / 2 - 5, hi.y - 3);
        g.lineTo(hi.x + hi.w / 2 + 5, hi.y - 3);
        g.lineTo(hi.x + hi.w / 2, hi.y - 9);
        g.closePath();
        g.fill();
      }
      if (lo && line.span > 0) {
        g.beginPath();
        g.moveTo(lo.x + lo.w / 2 - 5, lo.y + lo.h + 3);
        g.lineTo(lo.x + lo.w / 2 + 5, lo.y + lo.h + 3);
        g.lineTo(lo.x + lo.w / 2, lo.y + lo.h + 9);
        g.closePath();
        g.fill();
      }
      g.restore();
    }

    // the loop region: dim what will not play, bracket what will
    if (p.loop) {
      const x0 = Math.max(L.gutter, xOfCycle(L, Math.max(L.from, p.loop.from)));
      const x1 = Math.min(L.width, xOfCycle(L, Math.min(L.to, p.loop.from + p.loop.bars)));
      g.fillStyle = c.surface;
      g.globalAlpha = 0.6;
      if (x0 > L.gutter) g.fillRect(L.gutter, L.rulerHeight, x0 - L.gutter, L.height - L.rulerHeight);
      if (x1 < L.width) g.fillRect(x1, L.rulerHeight, L.width - x1, L.height - L.rulerHeight);
      g.globalAlpha = 1;
      if (x1 > x0) {
        g.strokeStyle = c.accent;
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(x0 + 1, L.rulerHeight - 1);
        g.lineTo(x0 + 1, 1);
        g.lineTo(x1 - 1, 1);
        g.lineTo(x1 - 1, L.rulerHeight - 1);
        g.stroke();
        g.lineWidth = 1;
      }
    }

    // bar-level issue markers on the ruler
    for (const m of p.barMarks ?? []) {
      const at = m.bar - (model.pickup ? 0 : 1) + ((m.beat ?? 1) - 1) / model.meter.unitsPerBar;
      if (at < L.from || at > L.to) continue;
      const x = xOfCycle(L, at);
      g.fillStyle = c.issue;
      g.beginPath();
      g.moveTo(x - 5, 2);
      g.lineTo(x + 5, 2);
      g.lineTo(x, L.rulerHeight - 3);
      g.closePath();
      g.fill();
    }

    // playhead
    const f = clock.get();
    if (f.playing) {
      const at = playheadCycle(f.audibleCycle, model.bars);
      if (at >= L.from && at <= L.to) {
        const x = Math.round(xOfCycle(L, at)) + 0.5;
        g.strokeStyle = c.accent;
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(x, 0);
        g.lineTo(x, L.height);
        g.stroke();
      }
    }
    if (canvas.dataset) {
      const nextPlayhead = f.playing ? playheadCycle(f.audibleCycle, model.bars).toFixed(3) : "";
      if (canvas.dataset.playhead !== nextPlayhead) canvas.dataset.playhead = nextPlayhead;
      const nextCounts = counts.join(" ");
      if (canvas.dataset.counts !== nextCounts) canvas.dataset.counts = nextCounts;
    }
  }, [model, clock, inputs, loudest, hasDegreeLine, keyChanges]);

  const invalidate = useCallback(() => {
    if (frame.current) return;
    frame.current = requestAnimationFrame(draw);
  }, [draw]);

  const autoScrolledRef = useRef<string | null>(null);
  useLayoutEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap || (!layout.pitch && !layout.drums)) return;
    if (wrap.scrollHeight <= wrap.clientHeight + 1) return;
    const key = `${props.scrollKey ?? ""}|${props.focusTrack ?? ""}`;
    if (autoScrolledRef.current === key) return;
    const canvas = canvasRef.current;
    const plot = canvas?.offsetParent as HTMLElement | null;
    const offsetTop =
      (plot && plot !== wrap && wrap.contains(plot) ? plot.offsetTop : 0) + (canvas?.offsetTop ?? 0);
    const headH = wrap.querySelector<HTMLElement>(".oak-view-head")?.offsetHeight ?? 0;
    const target = rollFocusScrollTop(
      layout,
      model.events,
      wrap.clientHeight,
      wrap.scrollHeight,
      offsetTop,
      props.focusTrack,
      headH,
    );
    if (target !== null) {
      wrap.scrollTop = target;
      autoScrolledRef.current = key;
    }
  }, [layout, model.events, props.scrollKey, props.focusTrack]);

  useEffect(() => {
    invalidate();
  }, [
    invalidate,
    layout,
    props.ghosts,
    props.barMarks,
    props.loop?.from,
    props.loop?.bars,
    props.color,
    props.labels,
    props.noteLabels,
    props.silenced,
    props.chordTones,
    props.ranges,
    props.bassMarks,
    props.blueNotes,
    props.music,
    props.track,
  ]);
  useEffect(
    () =>
      bus.subscribe((s) => {
        busState.current = s;
        // Mirrors of the bus on the DOM: tests and the a11y tree read what the roll lights, in the same tick.
        const el = wrapRef.current;
        if (el) {
          el.dataset.active = [...s.playing].sort().join(" ");
          el.dataset.selected = s.selected.events.join(" ");
        }
        invalidate();
      }),
    [bus, invalidate],
  );
  useEffect(
    () =>
      clock.subscribe((f) => {
        const pageBars = propsRef.current.followBars;
        if (pageBars && pageBars > 0 && followRef.current) {
          const next = f.playing
            ? (followWindow(content, pageBars, {
                playhead: playheadCycle(f.audibleCycle, model.bars),
                page: 0,
              })?.page ?? null)
            : null;
          if (next !== playPageRef.current) {
            playPageRef.current = next;
            setPlayPage(next);
            setHeldPage(null);
            if (next !== null) setManualPage(next);
          }
        }
        invalidate();
      }),
    [clock, invalidate, content, model.bars],
  );
  useEffect(() => {
    const mo = new MutationObserver(() => {
      colorsRef.current = null;
      themeRef.current = null;
      invalidate();
    });
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => {
      mo.disconnect();
      if (frame.current) cancelAnimationFrame(frame.current);
      frame.current = 0;
    };
  }, [invalidate]);

  // During an authored feature reveal the printed degrees can be available
  // before the global lens. The table must still read those same values.
  const hoverLabels = props.hover
    ? { ...props.hover, degree: props.hover.degree || !!stacks }
    : { degree: true, solfege: true };
  const pointAt = (ev: React.MouseEvent<HTMLCanvasElement>) => {
    const r = ev.currentTarget.getBoundingClientRect();
    return { x: ev.clientX - r.left, y: ev.clientY - r.top };
  };
  const onMove = (ev: React.MouseEvent<HTMLCanvasElement>) => {
    const pt = pointAt(ev);
    const id = hitTest(layout, pt.x, pt.y, stacks?.stacks);
    if (id) {
      const e = model.byId.get(id);
      bus.hover({ events: [id] }, "roll");
      if (e) {
        const text = tooltipText(
          {
            midi: e.midi,
            track: e.track,
            bar: e.bar,
            beatLabel: e.beatLabel,
            ...(e.s === undefined ? {} : { s: e.s }),
            ...(e.chordSymbol === undefined ? {} : { chordSymbol: e.chordSymbol }),
            label: e.label,
          },
          model.key,
          hoverLabels,
        );
        const role = props.chordTones?.marks.get(id)?.role;
        const bass = props.bassMarks?.get(id);
        const blue = props.blueNotes?.get(id);
        const guide = props.music?.guide?.marks.get(id);
        const mode = props.music?.modeTones?.get(id);
        const push = props.music?.pushes?.get(id);
        const ghost = props.music?.ghosts?.has(id);
        const tension = props.track?.tensions?.get(id);
        const timing = props.track?.micro?.marks.get(id);
        const voiced = props.track?.voicings?.find((v) => v.ids.includes(id));
        setTip({
          x: pt.x,
          y: pt.y,
          text: [
            text,
            role && role !== "no-chord" ? ROLE_WORDS[role] : null,
            bass ? `bass: ${bass.words}` : null,
            blue ? blueWords(blue) : null,
            guide ? `guide tone: ${guide.words}` : null,
            mode ? `${mode.display}: the colour note of ${mode.mode}` : null,
            push ? pushWords(push, model.meter.unitsPerBar) : null,
            ghost ? "ghost note: played very quietly" : null,
            tension ? tension.words : null,
            voiced
              ? `voicing: ${voiced.label}${voiced.roles ? ` (${voiced.roles} from the bottom)` : ""} over ${voiced.chord}`
              : null,
            timing
              ? `${Math.round(Math.abs(timing.ms))} ms ${timing.ms >= 0 ? "behind" : "ahead of"} ${timing.kind === "swing" ? "its straight place (swing)" : "the grid"}`
              : null,
          ]
            .filter(Boolean)
            .join(" · "),
        });
      }
    } else {
      if (bus.get().hover.source === "roll") bus.hover(null, "roll");
      setTip(null);
    }
  };
  const onLeave = () => {
    if (bus.get().hover.source === "roll") bus.hover(null, "roll");
    setTip(null);
  };
  const onClick = (ev: React.MouseEvent<HTMLCanvasElement>) => {
    const pt = pointAt(ev);
    const id = hitTest(layout, pt.x, pt.y, stacks?.stacks);
    if (!id) {
      bus.select(null, "roll");
      return;
    }
    const e = model.byId.get(id);
    if (ev.altKey && e) {
      props.onAudition?.(e);
      return;
    }
    bus.select({ events: [id] }, "roll");
  };

  const guideVoices = props.music?.guide?.lines ?? [];
  const guideLines = guideVoices.map(guideLineText).filter((t) => t.includes("→"));
  const guideSummary = guideLineLabels(guideVoices);

  return (
    <div className="oak-roll" ref={wrapRef} data-testid="piano-roll">
      <div className="oak-view-head" data-has-guide={steps?.size ? true : undefined}>
        {props.title ? <span className="oak-view-title">{props.title}</span> : null}
        {follow ? (
          <span className="oak-roll-pager" data-testid="roll-pager">
            <button
              type="button"
              className="oak-link-button"
              aria-label="Roll: earlier bars"
              disabled={follow.page <= 0 || playPage !== null}
              onClick={() => setManualPage(Math.max(0, follow.page - 1))}
            >
              ‹
            </button>
            <span aria-live="polite">
              {model.pickup && !follow.window[0]
                ? "Pickup + bars 1"
                : `Bars ${follow.window[0] + (model.pickup ? 0 : 1)}`}
              –{follow.window[0] + follow.window[1] - (model.pickup ? 1 : 0)} of{" "}
              {content[1] - (model.pickup ? 1 : 0)}
            </span>
            <button
              type="button"
              className="oak-link-button"
              aria-label="Roll: later bars"
              disabled={follow.page >= follow.pages - 1 || playPage !== null}
              onClick={() => setManualPage(Math.min(follow.pages - 1, follow.page + 1))}
            >
              ›
            </button>
          </span>
        ) : props.pickupStart ? (
          <span className="oak-roll-fact">{phraseLength(model.bars, true)}</span>
        ) : null}
        {props.chordTones ? (
          <span className="oak-roll-fact oak-chord-count" tabIndex={-1} data-testid="chord-tone-pct">
            {props.chordTones.percent === null
              ? "Play a melody on the strong beats to hear how it fits the chords"
              : `Chord tones on strong beats: ${props.chordTones.strong?.chordTones ?? 0} of ${props.chordTones.strong?.total ?? 0} · ${props.chordTones.percent}%`}
          </span>
        ) : null}
        {props.ranges && props.ranges.length > 0 ? (
          <span className="oak-roll-fact" data-testid="range-facts">
            {props.ranges.map((r) => rangeText(r, model)).join(" · ")}
          </span>
        ) : props.ranges ? (
          <span className="oak-roll-fact" data-testid="range-facts">
            No melody line to measure yet
          </span>
        ) : null}
        {guideLines.length > 0 ? (
          <span
            className="oak-roll-fact"
            data-testid="guide-facts"
            title={`Guide tones: ${guideSummary.join(" · ")}`}
          >
            Guide tones: {guideLineLabels(guideVoices, true).join(" · ")}
          </span>
        ) : null}
        {props.music?.grid ? (
          <span className="oak-roll-fact oak-roll-fact--wrap" data-testid="beat-grid-facts">
            {props.music.grid.text}
          </span>
        ) : null}
        {props.stale ? (
          <span className="oak-badge" data-testid="roll-stale">
            {props.stale}
          </span>
        ) : null}
        {steps?.size ? (
          <button
            type="button"
            className="oak-link-button oak-scale-toggle"
            aria-expanded={guideOpen}
            onClick={() => setGuideChoice(!guideOpen)}
          >
            Code and degrees
          </button>
        ) : null}
        <button
          type="button"
          className="oak-link-button"
          aria-pressed={table}
          onClick={() => setTable((t) => !t)}
        >
          Notes table
        </button>
      </div>
      {props.ribbon ? (
        <SectionRibbon
          {...props.ribbon}
          {...(follow && props.followBars
            ? {
                onReveal: (bar: number) => {
                  const page = Math.max(
                    0,
                    Math.min(follow.pages - 1, Math.floor((bar - content[0]) / (props.followBars as number))),
                  );
                  if (playPage !== null) setHeldPage(page);
                  else setManualPage(page);
                },
              }
            : {})}
          axis={{
            left: layout.gutter,
            width: layout.width,
            from: layout.from,
            to: layout.to,
            xOf: (c) => xOfCycle(layout, c),
          }}
        />
      ) : null}
      {props.music?.keys && props.music.keys.length > 1 ? (
        <KeyRibbon
          spans={props.music.keys}
          currentBar={props.music.currentBar ?? null}
          pickup={props.chordBand?.pickup === true || props.ribbon?.pickup === true}
          axis={{
            left: layout.gutter,
            width: layout.width,
            from: layout.from,
            to: layout.to,
            xOf: (c) => xOfCycle(layout, c),
          }}
        />
      ) : null}
      {degrees && (
        <MelodyDegrees
          cells={degrees.cells}
          paired={paired}
          grouped={degrees.grouped}
          decorative={paired && (props.staffReadsMelody === true || table)}
          bus={bus}
          layout={layout}
          muted={props.silenced?.(degrees.track) ?? false}
        />
      )}
      <div className="oak-roll-plot">
        <canvas
          ref={canvasRef}
          className="oak-roll-canvas"
          style={{ height: layout.height }}
          role="img"
          aria-label={[
            `Piano roll, ${model.events.length} notes in ${phraseLength(model.bars, !!model.pickup)}`,
            keyChanges && layout.pitch && props.labels !== "none"
              ? degrees
                ? "Rows show pitch names. Melody degrees follow each bar’s key"
                : "Rows show pitch names"
              : null,
            props.drumLengths && layout.drums
              ? "Diamonds mark drum hits. Line length shows written duration"
              : null,
            guideLines.length > 0 ? `guide tones ${guideSummary.join("; ")}` : null,
            props.music?.grid ? props.music.grid.text : null,
          ]
            .filter(Boolean)
            .join(". ")}
          data-loop={props.loop ? `${props.loop.from}:${props.loop.bars}` : undefined}
          data-guide={props.music?.guide ? props.music.guide.marks.size : undefined}
          data-guide-lines={guideLines.length > 0 ? guideLines.join(" | ") : undefined}
          data-beat-grid={
            props.music?.grid ? (props.music.grid.compound ? "compound" : "triplets") : undefined
          }
          data-pushes={props.music?.pushes ? props.music.pushes.size : undefined}
          data-ghosts={props.music?.ghosts ? props.music.ghosts.size : undefined}
          data-mode-tones={props.music?.modeTones ? props.music.modeTones.size : undefined}
          data-tensions={
            props.track?.tensions
              ? [...props.track.tensions.values()].map((t) => (t.avoid ? `avoid ${t.tag}` : t.tag)).join(" ")
              : undefined
          }
          data-voicings={
            props.track?.voicings ? props.track.voicings.map((v) => v.label).join(" | ") : undefined
          }
          data-micro={props.track?.micro ? props.track.micro.marks.size : undefined}
          data-odd={props.track?.odd ? props.track.odd.count : undefined}
          onMouseMove={onMove}
          onMouseLeave={onLeave}
          onClick={onClick}
          data-testid="roll-canvas"
          data-notes={layout.rects.length}
          data-window={`${layout.from}-${layout.to}`}
        />
        {stacks && (
          <ChordDegrees
            stacks={stacks.stacks}
            bus={bus}
            muted={props.silenced?.(stacks.track) ?? false}
            decorative={table}
          />
        )}
      </div>
      {props.chordBand ? <ChordBand band={props.chordBand} layout={layout} /> : null}
      {props.chordBand && props.track?.jazz ? (
        <JazzRow
          regions={props.chordBand.regions}
          jazz={props.track.jazz.regions}
          show={props.track.jazz.show}
          subs={props.track.jazz.subs}
          twoFives={props.track.jazz.twoFives}
          axis={axisOf(layout)}
        />
      ) : null}
      {props.track?.clave ? (
        <ClaveStrip clave={props.track.clave} axis={axisOf(layout)} pickup={Boolean(model.pickup)} />
      ) : null}
      {props.track?.poly ? <PulseLanes poly={props.track.poly} axis={axisOf(layout)} /> : null}
      {props.track?.density ? <DensityStrip spans={props.track.density} axis={axisOf(layout)} /> : null}
      {props.track?.odd || props.track?.clave || (props.track?.micro?.tracks.length ?? 0) > 0 ? (
        // The track lenses' facts in words, under the roll where they have room (the head is the Wave 4–6 facts').
        <p className="oak-track-facts" data-testid="track-facts">
          {props.track?.odd ? <span data-testid="odd-meter-facts">{props.track.odd.text}</span> : null}
          {props.track?.clave ? <span data-testid="clave-facts">{props.track.clave.text}</span> : null}
          {props.track?.micro && props.track.micro.tracks.length > 0 ? (
            <span data-testid="micro-facts">{props.track.micro.tracks.map((t) => t.text).join(" · ")}</span>
          ) : null}
        </p>
      ) : null}
      {tip ? (
        <div ref={tipRef} className="oak-tooltip" role="tooltip" data-testid="roll-tooltip">
          {tip.text}
        </div>
      ) : null}
      {steps?.size && guideOpen ? <ScaleGuide steps={steps} bus={bus} audition={props.onAudition} /> : null}
      {table ? (
        <div className="oak-notes-scroll">
          <NotesTable model={model} bus={bus} show={hoverLabels} steps={steps?.size ? steps : null} />
        </div>
      ) : null}
    </div>
  );
}

/** The roll's time axis for the strips under it. */
function axisOf(layout: RollLayout) {
  return {
    left: layout.gutter,
    width: layout.width,
    from: layout.from,
    to: layout.to,
    xOf: (c: number) => xOfCycle(layout, c),
  };
}

/** The ruler's height when the beat grid writes its counts under the bar numbers. */
export const COUNT_RULER_PX = 32;

/**
 * How loud a hit is against the loudest of its line, 0.3 … 1; 1 for a line played at one level (within 10 %), so
 * only a line that uses `.velocity()` or a patterned `.gain()` is drawn by loudness.
 */
export function loudnessOf(gain: number, loudest: number): number {
  if (!(loudest > 0) || gain >= loudest * 0.9) return 1;
  return Math.max(0.3, Math.min(1, gain / loudest));
}

function shrink(r: RollRect, f: number): RollRect {
  const w = r.w * f;
  const h = r.h * f;
  return { ...r, x: r.x + (r.w - w) / 2, y: r.y + (r.h - h) / 2, w, h };
}

function rangeText(r: RangeLine, model: WorkbenchModel): string {
  const name = (midi: number) => pitchLabel(midi, model.key).display;
  return `${r.track}: ${name(r.low.midi)}–${name(r.high.midi)}, ${r.span} half step${r.span === 1 ? "" : "s"}, high point bar ${r.high.bar}`;
}

/** The visible labels sit at each note's pitch. Read in time order and
 * from the bottom of each chord up. The canvas keeps all pointer events. */
function ChordDegrees({
  stacks,
  bus,
  muted,
  decorative,
}: {
  stacks: DegreeStack[];
  bus: HighlightBus;
  muted: boolean;
  decorative: boolean;
}) {
  const subscribe = useCallback((cb: () => void) => bus.subscribe(cb), [bus]);
  const playing = useSyncExternalStore(subscribe, () => bus.get().playing);
  return (
    <ol
      className="oak-degree-stacks"
      aria-label={muted ? "Chord degrees, low to high, muted" : "Chord degrees, low to high"}
      aria-hidden={decorative || undefined}
      data-muted={muted || undefined}
    >
      {stacks.map(({ bar, beat, notes }) => (
        <li key={notes[0]?.id} aria-current={(!muted && notes.some((n) => playing.has(n.id))) || undefined}>
          <span className="sr-only">
            Bar {bar}, beat {beat}. Degrees{" "}
          </span>
          {notes.map(({ id, degree, x, y, w }, i) => (
            <span key={id}>
              {i > 0 && <span className="sr-only">, </span>}
              <span
                className="oak-degree-note"
                data-note={id}
                data-playing={(!muted && playing.has(id)) || undefined}
                style={{ left: x, top: y, width: w }}
              >
                {degree}
              </span>
            </span>
          ))}
        </li>
      ))}
    </ol>
  );
}

/** Keep the moving highlight separate from the learner's selection. Do not announce every note. */
function MelodyDegrees({
  cells,
  paired,
  grouped,
  decorative,
  bus,
  layout,
  muted,
}: {
  cells: DegreeCell[];
  paired: boolean;
  grouped: boolean;
  decorative: boolean;
  bus: HighlightBus;
  layout: RollLayout;
  muted: boolean;
}) {
  const subscribe = useCallback((cb: () => void) => bus.subscribe(cb), [bus]);
  const active = useSyncExternalStore(subscribe, () => {
    const playing = bus.get().playing;
    return cells.find((c) => playing.has(c.id))?.id;
  });
  const bars = useMemo(() => {
    if (!grouped) return null;
    const groups = new Map<number, DegreeCell[]>();
    for (const cell of cells) {
      const bar = groups.get(cell.bar);
      if (bar) bar.push(cell);
      else groups.set(cell.bar, [cell]);
    }
    return [...groups];
  }, [grouped, cells]);
  const note = (c: DegreeCell) => {
    const Tag = grouped ? "span" : "li";
    return (
      <Tag
        key={c.id}
        className="oak-degree-note"
        data-note={c.id}
        aria-current={!muted && active === c.id ? true : undefined}
        style={grouped ? undefined : { left: c.x, width: c.w }}
      >
        <span className="sr-only">
          Bar {c.bar}, beat {c.beat}, degree{" "}
        </span>
        <span className="oak-degree-number">{c.degree}</span>
        {c.syllable && <span className="oak-degree-syllable"> {c.syllable}</span>}
      </Tag>
    );
  };
  return (
    <ol
      className="oak-degree-line"
      aria-label={muted ? "Melody degrees, muted" : "Melody degrees"}
      aria-hidden={decorative || undefined}
      data-paired={paired || undefined}
      data-grouped={grouped || undefined}
      data-muted={muted || undefined}
    >
      {bars ? (
        bars.map(([number, notes]) => (
          <li key={number} className="oak-degree-bar">
            <span aria-hidden>Bar {number}</span>
            {notes.map(note)}
          </li>
        ))
      ) : (
        <>
          <li className="oak-degree-gutter" aria-hidden style={{ width: layout.gutter }}>
            Degree
            {paired && <span>Solfège</span>}
          </li>
          {cells.map(note)}
        </>
      )}
    </ol>
  );
}

/**
 * True when a chord region's visible text fits inside its box with a 2 px right margin.
 * Checks both `scrollWidth <= clientWidth` and every visible child's bounding box so subpixel
 * overflow or webfont glyph overhang never clips the end of a chord name (e.g. `IIImaj7`).
 */
export function fitsChordRegion(li: HTMLElement): boolean {
  if (li.scrollWidth > li.clientWidth) return false;
  const box = li.getBoundingClientRect();
  if (box.width > 0) {
    const maxRight = box.right - 2;
    for (const child of li.children) {
      const rect = child.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) continue;
      if (rect.right > maxRight) return false;
    }
  }
  return true;
}

/** Assigns the loosest `data-fit` tier that keeps every chord region's visible text unclipped. */
export function measureChordBand(
  ul: HTMLElement | null,
  band: Pick<ChordBandProps, "symbols" | "romans">,
): void {
  for (const li of ul?.querySelectorAll<HTMLElement>("li.oak-chord-region") ?? []) {
    li.dataset.fit = "all";
    if (fitsChordRegion(li)) continue;
    // Wave 6: the arrow's target and the "borrowed" word go first (the border and the title still say them).
    li.dataset.fit = "rn";
    if (fitsChordRegion(li)) continue;
    // Keep both chord symbol and Roman numeral together in compact type (e.g. "E♭ ♭III") before dropping the numeral.
    if (
      band.symbols &&
      band.romans &&
      li.querySelector(".oak-chord-symbol") &&
      li.querySelector(".oak-chord-rn")
    ) {
      li.dataset.fit = "rn-compact";
      if (fitsChordRegion(li)) continue;
    }
    // When chord symbols are on, keep symbols consistently visible before falling back to numeral-only.
    if (band.symbols && li.querySelector(".oak-chord-symbol")) {
      li.dataset.fit = "symbol";
      if (fitsChordRegion(li)) continue;
      li.dataset.fit = "compact";
      if (fitsChordRegion(li)) continue;
    }
    if (band.romans && li.querySelector(".oak-chord-rn")) {
      li.dataset.fit = "numeral";
      if (fitsChordRegion(li)) continue;
      li.dataset.fit = "numeral-compact";
      if (fitsChordRegion(li)) continue;
    }
    li.dataset.fit = "none";
  }
}

/** The chord band (DOM, so its labels are text): regions placed with the roll's own time axis. */
function ChordBand({ band, layout }: { band: ChordBandProps; layout: RollLayout }) {
  const [theme, setTheme] = useState<ThemeName>(() => themeOf(document.documentElement));
  const [fontsTick, setFontsTick] = useState(0);
  useEffect(() => {
    const mo = new MutationObserver(() => setTheme(themeOf(document.documentElement)));
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => mo.disconnect();
  }, []);
  // Re-evaluate fit tiers once webfonts finish loading (metric shifts can turn a fitting label into overflow).
  useEffect(() => {
    const fonts = document.fonts;
    if (!fonts) return;
    let alive = true;
    const bump = () => {
      if (alive) setFontsTick((n) => n + 1);
    };
    void fonts.ready.then(bump);
    fonts.addEventListener?.("loadingdone", bump);
    return () => {
      alive = false;
      fonts.removeEventListener?.("loadingdone", bump);
    };
  }, []);
  const visible = band.regions.filter((r) => r.to > layout.from + 1e-9 && r.from < layout.to - 1e-9);
  // Never clip a chord name ("C♯m7" might look like "C"). In a long arrangement a bar can
  // be too narrow for both labels. Keep the requested numeral visible if it fits on its own.
  // The title and accessible name always retain the complete reading.
  const ref = useRef<HTMLUListElement>(null);
  useLayoutEffect(() => {
    measureChordBand(ref.current, band);
  }, [layout.width, layout.from, layout.to, band, theme, fontsTick]);
  return (
    <ul
      ref={ref}
      className="oak-chord-band"
      style={{ height: CHORD_BAND_PX, width: layout.width }}
      aria-label={band.source === "band" ? "Chords of the Band" : "Chords"}
      data-testid="chord-band"
      data-source={band.source}
    >
      <li className="oak-chord-band-gutter" style={{ width: layout.gutter }} aria-hidden>
        {band.source === "band" ? "Band" : "Chords"}
      </li>
      {visible.map((r, vi) => {
        const nextFrom = visible[vi + 1]?.from ?? Math.floor(r.from) + 1;
        // Extend short staccato comping hits across trailing same-bar silence up to the next chord so symbols fit.
        const displayTo = Math.max(r.to, Math.min(nextFrom, Math.floor(r.from) + 1));
        const left = Math.max(layout.gutter, xOfCycle(layout, r.from));
        const right = Math.min(layout.width, xOfCycle(layout, displayTo));
        const fn = band.fn && r.fn ? r.fn : null;
        const st = fn && fn !== "chromatic" ? functionStyle(fn, theme) : null;
        const text = [band.symbols ? r.symbol : null, band.romans ? r.rn : null].filter(Boolean);
        const jazz = band.jazz?.[band.regions.indexOf(r)] ?? null;
        const shown = jazz && jazz !== r.symbol ? jazz : r.symbol;
        // Wave 6: an applied chord points at its target, a borrowed chord says where it comes from (numerals on).
        const bc = band.chords?.[band.regions.indexOf(r)] ?? null;
        const arrow = band.romans && r.rn && bc?.arrow ? bc.arrow : null;
        const lent = band.romans && r.rn && bc?.borrowed ? bc.borrowed : null;
        const said = [
          band.symbols ? (shown !== r.symbol ? `${shown} (${r.symbol})` : r.symbol) : null,
          band.romans && r.rn ? r.rn : null,
          arrow
            ? arrow.resolves
              ? `points at ${arrow.target} and resolves to it`
              : `points at ${arrow.target}, which does not follow`
            : null,
          lent,
          fn ? FN_WORDS[fn] : null,
        ]
          .filter(Boolean)
          .join(", ");
        return (
          <li
            key={`${r.slot}-${r.from}`}
            className={`oak-chord-region${fn ? ` oak-chord-region--fn` : ""}${fn === "chromatic" ? " oak-chord-region--chromatic" : ""}${arrow ? " oak-chord-region--applied" : ""}${lent ? " oak-chord-region--borrowed" : ""}${bc?.reduced ? " oak-chord-region--quiet" : ""}`}
            data-kind={bc?.kind ?? undefined}
            data-target={arrow ? arrow.target : undefined}
            data-resolves={arrow ? (arrow.resolves ? "1" : "0") : undefined}
            data-borrowed={lent ? "1" : undefined}
            data-reduced={bc?.reduced ? "1" : undefined}
            style={{
              left,
              width: Math.max(2, right - left - 1),
              ...(st ? { background: st.fill, color: st.label, borderColor: st.outline ?? st.fill } : {}),
            }}
            title={said}
            aria-label={`Bar ${Math.floor(r.from) + (band.pickup ? 0 : 1)}: ${said}`}
            data-symbol={r.symbol}
            data-jazz={jazz ?? undefined}
            data-rn={r.rn ?? undefined}
            data-fn={r.fn ?? undefined}
          >
            {text.length > 0 ? (
              <>
                {band.symbols ? <b className="oak-chord-symbol">{shown}</b> : null}
                {band.romans && r.rn ? <span className="oak-chord-rn">{r.rn}</span> : null}
                {arrow ? (
                  <span className="oak-chord-arrow" data-resolves={arrow.resolves ? "1" : "0"} aria-hidden>
                    {arrow.resolves ? "→" : "⇢"} {arrow.target}
                  </span>
                ) : null}
                {lent ? (
                  <span className="oak-chord-lent" aria-hidden>
                    borrowed
                  </span>
                ) : null}
              </>
            ) : fn ? (
              <b className="oak-chord-symbol">{fn === "chromatic" ? "·" : fn}</b>
            ) : null}
            {fn && text.length > 0 && fn !== "chromatic" ? <span className="oak-chord-fn">{fn}</span> : null}
          </li>
        );
      })}
    </ul>
  );
}

function degreeKey(midi: number, model: WorkbenchModel): string {
  return pitchLabel(midi, model.key).degree?.raw ?? "";
}

/** Accessibility: the roll as a table (bar, beat, part, degree, syllable, note, duration). */
function NotesTable({
  model,
  bus,
  show,
  steps,
}: {
  model: WorkbenchModel;
  bus: HighlightBus;
  show: { degree: boolean; solfege: boolean };
  steps: ReadonlyMap<string, ScaleStep> | null;
}) {
  const [focused, setFocused] = useState<string | null>(null);
  const current = focused && model.byId.has(focused) ? focused : model.events[0]?.id;
  const move = (event: React.KeyboardEvent<HTMLButtonElement>, i: number) => {
    const next =
      event.key === "ArrowDown"
        ? i + 1
        : event.key === "ArrowUp"
          ? i - 1
          : event.key === "Home"
            ? 0
            : event.key === "End"
              ? model.events.length - 1
              : null;
    if (next === null) return;
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.closest("tbody")?.rows.item(next)?.querySelector("button")?.focus();
  };
  return (
    <table className="oak-notes-table" data-testid="notes-table" aria-label="Piano roll notes">
      <caption>Use the up and down arrows to move between notes. Press Enter to select one.</caption>
      <thead>
        <tr>
          <th>Bar</th>
          <th>Beat</th>
          <th>Part</th>
          {steps ? (
            <th aria-label="Strudel n step">
              <code>n()</code>
            </th>
          ) : null}
          {show.degree ? <th>Degree</th> : null}
          {show.solfege ? <th>Syllable</th> : null}
          <th>Note</th>
          <th>Length</th>
        </tr>
      </thead>
      <tbody>
        {model.events.map((e, i) => (
          <tr key={e.id} onClick={() => bus.select({ events: [e.id] }, "roll")}>
            <td>{e.bar}</td>
            <td>{e.beatLabel}</td>
            <td>{e.track}</td>
            {steps ? (
              <td>
                <code>{steps.get(e.id)?.token ?? "—"}</code>
              </td>
            ) : null}
            {show.degree ? <td>{e.label?.degree?.label ?? "—"}</td> : null}
            {show.solfege ? <td>{e.label?.degree?.syllable || "—"}</td> : null}
            <td>
              <button
                type="button"
                className="oak-link-button"
                tabIndex={current === e.id ? 0 : -1}
                aria-label={`Select ${e.label?.display ?? e.s ?? "note"} on ${e.track}, bar ${e.bar}, beat ${e.beatLabel}`}
                onFocus={() => setFocused(e.id)}
                onKeyDown={(ev) => move(ev, i)}
              >
                {e.label?.display ?? e.s ?? "—"}
              </button>
            </td>
            <td>
              {e.durRat[0]}/{e.durRat[1]}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** An opaque chip of the roll's surface under a 9 px tag set with its bottom at `bottom` (the tag's font set). */
function tagChip(
  g: CanvasRenderingContext2D,
  text: string,
  x: number,
  bottom: number,
  surface: string,
): void {
  const prev = g.fillStyle;
  g.fillStyle = surface;
  g.fillRect(x - 1, bottom - 10, g.measureText(text).width + 2, 11);
  g.fillStyle = prev;
}

/** Pads a badge's horizontal reservation so adjacent tags/tensions (e.g. NCT, avoid 11, Ant in 7/8) keep crisp spacing without blocking vertical tier-2 stacking. */
export function reserveBadgeBox(box: LabelBox, padX = 2.5): LabelBox {
  return { x: box.x - padX, y: box.y, right: box.right + padX, bottom: box.bottom };
}

/**
 * Collision-strict wrapper around `placeVoicingLabel`: never allows a voicing badge (`close`, `drop2`, etc.)
 * to overlap an existing note label (e.g. `B♭4`) or note bar, nor clip past the ruler or bottom edge.
 */
export function placeVoicingBadgeSafe(
  baseX: number,
  textWidth: number,
  yRow: number,
  isDict: boolean,
  rulerHeight: number,
  rollWidth: number,
  rollHeight: number,
  rects: readonly RollRect[],
  placedLabels: readonly LabelBox[],
  barRight: number,
  barLeft: number,
): { x: number; y: number } | null {
  const chipW = textWidth + 4;
  const limit = Math.min(rollWidth, barRight);
  if (barLeft + chipW > limit) return null;

  const isClear = (lx: number, topY: number): boolean => {
    if (lx < barLeft - 1e-6 || lx + chipW > limit + 1e-6) return false;
    if (topY - 10 < rulerHeight || topY > rollHeight) return false;
    const hitLabel = placedLabels.some(
      (b) => lx < b.right + 2 && lx + chipW + 2 > b.x && topY - 10 < b.bottom + 1 && topY + 1 > b.y,
    );
    if (hitLabel) return false;
    const hitRect = rects.some(
      (o) => o.x < lx + chipW && o.x + o.w > lx && o.y - 2 < topY && o.y + o.h > topY - 10,
    );
    return !hitRect;
  };

  const primary = placeVoicingLabel(
    baseX,
    textWidth,
    yRow,
    isDict,
    rulerHeight,
    rollWidth,
    rects,
    placedLabels,
    barRight,
    barLeft,
  );
  if (primary && isClear(primary.x, primary.y)) return primary;

  const clampX = (raw: number) => Math.max(barLeft, Math.min(raw, limit - chipW));
  for (const cy of [yRow - 10, yRow]) {
    if (cy - 10 < rulerHeight || cy > rollHeight) continue;
    const candidates: number[] = [clampX(baseX)];
    for (const b of placedLabels) {
      if (cy - 10 < b.bottom + 1 && cy + 1 > b.y) {
        candidates.push(b.right + 4, b.x - chipW - 4);
      }
    }
    for (const o of rects) {
      if (o.y - 2 < cy && o.y + o.h > cy - 10) {
        candidates.push(o.x + o.w + 3, o.x - chipW - 3);
      }
    }
    for (const cx of candidates) {
      if (isClear(cx, cy)) return { x: cx, y: cy };
    }
  }
  return null;
}
