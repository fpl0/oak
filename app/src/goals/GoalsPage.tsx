import type { Goal } from "@oak/api";
import { Link, useLocation } from "@tanstack/react-router";
import { AudioLines, BookOpen, CalendarDays, CircleCheck, PenLine, Pin, PinOff, Plus } from "lucide-react";
import { useEffect, useState } from "react";
import { usePageTitle } from "../lib/nav.ts";
import { useBootstrap } from "../lib/queries.ts";
import { TryMelody } from "../listen/StudyRoom.tsx";
import { goalLine } from "../session/streak-model.ts";
import { WeeklyRhythm } from "../session/today/WeeklyRhythm.tsx";
import { Button, IconButton } from "../ui/kit/Button.tsx";
import { Card, Page, Progress } from "../ui/kit/basics.tsx";
import { ErrorState, LoadingState } from "../ui/kit/QueryState.tsx";
import { type EditorState, GoalEditor } from "./GoalEditor.tsx";
import { GoalActions, useChangeGoal, useGoals } from "./GoalGlance.tsx";
import {
  goalCount,
  goalDate,
  habitTitle,
  independentGoal,
  independentProjects,
  kinds,
  newGoal,
  nextStep,
  places,
} from "./model.ts";
import { ProjectPrompt } from "./ProjectPrompt.tsx";
import { ProjectCover, RecordShelf } from "./RecordShelf.tsx";
import { project } from "./records.ts";

function GoalCard({ goal: g, edit, wide }: { goal: Goal; edit: () => void; wide: boolean }) {
  const change = useChangeGoal(g);
  const next = nextStep(g);
  const done = g.progress === g.total;
  const [expanded, setExpanded] = useState(false);
  return (
    <Card
      id={`goal-${g.id}`}
      tabIndex={-1}
      className={
        wide && g.source && !done ? "grid overflow-hidden @[48rem]:grid-cols-[36%_1fr]" : "overflow-hidden"
      }
      data-testid="goal"
      data-complete={done}
    >
      {g.source && !done && <ProjectCover id={g.source} wide={wide} />}
      <div className="min-w-0 p-5">
        <div className="flex flex-wrap items-center justify-between gap-1">
          <div className="flex flex-wrap items-center gap-2 text-sm text-text-2">
            {done ? (
              <span className="inline-flex items-center gap-1 font-medium text-accent">
                <CircleCheck aria-hidden className="size-4" />
                Goal reached
              </span>
            ) : (
              kinds[g.kind].title
            )}
            {g.pinned && <span className="font-medium text-accent">· Pinned to Today</span>}
            {g.targetDate && <span>· Target {goalDate(g.targetDate)}</span>}
          </div>
          <div className="flex items-center">
            <IconButton
              label={g.pinned ? "Unpin from Today" : "Pin to Today"}
              disabled={change.busy}
              icon={g.pinned ? <PinOff className="size-4" /> : <Pin className="size-4" />}
              onClick={() => change.save({ pinned: !g.pinned })}
            />
            <IconButton
              label="Edit goal"
              disabled={change.busy}
              icon={<PenLine className="size-4" />}
              onClick={edit}
            />
          </div>
        </div>
        <h2 className="mt-1 wrap-anywhere text-h2">{g.title}</h2>
        {g.note && <p className="mt-1 wrap-anywhere text-sm whitespace-pre-wrap text-text-2">{g.note}</p>}
        <div className="my-4 flex items-center gap-4">
          <Progress value={g.progress} max={g.total} label={g.title} />
          <span className="shrink-0 text-sm font-medium">{goalCount(g)}</span>
        </div>
        {done && g.kind === "project" && (
          <button
            type="button"
            className="mr-3 mb-2 text-sm font-medium text-link hover:underline"
            aria-expanded={expanded}
            onClick={() => setExpanded(!expanded)}
          >
            {expanded ? "Hide steps" : "Review steps"}
          </button>
        )}
        {g.kind === "project"
          ? (!done || expanded) && (
              <ol className="mb-4 divide-y divide-border border-y border-border text-sm">
                {change.steps.map((step, i) => (
                  <li key={`${step.text}-${i}`}>
                    <label className="flex cursor-pointer items-start gap-3 py-3">
                      <input
                        type="checkbox"
                        className="mt-0.5 size-4 shrink-0 accent-accent"
                        disabled={change.busy}
                        checked={step.done}
                        onChange={() =>
                          change.save({
                            steps: g.steps.map((s, idx) => (idx === i ? { ...s, done: !step.done } : s)),
                          })
                        }
                      />
                      <span
                        className={step.done ? "wrap-anywhere text-text-3 line-through" : "wrap-anywhere"}
                      >
                        <ProjectPrompt text={step.text} goal={g} />
                      </span>
                    </label>
                  </li>
                ))}
              </ol>
            )
          : !done && <p className="mb-4 text-sm text-text-2">{kinds[g.kind].how}</p>}
        <GoalActions goal={g} />
        {next && next.destination !== "studio" && (
          <span className="sr-only">Next step in {places[next.destination].label}</span>
        )}
      </div>
    </Card>
  );
}
function focusGoal(id: string) {
  const card = document.getElementById(`goal-${id}`);
  card?.focus({ preventScroll: true });
  card?.scrollIntoView({ block: "nearest" });
}

export function GoalsPage() {
  usePageTitle("Goals");
  const goals = useGoals();
  const boot = useBootstrap();
  const hash = useLocation({ select: (location) => location.hash });
  const ready = !goals.isPending && !!goals.data;
  useEffect(() => {
    const raw = hash.startsWith("#") ? hash.slice(1) : hash;
    if (!ready || !raw.startsWith("goal-")) return;
    const frame = requestAnimationFrame(() => focusGoal(raw.slice("goal-".length)));
    return () => cancelAnimationFrame(frame);
  }, [ready, hash]);
  const [editor, setEditor] = useState<EditorState | null>(null);
  const items = goals.data?.items ?? [];
  const pinned = items.some((g) => g.pinned);
  const active = items.filter((g) => g.progress < g.total);
  const finished = items.filter((g) => g.progress >= g.total);
  const cards = (list: Goal[]) =>
    list.length > 0 && (
      <div className={list.length === 1 ? "grid" : "grid items-start gap-5 @[48rem]:grid-cols-2"}>
        {list.map((g) => (
          <GoalCard
            wide={list.length === 1}
            key={g.id}
            goal={g}
            edit={() => setEditor({ mode: "edit", draft: g })}
          />
        ))}
      </div>
    );
  return (
    <Page className="@container">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-[2.25rem] tracking-tight">Your goals</h1>
          <p className="mt-1 text-text-2">Choose a musical project or track your practice as you go.</p>
        </div>
        <Button
          variant="primary"
          size="lg"
          icon={<Plus aria-hidden className="size-4" />}
          onClick={() => setEditor({ mode: "create", draft: newGoal(!pinned) })}
        >
          New goal
        </Button>
      </header>
      <div className="flex flex-col gap-7">
        {boot.data && (
          <Card className="flex flex-wrap items-center justify-between gap-5 px-5 py-4">
            <div>
              <h2 className="text-h3">Weekly rhythm</h2>
              <p className="text-sm text-text-2">{goalLine(boot.data.streak)}</p>
            </div>
            <WeeklyRhythm size="lg" today={boot.data.day} streak={boot.data.streak} />
            <Link to="/settings/learning" className="text-sm font-medium text-link hover:underline">
              Edit weekly goal
            </Link>
          </Card>
        )}
        {goals.isError ? (
          <ErrorState error={goals.error} onRetry={() => void goals.refetch()} />
        ) : goals.isPending ? (
          <LoadingState label="Loading goals" />
        ) : (
          cards(active)
        )}
        {finished.length > 0 && (
          <section>
            <h2 className="mb-4 text-h2">Completed · {finished.length}</h2>
            {cards(finished)}
          </section>
        )}
        <section>
          <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-h2">Write by ear</h2>
            <TryMelody />
          </div>
          <p className="mb-4 text-sm text-text-2">
            Edit the steps to fit your music. You decide when you can do each on your own.
          </p>
          <div className="grid gap-4 @[44rem]:grid-cols-2">
            {(["compose", "transcribe"] as const).map((kind) => (
              <button
                type="button"
                key={kind}
                className="flex items-center gap-3 rounded-card border border-border bg-surface px-4 py-4 text-left hover:border-accent"
                onClick={() =>
                  setEditor({
                    mode: "create",
                    draft: independentGoal(kind, !pinned),
                    blank: kind === "compose",
                  })
                }
              >
                <span>
                  <span className="block font-medium">{independentProjects[kind].title}</span>
                  <span className="text-sm text-text-2">{independentProjects[kind].aim}</span>
                </span>
                <Plus aria-hidden className="ml-auto size-4 shrink-0 text-accent" />
              </button>
            ))}
          </div>
        </section>
        <RecordShelf
          exclude={active.map((g) => g.source)}
          choose={(record) => setEditor({ mode: "create", draft: { ...project(record), pinned: !pinned } })}
        />
        <section>
          <h2 className="mb-1 text-h2">Build a habit</h2>
          <p className="mb-4 text-sm text-text-2">
            Choose a starting point. You can change the number and add a date.
          </p>
          <div className="grid gap-4 @[44rem]:grid-cols-3">
            {(
              [
                ["lessons", BookOpen],
                ["days", CalendarDays],
                ["sessions", AudioLines],
              ] as const
            ).map(([kind, Icon]) => (
              <button
                type="button"
                key={kind}
                className="flex items-center gap-3 rounded-card border border-border bg-surface px-4 py-4 text-left text-sm font-medium hover:border-accent"
                onClick={() =>
                  setEditor({
                    mode: "create",
                    draft: {
                      ...newGoal(!pinned),
                      target: kinds[kind].target,
                      title: habitTitle(kind, kinds[kind].target),
                      kind,
                    },
                  })
                }
              >
                <Icon aria-hidden className="size-5 text-accent" />
                {habitTitle(kind, kinds[kind].target)}
                <Plus aria-hidden className="ml-auto size-4" />
              </button>
            ))}
          </div>
        </section>
      </div>
      {editor && (
        <GoalEditor
          state={editor}
          close={(id) => {
            setEditor(null);
            if (id) requestAnimationFrame(() => focusGoal(id));
          }}
        />
      )}
    </Page>
  );
}
