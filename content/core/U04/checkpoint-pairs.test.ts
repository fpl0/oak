import { expect, test } from "bun:test";
import type { Exercise, LessonDef, SessionId } from "@oak/content-kit";
import { CheckpointDefSchema } from "@oak/content-kit/zod";
import { grade } from "../../validate/harness.ts";
import checkpoint from "./CP/checkpoint.ts";

const ctx = {
  id: "U04.CP",
  key: { tonic: "C", mode: "major" },
  meter: "4/4",
  bpm: 96,
} as unknown as LessonDef;
const run = (ex: Exercise, lines: string) =>
  grade(
    ex,
    { name: "independent", response: { code: `setcpm(96/4)\n\n${lines}` }, expect: "pass" },
    ctx,
    ctx.id as SessionId,
  );
const make = checkpoint.make;
const task = checkpoint.authored.find((e) => e.id === "thirds-together");
const mel = (notes: string) => `mel: note("${notes}").s("piano")`;
const duo = (s: string) => `mel: n("${s}").scale("C4:major").s("piano")`;
const paired = "<[[1,3] [5,3] [2,0] ~] [[2,4] [0,2] [2,4] [3,5]]>";
const groups = "<[1 3 0 ~] [2 0 2 3]>,<[3 5 2 ~] [4 2 4 5]>";
if (task?.kind !== "code-modify" || !make) throw new Error("Missing checkpoint tools");
const qa = { ...task, reference: { ...task.reference, solutions: [`setcpm(96/4)\n\n${duo(paired)}`] } };
const signal = mel("[a3,c4] [e4,g4] ~ [d4,f4]");
const misses = [
  mel("c4,~"),
  mel("c4,c4"),
  mel("[c4,~] [~ e4]"),
  'kit: s("bd,hh")',
  `${mel("d4 e4")}\nkit: s("bd,hh")`,
  `${mel("c4,~")}\nvox: note("e4").s("piano")`,
  mel("c4,e4,g4"),
  `${signal}.clip(0)`,
  mel("c4,e4").replace("piano", "sd"),
];

test("the duet Make needs two distinct, pitched attacks in one mini stack", async () => {
  for (const lines of misses) {
    const result = await run(make, lines);
    expect(result.passed, lines).toBe(false);
    expect(result.rubric?.find((row) => row.ruleId === "together")?.ok, lines).toBe(false);
  }
});
test("stacked groups, changing pairs and further music are all legitimate", async () => {
  for (const lines of [
    signal,
    duo(groups),
    duo(paired),
    mel("[a3 b3],[c4 d4]"),
    `${mel("[c4,d4] ~ g4")}\nbeat: s("bd hh")`,
    `${signal}.transpose("3M")`,
  ]) {
    const result = await run(make, lines);
    expect(result.passed, lines).toBe(true);
  }
  const shaped = await run(make, `${signal}.transpose("3M")`);
  expect(shaped.rubric?.filter((r) => r.ok)).toHaveLength(3);
});
test("the comma must come from the pitch pattern, not a second part or unrelated setting", async () => {
  for (const lines of [
    `${mel("c4 e4")}\nvox: note("e4 g4").s("piano")\ndrums: s("bd,hh")`,
    `${mel("c4,~")}\nvox: note("~ ,e4").s("piano")`,
    `${mel("c4 e4")}.gain(".4,.5")`,
  ]) {
    expect((await run(make, lines)).passed, lines).toBe(false);
  }
});
test("the optional count follows the pattern even if the learner changes or omits its label", async () => {
  for (const code of [signal.replace("mel:", ""), signal.replace("mel:", "chords:"), duo(groups)]) {
    const result = await run(make, code);
    expect(result.rubric?.find((row) => row.ruleId === "five-notes")?.ok, code).toBe(true);
  }
  const unrelated = await run(make, `${mel("g3,b3")}\nvox: note("a3 c4 d4 e4 f4").s("piano")`);
  expect(unrelated.rubric?.find((row) => row.ruleId === "five-notes")?.ok).toBe(false);
});
test("the correction distinguishes a doubled pitch from a stack of three pitches", async () => {
  const unison = await run(make, mel("c4,c4"));
  expect(unison.messages?.join("\n")).toMatch(/same pitch/i);
  const three = await run(make, mel("[c4,d4,e4]"));
  expect(three.messages?.join("\n")).toMatch(/just two/i);
});
test("the authored thirds check accepts right-sounding pairs in either order and whole-group stacks", async () => {
  for (const notes of [paired, groups, paired.replace("[1,3]", "[3,1]")]) {
    expect((await run(qa, duo(notes))).passed, notes).toBe(true);
  }
});
test("the authored check hears extra, shortened and clipped notes and keeps rests", async () => {
  for (const code of [
    duo(paired.replace("[1,3]", "[[1,3] 5]")),
    duo(paired.replace("[1,3]", "[[1,3] ~]")),
    duo(paired.replace("~", "7")),
    `${duo(paired)}.clip(0)`,
    duo(paired.replace("[1,3]", "[1,3,5]")),
    duo(paired).replace("piano", "sd"),
  ]) {
    expect((await run(qa, code)).passed, code).toBe(false);
  }
});
test("the two checkpoint changes survive decoding", () => {
  const parsed = CheckpointDefSchema.parse(checkpoint);
  expect(parsed.make?.rubric).toEqual(make.rubric);
  expect(parsed.authored.find((e) => e.id === task.id)).toEqual(task);
});
