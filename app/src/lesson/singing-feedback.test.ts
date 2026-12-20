import { expect, test } from "bun:test";
import type { SingEx } from "@oak/api";
import { gradeExercise, renderFeedback } from "@oak/grader";
import { gradeSung, type SungResult } from "@oak/pitch";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { frames, PROFILE, SING_TOL } from "../../../packages/pitch/src/fixtures.test-data.ts";
import { StepFeedback } from "./check.tsx";
import { renderer } from "./feedback.ts";
import { type StepHost, StepHostContext } from "./frame.tsx";

const ex: SingEx = {
  id: "qa",
  kind: "sing",
  prompt: "Copy a sound.",
  role: "practice",
  version: 1,
  skills: [],
  tests: [],
  hints: null,
  mode: "pitch",
  target: { from: "stimulus" },
  cue: { context: "none", click: false, countInBars: 0, replays: -1 },
  stimulus: { src: "code", code: 'note("f4")', bars: 1, showCode: false },
  showTrace: "live",
  fallback: "skip",
  tol: { ...SING_TOL, octave: "global", cents: 70 },
};

function measure(midi: number | null) {
  return gradeSung(
    frames([{ midi, from: 0.1, to: 1 }], 1.1),
    [{ midi: 65, on: 0.1, off: 1 }],
    ex.tol,
    "pitch",
    PROFILE,
  );
}

async function feedback(take: SungResult, owner = "U02.L07", exercise = ex) {
  const result = await gradeExercise({
    exercise,
    response: { performance: take },
    ctx: {
      exerciseGlobalId: `${owner}/qa`,
      mode: "lesson",
      key: { tonic: "C", mode: "major" },
      meter: "4/4",
      bpm: 110,
      params: {},
      attemptNo: 1,
      firstAttempt: true,
      rung: 0,
      tutorHints: 0,
      extraReplays: 0,
      lint: { profile: "graded", unlocked: new Set(), allowPreview: false, meter: "4/4", key: null },
    },
  });
  const host = {
    mode: "lesson",
    exercise,
    result,
    rung: 0,
    render: renderer(renderFeedback, result, exercise),
  } as StepHost;
  const draw = (overrides: Partial<StepHost> = {}) =>
    renderToStaticMarkup(
      h(StepHostContext.Provider, { value: { ...host, ...overrides } }, h(StepFeedback, { detail: true })),
    );
  return { result, draw, text: draw().replace(/<[^>]+>/g, " ") };
}

test("the lesson uses the folded pitch and describes the next motion without naming the target", async () => {
  for (const [midi, adjust] of [
    [64, "higher"],
    [52, "higher"],
    [66, "lower"],
    [78, "lower"],
    [63.98, "higher"],
    [66.14, "lower"],
  ] as const) {
    const take = measure(midi);
    const { result, text, draw } = await feedback(take);
    expect(result.status).toBe("fail");
    expect(result.score).toBe(take.score);
    expect(result.dims).toEqual(take.dims);
    expect(text).toContain("hum the note");
    expect(text).toContain("half step");
    expect(text).toContain(adjust);
    expect(text).not.toMatch(/degree|pattern has|[A-G][#b]?\d|octave|target|♭|♯/);
    expect(result.messages[0]?.text).toContain(adjust);
    expect(draw({ result: null })).not.toContain(adjust);
    expect(draw({ mode: "checkpoint" })).not.toContain(adjust);
  }
});

test("partial credit, small tuning slips and whole steps have distinct plain-language coaching", async () => {
  for (const [midi, distance] of [
    [64.2, "half step"],
    [63, "whole step"],
  ] as const) {
    const { text } = await feedback(measure(midi));
    expect(text).toContain(distance);
    expect(text).toContain("higher");
  }
  const tight = { ...ex, tol: { ...ex.tol, cents: 25 as const } };
  const close = gradeSung(
    frames([{ midi: 65.36, from: 0.1, to: 1 }], 1.1),
    [{ midi: 65, on: 0.1, off: 1 }],
    tight.tol,
    "pitch",
    PROFILE,
  );
  expect((await feedback(close, "U02.L07", tight)).text).toMatch(/little.*lower/);
  const early = await feedback(measure(67), "U00.L02");
  expect(early.text).toContain("lower");
  expect(early.text).not.toMatch(/step|degree|pattern has/);
});

test("doubtful takes avoid false precision, duplicate counts and octave advice", async () => {
  for (const extra of ["sing.clipped", "sing.unstable"] as const) {
    const sound =
      extra === "sing.clipped" ? { rms: 0.87 } : { wobble: (t: number) => 115 * Math.sin(t * 12) };
    const take = gradeSung(
      frames([{ midi: 63.9, from: 0.1, to: 1, ...sound }], 1.1),
      [{ midi: 65, on: 0.1, off: 1 }],
      ex.tol,
      "pitch",
      PROFILE,
    );
    expect(take.diagnostics.map((d) => d.id)).toContain(extra);
    const { text, result } = await feedback(take);
    expect(result.score).toBe(take.score);
    expect(text).not.toMatch(/2 marked notes|higher|lower|pattern has|half step/);
    expect(text).toMatch(extra === "sing.clipped" ? /too loud/ : /steady/);
  }
  expect((await feedback(measure(71))).text).not.toMatch(/higher|lower|octave|degree/);
  expect((await feedback(measure(null))).text).not.toMatch(/higher|lower|half step|degree/);
  const good = await feedback(measure(53));
  expect(good.result.status).toBe("pass");
  expect(good.text).not.toMatch(/again|higher|lower/);
});

test("a partial-credit octave jump is not described as fully right", async () => {
  const targets = [65, 67, 69].map((midi, i) => ({ midi, on: 0.1 + i, off: 1 + i }));
  const sound = targets.map((t, i) => ({ midi: t.midi - (i === 1 ? 12 : 0), from: t.on, to: t.off }));
  const take = gradeSung(frames(sound, 3.2), targets, ex.tol, "pitch", PROFILE);
  expect(take.notes[1]?.credit).toBe(0.5);
  const { text } = await feedback(take);
  expect(text).toContain("jumped an octave");
  expect(text).not.toMatch(/Counted as right|counted in a different octave/);
});

test("a short beginner echo leaves the rest of the tune for the learner to hear", async () => {
  const targets = [65, 67, 69].map((midi, i) => ({ midi, on: 0.1 + i, off: 1 + i }));
  const take = gradeSung(frames([{ midi: 65, from: 0.1, to: 0.9 }], 3.2), targets, ex.tol, "echo", PROFILE);
  const { text } = await feedback(take, "U02.L07", { ...ex, mode: "echo" });
  expect(text).toContain("1 of 3");
  expect(text).not.toMatch(/goes on with|marked note|degree/);
  const later = await feedback(take, "U03.L03", { ...ex, mode: "echo" });
  expect(later.text).toContain("goes on with");
});

test("a successful phrase with a sharp ending gets an overall tuning cue, never a downward trend", async () => {
  const targets = [60, 62, 64, 62, 60].map((midi, i) => ({ midi, on: 0.1 + i, off: 1 + i }));
  const offsets = [-24, 14, -26, -28, 8];
  const sound = targets.map((t, i) => ({
    midi: t.midi + (offsets[i] as number) / 100,
    from: t.on,
    to: t.off,
  }));
  const take = gradeSung(frames(sound, 5.2), targets, ex.tol, "degree", PROFILE);
  const exercise: SingEx = {
    ...ex,
    mode: "degree",
    target: { from: "degrees", degrees: ["1", "2", "3", "2", "1"] },
  };
  const { text, result } = await feedback(take, "U03.L05", exercise);
  expect(result.status).toBe("pass");
  expect(result.score).toBe(take.score);
  expect(text).toContain("typically 24¢ flat");
  expect(text).not.toMatch(/drift|ended|again|on\s*\./i);
  const early = await feedback(take, "U02.L07", { ...ex, mode: "echo" });
  expect(early.text).toContain("typically 24¢ flat");
  expect(early.text).not.toMatch(/drift|ended/i);
});

test("the degree of a partial miss is labelled relative to the pattern after compensation", async () => {
  const targets = [60, 62, 64].map((midi, i) => ({ midi, on: 0.1 + i, off: 1 + i }));
  const sound = targets.map((t, i) => ({ midi: t.midi + (i === 2 ? 0.4 : -0.2), from: t.on, to: t.off }));
  const tol = { ...ex.tol, cents: 50 as const };
  const take = gradeSung(frames(sound, 3.2), targets, tol, "degree", PROFILE);
  const { text } = await feedback(take, "U03.L05", { ...ex, mode: "degree", tol });
  expect(take.notes[2]?.measuredCents).toBeCloseTo(40);
  expect(text).toContain("60¢ sharp after adjusting");
});
