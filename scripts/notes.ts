import { Database } from "bun:sqlite";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import type { FeltNote } from "@oak/api";

export type NoteRow = Pick<
  FeltNote,
  | "id"
  | "at"
  | "route"
  | "note"
  | "subjectTitle"
  | "lessonId"
  | "stepId"
  | "code"
  | "lastResult"
  | "context"
  | "errors"
  | "status"
>;
const object = (value: unknown): Record<string, unknown> | null =>
  value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
const line = (value: unknown) => String(value).replace(/\s+/g, " ").trim();

function checkSummary(result: unknown): string {
  const check = object(result);
  if (!check) return "Last check: recorded without a verdict.";
  const passed =
    typeof check.passed === "boolean"
      ? String(check.passed)
      : check.status === "pass"
        ? "true"
        : check.status === "fail"
          ? "false"
          : "unknown";
  const issues = [check.issues, check.messages, check.diagnostics].flatMap((items) =>
    Array.isArray(items) ? items : [],
  );
  const first = issues.slice(0, 3).map((issue) => {
    const item = object(issue);
    return line(item?.id ?? item?.code ?? item?.message ?? item?.text ?? issue).slice(0, 200);
  });
  return `Last check: passed: ${passed}${first.length ? `\nIssues: ${first.join("; ")}` : ""}`;
}

export function formatNotes(rows: readonly NoteRow[], opts: { all?: boolean } = {}): string {
  const notes = rows
    .filter((row) => opts.all || row.status === "open")
    .sort((a, b) => a.at.localeCompare(b.at) || a.id - b.id);
  if (!notes.length) return "No open notes.";
  return notes
    .map((row) => {
      const parts = [
        `## #${row.id} · ${line(row.at)} · ${line(row.route)}`,
        row.note
          .split(/\r?\n/)
          .map((text) => `> ${text}`)
          .join("\n"),
        [
          row.subjectTitle && `Subject: ${line(row.subjectTitle)}`,
          row.lessonId && `Lesson: ${line(row.lessonId)}`,
          row.stepId && `Step: ${line(row.stepId)}`,
        ]
          .filter(Boolean)
          .join(" · "),
      ];
      if (opts.all) parts.push(`Status: ${row.status}`);
      if (row.code !== null) {
        const longest = Math.max(0, ...Array.from(row.code.matchAll(/`+/g), (match) => match[0].length));
        const fence = "`".repeat(Math.max(3, longest + 1));
        parts.push(`${fence}js\n${row.code}\n${fence}`);
      }
      if (row.lastResult !== null) parts.push(checkSummary(row.lastResult));
      if (row.context !== null)
        parts.push(
          Object.entries(row.context)
            .map(
              ([key, value]) =>
                `- ${line(key)}: ${line(typeof value === "string" ? value : JSON.stringify(value))}`,
            )
            .join("\n"),
        );
      if (row.errors.length) parts.push(row.errors.map((error) => `- Error: ${line(error)}`).join("\n"));
      return parts.filter(Boolean).join("\n\n");
    })
    .join("\n\n");
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  let path = join(homedir(), ".oak", "oak.db");
  let all = false;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--all") all = true;
    else if (args[i] === "--db" && args[i + 1] && !args[i + 1]?.startsWith("--")) path = args[++i] as string;
    else throw new Error("Usage: bun run notes [--all] [--db <path>]");
  }
  if (!existsSync(path)) {
    console.error(`No database at ${path}.`);
    process.exit(1);
  }
  const db = new Database(path, { readonly: true });
  try {
    const rows = db
      .query<
        {
          id: number;
          at: string;
          route: string;
          note: string;
          subject_title: string | null;
          lesson_id: string | null;
          step_id: string | null;
          code: string | null;
          last_result_json: string | null;
          context_json: string | null;
          errors_json: string;
          status: FeltNote["status"];
        },
        []
      >("SELECT * FROM felt_notes ORDER BY at ASC, id ASC")
      .all();
    console.log(
      formatNotes(
        rows.map((row) => ({
          ...row,
          subjectTitle: row.subject_title,
          lessonId: row.lesson_id,
          stepId: row.step_id,
          lastResult: row.last_result_json === null ? null : JSON.parse(row.last_result_json),
          context: row.context_json === null ? null : JSON.parse(row.context_json),
          errors: JSON.parse(row.errors_json),
        })),
        { all },
      ),
    );
  } finally {
    db.close();
  }
}
