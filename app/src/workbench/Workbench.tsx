// <Workbench> (architecture §2.2, ux §3.4–§3.6): the Strudel editor (one EditorHandle from the adapter,
// mounted from an effect keyed on the editor ID: never an inline ref callback, spike S2), the TransportBar,
// the PianoRoll and the StaffView (stacked from 760 px, tabs below), an optional Keyboard and the
// FeedbackPanel, all linked through one HighlightBus per instance. The roll and the staff come from the
// static analysis path (the browser grader host), so they show code that has not been played; while it
// plays, the adapter's paint clock drives the playhead and the highlights.

import type { ChordLensId, LensId, LineLensId, MusicLensId, TrackLensId } from "@oak/api";
import {
  type CodeRange,
  type GradeResult,
  type HintLadder,
  type HintRung,
  type KeySpec,
  type LintContext,
  labelledLines,
  lineAt,
  type MeterSpec,
  type PickupSpec,
  type UnlockableId,
} from "@oak/content-kit";
import type { StaffKind } from "@oak/notation";
import {
  type BandSetup,
  type EditorHandle,
  type EditorOptions,
  type EvalOutcome,
  editorId,
  friendlyEvalError,
  type LessonCtx,
  type LiveHap,
  type MuteMap,
  NO_MUTES,
  type ScopePanel as ScopePanelId,
  type ScopeSource,
} from "@oak/strudel";
import { probeOf, type VisualProbe } from "@oak/strudel/probes";
import { METERS } from "@oak/theory";
import { CodeXml } from "lucide-react";
import {
  type CSSProperties,
  type ReactNode,
  type Ref,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import type { SectionLoop } from "../lib/form-view.ts";
import { FULL_HARMONY_DEPTH, type HarmonyDepth, harmonyDepth } from "../lib/harmony-lens.ts";
import { MUSIC_LENS_UNLOCKS, TRACK_LENS_GATES } from "../lib/lenses.ts";
import { performanceWindow } from "../lib/pickup.ts";
import { probeFromHaps, probeUnlocked, type ScopePanelHostProps } from "../lib/scope-panel.ts";
import {
  HIGHLIGHT_MS,
  TUTOR_BARS_EVENT,
  TUTOR_HIGHLIGHT_EVENT,
  TUTOR_SECTION_EVENT,
  type TutorHighlight,
} from "../tutor/context.ts";
import { IS_MAC } from "../ui/keys/KeymapProvider.tsx";
import { formatKeys } from "../ui/keys/keymap.ts";
import { ChartPanel } from "./ChartPanel.tsx";
import { BarReplay, ChordToneGuide, type PinnedBar } from "./ChordToneGuide.tsx";
import { CircleOfFifths } from "./CircleOfFifths.tsx";
import { WorkbenchClock } from "./clock.ts";
import { isColourMode, keyOfRibbon } from "./colour.ts";
import { applyDepth, depthKey } from "./depth.ts";
import { ABButtons, FeedbackPanel, InlineCode, viewOf } from "./FeedbackPanel.tsx";
import { FormMap } from "./FormMap.tsx";
import { ghostEvents, marksOf, unlocks } from "./feedback.ts";
import { chordTonePercent, rangeLines } from "./harmony.ts";
import { HighlightBus } from "./highlight-bus.ts";
import { Keyboard } from "./Keyboard.tsx";
import type { KeyExtras } from "./KeyExtras.tsx";
import { KeyPanel } from "./KeyPanel.tsx";
import { MODE_TOOLS } from "./key-extras.ts";
import { circleBar, sameKey } from "./key-tools.ts";
import { TYPING_MAP, typedMidi } from "./keyboard-layout.ts";
import { LiveTools, type LiveToolsApi } from "./LiveTools.tsx";
import { lensHelp, lensTab, lensView, revealLens } from "./lens-place.ts";
import { type LensSource, useAppLensSource, useLensSourceKind } from "./lens-source.tsx";
import { type StaffLabelMode, showsSwitcher, viewLabels } from "./lens-view.ts";
import { alternationBars, barOfCycle, swingBadges } from "./lines.ts";
import { pitchChoices } from "./live-score.ts";
import {
  clampRegion,
  defaultRegion,
  type LoopRegion,
  type RegionStep,
  regionLabel,
  stepRegion,
  tutorBarsRegion,
} from "./loop-math.ts";
import { Metronome } from "./metronome.ts";
import { activeAt, keyAtCycle, leadEvents, pieceKeys, type WorkbenchModel } from "./model.ts";
import {
  PianoRoll,
  type RollColorMode,
  type RollLabelMode,
  type RollMusic,
  type RollTrack,
} from "./PianoRoll.tsx";
import {
  chordDisplay,
  initialPanelState,
  PANEL_SWITCHES,
  type PanelId,
  type PanelState,
  panelAvailability,
  readStoredPanels,
  shouldAutoEnableTrackLens,
  writeStoredPanels,
} from "./panels.ts";
import { pieceSpan } from "./piece-span.ts";
import { defaultGutter, FOLLOW_PAGE_BARS, followBarsFor } from "./roll-layout.ts";
import { ProbeView, ScopePanel } from "./ScopePanel.tsx";
import { linearAxis, SectionRibbon } from "./SectionRibbon.tsx";
import { StaffView } from "./StaffView.tsx";
import { StudioDivider, studioSplit } from "./StudioDivider.tsx";
import { f0OfHap, probesInHap, sourceShapeSummary } from "./scope-view.ts";
import { useWorkbenchServices } from "./services.tsx";
import { chordHelp, soundHelp } from "./sound-help.ts";
import { TransportBar, type TransportLenses } from "./TransportBar.tsx";
import {
  DEVICE_LESSONS,
  JAZZ_GLYPHS_TOOL,
  PATTERNED_SWING_TOOL,
  TRACK_SWITCHES,
  TWO_FIVE_LESSON,
} from "./track-switches.ts";
import {
  isSilenced,
  nextPracticeTempo,
  type PracticeTempo,
  toggleMute,
  toggleSolo,
} from "./transport-math.ts";
import { tutorHighlightEvents } from "./tutor-highlight.ts";
import { useAB } from "./use-ab.ts";
import { useAnalysis } from "./use-analysis.ts";
import { useKeyPreview } from "./use-key-preview.ts";
import { useLoopPlayback } from "./use-loop.ts";
import { clampViews, isEarlyUnit, layoutFor, type MusicView, rollHeight, type ViewTab } from "./views.ts";

export interface WorkbenchFeedback {
  result: GradeResult | null;
  rung: HintRung;
  /** True once the step has passed: nothing is redacted. */
  passed?: boolean;
  ladder?: HintLadder | null;
  hintPending?: boolean;
  /** Pressing Hint (the server advances the rung: `steps.hint`). */
  onRequestHint?: () => void;
}

export interface WorkbenchMusic {
  model: WorkbenchModel;
  /** A roll question. null until the learner has chosen a hit, absent for ordinary code navigation. */
  pickedAnswer?: string | null;
  clock: WorkbenchClock;
  following: boolean;
  silenced(track: string): boolean;
  select(ids: string[]): void;
}

export interface WorkbenchEditor {
  code: string;
  readOnly: boolean;
  boxed: boolean;
  playing: boolean;
  unplayed: boolean;
  busy: boolean;
  replay(): void;
  setCode(code: string): void;
  boxCount: number;
  editBox(index: number): void;
  flash(ranges: readonly CodeRange[]): void;
}

/** A lesson's listening controls share the existing play button and the clock that moves the roll. */
export interface WorkbenchPlayback {
  muted: ReadonlySet<string>;
  playing: boolean;
  busy: boolean;
  toggle(): void;
  clock: WorkbenchClock;
  region: LoopRegion | null;
}

/** A host can audition the current draft with a temporary mix, using this Workbench's
 * own transport, loop and practice tempo. An audition is never reported as a Run. */
export interface WorkbenchListening {
  editor: EditorHandle | null;
  playing: boolean;
  busy: boolean;
  playedCode: string | null;
  model: WorkbenchModel | null;
  region: LoopRegion | null;
  temporaryMix: MuteMap | null;
  followDraft?(code: string, cycle: number | null, stop: () => void): void;
  mix(next: MuteMap | null): void;
  play(): Promise<boolean>;
  stop(): void;
}

export interface WorkbenchProps {
  /** Studio performance controls for a free editor. Never shown in a graded answer. */
  liveEditing?: boolean;
  /** A writing surface with a shared transport and adjustable score. */
  studio?: "default" | "compose";
  /** Editor slug: the editor ID is `oak_${id}_${n}_`. Unique per page. */
  id: string;
  n?: number;
  /** Initial (clean) code. A later change of this prop replaces the editor text. */
  code: string;
  lessonCtx: LessonCtx;
  /** The creator helper realm used for analysis of a walkthrough sketch. */
  prelude?: string;
  lint: LintContext;
  /** Display only. The editor, save and lint contexts keep the actual course unlocks. */
  displayTools?: ReadonlySet<string>;
  /** Spell out Play and Stop while leaving the same single transport in control. */
  playText?: boolean;
  /** Explore strong-beat tensions in an editable Studio sketch. */
  studyChords?: boolean;
  /** A learner who tries a chord can follow it to the roll without switching tool sets. */
  chordStudyRequest?: number;
  /** Which music views to show, in order. Default roll + staff. */
  views?: MusicView[];
  /** Space to try new pitches beyond the notes already in a Studio sketch. */
  exploreKeys?: boolean;
  /** A unit or lesson ID: U00–U04 show at most two of roll, staff and keyboard. */
  unit?: string;
  variant?: "full" | "compact" | "mini";
  readOnly?: EditorOptions["readOnly"];
  /** Hidden backing tracks (mutable, never editable). */
  band?: BandSetup | null;
  /**
   * The roll's colours and labels. Naming `labels` (a lesson step's `ui.rollLabels`) makes the content decide:
   * the lenses do not apply and their switches are hidden. Without it the shared lenses decide (Wave 3).
   */
  roll?: {
    color?: RollColorMode;
    labels?: RollLabelMode;
    /** Link n() to the degree and pitch of each visible note. Lesson hosts opt in. */
    scaleGuide?: "open" | "available" | "off";
    /** Repeat a visible melody's paired labels without opening the code guide. */
    readMelody?: boolean;
    /** An investigation may ask for the interval. Keep the keys and degrees, omit the measurement. */
    compareKeys?: boolean;
    drumLengths?: boolean;
  };
  /**
   * The staff and its lines; `labels` (a step's `ui.staffLabels`) makes the content decide, as for the roll.
   * `kind: "lead"` shows the staff as a lead sheet (a step's `panels.staff: "lead"`, U07.L09).
   */
  staff?: { kind?: StaffKind; labels?: StaffLabelMode };
  /** Explicit authored lead-sheet chord chart (1-based bars, 0 = pickup) and optional title (U07.L09). */
  leadSheet?: {
    chart?: readonly { bar: number; beat: number; symbol: string }[];
    title?: string;
  };
  /** A declared pickup (contracts §6.11): bar 0 is the pickup bar on the staff, the lead sheet and the chord band. */
  pickup?: PickupSpec | null;
  /**
   * Draw the editable regions of a code-modify step as target boxes, redrawn after every edit from the editor's
   * live ranges (`EditorHandle.editableRanges()`, wave4.md §3.5). Default off.
   */
  targetRegions?: boolean;
  /**
   * The lens source: by default the app's shared lenses (under a QueryClient) or a `WorkbenchLensProvider`;
   * `null` turns the lenses off (the Wave 2 labels).
   */
  lenses?: LensSource | null;
  /** Offer the key-signature panel and the circle of fifths once unlocked (lens mode, not mini). Default true. */
  panels?: boolean;
  /** The tab shown first when roll and staff are tabbed (narrow or short): default the roll. */
  initialTab?: ViewTab;
  /**
   * Panels open at first (the Toolbox's feature pages; a lesson step's `ui.initialPanels` through
   * `initialPanelsOf` in app/src/lib/panels.ts); otherwise the viewer's last choice. Wave 4 widens the IDs to
   * content-kit `WorkbenchPanelId`; a panel the Workbench does not draw yet is ignored.
   */
  initialPanels?: Partial<Record<PanelId, boolean>>;
  feedback?: WorkbenchFeedback;
  /** A/B target, played as hidden code. */
  target?: { code: string; audible: "always" | "fromHint2" | "never" } | null;
  /** The sound the keyboard and Alt+click audition with. Default "piano". */
  auditionSound?: string;
  analysisDebounceMs?: number;
  onChange?(code: string): void;
  onEvaluated?(outcome: EvalOutcome): void;
  /** Mirrors editor and loop play/stop, including keyboard shortcuts and panic. */
  onPlaybackChange?(playing: boolean): void;
  /** A known recording or arrangement owns its rests at either end. */
  fullSpan?: boolean;
  onModel?(model: WorkbenchModel): void;
  /** Called once static analysis settles (model or error) so hosts can avoid contending with the initial run. */
  onAnalyzed?(): void;
  /** A lesson asks for one note on this very view. Reading the code or following playback never answers. */
  point?: { source: "roll" | "staff"; id: string | null; onPick(id: string): void };
  /** Start playing as soon as the editor exists (Listen QA). */
  autoPlay?: boolean;
  playbackHeader?(playback: WorkbenchPlayback): ReactNode;
  listeningRef?: Ref<WorkbenchListening>;
  /** A host's guide to the code currently in the editor. */
  editorHeader?(editor: WorkbenchEditor): ReactNode;
  /** A host's view of the music, linked to the editor and the same playback clock. */
  musicHeader?(music: WorkbenchMusic): ReactNode;
  /** Extra controls rendered at the end of the transport row. */
  toolbar?: ReactNode;
  /**
   * Names of the A/B sides when the target is not a grading target (Studio's "this version" against an
   * earlier one). With these and no `feedback`, a plain A/B strip replaces the feedback panel.
   */
  abLabels?: { a: string; b: string };
  /** Loop region and metronome (ux §7.10 `L`, `[`/`]`, `M`). Default on, except in the mini variant. */
  loopControls?: boolean;
  /** A free sketch may regroup an odd meter for the metronome, roll and staff. */
  countGuide?: { meter: MeterSpec; change?(grouping: number[]): void };
  /**
   * `minimal`: the transport keeps play/stop, the bar counter and the mute chips only (no tempo, metre, key,
   * practice speed, solo or read-only badge): onboarding's first loop, before any of those words are taught.
   */
  transport?: "full" | "minimal" | "first";
  /** One shortcut beside the beginner's count, e.g. Studio's band settings. */
  transportAction?: ReactNode;
  /** Long loops: the roll shows this many bars at a time and follows the playhead. Default 16; 0 = off. */
  rollFollowBars?: number;
  /**
   * Follow the tutor's bar references (`[[bars 2-3]]` → `TUTOR_BARS_EVENT`): loop those bars here. For the one
   * Workbench a surface writes in (Studio, the capstone, a lesson's Make). Default off.
   */
  tutorBars?: boolean;
  /** The loop region changed (on/off or bars), e.g. to remember it. */
  onLoopChange?(loop: { on: boolean; region: LoopRegion }): void;
  /** Mutes to start with (a sketch's saved Band mutes). Read when the editor is created. */
  initialMutes?: MuteMap;
  /** The learner changed a mute or solo chip. */
  onMutes?(mutes: MuteMap): void;
  /**
   * Wave 5 (wave5.md §4.4): the scope panel a lesson step asks for, `scopePanelOf(step.ui, outcome.panels)` — its
   * panels (wave, spectrum), its source (the master bus or one track) and its probe (filter, envelope, harmonics).
   * Without it the lenses decide (the panel switches, and the code's own `.scope()` / `.fscope()`).
   */
  scopePanel?: ScopePanelHostProps | null;
  /**
   * Probes to draw beside the code whatever the panels (a Toolbox page: the filter curve of `.lpf()`), each once its
   * tool is unlocked. A step's own probe (`scopePanel.probe`) wins.
   */
  probeKinds?: readonly VisualProbe["kind"][];
  /**
   * Wave 6 (wave6.md §4.3): how deep the chord and degree lenses write, when the host knows it better than the
   * Workbench (a tutor card, a reviewer's page). By default it is `harmonyDepth(lint.unlocked, completed lessons)`
   * with `lessonId` counted as completed, and everything open where there are no lenses at all (the standalone page).
   */
  harmonyDepth?: HarmonyDepth;
  /**
   * The lesson being taken (`U15.L02`): its own steps already show what it teaches (the applied numeral, the
   * borrowed chord, the lift by a step), as `unlocksOf(currentSession)` does for tools.
   */
  lessonId?: string;
  /**
   * Wave 6: a host's choice for the guide-tone lens, the key ribbon or the beat grid (a lesson step that needs one
   * shown, or hidden); it wins over the learner's switch. Without it the shared lenses decide, inside a step too.
   */
  musicLenses?: Partial<Record<MusicLensId, boolean>>;
  /** Start this question with the guides off. Toggling them here leaves
   * every other step and the saved Studio preference alone. */
  guideTonesOnRequest?: boolean;
  /**
   * Wave 7 (wave7.md §4.2): a host's choice for one of the advanced tracks' lenses (a lesson step that needs the
   * clave shown); it wins over the learner's switch. Without it the shared lenses decide, inside a step too.
   */
  trackLenses?: Partial<Record<TrackLensId, boolean>>;
  /** Hide the odd-meter grouping caption and count ruler (an investigation asking the learner to find the grouping). */
  hideOddFacts?: boolean;
  /**
   * A change of this value puts `code` into the editor again even when `code` is the same string as before (d15:
   * "Start from Oak's copy" pressed after the learner edited a Make that opened with Oak's copy or their sketch).
   */
  codeKey?: string | number;
  /**
   * Unit songs (spec 2026-11-24 §5.3): the host's loop. Read when the Workbench is created (a Make inside its song
   * starts looping where today's code plays) and again whenever `seq` changes: `region` loops those bars, `null` plays
   * the whole piece. Whatever is playing restarts with it (a changed Band included); `play` starts it when nothing is.
   */
  loopRequest?: { seq: number; region: LoopRegion | null; play?: boolean; resetRegion?: boolean };
  /** The words on a track's mute chip (a unit song tells today's code, yours and Oak's apart). Default: the label. */
  trackLabel?(track: string): string;
  /**
   * Chips that each stand for several tracks (a unit song's Make: one chip per part, every earlier lesson's line of
   * it and Oak's track under it). The chips' own mute and solo state is turned into the player's mutes by `mutesOf`.
   * Absent: one chip per track, as `tracks` reads.
   */
  trackChips?: {
    chipsOf(tracks: readonly string[]): {
      id: string;
      label: string;
      shortLabel?: string;
      role?: string;
      group?: "today" | "song";
    }[];
    mutesOf(state: Pick<MuteMap, "muted" | "solo" | "alsoSolo">, tracks: readonly string[]): MuteMap;
  };
  /**
   * Oak 2.0 W1 (focus one part): while set, every other labelled line of the learner's code is muted through the
   * handle's `setMutes` (the chips show it); cleared, the mutes focus added are taken off again and the learner's
   * own mutes stay as they are. The Band is untouched.
   */
  soloLabel?: string | null;
  /** Oak 2.0 W1: the label of the statement under the editor's cursor (`lineAt` at the selection head), or `null`. */
  onCursorLabel?(label: string | null): void;
  /** Oak 2.0 W1 (jam): which lint findings the editor shows (`EditorHandle.setLintFloor`). Default `"info"`. */
  lintFloor?: "info" | "error";
  /** Oak 2.0 W1: the live editor handle once created, `null` when it is disposed (editor slots use it). */
  onHandle?(h: EditorHandle | null): void;
  /**
   * When true, an outer host (e.g. Transcribe's ProjectPage) owns transport shortcuts (`Space`, `L`, `[`/`]`, `T`)
   * so Workbench lets those keys bubble instead of intercepting them when focus is inside the Workbench.
   */
  externalTransport?: boolean;
}

interface RunIssue {
  code: string;
  kind: "error" | "silent";
  message: string;
  detail: string;
  range?: CodeRange;
}

function runIssueOf(outcome: EvalOutcome): RunIssue | null {
  const error = outcome.diagnostics.find((d) => d.severity === "error");
  if (!outcome.ok && error) {
    const detail = error.params.detail;
    return {
      code: outcome.code,
      kind: "error",
      message: error.message,
      range: error.range,
      detail: typeof detail === "string" ? detail : "",
    };
  }
  if (outcome.ok && outcome.diagnostics.some((d) => d.id === "eval.silent"))
    return { code: outcome.code, kind: "silent", message: "", detail: "" };
  return null;
}

const sameUnlocked = (a: ReadonlySet<UnlockableId>, b: ReadonlySet<UnlockableId>) =>
  a.size === b.size && [...a].every((x) => b.has(x));

/** The line-lens switches (Wave 5, wave5.md §4.3): label, key and title. */
const LINE_SWITCHES: readonly { id: LineLensId; label: string; keys: string; title: string }[] = [
  {
    id: "sections",
    label: "Sections",
    keys: "Shift+O",
    title: "Show sections above the music and select one to loop it",
  },
  {
    id: "bassRoles",
    label: "Bass roles",
    keys: "Shift+B",
    title: "Root, fifth, octave and approach notes in the bass",
  },
  { id: "blueNotes", label: "Blue notes", keys: "Shift+U", title: "Blue notes: ♭3, ♭5 and ♭7" },
];

/** The music-lens switches (Wave 6, wave6.md §4.3): label, key and title. */
const MUSIC_SWITCHES: readonly { id: MusicLensId; label: string; keys: string; title: string }[] = [
  {
    id: "guideTones",
    label: "Guide tones",
    keys: "Shift+I",
    title: "The 3rd and 7th of each chord, and the line they make across the changes",
  },
  {
    id: "keyPlan",
    label: "Key ribbon",
    keys: "Shift+J",
    title: "The key in force along the piece, with each key change",
  },
  {
    id: "beatGrid",
    label: "Beat grid",
    keys: "Shift+V",
    title: "The beat and its divisions: counts in 6/8, triplets in thirds, pushes against the beat",
  },
];
/** Pushes arrive with U13.L01, before the compound meters: the beat grid opens with them too (drawn against the plain grid). */
const PUSH_TOOLS: readonly string[] = ["tb.early", "tb.late"];
const VELOCITY_TOOL = "tb.velocity";
const NO_LESSONS: ReadonlySet<string> = new Set<string>();

/** The scope and spectrum panels' toolbox rows (contracts §3.2; `WORKBENCH_PANEL_TOOLS`). */
const SCOPE_TOOL = "tb.scope";
const FSCOPE_TOOL = "tb.fscope";
/** The delay probe has no content-kit probe kind: its row is the delay's own. */
const DELAY_TOOL = "tb.delay";

/** The delay probe of a hap (A1.L04; not a content-kit probe kind, so outside `probeFromHaps`). */
function delayProbeOf(hap: LiveHap, cps: number): VisualProbe | null {
  return probeOf("delay", hap.value, cps);
}

/** The chord-lens switches (Wave 4): label, key and title. */
const CHORD_SWITCHES: readonly { id: ChordLensId; label: string; keys: string; title: string }[] = [
  {
    id: "chordSymbols",
    label: "Chords",
    keys: "Shift+H",
    title: "Chord symbols on the chord band and the staff",
  },
  {
    id: "romanNumerals",
    label: "Numerals",
    keys: "Shift+R",
    title: "Identify chords by their place in the key",
  },
];

export function Workbench(props: WorkbenchProps) {
  const kind = useLensSourceKind();
  if (props.lenses !== undefined) return <WorkbenchView {...props} source={props.lenses} />;
  if (kind === "app") return <AppLensWorkbench {...props} />;
  return <WorkbenchView {...props} source={kind} />;
}

function AppLensWorkbench(props: WorkbenchProps) {
  const source = useAppLensSource();
  return <WorkbenchView {...props} source={source} />;
}

function WorkbenchView(props: WorkbenchProps & { source: LensSource | null }) {
  const { oak, grader, renderFeedback } = useWorkbenchServices();
  const bus = useMemo(() => new HighlightBus(), []);
  const clock = useMemo(() => new WorkbenchClock(), []);
  const rootRef = useRef<HTMLDivElement>(null);
  const editorRoot = useRef<HTMLDivElement>(null);
  const liveTools = useRef<LiveToolsApi>(null);
  const [code, setCode] = useState(props.code);
  const [handle, setHandle] = useState<EditorHandle | null>(null);
  const [playing, setPlaying] = useState(false);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const startGenRef = useRef(0);
  const draftStop = useRef<(() => void) | null>(null);
  const [audibleDraft, setAudibleDraft] = useState<string | null>(null);
  const [playedCode, setPlayedCode] = useState<string | null>(null);
  const [mutes, setMutes] = useState<MuteMap>(props.initialMutes ?? NO_MUTES);
  const [temporaryMix, setTemporaryMix] = useState<MuteMap | null>(null);
  const heard = temporaryMix ?? mutes;
  const auditioning = useRef(false);
  /** The chips' mute and solo, by chip id, while the host groups tracks into chips (`trackChips`). */
  const [chipMutes, setChipMutes] = useState<MuteMap>(NO_MUTES);
  const [practice, setPractice] = useState<PracticeTempo>(1);
  const [width, setWidth] = useState(1024);
  const [measured, setMeasured] = useState(false);
  const [availHeight, setAvailHeight] = useState(Number.POSITIVE_INFINITY);
  const [tab, setTab] = useState<ViewTab>(props.initialTab ?? "roll");
  const [typing, setTyping] = useState(false);
  const [octave, setOctave] = useState(4);
  const [pressed, setPressed] = useState<ReadonlySet<number>>(new Set());
  const pressedRef = useRef<Set<number>>(new Set());
  /** What the last Run said about the code it ran: an error (friendly text) or "ran, but silent". */
  const [runIssue, setRunIssue] = useState<RunIssue | null>(null);
  const [completing, setCompleting] = useState(false);
  /** Wave 5: the panels the last run's code asked for (`.scope()`, `.fscope()`) and its first cycle's haps (probes). */
  const [codePanels, setCodePanels] = useState<readonly ScopePanelId[]>([]);
  const [runHaps, setRunHaps] = useState<{
    haps: LiveHap[];
    cps: number;
    shapes: string | null;
    firstNoteOnly: boolean;
  } | null>(null);
  const liveHandle = useRef<EditorHandle | null>(null);
  const variant = props.variant ?? "full";
  const guide = props.countGuide?.meter.id === props.lessonCtx.meter ? props.countGuide : null;
  const meter = guide?.meter ?? METERS[props.lessonCtx.meter];
  // An arranged song is analysed, drawn and looped whole (Wave 5): its bars, not the step's loop, when longer.
  // Wave 6: so is a key plan (`.scale("<C4:major!4 D4:major!4>")`): the lift is inside what is read and looped.
  // In fullSpan hosts (Capstones, Transcribe), also expand to the longest written `<…>` alternation so multi-bar
  // charts (e.g. JC1's 16-bar changes) analyse and chart in full without asking the learner to set a length.
  const loopBars = useMemo(
    () =>
      props.fullSpan
        ? Math.max(pieceSpan(code, props.lessonCtx.loopBars), alternationBars(code))
        : pieceSpan(code, props.lessonCtx.loopBars),
    [code, props.lessonCtx.loopBars, props.fullSpan],
  );
  const studio = !!props.studio;
  const loopControls = (props.loopControls ?? true) && variant !== "mini";
  const [loopOn, setLoopOn] = useState(() => (props.loopRequest?.region ?? null) !== null);
  const [regionRaw, setRegion] = useState<LoopRegion>(
    () => props.loopRequest?.region ?? defaultRegion(loopBars),
  );
  const region = clampRegion(regionRaw, loopBars);
  const pad = props.lessonCtx.pickupStart ?? 0;
  const span = performanceWindow(region.from, region.bars, pad);
  const total = useRef(loopBars);
  total.current = loopBars;
  const [metronomeOn, setMetronomeOn] = useState(false);
  // A lead sheet is drawn from the analysed staff (its melody and the chords); the analysis engraves the full one.
  const staffKind: StaffKind = props.staff?.kind === "lead" ? "auto" : (props.staff?.kind ?? "auto");

  const views = useMemo(() => {
    const wanted = variant === "mini" ? (["roll"] as MusicView[]) : (props.views ?? ["roll", "staff"]);
    return clampViews(wanted, { early: isEarlyUnit(props.unit) });
  }, [props.views, props.unit, variant]);

  // The Band parts heard: the step's tracks, less any silenced by mutes, solo, or a temporary mix.
  const bandHeard = props.band ? heardBandTracks(props.band.tracks, heard) : null;
  // Wave 7: jazz glyphs once the learner reads them (J1.L02), on the chord band and the staff alike.
  const unlockedSet = props.displayTools ?? (props.lint.unlocked as ReadonlySet<string>);
  // Previewing Studio's tools should not silently turn a first Am into A–. Before the glyph lesson
  // an experienced player can still try jazz spelling for this sketch without changing any unlocks.
  const [previewJazz, setPreviewJazz] = useState(false);
  const jazzPreview = unlockedSet.has(JAZZ_GLYPHS_TOOL) && !props.lint.unlocked.has(JAZZ_GLYPHS_TOOL);
  const jazzGlyphs =
    props.source !== null && unlockedSet.has(JAZZ_GLYPHS_TOOL) && (!jazzPreview || previewJazz);
  const analysis = useAnalysis(grader, code, {
    ...(props.prelude === undefined ? {} : { prelude: props.prelude }),
    bandHeard,
    bars: loopBars,
    defaultBpm: props.lessonCtx.defaultBpm,
    meter: props.lessonCtx.meter,
    guideMeter: meter,
    key: props.lessonCtx.key,
    lint: props.lint,
    band: props.band ?? null,
    staff: views.includes("staff") ? staffKind : false,
    staffLabels: props.staff?.labels === "counts" ? "counts" : "none",
    debounceMs: props.analysisDebounceMs ?? 300,
    pickup: props.pickup ?? null,
    chordStyle: jazzGlyphs ? "jazz" : "lead-sheet",
  });
  const source = props.source;
  // --- Wave 6: how deep the labels write for this learner (never ahead of the course) -----------------
  const unlockedKey = [...unlockedSet].sort().join(",");
  const completed = source?.completedLessons ?? NO_LESSONS;
  const depth: HarmonyDepth = useMemo(() => {
    if (props.harmonyDepth) return props.harmonyDepth;
    if (!source) return FULL_HARMONY_DEPTH;
    const done = props.lessonId ? new Set([...completed, props.lessonId]) : completed;
    return harmonyDepth(unlockedSet, done);
    // `unlockedKey` stands for the set's contents (hosts pass a new Set each render).
  }, [props.harmonyDepth, source === null, completed, props.lessonId, unlockedKey]);
  const dKey = depthKey(depth);
  const model = useMemo(
    () => (analysis.model ? applyDepth(analysis.model, depth) : null),
    // `dKey` stands for `depth`.
    [analysis.model, dKey],
  );
  const keySpec: KeySpec | null = model?.key ?? props.lessonCtx.key;

  // --- labels: the lenses or the content (wave3.md §4.3) -------------------------------------------
  const labels = viewLabels({
    ...(props.roll?.labels === undefined ? {} : { rollLabels: props.roll.labels }),
    ...(props.roll?.color === undefined ? {} : { rollColor: props.roll.color }),
    ...(props.staff?.labels === undefined ? {} : { staffLabels: props.staff.labels }),
    lenses: source,
    ...(source ? { rollSetting: source.rollSetting } : {}),
    hasKey: (model?.key ?? null) !== null,
  });
  const chordLenses = labels.mode === "lenses" ? (source?.chords ?? null) : null;
  const chordLensBar =
    variant !== "mini" &&
    chordLenses !== null &&
    (chordLenses.available.chordSymbols || chordLenses.available.romanNumerals);
  // Wave 5: the line lenses (sections, bass roles, blue notes) follow the lenses wherever the content does not
  // name the labels; inside a step that does, the step's form panel shows the ribbon.
  const lineLenses = labels.mode === "lenses" && variant !== "mini" ? (source?.lines ?? null) : null;
  const lineLensBar = lineLenses !== null && LINE_SWITCHES.some((l) => lineLenses.available[l.id] === true);
  const lensBar = variant !== "mini" && (showsSwitcher(source, labels.mode) || chordLensBar || lineLensBar);
  // The lesson grants the tool during its first feature reveal. The global lens
  // catches up only after completion, so use the same release as the visible roll.
  const degreeLabelsVisible =
    labels.note.degree &&
    (labels.hover.degree || unlockedSet.has("tb.feature.degree-labels")) &&
    model?.code === code;
  const scaleGuide = degreeLabelsVisible ? (props.roll?.scaleGuide ?? "off") : "off";
  // Wave 6: guide tones, the key ribbon and the beat grid. No step names them, so the learner's switch decides
  // inside a step too (a host's `musicLenses` wins); each exists once its tool is unlocked, the lesson being
  // taken included, and its switch shows only where the piece has something for it to draw.
  const music = variant !== "mini" ? (source?.music ?? null) : null;
  const colour = model?.colour ?? null;
  const musicOpen = (id: MusicLensId): boolean =>
    music !== null &&
    (music.available[id] ||
      MUSIC_LENS_UNLOCKS[id].some((t) => unlockedSet.has(t)) ||
      (id === "beatGrid" && PUSH_TOOLS.some((t) => unlockedSet.has(t))));
  const musicHas: Record<MusicLensId, boolean> = {
    guideTones: (colour?.guide.marks.size ?? 0) > 0,
    keyPlan: (colour?.keys.length ?? 0) > 1,
    beatGrid: (colour?.rhythm?.grid ?? null) !== null || (colour?.rhythm?.pushes.size ?? 0) > 0,
  };
  const [guidesShownFor, setGuidesShownFor] = useState<string | null>(null);
  const localGuides = (id: MusicLensId) => id === "guideTones" && props.guideTonesOnRequest;
  const musicOn = (id: MusicLensId): boolean => {
    if (variant === "mini") return false;
    const host = props.musicLenses?.[id];
    if (host !== undefined) return host;
    return (
      music !== null && musicOpen(id) && (localGuides(id) ? guidesShownFor === props.id : music.prefs[id])
    );
  };
  const musicSwitches = MUSIC_SWITCHES.filter(
    (m) => props.musicLenses?.[m.id] === undefined && musicOpen(m.id) && musicHas[m.id],
  );
  const toggleMusicLens = (id: MusicLensId) => {
    if (!music || !musicSwitches.some((m) => m.id === id)) return;
    if (localGuides(id)) {
      setGuidesShownFor((prev) => (prev === props.id ? null : props.id));
    } else music.toggle(id);
  };
  // What the learner has been taught, for the key panel's Wave 6 rows.
  const taught = (lesson: string): boolean =>
    source === null ||
    props.harmonyDepth === FULL_HARMONY_DEPTH ||
    completed.has(lesson) ||
    props.lessonId === lesson;
  // Panels: the lenses decide outside a step, the step's `initialPanels` inside one (wave4.md §4.4).
  const panelMode: "lenses" | "content" = labels.mode === "lenses" && source !== null ? "lenses" : "content";
  const panelAvailable = panelAvailability({
    mode: panelMode,
    allowed: (props.panels ?? true) && variant !== "mini",
    unlocked: unlockedSet,
    initial: props.initialPanels,
    hasStaff: views.includes("staff"),
    hasRoll: views.includes("roll"),
  });
  if (props.studyChords && props.chordStudyRequest && views.includes("roll"))
    panelAvailable["chord-tones"] = true;
  const [panelPrefs, setPanelPrefs] = useState<PanelState>(() =>
    initialPanelState(readStoredPanels(), props.initialPanels, panelMode),
  );
  const panelsOpen = Object.fromEntries(
    (Object.keys(panelPrefs) as PanelId[]).map((id) => [id, panelAvailable[id] && panelPrefs[id]]),
  ) as PanelState;
  const togglePanel = (id: PanelId) => {
    if (!panelAvailable[id]) return;
    setPanelPrefs((p) => {
      const next = { ...p, [id]: !p[id] };
      // Only the viewer's own choice outside a step is remembered; a step's panels are the step's.
      if (panelMode === "lenses") writeStoredPanels({ ...readStoredPanels(), ...next } as PanelState);
      return next;
    });
  };
  const toggleLens = (id: LensId) => {
    if (!source || !lensBar || !source.available[id]) return;
    source.toggle(id);
  };
  const toggleLineLens = (id: LineLensId) => {
    if (!lineLenses?.available[id]) return;
    lineLenses.toggle(id);
  };
  const toggleChordLens = (id: ChordLensId) => {
    if (!chordLenses || !chordLensBar || !chordLenses.available[id]) return;
    chordLenses.toggle(id);
  };
  const chords = chordDisplay(panelMode, panelsOpen, chordLenses, unlockedSet);
  // The lead sheet: a step that asks for it (`staff.kind: "lead"`), or the learner's switch.
  const leadSheet = props.staff?.kind === "lead" || panelsOpen.lead;

  // The model of the code that is playing (the clock highlights that, not an unplayed edit).
  const [pinnedBar, pinBar] = useState<PinnedBar | null>(null);
  const playedModel = useRef<WorkbenchModel | null>(null);
  if (model && model.code === playedCode) playedModel.current = model;
  const modelRef = useRef(model);
  modelRef.current = model;

  const propsRef = useRef(props);
  propsRef.current = props;

  useEffect(() => {
    bus.setEvents(model?.events ?? [], model?.abc ?? null);
    if (model) propsRef.current.onModel?.(model);
  }, [bus, model]);

  useEffect(() => {
    if (!analysis.pending && (analysis.model !== null || analysis.error !== null)) {
      propsRef.current.onAnalyzed?.();
    }
  }, [analysis.pending, analysis.model, analysis.error]);

  const pickedId = props.point?.id;
  useEffect(() => {
    if (!pickedId || !model?.byId.has(pickedId) || bus.get().selected.events[0] === pickedId) return;
    bus.select({ events: [pickedId] }, "feedback");
  }, [bus, model, pickedId]);

  // The tutor's references ([[bars:3-4]], [[note:F#4]], a review's bar chip) light the learner's notes on the
  // roll, the staff and in the code for HIGHLIGHT_MS, unless the learner points at something else meanwhile.
  useEffect(() => {
    if (variant === "mini") return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onHighlight = (e: Event) => {
      const h = (e as CustomEvent<TutorHighlight>).detail;
      const m = modelRef.current;
      if (!h || !m) return;
      const ids = tutorHighlightEvents(m.events, h, m.pickup !== null);
      if (ids.length === 0) return;
      bus.hover({ events: ids }, "feedback");
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (bus.get().hover.source === "feedback") bus.hover(null, "feedback");
      }, HIGHLIGHT_MS);
    };
    window.addEventListener(TUTOR_HIGHLIGHT_EVENT, onHighlight);
    return () => {
      clearTimeout(timer);
      window.removeEventListener(TUTOR_HIGHLIGHT_EVENT, onHighlight);
    };
  }, [bus, variant]);

  // --- feedback → views -------------------------------------------------------------------------
  const fb = props.feedback;
  const gradeView = useMemo(
    () =>
      fb?.result
        ? viewOf(fb.result, fb.rung, {
            ...(fb.passed === undefined ? {} : { passed: fb.passed }),
            ...(renderFeedback ? { render: renderFeedback } : {}),
          })
        : null,
    [fb?.result, fb?.rung, fb?.passed, renderFeedback],
  );
  const marks = useMemo(() => marksOf(gradeView), [gradeView]);
  const can = unlocks(fb?.rung ?? 0, {
    abAudible: props.target?.audible ?? "fromHint2",
    ...(fb?.passed === undefined ? {} : { passed: fb.passed }),
  });
  const ghosts = useMemo(() => (can.ghosts ? ghostEvents(gradeView) : []), [can.ghosts, gradeView]);
  useEffect(() => bus.setIssues(marks.issues), [bus, marks]);
  // The grade's marks, plus (when the host asks) the editable regions as target boxes from the editor's live
  // ranges: after an edit the box is drawn where the region is now, not where the starter had it.
  const targetRegions = props.targetRegions === true;
  const [targetText, setTargetText] = useState<string | undefined>(undefined);
  // Even an empty box has a range (a caret). No live boxes on a boxed starter
  // means a restored draft changed the locked text. Keep it available for copying.
  const boxedStarter =
    typeof props.readOnly === "object" && props.readOnly.editable.length ? props.readOnly.starter : undefined;
  const incompatible = targetRegions && boxedStarter !== undefined && targetText === "";
  const [keptDraft, setKeptDraft] = useState<{ id: string; starter: string; code: string } | null>(null);
  const previousDraft =
    keptDraft?.id === props.id && keptDraft.starter === boxedStarter && code === boxedStarter
      ? keptDraft.code
      : null;

  // --- the editor (stable lifecycle: created once per ID, disposed on unmount) --------------------
  const id = editorId(props.id, props.n ?? 0);
  // Oak 2.0 W1: the label under the cursor, reported when it changes.
  const cursorLabel = useRef<string | null | undefined>(undefined);
  const reportCursorLabel = () => {
    const live = liveHandle.current;
    if (!live || live.disposed || !propsRef.current.onCursorLabel) return;
    const st = live.view.state;
    const label = lineAt(st.doc.toString(), st.selection.main.head)?.label ?? null;
    if (label === cursorLabel.current) return;
    cursorLabel.current = label;
    propsRef.current.onCursorLabel(label);
  };
  const suppressCursor = useRef<string | null>(null);
  const practiceRef = useRef(practice);
  practiceRef.current = practice;
  useEffect(() => {
    const el = editorRoot.current;
    if (!el) return;
    const p = propsRef.current;
    // A Run can be accepted (and saved) ahead of the downbeat. Keep the
    // playing score and Restore history on the take we can actually hear.
    let queued: { at: number; source: string }[] = [];
    const heard = (source: string) => {
      setPlayedCode(source);
      liveTools.current?.heard(source);
    };
    const opts: EditorOptions = {
      id,
      initialCode: p.code,
      liveEditing: p.liveEditing === true,
      onLiveEdit: setPlayedCode,
      // Pick up length and meter changes on Run without remounting CodeMirror.
      get lessonCtx() {
        const ctx = propsRef.current.lessonCtx;
        return ctx.pickupStart ? { ...ctx, loopBars: total.current } : ctx;
      },
      lint: p.lint,
      band: p.band ?? null,
      hooks: {
        pitches: (source, pos) => {
          if (!liveTools.current) return null;
          const choices = pitchChoices(
            source,
            { from: pos, to: pos },
            modelRef.current,
            propsRef.current.lessonCtx.key,
          );
          if (!choices) return null;
          return { range: choices.range, options: choices.options.sort((a, b) => b.boost - a.boost) };
        },
        onCompletionChange: setCompleting,
        onCursor: (range) => {
          liveTools.current?.cursor(range);
          reportCursorLabel();
          const key = `${range.from}:${range.to}`;
          if (suppressCursor.current === key) return;
          suppressCursor.current = null;
          bus.select({ code: [range] }, "code");
        },
      },
      onChange: (next) => {
        setCode(next);
        propsRef.current.onChange?.(next);
      },
      onEvaluated: (outcome) => {
        if (!auditioning.current) liveTools.current?.run(outcome);
        setRunIssue(runIssueOf(outcome));
        if (outcome.ok) {
          const at = outcome.switchCycle;
          if (at !== undefined) {
            queued = queued.filter((q) => q.at < at);
            queued.push({ at, source: outcome.code });
          } else {
            queued = [];
            if (auditioning.current) setPlayedCode(outcome.code);
            else heard(outcome.code);
          }
          setCodePanels(outcome.panels ?? []);
          try {
            const live = liveHandle.current;
            if (live && !live.disposed) {
              const { scopePanel, lessonCtx } = propsRef.current;
              const showWave = scopePanel?.panels.includes("scope");
              const bars = showWave ? Math.min(lessonCtx.loopBars, 8) : 1;
              const played = live.queryHaps(0, bars);
              const source = scopePanel?.source;
              const voices =
                source?.kind === "track" ? played.filter((h) => h.track === source.label) : played;
              setRunHaps({
                haps: bars > 1 ? played.filter((h) => h.begin < 1) : played,
                cps: outcome.cps ?? 0.5,
                shapes: showWave && lessonCtx.loopBars <= 8 ? sourceShapeSummary(voices, bars) : null,
                firstNoteOnly: voices.length > 1 && scopePanel?.probe?.kind === "harmonics",
              });
            }
          } catch {
            setRunHaps(null);
          }
          analysis.analyzeNow(outcome.code);
          const scaled = liveHandle.current as
            | (EditorHandle & { setCpsScale?: (scale: number) => void })
            | null;
          if (outcome.cps !== null && practiceRef.current !== 1 && typeof scaled?.setCpsScale !== "function")
            oak.transport.setCps(outcome.cps * practiceRef.current);
          // A Run while the loop region is on: stop the main editor immediately so bar 1 never bursts,
          // then hand over to the loop player.
          if (loopOnRef.current && !auditioning.current) {
            liveHandle.current?.stop();
            queueMicrotask(() => loopRef.current.handOver(outcome.code));
          }
        }
        // The editor always reports evaluations for its live views. A listening comparison
        // must not enter the Studio's normal Run-to-save path.
        if (!auditioning.current) propsRef.current.onEvaluated?.(outcome);
      },
      onToggle: (on) => {
        setPlaying(on);
        if (!on) {
          queued = [];
          clock.stop();
          bus.setPlaying([]);
        }
      },
      onPaint: (frame) => {
        while (queued[0] && frame.audibleCycle >= queued[0].at) {
          heard(queued[0].source);
          queued.shift();
        }
        clock.tick(frame.audibleCycle);
        const m = playedModel.current ?? modelRef.current;
        if (m) bus.setPlaying(activeAt(m, frame.audibleCycle));
      },
    };
    if (p.readOnly !== undefined) opts.readOnly = p.readOnly;
    const h = oak.createEditor(el, opts);
    h.view.contentDOM.setAttribute("aria-label", "Strudel code");
    liveHandle.current = h;
    (h as EditorHandle & { setCpsScale?: (scale: number) => void }).setCpsScale?.(practiceRef.current);
    // Comparison loops replace the editor in place. Its initial text isn't an
    // edit, but subsequent analysis and the region length need the new source too.
    setCode(p.code);
    setMutes(p.initialMutes ?? NO_MUTES);
    if (p.initialMutes) h.setMutes(p.initialMutes);
    setHandle(h);
    if (p.autoPlay) {
      void oak.unlock().then(() => {
        if (!h.disposed) void h.play();
      });
    }
    return () => {
      startGenRef.current += 1;
      busyRef.current = false;
      setBusy(false);
      // Unconditionally stop auxiliary players (loop, A/B, key preview) when the editor ID changes or unmounts.
      loopStopRef.current();
      abRef.current?.stop();
      previewRef.current.stop();
      setPlaying(false);
      setPlayedCode(null);
      playedModel.current = null;
      setRunIssue(null);
      setCompleting(false);
      setRunHaps(null);
      setCodePanels([]);
      pinBar(null);
      setHandle(null);
      liveHandle.current = null;
      clock.stop();
      bus.setPlaying([]);
      h.dispose();
    };
    // The editor lives as long as its ID; everything else reaches it through refs and handle calls.
  }, [oak, id, bus, clock]);

  // Creation already seeds the editor. Publishing its handle on the next render must
  // not replay the seed over an edit made between registration and that render.
  useEffect(() => {
    const current = liveHandle.current;
    if (!current || current.disposed) return;
    if (props.code !== current.getCode()) {
      current.setCode(props.code);
      setCode(props.code);
    }
    // `codeKey`: the host asks for `code` again although the prop's text did not change (d15).
  }, [props.code, props.codeKey]);
  useEffect(() => {
    if (handle && !handle.disposed) handle.setEditable(props.readOnly);
  }, [handle, props.readOnly]);
  // Read the new permissions after switching from a listening screen to an editable one.
  useEffect(() => {
    if (!handle || handle.disposed) return;
    const live = targetRegions ? handle.editableRanges() : null;
    const targets = live && live.length > 0 ? live : [];
    handle.setMarks([...marks.code, ...targets.map((range) => ({ range, kind: "target" as const }))]);
    setTargetText(targetRegions ? targets.map((r) => `${r.from}-${r.to}`).join(" ") : undefined);
  }, [handle, marks, code, targetRegions, boxedStarter]);
  useEffect(() => {
    if (handle && !handle.disposed) handle.setBand(props.band ?? null);
  }, [handle, props.band]);
  useEffect(() => {
    if (handle && !handle.disposed) {
      (handle as EditorHandle & { setCpsScale?: (scale: number) => void }).setCpsScale?.(practice);
    }
  }, [handle, practice]);
  // Oak 2.0 W1: the host sees the handle (editor slots), and sets the lint floor (jam shows only errors).
  useEffect(() => {
    propsRef.current.onHandle?.(handle);
    cursorLabel.current = undefined;
  }, [handle]);
  const lintFloorSet = useRef(false);
  useEffect(() => {
    if (!handle || handle.disposed) return;
    if (props.lintFloor === undefined && !lintFloorSet.current) return;
    lintFloorSet.current = true;
    handle.setLintFloor(props.lintFloor ?? "info");
  }, [handle, props.lintFloor]);
  const lastUnlocked = useRef(props.lint.unlocked);
  useEffect(() => {
    if (!handle || handle.disposed) return;
    if (!sameUnlocked(lastUnlocked.current, props.lint.unlocked)) handle.setUnlocked(props.lint.unlocked);
    lastUnlocked.current = props.lint.unlocked;
  }, [handle, props.lint.unlocked]);

  // Roll / staff / feedback → code: hover flashes the range, a selection focuses it.
  useEffect(() => {
    if (!handle) return;
    let prev = bus.get();
    return bus.subscribe((s) => {
      if (handle.disposed) return;
      const point = propsRef.current.point;
      if (point && s.selected !== prev.selected && s.selected.source === point.source) {
        const id = s.selected.events.find((event) => modelRef.current?.byId.get(event)?.band === false);
        if (id && id !== point.id) point.onPick(id);
      }
      if (s.hover !== prev.hover && s.hover.source !== "code" && s.hover.code.length > 0) {
        handle.flashRanges(s.hover.code);
      }
      if (
        s.selected !== prev.selected &&
        (s.selected.source === "scale-guide" ||
          (point && (s.selected.source === point.source || s.selected.source === "feedback")))
      ) {
        // Keep focus on the guide or answer controls so the learner can choose a different note.
        handle.flashRanges(s.selected.code);
      } else if (s.selected !== prev.selected && s.selected.source !== "code" && s.selected.code.length > 0) {
        const first = s.selected.code[0];
        if (first) suppressCursor.current = `${first.from}:${first.to}`;
        handle.focusRanges(s.selected.code);
        // Mirror what the editor really selected (tests and devtools read it).
        const main = handle.view.state.selection.main;
        rootRef.current?.setAttribute(
          "data-editor-selection",
          `${main.from}-${main.to}:${handle.view.state.doc.sliceString(main.from, main.to)}`,
        );
      }
      prev = s;
    });
  }, [bus, handle]);

  // --- the key now: the bar that plays (a patterned .scale() changes key), else the piece's first ---------
  const [keyBar, setKeyBar] = useState(0);
  useEffect(
    () =>
      clock.subscribe((f) => {
        const bars = modelRef.current?.bars ?? 1;
        // The output latency offset can put the first frame just before zero. Match the counter
        // instead of wrapping that frame to the final key of the piece.
        const bar = f.playing && bars > 0 && f.audibleCycle >= 0 ? Math.floor(f.audibleCycle % bars) : 0;
        setKeyBar((b) => (b === bar ? b : bar));
      }),
    [clock],
  );
  const chordScales =
    model !== null &&
    model.keySpans.length >= 2 &&
    model.colour?.keys.length === 1 &&
    sameKey(model.key, model.colour.keys[0]?.key ?? null);
  const keyNow = model
    ? chordScales
      ? model.key
      : (keyAtCycle(model.keySpans, keyBar) ?? model.key)
    : keySpec;
  const keysOfPiece = useMemo(
    () => (model ? (chordScales && model.key ? [model.key] : pieceKeys(model.keySpans)) : []),
    [model, chordScales],
  );
  const anyPanel = panelsOpen.key || panelsOpen.circle;
  // The introductory investigation follows a four-key plan, before relative minors or modulation.
  // Keep the picture next to the music, and the audition separate from the learner's plan.
  const circleGuide = panelMode === "content" && props.lessonId === "U03.L07" && panelsOpen.circle;
  const preview = useKeyPreview({
    oak,
    handle,
    pieceKey: chordScales ? (model?.key ?? null) : (model?.keySpans[0]?.key ?? null),
    bars: loopBars,
    cps: model?.cps ?? 0.5,
    lint: props.lint,
    readOnly: circleGuide || props.readOnly === true,
    firstBarOnly: circleGuide,
    rate: practice,
    band: props.band ?? null,
    mutes,
  });
  const previewRef = useRef(preview);
  previewRef.current = preview;
  const previewKey = circleGuide ? preview.playing : null;
  const previewRoll = useMemo(
    () => (previewKey && model ? circleBar(model, previewKey) : null),
    [previewKey, model],
  );
  // The guided preview plays through the hidden player, so the editor's paint
  // hook is idle. Follow the audible bar until Stop or another player takes over.
  useEffect(() => {
    if (!previewRoll) return;
    const owner = oak.coordinator.get();
    let frame = 0;
    const tick = () => {
      if (oak.coordinator.get() !== owner) return;
      const position = Math.max(0, oak.transport.audibleCycle()) % 1;
      clock.tick(position);
      bus.setPlaying(activeAt(previewRoll, position));
      frame = requestAnimationFrame(tick);
    };
    tick();
    return () => {
      cancelAnimationFrame(frame);
      clock.stop();
      bus.setPlaying([]);
    };
  }, [bus, clock, oak, previewRoll]);
  // Closing the panels (or leaving) ends a preview.
  useEffect(() => {
    if (!anyPanel) previewRef.current.stop();
  }, [anyPanel]);

  // --- transport --------------------------------------------------------------------------------
  const ab = useAB({
    oak,
    handle,
    target: props.target && props.target.audible !== "never" ? props.target.code : null,
    bars: loopBars,
    cps: model?.cps ?? 0.5,
    rate: practice,
    band: props.band ?? null,
    lessonCtx: props.lessonCtx,
  } as Parameters<typeof useAB>[0]);
  const abRef = useRef(ab);
  abRef.current = ab;

  // --- loop region and metronome (ux §3.4, §7.10) ------------------------------------------------
  const loop = useLoopPlayback({
    oak,
    handle,
    clock,
    onPosition: (position) => {
      const m = playedModel.current ?? modelRef.current;
      if (m) bus.setPlaying(activeAt(m, position));
    },
    onStopped: () => bus.setPlaying([]),
    lint: props.lint,
    loopBars,
    band: props.band ?? null,
    mutes: heard,
    region: span,
    rate: practice,
  });
  const loopStopRef = useRef<() => void>(() => {});
  loopStopRef.current = loop.stop;
  const loopOnRef = useRef(loopOn);
  loopOnRef.current = loopOn;
  const loopRef = useRef({
    handOver: (_code: string) => {},
  });
  loopRef.current.handOver = (code: string) => {
    if (!loopOnRef.current || !handle || handle.disposed) return;
    void restartLoop(code);
  };
  const anyPlaying = playing || loop.playing;
  useEffect(() => {
    propsRef.current.onPlaybackChange?.(anyPlaying);
  }, [anyPlaying]);
  /**
   * (Re)starts the loop player and records the code it now plays. The roll's preview badge compares
   * the model with the played code, and only the editor's own Run reports that code: without this, a loop that is
   * the first thing played after the page loads leaves the badge up while the sound plays.
   */
  const restartLoop = async (code: string) => {
    const out = await loop.start(code);
    if (out?.ok) {
      setPlayedCode(out.code);
      // A song's Make starts in a loop and bypasses the editor's onEvaluated callback.
      setCodePanels(out.panels ?? []);
    }
    return out;
  };
  /**
   * Plays the loop from the code as it is, when the editor itself did not just run it: the run is reported as an
   * editor Run is (the host's `onEvaluated`, the "didn't run" banner), so a Make that loops from the start (a unit
   * song's) still ticks its list and counts as run.
   */
  const startLoop = async (code: string) => {
    const out = await restartLoop(code);
    if (out) {
      setRunIssue(runIssueOf(out));
      propsRef.current.onEvaluated?.(out);
    }
    return out;
  };

  const clickStart = loop.playing ? (span.from < 1 ? span.from : 0) : pad;
  const clickLength = clickStart ? (loop.playing ? span.bars : loopBars - pad) : 0;
  const metronome = useMemo(
    () => new Metronome(oak, meter, clickStart ? { from: clickStart, bars: clickLength } : undefined),
    [oak, meter, clickStart, clickLength],
  );
  useEffect(() => {
    if (metronomeOn && (playing || loop.playing)) metronome.start();
    else metronome.stop();
    return () => metronome.stop();
  }, [metronome, metronomeOn, playing, loop.playing]);

  const reportLoop = (on: boolean, r: LoopRegion) => propsRef.current.onLoopChange?.({ on, region: r });
  const toggleLoop = () => {
    const on = !loopOn;
    setLoopOn(on);
    reportLoop(on, region);
    if (!handle || handle.disposed) return;
    if (on && handle.playing) void restartLoop(handle.getCode());
    else if (!on && loop.playing) {
      loop.stop();
      void handle.play();
    }
  };
  const stepLoop = (step: RegionStep) => {
    const next = stepRegion(region, step, loopBars);
    setRegion(next);
    reportLoop(loopOn, next);
  };
  const canStep = (step: RegionStep) => {
    const next = stepRegion(region, step, loopBars);
    return next.from !== region.from || next.bars !== region.bars;
  };
  // Unit songs: the host asks for a loop (a section of the song) or the whole piece, and what plays follows.
  const loopSeq = useRef(props.loopRequest?.seq);
  useEffect(() => {
    const req = propsRef.current.loopRequest;
    if (!req || req.seq === loopSeq.current) return;
    loopSeq.current = req.seq;
    const on = req.region !== null;
    // The full song and today's sketch have different bar numbers. On a mode change, drop the previous
    // mode's proposed loop even when looping is off. Ordinary stops still remember the selected bars.
    const r = req.region
      ? clampRegion(req.region, loopBars)
      : req.resetRegion
        ? defaultRegion(loopBars)
        : region;
    setLoopOn(on);
    if (req.region || req.resetRegion) setRegion(r);
    reportLoop(on, r);
    if (!handle || handle.disposed) return;
    const busyNow = handle.playing || loop.playing;
    if (!busyNow && req.play !== true) return;
    let cancelled = false;
    void (async () => {
      await oak.unlock();
      if (cancelled || handle.disposed) return;
      if (on) await startLoop(handle.getCode());
      else {
        if (loop.playing) loop.stop();
        await handle.play();
      }
    })();
    return () => {
      cancelled = true;
    };
    // Only a new request acts: the rest is read as it is now.
  }, [props.loopRequest?.seq]);
  // --- Wave 5: the form (section ribbon, form map, section loop) ---------------------------------------
  const lines = model?.lines ?? null;
  const sections = lines?.sections ?? [];
  const sectionLoop: SectionLoop | null = (() => {
    if (!loopOn) return null;
    const s = sections.find((x) => x.startBar === region.from && x.bars === region.bars);
    return s ? { from: s.startBar, bars: s.bars, tag: s.tag } : null;
  })();
  const loopSection = (next: SectionLoop | null) => {
    if (!next) {
      if (!loopOn) return;
      toggleLoop();
      return;
    }
    const r = clampRegion({ from: next.from, bars: next.bars }, loopBars);
    setRegion(r);
    setLoopOn(true);
    reportLoop(true, r);
    if (handle && !handle.disposed && (handle.playing || loop.playing)) void restartLoop(handle.getCode());
  };
  const showRibbon = variant !== "mini" && (lineLenses?.shown.sections === true || panelsOpen.form === true);
  const currentBar = anyPlaying ? barOfCycle(keyBar, model?.bars ?? 0) : null;

  // --- Wave 5: Oak's scope, its spectrum and the visual probes -------------------------------------
  const hostScope = props.scopePanel ?? null;
  // A step that asks for the panel gets it (content check 4 already proved its tool is there, and A1.L01 teaches
  // tb.scope while the learner is in it); elsewhere the tool must be unlocked.
  const wantWave =
    (hostScope?.panels.includes("scope") ?? false) ||
    (unlockedSet.has(SCOPE_TOOL) && (panelsOpen.scope || codePanels.includes("scope")));
  const wantSpectrum =
    (hostScope?.panels.includes("fscope") ?? false) ||
    (unlockedSet.has(FSCOPE_TOOL) && (panelsOpen.spectrum || codePanels.includes("fscope")));
  // The probes: the step's one, else (outside a step) one per control the code sets, each once its tool is unlocked.
  const learnerHaps = useMemo(
    () => (runHaps?.haps ?? []).filter((h) => !h.track.startsWith("band.")),
    [runHaps],
  );
  const firstPitched =
    learnerHaps.find(
      (h) => h.value.note !== undefined || h.value.n !== undefined || h.value.freq !== undefined,
    ) ?? learnerHaps[0];
  const probes: { kind: VisualProbe["kind"]; probe: VisualProbe | null; f0: number | null }[] =
    useMemo(() => {
      const cps = runHaps?.cps ?? 0.5;
      if (hostScope?.probe) {
        const sp = hostScope.probe;
        // The step's own probe shows in the lesson that teaches its tool too (A1.L03 teaches tb.adsr).
        const hap = sp.track ? learnerHaps.find((h) => h.track === sp.track) : firstPitched;
        return [{ kind: sp.kind, probe: probeFromHaps(sp, learnerHaps, cps), f0: f0OfHap(hap) }];
      }
      if (panelMode !== "lenses" || variant === "mini") return [];
      const hap = firstPitched;
      const asked = props.probeKinds ?? null;
      if (!hap)
        return (asked ?? [])
          .filter((k) => (k === "delay" ? unlockedSet.has(DELAY_TOOL) : probeUnlocked(k, unlockedSet)))
          .map((k) => ({ kind: k, probe: null, f0: null }));
      return (asked ? [...asked] : probesInHap(hap.value))
        .filter((k) => (k === "delay" ? unlockedSet.has(DELAY_TOOL) : probeUnlocked(k, unlockedSet)))
        .map((k) => ({
          kind: k,
          probe:
            k === "delay"
              ? delayProbeOf(hap, cps)
              : probeFromHaps({ kind: k, track: hap.track }, learnerHaps, cps),
          f0: f0OfHap(hap),
        }));
    }, [hostScope, unlockedSet, learnerHaps, firstPitched, panelMode, variant, runHaps, props.probeKinds]);
  const scopeShown =
    variant !== "mini" &&
    (wantWave ||
      wantSpectrum ||
      ((hostScope?.probe != null || (props.probeKinds?.length ?? 0) > 0) && probes.length > 0));
  // The source the panel listens to: the step's (one track, A1.L01) or the master bus.
  const [sourceNote, setSourceNote] = useState("The whole mix");
  const sourceKey = hostScope?.source.kind === "track" ? hostScope.source.label : "";
  useEffect(() => {
    if (!scopeShown) return;
    const want: ScopeSource = sourceKey ? { kind: "track", label: sourceKey } : { kind: "master" };
    try {
      oak.scope.setSource(want);
      setSourceNote(want.kind === "track" ? `The track ${want.label}` : "The whole mix");
    } catch {
      // The adapter taps one labelled track (sound, Wave 5); it refuses only a track it cannot name. Then the
      // master bus, said plainly.
      try {
        oak.scope.setSource({ kind: "master" });
      } catch {
        // nothing to fall back to
      }
      setSourceNote(`The whole mix (no track called ${sourceKey} to listen to alone)`);
    }
    // A following standalone example should hear the master, not the last lesson's instrument.
    const source = oak.scope.source;
    return () => {
      if (source.kind === "track" && oak.scope.source === source) oak.scope.setSource({ kind: "master" });
    };
  }, [oak, scopeShown, sourceKey]);

  // The tutor's bar references loop those bars (1-based, inclusive) in this Workbench. Bars count from the first
  // full bar (c4): with a pickup, the tutor's bar n is cycle n (cycle 0 is the pickup bar).
  const tutorBars = props.tutorBars === true && loopControls;
  const tutorHandlersRef = useRef({
    onBars: (_e: Event) => {},
    onSection: (_e: Event) => {},
  });
  tutorHandlersRef.current = {
    onBars: (e: Event) => {
      const d = (e as CustomEvent<{ from: number; to: number }>).detail;
      if (!d || !Number.isFinite(d.from) || !Number.isFinite(d.to)) return;
      const next = clampRegion(tutorBarsRegion(d, Boolean(props.pickup)), loopBars);
      setRegion(next);
      setLoopOn(true);
      propsRef.current.onLoopChange?.({ on: true, region: next });
      if (handle && !handle.disposed && handle.playing) void restartLoop(handle.getCode());
    },
    // A section chip in the tutor panel: select and loop that section, exactly as a click on the ribbon does.
    onSection: (e: Event) => {
      const d = (e as CustomEvent<SectionLoop | null>).detail;
      if (!d || !Number.isFinite(d.from) || !Number.isFinite(d.bars)) return;
      loopSection(d);
    },
  };
  useEffect(() => {
    if (!tutorBars) return;
    const onBars = (e: Event) => tutorHandlersRef.current.onBars(e);
    const onSection = (e: Event) => tutorHandlersRef.current.onSection(e);
    window.addEventListener(TUTOR_BARS_EVENT, onBars);
    window.addEventListener(TUTOR_SECTION_EVENT, onSection);
    return () => {
      window.removeEventListener(TUTOR_BARS_EVENT, onBars);
      window.removeEventListener(TUTOR_SECTION_EVENT, onSection);
    };
  }, [tutorBars]);

  const cancelStart = useCallback(() => {
    startGenRef.current += 1;
    busyRef.current = false;
    setBusy(false);
    loopStopRef.current();
    const live = liveHandle.current;
    if (live && !live.disposed) live.stop();
    clock.stop();
    bus.setPlaying([]);
  }, [bus, clock]);

  const runLoopFromEditor = async (draft: string) => {
    const live = liveHandle.current;
    if (!live || live.disposed) return;
    const gen = ++startGenRef.current;
    busyRef.current = true;
    setBusy(true);
    try {
      if (live.playing) live.stop();
      await oak.unlock();
      if (startGenRef.current !== gen || live.disposed) return;
      analysis.analyzeNow(draft);
      const out = await startLoop(draft);
      if (startGenRef.current !== gen) loop.stop();
      return out;
    } finally {
      if (startGenRef.current === gen) {
        busyRef.current = false;
        setBusy(false);
      }
    }
  };

  const onToggle = useCallback(async () => {
    if (!handle || handle.disposed) return;
    if (busyRef.current) {
      cancelStart();
      return;
    }
    if (draftStop.current && !handle.playing && !loop.playing) {
      draftStop.current();
      return;
    }
    if (ab?.active || ab?.alternating) {
      // Side A uses the editor transport itself. Stopping it already fulfilled
      // this press. Side B has a separate player, so Play can still start A.
      const stoppingEditor = handle.playing;
      ab.stop();
      if (stoppingEditor || ab.alternating) return;
    }
    const pv = previewRef.current;
    if (pv.playing || pv.pending || pv.lifting || pv.liftPending) {
      pv.stop();
      return;
    }
    if (loop.playing) {
      loop.stop();
      return;
    }
    if (handle.playing) {
      handle.stop();
      return;
    }
    const gen = ++startGenRef.current;
    busyRef.current = true;
    setBusy(true);
    try {
      await oak.unlock();
      if (startGenRef.current !== gen || handle.disposed) return;
      if (loopOn) {
        await startLoop(handle.getCode());
        if (startGenRef.current !== gen) loop.stop();
      } else {
        await handle.play();
        if (startGenRef.current !== gen && !handle.disposed) handle.stop();
      }
    } finally {
      if (startGenRef.current === gen) {
        busyRef.current = false;
        setBusy(false);
      }
    }
  }, [handle, oak, ab, loop, loopOn, cancelStart]);

  // --- Oak 2.0 W1: focus one part (`soloLabel`) -----------------------------------------------------------
  // The labels focus muted (that were not muted before), so ending focus takes off only those. Not reported through
  // `onMutes`: a focus is not the learner's own mute and is never saved with the sketch.
  const mutesNow = useRef(mutes);
  mutesNow.current = mutes;
  const focusAdded = useRef<{ label: string | null; added: ReadonlySet<string> }>({
    label: null,
    added: new Set(),
  });
  const applyMutes = (next: MuteMap) => {
    const { remainingAdded, reported } = reconcileManualMutes(
      mutesNow.current,
      next,
      focusAdded.current.added,
    );
    if (remainingAdded !== focusAdded.current.added) {
      focusAdded.current = { label: focusAdded.current.label, added: remainingAdded };
    }
    setTemporaryMix(null);
    setMutes(next);
    handle?.setMutes(next);
    propsRef.current.onMutes?.(reported);
  };
  useImperativeHandle(props.listeningRef, () => ({
    editor: handle,
    get playing() {
      return Boolean(handle?.playing || loop.playing);
    },
    busy,
    playedCode,
    model,
    region: loopOn ? region : null,
    temporaryMix,
    // Move the existing clock and highlight the heard notes. Keep the
    // editor's Run history and saved version independent of this listen.
    followDraft(code, position, stop) {
      if (position === null) {
        if (draftStop.current !== stop) return;
        draftStop.current = null;
        setAudibleDraft(null);
        if (!handle?.playing && !loop.playing) {
          clock.stop();
          bus.setPlaying([]);
        }
        return;
      }
      if (!handle || handle.disposed || handle.playing || loop.playing || handle.getCode() !== code) return;
      if (draftStop.current !== stop) {
        draftStop.current = stop;
        setAudibleDraft(code);
      }
      clock.tick(position);
      const current = modelRef.current;
      if (current?.code === code) bus.setPlaying(activeAt(current, position));
    },
    mix(next) {
      if (!handle || handle.disposed) return;
      setTemporaryMix(next);
      handle.setMutes(next ?? mutesNow.current);
    },
    async play() {
      if (!handle || handle.disposed || busyRef.current || auditioning.current) return false;
      const gen = ++startGenRef.current;
      busyRef.current = true;
      setBusy(true);
      try {
        const draft = handle.getCode();
        if (loopOn) {
          const ok = Boolean((await restartLoop(draft))?.ok);
          if (startGenRef.current !== gen) {
            loop.stop();
            return false;
          }
          return ok;
        }
        auditioning.current = true;
        const outcome = await handle.play();
        if (startGenRef.current !== gen) {
          if (!handle.disposed) handle.stop();
          return false;
        }
        return outcome.ok && handle.playing;
      } finally {
        auditioning.current = false;
        if (startGenRef.current === gen) {
          busyRef.current = false;
          setBusy(false);
        }
      }
    },
    stop() {
      startGenRef.current += 1;
      busyRef.current = false;
      setBusy(false);
      if (loop.playing || loopOn) loop.stop();
      if (handle && !handle.disposed) handle.stop();
    },
  }));
  const soloLabel = props.soloLabel ?? null;
  const labelsKey = useMemo(
    () =>
      labelledLines(code)
        .map((l) => l.label)
        .join("\n"),
    [code],
  );
  useEffect(() => {
    if (!handle || handle.disposed) return;
    const prev = focusAdded.current;
    if (soloLabel === null && prev.added.size === 0) return;
    // Take off what the previous focus added, then add what this one needs.
    const muted = new Set([...mutesNow.current.muted].filter((t) => !prev.added.has(t)));
    const added = new Set<string>();
    if (soloLabel !== null) {
      for (const l of labelsKey.split("\n")) {
        if (l === "" || l === soloLabel || muted.has(l)) continue;
        muted.add(l);
        added.add(l);
      }
    }
    focusAdded.current = { label: soloLabel, added };
    const next: MuteMap = { ...mutesNow.current, muted };
    setTemporaryMix(null);
    setMutes(next);
    handle.setMutes(next);
  }, [handle, soloLabel, labelsKey]);
  const onPracticeTempo = () => {
    const next = nextPracticeTempo(practice);
    setPractice(next);
    const scaled =
      handle && !handle.disposed
        ? (handle as EditorHandle & { setCpsScale?: (scale: number) => void })
        : null;
    if (typeof scaled?.setCpsScale === "function") {
      scaled.setCpsScale(next);
    } else if (playing) {
      const liveCps = oak.transport.cps();
      const baseCps = liveCps > 0 ? liveCps / practice : (playedModel.current?.cps ?? model?.cps ?? null);
      if (baseCps !== null && baseCps > 0) oak.transport.setCps(baseCps * next);
    }
    // While looping, the player's rate follows (use-loop.ts).
  };

  const pendingAudition = useRef<AbortController | null>(null);
  const audition = useCallback(
    (note: number | number[], together = false) => {
      // Supersede an earlier key still decoding. Keep held typing keys together, and
      // let the adapter unlock on this gesture while it prepares the exact pitches.
      if (!together || !pendingAudition.current) {
        pendingAudition.current?.abort();
        pendingAudition.current = new AbortController();
      }
      const release = 0.08;
      oak.playNote({
        s: propsRef.current.auditionSound ?? "piano",
        note,
        dur: 0.6 - release,
        release,
        signal: pendingAudition.current.signal,
      });
    },
    [oak],
  );

  // --- Wave 7: the advanced tracks' lenses (wave7.md §4.2) ------------------------------------------------
  // Each opens with its lesson or one of its tools (the lesson being taken included); its switch shows only where
  // the piece has something for it to draw; a host's `trackLenses` wins. No step names them: they apply in a step too.
  const trackSrc = variant !== "mini" ? (source?.track ?? null) : null;
  const tk = model?.track ?? null;
  const trackOpen = (id: TrackLensId): boolean =>
    trackSrc !== null &&
    (trackSrc.available[id] ||
      TRACK_LENS_GATES[id].tools.some((t) => unlockedSet.has(t)) ||
      props.lessonId === TRACK_LENS_GATES[id].lesson);
  // Swung 16ths (R1.L02, `tb.swing.patterned`) are drawn against their straight places before the microtiming lens
  // opens (R1.L05): the switch then shows the swing alone, named "Swing".
  const swingOnly = trackSrc !== null && !trackOpen("microtiming") && unlockedSet.has(PATTERNED_SWING_TOOL);
  const swingMarks = useMemo(() => {
    const micro = tk?.micro;
    if (!micro) return null;
    return {
      marks: new Map([...micro.marks].filter(([, m]) => m.kind === "swing")),
      tracks: micro.tracks.filter((t) => t.swing !== null),
    };
  }, [tk]);
  const trackHas: Record<TrackLensId, boolean> = {
    tensions: (tk?.tensions.size ?? 0) > 0,
    voicings: (tk?.voicings.length ?? 0) > 0,
    chordScales:
      chords.band && (model?.harmony?.regions.length ?? 0) > 0 && (tk?.regions.some((r) => r.scale) ?? false),
    clave: (tk?.clave ?? null) !== null,
    polyLanes: (tk?.poly ?? null) !== null,
    microtiming: swingOnly ? (swingMarks?.marks.size ?? 0) > 0 : (tk?.micro.marks.size ?? 0) > 0,
    registers: (tk?.registers ?? null) !== null && wantSpectrum,
    density: (tk?.density ?? null) !== null,
  };
  const trackOpenNow = (id: TrackLensId): boolean => trackOpen(id) || (id === "microtiming" && swingOnly);
  const trackOn = (id: TrackLensId): boolean => {
    if (variant === "mini") return false;
    const host = props.trackLenses?.[id];
    if (host !== undefined) return host && trackHas[id];
    if (trackSrc === null || !trackOpenNow(id) || !trackHas[id]) return false;
    if (
      !shouldAutoEnableTrackLens(id, {
        lessonId: props.lessonId,
        initialPanels: props.initialPanels,
        explicit: trackSrc.explicit,
      })
    ) {
      return false;
    }
    return trackSrc.prefs[id];
  };
  const trackSwitches = TRACK_SWITCHES.filter(
    (m) => props.trackLenses?.[m.id] === undefined && trackOpenNow(m.id) && trackHas[m.id],
  ).map((m) =>
    m.id === "microtiming" && swingOnly
      ? { ...m, label: "Swing", title: "Each swung note against its straight place, with the swing ratio" }
      : m,
  );
  const toggleTrackLens = (id: TrackLensId) => {
    if (!trackSrc || !trackSwitches.some((m) => m.id === id)) return;
    if (trackSrc.set) trackSrc.set(id, !trackOn(id));
    else trackSrc.toggle(id);
  };
  const subsTaught = [...Object.entries(DEVICE_LESSONS)].filter(([, l]) => taught(l)).map(([d]) => d);
  const twoFivesOn = chords.symbols && taught(TWO_FIVE_LESSON);
  const onKey = TRACK_SWITCHES.map((m) => (trackOn(m.id) ? "1" : "0")).join("");
  const rollTrack: RollTrack = useMemo(() => {
    const on = (i: number) => onKey[i] === "1";
    const subs = new Set(subsTaught);
    const jazzOn = on(1) || on(2) || subs.size > 0 || (twoFivesOn && (tk?.twoFives.length ?? 0) > 0);
    return {
      tensions: on(0) ? (tk?.tensions ?? null) : null,
      voicings: on(1) ? (tk?.voicings ?? null) : null,
      clave: on(3) ? (tk?.clave ?? null) : null,
      poly: on(4) ? (tk?.poly ?? null) : null,
      micro: on(5) ? (swingOnly ? swingMarks : (tk?.micro ?? null)) : null,
      density: on(7) ? (tk?.density ?? null) : null,
      odd: props.hideOddFacts ? null : (tk?.odd ?? null),
      jazz:
        tk && jazzOn
          ? {
              regions: tk.regions,
              show: { voicings: on(1), scales: on(2) },
              subs,
              twoFives: twoFivesOn ? tk.twoFives : null,
            }
          : null,
    };
    // `onKey` stands for which lenses are on; the taught substitutions by their text.
  }, [tk, onKey, subsTaught.join("|"), twoFivesOn, swingOnly, swingMarks, props.hideOddFacts]);
  const jazzSymbols = useMemo(
    () => (jazzGlyphs && tk ? tk.regions.map((r) => r.jazz) : null),
    [jazzGlyphs, tk],
  );

  // --- layout -----------------------------------------------------------------------------------
  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    // The height the workbench lives in: the viewport under the shell's header (the <main> top).
    const measureHeight = () => {
      const main = el.closest("main");
      const top = main ? Math.max(0, main.getBoundingClientRect().top) : 0;
      setAvailHeight(Math.floor(window.innerHeight - top));
    };
    const initialW = Math.floor(el.getBoundingClientRect().width);
    if (initialW > 0) {
      setWidth(initialW);
      setMeasured(true);
    }
    const ro = new ResizeObserver((entries) => {
      const w = Math.floor(entries[0]?.contentRect.width ?? 1024);
      if (w > 0) {
        setWidth(w);
        setMeasured(true);
      }
      measureHeight();
    });
    ro.observe(el);
    window.addEventListener("resize", measureHeight);
    measureHeight();
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", measureHeight);
    };
  }, []);
  // Studio owns a title, transport and mixer above the score. Reserve room
  // for both systems and the drum lanes before stacking the two views.
  const layout = studio && availHeight < 920 ? "tabs" : layoutFor(width, availHeight);
  const anyPanelAvailable = PANEL_SWITCHES.some((p) => panelAvailable[p.id]);
  const musicViews: MusicView[] = views.filter((v) => v !== "keyboard");
  const showKeyboard = views.includes("keyboard");
  const typingRoot = showKeyboard && typing ? typedMidi("a", keySpec, octave) : null;
  useEffect(
    () => () => {
      pendingAudition.current?.abort();
      pendingAudition.current = null;
    },
    [showKeyboard, typingRoot, props.auditionSound, oak],
  );
  useEffect(() => {
    if (!showKeyboard) setTyping(false);
    // Releasing after switching octaves, closing the piano or leaving the window must not
    // leave the previous octave lit. A key release may also land outside this Workbench.
    const clear = () => {
      if (pressedRef.current.size > 0) pressedRef.current.clear();
      setPressed((p) => (p.size ? new Set() : p));
    };
    clear();
    if (typingRoot === null) return;
    const release = (ev: KeyboardEvent) => {
      const step = TYPING_MAP[ev.key.toLowerCase()];
      if (step === undefined) return;
      const midi = typingRoot + step;
      if (pressedRef.current.delete(midi)) {
        setPressed(new Set(pressedRef.current));
      } else {
        setPressed((p) => (p.has(midi) ? new Set([...p].filter((m) => m !== midi)) : p));
      }
    };
    const onGlobalEscape = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") {
        ev.preventDefault();
        setTyping(false);
      }
    };
    const onFocusIn = (ev: FocusEvent) => {
      if ((ev.target as Element | null)?.closest?.(".cm-editor")) setTyping(false);
    };
    window.addEventListener("keyup", release);
    window.addEventListener("keydown", onGlobalEscape);
    document.addEventListener("focusin", onFocusIn);
    window.addEventListener("blur", clear);
    return () => {
      window.removeEventListener("keyup", release);
      window.removeEventListener("keydown", onGlobalEscape);
      document.removeEventListener("focusin", onFocusIn);
      window.removeEventListener("blur", clear);
    };
  }, [showKeyboard, typingRoot]);
  const tabs: ViewTab[] = musicViews.length > 1 ? [...musicViews, "both"] : musicViews;
  const activeTab: ViewTab = tabs.includes(tab) ? tab : (tabs[0] ?? "roll");
  const tabIds = `${id}tab`;
  const rollFixed = labels.mode === "lenses" && !!source?.rollSetting && source.rollSetting !== "auto";
  const [lastSwitch, setLastSwitch] = useState<{
    id: string;
    on: boolean;
    view: "roll" | "staff" | null;
    study?: boolean;
  } | null>(null);
  useEffect(() => {
    if (!lastSwitch?.on || !rootRef.current) return;
    if (lastSwitch.study) {
      const guide = rootRef.current.querySelector<HTMLDetailsElement>(".oak-chord-guide");
      if (guide) guide.open = true;
      const focus =
        guide?.querySelector("summary") ?? rootRef.current.querySelector<HTMLElement>(".oak-chord-count");
      if (focus) {
        focus.focus({ preventScroll: true });
        focus.scrollIntoView({ block: "center", inline: "nearest" });
        return;
      }
    }
    revealLens(rootRef.current, lastSwitch.id, lastSwitch.view);
  }, [lastSwitch]);
  const shownStudy = useRef(0);
  useEffect(() => {
    const study = props.chordStudyRequest;
    if (!props.studyChords || !study || study === shownStudy.current || !model || model.code !== code) return;
    shownStudy.current = study;
    setPanelPrefs((prev) => ({ ...prev, "chord-tones": true }));
    setTab(lensTab("roll", layout, activeTab));
    setLastSwitch({ id: "chord-tones", on: true, view: "roll", study: true });
  }, [props.chordStudyRequest, props.studyChords, model, code]);
  const onTabKey = (ev: React.KeyboardEvent<HTMLButtonElement>) => {
    const i = tabs.indexOf(activeTab);
    const next =
      ev.key === "ArrowRight"
        ? tabs[(i + 1) % tabs.length]
        : ev.key === "ArrowLeft"
          ? tabs[(i - 1 + tabs.length) % tabs.length]
          : ev.key === "Home"
            ? tabs[0]
            : ev.key === "End"
              ? tabs[tabs.length - 1]
              : undefined;
    if (!next) return;
    ev.preventDefault();
    ev.stopPropagation();
    setTab(next);
    document.getElementById(`${tabIds}-${next}`)?.focus();
  };

  // Workbench shortcuts (not inside the editor): A/B, Shift+A, K typing keyboard, Z/X octave.
  const onKeyDown = (ev: React.KeyboardEvent<HTMLDivElement>) => {
    const target = ev.target as Element;
    if (target.closest?.(".cm-editor") || ev.metaKey || ev.ctrlKey || ev.altKey) return;
    const k = ev.key.toLowerCase();
    // ux §7.10 Workbench keys: Space plays/stops (never on a focused control, which Space activates), F focuses
    // the editor, T steps the practice tempo, R/N pick the Roll/Staff tab when the views are tabbed.
    const onControl = target.closest?.(
      'button, a, input, select, textarea, summary, [role="tab"], [role="button"], [role="slider"], [role="checkbox"], [role="switch"], [role="listbox"], [contenteditable], [data-oak-events]',
    );
    if (!typing && !onControl && !ev.shiftKey && !ev.repeat) {
      if (!props.externalTransport && ev.key === " ") {
        ev.preventDefault();
        void onToggle();
        return;
      }
      if (k === "f" && handle && !handle.disposed) {
        ev.preventDefault();
        handle.view.focus();
        return;
      }
      if (!props.externalTransport && k === "t") {
        ev.preventDefault();
        onPracticeTempo();
        return;
      }
      if (layout === "tabs" && (k === "r" || k === "n") && musicViews.length > 1) {
        const want: MusicView = k === "r" ? "roll" : "staff";
        if (musicViews.includes(want)) {
          ev.preventDefault();
          setTab(want);
          return;
        }
      }
    }
    // Loop region and metronome (ux §7.10): L, [ ], Shift+[ Shift+], M. Not in text fields.
    const textField = target.closest?.("input, select, textarea, [contenteditable]");
    // Clicks and shortcuts share the same routing and hints. The shortcuts only apply to switches
    // this host offers, so changing a lesson’s labels or switching to a roll-only view stays local.
    if (!typing && !textField && !ev.repeat) {
      const shortcut = `${ev.shiftKey ? "Shift+" : ""}${k.toUpperCase()}`;
      const hit = switches.find((s) => s.keys === shortcut);
      if (hit) {
        ev.preventDefault();
        lensSwitches.onToggle(hit.id);
        return;
      }
    }
    if (loopControls && !typing && !textField && !ev.repeat) {
      const code = ev.code;
      const bracket =
        code === "BracketLeft" || ev.key === "[" || ev.key === "{"
          ? "left"
          : code === "BracketRight" || ev.key === "]" || ev.key === "}"
            ? "right"
            : null;
      if (!props.externalTransport && k === "l" && !ev.shiftKey) {
        ev.preventDefault();
        toggleLoop();
        return;
      }
      if (k === "m" && !ev.shiftKey) {
        ev.preventDefault();
        setMetronomeOn((on) => !on);
        return;
      }
      if (!props.externalTransport && bracket) {
        ev.preventDefault();
        stepLoop(
          bracket === "left" ? (ev.shiftKey ? "earlier" : "shrink") : ev.shiftKey ? "later" : "extend",
        );
        return;
      }
    }
    if (k === "k" && !ev.shiftKey && !ev.repeat && !textField && !typing && showKeyboard) {
      setTyping(true);
      ev.preventDefault();
      return;
    }
    if (typing && !textField) {
      if (ev.key === "Escape") setTyping(false);
      else if (k === "z") setOctave((o) => Math.max(1, o - 1));
      else if (k === "x") setOctave((o) => Math.min(7, o + 1));
      else if (k in TYPING_MAP) {
        const midi = typedMidi(k, keySpec, octave);
        if (midi !== null && !ev.repeat) {
          const together = pressedRef.current.size > 0;
          pressedRef.current.add(midi);
          audition(midi, together);
          setPressed(new Set(pressedRef.current));
        }
      } else return;
      ev.preventDefault();
      return;
    }
    if (!ab || !can.ab || textField || ev.repeat) return;
    if (k === "a" && ev.shiftKey) ab.alternate();
    else if (k === "a") ab.playA();
    else if (k === "b") ab.playB();
    else return;
    ev.preventDefault();
  };

  // A roll-only overlay has no destination on a host that supplies the staff alone.
  const canShow = (id: string) => lensView(id, false, false) !== "roll" || musicViews.includes("roll");
  const switchView = (id: string) =>
    id === "jazzGlyphs" && leadSheet && !chords.symbols ? "staff" : lensView(id, rollFixed, leadSheet);
  const usesJazzSpelling = tk?.regions.some((r, i) => r.jazz !== model?.harmony?.regions[i]?.symbol);
  const lensSwitches: TransportLenses = {
    labels: [
      ...(lensBar && source
        ? [
            ...(source.available.degrees
              ? [
                  {
                    id: "degrees",
                    label: "Degrees",
                    on: source.shown.degrees,
                    keys: "D",
                    title: "Number each pitch from the home note of its key",
                  },
                ]
              : []),
            ...(source.available.solfege
              ? [
                  {
                    id: "solfege",
                    label: "Solfège",
                    on: source.shown.solfege,
                    keys: "S",
                    title: "Name each scale step with a syllable such as do, re or mi",
                  },
                ]
              : []),
            {
              id: "noteNames",
              label: "Names",
              on: source.shown.noteNames,
              keys: "Shift+N",
              title: "Pitch names with octaves, such as C4",
            },
            ...(chordLensBar && chordLenses
              ? CHORD_SWITCHES.filter((c) => chordLenses.available[c.id]).map((c) => ({
                  ...c,
                  on: chordLenses.shown[c.id],
                }))
              : []),
            ...(jazzPreview && usesJazzSpelling && (chords.symbols || leadSheet || panelsOpen.chart)
              ? [
                  {
                    id: "jazzGlyphs",
                    label: "Jazz symbols",
                    on: previewJazz,
                    keys: "",
                    title: "Use jazz shorthand for chords, such as A– for Am and C∆7 for Cmaj7",
                  },
                ]
              : []),
            ...(lineLenses
              ? LINE_SWITCHES.filter((l) => lineLenses.available[l.id] && canShow(l.id)).map((l) => ({
                  ...l,
                  on: lineLenses.shown[l.id],
                }))
              : []),
          ]
        : []),
      ...musicSwitches.filter((m) => canShow(m.id)).map((m) => ({ ...m, on: musicOn(m.id) })),
    ],
    panels: PANEL_SWITCHES.filter((p) => panelAvailable[p.id]).map((p) => ({ ...p, on: panelsOpen[p.id] })),
    track: trackSwitches.filter((m) => canShow(m.id)).map((m) => ({ ...m, on: trackOn(m.id) })),
    onToggle: (id) => {
      const item = switches.find((s) => s.id === id);
      if (!item) return;
      const view = switchView(id);
      if (!item.on && view && musicViews.includes(view)) setTab(lensTab(view, layout, activeTab));
      const destination = id === "jazzGlyphs" && !chords.symbols && !leadSheet ? "chart" : id;
      setLastSwitch({ id: destination, on: !item.on, view });
      if (id === "jazzGlyphs") setPreviewJazz((shown) => !shown);
      else if (PANEL_SWITCHES.some((p) => p.id === id)) togglePanel(id as PanelId);
      else if (TRACK_SWITCHES.some((m) => m.id === id)) toggleTrackLens(id as TrackLensId);
      else if (id === "chordSymbols" || id === "romanNumerals") toggleChordLens(id);
      else if (LINE_SWITCHES.some((l) => l.id === id)) toggleLineLens(id as LineLensId);
      else if (MUSIC_SWITCHES.some((m) => m.id === id)) toggleMusicLens(id as MusicLensId);
      else toggleLens(id as LensId);
    },
  };
  const switches = [...lensSwitches.labels, ...lensSwitches.panels, ...(lensSwitches.track ?? [])];
  for (const item of switches) {
    const target = switchView(item.id);
    if (target && musicViews.includes(target))
      item.title = `${target === "staff" ? "Staff" : "Roll"} · ${item.title}`;
    const hint = lensHelp(item.id, model?.code === code ? model : null, rollFixed);
    if (hint) item.hint = hint;
  }
  const touched = switches.find((item) => item.id === lastSwitch?.id);
  if (touched && lastSwitch) {
    if ((lastSwitch.on || (rollFixed && lastSwitch.view === "staff")) && touched.hint)
      lensSwitches.notice = touched.hint;
    if (!lastSwitch.on && touched.id === "sections" && panelsOpen.form)
      lensSwitches.notice = "Form map keeps the sections visible. Close Form map to hide them.";
    if (!lastSwitch.on && touched.id === "chordSymbols" && leadSheet)
      lensSwitches.notice =
        "The lead sheet always shows chord names. Turn off Lead sheet to hide them on Staff.";
    if (!lastSwitch.on && touched.id === "scope" && codePanels.includes("scope"))
      lensSwitches.notice = "Your code still asks for the scope. Remove .scope() to close it.";
    if (!lastSwitch.on && touched.id === "spectrum" && codePanels.includes("fscope"))
      lensSwitches.notice = "Your code still asks for the spectrum. Remove .fscope() to close it.";
  }
  const stale = anyPlaying
    ? model !== null && model.code !== playedCode
    : audibleDraft === null || model?.code !== audibleDraft;
  const previewLabel = stale && (anyPlaying ? "Playing a different version" : "Score preview");
  // A trailing dot is expected while choosing a method. Defer the preview warning
  // until the list closes, while still showing an explicit Run failure immediately.
  const evalError = !completing && analysis.errorCode === code ? analysis.error : null;
  // The Run's own error wins (it is what Strudel said); otherwise the static analysis's, made friendly.
  const issue = runIssue && runIssue.code === code ? runIssue : null;
  const banner: { message: string; detail: string; range?: CodeRange | null } | null =
    issue?.kind === "error"
      ? issue
      : evalError
        ? evalError.kind === "timeout"
          ? { message: "That took too long — infinite loop or huge pattern?", detail: evalError.message }
          : evalError.kind === "lint"
            ? // Oak's own lint already speaks to the learner ("`stack` unlocks in the lesson “Together Now”");
              // the Strudel-error rewording would misread a locked mini-notation operator as a typo.
              { message: evalError.message, detail: evalError.message }
            : friendlyEvalError(evalError.message, code, evalError.pos ?? null)
        : null;
  const missing = useMemo(
    () => (model?.code === code ? soundHelp(code, model.diagnostics) : null),
    [model, code],
  );
  const badChord = useMemo(
    () => (model?.code === code ? chordHelp(code, model.diagnostics) : null),
    [model, code],
  );
  const canRepair =
    props.readOnly !== true &&
    handle &&
    !handle.disposed &&
    missing &&
    (handle.editableRanges()?.some((r) => r.from <= missing.from && missing.to <= r.to) ?? true);
  const canRepairChord =
    props.readOnly !== true &&
    handle &&
    !handle.disposed &&
    badChord &&
    badChord.suggest !== null &&
    (handle.editableRanges()?.some((r) => r.from <= badChord.from && badChord.to <= r.to) ?? true);
  const silent =
    !banner &&
    (issue?.kind === "silent" ||
      (model !== null && model.code === code && model.events.length === 0 && !analysis.pending));
  const silenced = useCallback((t: string) => isSilenced(heard, t), [heard]);
  const tracks = model?.tracks ?? [];
  const trackChips = props.trackChips ?? null;
  const hasTrackChips = trackChips !== null;
  const chips = useMemo(() => trackChips?.chipsOf(tracks) ?? null, [trackChips, tracks]);
  const chipMeta = useMemo(() => {
    if (!chips) return undefined;
    const map = new Map<string, { shortLabel?: string; role?: string; group?: "today" | "song" }>();
    for (const c of chips) {
      if (c.shortLabel !== undefined || c.role !== undefined || c.group !== undefined) {
        map.set(c.id, {
          ...(c.shortLabel !== undefined ? { shortLabel: c.shortLabel } : {}),
          ...(c.role !== undefined ? { role: c.role } : {}),
          ...(c.group !== undefined ? { group: c.group } : {}),
        });
      }
    }
    return map.size > 0 ? map : undefined;
  }, [chips]);
  const applyChips = (next: MuteMap) => {
    setChipMutes(next);
    if (trackChips) applyMutes(trackChips.mutesOf(next, tracks));
  };
  // The tracks changed under muted or soloed chips (a new line, a song with another take): the player's mutes are
  // read again from the chips, so a soloed part still silences a line that appeared after the click.
  const tracksKey = tracks.join("\n");
  useEffect(() => {
    if (!trackChips || (chipMutes.muted.size === 0 && chipMutes.solo === null)) return;
    const next = trackChips.mutesOf(chipMutes, tracks);
    if (!sameMutes(mutesNow.current, next)) applyMutes(next);
  }, [tracksKey, trackChips, chipMutes]);
  // Switching between "In your song" (grouped trackChips) and "Today's code" (plain tracks) changes the mute
  // namespace completely; reset both chipMutes and mutes so soloing a song part never leaves Today's code silently
  // muted and muting in Today's code never leaves phantom hidden mutes in the song mix.
  const prevHasTrackChips = useRef(hasTrackChips);
  useEffect(() => {
    if (prevHasTrackChips.current === hasTrackChips) return;
    prevHasTrackChips.current = hasTrackChips;
    setChipMutes(NO_MUTES);
    applyMutes(NO_MUTES);
  }, [hasTrackChips]);
  const harmony = model?.harmony ?? null;
  const ranges = useMemo(
    () => (model && panelsOpen.range ? rangeLines(model.events) : null),
    [model, panelsOpen.range],
  );
  const lead = useMemo(() => (model && leadSheet ? leadEvents(model) : null), [model, leadSheet]);
  const leadChords = useMemo(
    () =>
      props.leadSheet?.chart
        ? props.leadSheet.chart.map((c) => ({
            bar: props.pickup ? c.bar : c.bar - 1,
            beat: c.beat,
            symbol: c.symbol,
          }))
        : undefined,
    [props.leadSheet?.chart, props.pickup],
  );
  const chordSet = useMemo(
    () => ({ symbols: chords.symbols || leadSheet, romans: chords.romans }),
    [chords.symbols, chords.romans, leadSheet],
  );

  const ribbon = showRibbon
    ? {
        sections,
        energy: lines?.form.energy ?? [],
        problem: lines?.problem ?? null,
        currentBar,
        loop: sectionLoop,
        onLoop: loopSection,
        pickup: Boolean(props.pickup),
        showEnergy: panelsOpen.form === true,
      }
    : null;
  // --- Wave 6: what U12–U17 add to the roll ----------------------------------------------------------
  const guideOn = musicOn("guideTones");
  const keyRibbonOn = musicOn("keyPlan") && musicHas.keyPlan;
  const compareKeys = props.roll?.compareKeys === true && musicHas.keyPlan;
  // Match the ribbon's own track and audible bar. A hidden key plan must stay hidden here too.
  // A drum-only piece (no pitched notes at all) has no key signature to show on Transport.
  const hasPitchedNotes = model ? model.events.some((e) => e.midi !== null) : false;
  const drumOnly = model !== null && model.events.length > 0 && !hasPitchedNotes;
  const transportKey = drumOnly
    ? null
    : musicHas.keyPlan
      ? keyRibbonOn && colour
        ? keyOfRibbon(colour.keys, currentBar ?? 0)
        : null
      : keySpec;
  const beatGridOn = musicOn("beatGrid");
  // The mode's colour note is ringed while the key panel is open on a mode the learner knows (or wrote).
  const modeKnown =
    keyNow !== null &&
    isColourMode(keyNow) &&
    (source === null || unlockedSet.has(MODE_TOOLS[keyNow.mode as keyof typeof MODE_TOOLS] ?? ""));
  const modeOn = panelsOpen.key && modeKnown && (colour?.mode.size ?? 0) > 0;
  const ghostsOn = source === null || unlockedSet.has(VELOCITY_TOOL);
  const rollMusic: RollMusic = useMemo(
    () => ({
      guide: guideOn ? (colour?.guide ?? null) : null,
      grid: beatGridOn ? (colour?.rhythm?.grid ?? null) : null,
      pushes: beatGridOn ? (colour?.rhythm?.pushes ?? null) : null,
      ghosts: ghostsOn ? (colour?.rhythm?.ghosts ?? null) : null,
      modeTones: modeOn ? (colour?.mode ?? null) : null,
      keys:
        keyRibbonOn && colour
          ? compareKeys
            ? colour.keys.map((s) => ({ ...s, change: null }))
            : colour.keys
          : null,
      compareKeys,
      currentBar,
      chromaticSyllables: depth.chromatic,
    }),
    [colour, guideOn, beatGridOn, ghostsOn, modeOn, keyRibbonOn, compareKeys, currentBar, depth.chromatic],
  );
  const guideMarks = guideOn ? (colour?.guide.marks ?? null) : null;
  const keyExtras: KeyExtras = {
    unlocked: source === null ? null : unlockedSet,
    taught,
    onChord: (midis) => audition([...midis]),
  };
  const bassMarks = lineLenses?.shown.bassRoles ? (lines?.bassMarks ?? null) : null;
  const blueNotes = lineLenses?.shown.blueNotes ? (lines?.blue ?? null) : null;
  const badges = useMemo(() => swingBadges(lines?.swing ?? []), [lines]);
  const focusTrack = useMemo(() => {
    if (!model) return null;
    const ranges = handle?.editableRanges() ?? [];
    if (ranges.length === 0) return null;
    for (const e of model.events) {
      if (e.midi === null || e.band) continue;
      if (e.locs.some((l) => ranges.some((r) => l.from < r.to && l.to > r.from))) return e.track;
    }
    return null;
  }, [model, handle]);

  const hasViews = musicViews.length > 0 || showKeyboard || circleGuide || Boolean(props.musicHeader);
  const showBoth =
    musicViews.includes("roll") &&
    musicViews.includes("staff") &&
    (layout === "stacked" || activeTab === "both");
  const wide = measured && width >= 860;
  const twoCol = variant === "full" && hasViews && wide && (layout === "stacked" || layout === "tabs");
  const [split, setSplit] = useState<number | null>(null);
  const preferred = split ?? (props.studio === "compose" ? 63 : 54);
  const desk = studio && twoCol ? studioSplit(width, preferred) : null;
  const rollWidth = desk ? width - 16 - desk.codeWidth : twoCol ? Math.floor((width - 8) / 2) : width;
  const rollGutter = defaultGutter(labels.gutter);
  const rollPlotWidth = Math.max(120, rollWidth - rollGutter);

  const renderView = (v: MusicView) => {
    if (!model)
      return <p className="oak-muted">{analysis.pending ? "Reading the code…" : "No music yet."}</p>;
    if (v === "roll")
      return (
        <>
          <PianoRoll
            studio={studio}
            model={previewRoll ?? model}
            pickupStart={pad}
            bus={bus}
            clock={clock}
            color={labels.color}
            labels={labels.gutter}
            noteLabels={labels.note}
            scaleGuide={scaleGuide}
            readMelody={degreeLabelsVisible && !!props.roll?.readMelody && !previewRoll}
            readStacks={degreeLabelsVisible && !previewRoll}
            staffReadsMelody={
              musicViews.includes("staff") &&
              (layout === "stacked" || activeTab === "both") &&
              labels.staff.degree &&
              labels.staff.solfege &&
              labels.hover.degree &&
              labels.hover.solfege
            }
            drumLengths={!!props.roll?.drumLengths}
            hover={scaleGuide === "off" ? labels.hover : { ...labels.hover, degree: true }}
            ghosts={ghosts}
            barMarks={marks.barMarks}
            silenced={silenced}
            onAudition={(e) => e.midi !== null && audition(e.midi)}
            stale={!previewRoll && previewLabel}
            loop={loopOn && !previewRoll ? region : null}
            minBars={props.fullSpan || sections.length > 0 || props.pickup ? (previewRoll ?? model).bars : 1}
            height={rollHeight({
              mini: variant === "mini",
              both: showBoth,
              first: props.transport === "first",
              ...(studio && { studioHeight: availHeight }),
            })}
            {...(chords.band && harmony
              ? {
                  chordBand: {
                    regions: harmony.regions,
                    source: harmony.source,
                    symbols: chords.symbols,
                    romans: chords.romans,
                    fn: chords.fn,
                    pickup: Boolean(props.pickup),
                    chords: model.band,
                    ...(jazzSymbols ? { jazz: jazzSymbols } : {}),
                  },
                }
              : {})}
            {...(panelsOpen["chord-tones"]
              ? {
                  chordTones: {
                    marks: harmony?.melody ?? new Map(),
                    percent: chordTonePercent(harmony),
                    strong: harmony?.strong ?? null,
                  },
                }
              : {})}
            {...(ranges ? { ranges } : {})}
            {...(ribbon ? { ribbon } : {})}
            {...(bassMarks && bassMarks.size > 0 ? { bassMarks } : {})}
            {...(blueNotes && blueNotes.size > 0 ? { blueNotes } : {})}
            music={previewRoll ? { ...rollMusic, keys: null } : rollMusic}
            track={rollTrack}
            focusTrack={focusTrack}
            scrollKey={props.id}
            {...(variant !== "mini" && (props.rollFollowBars ?? FOLLOW_PAGE_BARS) > 0
              ? {
                  followBars:
                    props.rollFollowBars ?? followBarsFor(harmony?.regions, model.bars, rollPlotWidth),
                }
              : {})}
          />
          {props.studyChords && panelsOpen["chord-tones"] && model.code === code && handle && (
            <>
              {pinnedBar && (
                <BarReplay
                  key={`replay:${model.code}`}
                  pin={pinnedBar}
                  model={model}
                  editor={handle}
                  playing={anyPlaying}
                  mutes={heard}
                  done={() => pinBar(null)}
                />
              )}
              <ChordToneGuide
                key={model.code}
                model={model}
                editor={handle}
                playing={anyPlaying}
                mutes={heard}
                pin={pinBar}
              />
            </>
          )}
        </>
      );
    if (v === "staff")
      return (
        <>
          {/* No roll beside the staff (or the staff tab alone): the ribbon rides over the staff instead. */}
          {ribbon && (!musicViews.includes("roll") || (layout === "tabs" && activeTab === "staff")) ? (
            <div className="oak-staff-ribbon">
              <SectionRibbon {...ribbon} axis={linearAxis(Math.max(200, rollWidth - 4), model.bars)} />
            </div>
          ) : null}
          {panelsOpen.lead && model.code === code ? (
            <p className="oak-lead-note" role="status" data-testid="lead-note">
              {!lead?.length ? (
                props.readOnly ? (
                  "A lead sheet needs a melody. The full staff is open."
                ) : (
                  <>
                    Add a melody line named <code>mel</code> for a lead sheet. The full staff is open.
                  </>
                )
              ) : (
                <>
                  Showing <code>{lead[0]?.track}</code>
                  {leadChords?.length || model.harmony?.labels.length
                    ? " with chord names. Turn off Lead sheet to see all parts."
                    : props.readOnly
                      ? " without chord names."
                      : ". Add chords to see their names above the tune."}
                </>
              )}
            </p>
          ) : null}
          <StaffView
            model={model}
            bus={bus}
            stale={previewLabel}
            loopLabel={loopOn ? regionLabel(region, Boolean(props.pickup)) : null}
            loopFrom={loopOn ? region.from : null}
            loopBars={loopOn ? region.bars : null}
            hover={labels.hover}
            annotations={labels.staff}
            chordSet={chordSet}
            playBar={currentBar}
            {...(guideMarks && guideMarks.size > 0 ? { guide: guideMarks } : {})}
            {...(lead ? { lead } : {})}
            {...(leadChords ? { leadChords } : {})}
            {...(props.leadSheet?.title ? { leadTitle: props.leadSheet.title } : {})}
          />
        </>
      );
    return null;
  };

  // If the task starts with a listen, keep the target beside the
  // editor even on a short screen. Later hints keep the same gates.
  const listenFirst =
    variant !== "mini" && fb && props.editorHeader && props.target?.audible === "always" && can.ab && ab;
  // Without a feedback panel (e.g. checkpoints), keep always-audible A/B directly under the transport
  // so A · yours / B · target stay next to Play and above the fold.
  const topAB = variant !== "mini" && !fb && props.target?.audible === "always" ? ab : null;
  const livePanel = props.liveEditing && handle && !props.readOnly && (
    <LiveTools
      key={handle.id}
      api={liveTools}
      editor={handle}
      code={code}
      ctx={props.lessonCtx}
      model={model}
      clock={clock}
      practice={practice}
      showPartColors={studio && labels.color === "part"}
      playing={anyPlaying}
      playedCode={playedCode}
      loop={loopOn}
      loopStart={loopOn && !props.pickup ? region.from : null}
      unlocked={props.lint.unlocked}
    />
  );
  const bench = (
    // biome-ignore lint/a11y/noStaticElementInteractions: workbench-level shortcuts (ux §7.10)
    <div
      ref={rootRef}
      className={`oak-workbench oak-workbench--${variant} oak-layout--${layout}${hasViews ? "" : " oak-workbench--no-views"}${wide ? " oak-workbench--wide" : ""}`}
      data-testid="workbench"
      data-studio-workbench={props.studio}
      style={desk ? ({ "--studio-code": `${desk.codeWidth}px` } as CSSProperties) : undefined}
      data-editor-id={id}
      data-playing={anyPlaying ? "1" : "0"}
      data-loop={loopOn ? `${region.from + 1}-${region.from + region.bars}` : undefined}
      data-looping={loop.playing ? "1" : "0"}
      data-metronome={metronomeOn ? "1" : "0"}
      data-analysis={analysis.pending ? "pending" : model ? "ready" : "none"}
      data-labels={labels.mode}
      data-lenses={
        labels.mode === "lenses"
          ? (["degree", "solfege", "noteName"] as const).filter((k) => labels.note[k]).join(" ")
          : undefined
      }
      data-key={keyNow ? `${keyNow.tonic} ${keyNow.mode}` : undefined}
      data-panels={(Object.keys(panelsOpen) as PanelId[]).filter((p) => panelsOpen[p]).join(" ")}
      data-chords={[
        chords.symbols ? "symbols" : "",
        chords.romans ? "romans" : "",
        chords.fn ? "function" : "",
      ]
        .filter(Boolean)
        .join(" ")}
      data-targets={targetText}
      data-sections={sections.length > 0 ? sections.map((x) => x.tag).join(" ") : undefined}
      data-form-problem={lines?.problem ? "1" : undefined}
      data-line-lenses={
        lineLenses
          ? LINE_SWITCHES.filter((l) => lineLenses.shown[l.id])
              .map((l) => l.id)
              .join(" ")
          : undefined
      }
      data-piece-bars={loopBars}
      data-music-lenses={MUSIC_SWITCHES.filter((m) => musicOn(m.id) && musicHas[m.id])
        .map((m) => m.id)
        .join(" ")}
      data-track-lenses={TRACK_SWITCHES.filter((m) => trackOn(m.id))
        .map((m) => m.id)
        .join(" ")}
      data-chord-style={jazzGlyphs ? "jazz" : undefined}
      data-depth={[
        depth.sevenths ? "sevenths" : "",
        depth.applied ? "applied" : "",
        depth.borrowed ? "borrowed" : "",
        depth.chromatic ? "chromatic" : "",
      ]
        .filter(Boolean)
        .join(" ")}
      data-key-plan={
        colour && colour.keys.length > 1 ? colour.keys.map((k) => k.text).join(" → ") : undefined
      }
      // Focusable (not a tab stop) so a click on the roll or the staff gives the workbench its keys.
      tabIndex={-1}
      onKeyDown={onKeyDown}
    >
      {studio && (
        <div className="studio-code-title">
          <CodeXml aria-hidden size={17} /> Strudel
          <span>
            <kbd>{formatKeys("Mod+Enter", IS_MAC)}</kbd> {anyPlaying ? "Update" : "Play"}
          </span>
          <span>
            <kbd>{formatKeys("Mod+.", IS_MAC)}</kbd> Stop
          </span>
        </div>
      )}
      <div className="oak-wb-editor">
        {props.editorHeader?.({
          code,
          readOnly: props.readOnly === true,
          boxed: typeof props.readOnly === "object",
          playing: anyPlaying,
          unplayed: playedCode !== null && playedCode !== code,
          busy: busy || !handle,
          replay: async () => {
            if (!handle || handle.disposed || busyRef.current) return;
            const gen = ++startGenRef.current;
            busyRef.current = true;
            setBusy(true);
            try {
              await oak.unlock();
              if (startGenRef.current !== gen || handle.disposed) return;
              if (loopOn) {
                await startLoop(handle.getCode());
                if (startGenRef.current !== gen) loop.stop();
              } else {
                await handle.play();
                if (startGenRef.current !== gen && !handle.disposed) handle.stop();
              }
            } finally {
              if (startGenRef.current === gen) {
                busyRef.current = false;
                setBusy(false);
              }
            }
          },
          setCode: (next) => handle?.setCode(next),
          boxCount:
            handle && !incompatible && typeof props.readOnly === "object"
              ? props.readOnly.editable.length
              : 0,
          editBox: (index) => {
            const range = handle?.editableRanges()?.[index];
            if (handle && !handle.disposed && range) {
              handle.focusRanges([range]);
              handle.view.focus();
            }
          },
          flash: (ranges) => handle?.flashRanges(ranges, 1400),
        })}
        {listenFirst && (
          <div className="border-b border-border bg-surface px-4 py-1 text-sm">
            <ABButtons ab={listenFirst} labels={props.abLabels ?? null} />
          </div>
        )}
        {boxedStarter !== undefined && (incompatible || previousDraft !== null) && (
          <div className="oak-notice">
            <span role="status">
              {incompatible
                ? "This saved draft no longer matches the locked code. Copy any text you want to keep before restoring the starter."
                : "Starter restored. You can bring back the previous draft until you edit or leave."}
            </span>
            <button
              type="button"
              className="oak-link-button ml-2"
              onClick={() => {
                if (!handle || handle.disposed || handle.getCode() !== code) return;
                if (incompatible) {
                  setKeptDraft({ id: props.id, starter: boxedStarter, code });
                  handle.setCode(boxedStarter, { undoable: false });
                } else if (previousDraft !== null) {
                  handle.setCode(previousDraft, { undoable: false });
                  setKeptDraft(null);
                }
              }}
            >
              {incompatible ? "Restore starter" : "Bring back my draft"}
            </button>
          </div>
        )}
        <div
          ref={editorRoot}
          className="oak-editor-root"
          data-testid="editor-root"
          onKeyDownCapture={(ev) => {
            if (loopOnRef.current && (ev.metaKey || ev.ctrlKey) && !ev.altKey && ev.key === "Enter") {
              ev.preventDefault();
              ev.stopPropagation();
              const live = liveHandle.current;
              if (live && !live.disposed) void runLoopFromEditor(live.getCode());
            }
          }}
        />
        {!studio && livePanel}
      </div>
      <TransportBar
        studio={studio}
        showPartColors={labels.color === "part"}
        transportAction={props.transportAction}
        playing={
          anyPlaying ||
          !!ab?.alternating ||
          audibleDraft !== null ||
          !!previewKey ||
          (circleGuide && !!preview.pending)
        }
        playText={props.playText === true}
        busy={busy}
        disabled={!handle}
        onToggle={() => void onToggle()}
        clock={clock}
        meter={meter}
        {...(guide?.change && { onGrouping: guide.change })}
        cps={model?.cps ?? null}
        cpsDefault={model ? !model.cpsSet : false}
        loopBars={previewRoll ? 1 : loopBars}
        pickup={Boolean(props.pickup)}
        keySpec={previewKey ?? transportKey}
        lessonKey={
          !!props.playbackHeader &&
          !!props.lessonCtx.key &&
          !previewKey &&
          !musicHas.keyPlan &&
          (!model?.keySpans.length || model.keySpans[0]?.source === "declared")
        }
        estimatedKey={
          model?.keySpans[0]?.source === "estimate" ||
          (!!model?.key && !model.keySpans.length && !props.lessonCtx.key)
        }
        {...(chips
          ? {
              tracks: chips.map((c) => c.id),
              trackLabel: (id: string) => chips.find((c) => c.id === id)?.label ?? id,
              ...(chipMeta ? { chipMeta } : {}),
              mutes: chipMutes,
              onMute: (id: string) => applyChips(toggleMute(chipMutes, id)),
              onSolo: (id: string) => applyChips(toggleSolo(chipMutes, id)),
              onClearSolo: () => applyChips({ solo: null, muted: chipMutes.muted }),
            }
          : {
              tracks,
              ...(props.trackLabel ? { trackLabel: props.trackLabel } : {}),
              mutes: heard,
              onMute: (t: string) =>
                applyMutes(heard.muted.has(t) && !mutes.muted.has(t) ? mutes : toggleMute(mutes, t)),
              onSolo: (t: string) => applyMutes(toggleSolo(heard, t)),
              onClearSolo: () => applyMutes({ solo: null, muted: mutes.muted }),
            })}
        badges={badges}
        practiceTempo={practice}
        onPracticeTempo={onPracticeTempo}
        readOnly={props.readOnly === true}
        minimal={
          props.transport === "minimal" ||
          (props.transport === "first" &&
            practice === 1 &&
            !loopOn &&
            !metronomeOn &&
            chipMutes.solo === null &&
            mutes.solo === null)
        }
        {...(props.transport !== "first" &&
        (lensBar || anyPanelAvailable || musicSwitches.length > 0 || trackSwitches.length > 0)
          ? { lenses: lensSwitches }
          : {})}
        {...(loopControls && (props.transport !== "first" || loopOn || metronomeOn)
          ? {
              loop: {
                on: loopOn,
                label: regionLabel(region, Boolean(props.pickup)),
                onToggle: toggleLoop,
                onStep: stepLoop,
                ...(studio &&
                  !props.pickup &&
                  !previewRoll &&
                  loopBars > 1 &&
                  loopBars <= 16 && {
                    ruler: {
                      region,
                      select: (next: LoopRegion) => {
                        setRegion(next);
                        setLoopOn(true);
                        reportLoop(true, next);
                        // An active loop follows region changes without reloading the pattern.
                        if (handle && !handle.disposed && handle.playing)
                          void restartLoop(playedCode ?? handle.getCode());
                      },
                    },
                  }),
                can: {
                  shrink: canStep("shrink"),
                  extend: canStep("extend"),
                  earlier: canStep("earlier"),
                  later: canStep("later"),
                },
              },
              metronome: { on: metronomeOn, onToggle: () => setMetronomeOn((on) => !on) },
            }
          : {})}
      />
      {/* Keep Play next to the code in tab order. Shift+Tab goes straight
          from Stop to the same selection, even with Pattern expanded. */}
      {studio && livePanel}
      {desk && (
        <StudioDivider width={width} preferred={preferred} onChange={setSplit} reset={() => setSplit(null)} />
      )}
      {topAB ? (
        <section
          className="oak-ab-strip"
          aria-label={props.abLabels ? "Compare versions" : "Compare with target"}
        >
          <ABButtons ab={topAB} labels={props.abLabels ?? null} />
        </section>
      ) : null}
      {props.toolbar ? <div className="oak-wb-toolbar">{props.toolbar}</div> : null}
      {banner ? (
        <div className="oak-banner" role="status" data-testid="eval-banner">
          <p>
            {/* Oak's lint names code in backticks ("`n` unlocks in …"): drawn as inline code, never raw. */}
            <strong>Code didn't run.</strong> <InlineCode text={banner.message} />
            {model ? (
              <span className="oak-muted">
                {anyPlaying
                  ? " The last version that ran keeps playing."
                  : " Showing the last version that ran."}
              </span>
            ) : null}
          </p>
          {banner.range && banner.range.to > banner.range.from && handle ? (
            <button
              type="button"
              className="oak-link-button"
              onClick={() => {
                if (!banner.range || handle.disposed || handle.getCode() !== code) return;
                handle.focusRanges([banner.range]);
                handle.view.focus();
              }}
            >
              Select in code
            </button>
          ) : null}
          {banner.detail && banner.detail !== banner.message ? (
            <details className="oak-banner-detail">
              <summary>Details</summary>
              <code>{banner.detail}</code>
            </details>
          ) : null}
        </div>
      ) : missing ? (
        <div className="oak-notice" role="status" data-testid="missing-sound">
          {missing.label && <strong>{missing.label} · </strong>}
          Oak doesn’t have a sound called <code>{missing.name}</code>. This part may be silent.
          {canRepair &&
            missing.choices.map((name) => (
              <button
                type="button"
                className="oak-link-button ml-2"
                key={name}
                onClick={() => {
                  if (!handle || handle.disposed || handle.getCode() !== code) return;
                  const { from, to } = missing;
                  handle.view.dispatch({
                    changes: { from, to, insert: name },
                    selection: { anchor: from, head: from + name.length },
                    userEvent: "input.sound",
                    scrollIntoView: true,
                  });
                  handle.view.focus();
                }}
              >
                Use {name}
              </button>
            ))}
        </div>
      ) : badChord ? (
        <div className="oak-notice" role="status" data-testid="unknown-chord">
          {badChord.label && <strong>{badChord.label} · </strong>}
          <code>{badChord.sym}</code> {badChord.why}.
          {badChord.suggest && canRepairChord ? (
            <button
              type="button"
              className="oak-link-button ml-2"
              onClick={() => {
                if (!handle || handle.disposed || handle.getCode() !== code || !badChord.suggest) return;
                const { from, to, suggest } = badChord;
                handle.view.dispatch({
                  changes: { from, to, insert: suggest },
                  selection: { anchor: from, head: from + suggest.length },
                  userEvent: "input.chord",
                  scrollIntoView: true,
                });
                handle.view.focus();
              }}
            >
              Replace with {badChord.suggest}
            </button>
          ) : badChord.suggest ? (
            <>
              {" "}
              Write <code>{badChord.suggest}</code>.
            </>
          ) : null}
        </div>
      ) : silent ? (
        <p className="oak-notice" role="status" data-testid="eval-silent">
          The code runs, but it plays no notes yet.
        </p>
      ) : null}
      {hasViews ? (
        <div
          className={[
            "oak-wb-views",
            circleGuide && "oak-circle-guide",
            showKeyboard && "oak-wb-views--with-keyboard",
            showBoth && "oak-wb-views--both",
          ]
            .filter(Boolean)
            .join(" ")}
        >
          {/* The ring needs the first scale and tempo. During initial analysis
              the existing loading message occupies this space. */}
          {circleGuide && model && handle ? (
            <CircleOfFifths current={previewKey ?? keyNow} keys={keysOfPiece} preview={preview} guided />
          ) : null}
          {/* Editing a hit must not resize the editor. Keep the last grid's space
              while analysis catches up, with its obsolete hits hidden and inert. */}
          {model && props.musicHeader && (
            <div
              style={{ display: "contents", visibility: model.code === code ? undefined : "hidden" }}
              inert={model.code !== code}
            >
              {props.musicHeader({
                model,
                ...(props.point?.source === "roll" ? { pickedAnswer: props.point.id } : {}),
                clock,
                following: !stale && model.code === code,
                silenced,
                select: (events) => bus.select({ events }, "roll"),
              })}
            </div>
          )}
          {layout === "tabs" && musicViews.length > 1 ? (
            <>
              <div role="tablist" aria-label="Music views" className="oak-tabs">
                {tabs.map((v) => (
                  <button
                    key={v}
                    id={`${tabIds}-${v}`}
                    type="button"
                    role="tab"
                    aria-selected={activeTab === v}
                    aria-controls={`${tabIds}-panel`}
                    tabIndex={activeTab === v ? 0 : -1}
                    onClick={() => setTab(v)}
                    onKeyDown={onTabKey}
                    data-testid={`tab-${v}`}
                  >
                    {v === "roll" ? "Roll" : v === "staff" ? "Staff" : "Both"}
                    {v === "staff" && panelsOpen.lead && activeTab === "roll" ? (
                      <span className="oak-tab-detail"> · Lead sheet</span>
                    ) : null}
                  </button>
                ))}
              </div>
              <div
                role="tabpanel"
                id={`${tabIds}-panel`}
                aria-labelledby={`${tabIds}-${activeTab}`}
                className="oak-tabpanel"
              >
                {activeTab === "both" && model
                  ? musicViews.map((v) => <div key={v}>{renderView(v)}</div>)
                  : renderView(activeTab === "both" ? "roll" : activeTab)}
              </div>
            </>
          ) : model ? (
            musicViews.map((v) => <div key={v}>{renderView(v)}</div>)
          ) : musicViews.length > 0 ? (
            // Nothing to draw yet: one line, not one per view side by side.
            <div>{renderView(musicViews[0] ?? "roll")}</div>
          ) : null}
          {showKeyboard ? (
            <div className="oak-keyboard-wrap">
              {typingRoot !== null ? (
                <div className="oak-typing-bar" role="status" data-testid="typing-indicator">
                  <span>Typing keyboard on</span>
                  <button
                    type="button"
                    className="oak-link-button"
                    onClick={() => setTyping(false)}
                    data-testid="stop-typing"
                  >
                    Stop typing
                  </button>
                </div>
              ) : null}
              <Keyboard
                model={model}
                keySpec={keySpec}
                bus={bus}
                onAudition={audition}
                typing={typing}
                octave={octave}
                pressed={pressed}
                degrees={labels.keyboardDegrees}
                explore={!!props.exploreKeys}
              />
            </div>
          ) : null}
        </div>
      ) : null}
      {(anyPanel && !circleGuide) || panelsOpen.form || panelsOpen.chart || scopeShown ? (
        <div
          className={`oak-wb-panels${[panelsOpen.key, panelsOpen.circle, panelsOpen.form, panelsOpen.chart, scopeShown].filter(Boolean).length > 1 ? " oak-wb-panels--two" : ""}`}
        >
          <div className="oak-wb-panels-grid">
            {panelsOpen.key ? (
              <KeyPanel current={keyNow} keys={keysOfPiece} preview={preview} extras={keyExtras} />
            ) : null}
            {panelsOpen.circle ? (
              <CircleOfFifths current={keyNow} keys={keysOfPiece} preview={preview} extras={keyExtras} />
            ) : null}
            {panelsOpen.form ? (
              <FormMap
                form={lines?.form ?? null}
                sections={sections}
                problem={lines?.problem ?? null}
                listeningPair={lines?.listeningPair ?? null}
                loop={loopOn ? (sectionLoop ?? { ...region, tag: "" }) : null}
                onLoop={loopSection}
                currentBar={currentBar}
                pickup={Boolean(props.pickup)}
                cut={lines?.cut ?? null}
              />
            ) : null}
            {panelsOpen.chart && model ? (
              <ChartPanel
                regions={harmony?.regions ?? []}
                meter={model.meter}
                bars={model.bars}
                pickup={Boolean(props.pickup)}
                swing={(lines?.swing ?? []).find((t) => t.swung !== null)?.swung ?? null}
                blues={lines?.blues ?? null}
                currentBar={currentBar}
                period={Math.max(model.totalBars ?? 0, alternationBars(model.code))}
                chordStyle={jazzGlyphs ? "jazz" : "lead-sheet"}
                sections={sections}
                canSetLength={!props.fullSpan}
              />
            ) : null}
            {scopeShown ? (
              wantWave || wantSpectrum ? (
                <ScopePanel
                  tap={oak.scope}
                  show={{ wave: wantWave, spectrum: wantSpectrum }}
                  playing={anyPlaying}
                  probe={probes[0]?.probe ?? null}
                  probeKind={probes[0]?.kind ?? null}
                  f0={probes[0]?.f0 ?? null}
                  sourceNote={sourceNote}
                  shapes={runHaps?.shapes ?? null}
                  firstNoteOnly={runHaps?.firstNoteOnly ?? false}
                  ran={runHaps !== null}
                  registers={trackOn("registers") ? (tk?.registers ?? null) : null}
                  keySpec={model?.key ?? null}
                />
              ) : (
                <section className="oak-wb-panel oak-scope" aria-label="Sound" data-testid="probe-panel">
                  {probes.slice(0, 1).map((pr) => (
                    <ProbeView
                      key={pr.kind}
                      probe={pr.probe}
                      kind={pr.kind}
                      f0={pr.f0}
                      ran={runHaps !== null}
                    />
                  ))}
                </section>
              )
            ) : null}
            {scopeShown && (wantWave || wantSpectrum) && probes.length > 1 ? (
              <section
                className="oak-wb-panel oak-scope"
                aria-label="More of the sound"
                data-testid="probe-more"
              >
                {probes.slice(1).map((pr) => (
                  <ProbeView
                    key={pr.kind}
                    probe={pr.probe}
                    kind={pr.kind}
                    f0={pr.f0}
                    ran={runHaps !== null}
                  />
                ))}
              </section>
            ) : null}
          </div>
        </div>
      ) : null}
      {topAB ? null : variant !== "mini" && !fb && props.target && props.abLabels ? (
        ab ? (
          <ABStrip ab={ab} labels={props.abLabels} />
        ) : null
      ) : variant !== "mini" && fb && !(listenFirst && !fb.result && !fb.onRequestHint) ? (
        <FeedbackPanel
          result={fb?.result ?? null}
          playback={
            previewKey
              ? "preview"
              : anyPlaying || audibleDraft !== null
                ? (audibleDraft ?? playedCode) === code
                  ? "playing"
                  : "changed"
                : playedCode === code
                  ? "played"
                  : "ready"
          }
          rung={fb?.rung ?? 0}
          {...(fb?.hintPending === undefined ? {} : { hintPending: fb.hintPending })}
          {...(fb?.passed === undefined ? {} : { passed: fb.passed })}
          {...(fb?.ladder === undefined ? {} : { ladder: fb.ladder })}
          {...(fb?.onRequestHint ? { onRequestHint: fb.onRequestHint } : {})}
          {...(renderFeedback ? { render: renderFeedback } : {})}
          bus={bus}
          abAudible={props.target?.audible ?? "fromHint2"}
          ab={listenFirst ? null : ab}
          {...(props.abLabels ? { abLabels: props.abLabels } : {})}
        />
      ) : null}
    </div>
  );
  if (!props.playbackHeader) return bench;
  return (
    <>
      {props.playbackHeader({
        muted: mutes.muted,
        playing: anyPlaying,
        busy: busy || !handle,
        toggle: () => void onToggle(),
        clock,
        region: loopOn ? region : null,
      })}
      {bench}
    </>
  );
}

/** A/B outside grading (Studio: this version against an earlier one): two sides, the side that plays now. */
function ABStrip({
  ab,
  labels,
}: {
  ab: NonNullable<ReturnType<typeof useAB>>;
  labels: { a: string; b: string };
}) {
  return (
    <section className="oak-ab-strip" aria-label="Compare versions" data-testid="ab-controls">
      <button
        type="button"
        className="oak-ab-btn"
        aria-pressed={ab.active === "A"}
        onClick={ab.playA}
        data-testid="ab-a"
      >
        A · {labels.a}
        {ab.pendingSide === "A" ? " …" : ""}
      </button>
      <button
        type="button"
        className="oak-ab-btn"
        aria-pressed={ab.active === "B"}
        onClick={ab.playB}
        data-testid="ab-b"
      >
        B · {labels.b}
        {ab.pendingSide === "B" ? " …" : ""}
      </button>
      {ab.active ? (
        <span className="oak-muted" data-testid="ab-now" aria-live="polite">
          Now playing {ab.active === "A" ? `A · ${labels.a}` : `B · ${labels.b}`}
          {" · "}
          <button type="button" className="oak-ab-btn" onClick={ab.stop}>
            Stop {ab.active}
            <span className="sr-only"> · {ab.active === "A" ? labels.a : labels.b}</span>
          </button>
        </span>
      ) : (
        <span className="oak-muted">Switches on the next bar line. Keys: A and B.</span>
      )}
    </section>
  );
}

/** Band tracks actually audible under `heard` (excluding both directly muted tracks and tracks silenced by a solo). */
export function heardBandTracks<T extends string>(tracks: readonly T[], heard: MuteMap): T[] {
  return tracks.filter((r) => !isSilenced(heard, `band.${r}`));
}

function sameMutes(a: MuteMap, b: MuteMap): boolean {
  if (a.solo !== b.solo) return false;
  const aAlso = a.alsoSolo ?? [];
  const bAlso = b.alsoSolo ?? [];
  if (aAlso.length !== bAlso.length || aAlso.some((x, i) => x !== bAlso[i])) return false;
  if (a.muted.size !== b.muted.size) return false;
  for (const t of a.muted) if (!b.muted.has(t)) return false;
  return true;
}

/**
 * Reconciles a manual Mute/Solo change while FocusPart (`soloLabel`) holds temporary mutes:
 * - Any track whose mute state was manually toggled is pruned from `focusAdded` (learner owns it now).
 * - Remaining temporary `focusAdded` mutes are stripped from the `MuteMap` reported to `onMutes` so they never leak.
 */
export function reconcileManualMutes(
  prev: MuteMap,
  next: MuteMap,
  focusAdded: ReadonlySet<string>,
): { remainingAdded: ReadonlySet<string>; reported: MuteMap } {
  if (focusAdded.size === 0) return { remainingAdded: focusAdded, reported: next };
  const remaining = new Set<string>();
  for (const t of focusAdded) {
    if (prev.muted.has(t) === next.muted.has(t) && next.muted.has(t)) remaining.add(t);
  }
  const reported: MuteMap =
    remaining.size > 0 ? { ...next, muted: new Set([...next.muted].filter((t) => !remaining.has(t))) } : next;
  return { remainingAdded: remaining, reported };
}
