import type { Goal, GoalStep, GoalUpdate } from "@oak/api";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { ArrowRight, CircleCheck, Target } from "lucide-react";
import { useState } from "react";
import { errorWords } from "../lib/error-words.ts";
import {
  apiKey,
  apiQuery,
  useAlbum,
  useApiMutation,
  useSketches,
  useTranscriptions,
} from "../lib/queries.ts";
import { TryMelody } from "../listen/StudyRoom.tsx";
import { templateSketchBody, templateTitle } from "../studio/templates.ts";
import { useStartSketch } from "../studio/use-start-sketch.ts";
import { Button, buttonClass } from "../ui/kit/Button.tsx";
import { Card, Progress } from "../ui/kit/basics.tsx";
import { toast, useToasts } from "../ui/kit/Toast.tsx";
import {
  canUseStarterTune,
  copyFromRecording,
  goalCount,
  linkRecording,
  nextStep,
  type ProjectPlace,
  places,
  projectAt,
  projectCuts,
  recordingOf,
} from "./model.ts";
import { ProjectPrompt } from "./ProjectPrompt.tsx";
import { covers } from "./RecordShelf.tsx";
import { records } from "./records.ts";

// Keep the specific project when several use the same destination or sketch.
// This belongs to the navigation, never the saved goal or the learner's pin.
declare module "@tanstack/react-router" {
  interface HistoryState {
    projectGoal?: string;
  }
}

export function useGoals(enabled = true) {
  return useQuery({ ...apiQuery("goals.list"), enabled, staleTime: 0, refetchOnWindowFocus: true });
}

export function useGoalAt(place: ProjectPlace, enabled = true) {
  const goals = useGoals(enabled);
  const requested = useRouterState({ select: (s) => s.location.state.projectGoal });
  return enabled ? projectAt(goals.data?.items ?? [], place, requested) : undefined;
}
export function useChangeGoal(goal: Goal, fromProject = false) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [pending, setPending] = useState<GoalStep[] | null>(null);
  const change = useApiMutation("goals.update", ["goals.list"], {
    // Invalidating goals can unmount a finished step before a per-call
    // mutate callback runs. Announce the saved result from the hook.
    onSuccess: (updated) => {
      if (updated.progress <= goal.progress) return;
      if (updated.progress === updated.total) toast.success("Goal reached", updated.title);
      else if (fromProject) {
        const next = nextStep(updated);
        if (next)
          useToasts.getState().push({
            tone: "success",
            title: "Step finished",
            body: `Next in ${places[next.destination].label} · ${next.text}`,
            timeoutMs: 6500,
            action: {
              label: "All goals",
              run: () => void navigate({ to: "/goals", hash: `goal-${goal.id}` }),
            },
          });
      }
    },
    onError: (e) => {
      toast.error("Goal wasn’t updated", errorWords(e));
      void qc.invalidateQueries({ queryKey: apiKey("goals.list") });
    },
  });
  return {
    busy: change.isPending || !!pending,
    steps: pending ?? goal.steps,
    save: (fields: Omit<GoalUpdate, "revision">) => {
      if (fields.steps) setPending(fields.steps);
      change.mutate(
        { params: { id: goal.id }, body: { revision: goal.revision, ...fields } },
        {
          onSettled: () => setPending(null),
        },
      );
    },
  };
}

function StartSketch({ goal }: { goal: Goal }) {
  const navigate = useNavigate();
  const sketches = useSketches();
  const create = useStartSketch();
  const link = useApiMutation("goals.update", ["goals.list"]);
  const track = records.find((r) => r.id === goal.source);
  if (!track) return null;
  const start = async () => {
    let id: string;
    try {
      const title = templateTitle(track.name, sketches.data?.items ?? []);
      const saved = await create.mutateAsync({
        body: templateSketchBody(track, title, null),
        bars: track.bars,
      });
      id = saved.sketch.id;
    } catch (e) {
      toast.error("Sketch wasn’t created", errorWords(e));
      return;
    }
    try {
      await link.mutateAsync({ params: { id: goal.id }, body: { revision: goal.revision, sketchId: id } });
    } catch {
      toast.info("Your sketch is in Studio", "Edit the goal to link it to your sketch.");
    }
    void navigate({ to: "/studio/$sketchId", params: { sketchId: id }, state: { projectGoal: goal.id } });
  };
  return (
    <Button
      variant="secondary"
      disabled={sketches.isPending}
      loading={create.isPending || link.isPending}
      onClick={() => void start()}
    >
      Create {track.name} sketch <ArrowRight aria-hidden className="size-4" />
    </Button>
  );
}

function SketchLink({ goalId, sketchId }: { goalId: string; sketchId: string }) {
  const archived = useSketches().data?.items.find((s) => s.id === sketchId)?.archived;
  return (
    <Link
      className={buttonClass()}
      to="/studio/$sketchId"
      params={{ sketchId }}
      state={{ projectGoal: goalId }}
    >
      {archived ? "Open archived sketch" : "Open sketch"} <ArrowRight aria-hidden className="size-4" />
    </Link>
  );
}

function AlbumLinks({
  goalId,
  sketchId,
  inAlbum = false,
}: {
  goalId: string;
  sketchId: string;
  inAlbum?: boolean;
}) {
  const album = useAlbum();
  const songs = useQuery(apiQuery("songs.list"));
  const cuts =
    album.data && songs.data
      ? projectCuts(
          album.data,
          new Set(
            songs.data.items.flatMap((s) =>
              s.releases.map((r) => r.albumTrackId).filter((id): id is string => !!id),
            ),
          ),
          sketchId,
        )
      : [];
  if (!inAlbum && cuts.length !== 1)
    return (
      <Link className={buttonClass()} to="/album" state={{ projectGoal: goalId }}>
        Open Album <ArrowRight aria-hidden className="size-4" />
      </Link>
    );
  return cuts.map((cut) => (
    <Link
      key={cut.id}
      to="/album/$trackId"
      params={{ trackId: cut.id }}
      state={{ projectGoal: goalId }}
      className={buttonClass("secondary", "sm", "min-w-0 max-w-full")}
    >
      <span className="truncate">
        Open {cut.shelf ? "on the Shelf" : "track"} · {cut.title}
      </span>
      <ArrowRight aria-hidden className="size-4 shrink-0" />
    </Link>
  ));
}

function RecordingLink({ goal, id, toStudio }: { goal: Goal; id: string; toStudio: boolean }) {
  const list = useTranscriptions();
  const project = list.data?.items.find((t) => t.id === id && t.sourceKind === "own-audio");
  if (list.data && !project)
    return (
      <Link className={buttonClass()} to="/goals" hash={`goal-${goal.id}`}>
        Recording unavailable · View goal
      </Link>
    );
  return (
    <Link
      className={buttonClass("secondary", "sm", "min-w-0 max-w-full")}
      to="/transcribe/$projectId"
      params={{ projectId: id }}
      state={{ projectGoal: goal.id }}
    >
      <span className="truncate">
        {toStudio && project?.currentVersion ? "Copy to Studio from" : "Open transcription"}
        {project && ` · ${project.title}${project.audioId ? "" : " · audio removed"}`}
      </span>
      <ArrowRight aria-hidden className="size-4 shrink-0" />
    </Link>
  );
}

export function GoalLink({ goal, destination }: { goal: Goal; destination: GoalStep["destination"] }) {
  const place = places[destination];
  const recordingId = recordingOf(goal);
  if (recordingId && (destination === "transcribe" || (destination === "studio" && copyFromRecording(goal))))
    return <RecordingLink goal={goal} id={recordingId} toStudio={destination === "studio"} />;
  if (destination === "studio") {
    if (goal.sketchId) return <SketchLink goalId={goal.id} sketchId={goal.sketchId} />;
    if (goal.source) return <StartSketch goal={goal} />;
  }
  if (destination === "album" && goal.sketchId)
    return <AlbumLinks goalId={goal.id} sketchId={goal.sketchId} />;
  const link = (
    <Link className={buttonClass()} to={place.to} state={{ projectGoal: goal.id }}>
      Open {place.label} <ArrowRight aria-hidden className="size-4" />
    </Link>
  );
  if (destination === "transcribe" && canUseStarterTune(goal))
    return (
      <div className="flex flex-wrap gap-2">
        {link}
        <TryMelody goal={goal} />
      </div>
    );
  return link;
}

/** Keep both pieces reachable from a finished checklist and from the
 * last recall step. A recording may itself be the route into Studio. */
export function GoalActions({ goal, onToday = false }: { goal: Goal; onToday?: boolean }) {
  const step = nextStep(goal);
  const next = step?.destination ?? (goal.progress < goal.total ? "today" : null);
  const recording = recordingOf(goal);
  if (!next && !goal.sketchId && !recording) return null;
  return (
    <div className="flex flex-wrap gap-2">
      {onToday && step?.destination === "today" ? (
        <FinishStep key={goal.id} goal={goal} step={step} />
      ) : (
        next && <GoalLink goal={goal} destination={next} />
      )}
      {goal.sketchId && next !== "studio" && <GoalLink goal={goal} destination="studio" />}
      {recording && next !== "transcribe" && !(next === "studio" && copyFromRecording(goal)) && (
        <GoalLink goal={goal} destination="transcribe" />
      )}
    </div>
  );
}

type BeforeFinish = { saveBeforeFinish?: (() => Promise<boolean>) | undefined };

function FinishStep({ goal, step, saveBeforeFinish }: { goal: Goal; step: GoalStep } & BeforeFinish) {
  const change = useChangeGoal(goal, true);
  const [saving, setSaving] = useState(false);
  async function finish() {
    if (saveBeforeFinish) {
      setSaving(true);
      try {
        if (!(await saveBeforeFinish())) return;
      } finally {
        setSaving(false);
      }
    }
    change.save({ steps: goal.steps.map((s) => (s === step ? { ...s, done: true } : s)) });
  }
  return (
    <Button size="sm" loading={change.busy || saving} onClick={() => void finish()}>
      {saveBeforeFinish ? "Save version and finish step" : "Finish step"}
    </Button>
  );
}

export function GoalGlance({ onlyPinned = false }: { onlyPinned?: boolean } = {}) {
  const goals = useGoals();
  const today = useRouterState({ select: (s) => s.location.pathname === "/" });
  const requested = useRouterState({ select: (s) => s.location.state.projectGoal });
  if (!goals.data) return null;
  const g =
    (today &&
      requested &&
      goals.data.items.find((goal) => goal.id === requested && goal.kind === "project")) ||
    goals.data.items.find((goal) => goal.pinned);
  if (onlyPinned && !g) return null;
  const done = g?.total === g?.progress;
  const step = g && nextStep(g);
  return (
    <Card
      className={onlyPinned ? "mt-5 grid overflow-hidden @[46rem]:grid-cols-[32%_1fr]" : "overflow-hidden"}
      data-testid="goal-glance"
    >
      {g?.source && (
        <img
          src={covers[g.source]}
          alt=""
          className={onlyPinned ? "h-28 w-full object-cover @[46rem]:h-full" : "h-24 w-full object-cover"}
        />
      )}
      <div className={onlyPinned && !g?.source ? "col-span-full space-y-2.5 p-4" : "min-w-0 space-y-2.5 p-4"}>
        <Link to="/goals" className="flex items-center gap-2 text-sm font-semibold hover:underline">
          <Target className="size-4" aria-hidden />{" "}
          {g ? (g.pinned ? "Pinned goal" : "Project goal") : "Goals"}{" "}
          <ArrowRight className="ml-auto size-4" aria-hidden />
        </Link>
        {g ? (
          <>
            <h2 className="wrap-anywhere text-h3">{g.title}</h2>
            <div className="flex items-center gap-3">
              <Progress label={g.title} value={g.progress} max={g.total} />
              <span className="shrink-0 text-sm text-text-2">{goalCount(g)}</span>
            </div>
            {done ? (
              <>
                <p className="flex items-center gap-1 text-sm font-medium text-accent">
                  <CircleCheck aria-hidden className="size-4" />
                  Goal reached
                </p>
                <GoalActions goal={g} />
              </>
            ) : (
              step && (
                <>
                  <p className="wrap-anywhere text-sm text-text-2">
                    <ProjectPrompt text={step.text} goal={g} />
                  </p>
                  {today && step.destination === "today" ? (
                    <GoalActions goal={g} onToday />
                  ) : (
                    <GoalLink goal={g} destination={step.destination} />
                  )}
                </>
              )
            )}
          </>
        ) : (
          <p className="text-sm text-text-2">
            {goals.data.items.length
              ? "Pin a goal to see your next step here."
              : "Write your own tune, transcribe a recording or set a practice goal."}
          </p>
        )}
      </div>
    </Card>
  );
}

export function SketchGoal({ sketchId }: { sketchId: string }) {
  return <ProjectStep page="sketch" sketchId={sketchId} />;
}

/** Only the learner's next action. A track must belong to this project,
 * whereas the linked sketch can also send the learner on to the next page. */
export function ProjectStep(place: ProjectPlace) {
  const goal = useGoalAt(place);
  return goal ? <ProjectAction goal={goal} place={place} /> : null;
}

function AttachRecording({ goal, id }: { goal: Goal; id: string }) {
  const change = useChangeGoal(goal);
  return (
    <Button
      size="sm"
      loading={change.busy}
      onClick={() => change.save({ steps: linkRecording(goal.steps, id) })}
    >
      Link this recording
    </Button>
  );
}

export function ProjectAction({
  goal,
  place,
  saveBeforeFinish,
  onShowCopy,
}: { goal: Goal; place: ProjectPlace; onShowCopy?: (() => void) | undefined } & BeforeFinish) {
  const step = nextStep(goal);
  if (!step) return null;
  const sketch = place.page === "sketch";
  const inProject = place.page === "transcription";
  const hub = place.page !== "track" && !sketch && !inProject;
  const recording = recordingOf(goal);
  const copy = inProject && step.destination === "studio" && copyFromRecording(goal);
  const elsewhere =
    (sketch && step.destination !== "studio") ||
    (inProject && step.destination !== "transcribe") ||
    (place.page === "transcribe" && recording);
  return (
    <section
      aria-label="Project goal"
      className={`flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2 rounded-control border border-accent/20 bg-accent/5 px-4 py-2.5 text-sm${hub ? " mb-5" : ""}`}
      data-testid={sketch ? "sketch-goal" : "project-step"}
    >
      <div className="min-w-0 flex-[1_1_24ch] wrap-anywhere">
        <p className="font-medium">{goal.title}</p>
        <p>
          <ProjectPrompt text={step.text} goal={goal} />
        </p>
        {place.page === "transcribe" && !recording && (
          <p className="text-text-2">
            Open or import a recording, then link it to return to the same phrase from this goal.
          </p>
        )}
        {copy && !onShowCopy && (
          <p className="text-text-2">
            Save your phrase here first. Write in Studio uses your saved Strudel version.
          </p>
        )}
      </div>
      <Link
        to="/goals"
        hash={`goal-${goal.id}`}
        className="inline-flex items-center gap-2 font-medium hover:underline"
      >
        <Target aria-hidden className="size-4" />
        All goals · {goalCount(goal)}
      </Link>
      {hub && goal.sketchId && (
        <>
          <SketchLink goalId={goal.id} sketchId={goal.sketchId} />
          {place.page === "album" && <AlbumLinks goalId={goal.id} sketchId={goal.sketchId} inAlbum />}
        </>
      )}
      {inProject && !recording ? (
        <AttachRecording goal={goal} id={place.transcriptionId} />
      ) : copy ? (
        onShowCopy && (
          <Button size="sm" onClick={onShowCopy}>
            Go to Write in Studio
          </Button>
        )
      ) : elsewhere ? (
        <GoalLink goal={goal} destination={step.destination} />
      ) : (
        <FinishStep key={goal.id} goal={goal} step={step} saveBeforeFinish={saveBeforeFinish} />
      )}
    </section>
  );
}
