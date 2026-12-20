import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { evaluate, grade } from "../../../validate/harness.ts";
import lesson from "./lesson.ts";

const make = lesson.steps.find((step) => step.id === "S5")?.exercise;
if (make?.kind !== "code-make") throw new Error("Missing arpeggio Make");
const check = (first: string, pattern: string, second = "[4,6,8]") => {
  const code = `setcpm(94/4)\n\nchords: n("<${first} ${second} [5,7,9] [3,5,7]>").arp("${pattern}").scale("C3:major").s("piano")`;
  return grade(make, { name: "own rhythm", response: { code }, expect: "pass" }, lesson, lesson.id);
};
test("the opening is a shared demonstration and the Make explains how the two rhythms line up", () => {
  const prose = readFileSync(new URL("./lesson.mdx", import.meta.url), "utf8");
  expect(prose).not.toContain("Your loop from Stacking Thirds");
  expect(prose).toContain("example from Stacking Thirds");
  expect(prose).toContain("doesn’t restart");
  expect(JSON.stringify(make.hints)).toContain("short");
});
test("an arpeggio position in a rest stays silent, two in the short stack sound", async () => {
  const line = (pattern: string) =>
    `setcpm(92/4)\n\nchords: n("~ [0,2,4] ~ ~").arp("${pattern}").scale("C3:major").s("piano")`;
  const notes = async (pattern: string) =>
    (await evaluate(line(pattern), 1)).events.map((e) => [e.onset, e.midi]);
  expect(await notes("0 1")).toEqual([]);
  expect(await notes("0 1 2 0")).toEqual([[0.25, 52]]);
  expect(await notes("~ [1 2] ~ ~")).toEqual([
    [0.25, 52],
    [0.375, 55],
  ]);
});
test("silent, single and repeated pitches receive distinct advice on the first affected bar", async () => {
  const examples = [
    { first: "[~ [0,2,4] ~ ~]", arp: "0 1", bar: 1, detail: "no note starts" },
    { first: "[0,2,4]", second: "[~ ~ [4,6,8] ~]", arp: "0 1 2 0", bar: 2, detail: "only one note starts" },
    { first: "[[0,2,4] ~ [0,2,4] ~]", arp: "0 1 0 2", bar: 1, detail: "the same chord note" },
  ];
  for (const { first, second, arp, bar, detail } of examples) {
    const r = await check(first, arp, second);
    expect(r.passed).toBe(false);
    expect(r.score).toBe(0);
    const msg = r.messages?.[0]?.toLowerCase();
    expect(msg).toContain(`bar ${bar}`);
    expect(msg).toContain(detail);
    expect(msg).toContain("position");
  }
});
test("when every position falls on a rest, the cue survives both silent and accompanied checks", async () => {
  for (const other of ["", '\nmel: note("e4").s("piano")']) {
    const code = `setcpm(92/4)\n\nchords: n("~ [0,2,4] ~ ~").arp("0 1").scale("C3:major").s("piano")${other}`;
    const r = await grade(
      make,
      { name: "stacks in the gaps", response: { code }, expect: "fail" },
      lesson,
      lesson.id,
    );
    expect(r.passed).toBe(false);
    expect(r.messages?.[0]).toContain("if a stack is there when it starts");
  }
});
test("a short source rhythm and a longer opening stack both work, unbroken blocks still fail", async () => {
  for (const r of [
    await check("[~ [0,2,4] ~ ~]", "~ [1 2] ~ ~"),
    await check("[[0,2,4] _ ~ ~]", "2 0 ~ ~"),
    await check("[[0,2,4] ~ [0,2,4] ~]", "0 ~ 2 ~"),
  ]) {
    expect(r.passed).toBe(true);
    expect(r.score).toBe(1);
  }
  const stacked = await check("[0,2,4]", "[1,2]");
  expect(stacked.passed).toBe(false);
  expect(stacked.messages?.[0]).toContain("start together");
});
