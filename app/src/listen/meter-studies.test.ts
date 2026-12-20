import { beforeAll, expect, test } from "bun:test";
import type { NEvent } from "@oak/api";
import { evaluateForGrading, initRealm, normalize } from "@oak/grader";
import { METERS } from "@oak/theory";
import { lint } from "../../../content/validate/harness.ts";
import { type StarterSong, templateSketchBody } from "../studio/templates.ts";
import { countIn, counts } from "./count-in.ts";
import { moreComparisons } from "./meter-pieces.ts";
import { meterStudies } from "./meter-studies.ts";
import { listeningChallengeFor, puzzles } from "./rebuild/puzzles.ts";
import { score, solve } from "./rebuild/score.ts";
import { studies, take } from "./studies.ts";
import { firstDifference, where } from "./write/compare.ts";
import { freshLine, readLine, saveLine } from "./write/draft.ts";
import { barSong, writingSong } from "./write/phrase.ts";
import { writingStudies } from "./write/pieces.ts";

beforeAll(async () => {
  await initRealm({ toolbox: [], lockdown: false });
});

async function play(song: StarterSong) {
  const { code, bars, key, meter, bpm } = song;
  const verdict = lint(code, { session: "U00.L01", meter, key, profile: "content", allowPreview: true });
  expect(verdict.diagnostics.filter((d) => d.severity === "error")).toEqual([]);
  const result = await evaluateForGrading(code, { mode: "lesson", bars, meter, lint: null });
  if (!result.ok) throw Error(`${song.name} ${result.error.message}`);
  expect(result.truncated).toBe(false);
  const music = normalize(result, { meter, key });
  expect(music.bpm).toBeCloseTo(bpm);
  expect(music.cps).toBeCloseTo(bpm / (METERS[meter].unitsPerBar * 60));
  return music.all;
}

const at = (e: NEvent) => e.onset[0] / e.onset[1];
function heard(events: NEvent[], offset = 0) {
  return events.map((e) => [e.track, Math.round((at(e) - offset) * 1e6), e.dur, e.midi, e.s, e.gain]);
}

test("lesson links select the new pieces while R2 bookmarks keep their study", () => {
  const saved = new Map<string, string>();
  const memory = {
    getItem: (id: string) => saved.get(id) ?? null,
    setItem: (id: string, value: string) => saved.set(id, value),
  } as Storage;
  const codes = ["R2", ...meterStudies.map((s) => s.unit), ...moreComparisons.map((s) => s.unit)];
  for (const id of codes) {
    expect(listeningChallengeFor(id)).toBe(id);
    expect(listeningChallengeFor(undefined, id)).toBe(id);
    expect(studies.filter((s) => s.unit === id)).toHaveLength(1);
    expect(puzzles.get(id)?.unit).toBe(id);
    const study = writingStudies.get(id);
    if (!study) throw Error(id);
    expect(study.unit).toBe(id);
    saveLine(study, { ...freshLine(study), line: study.starter }, "today", memory);
  }
  expect(saved.size).toBe(codes.length);
  for (const study of writingStudies.values()) {
    if (study.unit.startsWith("R2")) expect(readLine(study, 0, "today", memory).line).toBe(study.starter);
  }
  expect(listeningChallengeFor("R2.L04")).toBe("R2");
  expect(listeningChallengeFor("U07.L01")).toBe("U07");
  expect(listeningChallengeFor("R2.L02", "R2")).toBe("R2");
});

test("every meter in Studio has a comparison, a rebuild challenge and new music to transcribe", () => {
  expect(new Set(studies.map((s) => s.meter ?? "4/4"))).toEqual(new Set(Object.keys(METERS)));
});
for (const study of [...meterStudies, ...moreComparisons]) {
  const id = study.unit;
  test(`${id} · the teaching contrast lives in the accents and spaces`, async () => {
    const a = await play(take(study, false, true));
    const b = await play(take(study, true, true));
    expect(a.map((e) => e.s)).toEqual(b.map((e) => e.s));
    const strong = (events: NEvent[]) =>
      events
        .filter((e) => at(e) < 1 && e.gain > 0.4)
        .map((e) => Math.round(at(e) * METERS[study.meter ?? "4/4"].num));
    if (id === "U07.L09") {
      expect(a.map((e) => e.midi)).toEqual([60, 64, 65, 69]);
      expect(b.map((e) => e.midi)).toEqual(a.map((e) => e.midi));
      expect(a.map((e) => at(e) * 3)).toEqual([0, 1, 3, 4]);
      expect(b.map((e) => at(e) * 3)).toEqual([0, 1, 2, 4]);
      return;
    }
    if (id === "U13.L04") {
      expect(a.map((e) => e.midi)).toEqual([71, 67, 71, 76]);
      expect(b.map((e) => e.midi)).toEqual(a.map((e) => e.midi));
      expect(a.map((e) => at(e) * 6)).toEqual([0, 6, 8, 9]);
      expect(b.map((e) => at(e) * 6)).toEqual([0, 5, 8, 9]);
      return;
    }
    const attacks: Record<string, [number, number[], number[]]> = {
      "U01.L08": [4, [2], [1]],
      "U13.L06": [12, [0, 6, 7], [0, 6, 8]],
      "R2.58": [5, [0, 3], [0, 2]],
      "R2.98": [9, [0, 2, 6], [0, 3, 6]],
      "R2.98i": [9, [0, 3, 5, 7], [0, 2, 4, 6]],
    };
    const spec = attacks[id];
    if (spec) {
      const [grid, x, y] = spec;
      const hear = (events: NEvent[]) => events.filter((e) => at(e) < 1).map((e) => Math.round(at(e) * grid));
      expect(hear(a)).toEqual(x);
      expect(hear(b)).toEqual(y);
      return;
    }
    const expected =
      id === "R2.L01"
        ? [
            [0, 2],
            [0, 3],
          ]
        : id === "R2.L02"
          ? [
              [0, 3, 5],
              [0, 2, 4],
            ]
          : [
              [0, 3],
              [0, 2, 4],
            ];
    expect([strong(a), strong(b)]).toEqual(expected);
  });

  test(`${id} · count-in groups shift the whole band together for one bar without changing the saved take`, async () => {
    const p = puzzles.get(id);
    const s = writingStudies.get(id);
    if (!p || !s || !p.meter || !s.lines[0] || !s.lines[1]) throw Error(id);
    expect(p.meter).toBe(study.meter);
    const all = await play(writingSong(p, s, s.lines[0], { solo: true }));
    const bar = barSong(p, s, s.lines[0], 2, true);
    const isolated = await play(bar);
    expect(heard(isolated)).toEqual(
      heard(
        all.filter((e) => at(e) >= 2 && at(e) < 3),
        2,
      ),
    );
    const clip = score(p, solve(p));
    const form = writingSong(p, s, s.lines[0], { reply: s.lines[1] });
    for (const song of [clip, score(p, solve(p), "solo", true), bar, form]) {
      const original = song.code;
      const music = await play(song);
      expect(countIn(song, "")).toBe(song);
      expect(countIn(song, "0+0")).toBe(song);
      if (song.meter === "2/4") expect(counts(song.meter)).toEqual([[2]]);
      else if (song.meter === "3/4") expect(counts(song.meter)).toEqual([[3]]);
      else if (song.meter === "9/8") expect(counts(song.meter)).toEqual([[3, 3, 3]]);
      else if (song.meter === "12/8") expect(counts(song.meter)).toEqual([[3, 3, 3, 3]]);
      else expect(counts(song.meter).length).toBeGreaterThanOrEqual(2);
      for (const groups of counts(song.meter)) {
        const counted = countIn(song, groups.join("+"));
        expect(counted.bars).toBe(song.bars + 1);
        const events = await play(counted);
        const clicks = events.filter((e) => at(e) < 1);
        expect(clicks.map((e) => e.gain)).toEqual(
          groups.flatMap((n, g) =>
            Array.from({ length: n }, (_, i) => (i ? (groups.length === 1 ? 0.5 : 0.21) : g ? 0.62 : 0.82)),
          ),
        );
        expect(clicks.every((e) => e.track === "perc" && e.s === "rim")).toBe(true);
        for (const [index, e] of clicks.entries()) expect(at(e)).toBeCloseTo(index / METERS[song.meter].num);
        expect(
          heard(
            events.filter((e) => at(e) >= 1),
            1,
          ),
        ).toEqual(heard(music));
      }
      const saved = templateSketchBody(song, "From ear", null);
      expect(saved.code).toBe(original);
      expect(saved.meter).toBe(song.meter);
      expect(saved.bpm).toBe(song.bpm);
      expect(saved.code).not.toContain("perc: arrange");
    }
    const first = all[0];
    if (!first) throw Error(`${id} has no attacks`);
    expect(at(first)).toBe(0);
    // Deviation of 1/120 bar is only 1/60 of a 6/8 beat but more
    // than 1/24 of a 7/8 eighth. Keep the tolerance in tempo beats.
    const shifted: NEvent = { ...first, onset: [at(first) * 120 + 1, 120] };
    expect(firstDifference([first], [shifted], undefined, p.meter) === null).toBe(
      METERS[p.meter].unitsPerBar <= 5,
    );
  });
}

test("the first difference names the subdivision as the tap pad does", () => {
  expect(where(1 + 1 / 6, "6/8")).toBe("Bar 2 · 1 la");
  expect(where(5 / 6, "6/8")).toBe("Bar 1 · 2 li");
  expect(where(8 / 9, "9/8")).toBe("Bar 1 · 3 li");
  expect(where(10 / 12, "12/8")).toBe("Bar 1 · 4 la");
  expect(where(4 / 7, "7/8")).toBe("Bar 1 · eighth 5");
  expect(where(1 - 1e-12, "7/8")).toBe("Bar 2 · eighth 1");
  expect(where(0.9, "5/4")).toBe("Bar 1 · the “and” of 5");
});

test("all 2-bar meter studies keep 2-bar bands so bars 3–4 loop cleanly in Studio, and D-minor chords stay >= C3", async () => {
  for (const study of [...meterStudies, ...moreComparisons]) {
    expect(study.bars).toBe(2);
    const song = take(study, false, false);
    const fourBars = await play({ ...song, bars: 4 });
    const firstTwo = heard(fourBars.filter((e) => at(e) < 2));
    const nextTwo = heard(
      fourBars.filter((e) => at(e) >= 2 && at(e) < 4),
      2,
    );
    expect(nextTwo, study.unit).toEqual(firstTwo);
  }
  // D-minor Rhodes chords in R2.L01/02/03 rebuild puzzles stay >= C3 (MIDI 48, no Bb2 LIL violation).
  for (const id of ["R2.L01", "R2.L02", "R2.L03"] as const) {
    const p = puzzles.get(id);
    if (!p) throw Error(`Missing ${id}`);
    const events = await play(score(p, [], "band"));
    const keys = events.filter((e) => e.track === "keys" && e.midi !== null).map((e) => e.midi as number);
    expect(keys.length, id).toBeGreaterThan(0);
    expect(Math.min(...keys), id).toBeGreaterThanOrEqual(48);
  }
});
