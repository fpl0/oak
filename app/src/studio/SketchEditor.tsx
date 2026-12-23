// One sketch (ux §2.3 "Studio / Sketchbook"): free play in the full Workbench. Every successful Run saves a
// version (autosave; edits not run yet survive a reload in this browser), Mod+S saves a named version, the
// history compares any earlier version (Oak 2.0 W4: offline, at matched loudness, in the `matched-compare` slot), the Band layer (pop or jazz-soul kit) follows the sketch's
// key and tempo, locked tools are hints that never block (contracts §3.1 rule 4), an imported version opens
// as text until the strict check passes (§11.3), Claude can be asked for a listening note, and the code
// exports as a .js file. Oak 2.0 W1: Jam (every Run is a take; the tutor, hints, tips and compare wait; only lint
// errors show), the takes panel after a jam, Focus one part, and the editor slots other W1 tools fill. Oak 2.0 W4:
// Delete and Archive first offer "Finish it anyway" (PLAN F6).
import type { SketchDetail, SketchDimension, SketchVersion, TakeState } from "@oak/api";
import {
  hashSeed,
  type KeySpec,
  type LintResult,
  labelledLines,
  METER_GROUPINGS,
  type MeterId,
  SCALE_MODES,
  type UnlockableId,
} from "@oak/content-kit";
import { lintOak, sectionsFromAst } from "@oak/grader";
import type { EditorHandle, EvalOutcome, MuteMap } from "@oak/strudel";
import { cpsToBpm, METERS, tempoOfCode } from "@oak/theory";
import "./sketch-editor.css";
import { Link, useBlocker, useNavigate } from "@tanstack/react-router";
import {
  Archive,
  ArrowUp,
  BookOpen,
  ChevronDown,
  ChevronLeft,
  Disc3,
  Download,
  History,
  Maximize2,
  Minimize2,
  Pencil,
  Save,
  SlidersHorizontal,
  Trash2,
} from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { bandMeter, bands } from "../../../content/bands/index.ts";
import { mel as openingMelody } from "../../../content/lib/first-loop.ts";
import { isDesktopApp } from "../lib/app-update.ts";
import { useContent } from "../lib/content.ts";
import { lessonTitles } from "../lib/content-model.ts";
import { applyToEditor } from "../lib/editors.ts";
import { FLAVOUR_LABEL, formatDate, formatKey } from "../lib/format.ts";
import { lintInBrowser } from "../lib/grader-client.ts";
import { TRACK_LENS_GATES } from "../lib/lenses.ts";
import { countedMeter, pulseName } from "../lib/meter.ts";
import { usePageTitle } from "../lib/nav.ts";
import {
  useCourseProgress,
  useSketchAddVersion,
  useSketchDelete,
  useSketchPatch,
  useTranscriptions,
} from "../lib/queries.ts";
import { ONBOARDING_LOOP } from "../onboarding/loop.ts";
import { previewOfSketch, previewRange, savedSongTrackLabel } from "../session/sketch-preview.ts";
import { currentSessionId } from "../session/store.ts";
import { useSketchSong } from "../session/use-sketch-source.ts";
import { clearSubject, patchSubject, registerTutorHost, setSubject } from "../tutor/context.ts";
import { IS_MAC, keyScope, useHotkeys } from "../ui/keys/KeymapProvider.tsx";
import { formatKeys } from "../ui/keys/keymap.ts";
import { ActionMenu } from "../ui/kit/ActionMenu.tsx";
import { Button, IconButton } from "../ui/kit/Button.tsx";
import { Chip, Kbd } from "../ui/kit/basics.tsx";
import { Callout, SegmentedControl } from "../ui/kit/Controls.tsx";
import { Dialog } from "../ui/kit/Dialog.tsx";
import { toast } from "../ui/kit/Toast.tsx";
import "../workbench/index.ts";
import { SketchGoal } from "../goals/GoalGlance.tsx";
import { ProjectPrompt } from "../goals/ProjectPrompt.tsx";
import { errorWords } from "../lib/error-words.ts";
import { phraseLength, pickupStart } from "../lib/pickup.ts";
import { appWorkbenchServices } from "../lib/workbench-services.ts";
import { EarPracticeLink } from "../listen/StudyRoom.tsx";
import { sitesOf, siteTitle } from "../toolbox/model.ts";
import { useSubjectHarmony } from "../tutor/use-subject-harmony.ts";
import { alternationBars } from "../workbench/lines.ts";
import { clampRegion, type LoopRegion, regionLabel } from "../workbench/loop-math.ts";
import { pieceSpan } from "../workbench/piece-span.ts";
import { ServicesGate } from "../workbench/ServicesGate.tsx";
import { Workbench, type WorkbenchListening } from "../workbench/Workbench.tsx";
import { AnswerGuide, answerParts } from "./AnswerGuide.tsx";
import { AnswerTranscription } from "./AnswerTranscription.tsx";
import { BandOptions } from "./BandOptions.tsx";
import { BsideDialog } from "./BsideDialog.tsx";
import { performanceBars, readPerformance } from "./b-side.ts";
import { bassStarts, melodyAnchors } from "./chord-choices.ts";
import { CompositionGuide } from "./composition/Composition.tsx";
import { compositionFor } from "./composition/model.ts";
import {
  assistedDraft,
  BSIDE_NOTE,
  clearSketchDrafts,
  type Draft,
  draftSession,
  followsPhrase,
  openDraft,
  readLength,
  recoverableDraft,
  studioLength,
  writeLength,
} from "./draft.ts";
import { EDITOR_SLOTS, type EditorSlotPlace, type EditorSlotProps } from "./editor-slots.ts";
import { eightBarSources, fourBarPart, phrasePart } from "./eight-bars.ts";
import { type Ending, newEnding } from "./ending.ts";
import { FinishAnywayDialog } from "./FinishAnyway.tsx";
import { FirstNotes } from "./FirstNotes.tsx";
import { FocusPanel, FocusToggle } from "./FocusPart.tsx";
import { JamBar, JamToggle } from "./JamBar.tsx";
import { JAM_TUTOR_NOTICE, JAM_WORDS, studioChrome } from "./jam.ts";
import { MatchEnding } from "./MatchEnding.tsx";
import {
  bandMutesOf,
  bandReached,
  bandSetupFor,
  bandsForMeter,
  deleteSketchQuestion,
  differsFrom,
  formSoundHints,
  formSoundTips,
  harmonyViewHints,
  LENGTHS,
  type LockedHint,
  linerFlags,
  lockedHints,
  meterLabel,
  musicFactsOf,
  musicLensHints,
  musicLensTips,
  muteMapOf,
  NO_TRACK_FACTS,
  needsReview,
  type SketchBand,
  type SketchMusicFacts,
  type SketchTrackFacts,
  STUDIO_FLAVOURS,
  sameTrackFacts,
  sinceText,
  sketchScale,
  soundFactsOf,
  strictLint,
  strictVerdict,
  studioFlavour,
  studioLint,
  studioMeters,
  studioModes,
  studioTempo,
  TONICS,
  trackFactsOf,
  trackLensHints,
  trackLensTips,
  trackStarted,
  type VersionDraft,
  versionBody,
  versionLabel,
} from "./model.ts";
import { analysisForSave } from "./piece-read.ts";
import { useUnlockedSet } from "./queries.ts";
import { ReviewPanel } from "./ReviewPanel.tsx";
import { SketchCover } from "./SketchCover.tsx";
import { ExportDialog, NameVersionDialog } from "./StudioDialogs.tsx";
import { StudioFinalListen } from "./StudioFinalListen.tsx";
import { StudioTools, useStudioTools, visibleTools } from "./StudioTools.tsx";
import { useStudioLenses } from "./studio-lenses.ts";
import {
  emptyScore,
  firstLine,
  pianoEnding,
  showSlot,
  stageNames,
  starterPhrase,
  starterPlan,
  studioStage,
  visibleAt,
} from "./studio-tools.ts";
import { TakesPanel } from "./TakesPanel.tsx";
import { TryChords } from "./TryChords.tsx";
import { TwoBars } from "./TwoBars.tsx";
import { TAKES_WORDS, takesOf } from "./takes.ts";
import { meterTempoChoice, meterWritingCue } from "./tempo-try.ts";
import { twoBarEdit } from "./two-bars.ts";
import { useBlankReading } from "./use-blank-reading.ts";
import { VersionHistory } from "./VersionHistory.tsx";

type SaveStatus =
  | { kind: "saved"; version: number; at: string }
  | { kind: "saving" }
  | { kind: "error"; message: string };

// A style is named as everywhere else, capitalised ("Band: Oak (Jazz-soul style)").
const flavourLabel = (id: string) => FLAVOUR_LABEL[id] ?? id;

export interface SketchEditorProps {
  sketch: SketchDetail;
  /** Walkthrough pages and walkthrough sketches opened in Studio share this tutor identity. */
  tutorSubject?: { subjectKind: "walkthrough"; subjectId: string };
  extraNames?: string[];
  prelude?: string;
}

export function SketchEditor({ sketch, tutorSubject, extraNames, prelude }: SketchEditorProps) {
  const id = sketch.id;
  const navigate = useNavigate();
  const content = useContent();
  const toolbox = content.data?.toolbox ?? [];
  const titles = lessonTitles(content.data?.syllabus ?? null);
  const { unlocked } = useUnlockedSet();
  const addVersion = useSketchAddVersion();
  const patch = useSketchPatch();
  const del = useSketchDelete();
  const progress = useCourseProgress();
  const tools = useStudioTools();
  const displayTools = useMemo(
    () => visibleTools(tools.all, unlocked, toolbox),
    [tools.all, unlocked, toolbox],
  );
  const allLessons = useMemo(
    () => new Set<string>((content.data?.syllabus?.units ?? []).flatMap((u) => u.lessons.map((l) => l.id))),
    [content.data?.syllabus],
  );
  const lenses = useStudioLenses(tools.all, allLessons);
  usePageTitle(sketch.title, "Studio");

  const latest: SketchVersion =
    sketch.versions.find((v) => v.version === sketch.currentVersion) ??
    (sketch.versions.at(-1) as SketchVersion);

  // --- what the workbench holds -------------------------------------------------------------------
  const [drafts] = useState(() => draftSession(id, latest));
  const [initial] = useState(() => openDraft(latest, drafts.initial));
  const [recovery, setRecovery] = useState(() => recoverableDraft(latest, sketch.versions, drafts.initial));
  const [meter, setMeter] = useState<MeterId>(initial.meter);
  // An unfinished edit can have a different count from the last saved music.
  // Moving an accent alone never creates a version.
  const [groups, setGroups] = useState<Partial<Record<MeterId, number[]>>>(() => ({
    ...(latest.meter && latest.analysis?.countGrouping
      ? { [latest.meter]: latest.analysis.countGrouping }
      : {}),
    ...(initial.countGrouping ? { [initial.meter]: initial.countGrouping } : {}),
  }));
  const changeCount = (grouping: number[]) => setGroups((g) => ({ ...g, [meter]: grouping }));
  const [tempoChoice, setTempoChoice] = useState<ReturnType<typeof meterTempoChoice>>(null);
  const [keySpec, setKeySpec] = useState<KeySpec | null>(initial.key);
  const [band, setBand] = useState<SketchBand | null>(initial.band);
  const song = useSketchSong(sketch.originId, sketch.versions);
  const bandDef = band ? bands.find((b) => b.id === band.bandId) : undefined;
  // A fresh Studio copy can start with the analysis of a full phrase, including its pickup.
  // Never recover a later edit's shortened musical period as the original exercise length.
  const composition = compositionFor(sketch);
  const firstTake = sketch.versions.find((v) => v.version === 1);
  const declared = !band?.song && firstTake?.meter === meter ? firstTake.analysis?.pickup : undefined;
  const pad = pickupStart(meter, declared);
  const [openingFilled, setOpeningFilled] = useState(false);
  const pickup = pad && !openingFilled ? declared : undefined;
  const [initialChoice] = useState(() => readLength(id));
  const chosenLength = useRef(initialChoice !== null);
  const bandChangedOnOpen = (initial.band?.bandId ?? null) !== (firstTake?.band?.bandId ?? null);
  const [length, setLength] = useState<number>(() => {
    const span = pieceSpan(
      initial.code,
      studioLength(sketch.versions, initialChoice, bandDef?.bars, bandChangedOnOpen),
    );
    return initialChoice === null ? Math.max(span, alternationBars(initial.code)) : span;
  });
  const beforeTutor = useRef(initial.beforeTutor);
  const [restored, setRestored] = useState(initial.restored);
  const [seed, setSeed] = useState<{ code: string; n: number }>({ code: initial.code, n: 0 });
  const [liveCode, setLiveCode] = useState(seed.code);
  const [heardScale, setHeardScale] = useState<{ code: string; key: KeySpec } | null>(null);
  const fromScale = heardScale?.code === liveCode ? heardScale.key : null;
  const shownKey = keySpec ?? fromScale;
  const [review, setReview] = useState<{ code: string; version: number } | null>(() =>
    needsReview(latest) ? { code: latest.code, version: latest.version } : null,
  );
  const [reviewEdited, setReviewEdited] = useState(false);
  const [compare, setCompare] = useState<SketchVersion | null>(null);
  // Oak 2.0 W4 (PLAN F6): Delete or Archive asked for; "Finish it anyway" asks first.
  const [abandoning, setAbandoning] = useState<"delete" | "archive" | null>(null);
  const [lint, setLint] = useState<LintResult | null>(null);
  const [status, setStatus] = useState<SaveStatus>({
    kind: "saved",
    version: latest.version,
    at: latest.createdAt,
  });
  const [naming, setNaming] = useState(false);
  const [nameSave, setNameSave] = useState<"idle" | "saving" | "failed">("idle");
  const [pendingOpen, setPendingOpen] = useState<SketchVersion | null>(null);
  const [pendingBuild, setPendingBuild] = useState<{
    code: string;
    note: string;
    resolve: (built: boolean) => void;
  } | null>(null);
  const [exporting, setExporting] = useState(false);
  const [bsideOpen, setBsideOpen] = useState(false);
  const [editingTitle, setEditingTitle] = useState(false);
  const mutes = useRef<MuteMap>(muteMapOf(band));
  const lastRunOk = useRef<string | null>(null);
  const saved = useRef(latest);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const bpmRef = useRef<number | null>(
    tempoOfCode(initial.code, meter) ?? initial.bpm ?? latest.analysis?.bpm ?? null,
  );

  // --- Oak 2.0 W1: jam, focus, the cursor's line, the live editor (for the slots) -----------------------
  // Neither Jam nor Focus is on by default: the learner chooses.
  const [jam, setJam] = useState(false);
  const jamRef = useRef(jam);
  jamRef.current = jam;
  const chrome = studioChrome({ jam });
  const [focus, setFocus] = useState<string | null>(null);
  const [cursorLabel, setCursorLabel] = useState<string | null>(null);
  const [editorHandle, setEditorHandle] = useState<EditorHandle | null>(null);
  const listeningRef = useRef<WorkbenchListening>(null);
  const [showCut, setShowCut] = useState(false);
  const [lastRunCode, setLastRunCode] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [dismissed, dismiss] = useState(false);
  const [activeLoop, setActiveLoop] = useState<LoopRegion | null>(null);
  const [writingPair, writePair] = useState(
    () => initial.restored && length === 2 && twoBarEdit(initial.code, meter)?.action === "select",
  );
  const practiceBar = useRef<(line?: string) => boolean>(null);
  const [tryingChords, tryChords] = useState(false);
  const [pianoOpen, setPianoOpen] = useState(false);
  const editorPane = useRef<HTMLDivElement>(null);
  const [anchors, setAnchors] = useState<{
    code: string;
    notes: Record<number, number>;
    bass: ReturnType<typeof bassStarts>;
  } | null>(null);
  const [studyRequest, requestStudy] = useState(0);
  const [usedTwoBars, setUsedTwoBars] = useState(false);
  const blank = followsPhrase(firstTake);
  const [following, setFollowing] = useState(() => blank && !chosenLength.current && !initial.band);
  const followsNow = useRef(following);
  followsNow.current = following;
  const recover =
    following &&
    !firstTake?.analysis &&
    !band &&
    !jam &&
    !review &&
    !sketch.versions.some((v) => v.note === BSIDE_NOTE);
  const opened =
    recover && seed.code === liveCode
      ? sketch.versions.findLast((v) => v.code === liveCode && (v.meter ?? "4/4") === meter)
      : undefined;
  const reading = useBlankReading(opened);
  const compared = useBlankReading(recover ? compare : null);
  useEffect(() => {
    if (reading && followsNow.current) setLength(reading.bars);
  }, [reading, seed.n]);
  const setSketchLength = (bars: number) => {
    chosenLength.current = true;
    followsNow.current = false;
    setFollowing(false);
    setLength(bars);
    writeLength(id, bars);
  };
  const [settingsOpen, setSettingsOpen] = useState(
    !!initial.band ||
      initial.restored ||
      (initial.key !== null && sketch.originId !== "U00.L01" && sketch.originId !== "U00.L02") ||
      initial.meter !== "4/4",
  );
  const opening =
    sketch.originKind === "lesson-make" && (sketch.originId === "U00.L01" || sketch.originId === "U00.L02");
  // The learner authored a line or an answer. The surrounding band and
  // arrange() came from Oak and do not imply prior harmony or form study.
  const listeningCopy =
    sketch.originKind === "free" &&
    (!!sketch.originId?.startsWith("write-") ||
      (!!firstTake?.note?.startsWith("From the learning kit ") && firstTake.note.includes("First match · ")));
  const replying = listeningCopy && !!answerParts(liveCode);
  const supplied = sketch.originKind === "lesson-make" || listeningCopy ? firstTake?.code : undefined;
  const stage = tools.all
    ? "production"
    : studioStage(
        lenses.completedLessons ?? new Set(),
        lastRunCode ?? seed.code,
        !!band || !!activeLoop || listeningCopy,
        supplied,
      );
  const layers = visibleAt(stage, "layers");
  const harmony = visibleAt(stage, "harmony");
  const arranging = visibleAt(stage, "arrangement");
  const production = stage === "production";
  const startedWithNotes =
    !!firstTake && (firstLine(firstTake.code, meter) !== null || emptyScore(firstTake.code));
  const practiceStart =
    firstTake && (startedWithNotes || (opening && pianoEnding(firstTake.code))) ? firstTake.code : seed.code;
  const phrase = starterPhrase(liveCode, meter);
  const beatEdit =
    !composition &&
    !writingPair &&
    stage === "layers" &&
    !focus &&
    !review &&
    !jam &&
    !dismissed &&
    startedWithNotes &&
    !band &&
    !!phrase?.beat;
  const priorExample = useRef<string | null>(null);
  const [endingTrial, setEndingTrial] = useState<Ending | null>(null);
  const guide =
    !composition &&
    (!writingPair || emptyScore(liveCode)) &&
    stage === "notes" &&
    !review &&
    !jam &&
    !focus &&
    !dismissed &&
    (!!endingTrial ||
      (opening && pianoEnding(practiceStart) !== null) ||
      emptyScore(liveCode) ||
      emptyScore(seed.code) ||
      (following && !band) ||
      (startedWithNotes && !!phrase) ||
      firstLine(seed.code, meter) !== null ||
      firstLine(liveCode, meter) !== null);
  useEffect(() => {
    if (endingTrial && (!guide || endingTrial.meter !== meter)) setEndingTrial(null);
  }, [endingTrial, guide, meter]);
  const takesHeading = useRef<HTMLHeadingElement>(null);
  const editorDomId = `studio${id.replace(/[^a-z0-9]/gi, "").slice(-10)}`;

  const bandNow = (): SketchBand | null =>
    band && !band.song ? { ...band, mutes: bandMutesOf(mutes.current) } : band;
  const effectiveLength = chosenLength.current ? length : Math.max(length, alternationBars(liveCode));
  const versionPreview = (v: SketchVersion) =>
    previewOfSketch(v, {
      recap: false,
      // The live editor and a saved version can have different periods.
      studioBars: blank && !v.band ? (v.analysis?.bars ?? effectiveLength) : effectiveLength,
      band: { bands, capstone: null, reached: bandReached(progress.data) },
      ...(song.ctx && { song: song.ctx }),
    });
  // Only versions saved inside a song carry its snapshot. The part should be audible
  // immediately even if the learner entered several sections into the original.
  const playingSong = useMemo(() => {
    if (!band?.song || !song.ctx || review) return null;
    const source = previewOfSketch(
      { ...latest, code: seed.code, meter, band, bpm: bpmRef.current },
      { recap: false, song: song.ctx },
    );
    return source.kind === "ready" ? source : null;
  }, [band, song.ctx, meter, seed, review, latest]);
  const bandSetup = band?.song
    ? (playingSong?.draft.band ?? null)
    : bandSetupFor(band, bands, shownKey, bandReached(progress.data));
  const lessonCtx = {
    key: keySpec,
    meter,
    defaultBpm: bpmRef.current ?? playingSong?.draft.lessonCtx.defaultBpm ?? 90,
    loopBars: playingSong?.draft.lessonCtx.loopBars ?? effectiveLength,
    ...(pickup && { pickupStart: pad }),
  };
  const shownLength = pieceSpan(liveCode, lessonCtx.loopBars);
  const liveBpm = tempoOfCode(liveCode, meter) ?? lessonCtx.defaultBpm;
  const ownMusic =
    !band?.song &&
    (sketch.originKind === "free" ||
      sketch.originKind === "lesson-make" ||
      sketch.originKind === "transcription");
  const independent = !review && !jam && !focus && ownMusic;
  const pairEdit = useMemo(() => twoBarEdit(liveCode, meter), [liveCode, meter]);
  const growable = useMemo(
    () =>
      (length === 2 || (length === 4 && !pairEdit)) &&
      independent &&
      !band &&
      !pickup &&
      eightBarSources(liveCode).length > 0,
    [length, pairEdit, independent, band, pickup, liveCode],
  );
  const openEightBars = () => {
    setSettingsOpen(true);
    writePair(true);
    requestAnimationFrame(() => {
      const begin = document.getElementById("grow-to-eight");
      begin?.focus({ preventScroll: true });
      begin?.scrollIntoView({ block: "nearest" });
    });
  };
  const grouping = ownMusic ? groups[meter] : undefined;
  const counted = useMemo(() => countedMeter(meter, grouping), [meter, grouping]);
  // The introductory band is a preview, including on the next save.
  // This is local to this sketch. It grants no lessons or tools.
  // A new melody can depart from the starter right away. Keep the vocabulary
  // Oak introduced (including its tempo line) with the sketch as it evolves.
  const guidedPreview = startedWithNotes;
  const pairPreview = usedTwoBars || (guidedPreview && pairEdit?.action === "select");
  const formPreview = useMemo(
    () => usedTwoBars && !!(phrasePart(liveCode) || fourBarPart(liveCode)),
    [usedTwoBars, liveCode],
  );
  const beatPreview = guidedPreview && !!phrase?.beat;
  const previewTools = useMemo(() => {
    const prior = latest.flags.previewTools.length
      ? latest.flags.previewTools
      : (firstTake?.flags.previewTools ?? []);
    // Write two bars invites one rest as well as a stretch.
    const supplied = pairPreview
      ? [
          ...new Set([
            ...prior,
            "tb.slow",
            "tb.mini.rest",
            ...(formPreview ? ["tb.const", "tb.arrange"] : []),
          ]),
        ]
      : prior;
    if (!toolbox.length) return supplied;
    if (guidedPreview) {
      const plan = starterPlan(meter);
      const exercise = [
        firstTake && emptyScore(firstTake.code) ? firstTake.code : "",
        plan.melody,
        // A blank page is also where learners try the number pattern
        // they just played in their first sketch. Keep that example usable.
        openingMelody(),
        beatPreview ? plan.beat : "",
      ].join("\n");
      const preview = lintOak(exercise, studioLint(new Set(), meter, null), toolbox);
      return [...new Set([...supplied, ...preview.locked])];
    }
    if (!opening) return supplied;
    // Older first sketches stored the tb.* entries but omitted the supplied
    // sounds, chords and scale. Read the original arrangement, never a draft.
    const original = lintOak(ONBOARDING_LOOP, studioLint(new Set(), "4/4", null), toolbox);
    return [...new Set([...supplied, ...original.locked])];
  }, [
    latest.flags.previewTools,
    firstTake?.flags.previewTools,
    pairPreview,
    formPreview,
    opening,
    toolbox,
    guidedPreview,
    beatPreview,
    firstTake?.code,
    meter,
  ]);
  const lintCtx = {
    ...studioLint(
      previewTools.length ? new Set([...unlocked, ...(previewTools as UnlockableId[])]) : unlocked,
      meter,
      keySpec,
    ),
    ...(extraNames === undefined ? {} : { extraNames }),
  };

  // --- saving ---------------------------------------------------------------------------------------
  const lengthRef = useRef(effectiveLength);
  lengthRef.current = effectiveLength;
  /** The bars a save's analysis reads (Oak 2.0 W3): the `arrange()` total, else the sketch's loop length. */
  const analysisBars = (code: string): number => {
    try {
      const ast = sectionsFromAst(code);
      if (ast && "totalBars" in ast && ast.totalBars > 0) return ast.totalBars;
    } catch {
      // unreadable code: the loop length
    }
    return lengthRef.current;
  };
  const save = (
    d: Omit<VersionDraft, "sessionId">,
    extra: {
      takeState?: TakeState;
      /** Oak 2.0 W3: a sibling or the next generation names its parent, generation and dimension. */
      parentVersion?: number;
      generation?: number;
      dimension?: SketchDimension;
      /** A Run's autosave: skipped when an earlier save in the queue already saved this state. */
      unlessSaved?: boolean;
      /** A B-side was already read over the whole selected performance. */
      performance?: NonNullable<SketchVersion["analysis"]>;
    } = {},
  ): Promise<SketchVersion | null> => {
    const assisted = assistedDraft(d.code, beforeTutor.current, saved.current);
    const job = queue.current.then(async () => {
      // Check only here. Playing A again while the save for B is pending
      // should keep both performances, even if the last saved version is A.
      if (extra.unlessSaved && !differsFrom(saved.current, d)) return null;
      setStatus({ kind: "saving" });
      try {
        // Oak 2.0 W3: the worker's analysis rides with every Studio save (the habits mirror reads it); never throws,
        // and `null` after ANALYSIS_SAVE_TIMEOUT_MS, so the save is never held up for long.
        const span = analysisBars(d.code);
        const follow =
          followsNow.current &&
          !d.band &&
          !extra.performance &&
          !declared &&
          !jamRef.current &&
          span === lengthRef.current &&
          !/\barrange\s*\(/.test(d.code);
        const analysis =
          extra.performance ??
          (await analysisForSave(d.code, {
            meter: d.meter,
            key: d.key,
            defaultBpm: d.bpm ?? 90,
            bars: span,
            followPhrase: follow,
            keepLength: chosenLength.current,
            ...(declared && d.meter === meter && { pickup: declared, keepLength: true }),
            ...(prelude === undefined ? {} : { prelude }),
          }));
        const res = await addVersion.mutateAsync({
          params: { id },
          body: {
            ...versionBody({ ...d, previewTools, sessionId: currentSessionId() }),
            analysis:
              analysis && d.meter === counted.id && counted !== METERS[counted.id]
                ? { ...analysis, countGrouping: counted.grouping }
                : analysis,
            tutorAssisted: assisted,
            // Oak 2.0 W1: a Run saved while Jam is on is a take.
            ...(extra.takeState === undefined ? {} : { takeState: extra.takeState }),
            ...(extra.parentVersion === undefined
              ? {}
              : {
                  parentVersion: extra.parentVersion,
                  generation: extra.generation ?? null,
                  dimension: extra.dimension ?? null,
                }),
          },
        });
        const v = res.sketch.versions.at(-1) ?? null;
        if (v) {
          drafts.settle(v);
          saved.current = v;
          if (v.code === liveRef.current) {
            beforeTutor.current = null;
            if (follow && followsNow.current && analysis) setLength(analysis.bars);
          }
          setStatus({ kind: "saved", version: v.version, at: v.createdAt });
          setRestored(false);
        }
        return v;
      } catch (e) {
        setStatus({ kind: "error", message: errorWords(e) });
        return null;
      }
    });
    queue.current = job;
    return job;
  };
  const liveRef = useRef(liveCode);
  liveRef.current = liveCode;

  const onEvaluated = (outcome: EvalOutcome) => {
    if (!outcome.ok) return;
    setTempoChoice(null);
    lastRunOk.current = outcome.code;
    setLastRunCode(outcome.code);
    const m = METERS[meter];
    if (outcome.cps !== null) bpmRef.current = Math.round(cpsToBpm(outcome.cps, m) * 10) / 10;
    const now = { code: outcome.code, key: keySpec, meter, band: bandNow() };
    void save(
      {
        ...now,
        bpm: bpmRef.current,
        lockedTools: outcome.lint?.lockedTools ?? [],
        note: null,
        ranOk: true,
      },
      // A second Run of the same code while the first is still saving saves nothing more.
      jamRef.current ? { takeState: "open", unlessSaved: true } : { unlessSaved: true },
    );
  };

  const retrySave = async () => {
    const code = liveRef.current;
    await save({
      code,
      bpm: bpmRef.current,
      meter,
      key: keySpec,
      band: bandNow(),
      lockedTools: lint?.lockedTools ?? [],
      note: null,
      ranOk: lastRunOk.current === code,
    });
  };

  const saveNamed = async (name: string) => {
    if (nameSave === "saving") return;
    setNameSave("saving");
    const code = liveRef.current;
    let locked: string[] = [];
    try {
      locked = (await lintInBrowser(code, lintCtx)).lockedTools;
    } catch {
      // the lint is a hint; the version is saved either way
    }
    const v = await save({
      code,
      bpm: bpmRef.current,
      meter,
      key: keySpec,
      band: bandNow(),
      lockedTools: locked,
      note: name,
      ranOk: lastRunOk.current === code,
    });
    setNameSave(v ? "idle" : "failed");
    if (v) {
      setNaming(false);
      toast.replace(`studio-save:${id}`, "success", `Saved ${versionLabel(v)}`);
    }
  };

  // --- edits not run yet: kept in this browser ---------------------------------------------------------
  const onChange = (code: string) => {
    liveRef.current = code;
    setLiveCode(code);
  };
  const working = { code: liveCode, key: keySpec, meter, band: bandNow() };
  const dirty = !review && differsFrom(saved.current, working);
  const [storageFailed, setStorageFailed] = useState(false);
  const deleted = useRef(false);
  const tabOnly = dirty && (storageFailed || needsReview(latest));
  const alreadySaved = () => sketch.versions.some((version) => !differsFrom(version, working));
  useBlocker({
    disabled: !reviewEdited && (!tabOnly || alreadySaved()),
    shouldBlockFn: ({ current, next }) =>
      !deleted.current &&
      current.pathname !== next.pathname &&
      !window.confirm("Leave Studio and lose your unsaved edits? Save a version first to keep them."),
  });
  // A note, a change of key and a Band change are all edits. Keep the small
  // local copy in sync before navigating away, even if a Run is still saving.
  const snapshot = JSON.stringify({ ...working, grouping });
  useLayoutEffect(() => {
    if (review || needsReview(latest)) return;
    if (!dirty) {
      drafts.clear();
      setStorageFailed(false);
      return;
    }
    const base = saved.current;
    const copy: Draft = {
      code: liveCode,
      baseVersion: base.version,
      ...(grouping ? { countGrouping: grouping } : {}),
      ...(beforeTutor.current !== null ? { beforeTutor: beforeTutor.current } : {}),
      baseCreatedAt: base.createdAt,
      at: new Date().toISOString(),
      music: { meter, key: keySpec, band: working.band, bpm: tempoOfCode(liveCode, meter) ?? bpmRef.current },
    };
    setStorageFailed(!drafts.write(copy));
  }, [snapshot, id, review, dirty, status]);

  // --- the locked-tool hints (studio lint, never a block) ---------------------------------------------
  const lintKey = `${liveCode}|${meter}|${keySpec?.tonic ?? ""}${keySpec?.mode ?? ""}|${unlocked.size}|${previewTools.join(",")}|${JSON.stringify(extraNames ?? [])}`;
  useEffect(() => {
    let live = true;
    const t = setTimeout(() => {
      lintInBrowser(liveCode, lintCtx)
        .then((r) => {
          if (live) setLint(r);
        })
        .catch(() => undefined);
    }, 300);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [lintKey]);
  const hints = lockedHints(lint, toolbox, titles);
  // Where a view or lens opens, by the lessons' titles only ("from “Chord Symbols”"): never "U05.L09 · …".
  const unlockWords = (tid: string): string | null => {
    const t = toolbox.find((x) => x.id === tid);
    if (!t) return null;
    return sitesOf(t)
      .map((s) => `“${siteTitle(s, titles)}”`)
      .join(" or ");
  };
  // Wave 4: a sketch with chords hears when its harmony views arrive (a hint, never a block).
  const [hasChords, setHasChords] = useState(false);
  const harmonyHints = harmonyViewHints(hasChords, unlocked as ReadonlySet<string>, unlockWords).slice(0, 2);
  // Wave 5: the form and sound views (the ribbon, the form map, the scope, the probes): hints, never a block.
  const [hasSections, setHasSections] = useState(false);
  const soundFacts = soundFactsOf(liveCode, hasSections);
  const soundHints = formSoundHints(soundFacts, unlocked as ReadonlySet<string>, unlockWords).slice(0, 2);
  const soundTips = formSoundTips(soundFacts, unlocked as ReadonlySet<string>);
  // Wave 6: guide tones, the key ribbon and the beat grid: a tip once the lens is there, a hint before.
  const [musicFacts, setMusicFacts] = useState<SketchMusicFacts>({
    sevenths: false,
    keyChange: false,
    beatGrid: false,
    pushes: false,
  });
  const musicHints = musicLensHints(musicFacts, unlocked as ReadonlySet<string>, unlockWords).slice(0, 2);
  const musicTips = musicLensTips(musicFacts, unlocked as ReadonlySet<string>);
  // Wave 7: the advanced tracks' lenses: a tip once a lens is open, a hint naming its lesson before (never a block).
  const [trackFacts, setTrackFacts] = useState<SketchTrackFacts>(NO_TRACK_FACTS);
  const trackOpen = lenses.track?.available ?? NO_TRACK_FACTS;
  // A hint only once the learner has started that lens's track, by the lesson's title (no course id).
  const started = trackStarted(progress.data);
  const trackHints = trackLensHints(trackFacts, trackOpen, (lid) => {
    const lesson = TRACK_LENS_GATES[lid].lesson;
    return started(lesson) ? (titles.get(lesson) ?? null) : null;
  }).slice(0, 2);
  const trackTips = trackLensTips(trackFacts, trackOpen).slice(0, 3);

  // --- the tutor's subject: this sketch -----------------------------------------------------------------
  const thread = tutorSubject ?? { subjectKind: "sketch" as const, subjectId: id };
  const { subjectKind, subjectId } = thread;
  const onHarmony = useSubjectHarmony(thread);
  const studioTask =
    review || jam
      ? null
      : guide && endingTrial
        ? "ending"
        : tryingChords && independent && !band && !pickup && (layers || settingsOpen)
          ? "chords"
          : beatEdit
            ? "beat"
            : writingPair && pairEdit?.action === "select" && length === 2
              ? "reply"
              : sketch.originKind === "transcription"
                ? firstTake?.code === liveCode || emptyScore(liveCode)
                  ? "answer"
                  : "revision"
                : sketch.originId?.startsWith("write-follow-")
                  ? "ear"
                  : guide
                    ? "first"
                    : null;
  useEffect(() => {
    setSubject({
      thread,
      title: sketch.title,
      tutorOpen: !jamRef.current,
      closedNotice: JAM_TUTOR_NOTICE,
      sketchId: id,
      code: liveRef.current,
    });
    return () => clearSubject(thread);
  }, [id, subjectKind, subjectId]);
  // Oak 2.0 W1: Jam closes the tutor with its own notice (not the checkpoint copy); editing opens it again.
  useEffect(() => {
    patchSubject(thread, { tutorOpen: chrome.tutorOpen, closedNotice: JAM_TUTOR_NOTICE });
  }, [chrome.tutorOpen, subjectKind, subjectId]);
  useEffect(() => {
    patchSubject(thread, {
      title: sketch.title,
      code: review ? null : liveCode,
      editor: review ? null : { slug: editorDomId, meter },
      key: review ? null : shownKey,
      studioTask,
      studioMusic: review ? null : { meter, key: shownKey, bpm: liveBpm },
    });
  }, [
    liveCode,
    sketch.title,
    review,
    meter,
    liveBpm,
    shownKey?.tonic,
    shownKey?.mode,
    studioTask,
    subjectKind,
    subjectId,
  ]);
  // The tutor's Apply lands in this editor as one undoable change; the next Run saves it as a version. The W1 editor
  // slots write code through the same path.
  const applyCode = (code: string) => {
    if (!applyToEditor(editorDomId, code)) return false;
    liveRef.current = code;
    setLiveCode(code);
    return true;
  };
  useEffect(
    () =>
      registerTutorHost({
        thread,
        sketchId: id,
        ...(review
          ? {}
          : {
              applyCode: (code: string) => {
                const previous = liveRef.current;
                if (!applyCode(code)) return false;
                if (previous !== code) beforeTutor.current ??= hashSeed(previous);
                return true;
              },
            }),
      }),
    [id, !!review, subjectKind, subjectId],
  );

  // --- keys -------------------------------------------------------------------------------------------
  const [writing, setWriting] = useState(false);
  const canWrite = !review && !jam && !focus && !band?.song;
  const composing = writing && canWrite;
  const desk = useRef<HTMLDivElement>(null);
  const settings = useRef<HTMLDivElement>(null);
  const versionsPane = useRef<HTMLDivElement>(null);
  function visit(target: HTMLElement | null) {
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({ block: "start" });
  }
  function returnToCode() {
    desk.current?.scrollIntoView({ block: "start" });
    if (editorHandle && !editorHandle.disposed) editorHandle.view.focus();
  }
  function toggleCompose() {
    setWriting(!composing);
    if (editorHandle && !editorHandle.disposed) editorHandle.view.focus();
  }
  useHotkeys([
    {
      id: "studio:compose",
      keys: "Mod+Shift+E",
      scope: "studio",
      group: "Studio",
      description: "Toggle Compose view",
      allowInInput: true,
      when: () =>
        canWrite &&
        !naming &&
        !exporting &&
        !bsideOpen &&
        !editingTitle &&
        abandoning === null &&
        pendingOpen === null &&
        pendingBuild === null,
      run: toggleCompose,
    },
    {
      id: "studio:name-version",
      keys: "Mod+S",
      scope: "studio",
      group: "Studio",
      description: "Save a named version",
      allowInInput: true,
      when: () =>
        review === null &&
        !naming &&
        !exporting &&
        !bsideOpen &&
        abandoning === null &&
        pendingOpen === null &&
        pendingBuild === null,
      run: () => setNaming(true),
    },
  ]);

  // --- versions: compare and open ------------------------------------------------------------------------
  const onCompare = async (v: SketchVersion | null) => {
    if (v && needsReview(v)) {
      const verdict = strictVerdict(await lintInBrowser(v.code, strictLint(v.meter ?? meter, v.key)));
      if (!verdict.safe) {
        toast.info(
          `v${v.version} came from an imported backup and did not pass the safety check`,
          "Open it to review it as text.",
        );
        return;
      }
    }
    setCompare(v);
  };
  const onOpen = (v: SketchVersion, announce = true) => {
    setCompare(null);
    setFocus(null);
    setReviewEdited(false);
    beforeTutor.current = null;
    setMeter(v.meter ?? "4/4");
    setGroups(v.meter && v.analysis?.countGrouping ? { [v.meter]: v.analysis.countGrouping } : {});
    setTempoChoice(null);
    if (
      (v.note === BSIDE_NOTE || (!chosenLength.current && (v.version === 1 || (following && !v.band)))) &&
      v.analysis?.bars
    )
      setLength(pieceSpan(v.code, v.analysis.bars));
    bpmRef.current = tempoOfCode(v.code, v.meter ?? "4/4") ?? v.bpm ?? v.analysis?.bpm ?? null;
    setKeySpec(v.key);
    if (needsReview(v)) {
      setReview({ code: v.code, version: v.version });
      return;
    }
    setReview(null);
    setBand((v.band as SketchBand | null) ?? null);
    mutes.current = muteMapOf((v.band as SketchBand | null) ?? null);
    setSeed((s) => ({ code: v.code, n: s.n + 1 }));
    setLiveCode(v.code);
    if (announce)
      toast.info(
        `Opened ${versionLabel(v)} in the editor`,
        v.version === saved.current.version
          ? "This is your latest saved version."
          : "Press Play to save this as a new version.",
      );
  };
  const openVersion = (v: SketchVersion) => {
    // Auditioning several saved takes should stay immediate. Only a draft with no
    // matching version would be lost by replacing the editor and its undo history.
    if (review?.version === v.version) return;
    if (reviewEdited || (dirty && !alreadySaved())) {
      setPendingOpen(v);
      return;
    }
    onOpen(v);
  };

  const rename = (title: string) => {
    setEditingTitle(false);
    const t = title.trim();
    if (t && t !== sketch.title)
      patch.mutate(
        { params: { id }, body: { title: t } },
        { onError: (e) => toast.error("Couldn't rename the sketch", errorWords(e)) },
      );
  };
  const remove = async () => {
    try {
      const r = await del.mutateAsync({
        target: id,
        question: deleteSketchQuestion(sketch.title, sketch.versions.length),
        input: { params: { id } },
      });
      if (r) {
        deleted.current = true;
        clearSketchDrafts(id);
        toast.success("Sketch deleted");
        void navigate({ to: "/studio" });
      }
    } catch (e) {
      toast.error("Couldn't delete the sketch", errorWords(e));
    }
  };

  const archive = () =>
    patch.mutate(
      { params: { id }, body: { archived: !sketch.archived } },
      {
        onError: (e) =>
          toast.error(
            sketch.archived ? "Couldn't restore the sketch" : "Couldn't archive the sketch",
            errorWords(e),
          ),
      },
    );
  // Oak 2.0 W4 (PLAN F6): before a sketch with parts is deleted or archived, "Finish it anyway" asks first; its
  // second button goes on with the existing flow (Delete keeps its own confirm). Unarchive, an imported version
  // under review and a sketch with no unmuted part go straight on.
  const abandon = (kind: "delete" | "archive") => {
    const offer =
      review === null &&
      (kind === "delete" || !sketch.archived) &&
      labelledLines(liveRef.current).some((l) => !l.muted);
    if (offer) setAbandoning(kind);
    else if (kind === "delete") void remove();
    else archive();
  };
  // The dialog's `abandon` keeps its identity while one question is open (W5 S5): an inline object made the dialog
  // go back to its first question on every re-render. `goOn` reaches the newest handlers through a ref.
  const goOnRef = useRef<() => void>(() => {});
  goOnRef.current = abandoning === "delete" ? () => void remove() : archive;
  // Read only while `abandoning` is set (the dialog is not rendered otherwise).
  const abandonProp = useMemo(
    () => ({ kind: abandoning ?? "delete", goOn: () => goOnRef.current() }),
    [abandoning],
  );

  // --- Oak 2.0 W1: jam on and off, building from takes, focus ----------------------------------------------
  const toggleJam = (on: boolean) => {
    setJam(on);
    if (on) {
      setCompare(null);
      return;
    }
    // Jam off opens the edit view: the takes panel.
    requestAnimationFrame(() => {
      takesHeading.current?.scrollIntoView({ block: "nearest" });
      takesHeading.current?.focus({ preventScroll: true });
    });
  };
  const commitBuild = async (code: string, note: string): Promise<boolean> => {
    let locked: string[] = [];
    try {
      locked = (await lintInBrowser(code, lintCtx)).lockedTools;
    } catch {
      // the lint is a hint; the version is saved either way
    }
    const prevCode = liveRef.current;
    const prevBeforeTutor = beforeTutor.current;
    const prevBpm = bpmRef.current;
    const nextBpm = tempoOfCode(code, meter) ?? prevBpm;
    beforeTutor.current = null;
    liveRef.current = code;
    bpmRef.current = nextBpm;
    drafts.clear();
    const v = await save({
      code,
      bpm: nextBpm,
      meter,
      key: keySpec,
      band: bandNow(),
      lockedTools: locked,
      note,
      ranOk: false,
    });
    if (!v) {
      liveRef.current = prevCode;
      beforeTutor.current = prevBeforeTutor;
      bpmRef.current = prevBpm;
      return false;
    }
    setCompare(null);
    setFocus(null);
    setRestored(false);
    setSeed((s) => ({ code, n: s.n + 1 }));
    setLiveCode(code);
    toast.success(TAKES_WORDS.built, versionLabel(v));
    return true;
  };
  const onBuild = (code: string, note: string): Promise<boolean> => {
    if (dirty && !alreadySaved()) {
      return new Promise((resolve) => setPendingBuild({ code, note, resolve }));
    }
    return commitBuild(code, note);
  };
  const hasTakes = takesOf(sketch.versions, { showCut: true }).length > 0;
  const labelsNow = labelledLines(liveCode).map((l) => l.label);
  // Focus: only the focused statement is editable (the editor maps the range through edits; outlined as a target).
  const focusReadOnly = useMemo(() => {
    if (focus === null) return undefined;
    const line = labelledLines(liveRef.current).find((l) => l.label === focus);
    return line ? { editable: [{ from: line.from, to: line.to }] } : undefined;
  }, [focus, seed.n]);
  // Oak 2.0 W3: a sibling or the next generation, saved from the live draft through the same queue as every Run.
  const saveVersion: EditorSlotProps["saveVersion"] = ({ parentVersion, generation, dimension, note }) => {
    const code = liveRef.current;
    return save(
      {
        code,
        bpm: bpmRef.current,
        meter,
        key: keySpec,
        band: bandNow(),
        lockedTools: lint?.lockedTools ?? [],
        note,
        ranOk: lastRunOk.current === code,
      },
      { parentVersion, generation, dimension },
    );
  };
  const savePerformance: EditorSlotProps["savePerformance"] = async (code, note) => {
    const reading = await readPerformance(code, {
      meter,
      key: keySpec,
      length: effectiveLength,
      defaultBpm: lessonCtx.defaultBpm,
      pickup: pickup ?? null,
    });
    if (!reading.analysis) return { error: reading.error };
    if (liveRef.current !== code) return { error: "Your music changed. Play the new version and try again." };
    const savedVersion = await save(
      {
        code,
        key: keySpec,
        meter,
        band: bandNow(),
        bpm: reading.analysis.bpm,
        lockedTools: lint?.lockedTools ?? [],
        note,
        ranOk: lastRunOk.current === code,
      },
      { performance: reading.analysis },
    );
    return savedVersion
      ? { version: savedVersion.version }
      : { error: "The sketch version didn’t save. Check the save message in Studio and try again." };
  };
  const slotProps: EditorSlotProps = {
    sketch,
    version: latest,
    liveCode,
    lastRunCode,
    cursorLabel,
    meter,
    loopBars: length,
    liveBand: bandNow(),
    versionPreview,
    livePreview: () =>
      versionPreview({
        ...latest,
        analysis: pickup ? (firstTake?.analysis ?? null) : null,
        code: liveCode,
        meter,
        key: keySpec,
        band: bandNow(),
        bpm: lessonCtx.defaultBpm,
      }),
    changedSinceSave: differsFrom(latest, { code: liveCode, meter, key: keySpec, band: bandNow() }),
    startVariation: (parent) => {
      // Keep undo for ordinary edits. A different parent context needs a new editor.
      const bpm = tempoOfCode(parent.code, parent.meter ?? "4/4") ?? parent.bpm ?? parent.analysis?.bpm ?? 90;
      if (
        bpm !== lessonCtx.defaultBpm ||
        differsFrom(parent, { code: parent.code, meter, key: keySpec, band: bandNow() })
      )
        onOpen(parent, false);
      else applyCode(parent.code);
    },
    keySpec,
    jam,
    editor: editorHandle,
    listeningRef,
    applyCode,
    saveVersion,
    savePerformance,
    offerVariation: showSlot(stage, "variation"),
    compareWith: compare && compared ? { ...compare, analysis: compared } : compare,
  };
  const slots = (place: EditorSlotPlace) =>
    EDITOR_SLOTS.filter(
      (s) => s.place === place && (s.id === "variation" || showSlot(stage, s.id, !!sketch.cards?.length)),
    ).map(({ id: slotId, Component }) => <Component key={slotId} {...slotProps} />);
  const toolbarSlots = slots("toolbar");
  // Keep a single private notebook, including while the release dialog is open.
  const finalListen =
    independent && (arranging || bsideOpen) ? (
      <StudioFinalListen
        sketch={
          reading
            ? {
                ...sketch,
                versions: sketch.versions.map((v) => (v === opened ? { ...v, analysis: reading } : v)),
              }
            : sketch
        }
        recoverBlank={recover}
        editor={editorHandle}
        score={{
          code: liveCode,
          key: keySpec,
          meter,
          bpm: liveBpm,
          band: bandNow(),
          bars: performanceBars(liveCode, effectiveLength),
          pickupStart: pickup ? pad : 0,
        }}
      />
    ) : null;

  const firstControls = !layers && !tools.all && !jam && !review && !beatEdit && !band?.song;
  function showSettings() {
    if (!layers) setSettingsOpen(true);
    requestAnimationFrame(() => visit(settings.current));
  }
  const fitting = bandsForMeter(bands, meter, bandMeter);
  const availableHere = new Set([...displayTools, ...previewTools]);
  const liner = linerFlags(latest, toolbox, flavourLabel, availableHere);
  const onWorkbenchMutes = useCallback((m: MuteMap) => {
    mutes.current = m;
    setBand((current) => {
      if (!current || current.song) return current;
      const muted = bandMutesOf(m);
      return current.mutes.join() === muted.join() ? current : { ...current, mutes: muted };
    });
  }, []);

  return (
    <div
      {...keyScope("studio")}
      ref={desk}
      data-studio-stage={stage}
      data-composing={composing || undefined}
      className="@container mx-auto flex w-full max-w-[96rem] flex-col gap-3 px-5 py-3"
    >
      {/* header: title, save state, actions */}
      <header className="studio-title flex flex-wrap items-center gap-x-2 gap-y-2">
        <Link
          to="/studio"
          aria-label="Studio"
          title="Back to Studio"
          className="inline-flex size-8 items-center justify-center rounded-full text-text-2 hover:bg-surface-2 hover:text-text"
        >
          <ChevronLeft aria-hidden className="size-5" />
        </Link>
        <SketchCover seed={id} versions={sketch.currentVersion} flavour={band?.flavour ?? null} size={32} />
        {editingTitle ? (
          <input
            // biome-ignore lint/a11y/noAutofocus: the learner just asked to rename
            autoFocus
            aria-label="Sketch title"
            defaultValue={sketch.title}
            maxLength={120}
            onBlur={(e) => rename(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") rename(e.currentTarget.value);
              if (e.key === "Escape") setEditingTitle(false);
            }}
            className="h-9 min-w-64 rounded-control border border-border bg-surface px-2 font-display text-h3"
          />
        ) : (
          <h1 className="min-w-0 max-w-[min(100%,36ch)] truncate text-h2">
            <button
              type="button"
              onClick={() => setEditingTitle(true)}
              className="block max-w-full truncate rounded-control px-1 text-left hover:bg-surface-2"
              title="Rename"
              data-testid="sketch-title"
            >
              {sketch.title}
            </button>
          </h1>
        )}
        {dirty && assistedDraft(liveCode, beforeTutor.current, saved.current) && (
          <Chip tone="amber">Tutor-assisted draft</Chip>
        )}
        <SaveState
          status={status}
          draft={reviewEdited ? "review" : tabOnly ? "unsaved" : dirty ? "local" : null}
          onRetry={() => void retrySave()}
        />
        <div className="studio-actions ml-auto flex flex-wrap items-center gap-1">
          <div className={composing ? "hidden" : "contents"}>
            <StudioTools {...tools} />
            {!firstControls && (
              <IconButton
                label="Sketch settings and tools"
                icon={<SlidersHorizontal aria-hidden className="size-4" />}
                onClick={showSettings}
              />
            )}
            <IconButton
              label="Version history"
              icon={<History aria-hidden className="size-4" />}
              onClick={() => visit(versionsPane.current)}
            />
          </div>
          {canWrite && (
            <Button
              variant="ghost"
              icon={
                composing ? (
                  <Minimize2 aria-hidden className="size-4" />
                ) : (
                  <Maximize2 aria-hidden className="size-4" />
                )
              }
              title={`Toggle Compose view · ${formatKeys("Mod+Shift+E", IS_MAC)}`}
              data-testid="compose-view"
              aria-pressed={composing}
              onClick={toggleCompose}
            >
              <span className="studio-action-label">{composing ? "Exit Compose" : "Compose"}</span>
            </Button>
          )}
          <div className="flex items-center gap-1.5">
            <Button
              icon={<Save aria-hidden className="size-4" />}
              onClick={() => setNaming(true)}
              disabled={review !== null}
              data-testid="name-version"
              title="Name version"
            >
              <span className="studio-action-label">Name version</span>{" "}
              <span className="studio-action-key">
                <Kbd>{formatKeys("Mod+S", IS_MAC)}</Kbd>
              </span>
            </Button>
            <div className={composing ? "hidden" : "contents"}>
              <IconButton
                icon={<Download aria-hidden className="size-4" />}
                label="Export"
                onClick={() => setExporting(true)}
              />
              <ActionMenu
                compact
                label="Sketch actions"
                disabled={del.isPending}
                items={[
                  {
                    label: "Rename",
                    icon: <Pencil aria-hidden className="size-4" />,
                    run: () => setEditingTitle(true),
                  },
                  {
                    label: sketch.archived ? "Unarchive" : "Archive",
                    icon: <Archive aria-hidden className="size-4" />,
                    run: () => abandon("archive"),
                  },
                  {
                    label: "Delete",
                    icon: <Trash2 aria-hidden className="size-4" />,
                    danger: true,
                    run: () => abandon("delete"),
                  },
                ]}
              />
            </div>
          </div>
        </div>
      </header>
      <div className={composing ? "hidden" : "contents"}>
        <SketchGoal sketchId={id} />
        {composition && !review && !focus && !jam && (
          <CompositionGuide
            key={id}
            piece={composition}
            sketch={sketch}
            playing={playing}
            name={latest.version > 1 && latest.code === liveCode ? () => setNaming(true) : null}
          />
        )}

        {jam && review === null ? (
          <JamBar sketchId={id} lastRunCode={lastRunCode} onSwitchToEditing={() => toggleJam(false)} />
        ) : null}
        {focus !== null && review === null ? (
          <FocusPanel key={focus} label={focus} labels={labelsNow} onEnd={() => setFocus(null)} />
        ) : null}

        {replying && !dismissed && !focus && !review && !jam && (
          <AnswerGuide
            code={liveCode}
            editor={editorHandle}
            onClose={() => dismiss(true)}
            loop={activeLoop ? regionLabel(clampRegion(activeLoop, lessonCtx.loopBars), !!pickup) : null}
            fromListening={
              firstTake?.note?.startsWith("From the learning kit ")
                ? firstTake.note.split("\n").slice(1).join("\n").trim()
                : undefined
            }
            playing={playing}
            explain={
              firstTake?.code !== liveCode &&
              (lastRunCode === liveCode || (latest.code === liveCode && latest.version > 1))
                ? () => setNaming(true)
                : null
            }
            reason={
              latest.version > 1 && latest.code === liveCode
                ? latest.note?.split("\n").slice(1).join("\n").trim()
                : undefined
            }
          />
        )}
        {guide && endingTrial && endingTrial.meter === meter ? (
          <MatchEnding
            trial={endingTrial}
            code={liveCode}
            editor={editorHandle}
            playing={playing}
            lastPlayed={lastRunCode}
            apply={applyCode}
            finish={() => setEndingTrial(null)}
            explain={() => setNaming(true)}
          />
        ) : (
          (guide || beatEdit) && (
            <FirstNotes
              follow={listeningRef}
              onMatch={() => {
                if (!editorHandle || editorHandle.disposed || editorHandle.getCode() !== liveCode) return;
                const recent = sketch.versions
                  .slice(-8)
                  .reverse()
                  .flatMap((v) => {
                    const part = starterPhrase(v.code, meter);
                    return part && !part.beat ? [part.pitch] : [];
                  });
                if (priorExample.current) recent.unshift(priorExample.current);
                const trial = newEnding(liveCode, meter, Math.random, recent);
                if (trial) priorExample.current = trial.wanted;
                setEndingTrial(trial);
              }}
              {...(beatEdit &&
                independent &&
                !pickup &&
                !replying &&
                length === 1 &&
                pairEdit?.action === "repeat" && {
                  onReply: () => practiceBar.current?.(),
                })}
              start={practiceStart}
              {...(growable && { onGrow: openEightBars, fourBars: length === 4 })}
              meter={meter}
              opening={opening}
              layers={layers}
              code={liveCode}
              editor={editorHandle}
              apply={applyCode}
              playing={playing}
              lastPlayed={lastRunCode}
              savedEdit={!review && latest.version > 1 && liveCode === latest.code}
              onClose={() => dismiss(true)}
            />
          )
        )}
        {firstControls && !guide && (
          <div className="flex items-center flex-wrap gap-x-3 gap-y-1 text-sm text-text-2">
            <span className="font-medium">{stageNames[stage]}</span>
            {growable && !settingsOpen && (
              <Button size="sm" onClick={openEightBars}>
                {length === 4 ? "Answer four bars" : "Turn two bars into eight"}
              </Button>
            )}
            {stage === "notes" && !writingPair && !growable && !emptyScore(liveCode) && (
              <span>Play to hear the code. Stop, change one sound and play again.</span>
            )}
          </div>
        )}
      </div>
      {tempoChoice && tempoChoice.code === liveCode && tempoChoice.meter === meter && !review && !jam ? (
        <Callout
          tone="info"
          title={`Same bar length · ${tempoChoice.now} ${pulseName(METERS[meter])}s per minute`}
          actions={
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                onClick={() => {
                  if (tempoChoice.code !== liveRef.current) return;
                  if (tempoChoice.barCode === tempoChoice.code || applyCode(tempoChoice.barCode))
                    setTempoChoice(null);
                }}
              >
                Keep bar length
              </Button>
              {tempoChoice.before !== tempoChoice.now && (
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    if (tempoChoice.code === liveRef.current && applyCode(tempoChoice.updated))
                      setTempoChoice(null);
                  }}
                >
                  Keep {tempoChoice.before} BPM
                </Button>
              )}
              {tempoChoice.barCode !== tempoChoice.code && (
                <Button size="sm" variant="link" onClick={() => setTempoChoice(null)}>
                  Leave code as is
                </Button>
              )}
            </div>
          }
        >
          {tempoChoice.barCode === tempoChoice.code ? "Your line already uses " : "Write "}
          <code className="break-all">{tempoChoice.barLine}</code> to keep the bar length.{" "}
          {tempoChoice.before !== tempoChoice.now && (
            <>
              Use <code className="break-all">{tempoChoice.line}</code> to keep the pulse speed.{" "}
            </>
          )}
          {meterWritingCue(counted)}
        </Callout>
      ) : null}

      {recovery && !dirty && !review && (
        <Callout
          tone="info"
          title="You also have an earlier draft on this device"
          actions={
            <Button
              size="sm"
              onClick={() => {
                drafts.recover();
                onOpen({ ...saved.current, ...recovery }, false);
                beforeTutor.current = recovery.beforeTutor;
                if (recovery.countGrouping) setGroups({ [recovery.meter]: recovery.countGrouping });
                setSettingsOpen(true);
                setRestored(true);
                setRecovery(null);
              }}
            >
              Recover draft from v{recovery.baseVersion}
            </Button>
          }
        >
          Recovering opens the unfinished edits in the editor. Your saved versions stay in Versions.
        </Callout>
      )}
      {restored && dirty ? (
        <Callout
          tone="info"
          title="Restored the edits you had not run yet"
          onDismiss={() => setRestored(false)}
          actions={
            <Button
              size="sm"
              onClick={() => {
                if (differsFrom(initial, working)) {
                  setPendingOpen(saved.current);
                  return;
                }
                onOpen(saved.current, false);
                setRestored(false);
              }}
            >
              Go back to v{saved.current.version}
            </Button>
          }
        >
          Press Play to save your changes as a new version.
        </Callout>
      ) : null}

      <div ref={editorPane} className="studio-desk flex min-w-0 flex-col gap-3">
        {review ? (
          <ReviewPanel
            key={review.version}
            code={review.code}
            version={review.version}
            meter={meter}
            keySpec={keySpec}
            onDirtyChange={setReviewEdited}
            onCleared={(code) => {
              setReview(null);
              setReviewEdited(false);
              const source = sketch.versions.find((v) => v.version === review.version);
              setBand(source?.band ?? null);
              mutes.current = muteMapOf(source?.band ?? null);
              setSeed((s) => ({ code, n: s.n + 1 }));
              setLiveCode(code);
            }}
          />
        ) : band?.song && song.pending ? (
          <p className="text-sm text-text-2">Opening your editor…</p>
        ) : (
          <ServicesGate load={appWorkbenchServices} auto>
            <Workbench
              key={seed.n}
              id={`studio${id.replace(/[^a-z0-9]/gi, "").slice(-10)}`}
              code={seed.code}
              lessonCtx={lessonCtx}
              pickup={pickup ?? null}
              {...(prelude === undefined ? {} : { prelude })}
              lint={lintCtx}
              lenses={lenses}
              displayTools={displayTools}
              playText
              exploreKeys
              liveEditing={!band?.song && !review}
              {...(!band?.song && !review && { studio: composing ? "compose" : "default" })}
              studyChords={independent}
              chordStudyRequest={studyRequest}
              {...(guide && !opening ? { roll: { labels: "note" as const } } : {})}
              views={[
                "roll",
                ...(layers ? (["staff"] as const) : []),
                ...(independent && pianoOpen ? (["keyboard"] as const) : []),
              ]}
              transport={layers ? "full" : "first"}
              transportAction={
                firstControls &&
                !composing && (
                  <Button
                    size="sm"
                    variant="ghost"
                    className="ml-auto"
                    icon={<SlidersHorizontal aria-hidden className="size-4" />}
                    aria-controls="studio-settings"
                    onClick={showSettings}
                  >
                    Band and timing
                  </Button>
                )
              }
              {...(ownMusic &&
                METER_GROUPINGS[meter] && {
                  countGuide: { meter: counted, ...(independent && { change: changeCount }) },
                })}
              onPlaybackChange={setPlaying}
              onLoopChange={({ on, region }) => setActiveLoop(on ? region : null)}
              band={bandSetup}
              {...(playingSong?.draft.band?.song && {
                trackLabel: savedSongTrackLabel,
                loopRequest: { seq: 0, region: { from: playingSong.fromBar, bars: playingSong.bars } },
              })}
              initialMutes={mutes.current}
              onMutes={onWorkbenchMutes}
              // Oak 2.0 W4 (PLAN F5): a version is compared offline at matched loudness in the `matched-compare`
              // slot, so the live A/B strip is off here.
              target={null}
              onChange={onChange}
              onEvaluated={onEvaluated}
              lintFloor={chrome.lintFloor}
              soloLabel={focus}
              onCursorLabel={setCursorLabel}
              onHandle={setEditorHandle}
              listeningRef={listeningRef}
              {...(focusReadOnly === undefined ? {} : { readOnly: focusReadOnly, targetRegions: true })}
              {...(toolbarSlots.length > 0 ? { toolbar: <>{toolbarSlots}</> } : {})}
              onModel={(m) => {
                setAnchors((prev) =>
                  prev?.code === m.code
                    ? prev
                    : { code: m.code, notes: melodyAnchors(m.events), bass: bassStarts(m.events) },
                );
                const scale = sketchScale(m);
                setHeardScale((prev) =>
                  scale
                    ? prev?.code === m.code && prev.key.tonic === scale.tonic && prev.key.mode === scale.mode
                      ? prev
                      : { code: m.code, key: scale }
                    : null,
                );
                setOpeningFilled(pad > 0 && m.events.some((e) => !e.band && e.onset < pad - 1e-9));
                setHasChords(m.harmony !== null && m.harmony.source === "learner");
                setHasSections((m.lines?.sections.length ?? 0) > 0);
                const facts = musicFactsOf(m.colour);
                setMusicFacts((f) =>
                  f.sevenths === facts.sevenths &&
                  f.keyChange === facts.keyChange &&
                  f.beatGrid === facts.beatGrid &&
                  f.pushes === facts.pushes
                    ? f
                    : facts,
                );
                const tf = trackFactsOf(m.track);
                setTrackFacts((f) => (sameTrackFacts(f, tf) ? f : tf));
                onHarmony(m);
              }}
              tutorBars
            />
          </ServicesGate>
        )}
      </div>
      <div
        className={
          composing
            ? "hidden"
            : "studio-library grid gap-5 @min-[56rem]:grid-cols-[minmax(0,1fr)_minmax(17rem,30%)]"
        }
      >
        <div ref={settings} tabIndex={-1} className="flex min-w-0 flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-h3 mr-auto">Sketch tools</h2>
            {firstControls && settingsOpen && (
              <Button
                size="sm"
                variant="ghost"
                aria-controls="studio-settings"
                onClick={() => {
                  writePair(false);
                  tryChords(false);
                  setSettingsOpen(false);
                  returnToCode();
                }}
              >
                Hide settings
              </Button>
            )}
            <Button
              size="sm"
              variant="ghost"
              icon={<ArrowUp aria-hidden className="size-4" />}
              onClick={returnToCode}
            >
              Back to code
            </Button>
          </div>
          {/* Keep the same editor and controls mounted as the learner changes views. */}
          <div id="studio-settings" hidden={!layers && !settingsOpen}>
            <fieldset className="m-0 min-w-0 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-card border border-border bg-surface px-3 py-2 text-sm">
              <legend className="sr-only">Sketch settings</legend>
              <span className="flex items-center gap-1.5">
                <span className="text-text-2">Key</span>
                <select
                  aria-label="Key: tonic"
                  value={keySpec?.tonic ?? ""}
                  onChange={(e) =>
                    setKeySpec(
                      e.target.value ? { tonic: e.target.value, mode: shownKey?.mode ?? "major" } : null,
                    )
                  }
                  className="h-8 rounded-control border border-border bg-surface px-1.5 text-text"
                >
                  <option value="" disabled={!!band && !fromScale}>
                    {fromScale ? `${fromScale.tonic} (from code)` : band ? "none (band uses C)" : "none"}
                  </option>
                  {shownKey && !TONICS.some((t) => t === shownKey.tonic) && (
                    <option value={shownKey.tonic}>{shownKey.tonic}</option>
                  )}
                  {TONICS.map((t) => (
                    <option key={t} value={t}>
                      {t.replace("#", "♯").replace(/(?<=[A-G])b/, "♭")}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Key: mode"
                  value={shownKey?.mode ?? "major"}
                  disabled={!shownKey}
                  onChange={(e) =>
                    shownKey && setKeySpec({ ...shownKey, mode: e.target.value as KeySpec["mode"] })
                  }
                  className="h-8 rounded-control border border-border bg-surface px-1.5 text-text disabled:opacity-50"
                >
                  {(tools.all
                    ? shownKey && !(SCALE_MODES as readonly string[]).includes(shownKey.mode)
                      ? [...SCALE_MODES, shownKey.mode]
                      : SCALE_MODES
                    : studioModes(displayTools, shownKey?.mode ?? null)
                  ).map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </span>
              <label className="flex items-center gap-1.5">
                <span className="text-text-2">Meter</span>
                <select
                  value={meter}
                  title={meterWritingCue(counted)}
                  onChange={(e) => {
                    const m = e.target.value as MeterId;
                    setTempoChoice(meterTempoChoice(liveRef.current, meter, m));
                    setMeter(m);
                    bpmRef.current = tempoOfCode(liveRef.current, m) ?? bpmRef.current;
                    // A new meter rebuilds the editor (its lesson context) around the code as it is now.
                    setSeed((s) => ({ code: liveRef.current, n: s.n + 1 }));
                    if (band?.song) {
                      // A fixed song form cannot follow a new meter. Keep the original in history.
                      setBand(null);
                      mutes.current = muteMapOf(null);
                    } else if (band && bandMeter(band.bandId) !== m) {
                      const alt = bandsForMeter(bands, m, bandMeter)[0];
                      setBand(alt ? { ...band, bandId: alt.id } : null);
                    }
                  }}
                  className="h-8 rounded-control border border-border bg-surface px-1.5 text-text"
                >
                  {studioMeters(displayTools, meter).map((m) => (
                    <option key={m} value={m}>
                      {meterLabel(m, ownMusic ? groups[m] : undefined)}
                    </option>
                  ))}
                </select>
              </label>
              {independent && (
                <Button
                  size="sm"
                  aria-expanded={pianoOpen}
                  onClick={() => {
                    setPianoOpen(!pianoOpen);
                    if (!pianoOpen) {
                      requestAnimationFrame(() => {
                        const piano = editorPane.current?.querySelector(".oak-keyboard");
                        piano?.querySelector<SVGElement>('[tabindex="0"]')?.focus();
                        piano?.scrollIntoView({ block: "nearest" });
                      });
                    }
                  }}
                >
                  Piano keyboard
                </Button>
              )}
              {!review && !jam && !focus && (
                <EarPracticeLink
                  target={
                    independent &&
                    !replying &&
                    !band &&
                    !pickup &&
                    !activeLoop &&
                    editorHandle &&
                    length <= 2 &&
                    pairEdit?.action === "repeat"
                      ? { title: sketch.title, meter, append: (line) => practiceBar.current?.(line) ?? false }
                      : null
                  }
                  sketch={{
                    meter,
                    bpm: liveBpm,
                    firstNotes: !layers,
                  }}
                />
              )}
              <label className="flex items-center gap-1.5">
                <span className="text-text-2">Length</span>
                <select
                  value={shownLength}
                  disabled={!!playingSong}
                  onChange={(e) => {
                    const n = Number(e.target.value);
                    setSketchLength(n);
                    if (!harmony && !band && !pickup) writePair(n === 2);
                  }}
                  className="h-8 rounded-control border border-border bg-surface px-1.5 text-text"
                >
                  {/* The loop's own length is always an option (a 12-bar Band's default, a stored 5, or a longer
                written arrange() span), or the select would show the wrong length. */}
                  {[
                    ...new Set<number>([
                      ...LENGTHS.map((n) => (pickup ? Math.min(64, n + 1) : n)),
                      length,
                      shownLength,
                      ...(firstTake?.analysis?.bars ? [firstTake.analysis.bars] : []),
                    ]),
                  ]
                    .sort((a, b) => a - b)
                    .map((n) => (
                      <option key={n} value={n}>
                        {phraseLength(n, !!pickup)}
                      </option>
                    ))}
                </select>
              </label>
              {!replying && !band?.song && !pickup && !review && !focus && !jam && (
                <TwoBars
                  follow={listeningRef}
                  practice={practiceBar}
                  independent={independent && !band}
                  growable={growable}
                  cut={!!lint?.diagnostics.some((d) => d.id === "form.section-period")}
                  code={liveCode}
                  editor={editorHandle}
                  meter={meter}
                  length={length}
                  apply={(code) => {
                    if (!applyCode(code)) return false;
                    setUsedTwoBars(true);
                    return true;
                  }}
                  setLength={setSketchLength}
                  open={writingPair}
                  onOpen={writePair}
                  reveal={() => setSettingsOpen(true)}
                  playing={playing}
                />
              )}
              {independent && !band && !pickup && (
                <Button size="sm" aria-expanded={tryingChords} onClick={() => tryChords(!tryingChords)}>
                  Try chords
                </Button>
              )}
              <label className="flex items-center gap-1.5">
                <span className="text-text-2">
                  {!band?.song && listeningCopy && labelsNow.length > 1 ? "Extra band" : "Band"}
                </span>
                <select
                  value={band?.song ? "unit-song" : (band?.bandId ?? "")}
                  onChange={(e) => {
                    const bid = e.target.value;
                    mutes.current = muteMapOf(null);
                    if (band?.song) setSeed((s) => ({ code: liveRef.current, n: s.n + 1 }));
                    if (!bid) setBand(null);
                    else {
                      followsNow.current = false;
                      setFollowing(false);
                      setBand({
                        bandId: bid as SketchBand["bandId"],
                        flavour: band?.flavour ?? studioFlavour(null),
                        mutes: [],
                      });
                      const nextBand = bands.find((b) => b.id === bid);
                      if (!chosenLength.current && nextBand?.bars) setLength(Math.max(4, nextBand.bars));
                    }
                    if (bid && !keySpec) setKeySpec(fromScale ?? { tonic: "C", mode: "major" });
                  }}
                  className="h-8 rounded-control border border-border bg-surface px-1.5 text-text"
                  data-testid="band-select"
                >
                  {band?.song && <option value="unit-song">Saved song</option>}
                  <option value="">None</option>
                  <BandOptions fitting={fitting} />
                </select>
              </label>
              {band && !band.song ? (
                <SegmentedControl
                  label="Band style"
                  size="sm"
                  value={band.flavour}
                  options={STUDIO_FLAVOURS.map((f) => ({ value: f.id, label: f.label }))}
                  onChange={(f) => setBand({ ...band, flavour: f })}
                />
              ) : null}
              {band?.song ? (
                <span className="text-text-3" role="status" data-testid="saved-song">
                  {playingSong?.draft.band?.song
                    ? `${previewRange(playingSong.fromBar, playingSong.bars, lessonCtx.loopBars)} in the saved song. Choose None or change meter to play your code on its own.`
                    : playingSong
                      ? "Your sections didn’t fit this part of the song. Your sketch plays on its own."
                      : song.pending
                        ? "Loading the saved song…"
                        : "The saved song is unavailable. You can play your code on its own."}
                </span>
              ) : band ? (
                <span className="text-text-3">
                  The Band follows your tempo and key. Press Play to hear it.
                </span>
              ) : listeningCopy && labelsNow.length > 1 ? (
                <span className="text-text-2">The backing is in your Strudel code.</span>
              ) : null}
            </fieldset>
            {independent && !band && !pickup && tryingChords && (layers || settingsOpen) && (
              <TryChords
                anchors={anchors?.code === liveCode ? anchors.notes : {}}
                bass={anchors?.code === liveCode ? anchors.bass : {}}
                study={() => requestStudy((n) => n + 1)}
                editor={editorHandle}
                code={liveCode}
                keySpec={shownKey}
                playing={playing}
                apply={applyCode}
                preview={slotProps.livePreview}
              />
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2 empty:hidden">
            {review === null && (production || jam) && <JamToggle jam={jam} onToggle={toggleJam} />}
            {review === null && (harmony || !!focus) && (
              <FocusToggle
                focus={focus}
                cursorLabel={cursorLabel}
                onFocus={setFocus}
                onNoLine={() => toast.info(JAM_WORDS.focusNoLine)}
              />
            )}
            {review === null ? slots("header") : null}
            {independent && layers && (
              <Button
                icon={<Disc3 aria-hidden className="size-4" />}
                title="Add this sketch to your album to play it live, record or export audio"
                onClick={() => setBsideOpen(true)}
              >
                Make a B-side
              </Button>
            )}
          </div>
          {layers && !tools.all && !jam && !review && !beatEdit && (
            <div className="flex items-center flex-wrap gap-x-3 gap-y-1 text-sm text-text-2">
              {!guide && <span className="font-medium">{stageNames[stage]}</span>}
              {stage === "layers" && !beatEdit && (
                <span>
                  {labelsNow.length > 1 || band
                    ? "Use S to hear one part alone. Press it again to hear the mix."
                    : "Try adding a second part on a new line."}{" "}
                  {length > 1 ? "Loop a bar to work on the timing." : ""}
                </span>
              )}
              {stage === "harmony" && (
                <span>
                  Listen for a note the melody shares with a chord. Try bringing it out in the next bar.
                </span>
              )}
              {stage === "arrangement" &&
                (sketch.originKind === "transcription" && !hasSections ? (
                  <span>
                    Try your answer an octave higher, vary the ending, then compare it with your
                    transcription.
                  </span>
                ) : (
                  <span>
                    Loop the end of one section into the next. Which part tells you the music has changed?
                  </span>
                ))}
            </div>
          )}
          <div className="studio-ideas grid gap-4 @min-[64rem]:grid-cols-2 empty:hidden">
            {review === null ? slots("aside") : null}
            {(layers || review || (sketch.originKind === "lesson-make" && !opening)) && (
              <Facts
                version={latest}
                liner={liner}
                originId={sketch.originKind === "lesson-make" ? sketch.originId : null}
              />
            )}
          </div>
        </div>
        <aside className="flex min-w-0 flex-col gap-3">
          {sketch.originKind === "transcription" && sketch.originId && !review && !jam ? (
            <VariationSource id={sketch.originId} note={firstTake?.note ?? null}>
              {firstTake && !needsReview(firstTake) && (
                <AnswerTranscription
                  original={firstTake}
                  named={dirty ? null : saved.current}
                  preview={slotProps.livePreview}
                  code={liveCode}
                  playing={playing}
                  editor={editorHandle}
                  apply={applyCode}
                  explain={() => setNaming(true)}
                />
              )}
            </VariationSource>
          ) : null}
          {!jam && hasTakes && review === null ? (
            <TakesPanel
              sketch={sketch}
              showCut={showCut}
              onShowCut={setShowCut}
              comparing={compare?.version ?? null}
              onPlay={(v) => void onCompare(v)}
              onBuild={onBuild}
              headingRef={takesHeading}
            />
          ) : null}
          <div ref={versionsPane} tabIndex={-1}>
            <VersionHistory
              versions={sketch.versions}
              current={sketch.currentVersion}
              available={availableHere}
              comparing={compare?.version ?? null}
              onCompare={(v) => void onCompare(v)}
              onOpen={openVersion}
              showCut={showCut}
              onShowCut={setShowCut}
              compare={chrome.compare && !review}
            />
          </div>
          {review === null && arranging && !jam && (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">{slots("ideas")}</div>
          )}
          {!bsideOpen && finalListen}
          {/* Jam hides every hint and tip callout (W1 fidelity rule 2). */}
          {hints.length > 0 && !review && chrome.hints && !tools.all ? <LockedHints hints={hints} /> : null}
          {harmony && harmonyHints.length > 0 && !review && chrome.hints && !tools.all ? (
            <Callout tone="info" title="Coming for your chords" className="text-sm">
              <ul className="flex flex-col gap-0.5" data-testid="harmony-hints">
                {harmonyHints.map((h) => (
                  <li key={h.id}>
                    {h.what}: from {h.at}.
                  </li>
                ))}
              </ul>
            </Callout>
          ) : null}
          {((arranging && soundHints.length > 0 && chrome.hints && !tools.all) ||
            (soundTips.length > 0 && chrome.tips)) &&
          !review ? (
            <Callout tone="info" title="Views for this sketch" className="text-sm">
              <ul className="flex flex-col gap-0.5" data-testid="sound-hints">
                {(chrome.tips ? soundTips : []).map((t) => (
                  <li key={t}>{t}</li>
                ))}
                {(arranging && chrome.hints && !tools.all ? soundHints : []).map((h) => (
                  <li key={h.id}>
                    {h.what}: from {h.at}.
                  </li>
                ))}
              </ul>
            </Callout>
          ) : null}
          {((harmony && musicHints.length > 0 && chrome.hints && !tools.all) ||
            (musicTips.length > 0 && chrome.tips)) &&
          !review ? (
            <Callout tone="info" title="Lenses for this sketch" className="text-sm">
              <ul className="flex flex-col gap-0.5" data-testid="music-hints">
                {(chrome.tips ? musicTips : []).map((t) => (
                  <li key={t}>{t}</li>
                ))}
                {(harmony && chrome.hints && !tools.all ? musicHints : []).map((h) => (
                  <li key={h.id}>
                    {h.what}: from {h.at}.
                  </li>
                ))}
              </ul>
            </Callout>
          ) : null}
          {((production && trackHints.length > 0 && chrome.hints && !tools.all) ||
            (trackTips.length > 0 && chrome.tips)) &&
          !review ? (
            <Callout tone="info" title="Track lenses for this sketch" className="text-sm">
              <ul className="flex flex-col gap-0.5" data-testid="track-hints">
                {(chrome.tips ? trackTips : []).map((t) => (
                  <li key={t}>{t}</li>
                ))}
                {(production && chrome.hints && !tools.all ? trackHints : []).map((h) => (
                  <li key={h.id}>
                    {h.what}: coming in {h.at}.
                  </li>
                ))}
              </ul>
            </Callout>
          ) : null}
        </aside>
      </div>

      <Dialog
        open={pendingOpen !== null || pendingBuild !== null}
        onClose={() => {
          setPendingOpen(null);
          if (pendingBuild) {
            pendingBuild.resolve(false);
            setPendingBuild(null);
          }
        }}
        title="Replace this draft?"
        description={
          reviewEdited
            ? isDesktopApp()
              ? "Your text edits are only in this window. To keep them, check the text, open it in the workbench and save a version."
              : "Your text edits are only in this tab. To keep them, check the text, open it in the workbench and save a version."
            : "These edits are only in your draft. To keep them, choose Keep editing and save a version first."
        }
      >
        <div className="flex flex-wrap justify-end gap-2">
          <Button
            data-autofocus
            variant="secondary"
            onClick={() => {
              setPendingOpen(null);
              if (pendingBuild) {
                pendingBuild.resolve(false);
                setPendingBuild(null);
              }
            }}
          >
            Keep editing
          </Button>
          <Button
            variant="danger"
            onClick={() => {
              if (pendingOpen) {
                drafts.clear();
                setRestored(false);
                onOpen(pendingOpen);
                setPendingOpen(null);
                return;
              }
              if (pendingBuild) {
                const { code, note, resolve } = pendingBuild;
                setPendingBuild(null);
                void commitBuild(code, note).then(resolve);
              }
            }}
          >
            {pendingOpen
              ? `Discard draft and open v${pendingOpen.version}`
              : "Discard draft and build version"}
          </Button>
        </div>
      </Dialog>
      <NameVersionDialog
        answer={(replying || sketch.originKind === "transcription") && firstTake?.code !== liveCode}
        open={naming}
        next={(status.kind === "saved" ? status.version : sketch.currentVersion) + 1}
        saving={nameSave === "saving" || addVersion.isPending}
        failed={nameSave === "failed"}
        onClose={() => {
          if (nameSave === "saving") return;
          setNameSave("idle");
          setNaming(false);
        }}
        onSave={(name) => void saveNamed(name)}
      />
      {independent && bsideOpen && (
        <BsideDialog
          sketch={sketch}
          finalListen={finalListen}
          grouping={counted.grouping}
          onGroupChange={changeCount}
          code={liveCode}
          meter={meter}
          defaultBpm={lessonCtx.defaultBpm}
          length={effectiveLength}
          pickup={pickup ?? null}
          keySpec={keySpec}
          band={bandNow()}
          save={savePerformance}
          onClose={() => setBsideOpen(false)}
        />
      )}
      <ExportDialog
        open={exporting}
        onClose={() => setExporting(false)}
        sketch={sketch}
        version={latest}
        liner={linerFlags(latest, toolbox, flavourLabel)}
        dirty={dirty}
      />
      {abandoning !== null ? (
        <FinishAnywayDialog
          open
          onClose={() => setAbandoning(null)}
          code={liveCode}
          applyCode={applyCode}
          target={{
            kind: "sketch",
            sketch,
            editor: editorHandle,
            savePerformance,
            loopBars: effectiveLength,
          }}
          abandon={abandonProp}
        />
      ) : null}
    </div>
  );
}

function SaveState({
  status,
  draft,
  onRetry,
}: {
  status: SaveStatus;
  draft: "local" | "unsaved" | "review" | null;
  onRetry(): void;
}) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);
  return (
    <span className="text-sm text-text-2" aria-live="polite" data-testid="save-state">
      {draft === "review" ? (
        <span className="text-issue">
          {isDesktopApp()
            ? "Edited text only in this window · Check it, open it and save a version"
            : "Edited text only in this tab · Check it, open it and save a version"}
        </span>
      ) : status.kind === "saving" ? (
        "Saving…"
      ) : status.kind === "error" ? (
        <>
          <span className="text-issue">Not saved. {status.message}</span>{" "}
          <button type="button" className="text-link underline" onClick={onRetry}>
            Try again
          </button>
        </>
      ) : draft === "unsaved" ? (
        <span className="text-issue">
          {isDesktopApp()
            ? "Draft only in this window · Play or save before leaving"
            : "Draft only in this tab · Play or save before leaving"}
        </span>
      ) : draft === "local" ? (
        <span>Draft on this device · Play to save</span>
      ) : (
        `Saved v${status.version} · ${sinceText(status.at, now, (iso) => formatDate(iso))}`
      )}
    </span>
  );
}

function LockedHints({ hints }: { hints: LockedHint[] }) {
  // A starter can use dozens of tools from the same few lessons.
  const lessons = new Map<string, LockedHint[]>();
  for (const hint of hints) {
    const title = hint.atTitle ?? "A later lesson";
    const tools = lessons.get(title);
    if (tools) tools.push(hint);
    else lessons.set(title, [hint]);
  }

  return (
    <details
      className="group rounded-card border border-border bg-surface text-sm"
      data-testid="locked-hints"
    >
      <summary className="flex cursor-pointer list-none items-start gap-2 rounded-card p-3 hover:bg-surface-2 [&::-webkit-details-marker]:hidden">
        <BookOpen size={16} aria-hidden className="mt-0.5 shrink-0 text-accent" />
        <span className="flex-1">
          <span className="block font-medium">
            {hints.length === 1 ? "1 tool from a later lesson" : `${hints.length} tools from later lessons`}
          </span>
          <span className="text-text-2">
            See how {hints.length === 1 ? "it works" : "they work"} in Toolbox.
          </span>
        </span>
        <ChevronDown size={16} aria-hidden className="mt-0.5 shrink-0 text-text-2 group-open:rotate-180" />
      </summary>
      <div className="divide-y divide-border border-t border-border px-3">
        {Array.from(lessons, ([title, tools]) => (
          <section key={title} className="py-2.5">
            <h3 className="mb-1 font-sans text-sm font-medium">{title}</h3>
            <ul>
              {tools.map((h) => (
                <li key={h.id} className="flex flex-wrap items-baseline justify-between gap-x-2 py-0.5">
                  <Link
                    to="/toolbox/$toolId"
                    params={{ toolId: h.id }}
                    className="min-w-0 font-mono text-link hover:underline [overflow-wrap:anywhere]"
                  >
                    {h.code}
                  </Link>
                  <span className="text-xs tabular-nums text-text-2">
                    {h.lines.length === 1 ? "Line" : "Lines"} {h.lines.join(", ")}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </details>
  );
}

function VariationSource({
  id,
  note,
  children,
}: {
  id: string;
  note: string | null;
  children: React.ReactNode;
}) {
  const sources = useTranscriptions();
  const source = sources.data?.items.find((s) => s.id === id);
  const [title, ...hint] = note?.split("\n") ?? [];
  if (!source && !title && !children) return null;
  return (
    <section
      className="flex flex-col gap-1.5 rounded-control border border-border p-3 text-sm"
      aria-label="Transcription and answer"
      data-testid="variation-source"
    >
      <h2 className="font-semibold">{title || source?.title || "Your transcription"}</h2>
      {hint.length > 0 && (
        <p className="text-text-2">
          <ProjectPrompt text={hint.join(" ")} />
        </p>
      )}
      {source && (
        <Link className="text-link self-start" to="/transcribe/$projectId" params={{ projectId: id }}>
          Listen to the source
        </Link>
      )}
      {children}
    </section>
  );
}

function Facts({
  version,
  liner,
  originId,
}: {
  version: SketchVersion;
  liner: readonly string[];
  originId: string | null;
}) {
  return (
    <section aria-labelledby="facts-title" className="flex flex-col gap-1.5 text-sm">
      <h2 id="facts-title" className="font-sans text-sm font-semibold text-text-2">
        Liner notes
      </h2>
      <p className="flex flex-wrap gap-1">
        {version.key ? <Chip>{formatKey(version.key)}</Chip> : null}
        {version.bpm ? <Chip>{studioTempo(version.bpm, version.meter)}</Chip> : null}
        {version.meter ? <Chip>{meterLabel(version.meter, version.analysis?.countGrouping)}</Chip> : null}
      </p>
      {liner.length > 0 ? (
        <ul className="flex flex-col gap-0.5 text-text-2" data-testid="liner-flags">
          {liner.map((l) => (
            <li key={l}>{l}</li>
          ))}
        </ul>
      ) : (
        <p className="text-text-3">All parts are in the Strudel editor.</p>
      )}
      {originId ? (
        <p>
          From the Make of{" "}
          <Link to="/learn/$lessonId" params={{ lessonId: originId }} className="text-link">
            {originId}
          </Link>
        </p>
      ) : null}
    </section>
  );
}
