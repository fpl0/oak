// SQLite repository for srs_leeches, practice_routines, and rolling drill_trials windows.
import type { LeechStatus, PracticeRoutine, RoutineBlock } from "@oak/api";
import { all, bool, type Db, fromJson, get, int, run, toJson, toJsonOrNull } from "../index.ts";

export interface LeechRow {
  cardId: string;
  status: LeechStatus;
  triggeredAt: string;
  consecutiveAgain: number;
  leechCount: number;
  cooldownUntil: string | null;
  confusion: [string, string] | null;
  resolvedAt: string | null;
  updatedAt: string;
}

interface RawLeechRow {
  card_id: string;
  status: string;
  triggered_at: string;
  consecutive_again: number;
  leech_count: number;
  cooldown_until: string | null;
  confusion_json: string | null;
  resolved_at: string | null;
  updated_at: string;
}

function toLeechRow(r: RawLeechRow): LeechRow {
  return {
    cardId: r.card_id,
    status: r.status as LeechStatus,
    triggeredAt: r.triggered_at,
    consecutiveAgain: r.consecutive_again,
    leechCount: r.leech_count,
    cooldownUntil: r.cooldown_until,
    confusion: fromJson<[string, string] | null>(r.confusion_json, null),
    resolvedAt: r.resolved_at,
    updatedAt: r.updated_at,
  };
}

interface RawRoutineRow {
  id: string;
  name: string;
  active: number;
  days_mask: number;
  blocks_json: string;
  created_at: string;
  updated_at: string;
}

function toRoutine(r: RawRoutineRow): PracticeRoutine {
  return {
    id: r.id,
    name: r.name,
    active: bool(r.active),
    daysMask: r.days_mask,
    blocks: fromJson<RoutineBlock[]>(r.blocks_json, []),
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

export interface AdaptiveTrialRow {
  familyId: string;
  category: string;
  level: number;
  credit: number;
  correct: boolean;
  confusion: [string, string] | null;
  params: Record<string, unknown>;
  revealed: boolean;
  response: { answer: unknown; skipped: boolean };
  at: string;
}

interface RawAdaptiveTrialRow {
  family_id: string;
  category: string;
  level: number;
  credit: number;
  correct: number;
  trial_json: string;
  response_json: string;
  at: string;
}

export class AdaptiveRepo {
  constructor(private readonly db: Db) {}

  // --- srs_leeches ---

  get(cardId: string): LeechRow | null {
    const row = get<RawLeechRow>(this.db, "SELECT * FROM srs_leeches WHERE card_id = ?", cardId);
    return row === null ? null : toLeechRow(row);
  }

  list(statuses?: readonly LeechStatus[]): LeechRow[] {
    if (!statuses || statuses.length === 0) {
      return all<RawLeechRow>(this.db, "SELECT * FROM srs_leeches ORDER BY triggered_at DESC, card_id").map(
        toLeechRow,
      );
    }
    const marks = statuses.map(() => "?").join(", ");
    return all<RawLeechRow>(
      this.db,
      `SELECT * FROM srs_leeches WHERE status IN (${marks}) ORDER BY triggered_at DESC, card_id`,
      ...statuses,
    ).map(toLeechRow);
  }

  activeLeeches(): LeechRow[] {
    return this.list(["open", "in_rehab"]);
  }

  upsert(row: LeechRow): LeechRow {
    run(
      this.db,
      `INSERT INTO srs_leeches
         (card_id, status, triggered_at, consecutive_again, leech_count, cooldown_until, confusion_json, resolved_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (card_id) DO UPDATE SET
         status = excluded.status,
         triggered_at = excluded.triggered_at,
         consecutive_again = excluded.consecutive_again,
         leech_count = excluded.leech_count,
         cooldown_until = excluded.cooldown_until,
         confusion_json = excluded.confusion_json,
         resolved_at = excluded.resolved_at,
         updated_at = excluded.updated_at`,
      row.cardId,
      row.status,
      row.triggeredAt,
      row.consecutiveAgain,
      row.leechCount,
      row.cooldownUntil,
      toJsonOrNull(row.confusion),
      row.resolvedAt,
      row.updatedAt,
    );
    return row;
  }

  updateStatus(
    cardId: string,
    status: LeechStatus,
    at: string,
    extra: { resolvedAt?: string | null; cooldownUntil?: string | null; consecutiveAgain?: number } = {},
  ): LeechRow | null {
    const cur = this.get(cardId);
    if (cur === null) return null;
    return this.upsert({
      ...cur,
      status,
      resolvedAt: extra.resolvedAt === undefined ? cur.resolvedAt : extra.resolvedAt,
      cooldownUntil: extra.cooldownUntil === undefined ? cur.cooldownUntil : extra.cooldownUntil,
      consecutiveAgain: extra.consecutiveAgain === undefined ? cur.consecutiveAgain : extra.consecutiveAgain,
      updatedAt: at,
    });
  }

  delete(cardId: string): void {
    run(this.db, "DELETE FROM srs_leeches WHERE card_id = ?", cardId);
  }

  // --- drill_trials rolling window ---

  recentTrials(sinceIso: string, familyId?: string, limit = 2000): AdaptiveTrialRow[] {
    const rows =
      familyId !== undefined
        ? all<RawAdaptiveTrialRow>(
            this.db,
            `SELECT family_id, category, level, credit, correct, trial_json, response_json, at
             FROM drill_trials
             WHERE at >= ? AND family_id = ?
             ORDER BY at DESC
             LIMIT ?`,
            sinceIso,
            familyId,
            limit,
          )
        : all<RawAdaptiveTrialRow>(
            this.db,
            `SELECT family_id, category, level, credit, correct, trial_json, response_json, at
             FROM drill_trials
             WHERE at >= ?
             ORDER BY at DESC
             LIMIT ?`,
            sinceIso,
            limit,
          );
    return rows.map((r) => {
      const trial = fromJson<{
        params?: Record<string, unknown>;
        confusion?: [string, string] | null;
        revealed?: boolean;
      }>(r.trial_json, {});
      const resp = fromJson<{ answer?: unknown; skipped?: boolean }>(r.response_json, {});
      return {
        familyId: r.family_id,
        category: r.category,
        level: r.level,
        credit: r.credit,
        correct: bool(r.correct),
        confusion: Array.isArray(trial.confusion) && trial.confusion.length === 2 ? trial.confusion : null,
        params: trial.params ?? {},
        revealed: trial.revealed === true,
        response: { answer: resp.answer ?? null, skipped: resp.skipped === true },
        at: r.at,
      };
    });
  }

  // --- practice_routines ---

  listRoutines(): PracticeRoutine[] {
    return all<RawRoutineRow>(
      this.db,
      "SELECT * FROM practice_routines ORDER BY active DESC, updated_at DESC, id",
    ).map(toRoutine);
  }

  getRoutine(id: string): PracticeRoutine | null {
    const row = get<RawRoutineRow>(this.db, "SELECT * FROM practice_routines WHERE id = ?", id);
    return row === null ? null : toRoutine(row);
  }

  saveRoutine(routine: PracticeRoutine): PracticeRoutine {
    run(
      this.db,
      `INSERT INTO practice_routines (id, name, active, days_mask, blocks_json, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (id) DO UPDATE SET
         name = excluded.name,
         active = excluded.active,
         days_mask = excluded.days_mask,
         blocks_json = excluded.blocks_json,
         updated_at = excluded.updated_at`,
      routine.id,
      routine.name,
      int(routine.active),
      routine.daysMask,
      toJson(routine.blocks),
      routine.createdAt,
      routine.updatedAt,
    );
    return routine;
  }

  deleteRoutine(id: string): boolean {
    const res = run(this.db, "DELETE FROM practice_routines WHERE id = ?", id);
    return res.changes > 0;
  }
}
