import { describe, expect, test } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { DegreePadAnswer } from "../answers/widgets/DegreePad.tsx";
import type { Lenses } from "../lib/lenses.ts";
import { LensSwitches } from "./LensSwitches.tsx";

const fullLenses: Lenses = {
  ready: true,
  prefs: { degrees: true, solfege: true, noteNames: true },
  available: { degrees: true, solfege: true, noteNames: true },
  shown: { degrees: true, solfege: true, noteNames: true },
  toggle: () => {},
  chords: {
    prefs: { chordSymbols: true, romanNumerals: true },
    available: { chordSymbols: true, romanNumerals: true },
    shown: { chordSymbols: true, romanNumerals: true },
    toggle: () => {},
  },
  track: {
    prefs: { voicings: true, tensions: true, clave: true, registers: true },
    available: { voicings: true, tensions: true, clave: true, registers: true },
    shown: { voicings: true, tensions: true, clave: true, registers: true },
    toggle: () => {},
  },
};

describe("DegreePadAnswer revealed slot aria-labels", () => {
  const spec = {
    ui: "degree-pad" as const,
    set: ["1", "2", "3", "4", "5", "6", "7"] as const,
    sequenceLen: 2,
  };

  test("says empty before answering and includes revealed answers after Show me", () => {
    const before = renderToStaticMarkup(
      createElement(DegreePadAnswer, {
        idBase: "deg",
        label: "Degrees",
        spec: spec as never,
        value: [],
        onChange: () => {},
        onSubmit: () => {},
        disabled: false,
        feedback: { state: "idle" },
      }),
    );
    expect(before).toContain('aria-label="Slot 1: empty"');
    expect(before).toContain('aria-label="Slot 2: empty"');

    const revealed = renderToStaticMarkup(
      createElement(DegreePadAnswer, {
        idBase: "deg",
        label: "Degrees",
        spec: spec as never,
        value: [],
        onChange: () => {},
        onSubmit: () => {},
        disabled: true,
        feedback: { state: "revealed", correct: ["1", "5"] },
      }),
    );
    expect(revealed).toContain('aria-label="Slot 1: empty, answer: 1"');
    expect(revealed).toContain('aria-label="Slot 2: empty, answer: 5"');
  });

  test("does not repeat answer when the learner's slot was right", () => {
    const right = renderToStaticMarkup(
      createElement(DegreePadAnswer, {
        idBase: "deg",
        label: "Degrees",
        spec: spec as never,
        value: ["1", "4"],
        onChange: () => {},
        onSubmit: () => {},
        disabled: true,
        feedback: {
          state: "revealed",
          correct: ["1", "5"],
          marks: [
            { part: 0, ok: true },
            { part: 1, ok: false },
          ],
        },
      }),
    );
    expect(right).toContain('aria-label="Slot 1: 1, right"');
    expect(right).toContain('aria-label="Slot 2: 4, not this one, answer: 5"');
  });
});

describe("LensSwitches hideNoteNames", () => {
  test("hides Note names toggle when hideNoteNames is true (before ear-trial feedback)", () => {
    const before = renderToStaticMarkup(
      createElement(LensSwitches, { lenses: fullLenses, hideNoteNames: true }),
    );
    expect(before).toContain('data-testid="lens-degrees"');
    expect(before).toContain('data-testid="lens-solfege"');
    expect(before).not.toContain('data-testid="lens-noteNames"');

    const after = renderToStaticMarkup(
      createElement(LensSwitches, { lenses: fullLenses, hideNoteNames: false }),
    );
    expect(after).toContain('data-testid="lens-noteNames"');
  });
});
