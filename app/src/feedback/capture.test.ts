import { expect, test } from "bun:test";
import { FeltNoteCreateSchema, type GradeResult } from "@oak/api";
import type { TutorSubject } from "../tutor/context.ts";
import { buildFeltNote, type CaptureInput, contextSummary } from "./capture.ts";

const failed: GradeResult = {
  exerciseId: "count",
  exerciseVersion: 1,
  attemptNo: 1,
  firstAttempt: true,
  mode: "lesson",
  status: "fail",
  score: 0,
  adjustedScore: 0,
  dims: {},
  constraints: [],
  diagnostics: [],
  messages: [],
  assist: { rung: 0, tutorHints: 0, extraReplays: 0, revealed: false },
};
const subject: TutorSubject = {
  thread: { subjectKind: "lesson", subjectId: "U01.L02" },
  title: "U01.L02 · Count to four",
  tutorOpen: true,
  lessonId: "U01.L02",
  stepId: "S3",
  code: 's("bd")',
  lastResult: failed,
  passed: false,
  graded: true,
  rung: 0,
};
const base: CaptureInput = {
  note: "  hi  ",
  location: { pathname: "/learn/U01.L02", search: "?step=S3" },
  pageTitle: "Oak",
  subject: null,
  editorCode: null,
  theme: null,
  viewport: null,
  errors: [],
};
const capture = (patch: Partial<CaptureInput>) => {
  const result = buildFeltNote({ ...base, ...patch });
  expect(FeltNoteCreateSchema.parse(result)).toEqual(result);
  return result;
};

test("lesson snapshot includes the failed check and defined context, including false and zero", () => {
  const result = capture({ subject, theme: "bark", viewport: { width: 1440, height: 900 } });
  expect(result).toMatchObject({
    lessonId: "U01.L02",
    stepId: "S3",
    code: 's("bd")',
    lastResult: failed,
    route: "/learn/U01.L02?step=S3",
  });
  expect(result.context).toEqual({
    passed: false,
    graded: true,
    rung: 0,
    tutorOpen: true,
    theme: "bark",
    viewport: "1440x900",
  });
});
test("without a subject the editor supplies code and subject fields are null", () => {
  expect(capture({ editorCode: "fallback" })).toMatchObject({
    code: "fallback",
    subjectTitle: null,
    lessonId: null,
    stepId: null,
    lastResult: null,
  });
});
test("an empty subject code falls back to the editor", () => {
  expect(capture({ subject: { ...subject, code: "" }, editorCode: "fallback" }).code).toBe("fallback");
});
test("long code is bounded including the final marker", () => {
  const code = capture({ editorCode: "x".repeat(60_000) }).code;
  expect(code?.length).toBe(50_000);
  expect(code?.endsWith("\n// …truncated")).toBe(true);
});
test("empty context is null and note text is trimmed", () => {
  expect(capture({})).toMatchObject({ context: null, code: null, note: "hi" });
});
test("metadata and errors fit the API limits and only allowed context is copied", () => {
  const result = capture({
    pageTitle: "p".repeat(400),
    location: { pathname: "/".repeat(600), search: "?x" },
    errors: Array.from({ length: 12 }, (_, n) => `${n}${"e".repeat(2100)}`),
    subject: { ...subject, sketchId: "sketch", capstoneId: "capstone", albumTrackId: "track" },
  });
  expect(result.route.length).toBe(500);
  expect(result.pageTitle.length).toBe(300);
  expect(result.errors.length).toBe(10);
  expect(result.errors[0]?.startsWith("2")).toBe(true);
  expect(result.context).toEqual({
    sketchId: "sketch",
    capstoneId: "capstone",
    albumTrackId: "track",
    passed: false,
    graded: true,
    rung: 0,
    tutorOpen: true,
  });
});
test("summary includes only attachments present", () => {
  expect(contextSummary({ ...base, subject, errors: ["a", "b"] })).toBe(
    "U01.L02 · Count to four, step S3, your code, the last check, 2 errors",
  );
  expect(contextSummary({ ...base, editorCode: "fallback" })).toBe("Oak, your code");
  expect(contextSummary(base)).toBe("Oak");
});
