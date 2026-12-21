import { createHash } from "node:crypto";
import { closeSync, lstatSync, openSync, readSync, statSync } from "node:fs";
import { extname, join, resolve } from "node:path";
import type { WalkthroughStatus } from "@oak/api";
import { isId, type WalkthroughDef } from "@oak/content-kit";
import { tx } from "../db/index.ts";
import { badRequest, conflict, notFound } from "../errors.ts";
import { safeFile } from "../static.ts";
import { mimeFor, serveFile } from "./audio-store.ts";
import type { ServiceContext } from "./context.ts";
import type { LibraryService } from "./library.ts";

/** Already-decoded definition path. Also used for backup destinations, which may not exist yet.
 * Refuse symlinks below the data directory so neither reads nor restores follow them outside it.
 */
export function walkthroughPath(root: string, id: string, path: string): string | null {
  if (!isId("walkthrough", id) || /[\\\0]/.test(path) || /^(?:\/|[A-Za-z]:)/.test(path)) return null;
  const parts = path.split("/");
  if (parts.some((p) => p === "" || p === "." || p === "..")) return null;
  let abs = resolve(root);
  for (const part of ["", id, ...parts]) {
    abs = join(abs, part);
    try {
      if (lstatSync(abs).isSymbolicLink()) return null;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") return null;
    }
  }
  return abs;
}

/** safeFile decodes its input; encode the decoded name so percent characters remain literal. */
export function localWalkthroughFile(root: string, id: string, path: string): string | null {
  if (walkthroughPath(root, id, path) === null) return null;
  return safeFile(join(root, id), encodeURIComponent(path));
}

/** Videos can be large: hash with bounded memory rather than loading the whole file. */
function hashFile(abs: string): string {
  const fd = openSync(abs, "r");
  try {
    const hash = createHash("sha256");
    const buffer = Buffer.allocUnsafe(1024 * 1024);
    for (;;) {
      const read = readSync(fd, buffer);
      if (read === 0) break;
      hash.update(buffer.subarray(0, read));
    }
    return hash.digest("hex");
  } finally {
    closeSync(fd);
  }
}

export class WalkthroughsService {
  // One entry per absolute path, invalidated by mtime/size or explicitly by recheck.
  readonly #hashes = new Map<string, { mtime: number; size: number; hash: string }>();
  constructor(
    private readonly ctx: ServiceContext,
    private readonly library: LibraryService,
    private readonly root: string,
  ) {
    this.list();
  }

  #definition(id: string): WalkthroughDef {
    if (!isId("walkthrough", id)) throw notFound("walkthrough");
    const def = this.ctx.content.walkthrough(id);
    if (def === null) throw notFound(`walkthrough ${id}`);
    return def;
  }

  list(recheck = false): WalkthroughStatus[] {
    if (recheck) this.#hashes.clear();
    return (this.ctx.content.source.walkthroughs ?? []).map((def) => {
      const missing: string[] = [];
      const corrupt: string[] = [];
      for (const file of def.files) {
        const abs = localWalkthroughFile(this.root, def.id, file.path);
        if (abs === null) {
          missing.push(file.path);
          continue;
        }
        try {
          const stat = statSync(abs);
          let cached = this.#hashes.get(abs);
          if (cached === undefined || cached.mtime !== stat.mtimeMs || cached.size !== stat.size) {
            cached = { mtime: stat.mtimeMs, size: stat.size, hash: hashFile(abs) };
            this.#hashes.set(abs, cached);
          }
          if (cached.hash !== file.sha256) corrupt.push(file.path);
        } catch {
          missing.push(file.path);
        }
      }
      const row = this.ctx.repos.walkthroughs.progress(def.id);
      return {
        id: def.id,
        fetched: missing.length === 0 && corrupt.length === 0,
        missing,
        corrupt,
        progress:
          row === null ? null : { sketchId: row.sketch_id, step: row.step, finishedAt: row.finished_at },
        trackId: this.ctx.repos.walkthroughs.track(def.id),
      };
    });
  }

  file(id: string, path: string, req: Request): Response {
    const def = this.#definition(id);
    const entry = def.files.find((f) => f.path === path);
    const abs = entry === undefined ? null : localWalkthroughFile(this.root, id, path);
    if (entry === undefined || abs === null) throw notFound("walkthrough file");
    const ext = extname(path).slice(1).toLowerCase();
    const text = ext === "strudel" || ext === "js";
    const video = entry.kind === "video";
    const mime = text
      ? "text/plain; charset=utf-8"
      : ext === "json"
        ? "application/json; charset=utf-8"
        : video && ext === "webm"
          ? "video/webm"
          : mimeFor(ext);
    return serveFile(abs, req, { mime, cacheControl: "no-store", media: !text && ext !== "json", video });
  }

  start(id: string): { sketchId: string } {
    const def = this.#definition(id);
    return tx(this.ctx.repos.db, () => {
      const existing = this.ctx.repos.walkthroughs.progress(id);
      if (existing !== null) return { sketchId: existing.sketch_id };
      const { sketch } = this.library.createSketch({
        originKind: "free",
        originId: id,
        title: def.title,
        code: "",
        sessionId: null,
        bpm: null,
        meter: null,
        key: null,
        analysis: null,
        note: null,
        tutorAssisted: false,
        band: null,
        flags: { lockedTools: [], previewTools: [] },
        ranOk: false,
      });
      this.ctx.repos.walkthroughs.start(id, sketch.id, this.ctx.clock.now().toISOString());
      return { sketchId: sketch.id };
    });
  }

  step(id: string, step: number): void {
    const def = this.#definition(id);
    if (!Number.isInteger(step) || step < 1 || step > def.steps.length)
      throw badRequest("step is outside this walkthrough");
    if (this.ctx.repos.walkthroughs.progress(id) === null) throw conflict("start the walkthrough first");
    this.ctx.repos.walkthroughs.step(id, step, this.ctx.clock.now().toISOString());
  }

  finish(id: string): void {
    this.#definition(id);
    if (this.ctx.repos.walkthroughs.progress(id) === null) throw conflict("start the walkthrough first");
    this.ctx.repos.walkthroughs.finish(id, this.ctx.clock.now().toISOString());
  }

  release(id: string): { trackId: string } {
    const def = this.#definition(id);
    return tx(this.ctx.repos.db, () => {
      const row = this.ctx.repos.walkthroughs.progress(id);
      if (row === null || row.finished_at === null) throw conflict("finish the walkthrough first");
      const existing = this.ctx.repos.walkthroughs.track(id);
      if (existing !== null) return { trackId: existing };
      const sketch = this.library.sketch(row.sketch_id);
      const track = this.library.createTrack({
        capstoneId: null,
        side: "Bside",
        shelved: false,
        title: def.title,
        flavour: null,
        sketchId: sketch.id,
        sketchVersion: sketch.currentVersion,
        linerNotesMd: "",
        theoryTags: [],
        attribution: null,
      });
      this.ctx.repos.walkthroughs.linkTrack(id, track.id);
      return { trackId: track.id };
    });
  }
}
