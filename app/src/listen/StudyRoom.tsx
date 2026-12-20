import type { Goal } from "@oak/api";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Ear, Headphones } from "lucide-react";
import { lazy, Suspense, useState } from "react";
import { apiQuery, useBootstrap } from "../lib/queries.ts";
import { PracticeBarContext, type PracticeTarget } from "../studio/PracticeBar.tsx";
import type { PracticeSketch } from "../tutor/ear-practice.ts";
import { Button } from "../ui/kit/Button.tsx";
import { Card } from "../ui/kit/basics.tsx";
import { Drawer } from "../ui/kit/Dialog.tsx";
import { listeningChallengeFor, puzzles } from "./rebuild/puzzles.ts";
import { writingStudies } from "./write/pieces.ts";
import { nextListen } from "./write/support.ts";

const EarPractice = lazy(async () => ({ default: (await import("../tutor/EarPractice.tsx")).EarPractice }));

/** The same ungraded exercise can be reached without ever opening the tutor.
 * Returning to this drawer keeps both takes while the Practice page is open. */
export function EarPracticeLink({
  sketch,
  target,
}: {
  sketch?: PracticeSketch;
  target?: PracticeTarget | null;
}) {
  const [open, setOpen] = useState<boolean | null>(null);
  return (
    <>
      <Button
        variant="link"
        size={sketch ? "sm" : "md"}
        icon={sketch ? <Ear aria-hidden className="size-4" /> : undefined}
        onClick={() => setOpen(true)}
      >
        Quick ear practice
      </Button>
      {open !== null && (
        <Drawer
          open={open}
          keepContents
          title="Quick ear practice"
          width={560}
          onClose={() => setOpen(false)}
        >
          <Suspense fallback={<p className="p-5">Loading music…</p>}>
            <PracticeBarContext value={target ? { ...target, close: () => setOpen(false) } : null}>
              <EarPractice {...(sketch ? { sketch } : {})} />
            </PracticeBarContext>
          </Suspense>
        </Drawer>
      )}
    </>
  );
}

const Studies = lazy(() => import("./Studies.tsx"));
function Room({
  unit,
  inLesson = false,
  rebuild = false,
  projectGoal,
  write = false,
  dueWrite = false,
  close,
}: {
  unit: string | undefined;
  inLesson?: boolean;
  rebuild?: boolean;
  write?: boolean;
  dueWrite?: boolean;
  projectGoal?: Goal | undefined;
  close(): void;
}) {
  return (
    <Drawer open title="Listening room" width={640} onClose={close}>
      <Suspense fallback={<p className="p-5">Loading music…</p>}>
        <Studies
          projectGoal={projectGoal}
          unit={unit}
          inLesson={inLesson}
          dueWrite={dueWrite}
          start={write ? "write" : rebuild ? "rebuild" : "compare"}
        />
      </Suspense>
    </Drawer>
  );
}

export function WritingRoom({ unit, close }: { unit: string; close: () => void }) {
  return <Room unit={unit} write close={close} />;
}

/** A melodic route before the song ladder. The exercise owns its draft,
 * replay speed, supports and recall schedule, wherever it opens. */
export function TryMelody({ goal }: { goal?: Goal | undefined }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        size="sm"
        variant="secondary"
        icon={<Ear aria-hidden className="size-4" />}
        onClick={() => setOpen(true)}
      >
        Try a two-bar melody
      </Button>
      {open && <Room unit="U02" write projectGoal={goal} close={() => setOpen(false)} />}
    </>
  );
}

export function StudyLink({
  lessonId,
  unitId,
  compact = false,
  rebuild = false,
}: {
  lessonId?: string;
  unitId?: string;
  compact?: boolean;
  rebuild?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const unit = listeningChallengeFor(lessonId, unitId);
  if (unit === "U00" || (unit && !puzzles.has(unit))) return null;
  return (
    <>
      <Button
        className="self-start"
        size={lessonId || compact ? "sm" : "md"}
        variant={lessonId || compact ? "link" : rebuild ? "secondary" : "primary"}
        icon={
          rebuild ? <Ear aria-hidden className="size-4" /> : <Headphones aria-hidden className="size-4" />
        }
        onClick={() => setOpen(true)}
      >
        {rebuild
          ? "Rebuild by ear"
          : compact
            ? "Listen by ear"
            : lessonId
              ? unit === lessonId
                ? puzzles.get(unit)?.meter
                  ? "Try this meter by ear"
                  : "Hear inside a chord"
                : "Try this unit’s listening challenge"
              : "Open listening room"}
      </Button>
      {open && <Room unit={unit} inLesson={!!lessonId} rebuild={rebuild} close={() => setOpen(false)} />}
    </>
  );
}

/** Keep the drawer mounted after a successful match moves its reminder out of the due list. */
export function ListenAgain({ todayOnly = false }: { todayOnly?: boolean }) {
  const [open, setOpen] = useState<{ unit: string; write: boolean; dueWrite: boolean } | null>(null);
  const { data } = useQuery({ ...apiQuery("listening.history"), staleTime: 0 });
  const day = useBootstrap().data?.day;
  const items = data?.items.filter((item) => puzzles.has(item.unit)) ?? [];
  const due = day ? items.filter((item) => item.nextDay <= day) : [];
  const next = items[0];
  const later = (todayOnly ? due : items).slice(1);
  const moreDue = Math.max(0, due.length - 1);
  const upcoming = later.length - moreDue;
  const summary = [
    moreDue ? `${moreDue} more due today` : "",
    upcoming ? `${upcoming}${due.length ? "" : " more"} upcoming` : "",
  ]
    .filter(Boolean)
    .join(" · ");
  const reviewDay = (iso: string) =>
    new Intl.DateTimeFormat(undefined, {
      weekday: "long",
      month: "short",
      day: "numeric",
      timeZone: "UTC",
    }).format(new Date(iso));
  const writing = next?.take !== undefined ? writingStudies.get(next.unit) : undefined;
  const visible = !!next && (!todayOnly || due.length > 0);
  return (
    <>
      {visible && (
        <Card
          className={todayOnly ? "p-4" : "mb-6 flex flex-wrap items-center justify-between gap-4 px-5 py-4"}
        >
          <div>
            <h3 className="flex items-center gap-2 text-h3">
              <Ear aria-hidden className="size-4 text-accent" />
              {due.length
                ? writing
                  ? "Write a new part by ear"
                  : "Play it from memory"
                : "Your next listening review"}
            </h3>
            <p className="mt-1 text-sm text-text-2">
              {writing?.name ?? puzzles.get(next.unit)?.name} ·{" "}
              {due.length
                ? writing
                  ? `Another ${writing.part} part is ready`
                  : next.result === "retry"
                    ? "Try the part again"
                    : "Can you still hear the part?"
                : reviewDay(next.nextDay)}
            </p>
            {writing && due.length > 0 && next.result !== "retry" && next.supports && (
              <p className="mt-1 text-sm text-text-2">{nextListen(next.supports)}</p>
            )}
          </div>
          <Button
            size="sm"
            variant="link"
            className={todayOnly ? "mt-2" : ""}
            onClick={() =>
              setOpen({ unit: next.unit, write: !!writing, dueWrite: !!writing && due.length > 0 })
            }
          >
            {due.length ? (writing ? "Write by ear" : "Rebuild the phrase") : "Practise early"}
            <ArrowRight className="size-4" aria-hidden />
          </Button>
          {later.length > 0 && (
            <details
              className={todayOnly ? "mt-2 text-sm" : "basis-full text-sm"}
              data-testid="more-listening"
            >
              <summary className="cursor-pointer rounded-control py-1 text-link">{summary}</summary>
              <ul
                className="mt-1 max-h-80 divide-y divide-border overflow-y-auto px-1"
                aria-label="More listening reviews"
              >
                {later.map((item) => {
                  const study = item.take !== undefined ? writingStudies.get(item.unit) : undefined;
                  const name = study?.name ?? puzzles.get(item.unit)?.name;
                  const now = day && item.nextDay <= day;
                  const action = now ? (study ? "Write by ear" : "Rebuild") : "Practise early";
                  return (
                    <li
                      className="flex flex-wrap items-center justify-between gap-2 py-2"
                      key={`${item.unit}-${study ? "write" : "rebuild"}`}
                    >
                      <div className="min-w-[min(100%,12rem)] flex-1">
                        <p>{name}</p>
                        <p className="text-xs text-text-2">
                          {study ? "Write by ear" : "Rebuild the phrase"} ·{" "}
                          {now ? "Due today" : reviewDay(item.nextDay)}
                        </p>
                      </div>
                      <Button
                        size="sm"
                        variant="link"
                        aria-label={`${action} · ${name}`}
                        onClick={() =>
                          setOpen({ unit: item.unit, write: !!study, dueWrite: !!study && !!now })
                        }
                      >
                        {action}
                        <ArrowRight aria-hidden className="size-4" />
                      </Button>
                    </li>
                  );
                })}
              </ul>
            </details>
          )}
        </Card>
      )}
      {open && <Room {...open} rebuild close={() => setOpen(null)} />}
    </>
  );
}
