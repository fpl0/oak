import type { TranscriptionDetail, TranscriptionVersion } from "@oak/api";
import { hashSeed } from "@oak/content-kit";

// A temporary editor copy carries no grade and no permission to run an import.
// Only edits of the current version can be restored. An audio starter can change
// while listening because it follows the recording’s key, meter and tempo.
const prefix = "oak.transcribe.draft.";

function recordingToken(createdAt: string, version: number, entry?: TranscriptionVersion) {
  return hashSeed("audio", createdAt, version, entry?.createdAt ?? "", entry?.code ?? "");
}

export function draftBase(
  project: Pick<TranscriptionDetail, "id" | "createdAt" | "currentVersion" | "player" | "versions">,
  starter: string,
) {
  const latest = project.versions.at(-1);
  if (latest?.reviewBeforeRun) return null;
  const code = latest?.code ?? starter;
  const token =
    project.player === "pattern"
      ? hashSeed(project.createdAt, project.currentVersion, latest?.createdAt ?? "", code)
      : recordingToken(project.createdAt, project.currentVersion, latest);
  const history =
    project.player === "audio" && latest?.version === project.currentVersion
      ? { createdAt: project.createdAt, versions: project.versions }
      : null;
  return { id: project.id, token, code, version: latest?.version ?? 0, history };
}
type Base = ReturnType<typeof draftBase>;
export function restoredDraft(base: Base): string | null {
  return restoredCopy(base)?.code ?? null;
}
export function restoredCopy(base: Base): { code: string; machine: boolean; submitted?: string[] } | null {
  if (!base) return null;
  try {
    const raw = sessionStorage.getItem(prefix + base.id);
    if (!raw) return null;
    const draft = JSON.parse(raw);
    if (typeof draft.code !== "string" || draft.code === base.code) return null;
    const copy = { code: draft.code, machine: draft.machine === true };
    // Older tabs kept only the most recent submission and its parent's token.
    const single = typeof draft.submitted === "string";
    const submitted = single ? [draft.submitted] : draft.submitted;
    if (!Array.isArray(submitted) || !submitted.every((code) => typeof code === "string"))
      return draft.token === base.token ? copy : null;
    if (draft.token === base.token) return { ...copy, submitted };
    if (!base.history) return null;
    const { createdAt, versions } = base.history;
    const parent = single ? base.version - 1 : draft.version;
    const count = base.version - parent;
    if (!Number.isInteger(parent) || parent < 0 || count < 1 || count > submitted.length) return null;
    const previous = versions.at(-count - 1);
    if ((previous?.version ?? 0) !== parent || previous?.reviewBeforeRun) return null;
    if (draft.token !== recordingToken(createdAt, parent, previous)) return null;
    // A lost reply can mean a committed version or a request that never arrived.
    // Every version since the original parent must match a distinct Save, in order.
    let cursor = 0;
    const committed = versions.slice(-count);
    if (committed.length !== count) return null;
    for (const [i, version] of committed.entries()) {
      if (version.reviewBeforeRun || version.version !== parent + i + 1) return null;
      const match = submitted.indexOf(version.code, cursor);
      if (match === -1) return null;
      cursor = match + 1;
    }
    return cursor === submitted.length ? copy : { ...copy, submitted: submitted.slice(cursor) };
  } catch {
    // Invalid or unavailable storage leaves the latest checked code in place.
  }
  return null;
}

export type CopyState = "unchanged" | "saved" | "unsaved";
export function keepDraft(base: Base, code: string, machine = false, submitted?: string[]): CopyState {
  if (!base) return "unsaved";
  // Undo back to the old version while Save is in flight is still an edit of the new one.
  if (code === base.code && !submitted?.some((sent) => sent !== code)) {
    clearPatternDraft(base.id);
    return "unchanged";
  }
  try {
    sessionStorage.setItem(
      prefix + base.id,
      JSON.stringify({ token: base.token, version: base.version, code, machine, submitted }),
    );
    return "saved";
  } catch {
    // Don't restore a stale partial line if this tab ran out of space.
    clearPatternDraft(base.id);
    return "unsaved";
  }
}
export function clearPatternDraft(id?: string) {
  try {
    if (id !== undefined) sessionStorage.removeItem(prefix + id);
    else
      for (const key of Object.keys(sessionStorage))
        if (key.startsWith(prefix)) sessionStorage.removeItem(key);
  } catch {
    // Storage blocked.
  }
}
