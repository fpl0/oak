import type { FeltNoteCreate } from "@oak/api";
import type { TutorSubject } from "../tutor/context.ts";

export interface CaptureInput {
  note: string;
  location: { pathname: string; search: string };
  pageTitle: string;
  subject: TutorSubject | null;
  editorCode: string | null;
  theme: string | null;
  viewport: { width: number; height: number } | null;
  errors: readonly string[];
}

const MARKER = "\n// …truncated";
const codeOf = (input: Omit<CaptureInput, "note">) => input.subject?.code || input.editorCode || null;

export function buildFeltNote(input: CaptureInput): FeltNoteCreate {
  const { subject, theme, viewport } = input;
  const context: Record<string, unknown> = {};
  for (const key of [
    "sketchId",
    "capstoneId",
    "albumTrackId",
    "passed",
    "rung",
    "graded",
    "tutorOpen",
  ] as const) {
    if (subject?.[key] !== undefined) context[key] = subject[key];
  }
  if (theme !== null) context.theme = theme;
  if (viewport !== null) context.viewport = `${viewport.width}x${viewport.height}`;
  const code = codeOf(input);
  return {
    note: input.note.trim(),
    route: (input.location.pathname + input.location.search).slice(0, 500),
    pageTitle: input.pageTitle.slice(0, 300),
    subjectTitle: subject?.title.slice(0, 300) ?? null,
    lessonId: subject?.lessonId?.slice(0, 40) ?? null,
    stepId: subject?.stepId?.slice(0, 40) ?? null,
    code: code && code.length > 50_000 ? code.slice(0, 50_000 - MARKER.length) + MARKER : code,
    lastResult: subject?.lastResult ?? null,
    context: Object.keys(context).length ? context : null,
    errors: input.errors.slice(-10).map((error) => error.slice(0, 2000)),
  };
}

export function contextSummary(input: Omit<CaptureInput, "note">): string {
  return [
    input.subject?.title || input.pageTitle || input.location.pathname,
    input.subject?.stepId && `step ${input.subject.stepId}`,
    codeOf(input) && "your code",
    input.subject?.lastResult && "the last check",
    input.errors.length > 0 && `${Math.min(input.errors.length, 10)} errors`,
  ]
    .filter(Boolean)
    .join(", ");
}
