// Per-viewer conveniences of the Studio kept in this browser only: edits not run yet (a Run saves a version,
// so an edit is never lost on reload), and the loop length shown for a sketch. Every read and write is
// guarded: private windows and blocked storage simply mean nothing is remembered.

import { hashSeed, type SketchVersion, SketchVersionSchema } from "@oak/api";
import { METER_GROUPINGS, schemas } from "@oak/content-kit";
import { differsFrom, needsReview } from "./model.ts";
import { emptyScore, firstLine } from "./studio-tools.ts";

const musicSchema = SketchVersionSchema.pick({ key: true, meter: true, band: true, bpm: true });

export const BSIDE_NOTE = "Album · B-side";

/** A beginner blank and the four-note sketch start with a single bar.
 * The ordinary Studio blank starts with a tempo line and no reading yet. */
export function followsPhrase(first: SketchVersion | undefined) {
  if (!first || first.band || first.analysis?.pickup || first.flags.reviewBeforeRun) return false;
  if (!first.analysis) return !first.note && emptyScore(first.code);
  return (
    first.analysis.bars === 1 && (emptyScore(first.code) || !!firstLine(first.code, first.meter ?? "4/4"))
  );
}

/** A later edit can repeat early. Keep the chosen span, or recover the full release or
 * original exercise length on another browser where the local choice is absent. */
export function studioLength(
  versions: readonly SketchVersion[],
  selected: number | null,
  bandBars?: number,
  bandChanged = false,
) {
  const first = versions.find((v) => v.version === 1);
  const bside = versions.findLast((v) => v.note === BSIDE_NOTE)?.analysis?.bars;
  if (selected !== null) return selected;
  if (bside !== undefined) return bside;
  if (bandBars !== undefined && (bandChanged || followsPhrase(first) || !first?.analysis?.bars)) {
    return Math.max(4, bandBars);
  }
  const latest = !bandBars && followsPhrase(first) ? versions.at(-1)?.analysis?.bars : undefined;
  return latest ?? first?.analysis?.bars ?? Math.max(4, bandBars ?? 0);
}

export interface Draft {
  code: string;
  /** The version the edits started from. */
  baseVersion: number;
  baseCreatedAt?: string;
  /** Allows Undo to return to the learner's own work without storing a second copy of the code. */
  beforeTutor?: number;
  /** A rehearsal count travels with an edit, without creating an edit by itself. */
  countGrouping?: number[];
  /** Older local drafts carry code alone. A null key or Band is an intentional removal. */
  music?: Pick<SketchVersion, "key" | "meter" | "band" | "bpm">;
  at: string;
}

const draftKey = (sketchId: string) => `oak.studio.draft.${sketchId}`;
const lengthKey = (sketchId: string) => `oak.studio.length.${sketchId}`;

export function parseDraft(raw: string): Draft | null {
  try {
    const d = JSON.parse(raw) as Partial<Draft>;
    if (
      typeof d.code !== "string" ||
      !Number.isSafeInteger(d.baseVersion) ||
      !d.baseVersion ||
      d.baseVersion < 1
    )
      return null;
    const music = musicSchema.safeParse(d.music);
    const count = schemas.CountGroupingSchema.safeParse(d.countGrouping);
    if (d.music !== undefined && (!music.success || (music.data.bpm !== null && music.data.bpm <= 0)))
      return null;
    return {
      code: d.code,
      baseVersion: d.baseVersion,
      at: typeof d.at === "string" ? d.at : "",
      ...(typeof d.baseCreatedAt === "string" ? { baseCreatedAt: d.baseCreatedAt } : {}),
      ...(typeof d.beforeTutor === "number" && Number.isSafeInteger(d.beforeTutor)
        ? { beforeTutor: d.beforeTutor }
        : {}),
      ...(music.success ? { music: music.data } : {}),
      ...(count.success &&
      music.success &&
      music.data.meter &&
      METER_GROUPINGS[music.data.meter]?.some((g) => g.join("+") === count.data.join("+"))
        ? { countGrouping: count.data }
        : {}),
    };
  } catch {
    return null;
  }
}

type BaseVersion = Pick<
  SketchVersion,
  "version" | "createdAt" | "code" | "key" | "meter" | "band" | "bpm" | "flags"
>;

/** Never cover a newer saved take or the review screen of an imported sketch with cached edits. */
export function openDraft(latest: BaseVersion, draft: Draft | null) {
  const clean = {
    code: latest.code,
    key: latest.key,
    meter: latest.meter ?? "4/4",
    band: latest.band,
    bpm: latest.bpm,
    countGrouping: undefined as number[] | undefined,
    beforeTutor: null as number | null,
    restored: false,
  };
  if (
    !draft ||
    needsReview(latest) ||
    draft.baseVersion !== latest.version ||
    (draft.baseCreatedAt && draft.baseCreatedAt !== latest.createdAt)
  )
    return clean;
  const local = { ...clean, ...draft.music, code: draft.code, meter: draft.music?.meter ?? clean.meter };
  return differsFrom(latest, local)
    ? { ...local, countGrouping: draft.countGrouping, beforeTutor: draft.beforeTutor ?? null, restored: true }
    : clean;
}

/** Another tab may have saved a newer version. Offer the older edits separately,
 * only if their original saved version still belongs to this sketch. */
export function recoverableDraft(latest: BaseVersion, versions: readonly BaseVersion[], draft: Draft | null) {
  if (!draft?.baseCreatedAt || draft.baseVersion >= latest.version || needsReview(latest)) return null;
  const base = versions.find((v) => v.version === draft.baseVersion);
  if (!base) return null;
  const edited = openDraft(base, draft);
  return edited.restored && differsFrom(latest, edited) ? { ...edited, baseVersion: base.version } : null;
}

/** A code-card edit is assisted through its first save, even after a
 * reload. Returning to the original draft with Undo restores authorship. */
export function assistedDraft(
  code: string,
  beforeTutor: number | null,
  saved: Pick<SketchVersion, "code" | "tutorAssisted">,
) {
  if (code === saved.code) return saved.tutorAssisted;
  return !!code.trim() && beforeTutor !== null && beforeTutor !== hashSeed(code);
}

export function readDraft(sketchId: string): Draft | null {
  try {
    const raw = localStorage.getItem(draftKey(sketchId));
    if (!raw) return null;
    return parseDraft(raw);
  } catch {
    return null;
  }
}

export function writeDraft(sketchId: string, draft: Draft): boolean {
  try {
    localStorage.setItem(draftKey(sketchId), JSON.stringify(draft));
    return true;
  } catch {
    return false;
  }
}

function sameDraft(stored: Draft, owned: Draft | null) {
  if (
    !owned ||
    stored.at !== owned.at ||
    stored.baseVersion !== owned.baseVersion ||
    stored.baseCreatedAt !== owned.baseCreatedAt ||
    stored.beforeTutor !== owned.beforeTutor ||
    stored.countGrouping?.join("+") !== owned.countGrouping?.join("+")
  )
    return false;
  if (!stored.music || !owned.music) return !stored.music && !owned.music && stored.code === owned.code;
  return (
    stored.music.bpm === owned.music.bpm &&
    !differsFrom(
      { ...stored.music, code: stored.code },
      { ...owned.music, code: owned.code, meter: owned.music.meter ?? "4/4" },
    )
  );
}

/** A save can finish after the editor unmounted. Keep later local edits on
 * top of that version, without touching another tab's more recent draft. */
export function settleDraft(sketchId: string, owned: Draft | null, v: BaseVersion): Draft | null {
  const stored = readDraft(sketchId);
  if (!owned?.music || !stored || !sameDraft(stored, owned)) return null;
  const { meter, band, key } = owned.music;
  if (!differsFrom(v, { code: owned.code, meter: meter ?? "4/4", band, key })) {
    clearDraft(sketchId);
    return null;
  }
  const rebased = { ...owned, baseVersion: v.version, baseCreatedAt: v.createdAt };
  return writeDraft(sketchId, rebased) ? rebased : owned;
}

export function clearDraft(sketchId: string): void {
  try {
    localStorage.removeItem(draftKey(sketchId));
  } catch {
    // nothing to clear
  }
}

function otherDrafts(id: string) {
  try {
    const prefix = draftKey(id);
    return Object.keys(localStorage)
      .filter((key) => key.startsWith(`${prefix}:`))
      .map((key) => id + key.slice(prefix.length));
  } catch {
    return [];
  }
}

export function clearSketchDrafts(id: string) {
  for (const slot of [id, ...otherDrafts(id)]) clearDraft(slot);
}

/** Use the original local draft until two tabs diverge. Keep the extra copy under
 * the same reset prefix. Only the choice of copy is specific to a browser tab. */
export function draftSession(id: string, latest: BaseVersion) {
  const pointer = draftKey(id);
  let slot = id;
  try {
    const preferred = sessionStorage.getItem(pointer);
    if (preferred?.startsWith(`${id}:`) && readDraft(preferred)) slot = preferred;
  } catch {
    // The local copy can still work without session storage.
  }
  if (!readDraft(slot)) slot = otherDrafts(id).find((key) => readDraft(key)) ?? id;
  const initial = readDraft(slot);
  let owned = openDraft(latest, initial).restored ? initial : null;
  return {
    initial,
    recover() {
      owned = initial;
    },
    write(copy: Draft) {
      const current = readDraft(slot);
      if (current && !sameDraft(current, owned)) slot = `${id}:${crypto.randomUUID()}`;
      if (!writeDraft(slot, copy)) return false;
      if (!owned || current === null || !sameDraft(current, owned)) {
        try {
          sessionStorage.setItem(pointer, slot);
        } catch {
          // Other copies are also found after the original is saved.
        }
      }
      owned = copy;
      return true;
    },
    settle(version: BaseVersion) {
      owned = settleDraft(slot, owned, version);
    },
    clear() {
      const current = readDraft(slot);
      if (current && sameDraft(current, owned)) clearDraft(slot);
      owned = null;
    },
  };
}

export function readLength(sketchId: string): number | null {
  try {
    const n = Number(localStorage.getItem(lengthKey(sketchId)));
    return Number.isInteger(n) && n > 0 ? n : null;
  } catch {
    return null;
  }
}

export function writeLength(sketchId: string, bars: number): void {
  try {
    localStorage.setItem(lengthKey(sketchId), String(bars));
  } catch {
    // not remembered
  }
}
