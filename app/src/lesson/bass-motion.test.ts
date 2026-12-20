import { expect, test } from "bun:test";
import type { LessonDef } from "@oak/content-kit";
import { eventsToAudioPlan } from "@oak/drills";
import { evaluateForGrading } from "@oak/grader";
import roots from "../../../content/core/U06/L05/lesson.ts";
import chords from "../../../content/core/U06/L09/lesson.ts";
import bass from "../../../content/core/U08/L05/lesson.ts";
import joe from "../../../content/core/U14/L02/lesson.ts";
import last from "../../../content/core/U17/L04/lesson.ts";
import { grade } from "../../../content/validate/harness.ts";
import { authoredEvents } from "./authored-audio.ts";
import { bassMotion } from "./bass-motion.ts";
import { acceptsText, bassRegister, byEarSource, isByEar } from "./rules.ts";
import { trackOnly } from "./stages.ts";

function step(lesson: LessonDef, id: string) {
  const ex = lesson.steps.find((s) => s.id === id)?.exercise;
  if (!isByEar(ex)) throw Error(id);
  return ex;
}

async function hear(code: string, bars: number) {
  const r = await evaluateForGrading(code, { mode: "lesson", bars, meter: "4/4", lint: null });
  if (!r.ok) throw Error(r.error.message);
  return eventsToAudioPlan(
    authoredEvents(r).filter((e) => e.track === "bass"),
    r.cps,
    { bars, authoredControls: true },
  );
}

test("the full listening source keeps the accompaniment when the answer is a single part", () => {
  for (const [lesson, id, track] of [
    [roots, "S4", "bass"],
    [joe, "S6", "mel"],
    [last, "S3", "mel"],
  ] as const) {
    const ex = step(lesson, id);
    const { code } = byEarSource(ex);
    expect(code).toContain("chords:");
    expect(trackOnly(code, track)).toBe(ex.reference.solutions[0] ?? "");
  }
});

test("one bass note a bar keeps degree credit and compares across the bar line", async () => {
  for (const [lesson, id, pattern, alternating] of [
    [roots, "S4", "<0 5 3 4>", "<0 12 3 11>"],
    [chords, "S3", "<0 4 5 2>", "<0 11 5 9>"],
  ] as const) {
    const ex = step(lesson, id);
    const { code, bars } = byEarSource(ex);
    const written = (ex.reference.solutions[0] ?? "").replace(pattern, alternating);
    const r = await grade(
      ex,
      { name: "octaves", expect: "pass", response: { code: written } },
      lesson,
      lesson.id,
    );
    expect(r.passed).toBe(true);
    const source = await hear(code, bars);
    const pair = bassMotion(source, await hear(written, bars), bars);
    expect(pair?.detail).toContain("Bars 1–2");
    expect(pair?.plan.events[1]?.at).toBeCloseTo(source.durationSec / bars);
  }
});

test("the bass descends C to G in the source while the easier ascending choice still passes", async () => {
  const ex = step(bass, "S2");
  const { code, bars } = byEarSource(ex);
  const written = ex.reference.solutions[0] ?? "";
  const pass = await grade(
    ex,
    { name: "ascending", expect: "pass", response: { code: written } },
    bass,
    bass.id,
  );
  expect(pass.passed).toBe(true);
  const target = await hear(code, bars);
  const pair = bassMotion(target, await hear(written, bars), bars);
  expect(pair?.plan.events.map((e) => e.value.note)).toEqual([36, 43, 36, 31]);
  expect(pair?.plan.events.every((e) => e.value.s === "ebass")).toBe(true);
  expect(pair?.plan.events[2]?.at).toBe(pair?.split);
  expect(pair?.detail).toContain("Bar 1");
  expect(bassMotion(target, target, bars)).toBeNull();
  const up = await hear(code.replace("C2:major", "C3:major"), bars);
  expect(bassMotion(target, up, bars)).toBeNull();
  expect(bassMotion(target, await hear(code.replace("-3 ~", "-2 ~"), bars), bars)).toBeNull();
  expect(bassRegister(ex)).toBe("degrees");
  expect(bassRegister(step(chords, "S3"))).toBe("degrees");
});

test("the later bass goal uses the full band and checks the same register in both grades", async () => {
  const ex = step(last, "S5");
  const { code } = byEarSource(ex);
  expect(code).toContain("chords:");
  expect(code).toContain("mel:");
  expect(trackOnly(code, "bass")).toBe(ex.reference.solutions[0] ?? "");
  expect(bassRegister(ex)).toBe("line");
  expect(acceptsText(ex.byEar.accepts, bassRegister(ex)).body).toContain("whole line");
  for (const fixture of ex.tests.filter((t) => t.name.includes("octave"))) {
    if (!("code" in fixture.response)) throw Error("missing code");
    const r = await grade(ex, { ...fixture, response: { ...fixture.response, part: "bass" } }, last, last.id);
    expect(r.passed).toBe(fixture.expect === "pass");
    if (!r.passed) expect(r.feedback).toContain("melody.octave");
  }
});
