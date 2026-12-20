import { expect, test } from "bun:test";
import lesson from "../core/U01/L04/lesson.ts";
import { grade } from "./harness.ts";

const brief = lesson.steps.find((step) => step.id === "S8")?.exercise;
if (brief?.kind !== "code-make") throw new Error("Missing eighth-note Make");
const make = brief;

async function check(expectation: "pass" | "fail", ...parts: string[]) {
  const result = await grade(
    make,
    {
      name: "eighth-note groove",
      response: { code: ["setcpm(106/4)", ...parts].join("\n") },
      expect: expectation,
    },
    lesson,
    lesson.id,
  );
  const want = expectation === "pass";
  expect(result.rubric?.find((row) => row.ruleId === "brackets")?.ok).toBe(want);
  expect(result.passed).toBe(want);
  return result.rubric?.filter((row) => row.ok).map((row) => row.ruleId);
}

test("a single word in brackets cannot claim an existing half-beat hit", async () => {
  for (const word of ["[bd]", "[[bd]]", "[bd*1]", "[bd ~]"]) {
    await check("fail", `thump: s("bd ${word} sd ~ bd ~ sd ~")`);
  }
  await check("fail", 'shimmer: s("[hh]*8")');
});

test("the hit on the second half must sound from the group itself", async () => {
  for (const group of ["[hh ~]", "[hh hh hh]", "[~ ~]"]) {
    await check("fail", 'thump: s("bd*8")', `shimmer: s("${group} ~ ~ ~")`);
  }
  await check("fail", 'thump: s("bd*8")', 'shimmer: s("[hh hh]*4").gain(0)');
});

test("a rest then a hit, paired drums and repetitions can each meet the brief alone", async () => {
  for (const line of ["[~ bd] ~ ~ ~", "hh hh [hh oh] ~", "[hh hh]*4", "[bd*2] ~ ~ ~"]) {
    expect(await check("pass", `pulse: s("${line}")`)).toEqual(["brackets"]);
  }
});

test("optional marks follow the drum sounds with any choice or ordering of line names", async () => {
  for (const [low, high] of [
    ["kick", "snare"],
    ["thump", "crackle"],
  ]) {
    const parts = [`${low}: s("bd [~ bd] ~ ~")`, `${high}: s("~ sd ~ sd")`];
    for (const order of [parts, [...parts].reverse()]) {
      expect(await check("pass", ...order)).toEqual(["brackets", "backbeat", "kick-on-an-and"]);
    }
  }
});
