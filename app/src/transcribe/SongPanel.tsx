// A song item beside the Workbench (contracts §2.8–§2.9, §6.6 X2, §6.12; wave5.md §5.3). L5: public-domain folk,
// worked phrase by phrase — what is given, the phrase map (done, now, next), a check per phrase graded on the
// server at 0.85, the result bar by bar. L6: a blues strain in three stages — bass (0.90), then the changes on a
// chord chart (0.85), then the melody one 4-bar line at a time (0.85) — each opening once the one before passed.
// A revealed phrase or stage opens the next check without earning an independent pass.

import type { LadderSong, LadderSubmitResult, TranscriptionDetail } from "@oak/api";
import { OakApiError } from "@oak/api";
import { useNavigate } from "@tanstack/react-router";
import { clsx } from "clsx";
import { Check, CircleCheck, Eye, Lock } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { idempotencyKey } from "../lib/idempotency.ts";
import { useLadderNext, useLadderSongs, useLadderSubmit } from "../lib/queries.ts";
import { PRACTICE_LINE } from "../lib/retry.ts";
import { currentSessionId } from "../session/store.ts";
import { Button } from "../ui/kit/Button.tsx";
import { Card, Chip } from "../ui/kit/basics.tsx";
import { Callout } from "../ui/kit/Controls.tsx";
import { ResultActions } from "../ui/kit/ResultActions.tsx";
import { toast } from "../ui/kit/Toast.tsx";
import { ChangesChart } from "./ChangesChart.tsx";
import { CheckFeedback } from "./CheckFeedback.tsx";
import { CheckRevision, type Revision } from "./CheckRevision.tsx";
import { ChordColour } from "./ChordColour.tsx";
import { realismWords } from "./ladder.ts";
import { ScoreSpan, StudyLink } from "./StudyComparison.tsx";
import {
  type BarMark,
  barMarks,
  changesOfCode,
  currentPhrase,
  currentSongStage,
  cycleOfBar,
  mergeStageMarks,
  passMarkOf,
  phraseStates,
  rememberItem,
  SONG_STAGE_LABEL,
  SONG_STAGE_TASK,
  type SongCheckTarget,
  type SongGiven,
  type SongLevel,
  type SongStage,
  type SpanStatus,
  songGivenChips,
  songStageStates,
  songTitleText,
  songVerdict,
  withChanges,
} from "./song.ts";

import { addStudyChart, companionStudy, type SongMarks, songStudyMarks, studyFrame } from "./study.ts";

const EMPTY: SongMarks = { passed: [], revealed: [], stages: {}, lines: [], linesRevealed: [] };
const KEY = (id: string) => `oak.transcribe.song.${id}`;
function readMarks(id: string): SongMarks {
  try {
    const raw = localStorage.getItem(KEY(id));
    if (raw) return { ...EMPTY, ...(JSON.parse(raw) as Partial<SongMarks>) };
  } catch {
    // storage blocked: the server's passes still show
  }
  return EMPTY;
}
function writeMarks(id: string, m: SongMarks): void {
  try {
    localStorage.setItem(KEY(id), JSON.stringify(m));
  } catch {
    // a convenience; the server keeps the graded versions
  }
}

/** What the page draws on the timeline for the panel: the span worked now and the last check bar by bar. */
export interface SongFocus {
  /** The phrase or line being worked (1-based bars), `null` for a whole-strain stage. */
  span: [number, number] | null;
  marks: Map<number, BarMark> | null;
  stage: SongStage | null;
}

const STATUS_TEXT: Record<SpanStatus, string> = {
  passed: "passed",
  revealed: "shown",
  open: "now",
  locked: "next",
};

function StatusDot({ status, n }: { status: SpanStatus; n: number | string }) {
  return (
    <span
      className={clsx(
        "inline-flex size-5 shrink-0 items-center justify-center rounded-full border text-[0.75rem]",
        status === "passed"
          ? "border-accent bg-accent text-on-accent"
          : status === "open"
            ? "border-accent text-accent"
            : "border-border text-text-3",
      )}
      aria-hidden
    >
      {status === "passed" ? (
        <Check className="size-3" />
      ) : status === "locked" ? (
        <Lock className="size-3" />
      ) : (
        n
      )}
    </span>
  );
}

export function SongPanel({
  project,
  level,
  given,
  code,
  getCode,
  setCode,
  onResult,
  onFocus,
  onLoopSpan,
  activePhrase,
  onStopLoop,
}: {
  project: TranscriptionDetail;
  level: SongLevel;
  given: SongGiven;
  /** The editor's code, a moment after each edit (the chart follows it). */
  code: string;
  /** The editor's code now. */
  getCode(): string;
  /** Put code in the editor (the chart written into the chords: line). */
  setCode(code: string): void;
  onResult(r: LadderSubmitResult | null): void;
  onFocus(f: SongFocus): void;
  /** Loop a phrase or line (1-based bars). */
  onLoopSpan(span: readonly [number, number]): void;
  activePhrase: number;
  onStopLoop(): void;
}) {
  const songs = useLadderSongs();
  const active: LadderSong | null = useMemo(
    () =>
      songs.data?.items.find((s) => s.level === level && s.songId === (given.songId ?? project.songId)) ??
      null,
    [songs.data, level, given.songId, project.songId],
  );
  const listed = project.study ? null : active;
  const [local, setMarksState] = useState<SongMarks>(() => readMarks(project.id));
  const marks = useMemo(
    () => (project.study ? songStudyMarks(project.study) : local),
    [project.study, local],
  );
  const setMarks = (m: SongMarks) => {
    if (project.study) return;
    setMarksState(m);
    writeMarks(project.id, m);
  };
  const pickup = given.pickupBeats !== null;
  const passedLines = useMemo(
    () => [...new Set([...(listed?.passedLines ?? []), ...marks.lines])],
    [listed, marks.lines],
  );
  const passedPhrases = useMemo(
    () => [...new Set([...(listed?.passedPhrases ?? []), ...marks.passed])],
    [listed, marks.passed],
  );
  // L6 has three stages; `form` is the L8 form map (Wave 6), which this panel does not show yet.
  const stageMarks = mergeStageMarks(
    (listed?.passedStages ?? []).filter((s) => s !== "form"),
    marks.stages,
  );
  /** A passed L6 stage the learner chose to try again (practice: it stays passed). */
  const [againStage, setAgainStage] = useState<SongStage | null>(null);
  const naturalStage = level === 6 ? currentSongStage(stageMarks) : null;
  const stage = level === 6 ? (againStage ?? naturalStage) : null;
  const phraseNow = level === 5 ? currentPhrase(given.phrases.length, passedPhrases, marks.revealed) : null;
  const lineNow =
    level === 6 && stage === "melody"
      ? currentPhrase(given.phrases.length, passedLines, marks.linesRevealed)
      : null;
  // The span the learner may pick (L5: any phrase up to the open one; L6 melody: lines likewise).
  const [picked, setPicked] = useState<number | null>(null);
  const span = level === 5 ? (picked ?? phraseNow) : stage === "melody" ? (picked ?? lineNow) : null;
  const spanBars = span !== null ? (given.phrases[span - 1] ?? null) : null;
  const done =
    level === 5
      ? phraseNow === null
      : naturalStage === null || (naturalStage === "melody" && lineNow === null);
  const revision: Revision | null =
    done && (againStage || picked !== null) ? { stage: againStage ?? "melody", part: span } : null;
  const changed = code !== project.versions.at(-1)?.code;

  /** The verdict on screen; `practice` when its target had already passed; `n` counts checks for the row. */
  const [last, setLast] = useState<{
    r: LadderSubmitResult;
    submitted: string;
    target: SongCheckTarget;
    practice: boolean;
    n: number;
  } | null>(null);
  const [confirmReveal, setConfirmReveal] = useState(false);
  const [shown, setShown] = useState<{ span: [number, number]; layer: "melody" | "bass" | "chords" } | null>(
    null,
  );
  const submit = useLadderSubmit();
  const next = useLadderNext();
  const navigate = useNavigate();

  const chart = level === 6 && stage === "changes" ? changesOfCode(code, given.bars, pickup) : null;
  const editChart = (next: string[]) => {
    const now = getCode();
    const current = changesOfCode(now, given.bars, pickup);
    if (!current || current.join("|") !== chart?.join("|")) return;
    setCode(withChanges(now, next, pickup));
  };

  const checkedSpan: [number, number] | null = level === 5 || stage === "melody" ? spanBars : [1, given.bars];
  const edited = !!last && code !== last.submitted;
  const lastMarks =
    last && !edited && last.target.stage === stage && last.target.span === span && checkedSpan
      ? barMarks(last.r.result, checkedSpan, pickup)
      : null;
  useEffect(() => {
    onFocus({ span: level === 5 || stage === "melody" ? spanBars : null, marks: lastMarks, stage });
  }, [span, stage, last, edited, given.bars]);

  const target = (): SongCheckTarget => ({
    level,
    span: level === 5 || stage === "melody" ? span : null,
    stage,
  });

  const send = async (rung: 0 | 4) => {
    const code = getCode();
    const t = target();
    return {
      t,
      submitted: code,
      r: await submit.mutateAsync({
        params: { id: project.id },
        body: {
          sessionId: currentSessionId(),
          code,
          ...(t.stage ? { stage: t.stage } : {}),
          ...(t.span !== null ? { phrase: t.span } : {}),
          rung,
          idempotencyKey: idempotencyKey(),
        },
      }),
    };
  };

  const failText = (e: unknown) =>
    e instanceof OakApiError && e.code === "not_implemented"
      ? "Not built yet: this server can't check song items."
      : e instanceof Error
        ? e.message
        : String(e);

  const check = async () => {
    try {
      const { r, t, submitted } = await send(0);
      const practice = done || alreadyPassed(t);
      setLast({ r, submitted, target: t, practice, n: (last?.n ?? 0) + 1 });
      if (r.passed && !done) setAgainStage(null);
      onResult(r);
      if (!r.passed || practice) return;
      if (level === 5 && t.span !== null) {
        setMarks({ ...marks, passed: [...new Set([...marks.passed, t.span])] });
        setPicked(null);
      } else if (t.stage === "melody" && t.span !== null) {
        const lines = [...new Set([...passedLines, t.span])];
        const all = currentPhrase(given.phrases.length, lines, marks.linesRevealed) === null;
        setMarks({ ...marks, lines, stages: all ? { ...marks.stages, melody: "passed" } : marks.stages });
        setPicked(null);
      } else if (t.stage) setMarks({ ...marks, stages: { ...marks.stages, [t.stage]: "passed" } });
    } catch (e) {
      toast.error("Couldn't check it", failText(e));
    }
  };

  /** A rung-4 hint (contracts §5.3): recorded as a revealed check, so it can't count as a graded pass. */
  const reveal = async () => {
    setConfirmReveal(false);
    try {
      const { r, t } = await send(4);
      onResult(r);
      setLast(null);
      if (level === 5 && t.span !== null && spanBars) {
        setMarks({ ...marks, revealed: [...new Set([...marks.revealed, t.span])] });
        setShown({ span: spanBars, layer: "melody" });
      } else if (t.stage === "melody" && t.span !== null && spanBars) {
        const linesRevealed = [...new Set([...marks.linesRevealed, t.span])];
        const all = currentPhrase(given.phrases.length, passedLines, linesRevealed) === null;
        setMarks({
          ...marks,
          linesRevealed,
          stages: all ? { ...marks.stages, melody: marks.stages.melody ?? "revealed" } : marks.stages,
        });
        setShown({ span: spanBars, layer: "melody" });
      } else if (t.stage) {
        setMarks({ ...marks, stages: { ...marks.stages, [t.stage]: "revealed" } });
        setShown({ span: [1, given.bars], layer: t.stage === "changes" ? "chords" : "bass" });
      }
      setPicked(null);
    } catch (e) {
      toast.error("Couldn't show it", failText(e));
    }
  };

  /** Whether a target had passed before this check: a check of it now is practice (docs/design/retry.md §3.6). */
  const alreadyPassed = (t: SongCheckTarget): boolean =>
    t.span !== null
      ? level === 5
        ? passedPhrases.includes(t.span)
        : passedLines.includes(t.span)
      : t.stage !== null && stageMarks[t.stage] === "passed";

  /**
   * Try again (docs/design/retry.md §3.6): the verdict goes and its target opens again — the same phrase, line or
   * stage, even one that has just passed (then the check is practice) — and the editor gets the cursor.
   */
  const tryAgain = () => {
    if (last) {
      setPicked(last.target.span);
      if (last.target.stage !== null && (done || last.r.passed)) setAgainStage(last.target.stage);
    }
    setLast(null);
  };

  const companion = companionStudy(songs.data?.items, project);
  const nextSong = async () => {
    try {
      const item = await next.mutateAsync({
        body: {
          sessionId: currentSessionId(),
          gymId: project.gymId ?? null,
          level,
          ...(companion ? { songId: companion.songId } : {}),
        },
      });
      rememberItem(item);
      void navigate({ to: "/transcribe/$projectId", params: { projectId: item.itemId } });
    } catch (e) {
      toast.error("Couldn't open the next song", failText(e));
    }
  };

  const revise = (target: Revision | null) => {
    setPicked(target?.part ?? null);
    if (level === 6) setAgainStage(target?.stage ?? null);
    setLast(null);
    setConfirmReveal(false);
  };
  const pick = (n: number, bars: [number, number]) => {
    if (done && level === 6) setAgainStage("melody");
    setPicked(n);
    setLast(null);
    onLoopSpan(bars);
  };

  const mark = passMarkOf(level, stage);
  const marksForStage = level === 5 ? null : songStageStates(stageMarks);
  const phraseList =
    level === 5
      ? phraseStates(given.phrases.length, passedPhrases, marks.revealed)
      : stage === "melody" || stageMarks.melody !== undefined
        ? phraseStates(given.phrases.length, passedLines, marks.linesRevealed)
        : null;
  const checkLabel =
    level === 5
      ? `Check phrase ${span ?? ""}`.trim()
      : stage === "melody"
        ? `Check line ${span ?? ""}`.trim()
        : stage === "changes"
          ? "Check the changes"
          : "Check the bass";
  // Opening a target that already passed (Try again after a pass, or picking a passed phrase) checks as practice.
  const retrying =
    againStage !== null || (span !== null && (level === 5 ? passedPhrases : passedLines).includes(span));
  const empty = !!project.study && (!code.trim() || code === studyFrame(level, given));
  const checkOpen = done ? revision !== null && (!last || edited) : !last || last.r.passed || edited;
  const revealLabel =
    level === 5
      ? `Show phrase ${span ?? ""}`.trim()
      : stage === "melody"
        ? `Show line ${span ?? ""}`.trim()
        : `Show the ${stage ?? "answer"}`;

  return (
    <div className="flex flex-col gap-3" data-testid="song-panel">
      <Card className="flex flex-col gap-2 p-4" aria-live="polite">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-h3">
              Level {level} ·{" "}
              {level === 5
                ? project.study
                  ? "Folk melodies"
                  : "Public-domain folk"
                : "Blues and other tunes"}
            </h2>
            <p className="mt-0.5 truncate font-medium" data-testid="song-title">
              {songTitleText(given)}
            </p>
          </div>
          {done ? (
            <Chip tone="accent" data-testid="song-done">
              <CircleCheck aria-hidden className="size-3.5" />{" "}
              {project.study?.shown.length ? "Guided" : "Done"}
            </Chip>
          ) : null}
        </div>
        {project.study ? <StudyLink study={project.study} /> : null}
        {done && (
          <CheckRevision
            level={level}
            spans={given.phrases}
            value={revision}
            dirty={changed}
            busy={submit.isPending}
            choose={revise}
          />
        )}
        <ResultActions
          resultKey={last ? last.n : null}
          onRetry={last ? tryAgain : null}
          retryFocus={() => document.querySelector<HTMLElement>(".cm-content")}
          onContinue={done && !(revision && (changed || !last?.r.passed)) ? () => void nextSong() : null}
          continueDisabled={next.isPending || submit.isPending}
          continueLabel={companion?.label ?? "Next song"}
          continueTestId="next-item"
          line={
            last?.practice
              ? done
                ? `Practice · v${last.r.version} saved. Your first result stays in place.`
                : PRACTICE_LINE
              : null
          }
          testId="song-actions"
          // Keep the correction visible while the learner edits. Once their
          // code changes, they can check again without discarding the feedback.
          action={
            checkOpen ? (
              <Button
                variant="primary"
                loading={submit.isPending}
                disabled={empty}
                aria-describedby={empty ? "study-check-why" : undefined}
                onClick={() => void check()}
                data-testid="check"
              >
                {checkLabel}
              </Button>
            ) : null
          }
        >
          {done || retrying ? null : (
            <Button
              variant="ghost"
              icon={<Eye aria-hidden className="size-4" />}
              onClick={() => setConfirmReveal(true)}
              data-testid="reveal"
            >
              {revealLabel}
            </Button>
          )}
          {!done ? <span className="text-sm text-text-3">passes at {Math.round(mark * 100)}%</span> : null}
        </ResultActions>
        {checkOpen && empty && (
          <p className="text-sm text-text-2" id="study-check-why">
            Write a {level === 5 || stage === "melody" ? "melody" : stage === "bass" ? "bass" : "chords"} line
            before checking. You can compare the first bar as soon as you have a note.
          </p>
        )}
        {confirmReveal ? (
          <Callout
            tone="attention"
            title={`${revealLabel}?`}
            onDismiss={() => setConfirmReveal(false)}
            actions={
              <Button
                size="sm"
                loading={submit.isPending}
                onClick={() => void reveal()}
                data-testid="reveal-confirm"
              >
                Show it
              </Button>
            }
          >
            You'll see its notes on the staff. The next {level === 5 ? "phrase" : "stage"} opens, but this
            song won't count as a graded pass.
          </Callout>
        ) : null}
        {last ? (
          <div data-testid="check-result">
            <p className="text-sm text-text" data-testid="verdict">
              {last.r.passed ? <CircleCheck aria-hidden className="mr-1 inline size-4 text-accent" /> : null}
              {edited ? "Last check · " : ""}
              {songVerdict(last.r, last.target)}
            </p>
            <CheckFeedback
              key={last.n}
              result={last.r.result}
              passed={last.r.passed}
              stage={last.target.stage ?? "melody"}
              edited={edited}
            />
          </div>
        ) : done ? (
          changed || revision ? null : (
            <p className="text-sm text-text-2" data-testid="song-done-text">
              {project.study?.shown.length
                ? "You reached the end with help. Try to hear the tune in your head before a fresh attempt."
                : project.study
                  ? "You’ve passed each part. Listen through the latest version before you write a different ending in Studio."
                  : level === 5
                    ? `Every phrase of ${given.title} is written. Next: another song from the pool.`
                    : `Bass, changes and melody of ${given.title} are written. Next: another strain.`}
            </p>
          )
        ) : (
          <p className="text-sm text-text-3">
            Loop the {level === 5 ? "phrase" : stage === "melody" ? "line" : "strain"}, switch with V between
            the source and yours, then check the part you heard.
          </p>
        )}
      </Card>

      {level === 6 && project.study && <ChordColour project={project} given={given} />}

      {marksForStage ? (
        <Card className="p-4">
          <h3 className="mb-2 font-sans text-sm font-semibold text-text-2">
            Bass, then changes, then melody
          </h3>
          <ol className="flex flex-col gap-1.5" data-testid="stages">
            {marksForStage.map((s, i) => (
              <li
                key={s.stage}
                className={clsx("flex items-center gap-2 text-sm", s.status === "locked" && "text-text-3")}
                data-status={s.status}
              >
                <StatusDot status={s.status} n={i + 1} />
                <span className={clsx(s.status === "open" && "font-medium text-text")}>
                  {SONG_STAGE_LABEL[s.stage]}
                </span>
                <span className="text-text-3">≥ {Math.round(passMarkOf(6, s.stage) * 100)}%</span>
                <span className="sr-only">{STATUS_TEXT[s.status]}</span>
                {s.status === "revealed" ? <Chip>shown</Chip> : null}
              </li>
            ))}
          </ol>
          {stage ? <p className="mt-2 text-sm text-text-2">{SONG_STAGE_TASK[stage]}</p> : null}
          {stage === "melody" && (
            <p className="mt-2 text-sm text-text-2">
              For a note outside the scale, try <code>note("d4 eb4")</code> for D and E♭. When using note
              names, leave off <code>.scale()</code>.
            </p>
          )}
        </Card>
      ) : null}

      {phraseList ? (
        <Card className="p-4">
          <div className="mb-2 flex items-baseline justify-between gap-2">
            <h3 className="font-sans text-sm font-semibold text-text-2">
              {level === 5 ? "Phrases" : "Melody lines"}
            </h3>
            <span className="text-sm text-text-3" data-testid="phrase-progress">
              {phraseList.filter((p) => p.status === "passed").length} of {phraseList.length} passed
            </span>
          </div>
          <ol className="grid grid-cols-2 gap-1.5" data-testid="phrase-map">
            {phraseList.map((p) => {
              const bars = given.phrases[p.n - 1] as [number, number];
              const selected = span === p.n;
              const looping = activePhrase === p.n;
              return (
                <li key={p.n}>
                  <button
                    type="button"
                    aria-current={selected ? "step" : undefined}
                    aria-pressed={looping}
                    aria-label={`${level === 5 ? "Phrase" : "Line"} ${p.n}, bars ${bars[0]}–${bars[1]}: ${STATUS_TEXT[p.status]}. ${looping ? "Stop looping" : "Loop it"} (${p.n})`}
                    onClick={() => {
                      if (looping && (!done || selected)) {
                        onStopLoop();
                        return;
                      }
                      if (p.status === "locked" || selected) onLoopSpan(bars);
                      else pick(p.n, bars);
                    }}
                    data-status={p.status}
                    className={clsx(
                      "flex w-full items-center gap-2 rounded-control border px-2 py-1.5 text-left text-sm",
                      "hover:bg-surface-2 disabled:cursor-default disabled:hover:bg-transparent",
                      looping ? "border-accent bg-lane-in" : "border-border",
                    )}
                  >
                    <StatusDot status={p.status} n={p.n} />
                    <span className="min-w-0">
                      <span className={clsx("block", p.status === "locked" ? "text-text-3" : "text-text")}>
                        {level === 5 ? "Phrase" : "Line"} {p.n}
                      </span>
                      <span className="block text-[0.75rem] text-text-3 tabular-nums">
                        bars {bars[0]}–{bars[1]}
                        {selected ? " · checking" : null}
                        {looping ? " · loop on" : null}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
          <p className="mt-2 text-sm text-text-3">
            Press <kbd>1</kbd>–<kbd>{Math.min(9, phraseList.length)}</kbd> to loop a{" "}
            {level === 5 ? "phrase" : "line"}. <kbd>PageDown</kbd> moves to the next. You can listen ahead.
          </p>
        </Card>
      ) : null}

      {level === 6 && stage === "changes" ? (
        <Card className="flex flex-col gap-2 p-4">
          {chart ? (
            <>
              <ChangesChart
                chart={chart}
                onChart={editChart}
                bars={given.bars}
                meter={given.meter}
                keySpec={given.key}
                bpm={given.bpm}
                swing={given.swing}
                marks={lastMarks}
                firstCycle={cycleOfBar(1, pickup)}
                disabled={submit.isPending}
                onSubmit={() => void check()}
              />
              <p className="text-sm text-text-3">
                Each box edits your <code>chords:</code> line. You can undo it in the editor. To fit two
                chords in a bar, write <code>[G7 D7]</code> in your code.
              </p>
            </>
          ) : project.study && addStudyChart(code, given.bars) ? (
            <div className="flex flex-wrap items-center gap-2 text-sm text-text-2">
              <span>Write the chords in Strudel or add an empty chords: line for the chart.</span>
              <Button
                size="sm"
                onClick={() => {
                  const next = addStudyChart(getCode(), given.bars);
                  if (next) setCode(next);
                }}
              >
                Add empty chart
              </Button>
            </div>
          ) : (
            <p className="text-sm text-text-2">
              Keep editing your chords in Strudel. The chart opens for one symbol per bar in{" "}
              <code>chords: chord("&lt;…&gt;")</code>
              {pickup ? " with a rest for the pickup" : ""}.
            </p>
          )}
        </Card>
      ) : null}

      <Card className="flex flex-col gap-2 p-4">
        <h3 className="font-sans text-sm font-semibold text-text-2">Given</h3>
        <p className="text-sm text-text-2">
          {level === 5
            ? "Write one phrase at a time on the melody: line. Use scale degrees or note names."
            : "Bass first, then the changes, then the melody, each checked before the next opens."}
        </p>
        <ul className="flex flex-wrap gap-1" aria-label="Given" data-testid="given">
          {songGivenChips(given).map((c) => (
            <li key={c}>
              <Chip>{c}</Chip>
            </li>
          ))}
        </ul>
        <p className="text-sm text-text-3">
          {realismWords(project.ladderLevel ?? 4, project.realism ?? 0, project.stimulus?.performance?.swung)}
        </p>
      </Card>

      {shown && !project.study && project.stimulus ? (
        <ScoreSpan project={project} given={given} span={shown.span} layer={shown.layer} />
      ) : null}
    </div>
  );
}
