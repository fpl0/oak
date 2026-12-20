import { afterAll, beforeAll, expect, test } from "bun:test";
import { CheckpointSubmitSchema } from "@oak/api";
import { gradeExercise, initRealm } from "@oak/grader";
import { checkpoint } from "../../../content/core/U02/CP/checkpoint.ts";
import { toolbox } from "../../../content/toolbox.ts";
import { unlockedFor } from "../../../content/validate/harness.ts";
import { realCourse } from "../testing/course.ts";
import { harness } from "../testing/harness.ts";

beforeAll(async () => {
  await initRealm({ toolbox: [...toolbox], lockdown: false });
});
afterAll(async () => {
  await initRealm({ toolbox: [], lockdown: false });
});
const cpId = "U02.CP";
const exercise = checkpoint.make;
const phrase = "<[g4 a4 b4] [f4 d4 a4]>";
const line = (notes = phrase, sound = "piano") => `mel: note("${notes}").s("${sound}")`;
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

test("pitch checkpoint leaves genuine melody sounds, spelling and rhythm choices open", async () => {
  for (const parts of [
    line(),
    line(phrase, "plainkeys"),
    line(phrase, "sine"),
    line(phrase, "plainlead"),
    line(phrase, "gm_piano"),
    `${line()}.transpose(2)`,
    `${line("g4 a4 b4 f4 d4")}.clip("<1 .5>")`,
    'melody: note("<[d4 c#4 d5] [a4 b4 c#4]>")',
    line("<[g4 a4 b4 f4 d4] [g4 a4 b4 f4 d4 ~]>"),
    line("<[g4 a4] [b4 f4] d4>"),
    line("<[g4 b4] a4 d4 f4>"),
    line("<[g4 b4] a4 d4 g4 f4>"),
  ])
    expect((await grade(parts)).status).toBe("pass");
});
for (const [what, parts] of Object.entries({
  automaticRepeat: line("g4 a4 b4 f4 d4"),
  identicalBars: line("<[g4 a4 b4 f4 d4] [g4 a4 b4 f4 d4]>"),
  timbreOnly: line("g4 a4 b4 f4 d4", "<piano plainkeys>"),
  otherTrackChanges: `${line("g4 a4 b4 f4 d4")}\ndrums: s("<bd sd>")`,
  midi: line("<[61 70 69] [67 65]>"),
  split: `${line("<[g4 a4] [b4 a4]>")}\nvox: note("<d4 f4>").s("piano")`,
  muted: `${line()}.gain(0)`,
  onlySomeAudible: `${line()}.gain("1 0 1")`,
  zeroLength: `${line()}.clip(0)`,
  drums: line(phrase, "hh"),
  partlyPercussive: line(phrase, "piano sd piano"),
  noise: line(phrase, "white"),
  texture: line(phrase, "vinyl"),
  missing: line(phrase, "pinao"),
  brush: line(phrase, "brush"),
  degrees: 'mel: n("<[1 3 4] [0 5]>").scale("C4:major").s("piano")',
})) {
  test(`one written melody needs five pitched notes over multiple bars (${what})`, async () => {
    // Later unlocks must not turn a noise bed or a scale exercise into note-name evidence.
    const result = await grade(parts, true);
    expect(result.status).toBe("fail");
    expect(result.score).toBeLessThan(1);
  });
}
test("a near miss keeps its partial pitch credit", async () => {
  const result = await grade(line("<[g4 a4 b4] [d4 g4 b4]>"));
  expect(result.status).toBe("fail");
  expect(result.score).toBeCloseTo(0.8);
});
test("one Make, one saved pitch record, even on a second submission", async () => {
  const result = await grade(line(phrase, "plainkeys"));
  expect(result.status).toBe("pass");
  expect(result.rubric?.filter((r) => r.required).map((r) => r.ruleId)).toEqual(["five-notes"]);
  const h = await harness({ content: await realCourse() });
  try {
    const { services, repos } = h.server.deps;
    const items = services.gates.composeCheckpoint(cpId, 1);
    const target = items.find((i) => i.source.kind === "make");
    if (!target) throw new Error("Missing pitch Make");
    repos.checkpoints.start(cpId, 1, h.clock.now().toISOString(), items);
    const body = CheckpointSubmitSchema.parse({
      sessionId: null,
      attemptNo: 1,
      makeSketchId: null,
      acceptSoftPass: false,
      items: items.map(({ idx }) =>
        idx === target.idx
          ? {
              idx,
              skipped: false,
              response: { code: code(line(phrase, "plainkeys")) },
              result,
              score: result.score,
            }
          : { idx, skipped: true, response: { code: "" }, result: null, score: 0 },
      ),
    });
    services.course.checkpointSubmit(cpId, body);
    expect(() => services.course.checkpointSubmit(cpId, body)).toThrow(/already submitted/);
    const evidence = repos.mastery.evidenceOf("P02");
    expect(evidence).toHaveLength(1);
    expect(evidence[0]).toMatchObject({ score: 1, weight: 2, sourceKind: "checkpoint" });
  } finally {
    await h.close();
  }
});
