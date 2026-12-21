// Browser-side course caches that belong to one learner history. Cleared explicitly after a course restart, data
// reset or backup import, and automatically when the server's learner profile epoch changes (e.g. dev re-seed or
// external DB reset).
// Keep this module leaf-light (imported by queries.ts at boot): clear prefixed storage keys directly instead of
// statically importing feature modules that drag in @oak/grader or @oak/pitch.
import { forgetReviewCache } from "../drills/review-storage.ts";
import { PREFS_KEY } from "../ui/theme/prefs.ts";

const FOLLOW_KEY = "oak.listen.melody.v1";
const LOCAL_KEY = "oak.onboarding.v1";
const ACTIVE_KEY = "oak.session.active.v1";
const ENDED_KEY = "oak.session.ended.v1";
const MAKE_PAIR_PREFIX = "oak.lesson.pair.";
const WRITTEN_LINE_PREFIX = "oak.listening.write.";
const PATTERN_DRAFT_PREFIX = "oak.transcribe.draft.";
const READINGS_PREFIX = "oak.transcribe.readings.";

function clearPrefixed(storage: Storage | null | undefined, prefix: string): void {
  if (!storage) return;
  try {
    const keys: string[] = [];
    for (let i = 0; i < storage.length; i++) {
      const k = storage.key(i);
      if (k?.startsWith(prefix)) keys.push(k);
    }
    for (const k of keys) storage.removeItem(k);
  } catch {
    // Storage unavailable.
  }
}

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
    key.startsWith(READINGS_PREFIX) ||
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
    const ss = typeof sessionStorage === "undefined" ? null : sessionStorage;
    clearPrefixed(ss, MAKE_PAIR_PREFIX);
    clearPrefixed(ss, WRITTEN_LINE_PREFIX);
    clearPrefixed(ss, PATTERN_DRAFT_PREFIX);
    if (!keepMusic) {
      clearPrefixed(ss, "oak.cover.v1:");
      const ls = typeof localStorage === "undefined" ? null : localStorage;
      clearPrefixed(ls, READINGS_PREFIX);
    }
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
