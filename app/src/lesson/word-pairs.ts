// Paired definitions do not always make a fair listening test. A single
// phrase, for instance, cannot tell us whether it belongs to a verse or chorus.
// These pairs share a pulse, instrument and register within each round.
export const contrastTerms: Record<string, readonly [string, string]> = {
  "U01.L05": ["quarter-note", "eighth-note"],
  "U01.L09": ["half-time", "double-time"],
  "U02.L03": ["semitone", "whole-step"],
  "U04.L03": ["consonance", "dissonance"],
  "U05.L02": ["major-triad", "minor-triad"],
  "U05.L03": ["diminished-triad", "augmented-triad"],
  "U06.L04": ["authentic-cadence", "half-cadence"],
  "U07.L04": ["passing-tone", "neighbour-tone"],
  "U07.L05": ["suspension", "appoggiatura"],
  "U10.L02": ["relative-minor", "parallel-minor"],
  "U12.L01": ["major-seventh-chord", "minor-seventh-chord"],
  "U12.L03": ["half-diminished", "diminished-seventh"],
  "U13.L04": ["simple-meter", "compound-meter"],
  "J3.L01": ["a-voicing", "b-voicing"],
  "R3.L01": ["tresillo", "cinquillo"],
};
