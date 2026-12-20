// An optional pair of working copies in a lesson Make. Only the visible copy goes through the
// existing Save action. The earlier song, Studio sketch and supplied starter are never modified.
import type { CodeRange } from "@oak/content-kit";
import type { PracticeStart } from "../lib/practice-starts.ts";

export { type PracticeStart, practiceStarts } from "../lib/practice-starts.ts";

import type { MakeSource } from "./make-start.ts";

export interface WorkingCopy {
  code: string;
  assisted: boolean;
}

export interface MakePair {
  source: MakeSource;
  first: WorkingCopy;
  second: WorkingCopy;
  active: "first" | "second";
  label: string | null;
  section?: PracticeStart["section"];
  /** Stop marking the placeholder as soon as the draft is edited. */
  range: CodeRange | null;
}

export function startPair(source: MakeSource, first: WorkingCopy, start: PracticeStart): MakePair {
  return {
    source,
    first,
    second: { code: start.code, assisted: first.assisted && start.label !== null },
    active: "second",
    label: start.label,
    ...(start.section && { section: start.section }),
    range: start.range,
  };
}

export function updatePair(pair: MakePair, copy: WorkingCopy): MakePair {
  const current = pair[pair.active];
  if (copy.code === current.code && copy.assisted === current.assisted) return pair;
  return { ...pair, [pair.active]: copy, range: pair.active === "second" ? null : pair.range };
}

const PREFIX = "oak.lesson.pair.";
type TabStore = Pick<Storage, "getItem" | "setItem" | "removeItem">;
const key = (lessonId: string) => PREFIX + lessonId;

/** Survive a reload or a trip back to the explanation. Keep tabs independent. */
export function readPair(lessonId: string, version: number, storage?: TabStore): MakePair | null {
  try {
    const raw = (storage ?? sessionStorage).getItem(key(lessonId));
    if (!raw) return null;
    const entry: { version: number; pair: MakePair } = JSON.parse(raw);
    const p = entry.pair;
    if (entry.version !== version || (p.source !== "oak" && p.source !== "sketch")) return null;
    if (p.active !== "first" && p.active !== "second") return null;
    if (p.label !== null && typeof p.label !== "string") return null;
    if (p.section !== undefined) {
      const { track, period, passages } = p.section;
      if (
        typeof track !== "string" ||
        !Number.isInteger(period) ||
        period < 0 ||
        period > 256 ||
        !Array.isArray(passages) ||
        !passages.every(
          ({ fromBar, bars }) =>
            Number.isInteger(fromBar) &&
            Number.isInteger(bars) &&
            bars > 0 &&
            fromBar >= 0 &&
            fromBar + bars <= period,
        )
      )
        return null;
    }
    for (const copy of [p.first, p.second])
      if (typeof copy.code !== "string" || typeof copy.assisted !== "boolean") return null;
    if (p.range !== null) {
      const { from, to } = p.range;
      if (
        !Number.isInteger(from) ||
        !Number.isInteger(to) ||
        from < 0 ||
        to < from ||
        to > p.second.code.length
      )
        return null;
    }
    return p;
  } catch {
    return null;
  }
}

export function keepPair(lessonId: string, version: number, pair: MakePair | null, storage?: TabStore): void {
  try {
    const target = storage ?? sessionStorage;
    if (pair) target.setItem(key(lessonId), JSON.stringify({ version, pair }));
    else target.removeItem(key(lessonId));
  } catch {
    // Both drafts stay in memory if this tab cannot store them.
  }
}

export function clearMakePairs(): void {
  try {
    for (const id of Object.keys(sessionStorage)) if (id.startsWith(PREFIX)) sessionStorage.removeItem(id);
  } catch {
    // Storage is optional.
  }
}
