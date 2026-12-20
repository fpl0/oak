import { describe, expect, test } from "bun:test";
import { type CheckpointMark, checkpointCredits, scoreCheckpoint } from "./checkpoint.ts";

describe("scoreCheckpoint", () => {
  test("sorts perSkill deterministically by skillId regardless of item order", () => {
    const marks = new Map<number, CheckpointMark>([
      [0, { score: 0.9, skipped: false }],
      [1, { score: 0.8, skipped: false }],
      [2, { score: 1.0, skipped: false }],
    ]);
    const a = { idx: 0, role: "gating" as const, skillId: "R03" as never };
    const b = { idx: 1, role: "gating" as const, skillId: "E01" as never };
    const c = { idx: 2, role: "level-setting" as const, skillId: "P02" as never };

    const resA = scoreCheckpoint([a, b, c], marks, 1);
    const resB = scoreCheckpoint([c, a, b], marks, 1);

    expect(resA.perSkill.map((s) => s.skillId)).toEqual(["E01", "P02", "R03"]);
    expect(resB.perSkill).toEqual(resA.perSkill);
  });

  test("guards non-finite mark scores and zero/non-finite skill weights against NaN", () => {
    const marks = new Map<number, CheckpointMark>([
      [0, { score: Number.NaN, skipped: false }],
      [1, { score: Number.POSITIVE_INFINITY, skipped: false }],
    ]);
    const items = [
      {
        idx: 0,
        role: "gating" as const,
        skillId: "E01" as never,
        skills: [
          { skillId: "E01" as never, weight: 0 },
          { skillId: "R03" as never, weight: Number.NaN },
        ],
      },
      { idx: 1, role: "gating" as const, skillId: "P02" as never },
    ];
    const credits = checkpointCredits(items[0] as (typeof items)[0], marks.get(0));
    expect(credits.every((c) => Number.isFinite(c.share) && c.share === 0.5)).toBe(true);
    expect(credits.every((c) => c.score === 0)).toBe(true);

    const res = scoreCheckpoint(items, marks, 1);
    expect(res.score).toBe(0);
    expect(res.passed).toBe(false);
    expect(res.perSkill.every((s) => Number.isFinite(s.mean) && s.mean === 0)).toBe(true);
  });
});
