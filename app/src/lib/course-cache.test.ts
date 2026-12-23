import { describe, expect, test } from "bun:test";
import { forgetCourseCache, PROFILE_EPOCH_KEY, syncProfileEpoch } from "./course-cache.ts";

class MemoryStorage implements Storage {
  private readonly m = new Map<string, string>();
  get length() {
    return this.m.size;
  }
  clear() {
    this.m.clear();
  }
  getItem(k: string) {
    return this.m.get(k) ?? null;
  }
  key(i: number) {
    return [...this.m.keys()][i] ?? null;
  }
  removeItem(k: string) {
    this.m.delete(k);
  }
  setItem(k: string, v: string) {
    this.m.set(k, v);
  }
}

function makeHost() {
  return { localStorage: new MemoryStorage(), sessionStorage: new MemoryStorage() };
}

describe("forgetCourseCache", () => {
  test("restore keeps this device’s accessibility choices while removing old drafts", () => {
    const host = makeHost();
    const { localStorage: ls, sessionStorage: ss } = host;
    syncProfileEpoch("old", host);
    ls.setItem("oak.ui.v1", '{"contrast":true,"motion":"off"}');
    ls.setItem("oak.studio.draft.sk_home", "unplayed");
    ss.setItem("oak.transcribe.draft.tr_home", "phrase");
    forgetCourseCache("backup.import", host);
    syncProfileEpoch("restored", host);
    expect(ls.getItem("oak.ui.v1")).toBe('{"contrast":true,"motion":"off"}');
    expect(ls.getItem("oak.studio.draft.sk_home")).toBeNull();
    expect(ss.getItem("oak.transcribe.draft.tr_home")).toBeNull();
  });

  test("a course restart adopts the new start date without a second full clear", () => {
    const host = makeHost();
    const { localStorage: ls, sessionStorage: ss } = host;
    syncProfileEpoch("old", host);
    ls.setItem("oak.studio.draft.sk_home", "unplayed");
    ss.setItem("oak.transcribe.draft.tr_home", "phrase");
    ss.setItem("oak.capture.pending", "hummed");
    ss.setItem("oak.lesson.pair.U01.L02", "pair");
    forgetCourseCache("data.restart", host);
    syncProfileEpoch("new", host);
    expect(ls.getItem("oak.studio.draft.sk_home")).toBe("unplayed");
    expect(ss.getItem("oak.transcribe.draft.tr_home")).toBe("phrase");
    expect(ss.getItem("oak.capture.pending")).toBe("hummed");
    expect(ss.getItem("oak.lesson.pair.U01.L02")).toBeNull();
    syncProfileEpoch("different learner", host);
    expect(ls.getItem("oak.studio.draft.sk_home")).toBeNull();
    expect(ss.getItem("oak.transcribe.draft.tr_home")).toBeNull();
    expect(ss.getItem("oak.capture.pending")).toBeNull();
  });

  test("a delayed tab notification leaves the new shared profile, draft and review receipts intact", () => {
    const host = makeHost();
    const { localStorage: ls, sessionStorage: ss } = host;
    ls.setItem(PROFILE_EPOCH_KEY, "new");
    ls.setItem("oak.studio.draft.sk_home", "new recording");
    ls.setItem("oak.facts.sittings", "new review");
    ss.setItem("oak.facts.sittings", "old review");
    ss.setItem("oak.capture.pending", "old recording");
    forgetCourseCache("data.restart", host, "tab");
    expect(ss.getItem("oak.facts.sittings")).toBeNull();
    expect(ss.getItem("oak.capture.pending")).toBe("old recording");
    forgetCourseCache("data.reset", host, "tab");
    expect(ss.getItem("oak.capture.pending")).toBeNull();
    expect(ls.getItem("oak.facts.sittings")).toBe("new review");
    expect(ls.getItem("oak.studio.draft.sk_home")).toBe("new recording");
    expect(ls.getItem(PROFILE_EPOCH_KEY)).toBe("new");
  });

  test("full reset clears drills, transcribe progression, review-done and album title while keeping unrelated keys", () => {
    const host = makeHost();
    const { localStorage: ls, sessionStorage: ss } = host;
    ls.setItem("oak.drills.done.v1", '{"day":"2026-11-11","keys":["a"]}');
    ls.setItem("oak.drills.warmup-summary.v1", '{"key":"k"}');
    ls.setItem("oak.transcribe.item.tr_1", '{"passed":true}');
    ls.setItem("oak.transcribe.standard.tr_2", '{"stage":"bass"}');
    ls.setItem("oak.transcribe.song.tr_3", '{"phrase":2}');
    ls.setItem("oak.transcribe.song-item.tr_4", '{"done":true}');
    ls.setItem("oak.transcribe.form.tr_5", '{"bars":[1,5]}');
    ls.setItem("oak.transcribe.gym-log", '[{"id":"x"}]');
    ls.setItem("oak.transcribe.swing.tr_6", "1");
    ls.setItem("oak.transcribe.feel.tr_6", "triplet");
    ls.setItem("oak.review-done.rev_1", "[0,1]");
    ls.setItem("oak.album.title.v1", "My Record");
    ls.setItem("oak.studio.draft.sk_1", "s('bd')");
    ls.setItem("oak.ui.v1", '{"theme":"bark"}');
    ls.setItem("oak.unrelated.pref", "keep");
    ss.setItem("oak.facts.round.v1", "old");

    forgetCourseCache("data.reset", host);

    for (const k of [
      "oak.drills.done.v1",
      "oak.drills.warmup-summary.v1",
      "oak.transcribe.item.tr_1",
      "oak.transcribe.standard.tr_2",
      "oak.transcribe.song.tr_3",
      "oak.transcribe.song-item.tr_4",
      "oak.transcribe.form.tr_5",
      "oak.transcribe.gym-log",
      "oak.transcribe.swing.tr_6",
      "oak.transcribe.feel.tr_6",
      "oak.review-done.rev_1",
      "oak.album.title.v1",
      "oak.studio.draft.sk_1",
      "oak.ui.v1",
    ]) {
      expect(ls.getItem(k)).toBeNull();
    }
    expect(ss.getItem("oak.facts.round.v1")).toBeNull();
    expect(ls.getItem("oak.unrelated.pref")).toBe("keep");
  });

  test("course restart (keepMusic = true) clears course progression but keeps album title, music drafts and review ticks", () => {
    const host = makeHost();
    const { localStorage: ls } = host;
    ls.setItem("oak.transcribe.item.tr_1", '{"passed":true}');
    ls.setItem("oak.transcribe.standard.tr_2", '{"stage":"bass"}');
    ls.setItem("oak.transcribe.song.tr_3", '{"phrase":2}');
    ls.setItem("oak.transcribe.song-item.tr_4", '{"done":true}');
    ls.setItem("oak.transcribe.form.tr_5", '{"bars":[1,5]}');
    ls.setItem("oak.transcribe.gym-log", '[{"id":"x"}]');
    ls.setItem("oak.transcribe.swing.tr_6", "1");
    ls.setItem("oak.transcribe.feel.tr_6", "triplet");
    ls.setItem("oak.review-done.rev_1", "[0,1]");
    ls.setItem("oak.album.title.v1", "My Record");
    ls.setItem("oak.studio.draft.sk_1", "s('bd')");
    ls.setItem("oak.ui.v1", '{"theme":"bark"}');

    forgetCourseCache("data.restart", host);

    for (const k of [
      "oak.transcribe.item.tr_1",
      "oak.transcribe.standard.tr_2",
      "oak.transcribe.song.tr_3",
      "oak.transcribe.song-item.tr_4",
      "oak.transcribe.form.tr_5",
      "oak.transcribe.gym-log",
    ]) {
      expect(ls.getItem(k)).toBeNull();
    }
    expect(ls.getItem("oak.album.title.v1")).toBe("My Record");
    expect(ls.getItem("oak.review-done.rev_1")).toBe("[0,1]");
    expect(ls.getItem("oak.studio.draft.sk_1")).toBe("s('bd')");
    expect(ls.getItem("oak.transcribe.swing.tr_6")).toBe("1");
    expect(ls.getItem("oak.transcribe.feel.tr_6")).toBe("triplet");
    expect(ls.getItem("oak.ui.v1")).toBe('{"theme":"bark"}');
  });
});

describe("syncProfileEpoch", () => {
  test("records first epoch without wiping, ignores matching epoch, and clears course cache when epoch changes", () => {
    const host = makeHost();
    const { localStorage: ls } = host;
    ls.setItem("oak.transcribe.item.tr_1", "v1");
    ls.setItem("oak.album.title.v1", "Old Album");

    // First visit: record epoch without clearing pre-existing storage.
    expect(syncProfileEpoch("2026-11-01T10:00:00.000Z", host)).toBe(false);
    expect(ls.getItem(PROFILE_EPOCH_KEY)).toBe("2026-11-01T10:00:00.000Z");
    expect(ls.getItem("oak.transcribe.item.tr_1")).toBe("v1");

    // Same epoch: no-op.
    expect(syncProfileEpoch("2026-11-01T10:00:00.000Z", host)).toBe(false);
    expect(ls.getItem("oak.transcribe.item.tr_1")).toBe("v1");

    // New epoch (dev re-seed / DB reset / backup import): clears course cache and updates epoch.
    expect(syncProfileEpoch("2026-11-02T12:00:00.123Z", host)).toBe(true);
    expect(ls.getItem(PROFILE_EPOCH_KEY)).toBe("2026-11-02T12:00:00.123Z");
    expect(ls.getItem("oak.transcribe.item.tr_1")).toBeNull();
    expect(ls.getItem("oak.album.title.v1")).toBeNull();
  });
});
