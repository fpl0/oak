// Corrections pass (before the learner starts the course): the U02 findings of the outside review, each pinned on
// the SHIPPED step it was found in, graded as content CI and the app grade it. Each counterexample missed what the
// brief asks for and passed; it now fails with a line the learner can act on, and right answers written another
// way still pass. (The authored variants in each lesson.ts pin pass/fail; this file pins the words.)
import { beforeAll, describe, expect, setDefaultTimeout, test } from "bun:test";
import type { Exercise, GradeResult, LessonDef, SessionId } from "@oak/content-kit";
import { DEFAULT_PROFILE } from "@oak/drills";
import { gradeExercise, initRealm, renderFeedback } from "@oak/grader";
import { evalHeadless } from "@oak/grader/testing";
import { courseGraph } from "../../index.ts";
import { unlockedAt } from "../../lib/course.ts";
import { toolbox } from "../../toolbox.ts";
import L05 from "./L05/lesson.ts";
import L06 from "./L06/lesson.ts";
import L07 from "./L07/lesson.ts";

setDefaultTimeout(120_000);
beforeAll(async () => {
  await initRealm({ toolbox: [...toolbox], lockdown: false });
});

const exerciseOf = (lesson: LessonDef, step: string): Exercise => {
  const ex = lesson.steps.find((s) => s.id === step)?.exercise;
  if (!ex) throw new Error(`${lesson.id} ${step}: no exercise`);
  return ex as Exercise;
};
const grade = (
  lesson: LessonDef,
  step: string,
  code: string,
  profile?: typeof DEFAULT_PROFILE,
): Promise<GradeResult> => {
  const exercise = exerciseOf(lesson, step);
  return gradeExercise({
    exercise,
    response: { code },
    ctx: {
      exerciseGlobalId: `${lesson.id}/${exercise.id}`,
      mode: "lesson",
      ...(profile && { profile }),
      key: lesson.key,
      meter: lesson.meter,
      bpm: lesson.bpm,
      params: {},
      attemptNo: 1,
      firstAttempt: true,
      rung: 0,
      tutorHints: 0,
      extraReplays: 0,
      lint: {
        profile: "graded",
        unlocked: unlockedAt(courseGraph(), toolbox, lesson.id as SessionId),
        allowPreview: false,
        meter: lesson.meter,
        key: lesson.key,
      },
    },
  } as never);
};
/** What the learner reads for each unmet rule. */
const unmet = (r: GradeResult): string[] =>
  r.diagnostics.filter((d) => d.id === "rubric.unmet").map((d) => renderFeedback(d));

const T = (bpm: number) => `setcpm(${bpm}/4)\n\n`;

describe("U02.L05 S7: the copy really moves", () => {
  test("`.transpose(0)` fails", async () => {
    const r = await grade(L05, "S7", `${T(96)}mel: note("c4 e4 g4 e4").transpose(0).s("piano")`);
    expect(r.status).toBe("fail");
    expect(unmet(r).join("\n")).toContain(
      "the riff comes back at the same pitch: `.transpose(0)` moves nothing",
    );
  });
  test("right answers pass", async () => {
    const riff = `${T(96)}mel: note("c4 e4 g4 e4").s("piano")`;
    for (const code of [
      `${riff}\nvox: note("c4 e4 g4 e4").transpose(12).s("piano")`,
      `${riff}\nvox: note("c4 e4 g4 e4").transpose(-12).s("piano").gain(.6)`,
      `${T(96)}mel: note("<[60 64 67 64] ~>").s("piano")\nvox: note("<~ [60 64 67 64]>").transpose(7).s("piano")`,
    ])
      expect((await grade(L05, "S7", code)).status).toBe("pass");
  });
});

describe("U02.L06 S5: the octave line on a synth wave", () => {
  const mel = `${T(96)}mel: note("c4 e4 g4 e4").s("piano").gain(.5)`;
  test("the octave on the piano fails, and names the sound", async () => {
    const r = await grade(L06, "S5", `${mel}\nvox: note("c5 e5 g5 e5").s("piano").gain(.4)`);
    expect(r.status).toBe("fail");
    expect(unmet(r).join("\n")).toContain(
      "The octave line on a synth wave: `vox` plays piano, none of sine, triangle, square, sawtooth",
    );
  });
  test("right answers pass", async () => {
    for (const vox of [
      'note("c5 e5 g5 e5").s("triangle").gain(.4)',
      'note("c5 e5 g5 e5").s("sawtooth").gain(.5)',
      'note("c4 e4 g4 e4").transpose(12).s("square").gain(.4)',
    ])
      expect((await grade(L06, "S5", `${mel}\nvox: ${vox}`)).status).toBe("pass");
  });
});

describe("U02.L07 S5: tune one ending across a change of instrument", () => {
  const line = (bars: string, sound = "piano") => `${T(80)}mel: note("${bars}").s("${sound}")`;
  const pair = (ending: string) => `<[e4 d4 c4 ~] [e4 d4 ${ending} ~]>`;
  test("the echo returns on piano. The synth matches the first two pitches and ends a half step lower", async () => {
    const ex = exerciseOf(L07, "S5");
    if (ex.kind !== "code-modify") throw Error("Expected an editable echo");
    expect(ex.target).toMatchObject({ audible: true, showRoll: false, revealRollAfter: 2 });
    expect(ex.code.starter).not.toMatch(/d4|c4|b3/);
    const ref = ex.reference.solutions[0];
    if (!ref) throw Error("Missing echo");
    const { events } = await evalHeadless(ref, ex.reference.bars);
    expect(events.map((e) => [e.onset, e.midi, e.s])).toEqual([
      [0, 64, "piano"],
      [0.25, 62, "piano"],
      [0.5, 60, "piano"],
      [1, 64, "triangle"],
      [1.25, 62, "triangle"],
      [1.5, 59, "triangle"],
    ]);
  });
  test("a repeated bar and an overshoot are both located on the last note of the answer", async () => {
    for (const notes of ["e4 d4 c4 ~", pair("c4"), pair("a3")]) {
      const r = await grade(L07, "S5", line(notes));
      expect(r.status).toBe("fail");
      const miss = r.diagnostics.find((d) => d.id === "melody.wrong-degree");
      expect(miss?.where).toMatchObject({ bar: 2, beatLabel: "3" });
    }
    const octave = await grade(L07, "S5", line(pair("b4")));
    expect(octave.diagnostics.some((d) => d.id === "melody.octave")).toBe(true);
    const kick = await grade(L07, "S5", line(pair("b3"), "<piano bd>"));
    expect(unmet(kick).join(" ")).toContain("Bar 2");
  });
  test("beat four stays silent after both endings", async () => {
    for (const [notes, bar] of [
      ["<[e4 d4 c4@2] [e4 d4 b3 ~]>", 1],
      ["<[e4 d4 c4 ~] [e4 d4 b3 _]>", 2],
    ] as const) {
      const r = await grade(L07, "S5", line(notes));
      expect(r.status).toBe("fail");
      expect(unmet(r).join(" ")).toContain(`A rest after each phrase: bar ${bar}, beat 4 is not silent`);
    }
  });
  test("the pitches can be played on the same instrument and the articulation can change", async () => {
    for (const code of [
      line(pair("b3")),
      line(pair("[b3 ~]")),
      `${line(pair("b3"), "triangle")}.gain(.5)`,
      `${line("e4 d4 c4 ~ e4 d4 b3 ~")}.slow(2)`,
    ])
      expect((await grade(L07, "S5", code)).status).toBe("pass");
  });
});

describe("U02.L07 S6: a call and a full bar for the learner", () => {
  const mel = (notes: string) => `${T(80)}mel: note("<${notes}>").s("piano")`;
  test("the call must begin in bar 1 and leave all of bar 2 free", async () => {
    expect(unmet(await grade(L07, "S6", mel("~ [c4 d4]"))).join(" ")).toContain("in bar 1");
    expect(unmet(await grade(L07, "S6", mel("[d4 e4] [~ ~ ~ [~ e4]]"))).join(" ")).toContain("all of bar 2");
    expect((await grade(L07, "S6", mel("[~ d4 e4 ~] ~"))).status).toBe("pass");
  });
  test("feedback distinguishes a practice range from a measured one, even at the same pitches", async () => {
    const profile = { ...DEFAULT_PROFILE, quiet: true, rangeLow: 48, rangeHigh: 72 };
    const call = mel("[d4 d5 ~ ~] ~");
    for (const [extra, expected] of [
      [{ hasMeasuredRange: true }, "your saved range"],
      [{ hasMeasuredRange: false }, "the default practice range"],
      [{}, "the practice range"],
    ] as const) {
      const r = await grade(L07, "S6", call, { ...profile, ...extra });
      expect(unmet(r).join(" ")).toContain(`D5 in bar 1 is outside ${expected}. Try a note from C3 to C5`);
    }
    expect((await grade(L07, "S6", call, { ...profile, hasMeasuredRange: true, rangeHigh: 74 })).status).toBe(
      "pass",
    );
  });
});
