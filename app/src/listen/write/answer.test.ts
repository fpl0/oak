import { expect, test } from "bun:test";
import type { NEvent } from "@oak/content-kit";
import { evaluateForGrading, normalize } from "@oak/grader";
import { displayToneName } from "../display-tone.ts";
import { puzzles } from "../rebuild/puzzles.ts";
import { studies } from "../studies.ts";
import { listenToAnswer } from "./answer.ts";
import { replyDifference } from "./compare.ts";
import { writingSong } from "./phrase.ts";
import { writingStudies } from "./pieces.ts";

async function hear(code: string, bars: number) {
  const events = await evaluateForGrading(code, { mode: "lesson", bars, meter: "4/4", lint: null });
  if (!events.ok) throw Error(events.error.message);
  return normalize(events, { meter: "4/4" }).all;
}

async function reply(unit: string, take: number, line: string) {
  const p = puzzles.get(unit),
    s = writingStudies.get(unit);
  if (!p || !s?.lines[take]) throw Error(unit);
  const a = await hear(s.lines[take], p.bars),
    b = await hear(line, p.bars);
  const diff = replyDifference(a, b, s.detail);
  if (!diff) throw Error(`The reply must sound different · ${unit}`);
  expect(listenToAnswer(p, unit, a, b, p.bars + 1, diff)).toBeUndefined();
  return listenToAnswer(p, unit, a, b, p.bars, diff);
}

test("suggestions refer to audible changes in the learner’s takes, with no prescribed spelling", async () => {
  for (const [unit, take, code, observe] of [
    ["U01", 0, 's("hh ~ ~ hh")', "One tick moved in each repeat"],
    ["U01", 1, 's("hh ~ ~ ~")', "call has 4 hits and the reply has 2"],
    ["U02", 0, 'note("<[d4 ~ gb4 ~] [b3 ~ gb4 ~]>")', "B4 fell an octave to B3"],
    ["U02", 2, 'note("<[b4 ~ ~ f#4] [d4 ~ a4 ~]>")', "stayed on B4"],
    ["U03", 0, 'note("<[a4 ~ c5 a4] [a4 ~ c5 a4]>")', "Every note in bar two rose"],
    ["U03", 1, 'note("<[gb4 c5 ~ a4] [a4 db5 ~ e5]>")', "2 of 3"],
    ["U04", 1, 'note("<[b4 d5 g4 ~] [a4 e5 c5 ~]>")', "backwards"],
    ["U04", 0, 'note("<[g4 ~ d5 b4] [c5 e5 a4 ~]>")', "starts in bar two changed"],
    ["U05", 1, 'note("<[d4,f4,a4] [a4,gb4,d4]>")', "D, F♯ and A"],
    ["U06", 1, 'note("<[g3,b3,d4] [e4,g4,b4] [d4,f#4,a4] [g4,d4,b3]>")', "kept G"],
    ["U07", 1, 'note("<[c5 ~ e5 a4] [d5 ~ [f5 d5] ~]>")', "D5 at the “and” of 3"],
    ["U07", 0, 'note("<[a4 c5 ~ e5] [bb4 d5 ~ d4]>")', "lands on D."],
    ["U08", 1, 'note("<[c2 a1 ~ c#2] [d2 f#2 ~ b1]>")', "Every fourth beat"],
    ["U09", 2, 'note("<~ [f5 c5 a4 ~] [e5 c5 g4 ~] [g4 ~ e5 b4]>")', "sounds fill bar 4. Bar 1"],
    ["U10", 0, 'note("<[d5 ~ f5 c5] [a4 ~ e5 c5]>")', "Both bars now have C5"],
    ["U10", 2, 'note("<[a4 [c#5 d5] ~ f4] [e4 ~ a4 c#5]>")', "Both bars now have C♯5"],
    ["U11", 0, 'note("<[a4 ~ [d5 eb5] e5] [g5 e5 ~ a4]>").swingBy(1/3,4)', "touched E♭"],
    ["U12", 0, 'note("<[bb4 g4 ~ e4] [a4 f4 ~ f4]>")', "E4 moved up a half step to F4"],
    ["U13", 0, 'note("<[a4 c5 [~ e5] ~] [[~ a4] c5 [~ f5] ~]>").swingBy(1/3,4)', "now lands on the beat"],
    ["U14", 0, 'note("<[e4 ~ g4 b4] [c5 ~ b4 g4]>")', "moved C♯ down to C"],
    ["U15", 1, 'note("<[c4,f4] [a3,f4] [bb3,g4] [g3,e4]>")', "F stays at the same pitch"],
    ["U16", 0, 'note("<[a4 ~ f#4 ~] [b4 ~@3] [bb4@2 ~ g4] [f#4@2 e4 d4]>")', "silence traded lengths"],
    ["U17", 1, 'note("<[f2 ~ c2 ~] [d2 ~ a1 ~] [g1 ~ d2 ~] [c2 ~ g1 ~]>")', "bass bars traded places"],
  ] as const)
    expect(await reply(unit, take, code), unit).toContain(observe);
});

test("each additional late-core take supports the suggested reply, including changing just one hold", async () => {
  const experiments = [
    ["U10", (line: string) => line.replace("c#5", "c5"), "Both bars now have C5"],
    ["U11", () => 'note("<[e5 [eb5 d5] c5 ~] [c5 g4 ~ a4]>").swingBy(1/3,4)', "touched E♭"],
    ["U12", (line: string) => line.replace(/e([45])(?=[^e]*>)/, "f$1"), "moved up a half step"],
    ["U13", (line: string) => line.replace(/\[~ (\w+)\]/, "$1"), "now lands on the beat"],
    ["U14", (line: string) => line.replaceAll("c#5", "c5"), "moved C♯ down to C"],
    ["U15", (line: string) => line.replace("f#4", "f4"), "F stays at the same pitch"],
    ["U16", (line: string) => line.replace(/(\w+)@(\d) ~/, "$1 ~@$2"), "silence traded lengths"],
    [
      "U17",
      (line: string) => line.replace(/<(\[.+?\]) (\[.+?\]) (?=\[g1)/, "<$2 $1 "),
      "bass bars traded places",
    ],
  ] as const;
  for (const [unit, change, feedback] of experiments) {
    const study = writingStudies.get(unit);
    if (!study) throw Error(unit);
    expect(study.lines).toHaveLength(6);
    for (const [i, call] of study.lines.entries()) {
      if (i < 3) continue;
      expect(await reply(unit, i, change(call)), `${unit} take ${i + 1}`).toContain(feedback);
    }
  }
});

test("solo comparison leaves a whole bar for the ear and starts B on its own first beat", async () => {
  const p = puzzles.get("U02"),
    s = writingStudies.get("U02");
  if (!p || !s) throw Error("missing tune");
  const a = 'note("b4 d5").s("piano")',
    b = 'note("<g3 c4 a4>").s("vibes")';
  const sound = (n: NEvent) => [n.onset[0] / n.onset[1], n.s, n.midi];
  for (const solo of [true, false]) {
    const song = writingSong(p, s, a, { reply: b, replyBars: 3, solo, spaceBetween: true });
    const shift = solo ? 3 : 2;
    expect(song.bars).toBe(shift + 3);
    const played = await hear(song.code, song.bars);
    const voices = played.filter((n) => n.track === "mel");
    if (solo) expect(played.length).toBe(voices.length);
    expect(voices.map(sound)).toEqual([
      [0, "piano", 71],
      [0.5, "piano", 74],
      [1, "piano", 71],
      [1.5, "piano", 74],
      [shift, "vibes", 55],
      [shift + 1, "vibes", 60],
      [shift + 2, "vibes", 69],
    ]);
  }
});

test("displayToneName formats prose pitch names with Unicode accidentals; J1 names Rhodes and J5 keeps close D♭7 voicing", () => {
  expect(displayToneName(66, { tonic: "D", mode: "major" })).toBe("F♯4");
  expect(displayToneName(70, { tonic: "F", mode: "major" })).toBe("B♭4");
  const j1 = studies.find((s) => s.unit === "J1");
  expect(j1?.cue).toContain("Rhodes");
  expect(j1?.question).toContain("Rhodes");
  expect(j1?.cue).not.toContain("piano");
  const j5 = studies.find((s) => s.unit === "J5");
  expect(j5?.lines[1]).toContain("[db3,ab3,b3,f4]");
  expect(j5?.lines[1]).not.toContain("ab4");
});
