import { expect, test } from "bun:test";
import { tune } from "./music.ts";
import { compareMelody, jumpSummary, melodyProgress } from "./progress.ts";
import { current, freshBook, nextPart, nextRound, readBook, round, saveBook } from "./takes.ts";

test("repetition, contour, size of a jump, and octave are distinct", () => {
  expect(compareMelody([60, 60, 67], [72, 72, 79])).toEqual({
    directions: 2,
    intervals: 2,
    names: 3,
    exact: 0,
  });
  expect(compareMelody([60, 60, 67], [60, 60, 65])).toEqual({
    directions: 2,
    intervals: 1,
    names: 2,
    exact: 2,
  });
  expect(compareMelody([60, 60, 67], [60, 59, 52])).toEqual({
    directions: 0,
    intervals: 0,
    names: 1,
    exact: 1,
  });
  expect(compareMelody([60, 62, 60], [59, 61, 59])).toEqual({
    directions: 2,
    intervals: 2,
    names: 0,
    exact: 0,
  });
});
test("no answers leak before both takes and later revisions never replace first tries", () => {
  const book = freshBook();
  expect(melodyProgress(book)).toBeNull();
  const r = current(book),
    music = tune(r.index);
  r.solo.first = { pitches: music.solo, text: "piano" };
  expect(melodyProgress(book)).toBeNull();
  r.mix.first = { pitches: music.mix.map((n) => n - 12), text: "vibes" };
  r.mix.reference = 60;
  const before = melodyProgress(book);
  expect(before?.last).toContain("octave");
  expect(before?.mix).toMatchObject({ shape: 1, placed: 0 });
  expect(jumpSummary([60, 62, 64], [71, 74, 79])).toContain("Both moves go the right way");
  expect(jumpSummary([60, 62, 64], [62, 64, 66])).toContain("right direction and size");
  expect(before?.solo).toMatchObject({ attempts: 1, intervals: 2, exact: 3, tuned: 0 });
  expect(before?.mix).toMatchObject({ attempts: 1, intervals: 2, exact: 0, tuned: 1 });
  expect(before?.revisions).toBeNull();
  r.mix.revision = { pitches: music.mix, text: "vibes" };
  r.mix.aids = ["single jump"];
  const next = nextRound(book);
  current(next).mix.first = { pitches: [50, 51, 53], text: "try" };
  const after = melodyProgress(next);
  expect(after?.solo).toEqual(before?.solo);
  expect(after?.mix).toEqual(before?.mix);
  expect(after?.bandFirst).toBe(0);
  expect(after?.revisions).toMatchObject({
    before: { notes: 3, exact: 0 },
    after: 3,
    listening: 1,
    shown: 0,
  });
  expect(after?.untuned.exact).toBe(3);
  expect(after?.tuned.exact).toBe(0);
  r.mix.help = true;
  expect(melodyProgress(book)?.revisions).toMatchObject({ listening: 1, shown: 1 });
  r.mix.aids = [];
  expect(melodyProgress(book)?.revisions).toMatchObject({ listening: 0, shown: 1 });
});
test("a legacy take uses the tune its learner heard", () => {
  const book = nextRound(freshBook());
  const r = current(book),
    music = tune(r.index, 1);
  delete r.score;
  for (const p of ["solo", "mix"] as const) r[p].first = { pitches: music[p], text: "original" };
  expect(melodyProgress(book)).toMatchObject({
    bandFirst: 1,
    round: 2,
    mix: { exact: 3 },
    solo: { exact: 3 },
  });
});

test("a saved second-edition performance and an unfinished solo survive a fresh round", () => {
  const older = round(6, "mix");
  older.score = 2;
  older.mix.first = { text: 'note("e5 g4 b4")', pitches: [76, 67, 71] };
  older.solo.draft = 'note("e6 c6 b5")';
  const storage = new Map<string, string>();
  const load = () => readBook({ getItem: (key) => storage.get(key) ?? null });
  const save = { setItem: (key: string, value: string) => storage.set(key, value) };
  expect(saveBook({ rounds: [older], current: 6 }, save)).toBe(true);
  const book = load();
  const r = current(book);
  expect(nextPart(r)).toBe("solo");
  expect(r.solo.draft).toBe(older.solo.draft);
  const music = tune(r.index, r.score ?? 1);
  expect(music.mix).toEqual([76, 67, 71]);
  expect(music.tones).toEqual([
    [55, 59],
    [52, 55],
    [55, 59],
  ]);
  expect(music.mix).not.toEqual(tune(r.index).mix);
  r.solo.first = { text: r.solo.draft, pitches: [88, 84, 83] };
  const next = nextRound(book);
  expect(current(next).score).toBe(3);
  expect(saveBook(next, save)).toBe(true);
  expect(load()).toEqual(next);
  expect(melodyProgress(load())).toMatchObject({ solo: { exact: 3 }, mix: { exact: 3 } });
});
