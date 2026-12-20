import { expect, test } from "bun:test";
import { liveNeedle, noteIssue, noteMarkText, takeProblem, targetLabel, targetSpoken } from "./sing.ts";

test("unlabelled echo notes have an ordinal without revealing a pitch or degree", () => {
  expect(targetSpoken({ label: targetLabel({}) }, "numbers", 0)).toBe("note 1");
  expect(targetSpoken({ label: "   " }, "numbers", 2)).toBe("note 3");
  expect(targetSpoken({ label: "E" }, "numbers", 2)).toBe("E");
  expect(targetSpoken({ degree: "6" }, "syllables", 2)).toBe("degree 6, la");
});

test("an earlier voiced frame cannot produce tuning feedback on a silent note", () => {
  const notes = [
    { midi: 63, at: 1, dur: 1 },
    { midi: 65, at: 2, dur: 1 },
  ];
  const voiced = { t: 1.8, midi: 63, folded: 1 };
  expect(liveNeedle(notes, [voiced], 1.9)).toEqual({ index: 0, cents: 0, folded: 1 });
  expect(liveNeedle(notes, [voiced], 2.1)).toBeNull();
  expect(liveNeedle(notes, [voiced, { t: 1.9, midi: null, folded: 0 }], 1.95)).toBeNull();
  expect(liveNeedle(notes, [{ ...voiced, t: 2.1, midi: 64.5 }], 2.2)?.cents).toBe(-50);
});

test("an accepted pitch at the lenient boundary is never described as another note", () => {
  expect(noteMarkText(-100, true)).toBe("−100¢");
  expect(noteMarkText(100, false)).toBe("another note");
});

test("brief or octave-displaced pitches report the actual problem even near zero cents", () => {
  expect(noteIssue({ cents: null, feedback: "sing.missed" })).toBe("not heard");
  expect(noteIssue({ cents: 0, feedback: "sing.missed" })).toBe("too short");
  expect(noteIssue({ cents: 1, feedback: "sing.octave-jump" })).toBe("octave jump");
  expect(noteIssue({ cents: 1, feedback: null })).toBeNull();
});

test("playback in the microphone takes priority over a generic no-voice diagnosis", () => {
  expect(takeProblem([{ id: "sing.no-voice" }, { id: "sing.bleed" }])?.kind).toBe("bleed");
});
