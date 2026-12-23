// Backups (contracts §11.10): the daily automatic `VACUUM INTO`, `.oakbackup` export (backup.json plus
// the learner's audio and recorded album versions by default), import (validate → safety copy → one
// transaction replacing every table, append-only triggers dropped and recreated → audio written by
// hash → migrated forward when older), and the data reset. Secrets are never part of any of it.
import { Database } from "bun:sqlite";
import { randomUUID } from "node:crypto";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmdirSync,
  rmSync,
  statSync,
} from "node:fs";
import { dirname, join, relative } from "node:path";
import { BACKUP_FORMAT_VERSION, type BackupManifest, BackupManifestSchema } from "@oak/api";
import type { WalkthroughDef } from "@oak/content-kit";
import { type Db, schemaVersion, tableNames, tightenMode } from "../db/index.ts";
import { latestVersion, loadMigrations, migrate, triggerDdl } from "../db/migrate.ts";
import { decodeGoal, GoalsRepo } from "../db/repos/goals.ts";
import { OFFERS_KEY } from "../db/repos/voice.ts";
import { ApiError, badRequest } from "../errors.ts";
import { readZip, writeZip, type ZipEntry, ZipError } from "../lib/zip.ts";
import { MAX_BINARY_BYTES } from "../routes/define.ts";
import { type AudioStore, sha256 } from "./audio-store.ts";
import { CHECKED_PAIR_PREFIX } from "./capstone-checked.ts";
import { localWalkthroughFile, walkthroughPath } from "./walkthroughs.ts";

export const KEEP_DAILY = 14;
/** Tables a data reset keeps: the owner's notes and verdicts are about Oak, not the learner's progress (migration 0013). */
export const RESET_KEEPS: readonly string[] = ["felt_notes", "proposal_marks"];
const MANIFEST = "backup.json";
const MAX_ENTRIES = 50_000;
/** The only file names an archive may carry besides backup.json (export writes, import accepts). */
const ARCHIVE_AUDIO_PATH =
  /^(audio\/[0-9a-f]{64}\.[a-z0-9]{2,5}|album\/[A-Za-z0-9_-]+\/v\d+(?:-t\d+)?\.[a-z0-9]{2,5})$/;

// Definition membership and backup:true are checked as well as this narrow archive namespace.
const ARCHIVE_WALKTHROUGH_PATH = /^walkthroughs\/(wt\.[a-z0-9-]+)\/([^\\\0]+)$/;

export interface BackupPaths {
  walkthroughs: string;
  backupsDir: string;
  store: AudioStore;
}

function compact(day: string): string {
  return day.replaceAll("-", "");
}

/** `VACUUM INTO <backups>/oak-YYYYMMDD.db` on the first launch of a day; keeps the newest 14. Returns the path, or null when today's exists. */
export function dailyBackup(db: Db, backupsDir: string, day: string): string | null {
  mkdirSync(backupsDir, { recursive: true, mode: 0o700 });
  const path = join(backupsDir, `oak-${compact(day)}.db`);
  if (existsSync(path)) return null;
  db.run("VACUUM INTO ?", [path]);
  tightenMode(path, 0o600);
  const daily = readdirSync(backupsDir)
    .filter((f) => /^oak-\d{8}\.db$/.test(f))
    .sort();
  for (const old of daily.slice(0, Math.max(0, daily.length - KEEP_DAILY)))
    rmSync(join(backupsDir, old), { force: true });
  return path;
}

export function lastAutomatic(backupsDir: string): string | null {
  if (!existsSync(backupsDir)) return null;
  const last = readdirSync(backupsDir)
    .filter((f) => /^oak-\d{8}\.db$/.test(f))
    .sort()
    .at(-1);
  if (last === undefined) return null;
  const d = last.slice(4, 12);
  return `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`;
}

/** A copy of the current state before anything replaces it. */
export function safetyCopy(db: Db, backupsDir: string, label: string, now: Date): string {
  mkdirSync(backupsDir, { recursive: true, mode: 0o700 });
  const stamp = now.toISOString().replaceAll(/[:.]/g, "-");
  // Two copies at one clock reading (a frozen dev clock, two quick resets) get distinct names.
  let path = join(backupsDir, `${label}-${stamp}.db`);
  for (let n = 2; existsSync(path); n++) path = join(backupsDir, `${label}-${stamp}-${n}.db`);
  db.run("VACUUM INTO ?", [path]);
  tightenMode(path, 0o600);
  return path;
}

function dumpTables(db: Db): Record<string, Record<string, unknown>[]> {
  const out: Record<string, Record<string, unknown>[]> = {};
  for (const t of tableNames(db))
    out[t] = db.query(`SELECT * FROM "${t}"`).all() as Record<string, unknown>[];
  return out;
}

interface FileRef {
  /** Path inside the archive. */
  name: string;
  abs: string;
  recording?: { label: string; bytes: number };
}

// Own recordings are named by content. A waveform shares its recording's name, not its bytes.
function matchesAudioName(name: string, hash: string): boolean {
  const own = /^audio\/([0-9a-f]{64})\.([a-z0-9]{2,5})$/.exec(name);
  return own === null || own[2] === "peaks" || own[1] === hash;
}

function unavailableRecording(label: string): never {
  throw badRequest(`“${label}” is missing or damaged. Restore the recording or export without audio.`);
}
interface FileMove {
  abs: string;
  aside: string;
}

/** A data directory can span mounts. Only cross-device moves need a copy. */
function moveFile(from: string, to: string) {
  mkdirSync(dirname(to), { recursive: true, mode: 0o700 });
  try {
    renameSync(from, to);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "EXDEV") throw error;
    copyFileSync(from, to);
    rmSync(from);
  }
}

export class BackupService {
  // A restore can replay the very same profile and timestamps. Keep this
  // marker outside the archive and advance it only on a live DB commit.
  #revision = randomUUID();
  get revision(): string {
    return this.#revision;
  }

  constructor(
    private readonly db: Db,
    private readonly paths: BackupPaths,
    private readonly opts: {
      contentVersion: () => string | null;
      now: () => Date;
      walkthroughs: () => readonly WalkthroughDef[];
    },
  ) {}

  #walkthroughFiles(): FileRef[] {
    const out: FileRef[] = [];
    for (const def of this.opts.walkthroughs()) {
      for (const file of def.files) {
        if (!file.backup) continue;
        const name = `walkthroughs/${def.id}/${file.path}`;
        if (!ARCHIVE_WALKTHROUGH_PATH.test(name)) continue;
        const abs = localWalkthroughFile(this.paths.walkthroughs, def.id, file.path);
        if (abs !== null) out.push({ name, abs });
      }
    }
    return out;
  }

  #walkthroughDestination(name: string): string | null {
    const match = ARCHIVE_WALKTHROUGH_PATH.exec(name);
    if (match === null) return null;
    const id = match[1] as string;
    const path = match[2] as string;
    if (
      !this.opts.walkthroughs().some((d) => d.id === id && d.files.some((f) => f.path === path && f.backup))
    )
      return null;
    return walkthroughPath(this.paths.walkthroughs, id, path);
  }

  #files(includeMissing = false): FileRef[] {
    const out: FileRef[] = [];
    // A stored path that escapes the audio folders (an edited or hostile imported backup) is skipped,
    // never followed and never allowed to break the export.
    const resolve = (stored: string): string | null => {
      if (!ARCHIVE_AUDIO_PATH.test(stored)) return null;
      try {
        const abs = this.paths.store.resolveStored(stored);
        return includeMissing || this.paths.store.exists(abs) ? abs : null;
      } catch {
        return null;
      }
    };
    const audio = this.db
      .query("SELECT stored_path, peaks_path, original_name, bytes FROM audio_files ORDER BY id")
      .all() as {
      stored_path: string;
      peaks_path: string | null;
      original_name: string;
      bytes: number;
    }[];
    for (const a of audio) {
      const abs = resolve(a.stored_path);
      if (abs !== null)
        out.push({ name: a.stored_path, abs, recording: { label: a.original_name, bytes: a.bytes } });
      if (a.peaks_path !== null) {
        const peaks = resolve(a.peaks_path);
        if (peaks !== null) out.push({ name: a.peaks_path, abs: peaks });
      }
    }
    // Wave 6 (d20): every take of every version, not only the one that plays (nothing a learner recorded is lost
    // in a backup). A version's own `audio_path` is one of its takes; an older database has only that column.
    const album = this.db
      .query(
        `SELECT audio_path, MAX(bytes) AS bytes FROM (
           SELECT audio_path, bytes FROM album_takes
           UNION ALL SELECT audio_path, 0 FROM album_track_versions WHERE audio_path IS NOT NULL
         ) GROUP BY audio_path ORDER BY audio_path`,
      )
      .all() as {
      audio_path: string;
      bytes: number;
    }[];
    for (const a of album) {
      const abs = resolve(a.audio_path);
      if (abs !== null)
        out.push({ name: a.audio_path, abs, recording: { label: a.audio_path, bytes: a.bytes } });
    }
    return out;
  }

  info(): {
    bytesWithAudio: number;
    bytesWithoutAudio: number;
    lastAutomatic: string | null;
    ownAudio: { files: number; bytes: number; unusedFiles: number; unusedBytes: number };
    albumAudioBytes: number;
    albumAudio: { trackId: string; version: number; bytes: number }[];
  } {
    const json = new TextEncoder().encode(JSON.stringify(dumpTables(this.db))).length + 512;
    const walkthroughBytes = this.#walkthroughFiles().reduce(
      (s, f) => s + statSync(f.abs).size + 76 + 2 * f.name.length,
      0,
    );
    const files = this.#files().reduce((s, f) => s + statSync(f.abs).size + 76 + 2 * f.name.length, 0);
    // Wave 4 (kit's Settings › Data): the learner's own recordings, and those no transcription project uses any more.
    const own = this.db
      .query(
        `SELECT a.bytes AS bytes, EXISTS (SELECT 1 FROM transcriptions t WHERE t.audio_id = a.id) AS used
         FROM audio_files a`,
      )
      .all() as { bytes: number; used: number }[];
    const album = this.db
      .query(
        `SELECT track_id, version, audio_path FROM album_takes
         UNION SELECT track_id, version, audio_path FROM album_track_versions WHERE audio_path IS NOT NULL
         ORDER BY track_id, version, audio_path`,
      )
      .all() as { track_id: string; version: number; audio_path: string }[];
    let albumAudioBytes = 0;
    // One line per version: the bytes of every take of it (d20).
    const albumAudio: { trackId: string; version: number; bytes: number }[] = [];
    for (const a of album) {
      try {
        const abs = this.paths.store.resolveStored(a.audio_path);
        if (!this.paths.store.exists(abs)) continue;
        const bytes = statSync(abs).size;
        albumAudioBytes += bytes;
        const line = albumAudio.find((x) => x.trackId === a.track_id && x.version === a.version);
        if (line === undefined) albumAudio.push({ trackId: a.track_id, version: a.version, bytes });
        else line.bytes += bytes;
      } catch {
        // A stored path outside the audio folders is never followed (as in the export).
      }
    }
    const unused = own.filter((a) => a.used === 0);
    return {
      bytesWithAudio: json + walkthroughBytes + files,
      bytesWithoutAudio: json + walkthroughBytes,
      lastAutomatic: lastAutomatic(this.paths.backupsDir),
      ownAudio: {
        files: own.length,
        bytes: own.reduce((s, a) => s + a.bytes, 0),
        unusedFiles: unused.length,
        unusedBytes: unused.reduce((s, a) => s + a.bytes, 0),
      },
      albumAudioBytes,
      albumAudio,
    };
  }

  export(withAudio: boolean): { bytes: Uint8Array; filename: string } {
    const files = [...(withAudio ? this.#files(true) : []), ...this.#walkthroughFiles()];
    const entries: ZipEntry[] = [];
    const listed: NonNullable<BackupManifest["files"]> = [];
    // The writer stores uncompressed entries. Keep the result inside the restore route's limits.
    let size = 22;
    const add = (name: string, data: Uint8Array) => {
      size += data.length + 76 + 2 * Buffer.byteLength(name);
      if (size > MAX_BINARY_BYTES || entries.length >= MAX_ENTRIES)
        throw badRequest("This backup would exceed Oak’s restore limit. Try exporting without audio.");
      if (name === MANIFEST) entries.unshift({ name, data });
      else entries.push({ name, data });
    };
    for (const f of files) {
      if (f.name.startsWith("audio/") && !f.recording && !this.paths.store.exists(f.abs)) continue;
      let data: Uint8Array;
      try {
        data = readFileSync(f.abs);
      } catch (error) {
        if (f.recording) unavailableRecording(f.recording.label);
        throw error;
      }
      const hash = sha256(data);
      // Older album takes have no recorded size (zero).
      if (
        f.recording &&
        (!data.length ||
          (f.recording.bytes > 0 && data.length !== f.recording.bytes) ||
          !matchesAudioName(f.name, hash))
      )
        unavailableRecording(f.recording.label);
      add(f.name, data);
      listed.push({ path: f.name, bytes: data.length, sha256: hash });
    }
    const now = this.opts.now();
    const manifest: BackupManifest = {
      format: "oak-backup",
      formatVersion: BACKUP_FORMAT_VERSION,
      schemaVersion: schemaVersion(this.db),
      contentVersion: this.opts.contentVersion(),
      exportedAt: now.toISOString(),
      tables: dumpTables(this.db),
      ...(withAudio || listed.length > 0 ? { files: listed } : {}),
    };
    add(MANIFEST, new TextEncoder().encode(JSON.stringify(manifest)));
    return { bytes: writeZip(entries), filename: `oak-${now.toISOString().slice(0, 10)}.oakbackup` };
  }

  /** Validates goal rows (format, unique pin, recording links) before SQLite inserts. */
  #validateGoals(tables: Record<string, Record<string, unknown>[]>): void {
    try {
      const ids = new Set<string>();
      let pinned = false;
      // Recording links live in steps_json. Check the relationship that SQL
      // cannot, even for an export that intentionally omitted the audio files.
      const recordings = new Set(
        tables.transcriptions?.filter((t) => t.source_kind === "own-audio").map((t) => t.id),
      );
      for (const row of tables.goals ?? []) {
        const goal = decodeGoal(row);
        if (ids.has(goal.id) || (goal.fields.pinned && pinned)) throw badRequest("Duplicate goal or pin.");
        if (goal.fields.steps.some((step) => step.transcriptionId && !recordings.has(step.transcriptionId)))
          throw badRequest("Recording project missing.");
        pinned ||= goal.fields.pinned;
        ids.add(goal.id);
      }
    } catch {
      throw badRequest("The backup contains an invalid goal.");
    }
  }

  /** Validates and migrates a backup's tables through an in-memory scratch database before touching live state. */
  #forward(manifest: BackupManifest): Record<string, Record<string, unknown>[]> {
    const latest = latestVersion();
    if (manifest.schemaVersion < 1) throw badRequest("this backup has an invalid schema version");
    const scratch = new Database(":memory:", { strict: true });
    try {
      const migrations = loadMigrations();
      migrate(scratch, migrations.slice(0, manifest.schemaVersion));
      if (tableNames(scratch).includes("goals")) this.#validateGoals(manifest.tables);
      this.#replaceAll(scratch, manifest.tables);
      if (manifest.schemaVersion === latest) {
        markForReview(scratch);
        return manifest.tables;
      }
      migrate(scratch, migrations);
      const out = dumpTables(scratch);
      this.#validateGoals(out);
      markForReview(scratch);
      return out;
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw badRequest(
        `the backup's rows are not valid: ${error instanceof Error ? error.message : String(error)}`,
      );
    } finally {
      scratch.close();
    }
  }

  /** Deletes every row of every table and inserts `tables`, in one transaction, triggers dropped and recreated. */
  #replaceAll(
    db: Db,
    tables: Record<string, Record<string, unknown>[]>,
    beforeCommit?: () => void,
  ): { tables: number; rows: number } {
    const names = tableNames(db);
    const triggers = triggerDdl(db);
    let rows = 0;
    let count = 0;
    db.run("PRAGMA foreign_keys = OFF");
    try {
      db.transaction(() => {
        for (const t of triggers) db.run(`DROP TRIGGER IF EXISTS "${t.name}"`);
        for (const t of [...names].reverse()) db.run(`DELETE FROM "${t}"`);
        for (const t of names) {
          const list = tables[t];
          if (list === undefined) continue;
          count += 1;
          const cols = (db.query(`PRAGMA table_info("${t}")`).all() as { name: string }[]).map((c) => c.name);
          for (const row of list) {
            const keys = Object.keys(row).filter((k) => cols.includes(k));
            if (keys.length === 0) continue;
            const marks = keys.map(() => "?").join(", ");
            db.query(`INSERT INTO "${t}" (${keys.map((k) => `"${k}"`).join(", ")}) VALUES (${marks})`).run(
              ...keys.map((k) => normalizeValue(row[k])),
            );
            rows += 1;
          }
        }
        for (const t of triggers) db.run(t.sql);
        const fk = db.query("PRAGMA foreign_key_check").all();
        if (fk.length > 0) throw badRequest("the backup's rows do not fit together (foreign keys)");
        if (tables.goals?.length && names.includes("goals")) {
          // A baseline ahead of the restored course would swallow future progress. Compare against
          // the newly inserted records before committing so a damaged export cannot replace the learner.
          const goals = new GoalsRepo(db);
          const counts = goals.counts();
          let list: ReturnType<GoalsRepo["list"]>;
          try {
            list = goals.list();
          } catch {
            throw badRequest("The backup contains an invalid goal.");
          }
          if (list.some((goal) => goal.baseline > counts[goal.fields.kind]))
            throw badRequest("The backup contains a goal with missing progress records.");
        }
        beforeCommit?.();
      }).immediate();
      if (db === this.db) this.#revision = randomUUID();
    } finally {
      db.run("PRAGMA foreign_keys = ON");
    }
    return { tables: count, rows };
  }

  import(bytes: Uint8Array): {
    ok: true;
    tables: number;
    rows: number;
    audioFiles: number;
    orphanedFiles: number;
    migratedFrom: number | null;
    safetyCopy: string;
  } {
    let files: Map<string, Uint8Array>;
    try {
      // Stored entries: the archive is about the size of its content. Deflated ones may not inflate past
      // twice the upload limit in all.
      files = readZip(bytes, { maxEntries: MAX_ENTRIES, maxBytes: 2 * MAX_BINARY_BYTES });
    } catch (e) {
      throw badRequest(
        e instanceof ZipError ? `not a readable .oakbackup: ${e.message}` : "not a readable .oakbackup",
      );
    }
    const raw = files.get(MANIFEST);
    if (raw === undefined) throw badRequest("backup.json is missing");
    let json: unknown;
    try {
      json = JSON.parse(new TextDecoder().decode(raw));
    } catch {
      throw badRequest("backup.json is not JSON");
    }
    const parsed = BackupManifestSchema.safeParse(json);
    if (!parsed.success)
      throw badRequest(
        "backup.json does not match the backup format",
        parsed.error.issues.slice(0, 20).map((i) => ({ path: i.path.join("."), message: i.message })),
      );
    const manifest = parsed.data;
    if (manifest.formatVersion > BACKUP_FORMAT_VERSION)
      throw badRequest("this backup was made by a newer Oak");
    if (manifest.schemaVersion < 1) throw badRequest("this backup has an invalid schema version");
    if (manifest.schemaVersion > latestVersion())
      throw badRequest("this backup's database is newer than this Oak");
    // Audio must match its manifest entry before anything is replaced.
    const audio = new Map<string, { name: string; data: Uint8Array }>();
    for (const f of manifest.files ?? []) {
      const data = files.get(f.path);
      if (data === undefined) throw badRequest(`${f.path} is listed but missing`);
      if (data.length !== f.bytes || sha256(data) !== f.sha256) throw badRequest(`${f.path} is damaged`);
      const abs = ARCHIVE_AUDIO_PATH.test(f.path)
        ? this.paths.store.resolveStored(f.path)
        : this.#walkthroughDestination(f.path);
      if (abs === null) throw badRequest(`${f.path} is not an allowed backup path`);
      if (!matchesAudioName(f.path, f.sha256))
        throw badRequest(`${f.path} does not hold the audio its name says`);
      audio.set(abs, { name: f.path, data });
    }
    const tables = this.#forward(manifest);
    const copy = safetyCopy(this.db, this.paths.backupsDir, "pre-import", this.opts.now());
    const staged = new Map<string, string>();
    const displaced: FileMove[] = [];
    const installed: string[] = [];
    let audioFiles = 0;
    let orphanedFiles = 0;
    let result: { tables: number; rows: number };
    try {
      result = this.#replaceAll(this.db, tables, () => {
        markForReview(this.db);
        const writes = new Map<string, Uint8Array>();
        const walkthroughWrites = new Map<string, Uint8Array>();
        for (const [abs, entry] of audio) {
          if (ARCHIVE_AUDIO_PATH.test(entry.name)) writes.set(abs, entry.data);
          else walkthroughWrites.set(abs, entry.data);
        }
        const { moves, referenced } = this.#displacedRecordings(copy.replace(/\.db$/, "-audio"), writes);
        audioFiles = referenced;
        orphanedFiles = moves.length;
        // A step can already exist locally. Keep a differing copy beside
        // the database and restore it too if installation or commit fails.
        const oldSteps = copy.replace(/\.db$/, "-walkthroughs");
        for (const [abs, data] of walkthroughWrites) {
          if (existsSync(abs) && statSync(abs).isFile()) {
            if (readFileSync(abs).equals(data)) continue;
            moves.push({ abs, aside: join(oldSteps, relative(this.paths.walkthroughs, abs)) });
          }
          writes.set(abs, data);
        }
        // Stage beside each destination. If space runs out, no live recording
        // has moved and SQLite still has the original rows to roll back to.
        for (const [abs, data] of writes) {
          const temp = join(dirname(abs), `.oak-import-${randomUUID()}.tmp`);
          staged.set(abs, temp);
          this.paths.store.write(temp, data);
        }
        for (const file of moves) {
          moveFile(file.abs, file.aside);
          displaced.push(file);
        }
        for (const [abs, temp] of staged) {
          renameSync(temp, abs);
          installed.push(abs);
        }
      });
    } catch (error) {
      // The final rename or the database commit can also fail. Try every
      // restoration even if one path fails. The pre-import copy survives.
      const failures: unknown[] = [];
      for (const abs of installed) {
        try {
          rmSync(abs, { force: true });
        } catch (e) {
          failures.push(e);
        }
      }
      for (const { aside, abs } of displaced) {
        try {
          moveFile(aside, abs);
        } catch (e) {
          failures.push(e);
        }
      }
      if (failures.length)
        throw new AggregateError([error, ...failures], `Could not restore every file. Safety copy: ${copy}`);
      throw error;
    } finally {
      for (const temp of staged.values()) {
        try {
          rmSync(temp, { force: true });
        } catch {
          // A leftover staging file has no database reference.
        }
      }
      const dirs = new Set([...displaced.map((m) => dirname(m.abs)), ...[...staged.keys()].map(dirname)]);
      for (const dir of dirs) {
        if (dirname(dir) !== this.paths.store.albumDir) continue;
        try {
          rmdirSync(dir);
        } catch {
          // Remove only empty track folders touched by this import.
        }
      }
    }
    return {
      ok: true,
      tables: result.tables,
      rows: result.rows,
      audioFiles,
      orphanedFiles,
      migratedFrom: manifest.schemaVersion === latestVersion() ? null : manifest.schemaVersion,
      safetyCopy: copy,
    };
  }

  /**
   * Plan moves of displaced recordings next to the pre-import safety copy
   * (`<copy>-audio/{audio,album}/…`). Leave identical files in place and skip rewriting them.
   */
  #displacedRecordings(
    dest: string,
    writes: Map<string, Uint8Array>,
  ): { moves: FileMove[]; referenced: number } {
    const keep = new Set(this.#files(true).map((f) => f.abs));
    // Missing files normally arrive in the archive. Ignore any extras the imported rows do not use.
    for (const abs of writes.keys()) if (!keep.has(abs)) writes.delete(abs);
    const referenced = writes.size;
    const { audioDir, albumDir } = this.paths.store;
    const moves: FileMove[] = [];
    const walk = (dir: string, base: string, label: string): void => {
      if (!existsSync(dir)) return;
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const abs = join(dir, entry.name);
        if (entry.isDirectory()) {
          walk(abs, base, label);
          continue;
        }
        if (!entry.isFile()) continue;
        if (keep.has(abs)) {
          // Two copies of a project can record different takes under the same track/version/take number.
          const incoming = writes.get(abs);
          if (incoming === undefined) continue;
          if (readFileSync(abs).equals(incoming)) {
            writes.delete(abs);
            continue;
          }
        }
        moves.push({ abs, aside: join(dest, label, relative(base, abs)) });
      }
    };
    walk(audioDir, audioDir, "audio");
    walk(albumDir, albumDir, "album");
    return { moves, referenced };
  }

  /** Keep original works, preferences, tutor history and accounting when returning to the first lesson.
   * New tables are preserved by default. This also leaves the learner's audio files in place. */
  restartCourse(): string {
    const copy = safetyCopy(this.db, this.paths.backupsDir, "pre-restart", this.opts.now());
    const tables = dumpTables(this.db);
    for (const table of [
      "onboarding_state",
      "lesson_progress",
      "course_state",
      "core_state",
      "track_focus",
      "track_gates",
      "goals",
      "listening_recall",
      "listening_takes",
      "sessions",
      "session_telemetry",
      "step_telemetry",
      "step_state",
      "step_attempts",
      "checkpoint_attempts",
      "exercise_results",
      "family_state",
      "skill_state",
      "evidence",
      "unlocks",
      "terms_introduced",
      "cando_ledger",
      "listen_marks",
      "streak_days",
      "streak_weeks",
      "rests",
      "srs_cards",
      "srs_revlog",
      "srs_leeches",
      "repair_queue",
      "voice_state",
      "sung_notes",
      "drill_sessions",
      "drill_trials",
      "ladder_sessions",
      "ladder_state",
      "gym_sessions",
      "capstone_sessions",
      "capstone_check_history",
      "capstone_checks",
      "capstone_state",
      "capstone_versions",
      "idempotency_keys",
    ])
      delete tables[table];
    // Review scheduling, paused weeks and prior voice checkpoint offers live alongside real preferences.
    // Leaving these here carries old session days, pauses and pending recalls into the new course.
    if (tables.settings)
      tables.settings = tables.settings.filter(
        ({ key }) =>
          key !== "srs.state" &&
          key !== "pausedWeeks" &&
          key !== OFFERS_KEY &&
          !String(key).startsWith(CHECKED_PAIR_PREFIX),
      );
    const profile = tables.learner_profile?.[0];
    if (profile) {
      // Until onboarding finishes, the streak calendar uses the profile's start date.
      // An old date would backfill empty weeks immediately after a restart.
      profile.created_at = this.opts.now().toISOString();
      profile.onboarded_at = null;
      if (profile.sing_tol_mode === "auto") profile.sing_tolerance_cents = 70;
    }
    if (tables.transcriptions) {
      // Keep the learner's transcription works, but clear course-progress ladder passes and gym links.
      for (const row of tables.transcriptions) {
        row.graded_pass = 0;
        row.gym_id = null;
      }
    }
    this.#replaceAll(this.db, tables);
    return copy;
  }

  /**
   * `POST /api/data/reset`: a safety copy, then every table emptied (except `RESET_KEEPS`, the owner's feedback on
   * Oak itself) and the audio folders cleared.
   */
  reset(): string {
    const copy = safetyCopy(this.db, this.paths.backupsDir, "pre-reset", this.opts.now());
    const kept: Record<string, Record<string, unknown>[]> = {};
    for (const t of RESET_KEEPS)
      kept[t] = this.db.query(`SELECT * FROM "${t}"`).all() as Record<string, unknown>[];
    this.#replaceAll(this.db, kept);
    for (const dir of [this.paths.store.audioDir, this.paths.store.albumDir]) {
      rmSync(dir, { recursive: true, force: true });
      mkdirSync(dir, { recursive: true, mode: 0o700 });
    }
    return copy;
  }
}

/**
 * Every imported sketch and album version runs only after the strict lint (§11.3): flag it for review. Wave 5
 * (carry-over c2): so does every imported transcription version (`review_before_run`, until the learner confirms
 * it), and an imported lesson attempt is marked `imported` (the voicing gate never hands its code back as typed).
 * Unit songs (spec 2026-11-24 §5.4): a take plays its sketch version, flagged above (`UnitSongTake.reviewBeforeRun`
 * reads that flag); a release snapshot holds code of its own (Oak's and every take's), so it is flagged too.
 * Oak 2.0 (migration 0012): saved scraps and the learner's templates hold runnable code of their own, so they are
 * flagged too; catalogs hold plain words only.
 */
export function markForReview(db: Db): void {
  const empty = '{"lockedTools":[],"previewTools":[]}';
  for (const t of ["sketch_versions", "album_track_versions"]) {
    db.run(
      `UPDATE "${t}" SET flags_json = json_set(CASE WHEN json_type(flags_json) = 'object' THEN flags_json ELSE '${empty}' END, '$.reviewBeforeRun', json('true'))`,
    );
  }
  db.run("UPDATE transcription_versions SET review_before_run = 1");
  db.run("UPDATE step_attempts SET imported = 1 WHERE code IS NOT NULL");
  db.run("UPDATE unit_song_releases SET review_before_run = 1");
  db.run("UPDATE scraps SET review_before_run = 1");
  db.run("UPDATE user_templates SET review_before_run = 1");
}

/** JSON gives numbers, strings, booleans and nulls; SQLite STRICT tables want 0/1 for booleans. */
function normalizeValue(v: unknown): string | number | null {
  if (v === null || v === undefined) return null;
  if (typeof v === "boolean") return v ? 1 : 0;
  if (typeof v === "number" || typeof v === "string") return v;
  return JSON.stringify(v);
}
