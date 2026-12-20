// A reading points to versions the learner explicitly saved. No source audio, executable text or
// unsaved draft is stored here. Resolve the references against the open project on every use.
import type { TranscriptionDetail } from "@oak/api";
import type { MeterId } from "@oak/content-kit";
import { type BarGrid, beatSecOfGrid, type Loop, loopOf } from "./grid.ts";
import { sameLoop } from "./recording.ts";

type Project = Pick<
  TranscriptionDetail,
  "id" | "audioId" | "sourceKind" | "player" | "createdAt" | "versions"
>;
export const NOTE_LIMIT = 180;
const prefix = "oak.transcribe.readings.";
export type Reading = {
  loop: Loop;
  original: number;
  alternative: number | null;
  choice: "original" | "alternative" | "unsure" | null;
  note: string;
};

/** Unconfirmed imports stay in Review even if an old or edited bookmark points at them. */
export function playableReading(p: Project, v: Project["versions"][number]) {
  return (
    p.sourceKind === "own-audio" &&
    p.player === "audio" &&
    !!p.audioId &&
    v.transcriptionId === p.id &&
    !v.reviewBeforeRun
  );
}

export function readingVersion(p: Project, n: number | null) {
  return p.versions.find((v) => v.version === n && playableReading(p, v));
}

export function readReadings(p: Project, durationS: number): Reading[] {
  try {
    const raw = localStorage.getItem(prefix + p.id);
    if (!raw) return [];
    const saved = JSON.parse(raw);
    if (p.createdAt !== saved?.createdAt || p.audioId !== saved?.audioId || !Array.isArray(saved?.rows))
      return [];
    const out: Reading[] = [];
    for (const row of saved.rows) {
      const start = row?.loop?.startS;
      const end = row?.loop?.endS;
      if (
        !Number.isFinite(start) ||
        !Number.isFinite(end) ||
        start < 0 ||
        start >= end ||
        end > durationS + 0.001
      )
        continue;
      const loop = loopOf(start, end, durationS);
      if (!loop || out.some((r) => sameLoop(loop, r.loop))) continue;
      const a = readingVersion(p, row.original);
      if (!a) continue;
      const b = readingVersion(p, row.alternative);
      const alternative = b && b.code !== a.code ? b.version : null;
      const pick = row.choice;
      out.push({
        loop,
        original: a.version,
        alternative,
        choice:
          alternative !== null && (pick === "original" || pick === "alternative" || pick === "unsure")
            ? pick
            : null,
        note: typeof row.note === "string" ? row.note.slice(0, NOTE_LIMIT) : "",
      });
    }
    return out;
  } catch {
    return [];
  }
}

export function saveReadings(p: Project, rows: Reading[]): boolean {
  if (p.sourceKind !== "own-audio" || p.player !== "audio" || !p.audioId) return false;
  try {
    if (!rows.length) localStorage.removeItem(prefix + p.id);
    else
      localStorage.setItem(
        prefix + p.id,
        JSON.stringify({ createdAt: p.createdAt, audioId: p.audioId, rows }),
      );
    return true;
  } catch {
    return false;
  }
}

export function clearReadings(id?: string) {
  try {
    if (id !== undefined) localStorage.removeItem(prefix + id);
    else for (const k of Object.keys(localStorage)) if (k.startsWith(prefix)) localStorage.removeItem(k);
  } catch {
    // Storage unavailable.
  }
}

/** One tempo beat on either side, in source seconds even when practising slowly. */
export function withContext(loop: Loop, grid: BarGrid, meter: MeterId | null, durationS: number): Loop {
  const beat = beatSecOfGrid(grid, meter);
  return { startS: Math.max(0, loop.startS - beat), endS: Math.min(durationS, loop.endS + beat) };
}
