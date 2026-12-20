// The Oak (skill map v1, ux §5.2, contracts §4 and §7.10). Three views: Tree (the skill graph by strand and
// unit, shaded by the server's mastery and freshness), Course (units and lessons with their status) and
// Leaves (a sortable table of every skill). The Tree is the illustrated Oak (Wave 7, app/src/map/illustrated).
import { type CapstoneStatus, type CheckpointMeta, checkpointRouteParam } from "@oak/api";
import { createFileRoute, Link, useLocation, useNavigate } from "@tanstack/react-router";
import { clsx } from "clsx";
import { GitBranch } from "lucide-react";
import { Fragment, useEffect } from "react";
import { z } from "zod";
import { checkpointPercent } from "../lesson/checkpoint/model.ts";
import { lessonTitles } from "../lib/content-model.ts";
import { usePageTitle } from "../lib/nav.ts";
import { StudyLink } from "../listen/StudyRoom.tsx";
import { capstonesByUnit } from "../map/course-capstones.ts";
import { LeavesTable, NextActivity, OakTree, useOak } from "../map/index.ts";
import { countLeaves } from "../map/state.ts";
import { isWritten } from "../session/edge.ts";
import { itemTitle } from "../session/titles.ts";
import { waitingLines } from "../session/tracks-day.ts";
import { Card, Chip, EmptyState, Page, PageHeader } from "../ui/kit/basics.tsx";
import { ErrorState, LoadingState } from "../ui/kit/QueryState.tsx";
import { Tabs } from "../ui/kit/Tabs.tsx";
import { UnitPrint } from "../ui/prints/UnitPrint.tsx";

const searchSchema = z.object({
  view: z.enum(["tree", "course", "leaves"]).catch("tree"),
  leaf: z.string().max(12).optional().catch(undefined),
});

export const Route = createFileRoute("/oak")({
  validateSearch: (s) => searchSchema.parse(s),
  component: OakPage,
});

const STATUS_TEXT: Record<string, string> = {
  completed: "done",
  in_progress: "in progress",
  available: "open",
  locked: "not open yet",
};

const CP_STATUS_TEXT: Record<string, string> = {
  passed: "passed",
  "soft-passed": "continued with practice",
  failed: "retake open",
  open: "open",
  locked: "not open yet",
};

const CAP_STATUS_TEXT: Record<string, string> = {
  released: "released",
  in_progress: "in progress",
  open: "open",
  locked: "not open yet",
};

function jumpTo(unit: string) {
  const card = document.getElementById(`unit-${unit}`);
  card?.focus({ preventScroll: true });
  card?.scrollIntoView({ block: "start" });
}
function CourseView() {
  const { content, progress, model } = useOak();
  const hash = useLocation({ select: (location) => location.hash });
  const ready = !!content.data?.syllabus && !progress.isPending;
  // The target may be mounted after the router handles a fragment link or reload.
  useEffect(() => {
    if (!ready || !hash.startsWith("unit-")) return;
    const frame = requestAnimationFrame(() => jumpTo(hash.slice("unit-".length)));
    return () => cancelAnimationFrame(frame);
  }, [ready, hash]);
  if (content.isError) return <ErrorState error={content.error} onRetry={() => void content.refetch()} />;
  if (content.isPending || progress.isPending) return <LoadingState rows={4} label="Loading the course" />;
  const units = content.data?.syllabus?.units ?? [];
  const titles = lessonTitles(content.data?.syllabus ?? null);
  if (units.length === 0)
    return (
      <EmptyState title="No course content">
        The syllabus is empty. Run <code>bun run content:build</code> and reload.
      </EmptyState>
    );
  const status = new Map(progress.data?.lessons.map((l) => [l.lessonId, l.status]) ?? []);
  const cpStatus = new Map(progress.data?.checkpoints.map((c) => [c.cpId, c]) ?? []);
  const capStatus = new Map<string, Pick<CapstoneStatus, "status" | "sessionsDone" | "sessionsTotal">>();
  for (const c of progress.data?.capstones ?? []) capStatus.set(c.capstoneId, c);
  for (const t of progress.data?.tracks ?? []) {
    for (const c of t.capstones ?? []) {
      if (!capStatus.has(c.capstoneId))
        capStatus.set(c.capstoneId, { status: c.status, sessionsDone: 0, sessionsTotal: 0 });
    }
  }
  const checkpointsByUnit = new Map<string, CheckpointMeta[]>();
  for (const cp of content.data?.checkpoints ?? []) {
    const unit = cp.covers.at(-1);
    if (!unit) continue;
    const list = checkpointsByUnit.get(unit) ?? [];
    list.push(cp);
    checkpointsByUnit.set(unit, list);
  }
  const unitCapstonesMap = capstonesByUnit(
    content.data?.capstones ?? [],
    content.data?.checkpoints ?? [],
    content.data?.syllabus,
  );
  // What the Oak calls next (an unwritten lesson gives way to today's written item, use-oak.ts).
  const next = model?.next.sessionId ?? progress.data?.next ?? null;
  // Wave 6: the advanced tracks follow the core as branches, each under its own header with its honest line.
  const branchOf = new Map((model?.tracks ?? []).map((t) => [t.trackId as string, t]));
  const seenTracks = new Set<string>();
  return (
    <div className="@container flex flex-col gap-4">
      <div className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-3 border-b border-border bg-bg py-3">
        <label className="flex max-w-full items-center gap-3 text-sm font-medium">
          <span className="shrink-0">Jump to</span>
          <select
            className="min-w-0 rounded-control border border-control-border bg-control px-2 py-1.5 font-normal"
            value=""
            onChange={(e) => jumpTo(e.target.value)}
          >
            <option value="" disabled>
              Choose a unit
            </option>
            {units.map((u) => (
              <option key={u.id} value={u.id}>
                {u.id} · {u.title}
              </option>
            ))}
          </select>
        </label>
        {model?.next.sessionId && model.next.kind !== "lesson" && <NextActivity model={model} />}
        {next && units.some((u) => u.id === next.split(".")[0]) && (
          <button
            type="button"
            className="text-sm font-medium text-link hover:underline"
            onClick={() => jumpTo(next.split(".")[0] ?? "")}
          >
            Show current unit
          </button>
        )}
      </div>
      {progress.isError && (
        <p className="text-sm text-text-2" role="status">
          Lesson progress is unavailable right now; showing the course without it.
        </p>
      )}
      {units.map((u) => {
        const p = model?.units.get(u.id);
        const branch = u.track !== "core" ? (branchOf.get(u.track) ?? null) : null;
        const header = branch && !seenTracks.has(u.track) ? branch : null;
        if (u.track !== "core") seenTracks.add(u.track);
        const firstTrack = header !== null && seenTracks.size === 1;
        // On an open branch the header says what is written; its lessons carry no chip each.
        const unwrittenBranch =
          branch?.open === true &&
          branch.next === null &&
          model &&
          !u.lessons.some((l) => isWritten(l.id, model.authored));
        const sideLessons = u.lessons.filter((l) => l.side);
        const taken = sideLessons.filter((l) => status.get(l.id) === "completed").length;
        const unitCheckpoints = checkpointsByUnit.get(u.id) ?? [];
        const unitCapstones = unitCapstonesMap.get(u.id) ?? [];
        return (
          <Fragment key={u.id}>
            {firstTrack && (
              <div className="mt-4 border-t border-border pt-4" data-testid="course-tracks">
                <h2 className="text-h2">Tracks</h2>
                <p className="text-sm text-text-2">
                  Branches off the core. The core stays your path; a track is never required.
                </p>
              </div>
            )}
            {header && (
              <div
                className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5"
                data-testid="course-branch"
                data-track={header.trackId}
                data-open={header.open}
              >
                <h3 className="flex items-center gap-1.5 text-h3">
                  <GitBranch
                    aria-hidden
                    className={clsx("size-4", header.open ? "text-accent" : "text-text-3")}
                  />
                  {header.title}
                </h3>
                <Chip tone={header.open ? "accent" : "neutral"}>{header.open ? "open" : "ahead"}</Chip>
                {model && <NextActivity model={model} branch={header} />}
                {/* Wave 7: what a closed gate of the track holds back, one line each (never a count). */}
                {waitingLines(
                  {
                    status: header.open ? "open" : "locked",
                    gates: header.gates.map((g) => ({ ...g, open: g.met })),
                  },
                  (id) => itemTitle(id, titles),
                ).map((w) => (
                  <span
                    key={w}
                    className="basis-full text-sm text-text-3"
                    data-testid="course-branch-waiting"
                  >
                    {w}
                  </span>
                ))}
              </div>
            )}
            <Card
              id={`unit-${u.id}`}
              role="group"
              aria-labelledby={`unit-title-${u.id}`}
              tabIndex={-1}
              className={clsx("flex scroll-mt-24 items-start gap-5 p-4", p?.current && "border-accent-2")}
            >
              <UnitPrint
                unit={u.id}
                className="hidden w-[17%] max-w-48 shrink-0 overflow-hidden rounded-control @[40rem]:block"
              />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h2
                    id={`unit-title-${u.id}`}
                    className="mb-2 flex flex-wrap items-baseline gap-x-2 text-h3"
                  >
                    <span className="font-mono text-sm text-text-3">{u.id}</span>
                    {u.title}
                    {progress.data && p && p.total > 0 && !unwrittenBranch && (
                      <span className="text-sm font-normal text-text-2">
                        {p.done} of {p.total} done
                      </span>
                    )}
                  </h2>
                  {u.id !== "U00" && <StudyLink unitId={u.id} compact />}
                </div>
                {progress.data && p && sideLessons.length > 0 && !unwrittenBranch && (
                  <p className="mb-3 text-sm text-text-2">
                    {taken} side {taken === 1 ? "lesson" : "lessons"} taken · {p.done - taken} of{" "}
                    {p.total - sideLessons.length} later lessons done. The side lessons are optional for the
                    core. You need all four for the sound checkpoint.
                  </p>
                )}
                {u.id === "J2" && progress.data && !unwrittenBranch && (
                  <p className="mb-3 text-sm text-text-2">
                    Chord-Scales can wait until after the first jazz checkpoint. It’s part of the second jazz
                    checkpoint.
                  </p>
                )}
                <ol className="grid gap-x-4 gap-y-1.5 @[44rem]:grid-cols-2">
                  {u.lessons.map((l) => {
                    const st = status.get(l.id) ?? "locked";
                    return (
                      <li key={l.id} className="flex items-center gap-2">
                        <span
                          aria-hidden
                          className={clsx(
                            "size-2.5 shrink-0 rounded-full",
                            st === "completed"
                              ? "bg-accent"
                              : st === "in_progress"
                                ? "bg-accent-2"
                                : st === "available"
                                  ? "border border-accent"
                                  : "bg-border",
                          )}
                        />
                        {st === "locked" || (model && !isWritten(l.id, model.authored)) ? (
                          <span className="text-text-3">{l.title}</span>
                        ) : (
                          <Link
                            to="/learn/$lessonId"
                            params={{ lessonId: l.id }}
                            search={{ from: "map" }}
                            className="text-link"
                          >
                            {l.title}
                          </Link>
                        )}
                        <span className={branch ? "shrink-0 text-xs text-text-3" : "sr-only"}>
                          {STATUS_TEXT[st] ?? st}
                        </span>
                        {next === l.id && <Chip tone="amber">next</Chip>}
                        {st !== "locked" &&
                          st !== "completed" &&
                          !unwrittenBranch &&
                          model &&
                          !isWritten(l.id, model.authored) && <Chip>being written</Chip>}
                        {l.optional && <Chip>optional</Chip>}
                      </li>
                    );
                  })}
                </ol>
                {(unitCheckpoints.length > 0 || unitCapstones.length > 0) && (
                  <ul className="mt-3 flex flex-col gap-1.5 border-t border-border pt-2.5">
                    {unitCheckpoints.map((cp) => {
                      const c = cpStatus.get(cp.id);
                      const st = c?.status ?? "locked";
                      const done = st === "passed" || st === "soft-passed";
                      const scoreText =
                        c?.lastScore !== null && c?.lastScore !== undefined
                          ? ` · ${checkpointPercent(c.lastScore)}`
                          : "";
                      return (
                        <li
                          key={cp.id}
                          className="flex flex-wrap items-center gap-2 text-sm"
                          data-testid="course-checkpoint"
                          data-checkpoint={cp.id}
                          data-status={st}
                        >
                          <span
                            aria-hidden
                            className={clsx(
                              "size-2.5 shrink-0 rounded-full",
                              done
                                ? "bg-accent"
                                : st === "failed"
                                  ? "bg-accent-2"
                                  : st === "open"
                                    ? "border border-accent"
                                    : "bg-border",
                            )}
                          />
                          {st === "locked" ? (
                            <span className="text-text-3">Checkpoint · {cp.title}</span>
                          ) : (
                            <Link
                              to="/checkpoint/$unitId"
                              params={{ unitId: checkpointRouteParam(cp.id) }}
                              className="font-medium text-link underline-offset-2 hover:underline"
                            >
                              Checkpoint · {cp.title}
                            </Link>
                          )}
                          <span className="text-xs text-text-2">
                            {CP_STATUS_TEXT[st] ?? st}
                            {scoreText}
                          </span>
                          {next === cp.id && <Chip tone="amber">next</Chip>}
                        </li>
                      );
                    })}
                    {unitCapstones.map((cap) => {
                      const c = capStatus.get(cap.id);
                      const st = c?.status ?? "locked";
                      const sessionsText =
                        st === "in_progress" && c && c.sessionsTotal > 0
                          ? ` · ${c.sessionsDone} of ${c.sessionsTotal} sessions`
                          : "";
                      return (
                        <li
                          key={cap.id}
                          className="flex flex-wrap items-center gap-2 text-sm"
                          data-testid="course-capstone"
                          data-capstone={cap.id}
                          data-status={st}
                        >
                          <span
                            aria-hidden
                            className={clsx(
                              "size-2.5 shrink-0 rounded-full",
                              st === "released"
                                ? "bg-accent"
                                : st === "in_progress"
                                  ? "bg-accent-2"
                                  : st === "open"
                                    ? "border border-accent"
                                    : "bg-border",
                            )}
                          />
                          {st === "locked" ? (
                            <span className="text-text-3">Capstone · {cap.title}</span>
                          ) : (
                            <Link
                              to="/capstone/$id"
                              params={{ id: cap.id }}
                              className="font-medium text-link underline-offset-2 hover:underline"
                            >
                              Capstone · {cap.title}
                            </Link>
                          )}
                          <span className="text-xs text-text-2">
                            {CAP_STATUS_TEXT[st] ?? st}
                            {sessionsText}
                          </span>
                          {next?.startsWith(`${cap.id}.`) && <Chip tone="amber">next</Chip>}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </Card>
          </Fragment>
        );
      })}
    </div>
  );
}

function OakPage() {
  usePageTitle("The Oak");
  const { view, leaf } = Route.useSearch();
  const navigate = useNavigate({ from: "/oak" });
  const { model, map } = useOak();
  const counts = model
    ? countLeaves(
        model.graph.nodes.map((n) => n.id),
        model.states,
      )
    : null;
  const sub =
    counts && map.data
      ? `${counts.grown} of ${counts.total} leaves grown${
          counts.byStatus.introduced > 0 ? `, ${counts.byStatus.introduced} introduced` : ""
        }.${
          counts.drying > 0
            ? ` ${counts.drying} ${counts.drying === 1 ? "is" : "are"} in today's warm-up.`
            : ""
        }`
      : "Every skill in the course, from first pulse to reharmonization.";
  return (
    <Page
      width="full"
      className={clsx("max-w-[1600px] pt-5 pb-4", view === "tree" && "flex h-full flex-col")}
    >
      <PageHeader
        title="The Oak"
        sub={sub}
        actions={
          <Tabs
            label="View"
            value={view}
            onChange={(v) => void navigate({ search: { view: v } })}
            items={[
              { value: "tree", label: "Tree" },
              { value: "course", label: "Course" },
              { value: "leaves", label: "Leaves" },
            ]}
          />
        }
      />
      {view === "tree" && <OakTree key={leaf ?? "tree"} leaf={leaf ?? null} />}
      {view === "course" && <CourseView />}
      {view === "leaves" && <LeavesTable />}
    </Page>
  );
}
