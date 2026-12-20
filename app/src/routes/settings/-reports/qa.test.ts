import { describe, expect, test } from "bun:test";
import type { GradeResult, LessonDef, QaReport } from "@oak/api";
import { codeOf, countByStatus, replayContext, testResponseOf, toTestCase } from "./qa.ts";

const grade = (status: GradeResult["status"]): GradeResult =>
  ({ status, score: status === "pass" ? 1 : 0.3, diagnostics: [], messages: [] }) as unknown as GradeResult;

const report = (over: Partial<QaReport>): QaReport => ({
  id: 7,
  at: "2026-11-11T10:00:00.000Z",
  kind: "lesson-step",
  lessonId: "U01.L01",
  stepId: "S5",
  exerciseId: "busy-hats",
  exerciseVersion: 1,
  familyId: null,
  trialSeed: null,
  params: null,
  response: { code: 'drums: s("bd sd")' },
  gradeResult: grade("fail"),
  hintRung: 0,
  note: "My hats were on the eighths.",
  contentVersion: null,
  appVersion: "0.0.0",
  status: "open",
  ...over,
});

describe("qa", () => {
  test("a reported fail becomes a test that expects a pass, with the note in its name", () => {
    const t = toTestCase(report({}));
    if (!t.ok) throw new Error(t.why);
    expect(t.test).toEqual({
      name: "qa#7: My hats were on the eighths.",
      response: { code: 'drums: s("bd sd")' },
      expect: "pass",
    });
    expect(t.source).toContain("report #7 (U01.L01 / busy-hats)");
    expect(t.source.trimEnd().endsWith("},")).toBe(true);
  });

  test("a reported pass expects a fail; params are pinned", () => {
    const t = toTestCase(report({ gradeResult: grade("pass"), params: { root: 60 }, note: null }));
    if (!t.ok) throw new Error(t.why);
    expect(t.test.expect).toBe("fail");
    expect(t.test.params).toEqual({ root: 60 });
    expect(t.test.name).toBe("qa#7");
  });

  test("response shapes map to test responses; sung and skipped explain why not", () => {
    expect(testResponseOf({ taps: [0, 0.5] })).toEqual({ ok: true, value: { taps: [0, 0.5] } });
    expect(testResponseOf({ answer: { kind: "choice", value: "b" } }).ok).toBe(true);
    expect(testResponseOf('s("bd")')).toEqual({ ok: true, value: { code: 's("bd")' } });
    expect(testResponseOf({ sung: [] }).ok).toBe(false);
    expect(testResponseOf({ skipped: true }).ok).toBe(false);
    expect(testResponseOf(null).ok).toBe(false);
  });

  test("code for the replay player, counts by status", () => {
    expect(codeOf(report({}))).toBe('drums: s("bd sd")');
    expect(codeOf(report({ response: { taps: [] } }))).toBeNull();
    expect(countByStatus([report({}), report({ status: "fixed" })])).toEqual({
      all: 2,
      open: 1,
      triaged: 0,
      fixed: 1,
      wontfix: 0,
    });
  });

  test("replayContext resolves step/exercise overrides over lesson defaults and falls back when absent", () => {
    const lesson = {
      id: "U13.L04",
      key: { tonic: "D", mode: "major" },
      meter: "6/8",
      bpm: 72,
      steps: [
        {
          id: "S3",
          ui: {},
          example: { id: "ex", code: 'mel: n("0 1 2")', bars: 2, bpm: 84 },
          exercise: {
            id: "feel-compound",
            kind: "code-modify",
            key: { tonic: "G", mode: "major" },
            meter: "12/8",
            bpm: 66,
            reference: { solutions: [], bars: 4 },
          },
        },
        {
          id: "S4",
          ui: { loopBars: 8 },
          exercise: { id: "lesson-defaults", kind: "code-modify" },
        },
      ],
    } as unknown as LessonDef;

    expect(replayContext({ stepId: "S3", exerciseId: "feel-compound" }, lesson)).toEqual({
      key: { tonic: "G", mode: "major" },
      meter: "12/8",
      defaultBpm: 66,
      loopBars: 2,
    });
    expect(replayContext({ stepId: "S4", exerciseId: "lesson-defaults" }, lesson)).toEqual({
      key: { tonic: "D", mode: "major" },
      meter: "6/8",
      defaultBpm: 72,
      loopBars: 8,
    });
    expect(replayContext({ stepId: null, exerciseId: null }, null)).toEqual({
      key: null,
      meter: "4/4",
      defaultBpm: 90,
      loopBars: 4,
    });
  });
});
