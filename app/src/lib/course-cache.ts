// Browser-side course caches that belong to one learner history. Cleared explicitly after a course restart, data
// reset or backup import, and automatically when the server's learner profile epoch changes (e.g. dev re-seed or
// external DB reset).
// Keep this module leaf-light (imported by queries.ts at boot): clear prefixed storage keys directly instead of
// statically importing feature modules that drag in @oak/grader or @oak/pitch.
import { forgetReviewCache } from "../drills/review-storage.ts";
import { DEFAULT_PREFS, PREFS_KEY, usePrefs } from "../ui/theme/prefs.ts";

const FOLLOW_KEY = "oak.listen.melody.v1";
const LOCAL_KEY = "oak.onboarding.v1";
const ACTIVE_KEY = "oak.session.active.v1";
const ENDED_KEY = "oak.session.ended.v1";
const MAKE_PAIR_PREFIX = "oak.lesson.pair.";
const WRITTEN_LINE_PREFIX = "oak.listening.write.";
const PATTERN_DRAFT_PREFIX = "oak.transcribe.draft.";
const READINGS_PREFIX = "oak.transcribe.readings.";

export type CourseChange = "data.restart" | "data.reset" | "backup.import";

type StorageHost = Pick<Window, "localStorage" | "sessionStorage">;

function clearMatching(host: StorageHost, area: keyof StorageHost, matches: (key: string) => boolean) {
  try {
    const store = host[area];
    const keys: string[] = [];
    for (let i = 0; i < store.length; i++) {
      const key = store.key(i);
      if (key !== null && matches(key)) keys.push(key);
    }
    for (const key of keys) store.removeItem(key);
  } catch {
    // When one store is blocked the other may still be available.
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
    key === "oak.voice.recheck" ||
    key === "oak.outside.dismissedAt" ||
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
    key === "oak.capture.last" ||
    key === "oak.drills.dictation-mode" ||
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
  change: CourseChange,
  host: StorageHost = globalThis,
  scope: "all" | "tab" = "all",
): void {
  const keepMusic = change === "data.restart";
  forgetReviewCache(host, scope);
  clearMatching(
    host,
    "sessionStorage",
    (key) =>
      key === "oak.capstone-resume.v1" ||
      key.startsWith("oak.nudge.") ||
      key.startsWith(MAKE_PAIR_PREFIX) ||
      key.startsWith(WRITTEN_LINE_PREFIX) ||
      (!keepMusic &&
        (key.startsWith(PATTERN_DRAFT_PREFIX) ||
          key.startsWith("oak.cover.v1:") ||
          key.startsWith("oak.studio.draft.") ||
          key === "oak.listening.mode" ||
          key === "oak.capture.pending")),
  );
  // A delayed message in a sibling tab must leave fresh shared data alone.
  if (scope === "tab") return;
  // A successful restart changes the profile's start date. Adopt that new
  // date on the next bootstrap instead of treating it as a different learner.
  // Appearance and accessibility are local to this device, outside a backup.
  clearMatching(host, "localStorage", (key) => {
    if (key === PREFS_KEY && change === "backup.import") return false;
    return key === PROFILE_EPOCH_KEY || isCourseCacheKey(key, keepMusic);
  });
  // Only other windows receive storage events when this one erases the key.
  if (change === "data.reset" && host === globalThis)
    usePrefs.setState({ ...DEFAULT_PREFS, localOnly: false });
}

/**
 * Keeps `oak.profile.epoch.v1` in step with the server's learner profile fingerprint (`profile.createdAt`).
 * When a previously recorded fingerprint changes (dev re-seed, DB reset, backup import in another tab),
 * clears stale browser course caches before returning `true`.
 */
export function syncProfileEpoch(epoch: string | null | undefined, host: StorageHost = globalThis): boolean {
  if (!epoch) return false;
  try {
    const ls = host.localStorage;
    const prev = ls.getItem(PROFILE_EPOCH_KEY);
    if (prev === epoch) return false;
    if (prev !== null) forgetCourseCache("data.reset", host);
    ls.setItem(PROFILE_EPOCH_KEY, epoch);
    return prev !== null;
  } catch {
    return false;
  }
}
