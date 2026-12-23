import { beforeAll, expect, test } from "bun:test";
import type { Exercise } from "@oak/content-kit";
import { gradeCapstone, initRealm } from "@oak/grader";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Checklist } from "./Checklist.tsx";
import { checklistOf, readiness, sessionReadiness } from "./checklist.ts";
import { durationText } from "./wave5.ts";

// A synthetic brief. The grader adds the time requirement separately from the written rules.
const exercise: Extract<Exercise, { kind: "compose-brief" }> = {
  id: "time",
  version: 1,
  kind: "compose-brief",
  role: "capstone",
  prompt: "Play a pulse.",
  brief: "Keep it going for at least four seconds.",
  code: { starter: "" },
  rubric: [{ id: "parts", required: true, label: "Play one part", skills: [], rule: "tracks", min: 1 }],
  minDurationSec: 4,
  review: { tutor: "offer" },
  skills: [],
  hints: null,
  tests: [],
};
beforeAll(async () => {
  await initRealm({ toolbox: [], lockdown: false });
});

function check(bpm: number, brief = exercise, music = 'drums: s("cp")') {
  return gradeCapstone({
    exercise: brief,
    response: { code: `setcpm(${bpm}/4)\n${music}` },
    ctx: {
      exerciseGlobalId: "qa/time",
      key: { tonic: "C", mode: "major" },
      meter: "4/4",
      bpm: 120,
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

test("the release checklist includes an unmet duration even when it came from the brief", async () => {
  const short = await check(120);
  expect(short.status).toBe("fail");
  const rows = checklistOf(exercise.rubric, short, {}, ["parts"]);
  expect(readiness(rows)).toEqual({ ready: false, met: 1, required: 2 });
  expect(rows.find((r) => r.id === "min-duration")).toMatchObject({
    state: "open",
    later: true,
    label: "At least 4 s long",
  });
  expect(sessionReadiness(rows, false)?.ready).toBe(true);
  const full = await check(60);
  expect(full.status).toBe("pass");
  expect(readiness(checklistOf(exercise.rubric, full))).toEqual({ ready: true, met: 2, required: 2 });
});

test("a near miss keeps partial credit and never reads as the exact requested length", async () => {
  const almost = await check(60.1);
  expect(almost.status).toBe("fail");
  expect(almost.score).toBeLessThan(1);
  expect(almost.score).toBeGreaterThan(0.99);
  const time = almost.rubric?.find((r) => r.ruleId === "min-duration");
  expect(time?.diag?.params.detail).toMatch(/just under 4 s/i);
  expect(time?.value).toBeLessThan(4);
  const rows = checklistOf(exercise.rubric, almost);
  const html = renderToStaticMarkup(
    createElement(Checklist, { rows, ready: readiness(rows), checking: false, stale: false }),
  );
  expect(html).toContain("1 of 2 met");
  expect(html).toContain("Just under 4 s");
});

test("the duration check hears a complete forty-bar loop before counting a repeat", async () => {
  const performance = 'drums: s("<bd!39 sd>")';
  const result = await check(120, { ...exercise, minDurationSec: 90 }, performance);
  expect(result.rubric?.find((r) => r.ruleId === "min-duration")?.value).toBe(80);
  expect(result.status).toBe("fail");
  expect((await check(100, { ...exercise, minDurationSec: 90 }, performance)).status).toBe("pass");
});

test("the clock explains a shortfall even when it rounds up to the requested length", () => {
  const text = durationText({ seconds: 59.88, min: 60, bpm: 120.24, bars: 30, moreBars: 1 });
  expect(text).toMatch(/just under 1:00/i);
  expect(text).toContain("120.24 BPM");
  expect(text).toContain("1 more bar");
});

test("a zero-length gate cannot carry the melody through the second half of a section", async () => {
  const sustained: typeof exercise = {
    ...exercise,
    rubric: [
      {
        id: "sound",
        required: true,
        label: "Keep the melody going",
        skills: [],
        rule: "duration-sec",
        min: 4,
        sectionSound: "pitched",
      },
    ],
  };
  const line = (gate: string) =>
    `const melVerse = note("a3").s("sine").slow(4)${gate}\nmel: arrange([4,melVerse])`;
  for (const control of [".clip(0)", ".legato(0)", ".clip(0.1)"]) {
    const r = await check(120, sustained, line(control));
    expect(r.status).toBe("fail");
    expect(r.rubric?.find((row) => row.ruleId === "sound")?.ok).toBe(false);
  }
  for (const control of ["", ".clip(1)"]) {
    expect((await check(120, sustained, line(control))).status).toBe("pass");
  }
});

test("an explicit required duration-sec rule covering minDurationSec is not duplicated in the checklist", async () => {
  const explicit: typeof exercise = {
    ...exercise,
    minDurationSec: 4,
    rubric: [
      { id: "parts", required: true, label: "Play one part", skills: [], rule: "tracks", min: 1 },
      {
        id: "duration",
        required: true,
        label: "At least 4 seconds",
        skills: [],
        rule: "duration-sec",
        min: 4,
      },
    ],
  };
  const pass = await check(60, explicit);
  expect(pass.status).toBe("pass");
  const rows = checklistOf(explicit.rubric, pass);
  expect(rows.map((r) => r.id)).toEqual(["parts", "duration"]);
  expect(readiness(rows)).toEqual({ ready: true, met: 2, required: 2 });

  const strongerMin: typeof exercise = { ...explicit, minDurationSec: 8 };
  const shortForBrief = await check(60, strongerMin);
  expect(shortForBrief.status).toBe("fail");
  const extraRows = checklistOf(strongerMin.rubric, shortForBrief);
  expect(extraRows.map((r) => r.id)).toEqual(["parts", "duration", "min-duration"]);
  expect(readiness(extraRows)).toEqual({ ready: false, met: 2, required: 3 });
});

test("Checklist shows Checking… while every required row is still unchecked", () => {
  const rows = checklistOf(exercise.rubric, null);
  const html = renderToStaticMarkup(
    createElement(Checklist, { rows, ready: readiness(rows), checking: true, stale: false }),
  );
  expect(html).toContain("Checking…");
  expect(html).not.toContain("0 of 1 met");
});
