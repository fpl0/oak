import type { MeterId, TermEntry } from "@oak/content-kit";

// The glossary holds plain Strudel strings. Play a whole example, including
// the second sound of a contrast, filter movements and a return in the form.
// These authored spans are verified against the actual music in word-audio.test.
const spans: Record<string, number> = {};
for (const [length, ids] of [
  [
    2,
    `transpose resolution root chord-symbol slash-chord common-tone dominant predominant cadence
  authentic-cadence half-cadence deceptive-cadence plagal-cadence harmonic-rhythm seventh-chord comping
  gap-fill motif retrograde melodic-inversion pitch-rotation chord-tone appoggiatura suspension tie
  call-and-response pickup lead-sheet dotted-note approach-tone relative-minor parallel-minor subtonic dominant-seventh
  major-seventh-chord minor-seventh-chord interval-inversion compound-interval anticipation mode
  characteristic-tone dorian lydian phrygian sus-chord avoid-note quartal-voicing drop-2 close-position
  displacement laid-back grouping hemiola rotation montuno tumbao saturation vibrato
  detune register texture density chop clave harmonic-series filter resonance feedback`,
  ],
  [3, "voicing swing-ratio polymeter bitcrusher fm-synthesis"],
  [
    4,
    `fill waveform circle-of-fifths voice-leading diatonic roman-numeral harmonic-function schema pedal
  line-cliche parallel-chords climax sequence antecedent consequent groove-lock hypermeter chorus verse
  build-up fade-out fuzzy-boundary aeolian andalusian-cadence turnaround half-diminished diminished-seventh
  guide-tones rootless-voicing mixolydian secondary-dominant tonicization borrowed-chord modal-mixture
  picardy-third reharmonization modulation pivot-chord direct-modulation sixth-chord ii-v-i shell-voicing
  minor-ii-v-i altered-dominant extension chord-scale a-voicing b-voicing charleston walking-bass head
  contrafact backdoor passing-diminished foreground tritone-sub cutoff rhythm-changes lfo metric-modulation`,
  ],
  [6, "secondary-ii-v"],
  [8, "outro unique-event cycle-of-fourths coltrane-changes energy-curve"],
  [12, "twelve-bar-blues quick-change jazz-blues dramatic-arc strophic"],
  [16, "form bridge"],
] as const)
  for (const id of ids.split(/\s+/)) spans[`term.${id}`] = length;

export function wordClip(term: TermEntry) {
  const [, bpm, beats] = term.example.match(/^setcpm\((\d+)\/(\d+)\)/) ?? [];
  const meter: MeterId = beats === "2" ? "6/8" : beats === "3" ? "3/4" : beats === "7" ? "7/8" : "4/4";
  return { code: term.example, bars: spans[term.id] ?? 1, bpm: Number(bpm), meter };
}
