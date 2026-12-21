import { Database } from "bun:sqlite";
import { expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { formatNotes, type NoteRow } from "./notes.ts";

const row: NoteRow = {
  id: 1,
  at: "2026-11-26T10:00:00.000Z",
  route: "/learn/U01.L02",
  note: "The check felt wrong.\nI counted four.",
  subjectTitle: "Count to four",
  lessonId: "U01.L02",
  stepId: "S3",
  code: 's("bd*4")',
  lastResult: {
    status: "fail",
    messages: [{ id: "beat.count", text: "Count four" }, { text: "Try\nagain" }],
  },
  context: { passed: false, viewport: "1440x900" },
  errors: ["Oops"],
  status: "open",
};
test("open only by default, oldest first, quoted note and fenced code", () => {
  const output = formatNotes([
    { ...row, id: 3, at: "2026-11-26T12:00:00.000Z" },
    { ...row, id: 2, status: "fixed" },
    row,
  ]);
  expect(output).not.toContain("## #2");
  expect(output.indexOf("## #1")).toBeLessThan(output.indexOf("## #3"));
  expect(output).toContain('```js\ns("bd*4")\n```');
  expect(output).toContain("> The check felt wrong.\n> I counted four.");
  expect(output).toContain("Subject: Count to four · Lesson: U01.L02 · Step: S3");
  expect(output).toContain("- passed: false\n- viewport: 1440x900");
  expect(output).toContain("- Error: Oops");
});
test("all includes fixed notes; check summary is at most three lines", () => {
  const output = formatNotes([{ ...row, status: "fixed" }], { all: true });
  expect(output).toContain("Status: fixed");
  const summary = output.split("\n\n").find((part) => part.startsWith("Last check:"));
  expect(summary).toBe("Last check: passed: false\nIssues: beat.count; Try again");
  expect(summary?.split("\n").length).toBeLessThanOrEqual(3);
});
test("empty output and fixed-only output", () => {
  expect(formatNotes([])).toBe("No open notes.");
  expect(formatNotes([{ ...row, status: "fixed" }])).toBe("No open notes.");
});
test("issue lists are limited and embedded code fences stay inside the code", () => {
  const output = formatNotes([
    { ...row, code: "// ```", lastResult: { passed: true, issues: ["one", "two", "three", "four"] } },
  ]);
  expect(output).toContain("````js\n// ```\n````");
  expect(output).toContain("passed: true\nIssues: one; two; three");
  expect(output).not.toContain("; four");
});
test("bun run notes reads migration 0013 database without changing it", () => {
  const dir = mkdtempSync(join(tmpdir(), "oak-notes-"));
  const path = join(dir, "notes.db");
  try {
    const db = new Database(path);
    db.exec(readFileSync(new URL("../server/src/db/migrations/0013_feedback.sql", import.meta.url), "utf8"));
    const insert = db.prepare(
      "INSERT INTO felt_notes (id, at, note, route, page_title, subject_title, lesson_id, step_id, code, last_result_json, context_json, errors_json, app_version, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    );
    for (const note of [row, { ...row, id: 2, status: "fixed" }])
      insert.run(
        note.id,
        note.at,
        note.note,
        note.route,
        "Oak",
        note.subjectTitle,
        note.lessonId,
        note.stepId,
        note.code,
        JSON.stringify(note.lastResult),
        JSON.stringify(note.context),
        JSON.stringify(note.errors),
        "test",
        note.status,
      );
    db.close();
    const before = readFileSync(path);
    for (const all of [false, true]) {
      const process = Bun.spawnSync(["bun", "run", "notes", "--db", path, ...(all ? ["--all"] : [])], {
        cwd: new URL("..", import.meta.url).pathname,
      });
      expect(process.exitCode).toBe(0);
      expect(process.stdout.toString().trim()).toBe(
        formatNotes([row, { ...row, id: 2, status: "fixed" }], { all }),
      );
    }
    expect(readFileSync(path)).toEqual(before);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
test("bun run notes prints a clean message when the database does not exist", () => {
  const dir = mkdtempSync(join(tmpdir(), "oak-notes-missing-"));
  const missing = join(dir, "missing.db");
  try {
    const proc = Bun.spawnSync(["bun", "run", "--silent", "notes", "--db", missing], {
      cwd: new URL("..", import.meta.url).pathname,
    });
    expect(proc.exitCode).toBe(1);
    expect(proc.stderr.toString().trim()).toBe(`No database at ${missing}.`);
    expect(proc.stderr.toString()).not.toContain("SQLiteError");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
