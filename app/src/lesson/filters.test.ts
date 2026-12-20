import { beforeAll, expect, test } from "bun:test";
import { type Exercise, stripMarkers } from "@oak/content-kit";
import { LessonDefSchema } from "@oak/content-kit/zod";
import { createRegistry, DEFAULT_PROFILE, generateTrial, trialAudio } from "@oak/drills";
import { gradeExercise, initRealm, lintOak } from "@oak/grader";
import lesson from "../../../content/advanced/A1/L02/lesson.ts";
import { families } from "../../../content/families.ts";
import { toolbox } from "../../../content/toolbox.ts";
import { lockedHints, studioLint } from "../studio/model.ts";
import { makeChecklist } from "./make-checklist.ts";
import { isMatchSound } from "./wave5.ts";

beforeAll(async () => {
  await initRealm({ toolbox: [], lockdown: false });
});
const exercise = (id: string) => lesson.steps.find((s) => s.id === id)?.exercise;
const make = exercise("S8");
function grade(ex: Exercise, code: string) {
  return gradeExercise({
    exercise: ex,
    response: { code },
    ctx: {
      exerciseGlobalId: "qa/filters",
      mode: "lesson",
      key: lesson.key,
      meter: "4/4",
      bpm: 101,
      params: {},
      attemptNo: 1,
      firstAttempt: true,
      rung: 0,
      tutorHints: 0,
      extraReplays: 0,
      lint: { profile: "graded", unlocked: new Set(), allowPreview: false, meter: "4/4", key: null },
    },
  });
}
async function score(bass: string, riff: string) {
  if (make?.kind !== "code-make") throw new Error("Missing filter brief");
  const code = [
    "setcpm(101/4)",
    'drums: s("cp ~")',
    `bass: note("a1 b1").s("sawtooth")${bass}`,
    `mel: note("f4 a4 e4").s("square")${riff}`,
  ].join("\n");
  const result = await grade(make, code);
  const list = makeChecklist(make, result);
  return {
    status: result.status,
    bass: list.optional.find((r) => r.id === "bass-low-pass")?.ok,
    resonance: list.optional.find((r) => r.id === "resonance")?.ok,
  };
}

test("only audible match tasks offer a target, while resonance is an exploration", () => {
  expect(LessonDefSchema.safeParse(lesson).success).toBe(true);
  expect(["S4", "S5", "S6"].map((id) => isMatchSound(exercise(id)))).toEqual([true, false, true]);
});

test("Studio groups filter aliases by tool and identifies the same lesson and lines as the canonical name", () => {
  const code =
    'setcpm(101/4)\n\nbass: note("a2").s("square").ctf(640).lpe(2)\nmel: note("d4").s("square").lp(410).lpdecay(.25)';
  const result = lintOak(code, studioLint(new Set(), "4/4", null), toolbox);
  const titles = new Map([
    ["C1", "First Loop"],
    ["A1.L02", "Filters"],
  ]);
  const filters = lockedHints(result, toolbox, titles).filter(
    (h) => h.id === "tb.lpf" || h.id === "tb.lpenv",
  );
  expect(result.ok).toBe(true);
  expect(filters).toEqual([
    expect.objectContaining({ id: "tb.lpf", atTitle: "“First Loop” or “Filters”", lines: [3, 4] }),
    expect.objectContaining({ id: "tb.lpenv", atTitle: "“Filters”", lines: [3, 4] }),
  ]);
});

async function modify(step: string, edit: (code: string) => string) {
  const ex = exercise(step);
  if (ex?.kind !== "code-modify") throw new Error("Missing filter match");
  return grade(ex, edit(stripMarkers(ex.code.starter).code));
}

test("close sound matches pass, while a second cutoff cannot silence the sweep", async () => {
  const pluck = (tail: string) =>
    modify("S6", (s) => s.replace(".lpf(300)", `.lpf(300).lpenv(3.6).lpd(.17)${tail}`));
  expect((await modify("S4", (s) => s.replace("4000", "355"))).status).toBe("pass");
  expect((await modify("S5", (s) => s.replace("800", "1280").replace("lpq(0)", "lpq(14)"))).status).toBe(
    "pass",
  );
  expect((await pluck("")).status).toBe("pass");
  expect((await pluck(".lpf(20000)")).status).toBe("fail");
});

test("the bass match cannot replace the given wave inside its edit region", async () => {
  expect((await modify("S4", (s) => s.replace("lpf(4000)", 'lpf(355).s("sine")'))).status).toBe("fail");
});

test("arithmetic, reversed envelope calls and long-form controls keep their musical meaning", async () => {
  expect((await modify("S4", (s) => s.replace("4000", "125 * 3"))).status).toBe("pass");
  expect((await modify("S5", (s) => s.replace("lpq(0)", "lpq(28 / 2)"))).status).toBe("pass");
  expect((await modify("S5", (s) => s.replace("lpq(0)", 'lpq(14).s("sine")'))).status).toBe("fail");
  for (const tail of [".lpd(.17).lpenv(3.6)", ".lpdecay(.17).lpe(3.6)", ".lpenv(3.6)"])
    expect((await modify("S6", (s) => s.replace(".lpf(300)", `.lpf(300)${tail}`))).status).toBe("pass");
});

test("in either filter direction bar two of the played trial determines the response", () => {
  const family = "fam.snd.params";
  const def = createRegistry(families, []).family(family);
  const seen = new Set<string>();
  for (let seed = 100; seed < 116; seed++) {
    const trial = generateTrial(
      def,
      { index: 0, family, level: 1, category: "cutoff", seed },
      DEFAULT_PROFILE,
      ["cutoff"],
    );
    const events = trialAudio(trial).stimulus.events;
    const second = events.find((e) => e.at >= 1 / trial.cps - 1e-6);
    const start = Number(events[0]?.value.cutoff);
    const end = Number(second?.value.cutoff);
    expect(Number.isFinite(start) && Number.isFinite(end) && end !== start).toBe(true);
    const change = end > start ? "brighter" : "darker";
    expect(trial.expected).toEqual({ choice: [change] });
    seen.add(change);
  }
  expect(seen.size).toBe(2);
});

test("the riff may carry the whole sweep and the optional bass and resonance checks are independent", async () => {
  const moving = ".lpf(510).lpenv(-2)";
  expect(await score("", moving)).toEqual({ status: "pass", bass: false, resonance: false });
  expect(await score(`${moving}.lpq(12)`, "")).toEqual({ status: "pass", bass: true, resonance: true });
  expect(await score(".lpf(650).lpq(0)", moving)).toEqual({ status: "pass", bass: true, resonance: false });
  expect(await score(".lpq(16)", moving)).toEqual({ status: "pass", bass: false, resonance: false });
});
test("no credit for a split filter, a muted line or an envelope with no movement", async () => {
  for (const riff of [
    ".lpenv(3)",
    ".lpf(640).lpenv(3).gain(0)",
    ".lpf(640).lpenv(0)",
    ".lpf(0).lpenv(3)",
    ".lpf(22000).lpenv(3)",
  ])
    expect((await score(".lpf(710)", riff)).status).toBe("fail");
});
