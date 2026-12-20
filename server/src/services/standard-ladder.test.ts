import { describe, expect, test } from "bun:test";
import { formMapResult } from "./standard-ladder.ts";
import type { LadderScore } from "./studies.ts";
import { studyOf } from "./studies.ts";

const SONG = studyOf("study.night-window") as LadderScore;

describe("formMapResult hint gating", () => {
  test("rung < 4 emits non-leaking section comparison hints without revealing the expected form", () => {
    const r = formMapResult(
      SONG,
      { sections: ["A", "B", "A", "B"], bars: [1, 9, 17, 25] },
      { exerciseId: "ladder/lad.8.night-window.form", attemptNo: 1, rung: 0 },
    );
    expect(r.status).toBe("fail");
    expect(r.assist.revealed).toBe(false);
    expect(r.messages.length).toBeGreaterThan(0);
    for (const m of r.messages) {
      expect(m.text).not.toContain("A A B A");
      expect(m.text).not.toContain("AABA");
      expect(m.text).not.toMatch(/is A A B A/i);
    }
    for (const d of r.diagnostics ?? []) {
      expect(d.params.exp).toBeUndefined();
    }
    expect(r.messages[0]?.text).toContain("Compare");
  });

  test("rung < 4 emits approximate boundary hints for missing sections and notes extra cuts", () => {
    const r = formMapResult(
      SONG,
      { sections: ["A", "B", "A"], bars: [1, 13, 25] },
      { exerciseId: "ladder/lad.8.night-window.form", attemptNo: 1, rung: 1 },
    );
    expect(r.status).toBe("fail");
    expect(r.messages.some((m) => m.id === "form.map-start" && m.text.includes("around bars"))).toBe(true);
    expect(r.messages.some((m) => m.id === "form.map-extra" && m.text.includes("bar 13"))).toBe(true);
  });

  test("rung >= 4 preserves the full reveal with expected form and zero adjusted score", () => {
    const r = formMapResult(
      SONG,
      { sections: ["A", "B", "A", "B"], bars: [1, 9, 17, 25] },
      { exerciseId: "ladder/lad.8.night-window.form", attemptNo: 2, rung: 4 },
    );
    expect(r.assist.revealed).toBe(true);
    expect(r.adjustedScore).toBe(0);
    expect(r.messages.some((m) => m.text.includes("A A B A"))).toBe(true);
  });
});
