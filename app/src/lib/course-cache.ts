// Browser-side course caches that belong to one learner history. Cleared explicitly after a course restart, data
// reset or backup import, and automatically when the server's learner profile epoch changes (e.g. dev re-seed or
// external DB reset).
import { forgetReviewCache } from "../drills/review-storage.ts";
import { clearMakePairs } from "../lesson/make-practice.ts";
import { FOLLOW_KEY } from "../listen/follow/takes.ts";
import { clearWrittenLines } from "../listen/write/draft.ts";
import { LOCAL_KEY } from "../onboarding/persist.ts";
import { ACTIVE_KEY, ENDED_KEY } from "../session/persist.ts";
import { clearPatternDraft } from "../transcribe/pattern-draft.ts";
import { clearReadings } from "../transcribe/readings.ts";
import { PREFS_KEY } from "../ui/theme/prefs.ts";

export const PROFILE_EPOCH_KEY = "oak.profile.epoch.v1";
const ALBUM_TITLE_KEY = "oak.album.title.v1";

/**
 * Whether a `localStorage` key belongs to course progression or learner music that must be forgotten on reset.
 * `keepMusic = true` (course restart) keeps original music drafts, album title, own-audio settings and tutor ticks.
 */
export function isCourseCacheKey(key: string, keepMusic = false): boolean {
  if (
    key === LOCAL_KEY ||
    key === ACTIVE_KEY ||
    key === ENDED_KEY ||
    key === "oak.studio.tools" ||
    key === "oak.studio.lenses" ||
    key === "oak.transcribe.listenFirst" ||
    key === "oak.transcribe.gym-log" ||
    key.startsWith("oak.transcribe.item.") ||
    key.startsWith("oak.transcribe.standard.") ||
    key.startsWith("oak.transcribe.song.") ||
    key.startsWith("oak.transcribe.song-item.") ||
    key.startsWith("oak.transcribe.form.") ||
    (key.startsWith("oak.capstone.draft.") && (!keepMusic || key.endsWith(".link"))) ||
    (key.startsWith("oak.capstone.") && key.includes(".checks.")) ||
    key.startsWith("oak.lesson.draft.") ||
    key.startsWith("oak.checkpoint.")
  )
    return true;
  if (keepMusic) return false;
  return (
    key.startsWith("oak.studio.draft.") ||
    key.startsWith("oak.studio.length.") ||
    key === FOLLOW_KEY ||
    key.startsWith("oak.capstone.listen.") ||
    key.startsWith("oak.transcribe.swing.") ||
    key.startsWith("oak.transcribe.feel.") ||
    key.startsWith("oak.review-done.") ||
    key === ALBUM_TITLE_KEY ||
    key === PREFS_KEY
  );
}

/** An older draft or a half-finished onboarding run must not take precedence over a fresh server. */
export function forgetCourseCache(
  keepMusic = false,
  host?: Pick<Window, "localStorage" | "sessionStorage">,
): void {
  if (host) forgetReviewCache(host);
  else if (typeof window !== "undefined") forgetReviewCache(window);
  if (!host) {
    clearMakePairs();
    clearWrittenLines();
    clearPatternDraft();
    if (!keepMusic) clearReadings();
  }
  const ls = host?.localStorage ?? (typeof localStorage === "undefined" ? null : localStorage);
  if (!ls) return;
  try {
    const keys: string[] = [];
    for (let i = 0; i < ls.length; i++) {
      const k = ls.key(i);
      if (k !== null) keys.push(k);
    }
    for (const key of keys) {
      if (isCourseCacheKey(key, keepMusic)) ls.removeItem(key);
    }
  } catch {
    // When storage is unavailable, the server remains the source of truth.
  }
}

/**
 * Keeps `oak.profile.epoch.v1` in step with the server's learner profile fingerprint (`profile.createdAt`).
 * When a previously recorded fingerprint changes (dev re-seed, DB reset, backup import in another tab),
 * clears stale browser course caches before returning `true`.
 */
export function syncProfileEpoch(
  epoch: string | null | undefined,
  host?: Pick<Window, "localStorage" | "sessionStorage">,
): boolean {
  if (!epoch) return false;
  const ls = host?.localStorage ?? (typeof localStorage === "undefined" ? null : localStorage);
  if (!ls) return false;
  try {
    const prev = ls.getItem(PROFILE_EPOCH_KEY);
    if (prev === epoch) return false;
    if (prev !== null) forgetCourseCache(false, host);
    ls.setItem(PROFILE_EPOCH_KEY, epoch);
    return prev !== null;
  } catch {
    return false;
  }
}
