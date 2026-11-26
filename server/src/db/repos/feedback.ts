// felt_notes ("Felt off" notes) and proposal_marks (verdicts on proposed sound changes). Migration 0013.
import { FELT_NOTE_STATUSES, type FeltNote, PROPOSAL_VERDICTS, type ProposalMark } from "@oak/api";
import { all, type Db, fromJson, get, run, toJson, toJsonOrNull } from "../index.ts";

interface NoteRow {
  id: number;
  at: string;
  note: string;
  route: string;
  page_title: string;
  subject_title: string | null;
  lesson_id: string | null;
  step_id: string | null;
  code: string | null;
  last_result_json: string | null;
  context_json: string | null;
  errors_json: string;
  app_version: string;
  content_version: string | null;
  status: string;
}

export type NewFeltNote = Omit<FeltNote, "id">;

const isStatus = (s: string): s is FeltNote["status"] =>
  (FELT_NOTE_STATUSES as readonly string[]).includes(s);

const toNote = (r: NoteRow): FeltNote => ({
  id: r.id,
  at: r.at,
  note: r.note,
  route: r.route,
  pageTitle: r.page_title,
  subjectTitle: r.subject_title,
  lessonId: r.lesson_id,
  stepId: r.step_id,
  code: r.code,
  lastResult: r.last_result_json === null ? null : fromJson<unknown>(r.last_result_json, null),
  context: r.context_json === null ? null : fromJson<Record<string, unknown> | null>(r.context_json, null),
  errors: fromJson<string[]>(r.errors_json, []).filter((e) => typeof e === "string"),
  appVersion: r.app_version,
  contentVersion: r.content_version,
  status: isStatus(r.status) ? r.status : "open",
});

interface MarkRow {
  ref: string;
  hash: string;
  verdict: string;
  note: string;
  at: string;
}

export class FeedbackRepo {
  constructor(private readonly db: Db) {}

  addNote(n: NewFeltNote): FeltNote {
    const { lastInsertRowid } = run(
      this.db,
      `INSERT INTO felt_notes (at, note, route, page_title, subject_title, lesson_id, step_id, code, last_result_json,
         context_json, errors_json, app_version, content_version, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      n.at,
      n.note,
      n.route,
      n.pageTitle,
      n.subjectTitle,
      n.lessonId,
      n.stepId,
      n.code,
      toJsonOrNull(n.lastResult),
      toJsonOrNull(n.context),
      toJson(n.errors),
      n.appVersion,
      n.contentVersion,
      n.status,
    );
    return this.note(Number(lastInsertRowid)) as FeltNote;
  }

  note(id: number): FeltNote | null {
    const row = get<NoteRow>(this.db, "SELECT * FROM felt_notes WHERE id = ?", id);
    return row === null ? null : toNote(row);
  }

  /** Newest first. */
  notes(): FeltNote[] {
    return all<NoteRow>(this.db, "SELECT * FROM felt_notes ORDER BY id DESC").map(toNote);
  }

  setNoteStatus(id: number, status: FeltNote["status"]): FeltNote | null {
    run(this.db, "UPDATE felt_notes SET status = ? WHERE id = ?", status, id);
    return this.note(id);
  }

  marks(): ProposalMark[] {
    return all<MarkRow>(this.db, "SELECT * FROM proposal_marks ORDER BY ref")
      .filter((r) => (PROPOSAL_VERDICTS as readonly string[]).includes(r.verdict))
      .map((r) => ({ ...r, verdict: r.verdict as ProposalMark["verdict"] }));
  }

  putMark(mark: ProposalMark): ProposalMark {
    run(
      this.db,
      `INSERT INTO proposal_marks (ref, hash, verdict, note, at) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT (ref) DO UPDATE SET hash = excluded.hash, verdict = excluded.verdict, note = excluded.note, at = excluded.at`,
      mark.ref,
      mark.hash,
      mark.verdict,
      mark.note,
      mark.at,
    );
    return mark;
  }
}
