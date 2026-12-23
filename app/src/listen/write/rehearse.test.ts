import { beforeAll, expect, test } from "bun:test";
import type { NEvent } from "@oak/api";
import { evaluateForGrading, initRealm, normalize } from "@oak/grader";
import { toolbox } from "../../../../content/toolbox.ts";
import type { StarterSong } from "../../studio/templates.ts";
import { countIn, counts } from "../count-in.ts";
import { puzzles } from "../rebuild/puzzles.ts";
import { previousJ4 } from "./advanced.ts";
import { freshLine, readLine, saveLine, takeLine, withSupports } from "./draft.ts";
import { landmarks } from "./landmarks.ts";
import { barSong, rehearseBar, writingSong } from "./phrase.ts";
import { writingStudies } from "./pieces.ts";
import { bandPractice, barStages, listeningSupports, singleVoice, withBand } from "./rehearse.ts";

beforeAll(async () => {
  await initRealm({ toolbox: [...toolbox], lockdown: false });
});

async function listen(song: StarterSong) {
  const meter = song.meter;
  const result = await evaluateForGrading(song.code, {
    mode: "lesson",
    bars: song.bars,
    meter,
    lint: { profile: "studio", unlocked: new Set(), allowPreview: true, meter, key: song.key },
  });
  if (!result.ok) throw Error(`${song.name} · ${result.error.message} in ${song.code}`);
  const heard = normalize(result, { meter });
  expect(heard.bpm).toBeCloseTo(song.bpm);
  return heard.all;
}
const time = (e: NEvent) => e.onset[0] / e.onset[1];
const beat = (e: NEvent) => (time(e) % 1).toFixed(6);
const inBar = (events: NEvent[], index: number) => events.filter((e) => Math.floor(time(e)) === index);
const music = (events: NEvent[]) =>
  events.map((e) => [e.track, beat(e), e.dur, e.midi, e.s, e.bank, e.gain, e.controls]);

test("a learner's commented phrase keeps the second bar when isolated, echoed or played against the band", async () => {
  const p = puzzles.get("U02"),
    s = writingStudies.get("U02");
  if (!p || !s) throw Error("Missing U02");
  const clean = 'mel: note("<[d4 ~] [b4 ~]>").s("vibes")';
  for (const draft of [`${clean}; // second bar rises`, `// my answer\n${clean} /* listen */;`]) {
    const solo = await listen(barSong(p, s, draft, 1));
    expect(solo.map((e) => e.midi)).toEqual([71]);
    const both = await listen(rehearseBar(p, s, clean, 1, false, draft));
    expect(both.map((e) => e.midi)).toEqual([71, 71]);
    const mix = await listen(withBand(p, s, clean, draft, 1, false));
    expect(
      inBar(mix, 2)
        .filter((e) => e.track === "mel")
        .map((e) => e.midi),
    ).toEqual([71]);
  }
});

test("one bar of count keeps every band and every writing part, including parts already called perc", async () => {
  let total = 0;
  for (const [unit, s] of writingStudies) {
    const p = puzzles.get(unit);
    if (!p) throw Error(unit);
    for (const line of s.lines) {
      const mix = writingSong(p, s, line);
      const original = await listen(mix);
      const groups = counts(mix.meter)[0];
      if (!groups) throw Error(mix.meter);
      const counted = await listen(countIn(mix, groups.join("+")));
      const intro = inBar(counted, 0);
      expect(intro.every((e) => e.s === "rim")).toBe(true);
      expect(intro.length).toBe(groups.reduce((a, b) => a + b, 0));
      expect(music(counted.slice(intro.length)), unit).toEqual(music(original));
      const own = original.filter((e) => e.track === line.split(":")[0]);
      const one = own.every((e) => e.midi !== null) && new Set(own.map(time)).size === own.length;
      expect(singleVoice(s), unit).toBe(one);
      total++;
    }
  }
  expect(total).toBeGreaterThanOrEqual(90);
}, 30000);

test("the band, solo, silent answer and return play on one clock for the same selected bar", async () => {
  for (const [unit, s] of writingStudies) {
    if (!singleVoice(s)) continue;
    const p = puzzles.get(unit),
      source = s.lines[0],
      draft = s.lines[1];
    if (!p || !source || !draft) throw Error(unit);
    const name = source.split(":")[0];
    const clean = await listen(writingSong(p, s, source));
    const other = await listen(writingSong(p, s, draft, { solo: true }));
    for (let bar = 0; bar < p.bars; bar++) {
      const mixed = inBar(clean, bar);
      const solo = mixed.filter((e) => e.track === name);
      const follow = bandPractice(p, s, source, bar, true);
      const intro = counts(follow.meter)[0]?.join("+") ?? "";
      const loop = await listen(countIn(follow, intro));
      expect(follow.bars).toBe(barStages("follow", false).length);
      expect(music(inBar(loop, 1)), unit).toEqual(music(mixed));
      expect(music(inBar(loop, 2)), unit).toEqual(
        music(solo.map((e) => ({ ...e, controls: { ...e.controls, release: 0.055 } }))),
      );
      expect(inBar(loop, 3)).toEqual([]);
      expect(music(inBar(loop, 4)), unit).toEqual(music(mixed));
      const hits = bandPractice(p, s, source, bar, false, draft);
      const pair = await listen(hits);
      expect(hits.bars).toBe(barStages("rhythm", false).length);
      expect(music(inBar(pair, 0)), unit).toEqual(music(mixed));
      const taps = inBar(pair, 1);
      expect(taps.every((e) => e.s === "rim" && e.midi === null && e.track === "taps")).toBe(true);
      expect(taps.map(beat), unit).toEqual(inBar(other, bar).map(beat));
      expect(music(inBar(pair, 2).filter((e) => e.track !== "taps")), unit).toEqual(music(mixed));
      expect(music(inBar(pair, 2).filter((e) => e.track === "taps")), unit).toEqual(music(taps));
    }
  }
}, 30000);

test("all six J4 piano takes swing inside the beat against a walking bass and Rhodes", async () => {
  const p = puzzles.get("J4"),
    s = writingStudies.get("J4");
  if (!p || !s) throw Error("J4");
  const first = new Set<number | null>();
  for (const line of s.lines) {
    const mixed = await listen(writingSong(p, s, line));
    for (let bar = 0; bar < 4; bar++) {
      const events = inBar(mixed, bar);
      expect(events.filter((e) => e.s === "upright").map(beat)).toEqual(
        [0, 0.25, 0.5, 0.75].map((x) => x.toFixed(6)),
      );
      expect(events.filter((e) => e.s === "rhodes")).toHaveLength(4);
      expect(events.filter((e) => e.s === "rd").some((e) => Math.abs(time(e) - bar - 2 / 3) < 1e-5)).toBe(
        true,
      );
      const lead = events.filter((e) => e.track === "mel");
      expect(lead).toHaveLength(3);
      if (!bar) first.add(lead[0]?.midi ?? null);
      const swung = lead.filter((e) => Math.abs(((time(e) * 4) % 1) - 2 / 3) < 1e-5);
      expect(swung).toHaveLength(1);
    }
  }
  expect(first.size).toBe(6);
});

test("supports belong to the first match. A previous swing draft keeps its line and its own unfinished reply.", () => {
  const s = writingStudies.get("J4");
  if (!s) throw Error("J4");
  const values = new Map<string, string>();
  const storage = {
    getItem: (k: string) => values.get(k) ?? null,
    setItem: (k: string, v: string) => values.set(k, v),
  } as Storage;
  const untracked = { take: 0, line: previousJ4.lines[0] as string, reply: 'mel: note("c4', helped: false };
  saveLine({ ...s, ...previousJ4 }, untracked, "today", storage);
  const old = readLine(s, 0, "today", storage);
  expect(old.reply).toEqual(untracked.reply);
  expect(old.supports).toBeUndefined();
  expect(takeLine(s, old)).toBe(untracked.line);
  saveLine(s, old, "today", storage);
  expect(takeLine(s, readLine(s, 0, "today", storage))).toBe(untracked.line);
  const clean = freshLine(s, old.take);
  expect(clean.supports).toEqual([]);
  expect(takeLine(s, clean)).toBe(s.lines[1]);
  expect(listeningSupports("follow", true, true, -1)).toEqual([]);
  expect(listeningSupports("follow", true, false, 0)).toEqual(["bar"]);
  expect(listeningSupports("target", true, false, 0)).toEqual(["solo"]);
  expect(listeningSupports("mine", true, true, 0)).toEqual([]);
  expect(listeningSupports("mine-bar", true, true, 0)).toEqual([]);
  const practice = withSupports(clean, ...listeningSupports("rhythm", true, false, 1));
  expect(practice.supports).toEqual(["bar"]);
  const mixed = withSupports(
    practice,
    ...listeningSupports("follow", false, true, 1),
    "tip",
    "example",
    "correction",
  );
  expect(mixed.supports).toEqual(["bar", "solo", "slow", "tip", "example", "correction"]);
  expect(withSupports(mixed, "tip")).toBe(mixed);
  saveLine(s, mixed, "today", storage);
  expect(readLine(s, 0, "today", storage)).toEqual(mixed);
  expect(withSupports({ ...clean, reply: clean.line }, "slow").supports).toEqual([]);
});

test("every labelled bar plays the backing alone, then under both readings, on the same beat", async () => {
  expect(Object.keys(landmarks).sort()).toEqual([...writingStudies.keys()].sort());
  expect(barStages("backing", true)).toEqual(["Band alone", "Original", "Reply"]);
  expect(listeningSupports("backing", true, true, 0)).toEqual([]);
  for (const [unit, s] of writingStudies) {
    const p = puzzles.get(unit),
      source = s.lines[0],
      reply = s.lines[2];
    if (!p || !source || !reply) throw Error(unit);
    expect(landmarks[unit], unit).toHaveLength(p.bars);
    const original = await listen(writingSong(p, s, source));
    const mine = await listen(writingSong(p, s, reply));
    for (let i = 0; i < p.bars; i++) {
      const trio = withBand(p, s, source, reply, i, i % 2 === 1);
      const parts = await listen(trio);
      const all = inBar(original, i);
      const backing = all.filter((e) => e.track !== source.split(":")[0]);
      expect(backing.length, unit).toBeGreaterThan(0);
      expect(music(inBar(parts, 0)), unit).toEqual(music(backing));
      expect(music(inBar(parts, 1)), unit).toEqual(music(all));
      expect(music(inBar(parts, 2)), unit).toEqual(music(inBar(mine, i)));
    }
  }
});
