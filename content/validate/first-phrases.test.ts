// The beginner experiments tell students to make a one-token edit, then listen.
// Run those edits against the shipped starter so the sound keeps matching the words.
import { expect, test } from "bun:test";
import { type LessonDef, stripMarkers } from "@oak/content-kit";
import { evalHeadless, type HeadlessEvent } from "@oak/grader/testing";
import U0001 from "../core/U00/L01/lesson.ts";
import U0103 from "../core/U01/L03/lesson.ts";
import U0105 from "../core/U01/L05/lesson.ts";
import U0106 from "../core/U01/L06/lesson.ts";
import U0107 from "../core/U01/L07/lesson.ts";
import U0108 from "../core/U01/L08/lesson.ts";
import U0201 from "../core/U02/L01/lesson.ts";
import U0302 from "../core/U03/L02/lesson.ts";
import U0303 from "../core/U03/L03/lesson.ts";
import U0304 from "../core/U03/L04/lesson.ts";
import U0310 from "../core/U03/L10/lesson.ts";
import U0401 from "../core/U04/L01/lesson.ts";
import U0403 from "../core/U04/L03/lesson.ts";

function step(l: LessonDef, n: number) {
  const s = l.steps.find((s) => s.id === `S${n}`);
  if (!s?.exercise) throw Error(l.id);
  return s;
}
function starter(l: LessonDef, n: number) {
  const e = step(l, n).exercise;
  if (e?.kind === "dictation" && e.answer.ui === "code") return stripMarkers(e.answer.starter);
  if (e && "code" in e && typeof e.code === "object" && "starter" in e.code)
    return stripMarkers(e.code.starter);
  throw Error(l.id);
}
function solution(l: LessonDef, n: number) {
  const e = step(l, n).exercise;
  if (e?.kind !== "code-modify" || !e.reference.solutions[0]) throw Error(l.id);
  return e.reference.solutions[0];
}
const hear = async (code: string, track: string, bars = 1) =>
  (await evalHeadless(code, bars)).events.filter((e) => e.track === track);
const notes = (events: HeadlessEvent[]) => events.map((e) => e.midi);
const times = (events: HeadlessEvent[]) => events.map((e) => [e.begin, e.end]);

test("zero sounds a note in the opening loop and on the first degree roll, a rest keeps its place", async () => {
  const last = starter(U0001, 3);
  const slot = last.editable?.[0];
  if (!slot) throw Error(U0001.id);
  const edit = (s: string) => hear(last.code.slice(0, slot.from) + s + last.code.slice(slot.to), "mel", 4);
  expect((await edit("0")).at(-1)).toMatchObject({ midi: 60, onset: 3 });
  expect((await edit("7")).at(-1)).toMatchObject({ midi: 72, onset: 3 });
  expect((await edit("~")).at(-1)?.onset).toBeLessThan(3);
  const scale = starter(U0302, 3).code;
  const whole = await hear(scale, "mel"),
    gap = await hear(scale.replace('n("0', 'n("~'), "mel");
  expect(notes(whole)).toEqual([60, 62, 64, 65, 67, 69, 71]);
  expect(times(gap)).toEqual(times(whole.slice(1)));
  expect(notes(gap)).toEqual(notes(whole.slice(1)));
});

test("stack and the three individually mutable lines put the same drum hits in the same places", async () => {
  const stack = step(U0103, 3).example;
  if (!stack) throw Error(U0103.id);
  const hits = async (code: string) =>
    (await evalHeadless(code, 1)).events
      .map((e) => [e.s, e.begin, e.end, e.value.bank, e.value.gain].join("/"))
      .sort();
  expect(await hits(stack.code)).toEqual(await hits(starter(U0103, 3).code));
});

test("extending the kick changes its written duration without moving a snare", async () => {
  const { code } = starter(U0105, 3);
  const drum = async (kick: string) => times(await hear(code.replace("bd@2", kick), "drums"));
  const long = await drum("bd@2"),
    short = await drum("bd ~");
  expect(long).toEqual([
    ["0", "1/2"],
    ["1/2", "3/4"],
    ["3/4", "1"],
  ]);
  expect(await drum("bd _")).toEqual(long);
  expect(short[0]).toEqual(["0", "1/4"]);
  expect(short.slice(1)).toEqual(long.slice(1));
  for (const kick of ["bd", "bd@4"])
    expect(times(await hear(code.replace("bd@2 sd sd", kick), "drums"))).toEqual([["0", "1"]]);
});

test("a star subdivides the last slot, a bang creates slots, and brackets hold a run on beat four", async () => {
  const { code } = starter(U0106, 5);
  const hits = async (pattern: string) =>
    (await hear(code.replace("~ ~ ~ ~", `~ ~ ~ ${pattern}`), "perc")).map((e) => e.begin);
  expect(await hits("ht*2")).toEqual(["3/4", "7/8"]);
  expect(await hits("ht!2")).toEqual(["3/5", "4/5"]);
  expect((await hear(solution(U0106, 5), "perc")).map((e) => e.begin)).toEqual([
    "3/4",
    "13/16",
    "7/8",
    "15/16",
  ]);
});

test("the fill in the fourth bar is visible on the Investigate roll", () => {
  const step = U0107.steps.find((s) => s.kind === "investigate");
  expect(step?.ui.loopBars ?? step?.example?.bars ?? 1).toBe(4);
});

test("groups inside angle brackets take turns by bar in both the drums and the first pitched riff", async () => {
  const snare = await hear(solution(U0107, 5), "snare", 4);
  expect(snare.filter((e) => e.onset < 3).map((e) => e.onset)).toEqual([0.25, 0.75, 1.25, 1.75, 2.25, 2.75]);
  expect(snare.filter((e) => e.onset >= 3).map((e) => e.s)).toEqual(["sd", "sd", "ht", "mt", "lt", "lt"]);
  const { code } = starter(U0201, 7);
  const riff = code.replace("c3 ~ c4 ~", "<[c3 ~ c4 ~] [c5 c4 ~ ~]>");
  const call = await hear(riff, "mel", 4);
  expect(notes(call)).toEqual([48, 60, 72, 60, 48, 60, 72, 60]);
  expect(call.map((e) => e.onset)).toEqual([0, 0.5, 1, 1.25, 2, 2.5, 3, 3.25]);
});

test("four drum hits still share the waltz bar while the hats mark the original half beats", async () => {
  const { code } = starter(U0108, 3);
  const original = await evalHeadless(code, 1),
    edit = await evalHeadless(code.replace("bd sd sd", "bd sd sd sd"), 1);
  expect(edit.cps).toBeCloseTo(36 / 60);
  expect(edit.cps).toBe(original.cps);
  const hats = (events: HeadlessEvent[]) => times(events.filter((e) => e.track === "hats"));
  expect(hats(edit.events)).toHaveLength(6);
  expect(hats(edit.events)).toEqual(hats(original.events));
  expect(edit.events.filter((e) => e.track === "drums").map((e) => e.begin)).toEqual([
    "0",
    "1/4",
    "1/2",
    "3/4",
  ]);
});

test("degrees, code indexes, octaves and ranges agree before the first independent dictation", async () => {
  const span = await hear(starter(U0303, 3).code, "mel", 2);
  expect(notes(span)).toEqual([55, 59, 60, 64, 67, 72]);
  const source = await hear(starter(U0303, 4).code, "mel");
  expect(notes(await hear(solution(U0303, 4), "mel"))).toEqual(source.map((e) => Number(e.midi) - 12));
  const { code } = starter(U0304, 3);
  expect(notes(await hear(code, "mel"))).toEqual([60, 62, 64, 65, 67, 69, 71, 72]);
  const shorter = await hear(code.replace("0 .. 7", "0 .. 6"), "mel");
  expect(notes(shorter)).toEqual([60, 62, 64, 65, 67, 69, 71]);
  expect(shorter.at(-1)?.end).toBe("1");
});

test("the first dictation scaffolds four bars, the next leaves that to the learner, and either accepts a new tonic", async () => {
  for (const n of [3, 5]) {
    const { code, editable } = starter(U0310, n);
    expect(editable?.map((r) => code.slice(r.from, r.to))).toEqual([
      n === 3 ? "<[0 ~ ~ ~] ~ ~ ~>" : "0 ~ ~ ~",
      "C4",
    ]);
    const start = await hear(code, "mel", 4);
    expect(start.map((e) => e.onset)).toEqual(n === 3 ? [0] : [0, 1, 2, 3]);
    const e = step(U0310, n).exercise;
    if (e?.kind !== "dictation" || e.stimulus.src !== "code") throw Error(U0310.id);
    const tonic = n === 3 ? "F4" : "G4";
    const answer = e.tests.find(
      (t) => t.expect === "pass" && "code" in t.response && t.response.code.includes(tonic),
    );
    if (!answer || !("code" in answer.response)) throw Error(e.id);
    const other = await hear(answer.response.code, "mel", 4);
    const original = await hear(e.stimulus.code, "mel", 4);
    expect(times(other)).toEqual(times(original));
    expect(notes(other)).toEqual(original.map((e) => Number(e.midi) + (n === 3 ? 5 : 7)));
  }
});

test("thirds take two scale steps and comma-separated pairs sound together", async () => {
  const voices = solution(U0401, 4);
  const base = await hear(voices, "mel", 2),
    high = await hear(voices, "vox", 2);
  expect(times(high)).toEqual(times(base));
  const scale = [60, 62, 64, 65, 67, 69, 71, 72];
  expect(notes(high)).toEqual(base.map((e) => Number(scale[scale.indexOf(Number(e.midi)) + 2])));
  const { code } = starter(U0403, 2);
  const together = await hear(code, "keys", 4),
    apart = await hear(code.replace("[c4,e4]", "[c4 e4]"), "keys", 4);
  expect(times(together).slice(0, 2)).toEqual([
    ["0", "1"],
    ["0", "1"],
  ]);
  expect(times(apart).slice(0, 2)).toEqual([
    ["0", "1/2"],
    ["1/2", "1"],
  ]);
  expect(notes(together).slice(-4)).toEqual([59, 65, 60, 64]);
  const attacks = async (code: string) => new Set((await hear(code, "keys")).map((e) => e.begin)).size;
  expect(await attacks(starter(U0403, 4).code)).toBe(8);
  expect(await attacks(solution(U0403, 4))).toBe(4);
});
