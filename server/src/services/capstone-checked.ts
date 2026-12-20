// Snapshot of the two-version capstone pair (AC1) at the moment of the latest rubric check, stored in `settings`
// keyed to `capstone_state.checked` so first release verifies both versions and accepts release from either editor.
import { type Db, fromJson, get, run, toJson } from "../db/index.ts";

export interface CheckedRef {
  sketchId: string;
  version: number;
}

export interface CheckedPair {
  primary: CheckedRef;
  a: CheckedRef | null;
  b: CheckedRef | null;
}

export const CHECKED_PAIR_PREFIX = "capstone.checkedVersions.";

const keyOf = (capstoneId: string): string => `${CHECKED_PAIR_PREFIX}${capstoneId}`;

export function saveCheckedPair(db: Db, capstoneId: string, pair: CheckedPair, at: string): void {
  run(
    db,
    `INSERT INTO settings (key, value_json, updated_at) VALUES (?, ?, ?)
     ON CONFLICT (key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`,
    keyOf(capstoneId),
    toJson(pair),
    at,
  );
}

/** Reads the checked pair if and only if its primary matches the capstone's current `checked` pointer. */
export function readCheckedPair(db: Db, capstoneId: string, primary: CheckedRef): CheckedPair | null {
  const row = get<{ value_json: string }>(
    db,
    "SELECT value_json FROM settings WHERE key = ?",
    keyOf(capstoneId),
  );
  if (row === null) return null;
  const parsed = fromJson<CheckedPair | null>(row.value_json, null);
  if (
    parsed === null ||
    parsed.primary?.sketchId !== primary.sketchId ||
    parsed.primary?.version !== primary.version
  )
    return null;
  return parsed;
}
