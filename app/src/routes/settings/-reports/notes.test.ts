import { expect, test } from "bun:test";
import type { FeltNote } from "@oak/api";
import { visibleNotes } from "./NotesList.tsx";

const note: FeltNote = {
  id: 1,
  at: "2026-11-26T10:00:00.000Z",
  note: "A note",
  route: "/",
  pageTitle: "Oak",
  subjectTitle: null,
  lessonId: null,
  stepId: null,
  code: null,
  lastResult: null,
  context: null,
  errors: [],
  status: "open",
  appVersion: "test",
  contentVersion: null,
};
test("notes default to open only, newest first, without changing the source", () => {
  const rows = [
    note,
    { ...note, id: 2, status: "fixed" as const },
    { ...note, id: 3, at: "2026-11-26T12:00:00.000Z" },
  ];
  expect(visibleNotes(rows).map((n) => n.id)).toEqual([3, 1]);
  expect(visibleNotes(rows, false).map((n) => n.id)).toEqual([3, 2, 1]);
  expect(rows.map((n) => n.id)).toEqual([1, 2, 3]);
});
