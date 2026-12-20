import { expect, test } from "bun:test";
import { evaluateForGrading, normalize } from "@oak/grader";
import { puzzles } from "../rebuild/puzzles.ts";
import { advancedAnswer } from "./advanced-answer.ts";
import { listenToAnswer } from "./answer.ts";
import { replyDifference } from "./compare.ts";
import { writingStudies } from "./pieces.ts";
import { previousLines } from "./previous.ts";

async function observe(unit: string, take: number, reply: string) {
  const p = puzzles.get(unit),
    s = writingStudies.get(unit);
  if (!p || !s) throw Error(unit);
  const call = [...s.lines, ...(previousLines[unit] ?? [])][take];
  if (!call) throw Error("missing take");
  const hear = async (code: string) => {
    const ev = await evaluateForGrading(code, { mode: "lesson", bars: p.bars, meter: "4/4", lint: null });
    if (!ev.ok) throw Error(ev.error.message);
    return normalize(ev, { meter: "4/4" }).all;
  };
  const a = await hear(call),
    b = await hear(reply);
  const diff = replyDifference(a, b, s.detail);
  if (!diff) throw Error(`No difference ${unit} take ${take + 1}`);
  return listenToAnswer(p, unit, a, b, p.bars, diff);
}

test("hear the top and bottom voices independently of chord spelling", async () => {
  const chords = [
    "<[f#3,c#5,a3] [g3,d5,b3] [a3,e5,c#4] [b3,f#5,d4]>",
    "<[a3,f#4,c#3] [b3,g4,d3] [c#4,a4,e3] [d4,b4,f#3]>",
    "<[c#5,a3,f#3] [d3,b3,g4] [e3,c#4,a4] [b3,d4,f#5]>",
    "<[c#3,a3,f#4] [g3,d5,b3] [a3,e5,c#4] [f#3,d4,b4]>",
    "<[f#3,c#5,a3] [g3,d5,b3] [e3,c#4,a4] [f#3,d4,b4]>",
    "<[c#3,a3,f#4] [d3,b3,g4] [a3,e5,c#4] [b3,d4,f#5]>",
  ];
  for (const [i, notes] of chords.entries()) {
    const code = `note("${notes}").s("piano")`;
    expect(await observe("J3", i, code)).toContain("added a fifth");
    expect(await observe("J3", i, code.replace("a3", "g3"))).toContain("Listen for a fifth");
  }
  // Upper-octave fifths between the spread bass voice and top voice are also valid.
  expect(
    await observe("J3", 0, 'note("<[f#3,a4,c#5] [g3,b4,d5] [a3,c#5,e5] [b3,d5,f#5]>").s("piano")'),
  ).toContain("added a fifth");
  // Sub-bass fifths (in or below the bass register) must be rejected.
  expect(
    await observe("J3", 0, 'note("<[f#3,a2,c#5] [g3,b2,d5] [a3,c#3,e5] [b3,d3,f#5]>").s("piano")'),
  ).not.toContain("added a fifth");
  const hear = async (code: string) => {
    const ev = await evaluateForGrading(code, { mode: "lesson", bars: 4, meter: "4/4", lint: null });
    if (!ev.ok) throw Error(ev.error.message);
    return normalize(ev, { meter: "4/4" }).all;
  };
  const lowCall = await hear('note("<[f#3,c#4] [g3,d4] [a3,e4] [b3,f#4]>").s("piano")');
  const subBassFifth = await hear('note("<[f#2,a2,c#4] [g2,b2,d4] [a2,c#3,e4] [b2,d3,f#4]>").s("piano")');
  expect(advancedAnswer("J3", lowCall, subBassFifth, () => "")).toContain("Listen for a fifth");
  expect(await observe("J3", 0, 'note("<[f#3,d5,a3] [g3,d5,b3] [a3,e5,c#4] [b3,f#5,d4]>")')).toContain(
    "3 of 4",
  );
});
test("move accents past a rest on the sounding tick and preserve the repeat", async () => {
  const moves = [
    ".15 .7 .15 .15 .15 .7 .15 .7",
    ".7 .15 .15 .7 .15 .7 .15 .15",
    ".15 .7 .15 .7 .15 .15 .7 .15",
    ".7 .15 .7 .15 .15 .7 .15 .15",
    ".15 .15 .7 .15 .15 .7 .15 .7",
    ".7 .15 .15 .7 .15 .15 .7 .15",
  ];
  for (const [i, gains] of moves.entries()) {
    const call = writingStudies.get("R1")?.lines[i];
    if (!call) throw Error();
    expect(await observe("R1", i, call.replace(/\.gain.*/, `.gain("${gains}")`))).toContain(
      "one sounding tick later",
    );
  }
  expect(await observe("R1", 0, 's("hh*8")')).toContain("Leave the gap");
});
test("three and four have to sound evenly and keep the original pitches", async () => {
  for (const [i, notes] of [
    "a4*4 c5*4 g4*3 f4*4",
    "f4*3 a4*4 e4*4 d4*3",
    "d5*4 c5*3 c5*3 bb4*4",
    "d4*4 f4*3 e4*4 f4*3",
    "a4*3 c5*3 c5*4 d5*4",
    "f4*4 c5*4 g4*3 d4*3",
  ].entries()) {
    expect(await observe("R2", i, `note("<${notes}>")`)).toContain("traded threes");
  }
  expect(await observe("R2", 0, 'note("<[a4 a4 a4 ~ a4] c5*4 g4*3 f4*4>")')).toContain("3 of 4");
});
test("the filter follows the low pitches on both passes, including earlier drafts", async () => {
  for (const [i, levels] of [
    "3000 3000 400 400",
    "3000 400 400 3000",
    "400 3000 400 3000",
    "400 400 3000 3000",
    "3000 3000 400 400",
    "400 3000 3000 400",
    null,
    "3000 400 400 3000",
    "3000 3000 400 400",
  ].entries()) {
    if (!levels) continue;
    const call = [...(writingStudies.get("A1")?.lines ?? []), ...(previousLines.A1 ?? [])][i];
    if (!call) throw Error();
    const code = (l: string) => call.replace(/\.lpf\("[^"]+"\)/, `.lpf("${l}")`);
    expect(await observe("A1", i, code(levels))).toContain("filter opens on");
    expect(await observe("A1", i, code("400 400 400 400"))).toContain("Compare a cutoff");
  }
});
test("separate the reverb change from the timing change", async () => {
  for (const [i, notes] of [
    "[b4 ~ d5 ~] [c5 e5 ~ ~]",
    "[d5 g4 ~ ~] [e5 ~ g4 ~]",
    "[g4 ~ b4 ~] [g4 c5 ~ ~]",
    "[g4 d5 ~ ~] [e5 ~ c5 ~]",
    "[d5 ~ b4 ~] [c5 g4 ~ ~]",
    "[b4 g4 ~ ~] [g4 ~ e5 ~]",
  ].entries()) {
    const code = `note("<${notes}>").s("cleangtr").room("<${i % 2 === 1 ? ".02 .8" : ".8 .02"}>")`;
    expect(await observe("A2", i, code)).toContain("now enters on beat 3");
    expect(await observe("A2", i, code.replace(/ ~ ([\w]+) ~\]/, " $1 ~ ~]"))).toContain("Try delaying");
  }
});
test("compare a deliberate upper neighbour and a different pivot over G7", async () => {
  expect(
    await observe("J2", 0, 'note("<[g4 bb4 ~ d5] [c#5 ~ bb4 [~ f#4]] [f4 ~ e4 d4] [b3 ~ d4 ~]>")'),
  ).toContain("move down a half step");
  expect(
    await observe(
      "J4",
      0,
      'note("<[d4 [~ f4] a4 ~] [b4 [~ a4] f4 ~] [eb4 [~ g4] bb4 ~] [a4 [~ g4] f4 ~]>").swingBy(1/3,4)',
    ),
  ).toContain("G7 bar changed");
});
