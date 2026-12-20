import { afterAll, beforeAll, expect, test } from "bun:test";
import { gradeExercise, initRealm } from "@oak/grader";
import { checkpoint } from "../../../content/core/U03/CP/checkpoint.ts";
import { toolbox } from "../../../content/toolbox.ts";
import { unlockedFor } from "../../../content/validate/harness.ts";

beforeAll(async () => {
  await initRealm({ toolbox: [...toolbox], lockdown: false });
});
afterAll(async () => {
  await initRealm({ toolbox: [], lockdown: false });
});
const cpId = "U03.CP";
const exercise = checkpoint.make;
const code = (parts: string) => `setcpm(96/4)\n\n${parts}`;

function grade(parts: string, allTools = false) {
  return gradeExercise({
    exercise,
    response: { code: code(parts) },
    ctx: {
      exerciseGlobalId: `${cpId}/${exercise.id}`,
      mode: "lesson",
      key: { tonic: "C", mode: "major" },
      meter: "4/4",
      bpm: 96,
      params: {},
      attemptNo: 1,
      firstAttempt: true,
      rung: 0,
      tutorHints: 0,
      extraReplays: 0,
      lint: {
        profile: "graded",
        unlocked: allTools ? new Set(toolbox.map((t) => t.id)) : unlockedFor(cpId),
        allowPreview: false,
        meter: "4/4",
        key: null,
      },
    },
  });
}

const line = (pattern: string, sound = "piano") => `mel: n("<${pattern}>").scale("C4:major").s("${sound}")`;
const tune = "[0 1 2 ~] [1 1 2 3] [4 3 4 5] [4 ~ ~ ~] [0 1 2 3] [4 5 6 7] [6 ~ 5 4]";
test("a new phrase can reach C in another octave, hold across the last bar or leave space", async () => {
  for (const phrase of [
    line(`${tune} [2 1 0 _]`),
    line(`${tune} [6 7 ~ ~]`, "triangle"),
    line("0 1 2 4 3 2 0@2"),
    line("0 ~ 2 4 5 ~ ~ -7"),
    'mel: note("<g4 e4 d4 a4 b4 f4 g4 c5>").s("piano")',
  ]) {
    const result = await grade(phrase);
    expect(result.status).toBe("pass");
    expect(result.rubric?.filter((r) => r.required).map((r) => r.ruleId)).toEqual(["home-on-1"]);
  }
});
for (const [problem, phrase] of Object.entries({
  alone: line("0"),
  oneBar: 'mel: note("f4 e4 d4 c4").s("piano")',
  fourTwice: line("1 2 4 0"),
  seven: line("0 2 4 6 4 2 0"),
  silence: line("0 2 4 5 6 4 0 ~"),
  noChange: line("0 ~ ~ 0 0 0 ~ 0"),
  backing: `${line("1 2 4 0")}\nbass: note("<a2 g2 c3 f2 g2 g2 f2 c3>")`,
  late: line(`${tune} 1 0`),
  wrong: line(`${tune} 4`),
  high: `${line(`${tune} 0`)}.speed(1.5)`,
  noPitch: line(`${tune} 0`, "pink"),
  silentLast: `${line(`${tune} 0`)}.gain("<1!7 0>")`,
})) {
  test(`an eight-bar melody must reach home in bar 8 on its own sounding line: ${problem}`, async () => {
    const result = await grade(phrase, true);
    expect(result.status).toBe("fail");
    expect(result.score).toBeLessThan(1);
  });
}
