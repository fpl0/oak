import { expect, test } from "bun:test";
import { writtenCue } from "./model.ts";

function mark(missing: boolean, beat: number, name: string, n = 1) {
  return {
    id: missing ? ("melody.missing-note" as const) : ("melody.extra-note" as const),
    severity: "error" as const,
    where: { bar: 1, beat, beatLabel: beat === 3.5 ? "3&" : String(beat) },
    params: { n, [missing ? "exp" : "got"]: name },
  };
}

test("one right pitch on the wrong beat gives both starts and a direction", () => {
  const cue = writtenCue([mark(true, 3.5, "D5"), mark(false, 4, "D5")]);
  expect(cue).toMatch(/D5.*beat 4.*earlier.*beat 3&/);
  const early = writtenCue([mark(false, 3.5, "F4"), mark(true, 4, "F4")]);
  expect(early).toMatch(/F4.*beat 3&.*later.*beat 4/);
  const grouped = writtenCue([mark(true, 3.5, "D5"), mark(false, 4, "D5")], 'n("4 [1 2] [0 2] _")');
  expect(grouped).toMatch(/whole group/);
  expect(cue).not.toContain("whole group");
});

test("do not pair two different notes, a chord, or ambiguous unmatched onsets", () => {
  const missed = mark(true, 3.5, "F4");
  for (const other of [mark(false, 4, "G4"), mark(false, 4, "F4", 2), mark(false, 3.5, "F4")])
    expect(writtenCue([missed, other])).not.toMatch(/earlier|later/);
});
