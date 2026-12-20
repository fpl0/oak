import type { CheckpointOutcome, LessonMeta } from "@oak/api";
import { Link } from "@tanstack/react-router";
import { isDesktopApp } from "../../lib/app-update.ts";
import { useContent } from "../../lib/content.ts";
import { useCourseProgress } from "../../lib/queries.ts";
import { Callout } from "../../ui/kit/Controls.tsx";
import { useLessonContent } from "../content.ts";
import { practiceLesson, practiceRows, practiceStep } from "./recovery.ts";

function ExerciseLink({ lesson, skillId }: { lesson: LessonMeta; skillId: string }) {
  const loaded = useLessonContent(lesson.id);
  if (loaded.isPending) return <span>Finding an exercise…</span>;
  if (!loaded.data)
    return (
      <button type="button" className="underline" onClick={() => void loaded.refetch()}>
        Try loading {lesson.title} again
      </button>
    );
  const step = practiceStep(loaded.data.def, skillId);
  const targetLabel = isDesktopApp() ? "window" : "tab";
  // A checkpoint result lives in this tab. The new tab has its own tab id, so revisiting the lesson
  // can't advance an unfinished session or discard the learner's result and debrief.
  return (
    <Link
      to="/learn/$lessonId"
      params={{ lessonId: lesson.id }}
      search={{ from: "today", ...(step && { step: step.id }) }}
      target="_blank"
      rel="noopener noreferrer"
      className="font-medium text-accent underline underline-offset-2"
    >
      {step ? `${lesson.title} · ${step.title}` : lesson.title}
      <span className="sr-only"> (opens in a new {targetLabel})</span>
    </Link>
  );
}

export function RecoveryPlan({
  outcome,
  name,
  inSession,
}: {
  outcome: CheckpointOutcome;
  name: (id: string) => string;
  inSession: boolean;
}) {
  const content = useContent();
  const progress = useCourseProgress();
  const syllabus = content.data?.syllabus;
  const completed = new Set(
    (progress.data?.lessons ?? []).filter((l) => l.status === "completed").map((l) => l.lessonId),
  );
  const rows = practiceRows(outcome).map((entry) => {
    const lesson = syllabus && practiceLesson(syllabus, completed, outcome.cpId, entry.skillId);
    return (
      <li key={entry.skillId} data-practice-skill={entry.skillId}>
        <strong className="font-medium text-text">{name(entry.skillId)}</strong>
        {entry.line && ` · ${entry.line}`}
        {lesson && (
          <div>
            <ExerciseLink lesson={lesson} skillId={entry.skillId} />
          </div>
        )}
      </li>
    );
  });
  if (!rows.length) return null;
  const targetLabel = isDesktopApp() ? "window" : "tab";
  const note = (
    <p className="mt-2">
      {progress.isError || content.isError ? (
        <button
          type="button"
          className="underline"
          onClick={() => {
            if (progress.isError) void progress.refetch();
            if (content.isError) void content.refetch();
          }}
        >
          Try loading your exercises again
        </button>
      ) : inSession ? (
        `Exercises open in a new ${targetLabel}. Come back here to finish your session.`
      ) : (
        `Exercises open in a new ${targetLabel} so you can keep this result.`
      )}
    </p>
  );
  if (outcome.softPass)
    return (
      <details className="text-sm text-text-2">
        <summary className="cursor-pointer font-medium text-text">
          Optional practice for {rows.length} {rows.length === 1 ? "skill" : "skills"}
        </summary>
        <ul className="mt-2 space-y-2">{rows}</ul>
        {note}
      </details>
    );
  return (
    <Callout tone="info" title="Your practice plan">
      <ul className="space-y-2">{rows.length > 3 ? rows.slice(0, 1) : rows}</ul>
      {rows.length > 3 && (
        <details className="mt-2">
          <summary className="cursor-pointer">Practice for {rows.length - 1} more skills</summary>
          <ul className="mt-2 space-y-2">{rows.slice(1)}</ul>
        </details>
      )}
      {note}
    </Callout>
  );
}
