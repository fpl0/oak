import { afterAll, expect, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { hashSeed, type SketchVersion } from "@oak/api";
import {
  assistedDraft,
  clearDraft,
  draftSession,
  followsPhrase,
  openDraft,
  parseDraft,
  readDraft,
  recoverableDraft,
  settleDraft,
  studioLength,
  writeDraft,
} from "./draft.ts";

GlobalRegistrator.register();
afterAll(async () => GlobalRegistrator.unregister());
const base = {
  code: "setcpm(112/4)",
  meter: "4/4",
  key: null,
  band: null,
  bpm: 112,
  version: 1,
  flags: { lockedTools: [], previewTools: [] },
  createdAt: "2026-12-15T07:10:00.000Z",
} satisfies Partial<SketchVersion>;
const local = {
  code: base.code,
  baseVersion: 1,
  baseCreatedAt: base.createdAt,
  at: "2026-12-15T07:11:00.000Z",
  music: {
    meter: "3/4",
    key: { tonic: "A", mode: "dorian" },
    bpm: 84,
    band: { bandId: "band.waltz-vamp", flavour: "flavour.pop", mutes: ["bass"] },
  },
};
test("a full blank follows a saved phrase only until a length or other source supplies the span", () => {
  const first: SketchVersion = {
    ...base,
    sketchId: "sk_blank",
    tutorAssisted: false,
    note: null,
    analysis: null,
  };
  const played = { ...first, version: 2, analysis: { bars: 8 } as NonNullable<SketchVersion["analysis"]> };
  expect(followsPhrase(first)).toBe(true);
  expect(studioLength([first], null)).toBe(4);
  expect(studioLength([first, played], null)).toBe(8);
  expect(studioLength([first, played], 2)).toBe(2);
  expect(studioLength([first, played], null, 12)).toBe(12);
  expect(followsPhrase({ ...first, flags: { ...base.flags, reviewBeforeRun: true } })).toBe(false);
  expect(followsPhrase({ ...first, note: "From your Blank" })).toBe(false);
  expect(followsPhrase({ ...first, code: 'note("c4")' })).toBe(false);
});
test("changing only musical settings is a draft and explicit removals stay removed", () => {
  const edited = openDraft(base, parseDraft(JSON.stringify(local)));
  expect(edited).toMatchObject({ ...local.music, restored: true, code: base.code });
  const removed = openDraft(
    { ...base, ...edited },
    parseDraft(JSON.stringify({ ...local, music: { ...local.music, key: null, band: null } })),
  );
  expect(removed).toMatchObject({ key: null, band: null, restored: true });
  expect(openDraft({ ...base, ...edited }, parseDraft(JSON.stringify(local))).restored).toBe(false);
});
test("a draft carries its odd count through reload, and a bad count does not discard the notes", () => {
  const song = { ...base, meter: "7/8" as const };
  const draft = { ...local, music: { ...local.music, meter: "7/8" }, code: 'note("a3 b3")' };
  const restore = (countGrouping: number[]) =>
    openDraft(song, parseDraft(JSON.stringify({ ...draft, countGrouping })));
  expect(restore([3, 2, 2])).toMatchObject({ restored: true, countGrouping: [3, 2, 2], code: draft.code });
  expect(restore([2, 3])).toMatchObject({ restored: true, countGrouping: undefined, code: draft.code });
  const clean = parseDraft(
    JSON.stringify({
      ...local,
      code: song.code,
      music: { meter: song.meter, bpm: song.bpm, band: null, key: null },
      countGrouping: [2, 3, 2],
    }),
  );
  expect(clean?.countGrouping).toEqual([2, 3, 2]);
  expect(openDraft(song, clean).restored).toBe(false);
});
test("old text drafts inherit musical settings and cannot displace a newer take or bypass review", () => {
  const previous = parseDraft(JSON.stringify({ code: "bd", baseVersion: 1 }));
  expect(openDraft(base, previous)).toMatchObject({ code: "bd", meter: "4/4", bpm: 112, restored: true });
  const valid = parseDraft(JSON.stringify(local));
  for (const changed of [
    { version: 2 },
    { createdAt: "later" },
    { flags: { ...base.flags, reviewBeforeRun: true as const } },
  ]) {
    expect(openDraft({ ...base, ...changed }, valid)).toMatchObject({ code: base.code, restored: false });
  }
});
test("bad storage cannot invent a key, meter, Band, tempo or version", () => {
  for (const music of [{ meter: "5/0" }, { key: { tonic: "?" } }, { band: {} }, { bpm: -1 }]) {
    expect(parseDraft(JSON.stringify({ ...local, music: { ...local.music, ...music } }))).toBeNull();
  }
  expect(parseDraft(JSON.stringify({ ...local, baseVersion: 0 }))).toBeNull();
  expect(parseDraft("{")).toBeNull();
});

test("returning to the learner's own starting draft cancels an applied card's assistance", () => {
  const before = hashSeed("my first try");
  const saved = { code: "my sketch", tutorAssisted: false };
  const applied = openDraft(
    base,
    parseDraft(JSON.stringify({ ...local, code: "edited phrase", beforeTutor: before })),
  );
  expect(assistedDraft(applied.code, applied.beforeTutor, saved)).toBe(true);
  expect(assistedDraft("my first try", applied.beforeTutor, saved)).toBe(false);
  expect(assistedDraft("my sketch", applied.beforeTutor, saved)).toBe(false);
  expect(assistedDraft("my sketch", null, { ...saved, tutorAssisted: true })).toBe(true);
  expect(assistedDraft("my first try", null, saved)).toBe(false);
});
test("a save returning after leaving cleans just its own draft and rebases later edits", () => {
  const id = "draft-test";
  const valid = parseDraft(JSON.stringify(local));
  if (!valid?.music) throw new Error("Missing music");
  const v = { ...base, ...valid.music, version: 2, createdAt: "later" };
  try {
    expect(writeDraft(id, valid)).toBe(true);
    settleDraft(id, valid, v);
    expect(readDraft(id)).toBeNull();
    const next = { ...valid, code: "more music", at: "now" };
    writeDraft(id, next);
    settleDraft(id, valid, v);
    expect(readDraft(id)).toMatchObject({ baseVersion: 1, code: "more music" });
    settleDraft(id, next, v);
    expect(openDraft(v, readDraft(id))).toMatchObject({ restored: true, code: "more music" });
  } finally {
    clearDraft(id);
  }
});

test("two tabs editing the same sketch retain both drafts even with identical edit times", () => {
  const id = "shared-sketch";
  const first = draftSession(id, base);
  const second = draftSession(id, base);
  const own = parseDraft(JSON.stringify(local));
  if (!own?.music) throw Error();
  const other = { ...own, code: "other edit" };
  expect(first.write(own)).toBe(true);
  expect(second.write(other)).toBe(true);
  expect(draftSession(id, base).initial?.code).toBe(other.code);
  first.clear();
  expect(draftSession(id, base).initial?.code).toBe(other.code);
  second.settle({ ...base, ...own.music, version: 2, code: other.code });
  expect(draftSession(id, base).initial).toBeNull();
});

test("a draft from another version is recoverable only when its saved base matches and is safe", () => {
  const own = parseDraft(JSON.stringify(local));
  if (!own?.music) throw Error();
  const latest = { ...base, version: 2, code: "later version" };
  expect(recoverableDraft(latest, [base], own)).toMatchObject({ ...local.music, code: own.code });
  expect(recoverableDraft(latest, [], own)).toBeNull();
  expect(recoverableDraft(latest, [base], { ...own, baseCreatedAt: "different" })).toBeNull();
  const imported = { ...base, flags: { ...base.flags, reviewBeforeRun: true as const } };
  expect(recoverableDraft(latest, [imported], own)).toBeNull();
  expect(recoverableDraft({ ...latest, flags: imported.flags }, [base], own)).toBeNull();
  expect(recoverableDraft({ ...latest, ...own.music, code: own.code }, [base], own)).toBeNull();
});

test("studioLength restores the active band's bar count on reload instead of reverting to a 1-bar blank v1", () => {
  const blankOneBar: SketchVersion = {
    ...base,
    sketchId: "sk_band_reload",
    tutorAssisted: false,
    note: null,
    analysis: { bars: 1 } as NonNullable<SketchVersion["analysis"]>,
  };
  expect(followsPhrase(blankOneBar)).toBe(true);
  // Picking Rhythm changes (32 bars) on a 1-bar blank sketch restores 32 bars on reload.
  expect(studioLength([blankOneBar], null, 32, true)).toBe(32);
  expect(studioLength([blankOneBar], null, 32, false)).toBe(32);
  // Picking a new band on a non-blank 4-bar sketch also restores the new band's bar count when no explicit Length was saved.
  const authoredFourBar: SketchVersion = {
    ...blankOneBar,
    code: 'setcpm(112/4)\nmel: note("c4 e4 g4 c5")',
    analysis: { bars: 4 } as NonNullable<SketchVersion["analysis"]>,
  };
  expect(studioLength([authoredFourBar], null, 32, true)).toBe(32);
  // An explicit user Length choice still wins.
  expect(studioLength([blankOneBar], 8, 32, true)).toBe(8);
});
