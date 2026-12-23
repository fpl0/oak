// One transcription project (ux §9 Transcription Studio; contracts §6.12): the source on top (own audio as a
// waveform, a ladder item as a bar timeline), the transport (play, speed 25–100 %, transpose, fine-tune, the A–B
// loop, Source · Mine · Both), and below it the learner's Workbench beside the item's panel — a ladder item's
// givens, stages and Check, or own audio's bars, sections, notes and checklist. Keyboard-first (keys.ts).
// Wave 5: song items (L5 phrase by phrase, L6 bass → changes → melody; song.ts, SongPanel.tsx) with section,
// chorus and line marks on the timeline and "bass only" / "without melody" listening; a version imported in a
// backup is reviewed as text before it runs (c2, ImportReview.tsx); own audio's first run sets the bars by tapping
// along and a beat nudge, and a swing switch marks the swung off-beats on the grid.

import type { LadderSubmitResult, TranscriptionDetail } from "@oak/api";
import type { KeyPlanEntry, KeySpec, MeterId } from "@oak/content-kit";
import { METER_GROUPINGS, R } from "@oak/content-kit";
import { meterTool } from "@oak/grader";
import type { EvalOutcome } from "@oak/strudel";
import { useQuery } from "@tanstack/react-query";
import { Link, useBlocker, useNavigate } from "@tanstack/react-router";
import { clsx } from "clsx";
import { AudioLines, ChevronLeft, MessageSquareText, Mic, Save, Trash2, ZoomIn, ZoomOut } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { ProjectAction, useGoalAt } from "../goals/GoalGlance.tsx";
import { recordingOf } from "../goals/model.ts";
import { quietProjectPrompt } from "../goals/project-prompts.ts";
import { api } from "../lib/api.ts";
import { isDesktopApp } from "../lib/app-update.ts";
import { applyToEditor } from "../lib/editors.ts";
import { formatDate, formatKey } from "../lib/format.ts";
import { countedMeter } from "../lib/meter.ts";
import { usePageTitle } from "../lib/nav.ts";
import {
  apiQuery,
  useSketches,
  useTranscriptionAddVersion,
  useTranscriptionDelete,
  useTranscriptionPatch,
  useTranscriptionSettings,
  useTranscriptions,
} from "../lib/queries.ts";
import { useUnlockedSet } from "../lib/unlocked.ts";
import { appWorkbenchServices } from "../lib/workbench-services.ts";
import { currentSessionId } from "../session/store.ts";
import { studioLint } from "../studio/model.ts";
import { SketchCopy } from "../studio/SketchCopy.tsx";
import { tempoOfCode, withTempo } from "../studio/tempo-try.ts";
import {
  askTranscriptionReview,
  clearSubject,
  openTutor,
  patchSubject,
  registerTutorHost,
  setSubject,
  useReviewBlock,
  useTutorContext,
  useTutorName,
} from "../tutor/context.ts";
import { ReviewCards } from "../tutor/ReviewCard.tsx";
import { ReviewPrivacy } from "../tutor/ReviewPrivacy.tsx";
import { useSubjectHarmony } from "../tutor/use-subject-harmony.ts";
import { IS_MAC, keyScope, useHotkeys } from "../ui/keys/KeymapProvider.tsx";
import { formatKeys } from "../ui/keys/keymap.ts";
import { Button } from "../ui/kit/Button.tsx";
import { Card, Chip, Kbd, Skeleton } from "../ui/kit/basics.tsx";
import { Callout, SegmentedControl } from "../ui/kit/Controls.tsx";
import { toast, useToasts } from "../ui/kit/Toast.tsx";
import { useThemeName } from "../ui/theme/use-theme-name.ts";
import { useVoice } from "../voice/use-voice.ts";
import { ByEar } from "./recordings/ByEar.tsx";
import { practiceRecordingOf } from "./recordings/catalog.ts";
import { songLead, variationOf, variationReturns, varyReturn } from "./variation.ts";
import "../workbench/index.ts";
import { MAX_PIECE_BARS } from "../workbench/lines.ts";
import { pieceSpan } from "../workbench/piece-span.ts";
import { ServicesGate } from "../workbench/ServicesGate.tsx";
import { Workbench } from "../workbench/Workbench.tsx";
import { barPractice } from "./bar-practice.ts";
import { BarListening, CheckFeedback, useListenFirst } from "./CheckFeedback.tsx";
import { FormMapStrip } from "./FormMap.tsx";
import {
  type BarClock,
  barsInRecording,
  emptyFormMap,
  type FormMap,
  formComment,
  formMapOfRegions,
  toggleCut,
  withFormComment,
  withFormRegions,
} from "./form-map.ts";
import {
  addTap,
  barAt,
  barsOfLoop,
  beatSecOfGrid,
  type ClaveSpec,
  clampBarLoop,
  cycleAt,
  feelOfOnsets,
  type GridFeel,
  gridOf,
  type Loop,
  loopOf,
  loopOfBars,
  nextClave,
  nudgeDownbeat,
  onBarLines,
  playheadAt,
  setLoopPoint,
  shiftLoop,
  stepBar,
  stepCents,
  stepRate,
  stepSemitones,
  TAPS_KEPT,
} from "./grid.ts";
import { HumDialog } from "./HumDialog.tsx";
import type { HumTarget } from "./hum.ts";
import { ImportReview, needsReview } from "./ImportReview.tsx";
import { PRIVACY_COPY } from "./import.ts";
import { keyAtBar, keyPlanText, keyRibbon, keySpansOf } from "./keyplan.ts";
import { type TranscribeAction, transcribeBindings } from "./keys.ts";
import { givenOfProject, LadderPanel } from "./LadderPanel.tsx";
import {
  DRUM_ONLY_INITIAL_PANELS,
  isDrumOnlyTrack,
  type LadderLevel,
  realismWords,
  starterCode,
} from "./ladder.ts";
import {
  ChecklistCard,
  FormCard,
  NotesCard,
  projectSwing,
  projectSwing16,
  RecordingCues,
  readTriplets,
  SectionsCard,
  SWUNG_EIGHTHS,
  SWUNG_SIXTEENTHS,
  swingMeter,
  TempoCard,
  writeSwing,
  writeTriplets,
} from "./OwnAudioPanel.tsx";
import { PickupChoice } from "./PickupChoice.tsx";
import { PitchMatch } from "./PitchMatch.tsx";
import { type CopyState, clearPatternDraft, draftBase, keepDraft, restoredCopy } from "./pattern-draft.ts";
import { recordingPickup } from "./pickup.ts";
import { ReadingComparison } from "./ReadingComparison.tsx";
import { RecordingFocus, useListeningTools } from "./RecordingFocus.tsx";
import { clearReadings } from "./readings.ts";
import {
  auditionRecording,
  driftCheck,
  ownAudioStarter,
  recordingSpan,
  sameLoop,
  tappedGrid,
} from "./recording.ts";
import { type SongFocus, SongPanel } from "./SongPanel.tsx";
import { BarTimeline, type Section, Waveform } from "./SourceView.tsx";
import { StandardPanel, useStandard } from "./StandardPanel.tsx";
import { StudyComparison } from "./StudyComparison.tsx";
import {
  chorusSpans,
  clearBlankStart,
  cycleOfBar,
  isSongLevel,
  LISTEN_LABEL,
  LISTEN_MODES,
  type ListenMode,
  lineSpans,
  listenAllowed,
  listenMutes,
  rememberedItem,
  type SongGiven,
  type SongLevel,
  songGivenOf,
  songStarter,
  spanAt,
  spanLoop,
  stageListenMode,
  timelineMarks,
} from "./song.ts";
import { isStandardLevel, standardStarter } from "./standard.ts";
import { companionStudy, studyFrame } from "./study.ts";
import { TransportControls } from "./TransportControls.tsx";
import { useRememberSettings, useTranscribeTransport, useTransportState } from "./use-transport.ts";

const noBarUpdates = () => () => {};
const noActiveBar = () => null;

const SOURCE_LABEL = {
  "own-audio": "your audio",
  "pd-song": "public-domain song",
  generated: "ladder",
} as const;
const ZOOMS = [0, 100, 200, 400, 800] as const;
/**
 * The spectrogram analyses every sample of the file in one go on the page's thread: about 0.17 s of a frozen page
 * per minute of audio (a 40-minute file froze it for 7 s). Longer recordings show the waveform only.
 */
export const SPECTROGRAM_MAX_SEC = 8 * 60;

/** What `useStandard` is given on a page that shows no standard (hooks run for every project). */
const FALLBACK_GIVEN: SongGiven = {
  songId: null,
  title: "",
  year: null,
  bpm: 100,
  meter: "4/4",
  key: null,
  pickupBeats: null,
  bars: 1,
  phrases: [],
  swing: false,
  form: null,
};

/** On the way back from Studio, offer the exact sketch again. Keep new copies
 * available for trying another ending without losing the previous one. */
function Variations({
  id,
  children,
  inSession,
}: {
  id: string;
  children: React.ReactNode;
  inSession: boolean;
}) {
  // Share the query already used to name new Studio copies.
  const sketches = useSketches();
  const copies = (sketches.data?.items ?? [])
    .filter((s) => !s.archived && s.originKind === "transcription" && s.originId === id)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const [recent, ...others] = copies;
  if (!recent || inSession)
    return (
      <>
        <h2 className="text-h3">Write a variation</h2>
        {children}
      </>
    );
  const resume = (sketch: typeof recent) => (
    <Link
      key={sketch.id}
      to="/studio/$sketchId"
      params={{ sketchId: sketch.id }}
      className="block break-words py-1 text-sm font-medium underline underline-offset-4"
    >
      {sketch.title} · v{sketch.currentVersion}
    </Link>
  );
  return (
    <>
      <h2 className="text-h3">Continue in Studio</h2>
      {resume(recent)}
      {others.length > 0 && (
        <details className="text-sm">
          <summary className="cursor-pointer">Earlier variations ({others.length})</summary>
          {others.map(resume)}
        </details>
      )}
      <details>
        <summary className="cursor-pointer text-sm font-medium">Start another variation</summary>
        <div className="mt-2 flex flex-col gap-2">{children}</div>
      </details>
    </>
  );
}

/**
 * `inSession`: the project runs as a gym session's New block (session/host/GymBlock.tsx). The session keeps its
 * own page title, and the way back to the list and Delete stay out of the session (both are on /transcribe).
 */
export function ProjectPage({
  project,
  inSession = false,
}: {
  project: TranscriptionDetail;
  inSession?: boolean;
}) {
  const tutor = useTutorName();
  const tutorReady = useTutorContext((s) => s.availability === "ready");
  const id = project.id;
  const pattern = project.player === "pattern";
  const level = (project.ladderLevel ?? 1) as LadderLevel;
  const songLevel: SongLevel | null =
    pattern && isSongLevel(project.ladderLevel) ? (level as SongLevel) : null;
  // Wave 6, L8: a standard in four stages (form, bass, changes, melody); its form is never among the givens.
  const standard = pattern && isStandardLevel(project.ladderLevel);
  // The song pool is read only for a song item (a server without it answers 501, never on other pages).
  const songs = useQuery({ ...apiQuery("ladder.songs"), enabled: songLevel !== null || standard });
  const listedSong = songs.data?.items.find((x) => x.songId === project.songId && x.level === level) ?? null;
  const lockedSong =
    (songLevel || standard) && songs.isSuccess && (!listedSong || listedSong.status === "locked");
  const songGiven = useMemo(() => {
    if (!songLevel && !standard) return null;
    const g = songGivenOf(project, rememberedItem(project.id), listedSong);
    if (!standard) return g;
    // A standard's feel is given: the server's word for it, else what its own rhythm section plays.
    const meter = g.meter;
    const onsets = (project.stimulus?.events ?? []).map((e) => R.toNum(e.onset));
    return {
      ...g,
      swing: project.given?.swing !== undefined ? g.swing : feelOfOnsets(onsets, meter) === "swing",
    };
  }, [songLevel, standard, project, listedSong]);
  const pickup = useMemo(
    () => songLead(songGiven, project.given?.pickup),
    [songGiven, project.given?.pickup],
  );
  const songPickup = pickup !== null;
  const [focus, setFocus] = useState<SongFocus>({ span: null, marks: null, stage: null });
  const navigate = useNavigate();
  const theme = useThemeName();
  const voice = useVoice();
  const { unlocked } = useUnlockedSet();
  const patch = useTranscriptionPatch(project.id);
  const addVersion = useTranscriptionAddVersion(project.id);
  const del = useTranscriptionDelete();
  usePageTitle(inSession ? "Session" : project.title);

  // --- the bar grid and the transport ------------------------------------------------------------------
  const given = useMemo(() => givenOfProject(project), [project]);
  const sourceGrid = pattern
    ? project.stimulus
      ? { downbeatS: 0, barSec: 1 / project.stimulus.cps }
      : null
    : project.downbeatS === null
      ? null
      : gridOf(project.bpm, project.meter, project.downbeatS);
  const ownPickup = useMemo(
    () =>
      pattern
        ? null
        : recordingPickup(sourceGrid, project.meter ?? "4/4", project.settings?.draftPickupBeats),
    [pattern, project.meter, sourceGrid?.downbeatS, sourceGrid?.barSec, project.settings?.draftPickupBeats],
  );
  const grid = sourceGrid && ownPickup ? { ...sourceGrid, pickupFraction: ownPickup.fraction } : sourceGrid;
  const [attempt, setAttempt] = useState(0);
  const load = useTranscribeTransport(project, pattern ? null : grid, attempt);
  const transport = load.kind === "ready" ? load.transport : null;
  const state = useTransportState(transport);
  // The check is an audition. Keep the learner's own loop if they leave during it.
  const [audition, setAudition] = useState<{ restore: Loop | null } | null>(null);
  const check = !pattern && grid && state ? driftCheck(grid, state.durationS) : null;
  const checking = check && state && sameLoop(state.loop, check.loop) ? audition : null;
  useEffect(() => {
    if (audition && !checking) setAudition(null);
  }, [audition, checking]);
  const corrections = useListenFirst();
  const barReview = useMemo(
    () => (pattern && transport && grid ? barPractice(transport, grid, songPickup) : null),
    [pattern, transport, grid?.barSec, songPickup],
  );
  const reviewingBar = useSyncExternalStore(
    barReview?.subscribe ?? noBarUpdates,
    barReview?.active ?? noActiveBar,
  );
  useRememberSettings(
    id,
    state && (checking || reviewingBar)
      ? { ...state, loop: reviewingBar ? reviewingBar.restore.loop : (checking?.restore ?? null) }
      : state,
  );

  // The playhead between the engine's position updates (tap tempo needs better than 50 ms).
  // Read from the transport itself (not React state): keys pressed in quick succession see every change.
  const stamp = useRef({ t: 0, at: 0 });
  useEffect(
    () =>
      transport?.subscribe((s) => {
        if (s.time !== stamp.current.t) stamp.current = { t: s.time, at: performance.now() };
      }),
    [transport],
  );
  const timeNow = useCallback(() => {
    const s = transport?.state;
    if (!s) return 0;
    // Between the engine's position updates the playhead is extrapolated from the last one (`playheadAt`).
    if (!s.playing) return s.time;
    return playheadAt(stamp.current, performance.now(), s.time, s.rate, s.durationS);
  }, [transport]);

  // --- the learner's code ----------------------------------------------------------------------------
  const latest = project.versions.at(-1) ?? null;
  const recording = practiceRecordingOf(project);
  const drumOnly = isDrumOnlyTrack(pattern, level, recording ?? null);
  const listeningTools = useListeningTools(recording ? project : null);
  const starter = () =>
    recording
      ? ""
      : standard && songGiven
        ? standardStarter(songGiven)
        : songLevel && songGiven
          ? songStarter(songLevel, songGiven, !unlocked.has("tb.n.chromatic"))
          : pattern
            ? starterCode(level, given)
            : ownAudioStarter(project, projectSwing(project) ? (projectSwing16(project) ? 16 : 8) : null);
  // c2: a version imported in a backup is shown as text until the learner reviews it; the editor starts fresh.
  const [reviewing, setReviewing] = useState<{ version: number; code: string } | null>(() =>
    latest && needsReview(latest) ? { version: latest.version, code: latest.code } : null,
  );
  const place = { page: "transcription", transcriptionId: id } as const;
  const goal = useGoalAt(place, !inSession && !reviewing && project.sourceKind === "own-audio");
  const linkedGoal = goal && recordingOf(goal) === id ? goal : undefined;
  const copyTarget = useRef<HTMLDivElement>(null);
  const showCopy = () => {
    const section = copyTarget.current;
    if (!section) return;
    const folded = section.closest("details");
    if (folded) folded.open = true;
    section.focus({ preventScroll: true });
    section.scrollIntoView({ block: "center" });
  };
  const [initial] = useState(() => (project.study ? "" : starter()));
  const base = useMemo(
    () => draftBase(project, initial),
    [id, project.currentVersion, latest?.code, latest?.reviewBeforeRun, initial],
  );
  // An unchecked answer in an older open tab may still be keyed to the old starter.
  const [recovery] = useState(
    () =>
      restoredCopy(base) ?? (project.study && !latest ? restoredCopy(draftBase(project, starter())) : null),
  );
  const [restored, setRestored] = useState(recovery?.code ?? null);
  const [copyState, setCopyState] = useState<CopyState>(restored === null ? "unchanged" : "saved");
  const [seed, setSeed] = useState(() => ({
    code:
      restored ??
      (latest && !needsReview(latest)
        ? latest.code
        : pattern && level <= 4 && !latest && rememberedItem(id)?.startBlank
          ? ""
          : initial),
    n: 0,
  }));
  // The chart and personal recording's tempo comparison read the code after a short pause.
  const [liveCode, setLiveCode] = useState(seed.code);
  const liveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const live = useRef(seed.code);
  const lastRunOk = useRef<string | null>(null);
  const draftCode = useRef<string | null>(recovery?.machine ? recovery.code : null);
  const [ownVersion, setSavedVersion] = useState(project.currentVersion);
  const savedVersion = pattern ? project.currentVersion : ownVersion;
  const savedCode = useRef(base?.code ?? seed.code);
  // Keep each submission until the project read catches up, even across lost replies.
  const submitted = useRef(
    base && recovery?.submitted !== undefined ? { token: base.token, codes: recovery.submitted } : null,
  );
  const [dirty, setDirty] = useState(!pattern && restored !== null);
  const deleted = useRef(false);
  useBlocker({
    disabled: pattern || !dirty || copyState === "saved",
    shouldBlockFn: ({ current, next }) =>
      !deleted.current &&
      current.pathname !== next.pathname &&
      !window.confirm("Leave without saving this version? Your latest code edits will be lost."),
  });
  useEffect(() => {
    if (transport) void transport.setMineCode(live.current);
  }, [transport]);
  const remember = useCallback(
    (code: string) => {
      if (reviewing || deleted.current) return;
      if (code !== restored) setRestored(null);
      // The untouched personal starter follows grid adjustments. Keep only actual edits.
      const owner = !pattern && base && !base.version ? { ...base, code: savedCode.current } : base;
      const sent = submitted.current;
      setCopyState(
        keepDraft(
          owner,
          code,
          draftCode.current === code,
          sent?.token === owner?.token ? sent?.codes : undefined,
        ),
      );
    },
    [pattern, base, restored, reviewing],
  );
  // Check creates a server version. Drop the matching recovery, but keep anything
  // typed while that check was in flight against the new base.
  useEffect(() => {
    if (base) {
      remember(live.current);
      if (pattern) clearBlankStart(base.id);
    }
  }, [base]);
  const onChange = useCallback(
    (code: string) => {
      live.current = code;
      if (!pattern) setDirty(code !== savedCode.current);
      remember(code);
      if (liveTimer.current) clearTimeout(liveTimer.current);
      liveTimer.current = setTimeout(() => setLiveCode(code), 300);
    },
    [pattern, remember],
  );
  useEffect(
    () => () => {
      if (liveTimer.current) clearTimeout(liveTimer.current);
    },
    [],
  );
  // Own audio: while the editor still holds the untouched starter, it follows the tempo, key and feel the learner
  // sets (the tapped tempo goes into setcpm); once they edit it, it is theirs.
  const ownStarter = useRef<string | null>(
    !pattern && !recovery && (!latest || needsReview(latest)) ? seed.code : null,
  );
  /** Puts code in the editor (a hum draft, an opened version, the chart written in, a reviewed import). */
  const putCode = (code: string) => {
    // A replacement draft must sound at its written pitch. Resolve the
    // confirmation first so a cancelled restore leaves the preview alone.
    if (!pattern && transport) {
      transport.pause();
      transport.setDraftShift?.(0);
    }
    if (liveTimer.current) clearTimeout(liveTimer.current);
    live.current = code;
    if (!pattern) setDirty(code !== savedCode.current);
    remember(code);
    setLiveCode(code);
    setSeed((x) => ({ code, n: x.n + 1 }));
    void transport?.setMineCode(code);
  };
  const editorId = `tr${id.replace(/[^a-z0-9]/gi, "").slice(-10)}`;
  // Chart changes are ordinary, undoable editor edits. Keep the chart in step
  // immediately even when a learner types several chords in quick succession.
  const writeChart = (code: string) => {
    if (!applyToEditor(editorId, code)) return putCode(code);
    if (liveTimer.current) clearTimeout(liveTimer.current);
    setLiveCode(code);
  };
  const putCodeRef = useRef(putCode);
  putCodeRef.current = project.study ? writeChart : putCode;
  const onEvaluated = useCallback(
    (o: EvalOutcome) => {
      if (!o.ok) return;
      lastRunOk.current = o.code;
      void transport?.setMineCode(o.code);
    },
    [transport],
  );
  // Before anything plays "mine", the transport hears the code as it is now.
  const syncMine = () => transport?.setMineCode(live.current);

  const savingDraft = useRef(false);
  const mounted = useRef(true);
  const dismissSaveToast = (projectId: string) => {
    const key = `transcription-save:${projectId}`;
    const { items, dismiss } = useToasts.getState();
    for (const item of items) {
      if (item.replaceKey === key) dismiss(item.id);
    }
  };
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      dismissSaveToast(id);
    };
  }, [id]);
  const saveDraftVersion = async (): Promise<number | null> => {
    if (savingDraft.current || addVersion.isPending || reviewing) return null;
    const notice = `transcription-save:${id}`;
    if (transport?.state.draftShift) {
      toast.replace(notice, "info", "Pitch preview is on. Apply it to the draft or reset it before saving.");
      return null;
    }
    const code = live.current;
    savingDraft.current = true;
    if (base && !pattern) {
      const prior = submitted.current?.token === base.token ? submitted.current.codes : [];
      submitted.current = { token: base.token, codes: [...prior, code] };
      remember(code);
    }
    try {
      const r = await addVersion.mutateAsync({
        params: { id },
        body: {
          sessionId: currentSessionId(),
          code,
          result: null,
          ranOk: lastRunOk.current === code,
          machineDraft: draftCode.current === code,
        },
      });
      if (deleted.current || !mounted.current) return null;
      setSavedVersion(r.currentVersion);
      savedCode.current = code;
      ownStarter.current = null;
      setDirty(live.current !== code);
      toast.replace(
        notice,
        "success",
        `Saved v${r.currentVersion}`,
        live.current !== code ? "You have newer edits to save." : undefined,
      );
      return live.current === code ? r.currentVersion : null;
    } catch (e) {
      if (!deleted.current && mounted.current)
        toast.replace(
          notice,
          "error",
          "Couldn't save the version",
          e instanceof Error ? e.message : undefined,
        );
      return null;
    } finally {
      savingDraft.current = false;
    }
  };
  const saveVersion = async () => (await saveDraftVersion()) !== null;

  // --- the tutor's subject: this project (code only; never the audio) -------------------------------
  const thread = useMemo(() => ({ subjectKind: "transcription" as const, subjectId: id }), [id]);
  useEffect(() => {
    setSubject({
      thread,
      title: project.title,
      tutorOpen: true,
      code: live.current,
      key: project.key,
      ...(pattern ? { ladderLevel: level } : {}),
      passed: project.status === "done",
      transcriptionReviewCode: latest && !needsReview(latest) ? latest.code : null,
      ...(latest ? { transcriptionVersion: latest.version } : {}),
    });
    return () => clearSubject(thread);
  }, [thread]);
  useEffect(() => {
    patchSubject(thread, {
      title: project.title,
      passed: project.status === "done",
      transcriptionReviewCode: latest && !needsReview(latest) ? latest.code : null,
      editor: reviewing ? null : { slug: editorId, meter: project.meter ?? "4/4" },
      ...(latest ? { transcriptionVersion: latest.version } : {}),
    });
  }, [
    thread,
    project.title,
    project.status,
    latest?.code,
    latest?.version,
    latest?.reviewBeforeRun,
    !!reviewing,
    project.meter,
  ]);
  useEffect(() => {
    if (!pattern) patchSubject(thread, { key: project.key });
  }, [thread, pattern, project.key?.tonic, project.key?.mode]);
  const onModel = useSubjectHarmony(thread);
  const hiddenReview = useReviewBlock(thread);
  const requestReview = () => {
    const r = askTranscriptionReview({
      projectId: id,
      title: project.title,
      code: latest?.code ?? live.current,
      ...(latest ? { version: latest.version } : {}),
    });
    if (!r.ok) openTutor();
  };
  // Surface only the location from the saved check, without
  // resubmitting the score or revealing the expected notes on return.
  const [revisit] = useState(() => project.relisten);
  const [lastResult, setLastResult] = useState<LadderSubmitResult | null>(null);
  useEffect(() => {
    const matching = lastResult && lastResult.version === latest?.version && liveCode === latest.code;
    patchSubject(thread, { lastResult: matching ? lastResult.result : null, code: liveCode });
  }, [lastResult, thread, liveCode, latest?.version, latest?.code]);
  // --- a standard (L8): the form map, the stage and the section worked now -----------------------------
  // Where the bars sit in source seconds: the map is kept as the project's `section` regions (a backup exports it).
  const patternClock: BarClock | null =
    pattern && grid ? { firstBarS: songPickup ? grid.barSec : 0, barSec: grid.barSec } : null;
  const std = useStandard({
    project,
    given: songGiven ?? FALLBACK_GIVEN,
    listed: standard ? listedSong : null,
    clock: standard ? patternClock : null,
    code: liveCode,
    formLetters: standard ? (project.given?.form ?? null) : null,
    getCode: () => live.current,
    setCode: (code) => putCodeRef.current(code),
    onResult: setLastResult,
  });
  const stdView = standard ? std.view : null;
  const ownClock: BarClock | null =
    !pattern && grid ? { firstBarS: grid.downbeatS, barSec: grid.barSec } : null;
  const ownDuration = load.kind === "ready" && load.buffer ? load.buffer.duration : 0;
  const ownBars = ownClock && ownDuration > 0 ? barsInRecording(ownDuration, ownClock) : 0;
  const putSettings = useTranscriptionSettings();
  const draftBars = project.settings?.draftBars;
  const maxFullBars = MAX_PIECE_BARS - Number(!!ownPickup);
  const ownSpan = Math.min(maxFullBars, recordingSpan(ownBars, draftBars)) + Number(!!ownPickup);
  const waitingForSpan = !!ownClock && !draftBars && !ownBars;
  const copy = useMemo(() => {
    const source = variationOf(project, songGiven);
    if (!source || pattern) return source;
    if (waitingForSpan || putSettings.isPending) return null;
    return { ...source, pickup: ownPickup?.spec ?? null, bars: pieceSpan(source.body.code, ownSpan) };
  }, [project, songGiven, pattern, ownSpan, ownPickup, waitingForSpan, putSettings.isPending]);
  const returns = useMemo(
    () => (standard && copy ? variationReturns(copy.body.code, std.known) : []),
    [standard, copy, std.known],
  );
  const [splitAt, setSplitAt] = useState(-1);
  const choice = returns.find((part) => part.index === splitAt);
  const variation = copy && choice ? varyReturn(copy, choice) : copy;
  // The song's key plan (contracts §6.8), when it changes key: a ribbon over the timeline, and each section's
  // chart read in the key in force there. `given.keyPlan` is requested of the server (apiNotes); read when present.
  const keyPlan =
    (project.given as { keyPlan?: readonly KeyPlanEntry[] | null } | undefined)?.keyPlan ??
    (rememberedItem(project.id)?.given as { keyPlan?: readonly KeyPlanEntry[] | null } | undefined)
      ?.keyPlan ??
    null;
  const keySpans = useMemo(
    () =>
      songGiven ? keySpansOf(keyPlan, songGiven.key, songGiven.bars, songGiven.pickupBeats !== null) : [],
    [keyPlan, songGiven],
  );

  useEffect(
    () =>
      registerTutorHost({
        thread,
        // Bars count from the first full bar (c4): after a song's pickup, bar n is cycle n.
        showBars: (from, to) => {
          if (!grid || !transport) return;
          const next = clampBarLoop(
            grid,
            cycleOfBar(from, songPickup),
            Math.max(1, to - from + 1),
            transport.state.durationS,
          );
          if (next) transport.setLoop(next);
        },
      }),
    [thread, transport, grid?.barSec, grid?.downbeatS, songPickup],
  );

  // --- source view ------------------------------------------------------------------------------------
  const [zoomAt, setZoomAt] = useState(0);
  const [spectrogramOn, setSpectrogram] = useState(false);
  const tooLongForSpectrogram =
    load.kind === "ready" && load.buffer !== null && load.buffer.duration > SPECTROGRAM_MAX_SEC;
  const spectrogram = spectrogramOn && !tooLongForSpectrogram;
  // Form edits and named loops write the same list. Each queued edit must include
  // the latest labels, even if an earlier save has just refetched the project.
  const [regionDraft, setRegionDraft] = useState<typeof project.regions | null>(null);
  const regions = regionDraft ?? project.regions;
  const sections: Section[] = regions
    .filter((r) => r.kind === "section")
    .map((r) => ({ id: r.id, label: r.label, startS: r.startS, endS: r.endS }));
  const saveRegions = async (next: typeof project.regions) => {
    setRegionDraft(next);
    try {
      await patch.mutateAsync({ params: { id }, body: { regions: next } });
    } catch (e) {
      toast.error("Couldn't save the sections", e instanceof Error ? e.message : undefined);
    } finally {
      setRegionDraft((current) => (current === next ? null : current));
    }
  };

  // Own audio (L7): the recording's form on a strip under the waveform, kept as the project's sections.
  const ownMap = useMemo(
    () =>
      ownClock && ownBars > 0
        ? (formMapOfRegions(regions, ownClock, ownBars) ?? emptyFormMap(ownBars))
        : null,
    [regions, ownClock?.firstBarS, ownClock?.barSec, ownBars],
  );
  const saveOwnMap = (m: FormMap) => {
    if (!ownClock) return;
    void saveRegions(withFormRegions(regions, m, ownClock));
  };
  const ownMapped = ownMap !== null && (ownMap.cuts.length > 1 || Boolean(ownMap.labels[0]));
  const [formCursor, setFormCursor] = useState(1);

  const [pendingA, setPendingA] = useState<number | null>(null);
  const [loopNotice, setLoopNotice] = useState<string | null>(null);
  useEffect(() => {
    if (state?.playing) setLoopNotice(null);
  }, [state?.playing]);

  // --- tap tempo ----------------------------------------------------------------------------------------
  const [taps, setTapsState] = useState<number[]>([]);
  const tapsRef = useRef<number[]>([]);
  const setTaps = (next: number[]) => {
    tapsRef.current = next;
    setTapsState(next);
  };
  const applyGrid = (
    p: {
      bpm?: number;
      downbeatS?: number;
      meter?: MeterId;
      countGrouping?: number[] | null;
      key?: KeySpec | null;
    },
    onSuccess?: () => void,
  ) => {
    if ((p.meter !== undefined || p.countGrouping !== undefined) && transport?.state.beatPreview)
      transport.finishReading?.();
    const resetFeel = p.meter !== undefined && !swingMeter(p.meter);
    // Per-call mutate callbacks may be dropped when another field changes
    // mid-save. Every count change must still clear incompatible swing.
    void patch
      .mutateAsync({
        params: { id },
        body: { ...p, ...(resetFeel ? { swing: null } : {}) },
      })
      .then(
        () => {
          if (resetFeel) {
            setSwingState(false);
            setSwing16State(false);
            setTripletsState(false);
            writeSwing(id, false);
            writeTriplets(id, false);
          }
          onSuccess?.();
        },
        (e) => toast.error("Couldn't save the grid", e instanceof Error ? e.message : undefined),
      );
  };
  const tap = () => {
    if (!transport?.state.playing) {
      setTaps([]);
      transport?.setSide("source");
      void transport?.play();
      toast.info(
        "Tap T on eight beats",
        project.downbeatS === null ? "Start on the first beat of a bar." : "Bar 1 stays where you marked it.",
      );
      return;
    }
    const next = addTap(tapsRef.current, timeNow());
    setTaps(next);
    if (next.length === TAPS_KEPT) {
      const estimate = tappedGrid(next, project.downbeatS);
      setTaps([]);
      if (estimate)
        applyGrid(estimate, () =>
          toast.success(`Bars set · ${estimate.bpm} BPM`, "Listen for drift at a later bar."),
        );
      else toast.info("Try a steadier pulse", "Tap once per beat between 30 and 300 BPM.");
    }
  };

  // --- hum it -------------------------------------------------------------------------------------------
  const [humOpen, setHumOpen] = useState(false);
  const humTarget: HumTarget =
    pattern && (level === 2 || level === 3 || (songLevel === 6 && focus.stage === "bass"))
      ? "bass"
      : "melody";
  const firstLoop =
    !pattern && grid && state?.loop && onBarLines(state.loop, grid) ? barsOfLoop(state.loop, grid) : null;
  const humPlan = {
    key: project.key ?? given.key ?? { tonic: "C", mode: "major" },
    bpm: project.bpm ?? (pattern ? given.bpm : 90),
    meter: (project.meter ?? "4/4") as MeterId,
    bars: songGiven
      ? (project.stimulus?.bars ?? songGiven.bars)
      : pattern
        ? given.bars
        : firstLoop?.fromBar === 0
          ? Math.min(4, firstLoop.bars)
          : 4,
    target: humTarget,
    rate: state?.rate ?? 1,
    semitones: state?.semitones ?? 0,
    ...(!pattern ? { recording: { rate: state?.rate ?? 1, keyOpen: !project.key } } : {}),
  };

  // --- own audio's feel; a song's phrases, lines and choruses; listening to one layer -----------------
  // The own-audio feel is kept with the project on the server (`settings.swing`, PATCH { swing }).
  const [swing, setSwingState] = useState(
    () => !pattern && swingMeter(project.meter) && projectSwing(project),
  );
  // Wave 7: swung 16ths (`settings.swing.subdivision` 16), the funk and neo-soul feel of R1.L02.
  const [swing16, setSwing16State] = useState(
    () => !pattern && swingMeter(project.meter) && projectSwing16(project),
  );
  const setSwing = (on: boolean, sixteenths = false) => {
    const v = on && swingMeter(project.meter);
    setSwingState(v);
    setSwing16State(v && sixteenths);
    writeSwing(id, v);
    patch.mutate(
      { params: { id }, body: { swing: v ? (sixteenths ? SWUNG_SIXTEENTHS : SWUNG_EIGHTHS) : null } },
      { onError: (e) => toast.error("Couldn't save the feel", e.message) },
    );
  };
  // Wave 7: the two-bar clave grid over the bars (K cycles son 3-2, son 2-3, rumba 3-2, rumba 2-3, off).
  const [clave, setClave] = useState<ClaveSpec | null>(null);
  // Wave 6: triplets on the grid (a third feel), and a compound meter's beat in three whatever the feel.
  const [triplets, setTripletsState] = useState(
    () => !pattern && swingMeter(project.meter) && readTriplets(id),
  );
  const ownFeel: GridFeel = swing ? (swing16 ? "swing16" : "swing") : triplets ? "triplet" : "straight";
  const setFeel = (f: GridFeel) => {
    const t = f === "triplet" && swingMeter(project.meter);
    setTripletsState(t);
    writeTriplets(id, t);
    const want = f === "swing" || f === "swing16";
    if (want !== swing || (f === "swing16") !== swing16) setSwing(want, f === "swing16");
  };
  // A pattern source's feel is given (a song's swing) or read from what its rhythm section plays (triplets).
  const sourceFeel: GridFeel = useMemo(() => {
    if (!pattern) return "straight";
    if (songGiven?.swing) return "swing";
    const onsets = (project.stimulus?.events ?? []).map((e) => R.toNum(e.onset));
    const f = feelOfOnsets(onsets, project.meter);
    return f === "triplet" ? "triplet" : "straight";
  }, [pattern, songGiven?.swing, project.stimulus, project.meter]);
  const grouping = project.settings?.countGrouping;
  const counted = useMemo(() => countedMeter(project.meter ?? "4/4", grouping), [project.meter, grouping]);
  const unitsPerBar = counted.unitsPerBar;
  useEffect(() => {
    if (pattern || recording || ownStarter.current === null) return;
    if (live.current !== ownStarter.current) {
      ownStarter.current = null;
      return;
    }
    const next = ownAudioStarter(project, swing ? (swing16 ? 16 : 8) : null);
    if (next === live.current) return;
    ownStarter.current = next;
    savedCode.current = next;
    putCode(next);
  }, [project.bpm, project.key?.tonic, project.key?.mode, project.meter, swing, swing16]);
  /** The code stage worked now: L6's (the song panel reports it) or the standard's. */
  const workStage = standard ? (std.codeStage ?? null) : focus.stage;
  /**
   * The spans the digit keys loop: a song's phrases (L5) or 4-bar lines (L6), a standard's sections once its form
   * is mapped (4-bar lines before), a generated item's bars.
   */
  const spans: [number, number][] = songGiven
    ? stdView?.formDone
      ? stdView.sections.map((x) => [x.from, x.to] as [number, number])
      : songLevel === 5
        ? songGiven.phrases
        : lineSpans(songGiven.bars)
    : pattern
      ? Array.from({ length: given.bars }, (_, b) => [b + 1, b + 1] as [number, number])
      : [];
  const loopForSpan = (span: readonly [number, number]) => {
    if (!grid) return null;
    const l = spanLoop(span, songPickup, songLevel === 5 || workStage === "melody");
    return loopOfBars(grid, l.fromBar, l.bars);
  };
  const loopSpan = (span: readonly [number, number]) => {
    const loop = loopForSpan(span);
    if (loop) transport?.setLoop(loop);
  };
  const activePhrase =
    songGiven && state?.loop ? spans.findIndex((span) => sameLoop(loopForSpan(span), state.loop)) + 1 : 0;
  /** The span the loop (or the playhead) is in, as an index into `spans`. */
  const spanNow = (): number => {
    if (!grid || spans.length === 0) return -1;
    const s0 = transport?.state.loop ? transport.state.loop.startS + grid.barSec / 2 : timeNow();
    const cycle = Math.floor(barAt(grid, s0));
    // With a pickup each phrase's loop starts a bar early: the loop's second bar names it.
    const lead = songPickup && transport?.state.loop ? 1 : 0;
    const bar = songPickup ? cycle + lead : cycle + 1;
    return spanAt(spans, bar);
  };
  const realism = project.realism ?? 0;
  const canListen = (songLevel === 6 || standard) && listenAllowed(realism);
  const [listen, setListen] = useState<ListenMode>("full");
  // Hear a line in the full arrangement before isolating it. A missed line
  // opens a private listening aid for that line, without showing any notes.
  const workSpan = standard ? (stdView?.span ?? null) : focus.span;
  const workMarks = standard ? (stdView?.barMarks ?? null) : focus.marks;
  const line = workStage === "melody" ? workSpan?.join("-") : null;
  const [soloFor, setSoloFor] = useState<string | null>(null);
  useEffect(() => {
    if (line && workMarks && [...workMarks.values()].includes("issue")) setSoloFor(line);
  }, [line, workMarks]);
  const solo =
    canListen && line && line === soloFor && listenMutes("melody", state?.sourceTracks ?? []).length > 0;
  useEffect(() => {
    if (listen === "melody" && !solo) setListen("full");
  }, [listen, solo]);
  const comparingStudy = reviewingBar?.scope === "passage";
  const chooseLayer = (mode: ListenMode) => {
    if (comparingStudy) barReview?.finish("passage");
    if (transport?.state.side === "mine") transport.setSide("source");
    setListen(mode);
  };
  useEffect(() => {
    // Hear each study in context first. The learner can isolate a layer
    // when needed, just as on a personal recording.
    if ((songLevel === 6 || standard) && workStage)
      setListen(project.study ? "full" : stageListenMode(workStage));
  }, [songLevel, standard, workStage, !!project.study]);
  useEffect(() => {
    if (!transport) return;
    transport.setSourceMutes(
      canListen && !comparingStudy ? listenMutes(listen, transport.state.sourceTracks ?? []) : [],
    );
  }, [transport, listen, canListen, comparingStudy]);
  // A standard is written section by section in consts: a hummed line has no one line to land in.
  const humAllowed = !(pattern && (level === 1 || standard));

  // --- keys -------------------------------------------------------------------------------------------
  const act = (a: TranscribeAction, n?: number) => {
    if (!transport) return;
    const state = transport.state;
    const dur = state.durationS;
    switch (a) {
      case "play":
        if (state.reading) return transport.finishReading?.();
        if (!state.playing && state.side !== "source") void syncMine();
        void transport.toggle();
        return;
      case "setA":
      case "setB": {
        const t = timeNow();
        // With no loop yet, [ marks A and ] closes the loop there; with a loop, each moves its own end.
        if (a === "setA" && !state.loop) {
          setPendingA(t);
          setLoopNotice(null);
          return;
        }
        const l =
          a === "setB" && pendingA !== null
            ? loopOf(pendingA, t, dur)
            : setLoopPoint(state.loop, a === "setA" ? "A" : "B", t, dur, grid);
        setPendingA(null);
        if (l) {
          setLoopNotice(null);
          transport.setLoop(l);
        } else {
          setLoopNotice(
            a === "setB" && pendingA !== null
              ? "Play or move the playhead past A before pressing ], or press L to loop one bar."
              : "Play or move the playhead before setting a loop edge, or press L to loop one bar.",
          );
        }
        return;
      }
      case "loop":
        setPendingA(null);
        setLoopNotice(null);
        transport.setLoop(state.loop ? null : defaultLoop());
        return;
      case "rateDown":
      case "rateUp":
        transport.setRate(stepRate(state.rate, a === "rateUp" ? 1 : -1));
        return;
      case "semiDown":
      case "semiUp":
        transport.setSemitones(stepSemitones(state.semitones, a === "semiUp" ? 1 : -1));
        return;
      case "centsDown":
      case "centsUp":
        if (state.cents !== null) transport.setCents(stepCents(state.cents, a === "centsUp" ? 1 : -1));
        return;
      case "abToggle":
        void syncMine()?.then(() => transport.setSide(transport.state.side === "source" ? "mine" : "source"));
        return;
      case "overlay":
        void syncMine()?.then(() => transport.setSide(transport.state.side === "both" ? "source" : "both"));
        return;
      case "tap":
        tap();
        return;
      case "prevBar":
      case "nextBar":
        if (state.loop) transport.setLoop(shiftLoop(state.loop, grid, a === "nextBar" ? 1 : -1, dur));
        else if (grid && transport.canSeek)
          transport.seek(stepBar(grid, timeNow(), a === "nextBar" ? 1 : -1, dur));
        return;
      case "zoomIn":
      case "zoomOut":
        setZoomAt((z) => Math.max(0, Math.min(ZOOMS.length - 1, z + (a === "zoomIn" ? 1 : -1))));
        return;
      case "spectrogram":
        setSpectrogram((s) => !s);
        return;
      case "loopLine": {
        const span = spans[(n ?? 1) - 1];
        if (span) loopSpan(span);
        return;
      }
      case "prevLine":
      case "nextLine": {
        const at = spanNow();
        const to = Math.max(0, Math.min(spans.length - 1, at < 0 ? 0 : at + (a === "nextLine" ? 1 : -1)));
        const span = spans[to];
        if (span) loopSpan(span);
        return;
      }
      case "loopChorus": {
        if (!songGiven || !grid) return;
        const chorus =
          songLevel === 6
            ? (chorusSpans(songGiven.bars)[
                Math.max(
                  0,
                  chorusSpans(songGiven.bars).findIndex((c) => {
                    const bar = cycleAt(grid, timeNow()) + (songPickup ? 0 : 1);
                    return bar >= c[0] && bar <= c[1];
                  }),
                )
              ] ?? [1, songGiven.bars])
            : ([1, songGiven.bars] as [number, number]);
        const l = spanLoop(chorus, songPickup, songLevel === 5);
        const want = loopOfBars(grid, l.fromBar, l.bars);
        const same =
          state.loop !== null &&
          Math.abs(state.loop.startS - want.startS) < 1e-3 &&
          Math.abs(state.loop.endS - want.endS) < 1e-3;
        transport.setLoop(same ? null : want);
        return;
      }
      case "listenBass":
      case "listenNoMelody": {
        const mode: ListenMode = a === "listenBass" ? "bass" : "no-melody";
        chooseLayer(!comparingStudy && listen === mode ? "full" : mode);
        return;
      }
      case "downbeatEarlier":
      case "downbeatLater": {
        if (!grid || project.downbeatS === null) return;
        const next = nudgeDownbeat(
          project.downbeatS,
          beatSecOfGrid(grid, project.meter as MeterId),
          a === "downbeatLater" ? 1 : -1,
        );
        if (next !== null && next < dur && !patch.isPending) applyGrid({ downbeatS: next });
        return;
      }
      case "swing":
        setFeel(swing && !swing16 ? "straight" : "swing");
        return;
      case "swing16":
        setFeel(swing16 ? "straight" : "swing16");
        return;
      case "clave":
        setClave((c) => nextClave(c));
        return;
      case "formCut": {
        // A section starts at the bar the playhead is in (the loop's first bar while a loop plays).
        const bar = barNow();
        if (bar === null || bar < 1) return;
        if (stdView && !stdView.formDone) {
          stdView.setMap(toggleCut(stdView.map, bar));
          setFormCursor(bar);
        } else if (!pattern && ownMap && ownClock) {
          saveOwnMap(toggleCut(ownMap, bar));
          setFormCursor(bar);
        }
        return;
      }
      case "formFocus":
        root.current?.querySelector<HTMLElement>('[data-testid="form-strip"]')?.focus();
        return;
    }
  };
  /** The 1-based bar at the playhead (0: a song's pickup bar), `null` without a bar grid. */
  const barNow = (): number | null => {
    if (!grid || !transport) return null;
    const cycle = cycleAt(grid, transport.state.loop?.startS ?? timeNow());
    return pattern ? (songPickup ? cycle : cycle + 1) : cycle + 1;
  };
  const defaultLoop = (): Loop | null => {
    if (!transport) return null;
    if (grid) {
      const bar = Math.max(0, cycleAt(grid, timeNow()));
      return clampBarLoop(grid, bar, 1, transport.state.durationS);
    }
    return setLoopPoint(null, "A", timeNow(), transport.state.durationS, null);
  };
  const OWN_AUDIO_ONLY: readonly TranscribeAction[] = [
    "centsDown",
    "centsUp",
    "tap",
    "zoomIn",
    "zoomOut",
    "spectrogram",
    "downbeatEarlier",
    "downbeatLater",
    "swing",
    "swing16",
  ];
  const enabled = (a: TranscribeAction) => {
    if (!transport) return false;
    if (a === "formCut") return stdView ? !stdView.formDone : !pattern && grid !== null && ownMap !== null;
    if (a === "formFocus") return stdView !== null || (!pattern && ownMap !== null);
    if (a === "spectrogram" && tooLongForSpectrogram) return false;
    if (pattern && OWN_AUDIO_ONLY.includes(a)) return false;
    if (pattern && (a === "prevBar" || a === "nextBar")) return transport.state.loop !== null;
    if (a === "loopLine" || a === "prevLine" || a === "nextLine") return spans.length > 0 && grid !== null;
    if (a === "loopChorus") return songGiven !== null;
    if (a === "listenBass" || a === "listenNoMelody") return canListen;
    if (a === "downbeatEarlier" || a === "downbeatLater") return grid !== null && project.downbeatS !== null;
    if (a === "swing" || a === "swing16") return swingMeter(project.meter);
    if (a === "clave") return grid !== null || pattern;
    return true;
  };
  useHotkeys(transcribeBindings(act, enabled));
  useHotkeys(
    pattern
      ? []
      : [
          {
            id: "transcribe:save",
            keys: "Mod+S",
            // A temporary listening control can disappear with focus still on it.
            // Keep Save available in that gap without taking keys from a dialog or tutor.
            scope: "global",
            when: ({ chain }) =>
              chain.includes("transcription") ||
              (document.activeElement === document.body &&
                !!root.current?.isConnected &&
                !root.current.closest("[inert]") &&
                !document.querySelector('[aria-modal="true"], dialog[open]')),
            group: "Transcribe",
            description: "Save a version of your code",
            allowInInput: true,
            run: () => void saveVersion(),
          },
        ],
  );

  // Keys act from the first moment: focus the page (not a control) once it is up — unless the learner already
  // put focus on a control of the page around it (the gym's "Finish the gym session" in a session): a late audio
  // load must not move it away (gate: Enter on the focused Finish button did nothing under load).
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (load.kind !== "ready") return;
    const active = document.activeElement as HTMLElement | null;
    if (root.current?.contains(active)) return;
    const elsewhere = active !== null && active !== document.body && active.closest("main") !== null;
    if (!elsewhere) root.current?.focus();
  }, [load.kind]);

  // Own audio: the recording goes with the project unless another project uses it (as Settings › Data does);
  // one native confirm names both (contracts §11.6).
  const all = useTranscriptions();
  const sharedWith = pattern
    ? 0
    : (all.data?.items ?? []).filter(
        (t) => t.id !== id && t.audioId !== null && t.audioId === project.audioId,
      ).length;
  const remove = async () => {
    let sharedNow = sharedWith;
    let canDeleteAudio = false;
    if (!pattern && project.audioId) {
      const fresh = await all.refetch();
      if (fresh.isSuccess && fresh.data) {
        sharedNow = fresh.data.items.filter(
          (t) => t.id !== id && t.audioId !== null && t.audioId === project.audioId,
        ).length;
        canDeleteAudio = sharedNow === 0;
      } else {
        // Never risk deleting a potentially shared recording if the list could not be verified.
        sharedNow = 1;
        canDeleteAudio = false;
      }
    }
    const versions = `${project.versions.length} version${project.versions.length === 1 ? "" : "s"}`;
    const question = pattern
      ? `Delete the transcription “${project.title}” and its ${versions}? This cannot be undone.`
      : sharedNow > 0
        ? `Delete the transcription “${project.title}” and its ${versions}? The recording stays, because another project uses it. This cannot be undone.`
        : `Delete the transcription “${project.title}”, its ${versions} and its recording? This cannot be undone; a backup you exported earlier still has it.`;
    try {
      const r = await del.mutateAsync({
        target: id,
        question: linkedGoal
          ? `${question} Your goal keeps its steps and any Studio copy, and loses the recording link.`
          : question,
        input: { params: { id } },
      });
      if (!r) return;
      deleted.current = true;
      dismissSaveToast(id);
      clearPatternDraft(id);
      clearReadings(id);
      if (canDeleteAudio && project.audioId) {
        try {
          await api().destructive("audio.delete", project.audioId, { params: { id: project.audioId } });
        } catch (e) {
          toast.error(
            "The recording was kept",
            e instanceof Error ? `The project is deleted; its audio file stays: ${e.message}` : undefined,
          );
        }
      }
      void navigate({ to: "/transcribe" });
    } catch (e) {
      toast.error("Couldn't delete it", e instanceof Error ? e.message : undefined);
    }
  };

  const lessonCtx = {
    key: pattern && level === 1 ? null : (project.key ?? given.key),
    meter: (project.meter ?? "4/4") as MeterId,
    defaultBpm: project.bpm ?? (pattern ? given.bpm : 90),
    loopBars: songLevel || standard ? (project.stimulus?.bars ?? given.bars) : pattern ? given.bars : ownSpan,
  };
  const lint = {
    ...studioLint(
      pattern || recording ? new Set([...unlocked, meterTool(lessonCtx.meter)]) : unlocked,
      lessonCtx.meter,
      lessonCtx.key,
    ),
    transcription: pattern || !!recording,
  };
  const codeBpm = useMemo(
    () => (pattern ? null : tempoOfCode(liveCode, lessonCtx.meter)),
    [pattern, liveCode, lessonCtx.meter],
  );
  const sub = [
    project.study
      ? `Original study · ${project.study.style}`
      : recording
        ? "Oak recording · By ear"
        : SOURCE_LABEL[project.sourceKind],
    // The ladder level and its sound in words, as the ladder card says them (never "L3 · R1").
    pattern
      ? `Level ${level} · ${realismWords(level, project.realism ?? 0, project.stimulus?.performance?.swung)}`
      : null,
    project.key && !(pattern && level === 1) ? formatKey(project.key) : null,
    project.bpm ? `${Math.round(project.bpm * 10) / 10} BPM` : null,
    project.meter,
    (songGiven?.swing ?? swing) ? (swing16 && !pattern ? "Swing 16ths" : "Swing 8ths") : null,
    !pattern && ownFeel === "triplet" ? "Triplets" : null,
  ].filter(Boolean);
  const timelineBars = project.stimulus?.bars ?? given.bars;
  const loopHint = songGiven ? (
    <>
      <Kbd>1</Kbd>–<Kbd>{Math.min(9, spans.length)}</Kbd> loop a{" "}
      {songLevel === 5 ? "phrase" : stdView?.formDone ? "section" : "line"} · <Kbd>PageUp</Kbd>{" "}
      <Kbd>PageDown</Kbd> the one before or after · <Kbd>C</Kbd>{" "}
      {songLevel === 6 ? "the chorus" : "the whole song"}
    </>
  ) : null;
  // A loop the learner turned on follows the next exercise. Keep manual loops
  // on a retry, an initial visit or a reload, and never switch looping on here.
  const target = standard
    ? stdView?.stage === "form"
      ? "form"
      : workSpan && `${workStage}:${workSpan.join("-")}`
    : workSpan
      ? `${workStage}:${workSpan.join("-")}`
      : workStage;
  const previousTask = useRef<string | null>(null);
  useEffect(() => {
    const changed = previousTask.current && previousTask.current !== target;
    previousTask.current = target;
    if (!changed || !workSpan || !transport?.state.loop) return;
    const loop = loopForSpan(workSpan);
    if (loop && !sameLoop(transport.state.loop, loop)) transport.setLoop(loop);
  }, [target]);
  const current = workSpan ? spanLoop(workSpan, songPickup, songLevel === 5 || workStage === "melody") : null;
  const ribbon = keySpans.length > 1 ? keyRibbon(keySpans, state?.semitones ?? 0) : null;

  return (
    <div
      ref={root}
      tabIndex={-1}
      {...keyScope("transcription")}
      className="@container relative mx-auto flex w-full max-w-[96rem] flex-col gap-2.5 px-6 py-3 outline-none"
      data-testid="transcribe-project"
    >
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2">
        {inSession ? null : (
          <Link
            to="/transcribe"
            className="inline-flex items-center gap-1 rounded-control text-sm text-text-2 hover:text-text"
          >
            <ChevronLeft aria-hidden className="size-4" /> Transcribe
          </Link>
        )}
        <h1 className="min-w-0 truncate text-h2" data-testid="project-title">
          {project.title}
        </h1>
        <span className="flex flex-wrap gap-1">
          {sub.map((s) => (
            <Chip key={s as string}>{s}</Chip>
          ))}
        </span>
        <div className="ml-auto flex flex-wrap items-center gap-1.5">
          {humAllowed && !reviewing ? (
            <Button
              icon={<Mic aria-hidden className="size-4" />}
              onClick={() => {
                transport?.pause();
                setHumOpen(true);
              }}
              data-testid="hum-open"
            >
              Hum it
            </Button>
          ) : null}
          {pattern || reviewing ? null : (
            <>
              <span
                className={clsx("text-sm", dirty ? "text-text" : "text-text-3")}
                aria-live="polite"
                data-testid="version-state"
              >
                {state?.draftShift
                  ? "Pitch preview only"
                  : dirty
                    ? "Unsaved code"
                    : savedVersion && latest && !needsReview(latest)
                      ? `Saved v${savedVersion}`
                      : recording
                        ? "Blank editor"
                        : "Starter code"}
              </span>
              <Button
                icon={<Save aria-hidden className="size-4" />}
                loading={addVersion.isPending}
                onClick={() => void saveVersion()}
                data-testid="save-version"
              >
                Save version <Kbd>{formatKeys("Mod+S", IS_MAC)}</Kbd>
              </Button>
            </>
          )}
          {inSession ? null : (
            <Button
              variant="ghost"
              icon={<Trash2 aria-hidden className="size-4" />}
              loading={del.isPending}
              onClick={() => void remove()}
            >
              Delete
            </Button>
          )}
        </div>
      </header>
      {goal && (
        <ProjectAction
          goal={goal}
          place={place}
          saveBeforeFinish={dirty ? saveVersion : undefined}
          onShowCopy={variation && !dirty ? showCopy : undefined}
        />
      )}
      {pattern ? null : <p className="-mt-1 text-sm text-text-3">{PRIVACY_COPY}</p>}

      <Card
        className="flex flex-col gap-1.5 p-2.5"
        data-testid="source"
        data-engine={load.kind === "ready" ? (load.engine ?? "pattern") : undefined}
      >
        {project.study ? <p className="text-sm text-text-2">{project.study.listenFor}</p> : null}
        {load.kind === "loading" ? (
          <div className="flex flex-col gap-2" aria-busy="true">
            <Skeleton className="h-[84px] w-full" />
            <p className="text-sm text-text-2">{load.step}…</p>
          </div>
        ) : load.kind === "error" ? (
          <Callout
            tone="issue"
            title="The source didn't load"
            actions={
              <Button size="sm" onClick={() => setAttempt((n) => n + 1)}>
                Try again
              </Button>
            }
          >
            {load.message}
          </Callout>
        ) : state && transport ? (
          pattern ? (
            <>
              <BarTimeline
                transport={transport}
                state={state}
                bars={timelineBars}
                pickup={songPickup}
                marks={songLevel && songGiven ? timelineMarks(songLevel, songGiven) : []}
                swing={songGiven?.swing ?? false}
                unitsPerBar={unitsPerBar}
                meter={project.meter ?? "4/4"}
                feel={sourceFeel}
                clave={clave}
                keys={ribbon}
                barButtons={!standard}
                height={standard ? 72 : 84}
                current={current}
                {...(workMarks ? { barMarks: workMarks } : {})}
              />
              {stdView ? (
                <FormMapStrip
                  map={stdView.map}
                  onChange={stdView.formDone ? undefined : stdView.setMap}
                  pickup={songPickup}
                  marks={stdView.formMarks}
                  active={stdView.active}
                  cursor={formCursor}
                  onCursor={setFormCursor}
                  onSection={(x) => {
                    loopSpan([x.from, x.to]);
                    stdView.pick(x.index);
                  }}
                  label={
                    stdView.formDone
                      ? "The form: click a section to loop it"
                      : "The form: cut the tune into sections and name them"
                  }
                  hint={
                    stdView.formDone ? null : (
                      <>
                        <Kbd>X</Kbd> cuts a section at the bar now playing · <Kbd>⇧X</Kbd> go to the strip ·
                        click a bar line to cut
                      </>
                    )
                  }
                />
              ) : null}
              {ribbon ? (
                <p className="text-sm text-text-3" data-testid="key-plan-text">
                  The key is given: {keyPlanText(keySpans)}. Write each section in the key in force there.
                </p>
              ) : null}
              {songLevel === 6 || standard ? (
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm" data-testid="listen">
                  <SegmentedControl
                    label="Listen to (Shift+B bass only, Shift+M without melody)"
                    size="sm"
                    value={canListen && !comparingStudy ? listen : "full"}
                    options={LISTEN_MODES.filter((m) => m !== "melody" || solo).map((m) => ({
                      value: m,
                      label: LISTEN_LABEL[m],
                      disabled: !canListen && m !== "full",
                    }))}
                    onChange={chooseLayer}
                  />
                  <span className="text-text-3">
                    {solo
                      ? voice.quiet.quiet
                        ? "Try Melody only. Tap where each note starts. Can you follow those notes with Everything?"
                        : "Try Melody only. Tap where each note starts, then sing it with Everything."
                      : canListen
                        ? project.study && workStage === "bass"
                          ? voice.quiet.quiet
                            ? "Follow the lowest notes in the mix. Try Bass only to check them, then return to Everything."
                            : "Hum the low notes in the mix first. Try Bass only to check them, then return to Everything."
                          : "These choices change the source. Your code plays as written."
                        : `With this sound (${realismWords(level, realism, project.stimulus?.performance?.swung)}) the whole mix plays: hearing the part through it is the exercise.`}
                  </span>
                  {standard ? <span className="ml-auto text-text-3">{loopHint}</span> : null}
                </div>
              ) : null}
              {songGiven && !standard ? <p className="text-sm text-text-3">{loopHint}</p> : null}
            </>
          ) : load.buffer ? (
            <>
              <Waveform
                transport={transport}
                state={state}
                buffer={load.buffer}
                grid={grid}
                sections={sections}
                zoom={ZOOMS[zoomAt] ?? 0}
                spectrogram={spectrogram}
                theme={theme}
                unitsPerBar={unitsPerBar}
                swing={swing}
                meter={project.meter ?? "4/4"}
                grouping={counted.grouping}
                feel={ownFeel}
                clave={clave}
                checkBar={checking && check ? check.bar : null}
              />
              {ownMap && ownBars > 1 ? (
                <FormMapStrip
                  map={ownMap}
                  onChange={saveOwnMap}
                  cursor={formCursor}
                  onCursor={setFormCursor}
                  compact={ownBars > 48}
                  onSection={(x) => {
                    if (ownClock && grid)
                      transport.setLoop(clampBarLoop(grid, x.from - 1, x.bars, transport.state.durationS));
                  }}
                  label="Form: your recording's sections, bar by bar"
                  hint={
                    <>
                      <Kbd>X</Kbd> cuts a section at the bar now playing · click a bar line to cut · click a
                      section to loop it
                    </>
                  }
                />
              ) : null}
              <div className="flex flex-wrap items-center gap-1.5 text-sm">
                <Button
                  size="sm"
                  variant="ghost"
                  icon={<ZoomOut aria-hidden className="size-4" />}
                  disabled={zoomAt === 0}
                  onClick={() => setZoomAt((z) => Math.max(0, z - 1))}
                  aria-label="Zoom out"
                >
                  Out
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  icon={<ZoomIn aria-hidden className="size-4" />}
                  disabled={zoomAt === ZOOMS.length - 1}
                  onClick={() => setZoomAt((z) => Math.min(ZOOMS.length - 1, z + 1))}
                  aria-label="Zoom in"
                >
                  In
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  icon={<AudioLines aria-hidden className="size-4" />}
                  aria-pressed={spectrogram}
                  disabled={tooLongForSpectrogram}
                  aria-describedby={tooLongForSpectrogram ? "spectrogram-limit" : undefined}
                  onClick={() => setSpectrogram((s) => !s)}
                  data-testid="spectrogram"
                >
                  Spectrogram {spectrogram ? "on" : "off"} <Kbd>⇧S</Kbd>
                </Button>
                {tooLongForSpectrogram ? (
                  <span id="spectrogram-limit" className="text-text-3" data-testid="spectrogram-limit">
                    for recordings up to {SPECTROGRAM_MAX_SEC / 60} minutes
                  </span>
                ) : null}
                <span className="ml-auto text-text-3">
                  Drag to loop{grid ? " near the count · Alt-drag freely" : ""}
                  {state.loop ? " · Pull an edge to resize or the handle to move" : ""} · <Kbd>[</Kbd>{" "}
                  <Kbd>]</Kbd> set A and B · <Kbd>T</Kbd> tap the beat
                </span>
              </div>
              <RecordingCues
                project={project}
                grid={grid}
                state={state}
                busy={patch.isPending}
                check={check}
                checking={checking}
                onMark={() => applyGrid({ downbeatS: Math.max(0, timeNow()) })}
                onTempo={(bpm) => applyGrid({ bpm })}
                onListen={(loop, forCheck) => {
                  setAudition(forCheck ? { restore: state.loop } : null);
                  setPendingA(null);
                  setTaps([]);
                  void auditionRecording(transport, loop, 0, true);
                }}
                onPause={() => transport.pause()}
                onSeek={(t) => transport.seek(t)}
                onStop={(loop) => {
                  setAudition(null);
                  setPendingA(null);
                  void auditionRecording(transport, loop, grid?.downbeatS ?? 0, false);
                }}
                onRate={(rate) => transport.setRate(rate)}
              />
            </>
          ) : null
        ) : null}
      </Card>

      {state && transport ? (
        <TransportControls
          onPlay={() => act("play")}
          hasDraft={!!liveCode.trim()}
          onSide={(side) => void syncMine()?.then(() => transport.setSide(side))}
          state={state}
          grid={grid}
          pendingA={pendingA}
          loopNotice={loopNotice}
          onRate={(d) => transport.setRate(stepRate(transport.state.rate, d))}
          onSemitones={(d) => transport.setSemitones(stepSemitones(transport.state.semitones, d))}
          onCents={(d) => act(d > 0 ? "centsUp" : "centsDown")}
          onToggleLoop={() => act("loop")}
          onSetPoint={(w) => act(w === "A" ? "setA" : "setB")}
          setRate={(r) => transport.setRate(r)}
          setSemitones={(st) => transport.setSemitones(st)}
          setCents={(c) => transport.setCents(c)}
          pickup={songPickup}
        />
      ) : null}
      {transport && state && project.sourceKind === "own-audio" && !pattern && !reviewing && !checking && (
        <RecordingFocus
          key={`sound-${id}`}
          listening={listeningTools}
          editorId={editorId}
          untouchedStarter={!latest && !recording ? ownStarter.current : null}
          bars={ownSpan}
          buffer={load.kind === "ready" ? load.buffer : null}
          currentKey={project.key}
          feel={ownFeel}
          busy={patch.isPending}
          grouping={grouping}
          onUseCount={(meter, bpm, countGrouping) => {
            if (meter === project.meter) {
              applyGrid({ countGrouping });
            } else {
              setTaps([]);
              applyGrid({ meter, bpm, countGrouping });
            }
          }}
          onKeep={(loop) => {
            setPendingA(null);
            setTaps([]);
            return auditionRecording(transport, loop, loop.startS, true);
          }}
          transport={transport}
          state={state}
          grid={grid}
          meter={project.meter}
        />
      )}
      {transport && state && project.sourceKind === "own-audio" && !pattern && !reviewing && !checking && (
        <ReadingComparison
          key={id}
          project={project}
          transport={transport}
          state={state}
          grid={grid}
          current={liveCode}
          read={() => live.current}
          save={saveDraftVersion}
          busy={addVersion.isPending || del.isPending}
          write={(code) => applyToEditor(editorId, code)}
        />
      )}
      {transport && state && !pattern && !reviewing && (
        <PitchMatch
          onListen={() => listeningTools.remember("pitch")}
          transport={transport}
          state={state}
          currentKey={project.key}
          busy={patch.isPending}
          gridReady={!!grid}
          code={liveCode}
          read={() => live.current}
          write={writeChart}
          setKey={(key) => applyGrid({ key })}
        />
      )}
      {state && pattern && !state.realismApplied ? (
        <p className="-mt-1 text-sm text-text-3" data-testid="realism-note">
          This item plays clean and on the grid on this build; its arrangement is still the one with{" "}
          {realismWords(level, state.realism ?? 0, project.stimulus?.performance?.swung)}.
        </p>
      ) : null}

      <div
        className={clsx(
          "grid gap-3",
          // A standard's chart offers the seventh chords: its palette needs the wider column.
          standard
            ? "@min-[60rem]:grid-cols-[minmax(0,1fr)_23rem]"
            : recording
              ? "@min-[41rem]:grid-cols-[minmax(0,1fr)_18.5rem] @min-[48rem]:grid-cols-[minmax(0,1fr)_20rem]"
              : "@min-[60rem]:grid-cols-[minmax(0,1fr)_20rem]",
        )}
      >
        <div className="flex min-w-0 flex-col gap-2">
          {!pattern && !reviewing && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-text-2">
              <label className="flex items-center gap-2 font-medium">
                {ownPickup ? "Full bars" : "Draft length"}
                <select
                  className="rounded-control border border-border bg-surface px-2 py-1 text-text"
                  data-testid="draft-bars"
                  value={draftBars ? Math.min(draftBars, maxFullBars) : ""}
                  disabled={putSettings.isPending}
                  onChange={(event) => {
                    const value = event.target.value;
                    putSettings.mutate(
                      { params: { id }, body: { draftBars: value ? Number(value) : null } },
                      { onError: (e) => toast.error("Couldn’t save the draft length", e.message) },
                    );
                  }}
                >
                  <option value="">
                    {ownClock && !ownBars
                      ? load.kind === "error"
                        ? "Choose a length"
                        : "Reading recording…"
                      : ownBars > maxFullBars
                        ? `First ${maxFullBars} bars`
                        : ownBars
                          ? `Match recording · ${ownBars} ${ownBars === 1 ? "bar" : "bars"}`
                          : "Match recording · 4 bars for now"}
                  </option>
                  {Array.from({ length: maxFullBars }, (_, i) => (
                    <option key={i + 1} value={i + 1}>
                      {i + 1} {i === 0 ? "bar" : "bars"}
                    </option>
                  ))}
                </select>
              </label>
              {grid && grid.downbeatS > 0 && (
                <PickupChoice
                  grid={grid}
                  pickup={ownPickup}
                  meter={project.meter ?? "4/4"}
                  duration={ownDuration}
                  transport={transport}
                  disabled={putSettings.isPending}
                  onChange={(beats) => {
                    transport?.pause();
                    putSettings.mutate(
                      { params: { id }, body: { draftPickupBeats: beats } },
                      { onError: (e) => toast.error("Couldn’t save the pickup", e.message) },
                    );
                  }}
                />
              )}
              <span>
                {waitingForSpan && load.kind === "error"
                  ? "Choose a draft length above to copy your saved work to Studio without the recording."
                  : ownBars > maxFullBars
                    ? "The player can still compare the entire recording."
                    : "Affects the roll, staff and Studio copy. The recording loop stays put."}
              </span>
            </div>
          )}
          {!reviewing && project.bpm && codeBpm !== null && Math.abs(project.bpm - codeBpm) >= 0.05 ? (
            <div
              className="flex flex-wrap items-center gap-2 text-sm text-text-2"
              data-testid="tempo-mismatch"
            >
              <span>
                Your code sets {codeBpm} BPM. The recording grid uses {Math.round(project.bpm * 10) / 10} BPM.
              </span>
              <Button
                size="sm"
                onClick={() => {
                  if (!project.bpm || live.current !== liveCode) return;
                  const next = withTempo(live.current, project.bpm, lessonCtx.meter);
                  if (draftCode.current === live.current) draftCode.current = next;
                  putCode(next);
                }}
              >
                Match the tempo line
              </Button>
            </div>
          ) : null}
          {recording && !reviewing && transport && (
            <div className="@min-[41rem]:hidden">
              <Button
                size="sm"
                onClick={() => {
                  const controls = document.getElementById("by-ear-comparison");
                  const target =
                    controls?.querySelector<HTMLButtonElement>("[data-ear-check]") ??
                    controls?.querySelector<HTMLButtonElement>("[data-ear-open]");
                  target?.focus({ preventScroll: true });
                  target?.scrollIntoView({ block: "center" });
                }}
              >
                Go to By ear
              </Button>
            </div>
          )}
          {recording && !reviewing && !liveCode.trim() && (
            <p className="text-sm text-text-2">
              Try a <code>melody:</code> or <code>bass:</code> line. Each group in{" "}
              <code>note("&lt;[…] […]&gt;")</code> fills a bar. Your grid sets the tempo. Use{" "}
              <strong>By ear</strong> for an optional comparison.
            </p>
          )}
          {!pattern && !reviewing && dirty && (
            <div
              className="flex flex-wrap items-center justify-between gap-2 text-sm text-text-2"
              data-testid="recording-draft"
            >
              <span aria-live="polite">
                {copyState === "saved"
                  ? restored !== null
                    ? isDesktopApp()
                      ? "Draft restored in this window. Save a version to keep it."
                      : "Draft restored in this tab. Save a version to keep it."
                    : isDesktopApp()
                      ? "Draft kept in this window until you close it. Save a version to keep it."
                      : "Draft kept in this tab until you close it. Save a version to keep it."
                  : "Save a version before leaving to keep your draft."}
              </span>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  if (!window.confirm("Discard your unsaved changes?")) return;
                  const current = savedVersion ? savedCode.current : starter();
                  ownStarter.current = savedVersion ? null : current;
                  savedCode.current = current;
                  draftCode.current = null;
                  putCode(current);
                }}
              >
                {savedVersion
                  ? `Restore saved v${savedVersion}`
                  : recording
                    ? "Clear draft"
                    : "Restore starter"}
              </Button>
            </div>
          )}
          {pattern && !reviewing && !lockedSong ? (
            <div
              className="flex flex-wrap items-center justify-between gap-2 text-sm text-text-2"
              data-testid="pattern-draft"
            >
              <span aria-live="polite">
                {copyState === "unsaved"
                  ? "Unsaved edits. Check before leaving to keep your code."
                  : copyState === "saved"
                    ? restored !== null
                      ? isDesktopApp()
                        ? "Unchecked draft restored in this window."
                        : "Unchecked draft restored in this tab."
                      : isDesktopApp()
                        ? "Unchecked draft kept in this window."
                        : "Unchecked draft kept in this tab."
                    : base?.version
                      ? lastResult?.version !== base.version
                        ? `Saved v${base.version}`
                        : lastResult.result.status === "error"
                          ? `Saved v${base.version} · Check didn’t run`
                          : `Checked v${base.version}`
                      : "Check to save a version."}
              </span>
              {!project.study && !latest && level <= 4 && liveCode === initial && (
                <Button
                  size="sm"
                  onClick={() => {
                    if (live.current === initial) writeChart("");
                  }}
                >
                  Start blank
                </Button>
              )}
              {project.study && songGiven && !liveCode.trim() && (
                <div className="flex flex-wrap items-center gap-2" data-testid="study-start">
                  <span>
                    {(!standard || std.view.formDone) &&
                      "Use any Oak instrument. The recording sets the tempo. "}
                    {songLevel === 5 ? (
                      <>
                        Write the tune on a <code>melody:</code> line. Keep the jumps, held notes and rests.
                        You can shift a whole phrase by an octave.
                      </>
                    ) : standard && !std.view.formDone ? (
                      "Listen for returns. Mark the form before writing the notes."
                    ) : (
                      <>
                        Use <code>bass:</code>, <code>chords:</code> and <code>melody:</code> lines. Start
                        with the low notes.
                      </>
                    )}
                  </span>
                  {songLevel && (
                    <Button
                      size="sm"
                      onClick={() => {
                        if (!live.current.trim()) writeChart(studyFrame(songLevel, songGiven));
                      }}
                    >
                      Add empty bars
                    </Button>
                  )}
                </div>
              )}
              {base && copyState !== "unchanged" && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    if (window.confirm("Discard your unchecked changes?")) putCode(base.code);
                  }}
                >
                  {base.version
                    ? `Restore saved v${base.version}`
                    : project.study
                      ? "Start blank"
                      : "Restore starter"}
                </Button>
              )}
            </div>
          ) : null}
          {reviewing ? (
            <ImportReview
              projectId={id}
              version={reviewing.version}
              code={reviewing.code}
              meter={lessonCtx.meter}
              keySpec={lessonCtx.key ?? null}
              onConfirmed={(code, note) => {
                setReviewing(null);
                ownStarter.current = null;
                if (reviewing.version === savedVersion) savedCode.current = code;
                putCode(code);
                toast.success(`Version ${reviewing.version} is yours to run`, note ?? undefined);
              }}
              onFresh={() => {
                setReviewing(null);
                toast.info("Starting fresh", `Version ${reviewing.version} stays in Versions, as text.`);
              }}
            />
          ) : (
            <ServicesGate load={appWorkbenchServices} auto>
              <Workbench
                fullSpan
                externalTransport
                key={seed.n}
                id={editorId}
                code={seed.code}
                lessonCtx={lessonCtx}
                {...(!pattern && METER_GROUPINGS[counted.id] && { countGuide: { meter: counted } })}
                pickup={ownPickup?.spec ?? pickup}
                lint={lint}
                views={["roll", "staff"]}
                {...(drumOnly ? { initialPanels: DRUM_ONLY_INITIAL_PANELS } : {})}
                onChange={onChange}
                onEvaluated={onEvaluated}
                onModel={onModel}
                tutorBars
              />
            </ServicesGate>
          )}
          {project.study && songGiven && !lockedSong ? (
            <StudyComparison
              key={project.study.passed.length + project.study.shown.length}
              project={project}
              given={songGiven}
              onLoopSpan={loopSpan}
              practice={barReview}
              active={comparingStudy ? reviewingBar : null}
              getCode={() => live.current}
              side={state?.side}
              playing={!!state?.playing}
            />
          ) : null}
          {variation && !reviewing && !dirty && !lockedSong ? (
            <Card className="flex flex-col gap-2 p-4" data-testid="transcription-variation">
              <Variations id={id} inSession={inSession}>
                {returns.length > 0 && (
                  <label className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="font-medium">In the Studio copy</span>
                    <select
                      value={choice?.index ?? -1}
                      onChange={(event) => setSplitAt(Number(event.target.value))}
                      className="rounded-control border border-border bg-surface px-2 py-1 text-text"
                      data-testid="choose-return"
                    >
                      <option value={-1}>Keep repeats linked</option>
                      {returns.map((part) => (
                        <option value={part.index} key={part.index}>
                          Separate {part.label}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <p>
                  {returns.length > 0 && !choice
                    ? "Each repeat plays the same lines in arrange(). Separate a return above to change just that section, or keep them linked to change every repeat."
                    : voice.quiet.quiet
                      ? quietProjectPrompt(variation.hint)
                      : variation.hint}
                </p>
                <p className="text-sm text-text-2">
                  Studio copies your {pattern ? "checked" : "saved"} Strudel draft (v{variation.version}).
                  {pattern
                    ? copyState === "unchanged"
                      ? " Your transcription stays here."
                      : " Check again to include your latest edits."
                    : ownPickup && variation.bars
                      ? ` Studio reads v${variation.version} as a pickup and ${variation.bars - 1} full ${variation.bars === 2 ? "bar" : "bars"}. The setting won’t add notes or rests. If v${variation.version} starts on bar 1, write your pickup and save another version first. The recording stays here.`
                      : ` The copy covers ${variation.bars} ${variation.bars === 1 ? "bar" : "bars"}. The recording stays here.`}
                </p>
                <div ref={copyTarget} tabIndex={-1}>
                  <SketchCopy
                    key={`${variation.version}-${goal?.id}-${linkedGoal?.id}`}
                    {...variation}
                    countGrouping={project.settings?.countGrouping}
                    projectGoal={goal}
                    inLesson={inSession}
                    stop={() => transport?.pause()}
                    saveLabel={inSession ? "Save a copy in Studio" : "Write in Studio"}
                  />
                </div>
              </Variations>
            </Card>
          ) : null}
          {tutorReady || project.review ? (
            <Card className="flex flex-col gap-2 p-4" data-testid="transcription-reviews">
              <h2 className="text-h3">Tutor reviews</h2>
              <ReviewCards
                subject={thread}
                empty={
                  tutorReady ? (
                    <div className="flex flex-col items-start gap-2 text-sm">
                      <p className="text-text-2">
                        {!latest
                          ? pattern
                            ? "Check your code first to get a review."
                            : "Save a version first to get a review."
                          : needsReview(latest)
                            ? "Review the imported code before asking the tutor."
                            : pattern
                              ? `The tutor reads checked v${latest.version} and its feedback. Check again to include new edits.`
                              : `The tutor reads saved v${latest.version}, your checklist and the title. The recording stays private.`}
                      </p>
                      <ReviewPrivacy thread={thread} />
                      <Button
                        size="sm"
                        icon={<MessageSquareText aria-hidden className="size-4" />}
                        disabled={!latest || needsReview(latest) || !!hiddenReview}
                        onClick={requestReview}
                        data-testid="request-transcription-review"
                      >
                        Ask {tutor} to review {latest ? `v${latest.version}` : "it"}
                      </Button>
                    </div>
                  ) : (
                    <p className="text-sm text-text-2">Tutor is off.</p>
                  )
                }
              />
            </Card>
          ) : null}
          {pattern ? null : (
            <Versions
              project={project}
              current={savedVersion}
              onOpen={(v) => {
                if (dirty && !window.confirm("Open this version and discard your unsaved code?")) return;
                if (needsReview(v)) setReviewing({ version: v.version, code: v.code });
                else putCode(v.code);
              }}
            />
          )}
        </div>
        <BarListening.Provider
          value={{
            practice: barReview,
            activeBar: comparingStudy ? null : (reviewingBar?.bar ?? null),
            side: state?.side ?? "source",
            playing: state?.playing ?? false,
            getCode: () => live.current,
            byEar: corrections.byEar,
            meter: lessonCtx.meter,
            melody:
              project.stimulus && transport && (songLevel === 5 || canListen)
                ? {
                    transport,
                    events: project.stimulus.events,
                    bars: project.stimulus.bars,
                    meter: lessonCtx.meter,
                    bpm: lessonCtx.defaultBpm,
                    lint,
                    pickup: songPickup,
                  }
                : null,
          }}
        >
          <aside className="flex min-w-0 flex-col gap-3" aria-label={pattern ? "The item" : "Your recording"}>
            {pattern && !lockedSong && (
              <label className="flex cursor-pointer items-center gap-2 text-sm text-text-2">
                <input
                  type="checkbox"
                  className="accent-accent"
                  checked={corrections.byEar}
                  onChange={(e) => corrections.choose(e.target.checked)}
                />
                Let me listen before showing corrections
              </label>
            )}
            {revisit &&
              !lastResult &&
              !lockedSong &&
              !reviewing &&
              latest?.version === revisit.version &&
              latest.code === liveCode && (
                <div data-testid="resume-check">
                  <CheckFeedback revisit={revisit} stage={revisit.stage} />
                </div>
              )}
            {lockedSong ? (
              <Card className="flex flex-col gap-2 p-4" data-testid="song-checks-locked">
                <h2 className="text-h3">Song checks are unavailable</h2>
                <p className="text-sm text-text-2">
                  {listedSong?.lockedReason === "Being checked"
                    ? "The score is still being checked."
                    : listedSong?.lockedReason}{" "}
                  Your transcription is saved. You can listen and edit it here.
                </p>
                <Link to="/transcribe" className="text-sm underline">
                  Choose another exercise
                </Link>
              </Card>
            ) : standard && songGiven ? (
              <StandardPanel
                project={project}
                given={songGiven}
                std={std}
                companion={companionStudy(songs.data?.items, project)}
                code={liveCode}
                getCode={() => live.current}
                setCode={writeChart}
                sectionKey={(bar) => keyAtBar(keySpans, bar)}
                onLoopSpan={loopSpan}
                activeSection={activePhrase}
                onStopLoop={() => transport?.setLoop(null)}
              />
            ) : songLevel && songGiven ? (
              <SongPanel
                project={project}
                level={songLevel}
                given={songGiven}
                code={liveCode}
                getCode={() => live.current}
                setCode={writeChart}
                onResult={setLastResult}
                onFocus={setFocus}
                onLoopSpan={loopSpan}
                activePhrase={activePhrase}
                onStopLoop={() => transport?.setLoop(null)}
              />
            ) : pattern ? (
              <LadderPanel
                project={project}
                code={liveCode}
                given={given}
                getCode={() => live.current}
                onResult={setLastResult}
              />
            ) : (
              <>
                {recording && transport && !reviewing && (
                  <ByEar
                    editorId={editorId}
                    project={project}
                    recording={recording}
                    onKeep={saveDraftVersion}
                    saving={addVersion.isPending}
                    transport={transport}
                    busy={patch.isPending}
                    onApply={applyGrid}
                    code={liveCode}
                    getCode={() => live.current}
                  />
                )}
                <TempoCard
                  project={project}
                  grid={grid}
                  taps={taps}
                  onClearTaps={() => setTaps([])}
                  onApply={applyGrid}
                  durationS={ownDuration}
                  onTap={tap}
                  playing={state?.playing ?? false}
                  swing={swing}
                  onSwing={setSwing}
                  feel={ownFeel}
                  onFeel={setFeel}
                  busy={patch.isPending}
                />
                {ownMap && ownClock ? (
                  <FormCard
                    map={ownMap}
                    onChange={saveOwnMap}
                    onLoop={(from, to) => {
                      if (grid && transport)
                        transport.setLoop(
                          clampBarLoop(grid, from - 1, to - from + 1, transport.state.durationS),
                        );
                    }}
                    onWrite={() => putCode(withFormComment(live.current, formComment(ownMap)))}
                  />
                ) : null}
                <SectionsCard
                  sections={sections}
                  loop={state?.loop ?? null}
                  onAdd={(label) => {
                    if (!state?.loop) return;
                    void saveRegions([
                      ...regions,
                      {
                        id: `s${Date.now().toString(36)}`,
                        label,
                        startS: state.loop.startS,
                        endS: state.loop.endS,
                        kind: "section",
                      },
                    ]);
                  }}
                  onRemove={(sid) => void saveRegions(regions.filter((r) => r.id !== sid))}
                  onLoop={(s) => transport?.setLoop({ startS: s.startS, endS: s.endS })}
                />
                <ChecklistCard
                  project={project}
                  withForm={ownMapped}
                  saveBeforeDone={dirty ? saveVersion : null}
                  saving={addVersion.isPending || reviewing !== null}
                />
                <NotesCard project={project} />
              </>
            )}
          </aside>
        </BarListening.Provider>
      </div>

      <HumDialog
        open={humOpen}
        onClose={() => setHumOpen(false)}
        plan={humPlan}
        quiet={voice.quiet.quiet}
        code={live.current}
        onUse={(code) => {
          draftCode.current = code;
          putCode(code);
          toast.info(
            "Oak's draft is in the editor",
            pattern
              ? "Fix what's off, then Check: a draft counts once you've checked it."
              : "Fix what's off, then save a version.",
          );
        }}
      />
    </div>
  );
}

function Versions({
  project,
  current,
  onOpen,
}: {
  project: TranscriptionDetail;
  current: number;
  onOpen(v: TranscriptionDetail["versions"][number]): void;
}) {
  if (project.versions.length === 0) return null;
  return (
    <Card className="p-4" data-testid="versions">
      <h2 className="mb-2 text-h3">Versions</h2>
      <ol className="flex flex-col gap-1">
        {[...project.versions].reverse().map((v) => (
          <li key={v.version} className="flex flex-wrap items-center gap-2 text-sm">
            <span className="font-medium">v{v.version}</span>
            <span className="text-text-3">{formatDate(v.createdAt)}</span>
            {v.version === current ? <Chip>latest</Chip> : null}
            {project.settings?.firstCheck?.afterVersion === v.version && <Chip>before self-check</Chip>}
            {needsReview(v) ? <Chip tone="amber">imported</Chip> : null}
            <Button size="sm" variant="ghost" className="ml-auto" onClick={() => onOpen(v)}>
              {needsReview(v) ? "Review it" : "Open in the editor"}
            </Button>
          </li>
        ))}
      </ol>
    </Card>
  );
}
