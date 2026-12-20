import { beforeAll, expect, test } from "bun:test";
import { GoalStepSchema, type NEvent } from "@oak/api";
import { evaluateForGrading, initRealm, normalize } from "@oak/grader";
import { noteToMidi, tempoLine } from "@oak/theory";
import { lint } from "../../../../content/validate/harness.ts";
import { countIn, counts } from "../count-in.ts";
import { puzzles } from "../rebuild/puzzles.ts";
import { completeLine, solve } from "../rebuild/score.ts";
import type { Rebuild } from "../rebuild/types.ts";
import { firstDifference } from "./compare.ts";
import { rehearseBar, writingSong } from "./phrase.ts";
import { writingStudies } from "./pieces.ts";
import { singleVoice } from "./rehearse.ts";
import { openingNote } from "./support.ts";

beforeAll(async () => {
  await initRealm({ toolbox: [], lockdown: false });
});

async function play(code: string, puzzle: Rebuild, blank = false) {
  const meter = puzzle.meter ?? "4/4";
  const key = puzzle.key ?? { tonic: "C", mode: "major" };
  const result = await evaluateForGrading(code, { mode: "lesson", bars: puzzle.bars, meter, lint: null });
  if (!result.ok) throw new Error(`${puzzle.unit} ${code}: ${result.error.message}`);
  expect(result.logs).toEqual([]);
  expect(result.diagnostics.filter((d) => d.severity === "error").map((d) => d.id)).toEqual(
    blank ? ["eval.silent"] : [],
  );
  expect(result.truncated).toBe(false);
  return normalize(result, { meter, key });
}

const sound = (e: NEvent) => [e.track, e.onset, e.dur, e.midi, e.s, e.bank, e.gain, e.controls];

// Compare the sounded notes and attacks so each new take presents a fresh transcription problem.
test("every Listening Room unit has a fresh writing study", () => {
  expect([...writingStudies.keys()].sort()).toEqual([...puzzles.keys()].sort());
  expect(new Set([...writingStudies.values()].map((s) => s.name)).size).toBe(writingStudies.size);
});

for (const [unit, study] of writingStudies) {
  test(`${unit} · ${study.name} · the starter, solo takes and each complete mix`, async () => {
    const p = puzzles.get(unit);
    if (!p) throw new Error(unit);
    expect(study.part).toBe(p.part);
    expect(study.lines.length).toBeGreaterThanOrEqual(6);
    for (const text of [study.cue, study.hint, study.reply])
      GoalStepSchema.parse({ text, destination: "studio", done: false });
    const label = study.starter.split(":")[0];
    const blank = await play(study.starter, p, true);
    expect(blank.all).toEqual([]);
    const answer = await play(completeLine(p, solve(p)), p);
    const previous = [answer.all];
    const bandCode = [tempoLine(p.bpm, p.meter ?? "4/4"), ...p.band].join("\n");
    const band = await play(bandCode, p);
    expect(Object.keys(band.byTrack)).not.toContain(label);
    const openings = new Set<number>();
    for (const line of study.lines) {
      expect(line.split(":")[0]).toBe(label);
      expect(line).not.toMatch(/setcpm|setcps|\n|\{\{/);
      const song = writingSong(p, study, line);
      // A take from a blank editor accepts a single expression. Omitting
      // the label cannot erase a part or change which voice is checked.
      const bare = line.slice(line.indexOf(":") + 1).trim();
      expect(writingSong(p, study, bare).code).toBe(song.code);
      expect(song.bars).toBe(p.bars);
      expect(song.key).toEqual(p.key ?? { tonic: "C", mode: "major" });
      const mixCode = song.code;
      const check = lint(mixCode, {
        session: "U00.L01",
        meter: p.meter ?? "4/4",
        key: p.key ?? { tonic: "C", mode: "major" },
        profile: "content",
        allowPreview: true,
      });
      expect(check.diagnostics.filter((d) => d.severity === "error")).toEqual([]);
      const solo = await play(line, p);
      expect(Object.keys(solo.byTrack)).toEqual([label]);
      expect(solo.all.length).toBeGreaterThan(0);
      expect(solo.all.length).toBeLessThanOrEqual(16);
      checkCue(unit, solo.all, p.bars);
      const note = openingNote(line);
      const first = solo.all[0]?.midi;
      if (first == null) expect(note).toBeNull();
      else {
        if (!note) throw new Error(`Missing cue for ${unit}`);
        expect(noteToMidi(note)).toBe(first);
        openings.add(first);
      }
      const mix = await play(mixCode, p);
      expect(mix.bpm).toBeCloseTo(p.bpm);
      expect(mix.byTrack[label]?.map(sound)).toEqual(solo.all.map(sound));
      expect(mix.all.filter((e) => e.track !== label).map(sound)).toEqual(band.all.map(sound));
      expect(firstDifference(solo.all, mix.byTrack[label] ?? [], study.detail)).toBeNull();
      expect(firstDifference(solo.all, blank.all, study.detail)?.issue).toBe("silent");
      // Even before checking the detailed quality, the attacks or pitches must differ.
      for (const other of previous) expect(firstDifference(solo.all, other)).not.toBeNull();
      previous.push(solo.all);
      for (const e of solo.all) {
        expect(e.gain).toBeGreaterThanOrEqual(0.14);
        expect(e.gain).toBeLessThanOrEqual(0.9);
        if (e.midi !== null) {
          const bass = p.part === "bass";
          expect(e.midi).toBeGreaterThanOrEqual(bass ? 28 : 48);
          expect(e.midi).toBeLessThanOrEqual(bass ? 52 : 79);
        }
      }
      if (study.detail) {
        // The extra quality has to make an audible difference to this take.
        const flat = solo.all.map((e) => ({ ...e, dur: [1, 4] as const, gain: 0.4, controls: {} }));
        expect(firstDifference(solo.all, flat, study.detail)?.issue).toBe(study.detail);
      }
    }
    // The J5 root comparison and 5/4 bass exercise deliberately hold their first note constant.
    if (singleVoice(study) && !["J5", "R2.L01"].includes(unit))
      expect(openings.size).toBeGreaterThanOrEqual(2);
  });
}

test("U01 can be copied with four beats and one kind of tick. The second bar is a repeat.", async () => {
  const puzzle = puzzles.get("U01");
  const study = writingStudies.get("U01");
  if (!puzzle || !study) throw new Error("Missing first listening study");
  for (const line of study.lines) {
    const { all } = await play(line, puzzle);
    expect(all.every((e) => e.s === "hh")).toBe(true);
    const beats = all.map((e) => (4 * e.onset[0]) / e.onset[1]);
    expect(beats.every(Number.isInteger)).toBe(true);
    expect(beats.filter((x) => x < 4)).toEqual(beats.filter((x) => x >= 4).map((x) => x - 4));
  }
});

// A take can rotate after assistance. Its spoken cue and hint still need to describe what plays.
function checkCue(unit: string, all: NEvent[], bars: number) {
  const pitches = all.map((e) => e.midi);
  const bar = (e: NEvent) => Math.floor(e.onset[0] / e.onset[1]);
  const byBar = Array.from({ length: bars }, (_, i) => all.filter((e) => bar(e) === i));
  const times = byBar.map((events) => events.map((e) => (e.onset[0] % e.onset[1]) / e.onset[1]));
  if (unit === "U02") {
    expect(new Set(pitches)).toEqual(new Set([62, 66, 71]));
  }
  if (unit === "U03") expect([69, 66, 74]).toContain(pitches[0]);
  if (unit === "U04") {
    expect([67, 71, 74]).toContain(pitches[0]);
    // Rebuild closes by moving its second D up to E. A new rhythm alone
    // would still let that six-pitch solution substitute for fresh listening.
    expect(pitches).not.toEqual([67, 74, 71, 69, 76, 72]);
    expect(pitches).not.toEqual([67, 74, 71, 69, 74, 72]);
  }
  if (unit === "U05") expect(pitches).toEqual(expect.arrayContaining([65, 66]));
  if (unit === "U13") expect(pitches.every((m) => m === null || m >= 69)).toBe(true);
  if (unit === "U06") expect(byBar.map((events) => events.length)).toEqual([3, 3, 3, 3]);
  if (unit === "U07" || unit === "U13") expect(times[0]).toEqual(times[1]);
  if (unit === "U08") expect(pitches.slice(0, 6)).toEqual(pitches.slice(6));
  if (unit === "U09") expect(times.filter((t) => !t.length)).toHaveLength(1);
  if (unit === "U10") {
    expect(byBar[0]?.map((e) => e.midi)).toEqual(expect.arrayContaining([72, 74]));
    expect(pitches.at(-1)).toBe(73);
  }
  if (unit === "U11") expect(pitches).toEqual(expect.arrayContaining([74, 75, 76]));
  if (unit === "U12")
    expect(byBar.every((events) => events.some((e) => e.midi !== null && e.midi % 12 === 4))).toBe(true);
  if (unit === "U14") expect(pitches).toContain(73);
  if (unit === "U15") expect(pitches).toEqual(expect.arrayContaining([65, 66, 67]));
  if (unit === "U16") expect(pitches).toEqual(expect.arrayContaining([71, 70]));
  if (unit === "U17") expect(byBar[0]?.[0]?.midi).not.toBe(byBar[1]?.[0]?.midi);
  if (unit === "J1") expect([all.length, new Set(all.map((e) => String(e.onset))).size]).toEqual([6, 3]);
  if (unit === "J2") expect(pitches).toEqual(expect.arrayContaining([70, 59]));
  if (unit === "J3") expect(byBar.every((events) => events.length === 2)).toBe(true);
  if (unit === "J4") expect(times.every((t) => t.length === 3)).toBe(true);
  if (unit === "J5") expect([byBar[0]?.[0]?.midi, byBar[2]?.[0]?.midi]).toEqual([45, 43]);
  if (unit === "R1")
    expect(
      byBar.every((events) => events.length === 7 && events.filter((e) => e.gain > 0.5).length === 3),
    ).toBe(true);
  if (unit === "R2") expect(new Set(times.map((t) => t.length))).toEqual(new Set([3, 4]));
  if (unit === "R3") expect(times.every((t) => [3, 5].includes(t.length))).toBe(true);
  if (unit === "A1") expect(new Set(all.map((e) => e.controls?.cutoff)).size).toBe(2);
  if (unit === "A2") expect(new Set(all.map((e) => e.controls?.room)).size).toBe(2);
}

test("echo and comparison follow every bar of each instrument, including changes in tone and rests", async () => {
  for (const [unit, s] of writingStudies) {
    const p = puzzles.get(unit);
    const [source, draft] = s.lines;
    if (!p || !source || !draft) throw Error(unit);
    const a = await play(source, p);
    const b = await play(draft, p);
    const slice = (events: readonly NEvent[], n: number) =>
      events
        .filter((e) => Math.floor(e.onset[0] / e.onset[1]) === n)
        .map((e) => [...sound(e).slice(2), (e.onset[0] / e.onset[1] - n).toFixed(5)]);
    for (let i = 0; i < p.bars; i++) {
      const target = slice(a.all, i);
      const beforeTurn = slice(
        a.all.map((e) =>
          e.s === "piano" && e.controls?.release === undefined
            ? { ...e, controls: { ...e.controls, release: 0.055 } }
            : e,
        ),
        i,
      );
      const echo = rehearseBar(p, s, source, i, false);
      const call = await play(echo.code, { ...p, bars: 3 }, target.length === 0);
      expect(slice(call.all, 0), unit).toEqual(beforeTurn);
      expect(slice(call.all, 1), unit).toEqual([]);
      expect(slice(call.all, 2), unit).toEqual(target);
      const slow = rehearseBar(p, s, source, i, true, draft);
      const expected = slice(b.all, i);
      const alternating = await play(slow.code, { ...p, bars: 2 }, !target.length && !expected.length);
      expect(slice(alternating.all, 0), unit).toEqual(target);
      expect(slice(alternating.all, 1), unit).toEqual(expected);
      if (p.meter) {
        const counted = countIn(echo, counts(p.meter)[0]?.join("+") ?? "");
        const part = await play(counted.code, { ...p, bars: 4 });
        expect(slice(part.all, 1), unit).toEqual(beforeTurn);
        expect(slice(part.all, 2), unit).toEqual([]);
        expect(slice(part.all, 3), unit).toEqual(target);
      }
    }
  }
}, 30000);
