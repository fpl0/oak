// A possible experiment, not an answer key. A suggestion must let a player
// change every take, including an older phrase resumed in the same tab.
import { beforeAll, expect, test } from "bun:test";
import { type NEvent, R, rat } from "@oak/content-kit";
import { evaluateForGrading, initRealm, normalize } from "@oak/grader";
import { puzzles } from "../rebuild/puzzles.ts";
import { listenToAnswer } from "./answer.ts";
import { replyDifference } from "./compare.ts";
import { writingSong } from "./phrase.ts";
import { writingStudies } from "./pieces.ts";
import { previousLines } from "./previous.ts";

beforeAll(async () => {
  await initRealm({ toolbox: [], lockdown: false });
});

type Edit = [string, string];
const edits: Record<string, Edit[]> = {
  J1: [
    ["[[bb3,f4] ~ [~ [bb3,e4]] ~]", "[~ [~ [bb3,f4]] [bb3,e4] ~]"],
    ["[[~ [f4,bb4]] ~ [e4,bb4] ~]", "[~ [~ [f4,bb4]] [e4,bb4] ~]"],
    ["[~ [bb3,f4] [bb3,e4] ~]", "[~ [~ [bb3,f4]] [bb3,e4] ~]"],
    ["[[f4,bb4] ~ [e4,bb4] ~]", "[~ [~ [f4,bb4]] [e4,bb4] ~]"],
    ["[[~ [bb3,f4]] ~ ~ [bb3,e4]]", "[~ [~ [bb3,f4]] [bb3,e4] ~]"],
    ["[~ [f4,bb4] ~ [~ [e4,bb4]]]", "[~ [~ [f4,bb4]] [e4,bb4] ~]"],
  ],
  J2: [
    ["[c#5 ~ bb4 a4]", "[c#5 ~ bb4 [~ e4]]"],
    ["[a4 ~ c#5 e5]", "[a4 ~ c#5 [~ c#5]]"],
    ["[e5 c#5 ~ bb4]", "[e5 c#5 ~ [~ g#4]]"],
    ["[e4 ~ g4 c#5]", "[e4 ~ g4 [~ g#4]]"],
    ["[a4 c#5 e5 ~]", "[a4 c#5 e5 [~ e5]]"],
    ["[g4 ~ e4 a4]", "[g4 ~ e4 [~ c#4]]"],
  ],
  J4: [
    ["[eb4 [~ g4] bb4 ~]", "[f4 [~ eb4] bb4 ~]"],
    ["[c5 ~ [g4 eb4] ~]", "[a4 ~ [g4 eb4] ~]"],
    ["[[~ eb4] g4 ~ bb4]", "[[~ g4] eb4 ~ bb4]"],
    ["[~ [c5 g4] eb4 ~]", "[~ [a4 g4] eb4 ~]"],
    ["[bb4 ~ [~ eb5] g4]", "[g4 ~ [~ eb5] g4]"],
    ["[[g4 eb4] ~ ~ c4]", "[[c4 eb4] ~ ~ c4]"],
    ["[c4 ~ eb4 g4]", "[a3 ~ eb4 g4]"],
    ["[eb4 g4 ~ bb4]", "[g4 eb4 ~ bb4]"],
    ["[c4 ~ g4 bb4]", "[a3 ~ g4 bb4]"],
  ],
  J5: [
    ["[ab2 ~ c3 ~]", "[d2 ~ ~ f#2]"],
    ["[d2 ~ f#2 ~]", "[ab2 ~ ~ f#2]"],
    ["[ab2 eb2 ~ ~]", "[d2 ~ ~ f#2]"],
    ["[d2 ~ ~ a1]", "[ab2 ~ ~ f#2]"],
    ["[ab2 ~ gb2 ~]", "[d2 ~ ~ f#2]"],
    ["[d2 f#2 ~ ~]", "[ab2 ~ ~ f#2]"],
  ],
  R3: [
    ["cp(3,8,2)", "cp(3,8,3)"],
    ["cp(3,8,1)", "cp(3,8,2)"],
    ["cp(5,8,1)", "cp(5,8,2)"],
    ["cp(3,8,6)", "cp(3,8,5)"],
    ["cp(5,8,2)", "cp(5,8,3)"],
    ["cp(5,8,4)", "cp(5,8,5)"],
  ],
  "R2.58": [
    ["[a4 ~ d4 ~ ~]", "[a4 ~ ~ d4 ~]"],
    ["[d4 ~ a4 ~ ~]", "[d4 ~ ~ a4 ~]"],
    ["[f4 ~ d4 ~ d4]", "[f4 ~ ~ d4 ~]"],
    ["[f4 ~ a4 ~ ~]", "[f4 ~ ~ a4 ~]"],
    ["[a4 ~ f4 ~ d4]", "[a4 ~ ~ f4 ~]"],
    ["[d4 ~ f4 ~ ~]", "[d4 ~ ~ f4 ~]"],
  ],
};

const start = (e?: NEvent) => (e ? R.toNum(e.onset) : NaN);
const bar = (events: NEvent[], n: number) => events.filter((e) => Math.floor(start(e)) === n - 1);
const pitch = (e?: NEvent) => e?.midi ?? NaN;
const pitches = (events: NEvent[]) => events.map(pitch);

for (const [unit, pairs] of Object.entries(edits)) {
  test(`${unit} · a reply to every take makes a new sound over the actual band`, async () => {
    const band = puzzles.get(unit);
    const study = writingStudies.get(unit);
    if (!band || !study) throw Error(unit);
    const tracks = [...study.lines, ...(previousLines[unit] ?? [])];
    for (const [index, call] of tracks.entries()) {
      if (call === null) continue;
      // J2's older takes use the same second and third bars.
      const edit = pairs[index] ?? pairs[index % study.lines.length];
      if (!edit || !call.includes(edit[0])) throw Error(`${unit} take ${index + 1}`);
      const reply = call.replace(edit[0], edit[1]);
      const { code, bars, meter } = writingSong(band, study, call, { reply });
      const result = await evaluateForGrading(code, { meter, bars, lint: null, mode: "lesson" });
      if (!result.ok) throw Error(result.error.message);
      const { byTrack } = normalize(result, { meter });
      const player = byTrack[call.split(":")[0] ?? ""] ?? [];
      const a = player.filter((e) => start(e) < band.bars);
      const b = player
        .filter((e) => start(e) >= band.bars)
        .map((e) => ({ ...e, onset: R.sub(e.onset, rat(band.bars)) }));
      const change = replyDifference(a, b, study.detail, meter);
      expect(change).not.toBeNull();
      expect(change?.issue).not.toBe("silent");
      if (!change) throw Error(unit);
      const observation = listenToAnswer(band, unit, a, b, band.bars, change);
      const heard: Record<string, string> = {
        J1: "string falls a half step",
        J2: "move up a half step",
        J4: "kept bar 2 and stepped",
        J5: "F♯ on beat 4",
        R3: "a clap now meets the kick",
      };
      if (heard[unit]) expect(observation).toContain(heard[unit]);
      if (unit === "J1") {
        expect(pitches(b)).toEqual(pitches(a));
        expect(start(b[0])).toBeCloseTo(5 / 12);
        expect(start(b[2])).toBeCloseTo(1 / 2);
      } else if (unit === "J2" || unit === "J5") {
        const approach = bar(b, 2).at(-1);
        expect(pitch(bar(b, 3)[0]) - pitch(approach)).toBe(1);
        if (unit === "J5") {
          expect(start(approach)).toBe(1.75);
          expect([pitch(bar(a, 2)[0]), pitch(bar(b, 2)[0])].sort()).toEqual([38, 44]);
        }
      } else if (unit === "J4") {
        expect(pitches(bar(a, 2))).toEqual(pitches(bar(b, 2)));
        expect(bar(b, 3)).toHaveLength(3);
        const first = pitch(bar(b, 3)[0]);
        expect(first).not.toBe(pitch(bar(a, 3)[0]));
        expect([1, 2]).toContain(Math.abs(first - pitch(bar(b, 2).at(-1))));
      } else if (unit === "R3") {
        const kicks = bar(byTrack.drums ?? [], 2)
          .filter((e) => e.s === "bd")
          .map(start);
        expect(bar(b, 2)).toHaveLength(bar(a, 2).length);
        expect(kicks.some((t) => !a.some((e) => start(e) === t) && b.some((e) => start(e) === t))).toBe(true);
      } else {
        const rim = bar(byTrack.drums ?? [], 4).find((e) => e.s === "rim");
        expect(bar(b, 4)).toHaveLength(2);
        expect(start(bar(a, 4)[1])).toBe(start(rim));
        expect(start(bar(b, 4)[1]) - start(rim)).toBeCloseTo(1 / 5);
      }
    }
  });
}
