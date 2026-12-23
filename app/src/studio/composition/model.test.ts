import { describe, expect, test } from "bun:test";
import type { Sketch } from "@oak/api";
import { METERS, tempoLine } from "@oak/theory";
import { registries as r } from "../../../../content/index.ts";
import { compositions, liveStudies } from "../../../../content/studio/composition.ts";
import { listeningDecisions } from "../../../../content/studio/listening-decisions.ts";
import { BAD_LOG, evaluate } from "../../../../content/validate/harness.ts";
import { blankComposition, callParts, compositionFor, earlierMusic } from "./model.ts";

function piece(id: string) {
  const result = compositions.find((c) => c.after.startsWith(`${id}.`));
  if (!result) throw new Error(`No study for ${id}`);
  return result;
}
async function sound(id: string) {
  const c = piece(id);
  return (await evaluate(c.code, c.bars)).events;
}
type Events = Awaited<ReturnType<typeof sound>>;
const part = (notes: Events, name: string, bar?: number) =>
  notes.filter((e) => e.track === name && (bar === undefined || Math.floor(e.onset) === bar));
const midi = (notes: Events) => notes.map((e) => e.midi);
const where = (notes: Events) => notes.map((e) => e.onset);
const signature = (notes: Events) =>
  notes.map(({ begin, end, midi, s, value }) => ({ begin, end, midi, s, value }));

test("one independent starting point per unit, reachable returns and a listening problem for every project", () => {
  expect(compositions).toHaveLength(r.syllabus.units.length);
  for (const u of r.syllabus.units) expect(u.lessons.some((l) => l.id === piece(u.id).after)).toBe(true);
  for (const [index, c] of compositions.entries()) {
    if (index) expect(compositions.slice(0, index).some((prior) => prior.after === c.earlier)).toBe(true);
  }
  for (const id of Object.keys(liveStudies)) expect(compositions.some((c) => c.after === id)).toBe(true);
  expect(Object.keys(listeningDecisions).sort()).toEqual(r.capstones.map((c) => c.id).sort());
});

describe("Write from silence", () => {
  for (const c of compositions)
    test(`${c.after} · ${c.title}`, async () => {
      const blank = blankComposition(c, []);
      expect(blank.code.trim()).toBe(tempoLine(c.bpm, c.meter));
      expect(blank).toMatchObject({
        ranOk: false,
        band: null,
        originKind: "free",
        sessionId: null,
        note: null,
        tutorAssisted: false,
      });
      expect(compositionFor(blank)).toBe(c);
      expect(compositionFor({ ...blank, originKind: "lesson-make" })).toBeUndefined();
      const song = await evaluate(c.code, c.bars);
      expect(song.error).toBeUndefined();
      expect(song.logs.filter((l) => BAD_LOG.test(l))).toEqual([]);
      expect(song.cps).toBeCloseTo(c.bpm / 60 / METERS[c.meter].unitsPerBar);
      expect(new Set(song.events.map((e) => Math.floor(e.onset))).size).toBe(c.bars);
      const solos = callParts(c);
      expect(solos.map((s) => s.label)).toEqual(song.tracks);
      for (const solo of solos) {
        const track = await evaluate(solo.code, c.bars);
        expect(track.cps).toBe(song.cps);
        expect(track.events.length).toBeGreaterThan(0);
        expect(Math.floor(track.events[0]?.onset ?? -1) + 1).toBe(solo.firstBar);
        expect(signature(track.events)).toEqual(signature(part(song.events, solo.label)));
      }
    });
});

test("compare to a past idea by ear even after a rename, excluding self, archived and untouched blank sketches", () => {
  const past = {
    ...blankComposition(piece("U00"), []),
    id: "signal",
    title: "Morning",
    currentVersion: 2,
    archived: false,
    updatedAt: "2026-01-01",
  } as Sketch;
  const items = [
    { ...past, id: "now" },
    { ...past, id: "gone", archived: true },
    { ...past, id: "other", originId: null, updatedAt: "2026-04-04" },
    { ...past, id: "blank", currentVersion: 1 },
    past,
  ];
  expect(earlierMusic(piece("U17"), items, "now").map((s) => s.id)).toEqual(["signal", "other"]);
});

test("a falling bell reappears with different last notes, a waltz and two dotted beats share six equal taps", async () => {
  expect(midi(await sound("U00"))).toEqual([67, 64, 62, 67, 64, 60]);
  expect(midi(await sound("U02"))).toEqual([69, 65, 64, 69, 65, 62]);
  const waltz = await sound("U01"),
    cross = await sound("U13");
  expect(where(part(waltz, "hats"))).toEqual(where(part(cross, "hats")));
  expect(where(part(cross, "drums", 0)).map((x) => x * 6)).toEqual([0, 2, 4]);
  expect(where(part(cross, "drums", 2)).map((x) => Math.round((x - 2) * 6))).toEqual([0, 3]);
  expect(piece("U01").bpm / 3).toBe(piece("U13").bpm / 2);
  expect(midi(part(await sound("U03"), "mel")).slice(0, 6)).toEqual(midi(await sound("U00")));
});

test("inner voices borrow colour, a new home moves both lines a whole step", async () => {
  const chords = await sound("U12");
  expect([0, 1, 2].map((b) => midi(part(chords, "chords", b)))).toEqual([
    [53, 60],
    [53, 59],
    [52, 59],
  ]);
  expect(midi(part(await sound("U14"), "mel")).filter((n) => n === 58 || n === 59)).toEqual([58, 59]);
  expect(midi(part(await sound("U15"), "chords", 1))).toEqual([54, 57, 60]);
  expect(midi(part(await sound("U16"), "mel").filter((e) => Number.isInteger(e.onset)))).toEqual([
    67, 69, 68, 67,
  ]);
  const moved = await sound("U17");
  for (const voice of ["mel", "bass"]) {
    const notes = midi(part(moved, voice));
    expect(notes.slice(notes.length / 2)).toEqual(notes.slice(0, notes.length / 2).map((n) => Number(n) + 2));
  }
});

test("held tones and chromatic approaches are audible without the head, reharmonisation preserves it", async () => {
  const minor = await sound("J2");
  expect([0, 1, 2].map((b) => midi(part(minor, "chords", b))[1])).toEqual([56, 56, 55]);
  const walk = midi(part(await sound("J3"), "bass"));
  expect([walk[3], walk[4], walk[7], walk[8], walk[15], walk[0]]).toEqual([44, 43, 49, 48, 39, 38]);
  expect(part(await sound("J4"), "mel").every((e) => e.onset < 2)).toBe(true);
  const substitute = await sound("J5");
  for (const name of ["mel", "chords"])
    expect(midi(part(substitute, name, 0))).toEqual(midi(part(substitute, name, 2)));
  expect(midi(part(substitute, "bass"))).toEqual([43, 48, 49, 48]);
});

test("a delayed entrance, seven equal steps and a two-bar clave have different time relationships", async () => {
  const bass = where(part(await sound("R1"), "bass"));
  expect(bass).toEqual([0, 0.625, 1, 1.625, 2.03125, 2.65625, 3.03125, 3.65625]);
  const seven = await sound("R2");
  expect(where(part(seven, "drums")).map((t) => Math.round(t * 7))).toEqual([
    0, 2, 4, 7, 9, 11, 14, 17, 19, 21, 24, 26,
  ]);
  expect(
    where(part(await sound("R3"), "perc"))
      .slice(0, 5)
      .map((t) => t * 8),
  ).toEqual([0, 3, 6, 10, 12]);
});

test("a filter opens without changing pitch, two players trade one tune", async () => {
  const filtered = part(await sound("A1"), "mel");
  expect(filtered.map((e) => e.value.cutoff)).toEqual([...Array(6).fill(550), ...Array(6).fill(2400)]);
  expect(midi(filtered.slice(0, 6))).toEqual(midi(filtered.slice(6)));
  const relay = (await sound("A2")).filter((e) => e.track !== "bass");
  expect(midi(relay.slice(0, 6))).toEqual(midi(relay.slice(6)));
  expect(where(relay.slice(0, 6))).toEqual(where(relay.slice(6)).map((x) => x - 2));
  expect(relay.slice(6).map((e) => e.track)).toEqual(["mel", "vox", "mel", "vox", "mel", "vox"]);
});

test("the portable stack in the last core brief retains both voices and their timing", async () => {
  const expression = piece("U17").technique?.split("`")[1];
  const tempo = tempoLine(72, "6/8");
  const portable = await evaluate(`${tempo}\n${expression}`);
  const original = await evaluate(
    `${tempo}\nmel: note("a4 ~ e4 ~").s("sine")\nbass: note("d3 a2").s("triangle")`,
  );
  expect(original.events).toHaveLength(4);
  // stack and named lines enumerate simultaneous attacks in opposite orders.
  const attacks = (events: Events) =>
    signature(events).sort((a, b) => a.begin.localeCompare(b.begin) || Number(a.midi) - Number(b.midi));
  expect(attacks(portable.events)).toEqual(attacks(original.events));
});
