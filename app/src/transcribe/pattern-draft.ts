import type { TranscriptionDetail } from "@oak/api";
import { hashSeed } from "@oak/content-kit";

// A temporary editor copy carries no grade and no permission to run an import.
// Only edits of the current version can be restored. An audio starter can change
// while listening because it follows the recording’s key, meter and tempo.
const prefix = "oak.transcribe.draft.";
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
      : hashSeed(
          "audio",
          project.createdAt,
          project.currentVersion,
          latest?.createdAt ?? "",
          latest?.code ?? "",
        );
  return { id: project.id, token, code, version: latest?.version ?? 0 };
}
type Base = ReturnType<typeof draftBase>;
export function restoredDraft(base: Base): string | null {
  return restoredCopy(base)?.code ?? null;
}
export function restoredCopy(base: Base): { code: string; machine: boolean } | null {
  if (!base) return null;
  try {
    const raw = sessionStorage.getItem(prefix + base.id);
    if (!raw) return null;
    const draft = JSON.parse(raw);
    if (draft.token === base.token && typeof draft.code === "string" && draft.code !== base.code)
      return { code: draft.code, machine: draft.machine === true };
  } catch {
    // Invalid or unavailable storage leaves the latest checked code in place.
  }
  return null;
}

export type CopyState = "unchanged" | "saved" | "unsaved";
export function keepDraft(base: Base, code: string, machine = false): CopyState {
  if (!base) return "unsaved";
  if (code === base.code) {
    clearPatternDraft(base.id);
    return "unchanged";
  }
  try {
    sessionStorage.setItem(prefix + base.id, JSON.stringify({ token: base.token, code, machine }));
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
