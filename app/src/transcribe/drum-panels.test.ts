import { describe, expect, test } from "bun:test";
import { initialPanelState } from "../workbench/panels.ts";
import { DRUM_ONLY_INITIAL_PANELS, isDrumOnlyTrack } from "./ladder.ts";

describe("drum-only default Workbench panels", () => {
  test("detects Level 1 pattern items and drum-only recordings", () => {
    expect(isDrumOnlyTrack(true, 1, null)).toBe(true);
    expect(isDrumOnlyTrack(true, 2, null)).toBe(false);
    expect(isDrumOnlyTrack(true, 4, null)).toBe(false);
    expect(isDrumOnlyTrack(false, 1, null)).toBe(false);
    expect(isDrumOnlyTrack(false, 1, { parts: { drums: 's("bd")' } })).toBe(true);
    expect(isDrumOnlyTrack(false, 1, { parts: { drums: 's("bd")', bass: 'note("c2")' } })).toBe(false);
  });

  test("DRUM_ONLY_INITIAL_PANELS keeps harmonic panels off by default even when stored on in localStorage", () => {
    const stored = {
      key: true,
      circle: true,
      chords: true,
      function: true,
      range: true,
      "chord-tones": true,
      lead: true,
      form: true,
      chart: true,
      scope: true,
    };
    const state = initialPanelState(stored, DRUM_ONLY_INITIAL_PANELS, "lenses");
    expect(state.key).toBe(false);
    expect(state.circle).toBe(false);
    expect(state.chords).toBe(false);
    expect(state.function).toBe(false);
    expect(state.range).toBe(false);
    expect(state["chord-tones"]).toBe(false);
    expect(state.lead).toBe(false);
    expect(state.form).toBe(false);
    expect(state.chart).toBe(false);
    // Non-harmonic audio panels still follow the learner's preference.
    expect(state.scope).toBe(true);
  });
});
