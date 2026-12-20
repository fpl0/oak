import { beforeAll, expect, test } from "bun:test";
import { R, rat } from "@oak/content-kit";
import { evaluateForGrading, initRealm, normalize } from "@oak/grader";
import { quietWriting } from "../quiet.ts";
import { puzzles } from "../rebuild/puzzles.ts";
import { listenToAnswer } from "./answer.ts";
import { classes, inBar, pitch, time } from "./answer-notes.ts";
import { replyDifference } from "./compare.ts";
import { early } from "./early.ts";
import { writingSong } from "./phrase.ts";

beforeAll(async () => {
  await initRealm({ toolbox: [], lockdown: false });
});

// One way to try the suggested edit in takes 4–6. Listen through the call and reply in the same band.
const answers: Record<string, [string, string, string, string]> = {
  U01: ["One tick moved", "~ hh ~ hh", "hh ~ hh ~", "hh hh ~ hh"],
  U02: [
    "B4 fell an octave",
    "<[~ d4 b3 ~] [d4 ~ ~ f#4]>",
    "<[b3 ~ d4 ~] [~ f#4 d4 ~]>",
    "<[~ f#4 ~ d4] [b3 f#4 ~ ~]>",
  ],
  U03: [
    "Every note in bar two rose",
    "<[a4 ~ c5 d5] [a4 e5 c5 ~]>",
    "<[d5 c5 a4 ~] [~ c5 a4 e5]>",
    "<[f#4 a4 ~ d5] [c5 a4 ~ c5]>",
  ],
  U04: [
    "backwards",
    "<[g4 b4 d5 ~] [a4 ~ e5 c5]>",
    "<[d5 ~ b4 g4] [a4 c5 ~ e5]>",
    "<[~ b4 g4 d5] [c5 e5 ~ a4]>",
  ],
  U05: [
    "D, F♯ and A",
    "<[a3,f4,d5] [a3,f#4,d5]>",
    "<[d3,a3,f4] [d3,a3,f#4]>",
    "<[[d4,f4,a4] [d4,f4,a4]] [[d4,f#4,a4] [d4,f#4,a4]]>",
  ],
  U06: [
    "kept G",
    "<[g3,b3,d4] [c4,e4,g4] [d4,f#4,a4] [g3,b3,d4]>",
    "<[g3,b3,d4] [e3,g3,b3] [d4,f#4,a4] [c4,e4,g4]>",
    "<[g3,b3,d4] [a3,c4,e4] [d4,f#4,a4] [e3,g3,b3]>",
  ],
  U07: [
    "You kept the question",
    "<[f4 c5 ~ a4] [g4 d5 [bb4 d5] ~]>",
    "<[~ e5 c5 a4] [~ f5 ~ d5]>",
    "<[c5 [a4 c5] e5 ~] [d5 [bb4 d5] ~ d5]>",
  ],
  U08: [
    "Every fourth beat",
    "<[a1 e2 ~ c#2] [d2 a1 ~ g#1]>",
    "<[e2 g2 ~ c#2] [d2 ~ c2 d#2]>",
    "<[c2 ~ g1 c#2] [d2 a1 ~ b1]>",
  ],
  U09: [
    "three sounds fill",
    "<[a4 e4 ~ c5] ~ [g4 e4 ~ c5] [b4 g4 ~ d5]>",
    "<[~ c5 a4 e5] [~ c5 a4 f5] ~ [~ b4 g4 d5]>",
    "<~ [a4 ~ f5 c5] [g4 ~ e5 c5] [g4 ~ d5 b4]>",
  ],
};

for (const study of early) {
  const { unit } = study;
  test(`${unit} · each new take supports its listening question and a musical reply`, async () => {
    const band = puzzles.get(unit);
    const edits = answers[unit];
    if (!band || !edits) throw Error(unit);
    const [feedback, ...replies] = edits;
    expect(study.lines.length).toBeGreaterThanOrEqual(6);
    for (const [i, pattern] of replies.entries()) {
      const call = study.lines[i + 3];
      if (!call) throw Error(unit);
      const reply = study.starter.replace('"~"', `"${pattern}"`);
      const { code, bars, meter } = writingSong(band, quietWriting(study), call, { reply });
      const result = await evaluateForGrading(code, { meter, bars, lint: null, mode: "lesson" });
      if (!result.ok) throw Error(result.error.message);
      expect(result.truncated).toBe(false);
      const { byTrack } = normalize(result, { meter });
      const part = byTrack[call.split(":")[0] ?? ""] ?? [];
      const a = part.filter((e) => time(e) < band.bars);
      const b = part.slice(a.length).map((e) => ({ ...e, onset: R.sub(e.onset, rat(band.bars)) }));
      const change = replyDifference(a, b, study.detail, meter);
      if (!change) throw Error(`${unit} take ${i + 4} has no audible change`);
      expect(listenToAnswer(band, unit, a, b, band.bars, change), call).toContain(feedback);
      const one = inBar(a, 0),
        two = inBar(a, 1);
      if (unit === "U03") {
        expect(Math.abs(pitch(one[1]) - pitch(one[0]))).not.toBe(Math.abs(pitch(two[1]) - pitch(two[0])));
        expect(classes(two).has(11)).toBe(true);
      }
      if (unit === "U05") {
        for (const onset of new Set(a.map(time))) expect(a.filter((e) => time(e) === onset)).toHaveLength(2);
      }
      if (unit === "U07") {
        const scale = [65, 67, 69, 70, 72, 74, 76, 77];
        expect(two.map(pitch)).toEqual(one.map((e) => scale[scale.indexOf(pitch(e)) + 1]));
      }
      if (unit === "U09") {
        for (const [bar, triad] of [
          [9, 0, 4],
          [5, 9, 0],
          [0, 4, 7],
          [7, 11, 2],
        ].entries()) {
          const guitar = inBar(a, bar);
          if (guitar.length) expect(classes(guitar)).toEqual(new Set(triad));
        }
      }
    }
  });
}
