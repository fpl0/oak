// Check what the listener can actually count. All locations below are
// one-based eighth-note slots, including the four slots of a 2/4 march.
import { beforeAll, expect, test } from "bun:test";
import type { MeterId, NEvent } from "@oak/content-kit";
import { evaluateForGrading, initRealm, normalize } from "@oak/grader";
import { METERS } from "@oak/theory";
import { type Contrast, contrasts, earCode } from "../tutor/ear-examples.ts";
import { transferOf } from "../tutor/ear-transfer.ts";
import { puzzles } from "./rebuild/puzzles.ts";
import { score, solve } from "./rebuild/score.ts";
import { studies, take } from "./studies.ts";
import { writingSong } from "./write/phrase.ts";
import { writingStudies } from "./write/pieces.ts";
import { previousLines } from "./write/previous.ts";

beforeAll(async () => {
  await initRealm({ toolbox: [], lockdown: false });
});

type Clip = { code: string; bars: number; meter: MeterId; bpm: number };
const at = (e: NEvent) => e.onset[0] / e.onset[1];
const bar = (events: NEvent[], n: number) => events.filter((e) => Math.floor(at(e)) + 1 === n);
const duration = (e: NEvent) => e.dur[0] / e.dur[1];
const voice = (e: NEvent) => [e.s, e.midi, e.bank, e.gain, duration(e)];

async function hear({ code, meter, bars, bpm }: Clip) {
  const result = await evaluateForGrading(code, { meter, bars, mode: "lesson", lint: null });
  if (!result.ok) throw Error(result.error.message);
  const song = normalize(result, { meter });
  expect(song.bpm).toBeCloseTo(bpm);
  expect(song.all.every((e) => e.gain > 0 && duration(e) > 0 && at(e) + duration(e) <= bars)).toBe(true);
  return song.all;
}

function grid(events: NEvent[], meter: MeterId, bars: number) {
  const slots = meter === "2/4" ? 4 : METERS[meter].num;
  const result = Array.from({ length: bars }, () => new Map<number, string | number>());
  for (const e of events) {
    const [n, d] = e.onset;
    const tick = ((n % d) * slots) / d + 1;
    const row = result[Math.floor(n / d)];
    if (!row || !Number.isInteger(tick) || row.has(tick)) throw Error(`Overlapping or off-grid ${e.id}`);
    expect(duration(e) * slots).toBeCloseTo(1);
    row.set(tick, e.midi ?? e.s ?? "");
  }
  return result.map((row) => [...row.entries()]);
}

// Each rebuild label owns exactly this window [bar, first tick, last tick].
const windows = {
  "U01.L08": [
    [2, 2, 2],
    [3, 3, 3],
    [4, 1, 4],
  ],
  "U13.L06": [
    [1, 7, 9],
    [2, 6, 6],
    [4, 10, 12],
  ],
  "R2.58": [
    [2, 1, 1],
    [3, 3, 3],
    [4, 1, 5],
  ],
  "R2.98": [
    [2, 4, 4],
    [3, 7, 9],
    [4, 1, 9],
  ],
  "R2.98i": [
    [2, 5, 5],
    [3, 7, 9],
    [4, 5, 5],
  ],
} as const;
type Unit = keyof typeof windows;
const ticks = (row: [number, unknown][]) => row.map(([t]) => t);

test("the two nines share the three-second bar and every rebuild title identifies one exercise", () => {
  expect(new Set([...puzzles.values()].map((p) => p.name)).size).toBe(puzzles.size);
  for (const id of ["R2.98", "R2.98i"]) {
    const p = puzzles.get(id);
    if (!p?.meter) throw Error(id);
    expect((METERS[p.meter].unitsPerBar * 60) / p.bpm).toBe(3);
  }
});

test("the other listening cues hold for rotating openings and the takes saved in earlier drafts", async () => {
  for (const id of ["U03", "U16", "U17", "J1", "J2", "J4", "R3", "R2.L01"]) {
    const p = puzzles.get(id);
    const w = writingStudies.get(id);
    if (!p || !w) throw Error(id);
    const band = await hear(score(p, [], "band"));
    if (id === "U17") {
      for (const track of ["gtr", "keys"]) {
        const attacks = (n: number) =>
          bar(band, n)
            .filter((e) => e.track === track)
            .map((e) => [at(e) % 1, e.midi]);
        expect(attacks(1)).toEqual(attacks(2));
        expect(attacks(2)).not.toEqual(attacks(3));
      }
    }
    for (const line of [...w.lines, ...(previousLines[id] ?? [])]) {
      if (!line) continue;
      const events = await hear(writingSong(p, w, line, { solo: true }));
      const pitch = (n: number) => bar(events, n).map((e) => e.midi);
      if (id === "U03") {
        const width = (n: number) => Math.abs(Number(pitch(n)[0]) - Number(pitch(n)[1]));
        expect(width(1)).not.toBe(width(2));
      }
      if (id === "U16") {
        for (const n of [2, 3]) {
          expect(bar(band, n).find((e) => e.track === "bass")?.midi).toBe(31);
          expect(
            bar(events, n)
              .filter((e) => duration(e) >= 0.5)
              .map((e) => e.midi),
          ).toEqual([n === 2 ? 71 : 70]);
        }
      }
      if (id === "J1") {
        const offbeats = events.filter((e) => !Number.isInteger(4 * at(e)));
        expect(offbeats).toHaveLength(2);
        expect(offbeats[0]?.onset).toEqual(offbeats[1]?.onset);
      }
      if (id === "J2") {
        expect(pitch(1)).toContain(70);
        expect(pitch(4)).toContain(59);
      }
      if (id === "J4")
        for (const n of [1, 2, 3, 4]) {
          expect(pitch(n)).toHaveLength(3);
          if (w.lines.includes(line))
            expect(bar(events, n).filter((e) => !Number.isInteger(4 * at(e)))).toHaveLength(1);
        }
      if (id === "R3")
        for (const n of [1, 2]) {
          const first = bar(events, n)[0];
          if (!first) throw Error(id);
          expect([0, 1]).toContain((at(first) % 1) * 8);
        }
      if (id === "R2.L01") expect(pitch(1)[0]).toBe(pitch(4)[0]);
    }
  }
});

for (const id of Object.keys(windows) as Unit[]) {
  const p = puzzles.get(id);
  const s = studies.find((study) => study.unit === id);
  const w = writingStudies.get(id);
  if (!p?.meter || !s || !w) throw Error(id);
  const meter = p.meter;

  test(`${id} · comparable takes and independent writing with the advertised grouping`, async () => {
    const a = await hear(take(s, false, true));
    const b = await hear(take(s, true, true));
    expect(a.map(voice)).toEqual(b.map(voice));
    for (const part of [a, b]) {
      const [one, two] = grid(part, meter, 2).map(ticks);
      expect(two).toEqual(one);
    }
    const backing = await hear(score(p, [], "band"));
    const marks = backing.filter((e) => e.s === "bd" || e.s === "rim" || e.s === "sd");
    const accents = {
      "U01.L08": [1, 3],
      "U13.L06": [4, 10],
      "R2.58": [1, 3],
      "R2.98": [1, 4, 7],
      "R2.98i": [1, 3, 5, 7],
    }[id];
    for (const n of [1, 2, 3, 4]) {
      const count = meter === "2/4" ? 4 : METERS[meter].num;
      expect(bar(marks, n).map((e) => Math.round((at(e) % 1) * count) + 1)).toEqual(accents);
      if (meter !== "2/4") expect(bar(backing, n).filter((e) => e.s === "hh")).toHaveLength(count);
    }
    if (id === "U13.L06")
      expect(
        bar(backing, 2)
          .filter((e) => e.track === "bass")
          .map((e) => e.midi),
      ).toEqual([34, 38, 41, 38]);
    const solved = grid(await hear(score(p, solve(p), "solo")), meter, 4);
    for (const line of w.lines) {
      const rows = grid(await hear(writingSong(p, w, line, { solo: true })), meter, 4);
      const beat = rows.map(ticks);
      // One familiar bar can anchor a take. The rest has to be new music.
      expect(rows.filter((row, i) => JSON.stringify(row) === JSON.stringify(solved[i])).length).toBeLessThan(
        2,
      );
      if (id === "U01.L08" || id === "U13.L06") expect(beat[2]).toEqual(beat[0]);
      if (id === "U01.L08") expect(beat[3]).toContain(3);
      if (id === "U13.L06") {
        expect(beat.every((r) => r[0] === 1)).toBe(true);
        expect(beat.some((r) => r.includes(7) && (r.includes(6) || r.includes(8)))).toBe(true);
      }
      if (id === "R2.58") expect(beat.some((r) => r[1] === 4)).toBe(true);
      if (id === "R2.98") {
        expect(beat.flat().filter((t) => t === 9)).toHaveLength(1);
        expect(beat.every((r) => r[0] === 1 && !(r.includes(7) && r.includes(9)))).toBe(true);
      }
      if (id === "R2.98i") {
        const missing = beat.flatMap((r) => accents.filter((t) => !r.includes(t)));
        expect(missing).toHaveLength(2);
        expect(missing[0]).toBe(missing[1]);
        expect(beat.flat()).toHaveLength(14);
      }
    }
  });

  test(`${id} · every legal rebuild combination changes only the labelled windows`, async () => {
    const solution = solve(p);
    const rows = grid(await hear(score(p, solution, "solo")), meter, 4);
    const combinations = p.slots.reduce<string[][]>(
      (prev, slot) => prev.flatMap((a) => slot.choices.map((choice) => [...a, choice])),
      [[]],
    );
    const distinct = new Set<string>();
    for (const answers of combinations) {
      const actual = grid(await hear(score(p, answers, "solo")), meter, 4);
      distinct.add(JSON.stringify(actual));
      for (let i = 0; i < 4; i++) {
        const keep = ([tick]: [number, unknown]) =>
          !windows[id].some(
            ([n, from, to], j) => answers[j] !== solution[j] && n === i + 1 && tick >= from && tick <= to,
          );
        expect(actual[i]?.filter(keep)).toEqual(rows[i]?.filter(keep));
      }
    }
    expect(distinct.size).toBe(combinations.length);
  });

  test(`${id} · tutor contrasts and both transfer tasks follow the spoken tick locations`, async () => {
    const entry: Contrast = contrasts[id];
    const { band, study, start } = transferOf(id);
    const bars = id === "U13.L06" ? 1 : 2;
    expect([entry.meter, entry.bpm, entry.bars ?? 1]).toEqual([meter, p.bpm, bars]);
    const hearLoop = async (code: string) => {
      const events = await hear({ code, meter, bars, bpm: p.bpm });
      const rows = grid(events, meter, bars);
      if (bars === 2) expect(rows[1]).toEqual(rows[0]);
      return rows[0] ?? [];
    };
    const phrases = [];
    for (const version of [0, 1, 2] as const) phrases.push(await hearLoop(earCode(entry, version)));
    for (const line of [start, ...study.lines])
      phrases.push(await hearLoop(writingSong(band, study, line).code));
    const [foil, target, prediction, seed, first, second] = phrases;
    if (!foil || !target || !prediction || !seed || !first || !second) throw Error(id);
    const stamps = phrases.map(ticks);
    if (id === "U01.L08") {
      expect(phrases.map((row) => row.find(([, v]) => v === "hh")?.[0])).toEqual([2, 4, 4, 1, 1, 1]);
      expect(prediction[1]).toEqual([2, "sd"]);
      expect([first[1], second[2]]).toEqual([
        [2, "bd"],
        [4, "bd"],
      ]);
    }
    if (id === "U13.L06") {
      expect(phrases.slice(0, 3).map((r) => ticks(r.filter(([, v]) => v === "hh")))).toEqual([
        [8],
        [9],
        [3, 9],
      ]);
      expect([first[1], second[3]]).toEqual([
        [3, "bd"],
        [9, "bd"],
      ]);
    }
    if (id === "R2.58") {
      expect(stamps.slice(0, 3)).toEqual([
        [1, 4],
        [1, 3],
        [1, 3, 5],
      ]);
      expect([first[1], second[2]]).toEqual([
        [2, 69],
        [5, 69],
      ]);
    }
    if (id === "R2.98") {
      expect(stamps.slice(0, 3)).toEqual([
        [1, 4, 6],
        [1, 4, 7],
        [1, 4, 8],
      ]);
      expect([first[1], second[1]]).toEqual([
        [3, 71],
        [5, 71],
      ]);
    }
    if (id === "R2.98i") {
      expect(stamps).toEqual([
        [1, 4, 6, 8],
        [1, 3, 5, 7],
        [1, 3, 6, 8],
        [1, 3, 5, 7],
        [1, 3, 6, 8],
        [1, 3, 5, 8],
      ]);
      for (const r of [first, second]) expect(r.map(([, v]) => v)).toEqual(["bd", "hh", "hh", "rim"]);
    } else
      for (const r of [first, second]) {
        expect(r).toHaveLength(seed.length + 1);
        expect(r).toEqual(expect.arrayContaining(seed));
      }
  });
}
