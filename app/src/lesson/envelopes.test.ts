import { beforeAll, expect, test } from "bun:test";
import { type Exercise, stripMarkers } from "@oak/content-kit";
import { LessonDefSchema } from "@oak/content-kit/zod";
import { gradeExercise, initRealm, renderFeedback } from "@oak/grader";
import lesson from "../../../content/advanced/A1/L03/lesson.ts";
import { toolbox } from "../../../content/toolbox.ts";
import { makeChecklist } from "./make-checklist.ts";

beforeAll(async () => {
  await initRealm({ toolbox: [...toolbox], lockdown: false });
});
const exercise = (id: string) => lesson.steps.find((s) => s.id === id)?.exercise;
function grade(ex: Exercise, code: string) {
  return gradeExercise({
    exercise: ex,
    response: { code },
    ctx: {
      exerciseGlobalId: "qa/envelopes",
      mode: "lesson",
      key: lesson.key,
      meter: "4/4",
      bpm: 100,
      params: {},
      attemptNo: 1,
      firstAttempt: true,
      rung: 0,
      tutorHints: 0,
      extraReplays: 0,
      lint: {
        profile: "graded",
        unlocked: new Set(toolbox.map((t) => t.id)),
        allowPreview: false,
        meter: "4/4",
        key: null,
      },
    },
  });
}
async function modify(id: string, controls: string) {
  const ex = exercise(id);
  if (ex?.kind !== "code-modify") throw new Error("Missing envelope match");
  const { code, editable } = stripMarkers(ex.code.starter);
  const box = editable?.[0];
  if (!box) throw new Error("Missing editable envelope");
  return grade(ex, code.slice(0, box.from) + controls + code.slice(box.to));
}

test("envelope matches accept nearby settings, shorthands and equivalent arithmetic", async () => {
  expect(LessonDefSchema.safeParse(lesson).success).toBe(true);
  for (const [step, edits] of [
    [
      "S4",
      [".decay(.18)", ".sus(.03).dec(1/6)", ".ds(.17)", '.adsr("0:.22:0:0")', ".decay(.18).release(1.7)"],
    ],
    ["S5", [".release(.84).attack(.34)", ".att(1/3).rel(.75)", '.ar(".28:.96")', ".adsr([.31, .06, 1, .7])"]],
  ] as const) {
    for (const edit of edits) {
      const r = await modify(step, edit);
      expect(r.status, edit).toBe("pass");
      expect(r.score).toBe(1);
      expect(r.messages.map((m) => m.text)).toContain("Your settings are close enough to match the target.");
      expect(r.diagnostics.map((d) => renderFeedback(d))).not.toContain("Exactly right.");
    }
  }
});

test("exact arithmetic on a synthetic sound target still earns exact feedback", async () => {
  const ex = exercise("S5");
  if (ex?.kind !== "code-modify") throw new Error("Missing match");
  const set = (controls: string) => ex.code.starter.replace("⟪⟫", controls);
  const ref = { solutions: [set(".attack(.46).release(.92)")], bars: 2 };
  const result = await grade({ ...ex, reference: ref }, set(".rel(.46 * 2).att(46/100)"));
  expect(result.status).toBe("pass");
  expect(result.messages.map((m) => m.text)).toContain("Exactly right.");
});

test("a matching pair of values cannot hide a different sound or a contradictory envelope", async () => {
  for (const [step, base, extra] of [
    ["S4", ".decay(.18)", [".attack(1)", ".sustain(.09).release(2)", ".sustain(.9)"]],
    ["S5", ".release(.84).attack(.34)", [".decay(.03)", ".sustain(0)", ".release(.07)"]],
  ] as const) {
    for (const edit of ['.s("sine")', ".gain(.04)", ".lpf(50)", ".slow(2)"]) {
      const result = await modify(step, base + edit);
      expect(result.status, edit).toBe("fail");
      expect(result.diagnostics.map((d) => d.id)).toContain("code.edit-outside");
    }
    for (const edit of extra) expect((await modify(step, base + edit)).status, edit).toBe("fail");
  }
});

async function make(...parts: string[]) {
  const ex = exercise("S7");
  if (ex?.kind !== "code-make") throw new Error("Missing envelope brief");
  const result = await grade(ex, ["setcpm(101/4)", ...parts].join("\n"));
  const list = makeChecklist(ex, result);
  return {
    status: result.status,
    contrast: list.optional.find((r) => r.id === "two-shapes")?.ok,
    filter: list.optional.find((r) => r.id === "filter-envelope-too")?.ok,
    kick: list.optional.find((r) => r.id === "a-synth-kick")?.ok,
  };
}
const bass = 'low: note("a1 ~ e2 ~").s("sawtooth")';
const lead = 'sky: note("d4 e4 a4 f4").s("square")';
test("one audible shape meets the brief and a different shape on a second part earns the contrast", async () => {
  const first = `${bass}.decay(.16).sustain(0)`;
  expect(await make(first)).toMatchObject({ status: "pass", contrast: false });
  expect((await make(first, lead)).contrast).toBe(false);
  expect((await make(first, `${lead}.ds(.16)`)).contrast).toBe(false);
  expect((await make(first, `${lead}.decay(.16)`)).contrast).toBe(false);
  expect((await make(first, `${lead}.ds(.16).release(.7)`)).contrast).toBe(false);
  expect((await make(`${bass}.att(.32)`, `${lead}.adsr([.32, .2, 1, .01])`)).contrast).toBe(false);
  expect((await make(first, `${lead}.release(.7).gain(0)`)).contrast).toBe(false);
  expect((await make(first, `${lead}.att(.2)`)).contrast).toBe(true);
  expect((await make(`${bass}.ds(.12)`, `${lead}.ds(.35)`)).contrast).toBe(true);
});
test("the dedicated synth kick honors decay but ignores ordinary attack and release", async () => {
  const drum = 'drums: s("sbd ~ ~ ~")';
  for (const suffix of [".attack(.3)", ".release(.5)", ".decay(.5)", ".sustain(0)"])
    expect((await make(drum + suffix, bass)).status, suffix).toBe("fail");
  expect(await make(`${drum}.decay(.13)`, bass)).toMatchObject({ status: "pass", kick: true });
  expect((await make(`${lead}.attack(.1).gain(0)`, bass)).status).toBe("fail");
});
test("an optional pitch or filter envelope needs a moving control on an audible part", async () => {
  const first = `${bass}.attack(.2)`;
  expect(await make(first, `${lead}.lpenv(4).penv(0)`)).toMatchObject({ filter: false, kick: false });
  expect(await make(first, `${lead}.lpf(600).lpenv(0).pdecay(.1)`)).toMatchObject({
    filter: false,
    kick: false,
  });
  expect(await make(first, `${lead}.lpf(500).lpe(-2).penv(7)`)).toMatchObject({ filter: true, kick: true });
  expect(await make(first, `${lead}.lpf(500).lpe(2).penv(7).gain(0)`)).toMatchObject({
    filter: false,
    kick: false,
  });
});
