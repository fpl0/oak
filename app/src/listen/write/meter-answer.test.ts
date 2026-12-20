import { beforeAll, expect, test } from "bun:test";
import { type NEvent, R, rat } from "@oak/content-kit";
import { evaluateForGrading, initRealm, normalize } from "@oak/grader";
import { puzzles } from "../rebuild/puzzles.ts";
import { listenToAnswer } from "./answer.ts";
import { replyDifference, soundingEvents } from "./compare.ts";
import { meterAnswer } from "./meter-answer.ts";
import { writingSong } from "./phrase.ts";
import { writingStudies } from "./pieces.ts";

beforeAll(async () => {
  await initRealm({ toolbox: [], lockdown: false });
});

// One playable edit for each recording. The experiment is optional and has many possible replies.
type Edit = [string, string, string];
const edits: Record<string, Edit[]> = {
  "U01.L08": [
    ["[sd ~ sd sd]", "[sd ~ ~ ~]", "last step"],
    ["[~ sd sd ~]", "[~ sd ~ ~]", "last step"],
    ["[~ ~ sd sd]", "[sd sd ~ ~]", "last step"],
    ["[~ ~ sd ~]", "[sd ~ ~ ~]", "last step"],
    ["[sd ~ sd ~]", "[sd sd ~ ~]", "last step"],
    ["[sd sd sd ~]", "[~ sd ~ ~]", "last step"],
  ],
  "U13.L06": [
    ["[bd ~ ~ ~ ~ bd bd ~ ~ ~ ~ ~]", "[bd ~ ~ ~ ~ bd ~ ~ ~ ~ ~ ~]", "just before beat three"],
    ["[bd ~ ~ ~ ~ bd bd ~ ~ ~ ~ bd]", "[bd ~ ~ ~ ~ ~ bd ~ ~ ~ ~ bd]", "on beat three"],
    ["[bd ~ ~ ~ ~ ~ bd bd ~ ~ ~ ~]", "[bd ~ ~ ~ ~ ~ ~ bd ~ ~ ~ ~]", "just after beat three"],
    ["[bd ~ ~ ~ ~ bd bd ~ ~ ~ ~ ~]", "[bd ~ ~ ~ ~ ~ bd ~ ~ ~ ~ ~]", "on beat three"],
    ["[bd ~ ~ ~ ~ ~ bd bd ~ ~ ~ ~]", "[bd ~ ~ ~ ~ ~ ~ bd ~ ~ ~ ~]", "just after beat three"],
    ["[bd ~ ~ ~ ~ ~ bd bd ~ ~ ~ bd]", "[bd ~ ~ ~ ~ ~ bd ~ ~ ~ ~ bd]", "on beat three"],
  ],
  "R2.58": [
    ["[a4 ~ d4 ~ ~]", "[a4 ~ ~ d4 ~]", "one tick after"],
    ["[d4 ~ a4 ~ ~]", "[d4 ~ ~ a4 ~]", "one tick after"],
    ["[f4 ~ d4 ~ d4]", "[f4 ~ ~ d4 ~]", "one tick after"],
    ["[f4 ~ a4 ~ ~]", "[f4 ~ ~ a4 ~]", "one tick after"],
    ["[a4 ~ f4 ~ d4]", "[a4 ~ ~ f4 ~]", "one tick after"],
    ["[d4 ~ f4 ~ ~]", "[d4 ~ ~ f4 ~]", "one tick after"],
  ],
  "R2.98": [
    ["~ ~ a4] [g4 ~ ~ d4 ~ ~ b3 ~ ~]", "a4 ~ ~] [g4 ~ ~ d4 ~ ~ ~ ~ b3]", "Bar 3 has"],
    ["e4 ~ ~] [d4 ~ ~ g4 ~ ~ ~ ~ b4]", "~ ~ e4] [d4 ~ ~ g4 ~ ~ b4 ~ ~]", "Bar 2 has"],
    ["~ ~ e4] [c4 ~ ~ ~ ~ ~ a4 ~ ~]", "e4 ~ ~] [c4 ~ ~ ~ ~ ~ ~ ~ a4]", "Bar 2 has"],
    ["d4 ~ ~] [e4 ~ ~ c4 ~ ~ ~ ~ e4]", "~ ~ d4] [e4 ~ ~ c4 ~ ~ e4 ~ ~]", "Bar 3 has"],
    ["e4 ~ ~] [c4 ~ ~ e4 ~ ~ ~ ~ c4]", "~ ~ e4] [c4 ~ ~ e4 ~ ~ c4 ~ ~]", "Bar 1 has"],
    ["~ ~ d4] [e4 ~ ~ g4 ~ ~ c5 ~ ~]", "d4 ~ ~] [e4 ~ ~ g4 ~ ~ ~ ~ c5]", "Bar 4 has"],
  ],
  "R2.98i": [
    ["[c4 ~ g4 ~ ~ ~ e4 ~ ~]", "[c4 ~ g4 ~ c4 ~ e4 ~ ~]", "tick 5 in bar 1"],
    ["[c5 ~ ~ ~ g4 ~ e4 ~ ~]", "[c5 ~ b4 ~ g4 ~ e4 ~ ~]", "tick 3 in bar 4"],
    ["[g4 ~ d4 ~ b3 ~ ~ ~ ~]", "[g4 ~ d4 ~ b3 ~ g4 ~ ~]", "tick 7 in bar 3"],
    ["[e4 ~ ~ ~ g4 ~ c5 ~ ~]", "[e4 ~ c4 ~ g4 ~ c5 ~ ~]", "tick 3 in bar 1"],
    ["[a4 ~ e4 ~ c4 ~ ~ ~ ~]", "[a4 ~ e4 ~ c4 ~ a3 ~ ~]", "tick 7 in bar 2"],
    ["[c5 ~ g4 ~ ~ ~ c4 ~ ~]", "[c5 ~ g4 ~ e4 ~ c4 ~ ~]", "tick 5 in bar 4"],
  ],
  "U07.L09": [
    ["[d4 d4 g4]", "[d4 e4 g4]", "breath"],
    ["[g4 f4 d4]", "[d4 f4 g4]", "breath"],
    ["[d4 g4 b4] [c5@2 ~]", "[d4 f4 a4] [c5@3]", "way back in"],
    ["[b4 g4 d4]", "[d4 f4 g4]", "breath"],
    ["[b4 b4 g4]", "[f4 g4 b4]", "breath"],
    ["[g4 b4 d5]", "[d4 g4 b4]", "breath"],
  ],
  "U13.L04": [
    ["[e4@3 ~ ~ g4] [a4@2 d5 c5@3]", "[e4@3 ~ d5 g4] [a4@2 ~ c5@3]", "D5 crossed from bar 3 to bar 2"],
    ["[g4@2 e4 ~ b4 ~] [a4@3 ~ ~ f#4]", "[g4@2 e4 ~ ~ ~] [a4@3 b4 ~ f#4]", "B4 crossed from bar 2 to bar 3"],
    ["[e5@3 b4@2 ~] [a4 d5 a4 f#4@3]", "[e5@3 b4@2 a4] [~ d5 a4 f#4@3]", "A4 crossed from bar 3 to bar 2"],
    ["[g4@3 b4@2 ~] [e5@2 b4 ~ ~ g4]", "[g4@3 b4@2 g4] [e5@2 b4 ~ ~ ~]", "G4 crossed from bar 2 to bar 1"],
    ["[d5@3 b4 ~ a4] [g4@3 ~ e4@2]", "[d5@3 b4 ~ ~] [g4@3 a4 e4@2]", "A4 crossed from bar 1 to bar 2"],
    ["[b4 g4@2 d4@2 ~] [e4@3 g4 b4@2]", "[b4 g4@2 d4@2 g4] [e4@3 ~ b4@2]", "G4 crossed from bar 2 to bar 1"],
  ],
  "R2.L01": [
    ["[d2 ~ ~ f2 ~]", "[d2 ~ f2 ~ ~]", "In bar 1"],
    ["[c2 ~ ~ e2 ~]", "[c2 ~ e2 ~ ~]", "In bar 3"],
    [
      "[d2 ~ ~ a2 ~] [bb1 ~ ~ d2 ~] [c2 ~ ~ g1 ~] [d2 ~ ~ d2 ~]",
      "[d2 ~ a2 ~ ~] [bb1 ~ d2 ~ ~] [c2 ~ g1 ~ ~] [d2 ~ d2 ~ ~]",
      "In each bar",
    ],
    ["[d2 ~ ~ d2 ~]", "[d2 ~ d2 ~ ~]", "In bar 1"],
    ["[bb1 ~ ~ bb1 ~]", "[bb1 ~ bb1 ~ ~]", "In bar 2"],
    ["[c2 ~ ~ c2 ~]", "[c2 ~ c2 ~ ~]", "In bar 3"],
  ],
  "R2.L02": [
    ["[d4 ~ f4 ~ d4 ~ ~]", "[d4 ~ f4 ~ d4 ~ a4]", "extra strike"],
    ["[f4 ~ a4 ~ d4 ~ ~]", "[f4 ~ a4 ~ f4 ~ ~]", "new pitch"],
    ["[d4 ~ a4 ~ d4 ~ ~]", "[d4 ~ a4 ~ ~ d4 ~]", "new rhythm"],
    ["[a4 ~ a4 ~ f4 ~ ~]", "[a4 ~ a4 ~ f4 ~ d4]", "extra strike"],
    ["[bb3 ~ d4 ~ f4 ~ ~]", "[bb3 ~ d4 ~ ~ f4 ~]", "new rhythm"],
    ["[f4 ~ d4 ~ d4 ~ ~]", "[f4 ~ d4 ~ a3 ~ ~]", "new pitch"],
  ],
  "R2.L03": [
    ["[d5 ~ ~ f5 ~ ~]", "[d5 ~ f5 ~ a4 ~]", "three even strikes"],
    ["[a4 ~ f4 ~ d4 ~]", "[a4 ~ ~ d4 ~ ~]", "both big beats"],
    ["[e4 ~ g4 ~ e4 ~]", "[e4 ~ ~ g4 ~ ~]", "bar 3"],
    ["[bb4 ~ ~ f4 ~ ~]", "[bb4 ~ d5 ~ f4 ~]", "three even strikes"],
    ["[f4 ~ a4 ~ d5 ~]", "[f4 ~ ~ d5 ~ ~]", "both big beats"],
    ["[c4 ~ ~ e4 ~ ~]", "[c4 ~ g4 ~ e4 ~]", "three even strikes"],
  ],
};

async function hear(unit: string, take: number, from: string, to: string) {
  const band = puzzles.get(unit);
  const study = writingStudies.get(unit);
  const call = study?.lines[take];
  if (!band || !study || !call?.includes(from)) throw Error(`${unit} take ${take + 1}`);
  const reply = call.replace(from, to);
  const { code, bars, meter } = writingSong(band, study, call, { reply });
  const result = await evaluateForGrading(code, { meter, bars, lint: null, mode: "lesson" });
  if (!result.ok) throw Error(result.error.message);
  const { byTrack } = normalize(result, { meter });
  const player = soundingEvents(byTrack[call.split(":")[0] ?? ""] ?? []);
  const inCall = (n: NEvent) => R.toNum(n.onset) < band.bars;
  const a = player.filter(inCall);
  const b = player.filter((n) => !inCall(n)).map((n) => ({ ...n, onset: R.sub(n.onset, rat(band.bars)) }));
  const difference = replyDifference(a, b, study.detail, meter);
  if (!difference || difference.issue === "silent") throw Error(`No audible change in ${unit}`);
  expect(meterAnswer(unit, a, a)).toBeUndefined();
  expect(meterAnswer(unit, a, [])).toBeUndefined();
  const cue = meterAnswer(unit, a, b);
  if (cue) {
    expect(listenToAnswer(band, unit, a, b, band.bars, difference)).toBe(cue);
    expect(listenToAnswer(band, unit, a, b, band.bars + 1, difference)).toBeUndefined();
  }
  return cue;
}

for (const [unit, takes] of Object.entries(edits)) {
  test(`${unit} · the reply describes a change heard over the band in each take`, async () => {
    expect(takes).toHaveLength(writingStudies.get(unit)?.lines.length ?? 0);
    for (const [index, [from, to, cue]] of takes.entries())
      expect(await hear(unit, index, from, to), `take ${index + 1}`).toContain(cue);
  });
}

test("a held note in 6/8 is not a rest, even if a shorter version would leave a tick free", async () => {
  expect(
    await hear("U13.L04", 0, "[e4@3 ~ ~ g4] [a4@2 d5 c5@3]", "[e4@2 d5 ~ ~ g4] [a4@2 ~ c5@3]"),
  ).toBeUndefined();
});

test("the listening cue stays silent for unrelated edits", async () => {
  expect(await hear("R2.98i", 0, "[c4 ~ g4 ~ ~ ~ e4 ~ ~]", "[c4 c4 g4 ~ ~ ~ e4 ~ ~]")).toBeUndefined();
  expect(await hear("R2.L03", 0, "[d5 ~ ~ f5 ~ ~]", "[a4 ~ ~ d5 ~ ~]")).toBeUndefined();
  expect(await hear("R2.L02", 0, "[d4 ~ f4 ~ d4 ~ ~]", "[a4 ~ f4 ~ d4 ~ ~]")).toBeUndefined();
  expect(await hear("R2.L01", 0, "[d2 ~ ~ f2 ~]", "[c2 ~ f2 ~ ~]")).toBeUndefined();
});
