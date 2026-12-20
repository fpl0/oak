import { GoalCreateSchema, type GoalKind, Instant } from "@oak/api";
import { z } from "zod";
import { all, bool, type Db, fromJson, get, int, type Row, run, toJson } from "../index.ts";

import { FINISHED_SESSION } from "./sessions.ts";

const storedGoal = z.object({
  id: z.string().regex(/^goal_[0-9a-f]{20}$/),
  fields: GoalCreateSchema,
  baseline: z.number().int().nonnegative(),
  revision: z.number().int().positive(),
  createdAt: Instant,
  updatedAt: Instant,
});
export type StoredGoal = z.infer<typeof storedGoal>;

/** Validate restored rows too: in particular an arbitrary destination in the checklist must never become a link. */
export function decodeGoal(r: Row): StoredGoal {
  return storedGoal.parse({
    id: r.id,
    fields: {
      title: r.title,
      note: r.note,
      kind: r.kind,
      targetDate: r.target_date,
      target: r.target,
      steps: fromJson(r.steps_json, null),
      source: r.source,
      sketchId: r.sketch_id,
      pinned: bool(r.pinned),
    },
    baseline: r.baseline,
    revision: r.revision,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  });
}

export class GoalsRepo {
  constructor(private readonly db: Db) {}

  list(): StoredGoal[] {
    return all(this.db, "SELECT * FROM goals ORDER BY pinned DESC, created_at DESC, rowid DESC").map(
      decodeGoal,
    );
  }

  get(id: string): StoredGoal | null {
    const r = get(this.db, "SELECT * FROM goals WHERE id = ?", id);
    return r && decodeGoal(r);
  }

  /** One snapshot per list. The same records as completedIds, qualifiedDays and endedCount. */
  counts(): Record<GoalKind, number> {
    return this.db
      .query(`SELECT
      0 AS project,
      (SELECT COUNT(*) FROM lesson_progress WHERE status = 'completed') AS lessons,
      (SELECT COUNT(*) FROM streak_days WHERE qualified = 1) AS days,
      (SELECT COUNT(*) FROM sessions WHERE ${FINISHED_SESSION}) AS sessions`)
      .get() as Record<GoalKind, number>;
  }

  /** Always in the same transaction as the write. A stale editor of the old pin must refetch too. */
  unpinOthers(id: string, now: string): void {
    run(
      this.db,
      "UPDATE goals SET pinned = 0, updated_at = ?, revision = revision + 1 WHERE pinned = 1 AND id <> ?",
      now,
      id,
    );
  }

  /** A removed sketch changes every attached project. An editor with the old link is now stale. */
  unlinkSketch(sketchId: string, now: string): void {
    run(
      this.db,
      "UPDATE goals SET sketch_id = NULL, updated_at = ?, revision = revision + 1 WHERE sketch_id = ?",
      now,
      sketchId,
    );
  }

  /** Keep completed steps and any independent Studio copy when the learner deletes the source. */
  unlinkTranscription(id: string, now: string): void {
    for (const goal of this.list()) {
      if (!goal.fields.steps.some((s) => s.transcriptionId === id)) continue;
      const steps = goal.fields.steps.map(({ transcriptionId, ...step }) =>
        transcriptionId === id ? step : { ...step, transcriptionId },
      );
      this.update({
        ...goal,
        fields: { ...goal.fields, steps },
        updatedAt: now,
        revision: goal.revision + 1,
      });
    }
  }

  insert(g: StoredGoal): void {
    const f = g.fields;
    run(
      this.db,
      `INSERT INTO goals (id, title, note, kind, target_date, target, steps_json, baseline, pinned, revision,
       created_at, updated_at, source, sketch_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      g.id,
      f.title,
      f.note,
      f.kind,
      f.targetDate,
      f.target,
      toJson(f.steps),
      g.baseline,
      int(f.pinned),
      g.revision,
      g.createdAt,
      g.updatedAt,
      f.source ?? null,
      f.sketchId ?? null,
    );
  }

  update(g: StoredGoal): void {
    const f = g.fields;
    run(
      this.db,
      `UPDATE goals SET title = ?, note = ?, target_date = ?, target = ?, steps_json = ?, pinned = ?,
       revision = ?, updated_at = ?, source = ?, sketch_id = ? WHERE id = ?`,
      f.title,
      f.note,
      f.targetDate,
      f.target,
      toJson(f.steps),
      int(f.pinned),
      g.revision,
      g.updatedAt,
      f.source ?? null,
      f.sketchId ?? null,
      g.id,
    );
  }

  delete(id: string): void {
    run(this.db, "DELETE FROM goals WHERE id = ?", id);
  }
}
