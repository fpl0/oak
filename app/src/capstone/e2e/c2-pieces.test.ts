import { expect, test } from "bun:test";
import { checklistOf, readiness, sessionReadiness } from "../checklist.ts";
import { capstone, gradePiece } from "../test-support.ts";
import { C2_CHORDS, C2_FULL, C2_HALF, C2_RHODES } from "./c2-pieces.ts";

test("C2 session one distinguishes the half cadence from a complete backing", async () => {
  const c2 = capstone("C2");
  for (const [piece, missing, met] of [
    [C2_HALF, "cadence", 2],
    [C2_CHORDS, "motif", 3],
  ] as const) {
    const grade = await gradePiece("C2", piece);
    const rows = checklistOf(c2.brief?.rubric ?? [], grade, {}, c2.sessionDefs[0]?.focusRules);
    expect(rows.filter((r) => r.required && r.state === "open").map((r) => r.id)).toEqual([missing]);
    expect(sessionReadiness(rows, false)).toEqual({ ready: met === 3, met, required: 3 });
    expect(readiness(rows)).toEqual({ ready: false, met: 6, required: 7 });
  }
}, 30_000);

test("C2 releases reuse the opening idea, with only the chord sound changing on the revision", async () => {
  expect(C2_RHODES).toBe(C2_FULL.replace('.s("piano")', '.s("rhodes")'));
  for (const code of [C2_FULL, C2_RHODES]) {
    const grade = await gradePiece("C2", code, null, { session: 2 });
    const rows = checklistOf(capstone("C2").brief?.rubric ?? [], grade);
    expect(readiness(rows)).toEqual({ ready: true, met: 7, required: 7 });
    expect(grade.rubric?.find((r) => r.ruleId === "motif")?.value).toBe(6 / 8);
    expect(rows.find((r) => r.id === "ends-home")?.state).toBe("met");
  }
}, 30_000);
