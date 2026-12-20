import { beforeAll, expect, test } from "bun:test";
import type { Exercise } from "@oak/content-kit";
import { LessonDefSchema } from "@oak/content-kit/zod";
import { gradeExercise, initRealm } from "@oak/grader";
import lesson from "../../../content/advanced/A1/L04/lesson.ts";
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
      exerciseGlobalId: "qa/space",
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
async function modify(id: string, ...edits: string[]) {
  const ex = exercise(id);
  if (ex?.kind !== "code-modify") throw new Error("Missing match");
  let i = 0;
  const code = ex.code.starter.replace(/⟪[^⟫]*⟫/g, () => edits[i++] ?? "");
  return grade(ex, code);
}
async function make(...parts: string[]) {
  const ex = exercise("S7");
  if (ex?.kind !== "code-make") throw new Error("Missing space brief");
  const r = await grade(ex, ["setcpm(101/4)", ...parts].join("\n"));
  const list = makeChecklist(ex, r);
  return {
    status: r.status,
    echo: list.optional.find((o) => o.id === "echoes")?.ok,
    own: list.optional.find((o) => o.id === "own-orbit")?.ok,
    detail: list.required[0]?.detail,
  };
}
const lead = 'line: note("a3 e4 a4 ~").s("square")';
const kit = 'kit: s("bd ~ rim ~")';
const wet = `${lead}.room(.33).roomsize(4)`;
test("nearby echoes keep the settings verdict and the rest of the line intact", async () => {
  expect(LessonDefSchema.safeParse(lesson).success).toBe(true);
  for (const time of [".31", "31/100", '".31"']) {
    const result = await modify("S4", time, ".35");
    expect(result.status).toBe("pass");
    expect(result.messages.map((m) => m.text)).toContain(
      "Your settings are close enough to match the target.",
    );
  }
  expect((await modify("S4", ".31", "0")).status).toBe("fail");
  expect((await modify("S4", '"<.31 .31 .74>"', ".35")).status).toBe("fail");
  expect((await modify("S4", ".31", '"<.35 .35 0>"')).status).toBe("fail");
  const missing = await modify("S4", '"<.31 .31 ~>"', ".35");
  expect(missing.status).toBe("fail");
  expect(missing.messages.map((m) => m.text).join(" ")).toContain("A rest in a sound setting");
  for (const edit of [".delay(0)", '.s("triangle")', ".gain(0)", ".slow(1)"]) {
    const r = await modify("S4", `.31)${edit}.delaytime(.31`, ".35");
    expect(r.status, edit).toBe("fail");
    expect(r.diagnostics.map((d) => d.id)).toContain("code.edit-outside");
  }
});
test("orbit assignment cannot mute, change or remove the room or replace the riff", async () => {
  for (const append of [".gain(0)", ".room(0)", ".roomsize(1)", '.s("bd")', ".slow(2)"]) {
    const r = await modify("S5", `.orbit(6)${append}`);
    expect(r.status, append).toBe("fail");
    expect(r.diagnostics.map((d) => d.id)).toContain("code.edit-outside");
  }
});
test("the two actual orbit numbers matter, including arithmetic and the shipped short name", async () => {
  for (const [a, b] of [
    ['.orbit("4")', ""],
    ['.orbit("5*8")', ""],
    [".orbit(4+3)", ""],
    [".orbit(1)", ".orbit(6)"],
    [".o(7)", ".o(3)"],
    [".orbit(3)", ".orbit(7)"],
  ] as const) {
    expect((await modify("S5", a, b)).status, a + b).toBe("pass");
  }
  for (const [a, b] of [
    [".orbit(6)", ".orbit(6)"],
    [".orbit(6).orbit(1)", ""],
    [".orbit(6)", ".orbit(11)"],
    [".orbit(6).orbit(0)", ""],
    [".orbit(6)", ".orbit(4.5)"],
    ['.orbit(6).orbit("<6 6 1>")', ""],
    ['.orbit("<4 4 ~>")', ""],
    ['.orbit("~ 5 ~ ~")', ""],
  ] as const) {
    expect((await modify("S5", a, b)).status, a + b).toBe("fail");
  }
});
test("the Make accepts audible room and echo timings, including alternatives", async () => {
  for (const fx of [".room(.42).roomsize(3)", ".room(.42).sz(4)", ".room(.42).rsize(4)"])
    expect((await make(lead + fx)).status, fx).toBe("pass");
  for (const fx of [
    ".delay(.24).delaytime(.27)",
    ".delay(.21).delayt(45/101)",
    ".delay(.2).dt(.42).dfb(.55)",
    '.delay(".2:.4:.25")',
    ".delay([.24,.31,.52])",
    ".delay(.3).delaysync(.125)",
  ])
    expect(await make(lead + fx), fx).toMatchObject({ status: "pass", echo: true });
});
test("a zero-feedback echo and silent sends cannot meet the brief", async () => {
  for (const fx of [
    ".delay(.33).delaytime(.27).delayfeedback(0)",
    ".delay(0).delaytime(.2)",
    ".delay(.4).delaytime(0)",
    ".room(0).roomsize(4)",
    ".room(.000001).roomsize(6)",
    ".delay(.000001).delaytime(.3)",
    ".room(.3).roomsize(6).gain(0)",
  ])
    expect((await make(lead + fx, kit)).status, fx).toBe("fail");
});
test("optional rows require a working echo and one truly isolated part", async () => {
  for (const tail of [
    ".delay(0)",
    ".delay(.4).delaytime(0)",
    ".delay(.35).delayfeedback(0)",
    ".delay(.3).gain(0)",
  ])
    expect((await make(wet, kit + tail)).echo, tail).toBe(false);
  expect((await make(wet, `${kit}.delay(.3)`)).echo).toBe(true);
  for (const [a, b] of [
    [wet, `${kit}.orbit(1)`],
    [`${wet}.orbit(4)`, `${kit}.orbit(4)`],
    [wet, `${kit}.orbit(6).gain(0)`],
  ] as const)
    expect((await make(a, b)).own).toBe(false);
  expect((await make(wet, `${kit}.orbit(4)`)).own).toBe(true);
  expect((await make(`${wet}.orbit(7)`, kit)).own).toBe(true);
});
