import { MelodyProgress } from "../../listen/follow/MelodyProgress.tsx";
import { WritingProgress } from "../../listen/WritingProgress.tsx";
// Progress (ux §2.3, §5.5): the can-do ledger by area, the course by unit, time practised, the weekly rhythm over
// the year and milestones. Honest numbers only: what the server stored, nothing projected except the pace
// estimate, which is shown as a month (contracts §9.6), never as sessions behind.

import type { Album, AlbumTrack, CanDoEntry, CheckpointId } from "@oak/api";
import { COURSE_SESSIONS, checkpointRouteParam } from "@oak/api";
import { Link } from "@tanstack/react-router";
import { clsx } from "clsx";
import { milestoneById } from "../../../../content/milestones.ts";
import { GoalGlance } from "../../goals/GoalGlance.tsx";
import { useContent } from "../../lib/content.ts";
import { lessonTitles } from "../../lib/content-model.ts";
import { formatDate, formatMonth } from "../../lib/format.ts";
import { usePageTitle } from "../../lib/nav.ts";
import {
  useAlbum,
  useBootstrap,
  useCourseProgress,
  useGymPlan,
  useLadder,
  useProgressReport,
  useSideLessons,
  useStreak,
  useTodayPlan,
  useVoiceState,
} from "../../lib/queries.ts";
import {
  Card,
  Chip,
  type ChipTone,
  EmptyState,
  Page,
  PageHeader,
  Progress,
  Skeleton,
} from "../../ui/kit/basics.tsx";
import { ErrorState, LoadingState } from "../../ui/kit/QueryState.tsx";
import { UnitPrint } from "../../ui/prints/UnitPrint.tsx";
import { courseEndEntry, coursePaceLine } from "../course-end.ts";
import { useCompletionWhen, useGymOpen, useWholeCourseWhen } from "../day-hooks.ts";
import { courseEdge, edgeLead, mapNextId } from "../edge.ts";
import { leftToRelease, progressEnding } from "../finale-model.ts";
import { REALISM_LINES } from "../gym-day.ts";
import {
  coreSessionCounts,
  doneItems,
  evidenceLine,
  formatMinutes,
  LADDER_CLAIMS,
  ladderRungs,
  ledger,
  ledgerCounts,
  ledgerNow,
  type MilestoneRow,
  milestoneEvidence,
  milestoneTimeline,
  practiceTime,
  sourceUnit,
  unitProgress,
} from "../progress-model.ts";
import { sideLessonsLine } from "../side-lessons.ts";
import { restsLine, streakLine, weekStatusLabel } from "../streak-model.ts";
import { itemTitle } from "../titles.ts";
import { EndingEntry } from "./ProgressWave6.tsx";
import { CourseEndCard, TracksProgressCard } from "./ProgressWave7.tsx";

const AREAS = ["hear", "read", "write", "compose", "transcribe", "sing", "code"] as const;
const AREA_LABEL: Record<(typeof AREAS)[number], string> = {
  hear: "Hear",
  read: "Read",
  write: "Write",
  compose: "Compose",
  transcribe: "Transcribe",
  sing: "Sing",
  code: "Code",
};
const STATUS_TONE: Record<CanDoEntry["status"] | "not-yet", ChipTone> = {
  "not-yet": "neutral",
  emerging: "amber",
  solid: "accent",
  strong: "accent",
  fading: "issue",
};
const CP_LABEL = {
  locked: "checkpoint ahead",
  open: "checkpoint open",
  passed: "checkpoint passed",
  "soft-passed": "checkpoint · continued with practice",
  failed: "checkpoint: retake open",
} as const;

function CourseCard() {
  const content = useContent();
  const course = useCourseProgress();
  const plan = useTodayPlan();
  const gymOpen = useGymOpen(plan.data ?? null);
  const side = useSideLessons();
  if (course.isError) return <ErrorState error={course.error} onRetry={() => void course.refetch()} />;
  if (!course.data || !content.data?.syllabus) return <LoadingState rows={3} label="Loading the course" />;
  const units = unitProgress(content.data.syllabus, course.data);
  // Track A (contracts §9.6): the side lessons taken, from the course count or, before it, the side-lesson list.
  const sideCount =
    course.data.sideLessons ??
    (side.data
      ? {
          done: side.data.items.filter((i) => i.status === "done").length,
          total: side.data.items.length,
        }
      : null);
  const sideLine = sideLessonsLine(sideCount, side.data?.open ?? null);
  const shown = units.filter((u, i) => u.done > 0 || u.inProgress || i < 3);
  const edge = courseEdge(
    course.data,
    content.data.syllabus,
    new Set(content.data.lessons.map((l) => l.id as string)),
    plan.data ?? null,
  );
  const coreCounts = coreSessionCounts(content.data.syllabus.defaultOrder as readonly string[], course.data);
  const showCoreMapCount = coreCounts.total > 0 && course.data.mapTotal > coreCounts.total;
  return (
    <Card className="@container p-5" data-testid="progress-course">
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h2 className="text-h3">The course</h2>
        <span className="text-sm text-text-2">
          {showCoreMapCount
            ? `${coreCounts.done} of ${coreCounts.total} core sessions on the map`
            : `${course.data.mapDone} of ${course.data.mapTotal} sessions on the map`}
        </span>
      </div>
      {edge && (
        <div
          className="mb-3 rounded-control border border-accent/40 bg-lane-in px-3 py-2"
          data-testid="progress-edge"
        >
          <p className="font-medium">You have reached the edge of what's written.</p>
          <p className="text-sm text-text-2">
            {edgeLead(edge, { gym: gymOpen })}{" "}
            <Link to="/practice" className="text-link underline-offset-2 hover:underline">
              Practice
            </Link>{" "}
            and{" "}
            <Link to="/studio" className="text-link underline-offset-2 hover:underline">
              Studio
            </Link>{" "}
            are open any time.
          </p>
        </div>
      )}
      <ul className="flex flex-col gap-3">
        {shown.map((u) => (
          <li key={u.unitId} className="flex items-center gap-3">
            <UnitPrint
              unit={u.unitId}
              className="hidden w-16 shrink-0 overflow-hidden rounded-control @[34rem]:block"
            />
            <div className="flex min-w-0 flex-1 flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <span className="truncate">
                <span className="text-text-3">{u.unitId}</span> {u.title}
              </span>
              <span className="text-sm text-text-2">
                {u.done} of {u.total} lessons
                {edge?.nextUnit?.id === u.unitId ? (
                  " · being written"
                ) : u.checkpoint ? (
                  <>
                    {" · "}
                    {u.checkpoint.status === "locked" ? (
                      CP_LABEL[u.checkpoint.status]
                    ) : (
                      <Link
                        to="/checkpoint/$unitId"
                        params={{ unitId: checkpointRouteParam(u.checkpoint.id as CheckpointId) }}
                        className="text-link underline-offset-2 hover:underline"
                        data-testid={`progress-checkpoint-${u.checkpoint.id}`}
                      >
                        {CP_LABEL[u.checkpoint.status]}
                      </Link>
                    )}
                  </>
                ) : null}
              </span>
              <Progress
                value={u.done}
                max={u.total}
                label={`${u.unitId}: ${u.done} of ${u.total} lessons`}
                className="mt-1"
              />
            </div>
          </li>
        ))}
      </ul>
      {sideLine && (
        <p className="mt-3 text-sm text-text-2" data-testid="progress-side-lessons">
          {sideLine}{" "}
          <span className="text-text-3">They count in the sound-design track, never in the core map.</span>
        </p>
      )}
      {shown.length < units.length && (
        <Link
          to="/oak"
          search={{ view: "course" }}
          className="mt-3 inline-block text-sm text-link underline-offset-2 hover:underline"
        >
          The whole course map
        </Link>
      )}
    </Card>
  );
}

function Ledger() {
  const content = useContent();
  const report = useProgressReport();
  const voice = useVoiceState();
  const course = useCourseProgress();
  const plan = useTodayPlan();
  const quiet = voice.data?.quiet === true;
  if (report.isError) return <ErrorState error={report.error} onRetry={() => void report.refetch()} />;
  if (content.isPending || report.isPending) return <LoadingState rows={5} label="Loading the ledger" />;
  const rows = ledger(report.data.canDo);
  const order = (content.data?.syllabus?.defaultOrder ?? []) as readonly string[];
  const done = course.data ? doneItems(course.data) : new Set<string>();
  const authored = new Set((content.data?.lessons ?? []).map((l) => l.id as string));
  const next = mapNextId(course.data?.next ?? null, plan.data?.mapItemId ?? null, authored, order);
  const unitTitle = new Map(
    (content.data?.syllabus?.units ?? []).map((u) => [u.id as string, u.title] as const),
  );
  const capTitle = new Map((content.data?.capstones ?? []).map((c) => [c.id as string, c.title] as const));
  const titles = lessonTitles(content.data?.syllabus ?? null);
  const placeOf = (source: string) => {
    const unit = sourceUnit(source);
    return capTitle.get(source) ?? (unitTitle.has(unit) ? `${unit} ${unitTitle.get(unit)}` : unit);
  };
  return (
    <>
      {rows.size === 0 && (
        <Card>
          <EmptyState title="Your first skill">
            Finish a lesson to see what you can play, hear or write and where you showed it.
          </EmptyState>
        </Card>
      )}
      {rows.size > 0 && (
        <p className="text-sm text-text-2">
          Emerging means you’ve started. For Solid, show each skill on two different days. Strong means it has
          stayed fresh for a month. Fading means a refresher may help. For listening skills with ear practice,
          aim for at least 85% on first tries to bring them back. Each row shows what led to its last recorded
          update. A lower practice score can leave a milestone in place.
        </p>
      )}
      {AREAS.map((area) => {
        const defs = content.data?.candos.filter((c) => c.area === area) ?? [];
        if (defs.length === 0) return null;
        const counts = ledgerCounts(defs, rows);
        // Statements from later in the course wait under "Later" (course progress decides; while it loads,
        // everything is in view).
        const split = course.data
          ? ledgerNow(defs, new Set(rows.keys()), order, done, next)
          : { now: defs.map((d) => d.id), later: [] };
        const byId = new Map(defs.map((d) => [d.id as string, d]));
        const item = (id: string) => {
          const d = byId.get(id);
          if (!d) return null;
          const e = rows.get(d.id);
          const status = e?.latest.status ?? "not-yet";
          return (
            <li key={d.id} className="flex items-center justify-between gap-3 py-2" data-cando={d.id}>
              <span className="min-w-0">
                <span className={clsx("block", !e && "text-text-2")}>{d.statement}</span>
                <span className="block text-sm text-text-3">
                  {e
                    ? `first shown ${formatDate(e.firstAt, true)} · latest from ${evidenceLine(e.latest, (x) => itemTitle(x, titles))}`
                    : placeOf(d.source)}
                </span>
              </span>
              <Chip tone={STATUS_TONE[status]} className="shrink-0">
                {status === "not-yet" ? (area === "sing" && quiet ? "waits for the mic" : "not yet") : status}
              </Chip>
            </li>
          );
        };
        return (
          <Card key={area} className="p-4" data-testid={`ledger-${area}`}>
            <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-3">
              <h2 className="text-h3">{AREA_LABEL[area]}</h2>
              <span className="text-sm text-text-3" data-testid={`ledger-${area}-counts`}>
                {counts.shown} of {counts.total} shown
                {counts.shown > 0 ? ` · ${counts.solid} solid or strong` : ""}
              </span>
            </div>
            {area === "sing" && quiet && (
              <p className="mb-1 text-sm text-text-2" data-testid="ledger-sing-quiet">
                Quiet mode is on. Singing waits for the microphone. You can keep listening and writing.
              </p>
            )}
            {split.now.length > 0 ? (
              <ul className="divide-y divide-border">{split.now.map(item)}</ul>
            ) : (
              <p className="text-sm text-text-2">The first of these comes later in the course.</p>
            )}
            {split.later.length > 0 && (
              <details className="mt-1 text-sm" data-testid={`ledger-${area}-later`}>
                <summary className="cursor-pointer py-1 text-text-2">
                  Later in the course ({split.later.length})
                </summary>
                <ul className="divide-y divide-border text-base">{split.later.map(item)}</ul>
              </details>
            )}
          </Card>
        );
      })}
    </>
  );
}

/**
 * Where a reached capstone milestone links on the album:
 * - Single-capstone milestone ("You can now compose a song." → C2): links to that specific track.
 * - Multi-capstone milestone ("Side A is complete", "You have completed Oak"): links to `/album`
 *   rather than picking the first matching track (`C0` / Intro).
 */
export function milestoneAlbumTarget(
  id: string,
  album: Album | undefined,
): { kind: "track"; track: AlbumTrack } | { kind: "album" } | null {
  const caps = milestoneById.get(id)?.when.capstones ?? [];
  if (caps.length === 0) return null;
  if (caps.length > 1) return { kind: "album" };
  const matches = (t: AlbumTrack) => t.capstoneId !== null && caps.includes(t.capstoneId);
  const track = album?.tracks.find(matches) ?? album?.shelf?.find(matches);
  return track ? { kind: "track", track } : null;
}

/** A milestone that a transcription ladder pass reaches counts graded passes only (wave4.md §5.4). */
function gradedOnly(id: string): boolean {
  const when = milestoneById.get(id)?.when;
  return !!when && (!!when.ladder || (when.anyOf ?? []).some((c) => !!c.ladder));
}

/** What backs a milestone (progress-model `milestoneEvidence`): each condition, met or still ahead. */
function useEvidence(m: MilestoneRow, album: Album | undefined) {
  const content = useContent();
  const course = useCourseProgress();
  const ladder = useLadder();
  const report = useProgressReport();
  const when = milestoneById.get(m.id)?.when;
  if (!when || !course.data) return [];
  const titles = lessonTitles(content.data?.syllabus ?? null);
  const canDoStatement = new Map(
    (content.data?.candos ?? []).map((c) => [c.id as string, c.statement] as const),
  );
  const canDoShown = report.data ? new Set(report.data.canDo.map((c) => c.candoId as string)) : undefined;
  return milestoneEvidence(when, {
    course: course.data,
    shelf: album?.shelf ?? [],
    gradedPasses: ladder.data?.gradedPasses ?? null,
    ...(canDoShown ? { canDoShown } : {}),
    reached: m.reachedAt !== null,
    titleOf: (x) => canDoStatement.get(x) ?? itemTitle(x, titles),
  });
}

function MilestoneItem({ m, tone }: { m: MilestoneRow; tone: "reached" | "next" | "ahead" }) {
  const album = useAlbum().data;
  const albumTarget = milestoneAlbumTarget(m.id, album);
  const graded = gradedOnly(m.id);
  const evidence = useEvidence(m, album);
  return (
    <li
      className={clsx(
        "flex flex-col gap-0.5",
        tone === "next" && "rounded-control border border-accent/50 bg-lane-in px-3 py-2",
      )}
      data-milestone={m.id}
      data-state={tone}
    >
      <span className="flex items-baseline justify-between gap-2">
        <span className={clsx(tone === "ahead" ? "text-text-3" : "font-medium")}>{m.title}</span>
        <span className="shrink-0 text-sm text-text-3">
          {m.reachedAt ? formatDate(m.reachedAt, true) : tone === "next" ? "next" : ""}
        </span>
      </span>
      {tone !== "ahead" && (
        <span className="text-sm text-text-2">
          {tone === "next" && m.id === "ms.01"
            ? "Release Intro, the first capstone, with a backbeat, steady hi-hats and a fill."
            : m.description}
        </span>
      )}
      {tone !== "ahead" && evidence.length > 0 && (
        <ul
          className="mt-0.5 flex flex-col gap-0.5 text-sm"
          aria-label="What shows it"
          data-testid="milestone-evidence"
        >
          {evidence.map((e) => (
            <li key={e.id} className="flex items-baseline gap-1.5" data-met={e.met}>
              <span aria-hidden className={clsx("shrink-0", e.met ? "text-accent" : "text-text-3")}>
                {e.met ? "✓" : "○"}
              </span>
              <span className={clsx("min-w-0", e.met ? "text-text-2" : "text-text-3")}>
                {e.label}: {e.detail}
              </span>
            </li>
          ))}
        </ul>
      )}
      {(graded || (albumTarget && m.reachedAt)) && tone !== "ahead" && (
        <span className="flex flex-wrap items-center gap-2 text-sm">
          {graded && (
            <Chip
              tone="neutral"
              title="Only a graded ladder pass counts: 85% or better, with nothing revealed."
              data-testid="graded-pass-flag"
            >
              Graded pass
            </Chip>
          )}
          {albumTarget &&
            m.reachedAt &&
            (albumTarget.kind === "track" ? (
              <Link
                to="/album/$trackId"
                params={{ trackId: albumTarget.track.id }}
                className="text-link underline-offset-2 hover:underline"
              >
                {albumTarget.track.shelved ? "On the Shelf" : "On your album"}: {albumTarget.track.title}
              </Link>
            ) : (
              <Link to="/album" className="text-link underline-offset-2 hover:underline">
                On your album
              </Link>
            ))}
        </span>
      )}
    </li>
  );
}

function Milestones({ milestones }: { milestones: readonly MilestoneRow[] }) {
  const t = milestoneTimeline(milestones);
  return (
    <div className="flex flex-col gap-3">
      {t.reached.length === 0 && t.next && <p className="text-sm text-text-2">No milestones reached yet.</p>}
      {t.reached.length > 0 && (
        <ol className="flex flex-col gap-2" aria-label="Reached">
          {t.reached.map((m) => (
            <MilestoneItem key={m.id} m={m} tone="reached" />
          ))}
        </ol>
      )}
      {t.next && (
        <ol aria-label="Next">
          <MilestoneItem m={t.next} tone="next" />
        </ol>
      )}
      {t.ahead.length > 0 && (
        <details className="text-sm">
          <summary className="cursor-pointer text-text-2">Later ({t.ahead.length})</summary>
          <ol className="mt-2 flex flex-col gap-1.5">
            {t.ahead.map((m) => (
              <MilestoneItem key={m.id} m={m} tone="ahead" />
            ))}
          </ol>
        </details>
      )}
    </div>
  );
}

/**
 * The transcription ladder (contracts §2.9): where the learner stands, and what each rung lets them say. Shown once
 * the gym is open (U07.L01); a rung is reached by a graded pass only.
 */
function LadderCard() {
  const ladder = useLadder();
  const gym = useGymPlan();
  if (!ladder.data) return null;
  const passes = Object.values(ladder.data.gradedPasses).some((n) => n > 0);
  if (!gym.data?.active && ladder.data.history.length === 0 && !passes) return null;
  const rungs = ladderRungs(ladder.data);
  const r = ladder.data.realism as 0 | 1 | 2 | 3 | 4;
  return (
    <Card className="p-4" data-testid="progress-ladder">
      <h2 className="mb-1 text-h3">Transcription ladder</h2>
      <p className="mb-3 text-sm text-text-2">
        Level {ladder.data.level} at R{r}: {REALISM_LINES[r]}.
      </p>
      <ol className="flex flex-col gap-2">
        {rungs.map((g) => (
          <li
            key={g.level}
            className={clsx(
              "flex flex-col gap-0.5",
              g.current && "rounded-control border border-accent/50 bg-lane-in px-3 py-2",
            )}
            data-rung={g.level}
            data-state={g.reached ? "reached" : g.current ? "current" : "ahead"}
          >
            <span className="flex items-baseline justify-between gap-2">
              <span className={clsx(g.reached || g.current ? "font-medium" : "text-text-3")}>
                L{g.level} · {g.name}
              </span>
              <span className="shrink-0 text-sm text-text-3">
                {g.passes > 0
                  ? `${g.passes} graded ${g.passes === 1 ? "pass" : "passes"}`
                  : g.current
                    ? "your level"
                    : ""}
              </span>
            </span>
            {g.passes > 0 ? (
              <span className="flex flex-wrap items-center gap-2 text-sm text-text-2">
                {g.claim}
                <Chip tone="accent" data-testid="graded-pass-flag">
                  Graded pass
                </Chip>
              </span>
            ) : g.creditFrom !== null ? (
              <span className="text-sm text-text-2">
                Credit from L{g.creditFrom} · {LADDER_CLAIMS[g.creditFrom].name}
              </span>
            ) : null}
          </li>
        ))}
      </ol>
      <p className="mt-2 text-sm text-text-3">
        Only a graded pass counts: 85% or better with nothing revealed. Your own recordings are self-assessed
        and sit in Transcribe.
      </p>
    </Card>
  );
}

function TimeCard({ days, today }: { days: Parameters<typeof practiceTime>[0]; today: string }) {
  const t = practiceTime(days, today);
  const recent = Array.from({ length: 14 }, (_, i) => {
    const date = new Date(Date.parse(`${today}T12:00:00Z`) - (13 - i) * 86400000);
    const day = date.toISOString().slice(0, 10);
    const minutes = days.find((d) => d.day === day)?.minutes ?? 0;
    return {
      day,
      minutes,
      label: date.toLocaleDateString(undefined, {
        weekday: "short",
        day: "numeric",
        month: "short",
        timeZone: "UTC",
      }),
    };
  });
  const peak = Math.max(1, ...recent.map((d) => d.minutes));
  const stats = [
    { label: "Last 7 days", value: formatMinutes(t.last7) },
    { label: "Last 4 weeks", value: formatMinutes(t.last28) },
    { label: "Last 52 weeks", value: formatMinutes(t.totalMinutes) },
    { label: "Days practised", value: String(t.daysPractised) },
  ];
  return (
    <Card className="p-4" data-testid="progress-time">
      <h2 className="mb-2 text-h3">Time in sessions</h2>
      <dl className="grid grid-cols-2 gap-3">
        {stats.map((s) => (
          <div key={s.label}>
            <dt className="text-sm text-text-2">{s.label}</dt>
            <dd className="font-display text-h3 tabular-nums">{s.value}</dd>
          </div>
        ))}
      </dl>
      {recent.some((d) => d.minutes > 0) && (
        <figure className="my-4 space-y-2 border-y border-border py-3">
          <figcaption className="flex items-baseline justify-between gap-2 text-sm text-text-2">
            <span>Minutes per day · last two weeks</span>
            <span className="shrink-0 text-xs text-text-3 tabular-nums" data-testid="time-peak">
              Peak {formatMinutes(peak)}
            </span>
          </figcaption>
          <ol className="flex h-16 items-end gap-1">
            {recent.map(({ day, label, minutes }) => (
              <li
                className={clsx("flex-1 rounded-t-sm", minutes === 0 ? "bg-border" : "bg-accent")}
                style={{ height: minutes === 0 ? "2px" : `${Math.max(5, (minutes / peak) * 100)}%` }}
                key={day}
                title={`${label} · ${formatMinutes(minutes)}`}
              >
                <span className="sr-only">
                  {label} · {formatMinutes(minutes)}
                </span>
              </li>
            ))}
          </ol>
          <div aria-hidden className="flex justify-between text-xs text-text-3">
            <span>{recent[0]?.label}</span>
            <span>Today</span>
          </div>
        </figure>
      )}
      <p className="mt-2 text-sm text-text-3">
        This counts active minutes in finished sessions. You’ll find separate listening results under your
        goals.
      </p>
      <Link
        to="/progress/sessions"
        className="mt-2 inline-block text-sm text-link underline-offset-2 hover:underline"
        data-testid="progress-sessions-link"
      >
        Compare session times with your plan
      </Link>
    </Card>
  );
}

/** Summary line above the weekly-rhythm strip, avoiding duplicating "Longest run" when `streakLine` includes it. */
export function rhythmSummaryLine(
  summary: Parameters<typeof streakLine>[0],
  lastClosed: Parameters<typeof streakLine>[1],
): string {
  const line = streakLine(summary, lastClosed);
  const longest = line.includes("Longest run:") ? "" : ` · longest ${summary.longestWeeks}`;
  const rests = restsLine(summary);
  return `${line}${longest}${rests ? ` · ${rests}` : ""}`;
}

export function ProgressPage() {
  usePageTitle("Progress");
  const report = useProgressReport();
  const streak = useStreak(52);
  const lastClosed = streak.data?.weeks.filter((w) => w.status !== "open").at(-1) ?? null;
  const boot = useBootstrap();
  const today = boot.data?.day ?? null;
  // Wave 6: where the core stands (`CourseProgress.core`). Once its lessons are done there is no map left to
  // estimate: the pace line gives way to what is left to release, then to nothing (END.md `progress`).
  const course = useCourseProgress();
  const core = course.data?.core ?? "in-progress";
  const completion = useCompletionWhen(core);
  const ending = progressEnding(completion.data);
  const left = leftToRelease(completion.data);
  // Wave 7: once the core is complete, the whole course (the tracks) is what a pace can still estimate. The count
  // is the core's 185 and each track's own (`TrackState.sessionsDone`); `course.whole` is read once it is complete.
  const whole = useWholeCourseWhen({ course: course.data?.course });
  const courseEnd = courseEndEntry(whole.data);
  const coursePace =
    core === "complete"
      ? coursePaceLine(
          whole.data ?? {
            stage: course.data?.course ?? "in-progress",
            sessionsDone:
              COURSE_SESSIONS.core + (course.data?.tracks ?? []).reduce((n, t) => n + t.sessionsDone, 0),
            sessionsTotal: COURSE_SESSIONS.total,
          },
          report.data?.paceEstimate?.sessionsPerWeek ?? null,
          today,
          formatMonth,
        )
      : null;
  return (
    <Page className="@container">
      <PageHeader
        title="Progress"
        sub={
          core === "lessons-done"
            ? (left ?? "The lessons of the core are done.")
            : core === "complete" && coursePace
              ? coursePace
              : core !== "complete" && report.data?.paceEstimate
                ? `At ${report.data.paceEstimate.sessionsPerWeek} sessions a week you'll finish the core around ${formatMonth(report.data.paceEstimate.coreDoneBy)}.`
                : "See what you’ve learned and where you last used it."
        }
      />
      <div className="grid items-start gap-5 @[52rem]:grid-cols-3">
        <section
          aria-label="Course and can-do ledger"
          className="flex min-w-0 flex-col gap-4 @[52rem]:col-span-2"
        >
          {courseEnd && <CourseEndCard entry={courseEnd} />}
          {ending && <EndingEntry ending={ending} />}
          <CourseCard />
          <TracksProgressCard />
          <section id="ledger" aria-label="Can-do ledger" className="flex flex-col gap-4 scroll-mt-6">
            <Ledger />
          </section>
        </section>
        <aside
          className="flex flex-col gap-4 @[52rem]:sticky @[52rem]:top-6 @[52rem]:max-h-[calc(100dvh-var(--oak-topbar-h)-3rem)] @[52rem]:overflow-y-auto"
          aria-label="Time, rhythm and milestones"
        >
          {streak.data && today ? (
            <TimeCard days={streak.data.days} today={today} />
          ) : streak.isError ? null : (
            <Skeleton className="h-32 w-full" />
          )}
          <Card className="p-4" data-testid="progress-rhythm">
            <h2 className="mb-2 text-h3">Weekly rhythm</h2>
            {streak.data ? (
              <>
                <p className="mb-2 text-sm text-text-2">
                  {rhythmSummaryLine(streak.data.summary, lastClosed)}
                </p>
                {streak.data.weeks.length === 0 ? (
                  <p className="text-sm text-text-3">Your first week fills in as you practise.</p>
                ) : (
                  <>
                    <ol aria-label="Weeks, oldest first" className="flex flex-wrap gap-1">
                      {streak.data.weeks.map((w) => (
                        <li
                          key={w.weekStart}
                          title={`Week of ${w.weekStart}: ${w.qualifyingDays} of ${w.goal} days, ${weekStatusLabel(w)}`}
                          className={clsx(
                            "size-3.5 rounded-sm",
                            w.status.startsWith("met")
                              ? "bg-accent"
                              : w.status === "paused"
                                ? "bg-surface-2"
                                : w.status === "open" || w.status === "tie-open"
                                  ? "border border-accent/60"
                                  : "bg-border",
                          )}
                        >
                          <span className="sr-only">
                            Week of {w.weekStart}: {weekStatusLabel(w)}
                          </span>
                        </li>
                      ))}
                    </ol>
                    <ul
                      aria-label="Weekly rhythm legend"
                      data-testid="rhythm-legend"
                      className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-text-3"
                    >
                      <li className="inline-flex items-center gap-1">
                        <span aria-hidden className="inline-block size-2.5 rounded-sm bg-accent" />
                        Goal met
                      </li>
                      <li className="inline-flex items-center gap-1">
                        <span
                          aria-hidden
                          className="inline-block size-2.5 rounded-sm border border-accent/60"
                        />
                        This week
                      </li>
                      <li className="inline-flex items-center gap-1">
                        <span aria-hidden className="inline-block size-2.5 rounded-sm bg-surface-2" />
                        Paused
                      </li>
                      <li className="inline-flex items-center gap-1">
                        <span aria-hidden className="inline-block size-2.5 rounded-sm bg-border" />
                        Missed
                      </li>
                    </ul>
                  </>
                )}
              </>
            ) : streak.isError ? (
              <ErrorState error={streak.error} onRetry={() => void streak.refetch()} />
            ) : (
              <Skeleton className="h-16 w-full" />
            )}
          </Card>
          <GoalGlance />
          <LadderCard />
          <MelodyProgress />
          {today && <WritingProgress today={today} />}
          <Card className="p-4" data-testid="progress-milestones">
            <h2 className="mb-2 text-h3">Milestones</h2>
            {report.data ? (
              report.data.milestones.length === 0 ? (
                <p className="text-sm text-text-2">The course defines no milestones yet.</p>
              ) : (
                <Milestones milestones={report.data.milestones} />
              )
            ) : report.isError ? (
              <ErrorState error={report.error} onRetry={() => void report.refetch()} />
            ) : (
              <Skeleton className="h-20 w-full" />
            )}
          </Card>
        </aside>
      </div>
    </Page>
  );
}
