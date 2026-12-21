// SQLite (bun:sqlite): one connection, WAL, foreign keys on. The server is the single writer.
import { Database, type SQLQueryBindings } from "bun:sqlite";
import { chmodSync, mkdirSync, statSync } from "node:fs";
import { dirname } from "node:path";
import { loadMigrations, migrate } from "./migrate.ts";

export type Db = Database;
export type Bind = SQLQueryBindings;
export type Row = Record<string, unknown>;

export interface OpenOptions {
  /** Run pending migrations (default true). */
  migrate?: boolean;
  /** Called once before upgrading an existing database on disk. A failure leaves its schema intact. */
  beforeUpgrade?: (db: Db, version: number) => void;
}

export function openDb(path: string, options: OpenOptions = {}): Db {
  // The data directory holds the learner's history, audio and backups: private to the user (0700) when
  // Oak creates it. An existing directory is left as the learner set it.
  if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  const db = new Database(path, { create: true, strict: true });
  // SQLite creates the -wal and -shm files with the database file's mode: 0600 covers all three.
  if (path !== ":memory:") tightenMode(path, 0o600);
  db.run("PRAGMA busy_timeout = 5000");
  db.run("PRAGMA journal_mode = WAL");
  db.run("PRAGMA foreign_keys = ON");
  db.run("PRAGMA synchronous = NORMAL");
  db.run("PRAGMA cache_size = -16000");
  db.run("PRAGMA temp_store = MEMORY");
  db.run("PRAGMA mmap_size = 67108864");
  if (options.migrate !== false) {
    try {
      const migrations = loadMigrations();
      const version = schemaVersion(db);
      if (path !== ":memory:" && version > 0 && version < migrations.length)
        options.beforeUpgrade?.(db, version);
      migrate(db, migrations);
    } catch (error) {
      db.close();
      throw error;
    }
  }
  return db;
}

/** Removes group and other permission bits a file has beyond `mode` (never widens). */
export function tightenMode(path: string, mode: number): void {
  try {
    const cur = statSync(path).mode & 0o777;
    if ((cur & ~mode) !== 0) chmodSync(path, cur & mode);
  } catch {
    /* not there (yet) or not ours: nothing to tighten */
  }
}

/** Run `fn` in one transaction (BEGIN IMMEDIATE); a throw rolls everything back. Nested calls join the outer one. */
export function tx<T>(db: Db, fn: () => T): T {
  if (db.inTransaction) return fn();
  return db.transaction(fn).immediate();
}

export function all<T = Row>(db: Db, sql: string, ...params: Bind[]): T[] {
  return db.query(sql).all(...params) as T[];
}
export function get<T = Row>(db: Db, sql: string, ...params: Bind[]): T | null {
  return (db.query(sql).get(...params) as T | null) ?? null;
}
export function run(db: Db, sql: string, ...params: Bind[]): { changes: number; lastInsertRowid: number } {
  const r = db.query(sql).run(...params);
  return { changes: r.changes, lastInsertRowid: Number(r.lastInsertRowid) };
}

// --- column helpers -------------------------------------------------------------------------------

export const bool = (v: unknown): boolean => v === 1 || v === true || v === 1n;
export const int = (v: boolean): 0 | 1 => (v ? 1 : 0);
export const toJson = (v: unknown): string => JSON.stringify(v);
export const toJsonOrNull = (v: unknown): string | null =>
  v === null || v === undefined ? null : JSON.stringify(v);

/** Parse a `*_json` column; a NULL or unreadable value gives `fallback`. */
export function fromJson<T>(text: unknown, fallback: T): T {
  if (typeof text !== "string" || text === "") return fallback;
  try {
    return JSON.parse(text) as T;
  } catch {
    return fallback;
  }
}

/** User tables in creation order (parents before children), without SQLite's own. */
export function tableNames(db: Db): string[] {
  return all<{ name: string }>(
    db,
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY rowid",
  ).map((r) => r.name);
}

export function schemaVersion(db: Db): number {
  return Number(get<{ user_version: number }>(db, "PRAGMA user_version")?.user_version ?? 0);
}
