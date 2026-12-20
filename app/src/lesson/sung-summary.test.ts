import { expect, test } from "bun:test";
import { gradeSung, sungCredit } from "@oak/pitch";
import { frames, PROFILE, SING_TOL } from "../../../packages/pitch/src/fixtures.test-data.ts";
import { summarize } from "../answers/sing.ts";
import { sungItemScore } from "./checkpoint/model.ts";
import { sungPerformance } from "./grading.ts";

function live(pitches: (number | null)[], octave: "global" | "exact" | "per-note" = "global") {
  const targets = pitches.map((_, i) => ({ midi: 62 + i, on: 0.1 + i, off: 0.95 + i }));
  const take = gradeSung(
    frames(
      pitches.map((midi, i) => ({ midi, from: 0.1 + i, to: 0.95 + i })),
      pitches.length + 0.1,
    ),
    targets,
    { ...SING_TOL, cents: 70, driftCompCents: 0, octave },
    "pitch",
    PROFILE,
  );
  const summary = summarize(take);
  const recovered = sungPerformance(
    summary,
    targets.map((t) => t.midi),
    70,
    octave,
  );
  return { take, summary, recovered, targets };
}

test("the lesson and checkpoint read a folded measurement once, including a whole semitone", () => {
  for (const cents of [-140, -100.1, -100, -88, -70.1, -70, -46, 0, 46, 70, 70.1, 88, 100, 100.1, 140]) {
    const { take, summary, recovered, targets } = live([62 + cents / 100]);
    expect(take.score).toBe(sungCredit(Math.abs(cents), 70));
    expect(recovered.notes[0]?.cents).toBeCloseTo(cents, 5);
    expect(recovered.score).toBe(take.score);
    if (take.score === 0.5) expect(recovered.diagnostics[0]?.id).toBe(take.diagnostics[0]?.id);
    expect(sungItemScore(summary, { params: { singTargets: targets } }, 70)).toEqual({
      score: take.score,
      noVoice: false,
    });
  }
});

test("a whole-line transposition is free, while an isolated octave jump keeps the tracker's reduced credit", () => {
  for (const [pitches, octave, want] of [
    [[50, 51, 52], "global", [1, 1, 1]],
    [[62, 75, 64], "global", [1, 0.5, 1]],
    [[62, 75, 64], "per-note", [1, 1, 1]],
    [[50, 51, 52], "exact", [0, 0, 0]],
  ] as const) {
    const { take, recovered } = live([...pitches], octave);
    expect(take.notes.map((n) => n.credit)).toEqual([...want]);
    expect(recovered.notes.map((n) => n.credit)).toEqual([...want]);
    expect(recovered.diagnostics.some((d) => d.id === "sing.flat" || d.id === "sing.sharp")).toBe(false);
  }
});

test("a missed note stays missed, and a silent response never counts as a pitched take", () => {
  const { take, recovered } = live([62, null, 64]);
  expect(recovered.score).toBe(take.score);
  expect(recovered.notes[1]).toMatchObject({ credit: 0, cents: null, feedback: "sing.missed" });
  expect(live([null]).recovered.diagnostics[0]?.id).toBe("sing.no-voice");
});

test("legacy whole MIDI plus residual cents and MIDI-only inputs use the same live thresholds", () => {
  const sung = [
    { midi: 50, cents: 51, credit: 0 },
    { midi: 64, cents: -20, credit: 0 },
    { midi: 64.24, cents: null, credit: 0 },
  ];
  const { notes } = sungPerformance(sung, [62, 63, 64], 50, "per-note");
  expect(notes.map((n) => Math.round(n.cents ?? 0))).toEqual([51, 80, 24]);
  expect(notes.map((n) => n.credit)).toEqual([0.5, 0.5, 1]);
  expect(sungPerformance([{ midi: 62, cents: 105, credit: 1 }], [62], 70, "exact").score).toBe(0);
  expect(sungPerformance([{ midi: 50, cents: 0, credit: 0 }], [62], 70, "per-note").score).toBe(1);
  expect(sungPerformance([{ midi: 50, cents: 0, credit: 1 }], [62], 70, "exact").score).toBe(0);
});

test("rounding the summary never upgrades a note just outside a credit boundary", () => {
  for (const tol of [25, 35, 50, 70]) {
    for (const edge of [tol, Math.min(2 * tol, 100)]) {
      for (const shift of [-0.16, -0.01, 0, 0.01, 0.16]) {
        const cents = edge + shift;
        const credit = sungCredit(cents, tol);
        const sung = [{ midi: 62 + Math.round(cents) / 100, cents: Math.round(cents * 10) / 10, credit }];
        expect(sungPerformance(sung, [62], tol, "per-note").score).toBe(credit);
      }
    }
  }
});

test("a brief sound measured in the lenient exercise still has no sustained coverage", () => {
  const { notes } = sungPerformance([{ midi: 62.1, cents: 10, credit: 0 }], [62], 100, "per-note");
  expect(notes[0]).toMatchObject({ credit: 0, feedback: "sing.missed", coverage: 0 });
});
