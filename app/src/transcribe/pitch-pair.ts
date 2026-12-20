import type { PitchWindow } from "./pitch-window.ts";

export type Contrast = "separate" | "overlay";
export type Audition = "alone" | "after" | "together" | "pair" | "chord" | Contrast;
export type PitchGuess = { midi: number; chord: ChordTry | null };
export type PitchChoice = { window: PitchWindow; midi: number };
export type PitchCue = { start: number; length: number } & (
  | { kind: "recording"; offset: number }
  | { kind: "reference"; midi: number; level?: number }
);

/** Compare two short attacks without having to sing through the space
 * between them. The kept note always comes first, even when working backwards.
 * Only play the two chosen grid cells. Leave a breath before the response. */
export function pitchCues(mode: Audition, here: PitchChoice, rate: number, kept?: PitchChoice): PitchCue[] {
  const part = (at: PitchChoice, start: number): PitchCue => ({
    kind: "recording",
    start,
    offset: at.window.startS,
    length: (at.window.endS - at.window.startS) / rate,
  });
  const tone = (at: PitchChoice, start: number, length: number): PitchCue => ({
    kind: "reference",
    start,
    midi: at.midi,
    length: Math.max(0.46, length),
  });
  if (mode === "pair" && kept) {
    const first = part(kept, 0);
    const second = part(here, first.length + 0.12);
    const pitch = tone(kept, second.start + second.length + 0.32, first.length);
    return [first, second, pitch, tone(here, pitch.start + pitch.length + 0.12, second.length)];
  }
  const clip = part(here, 0);
  return mode === "alone"
    ? [clip]
    : [clip, tone(here, mode === "together" ? 0 : clip.length + 0.32, clip.length)];
}

/** Hold up to three notes and move one more against them, all in the
 * same recording cell. Nothing here reads the audio or the learner's code. */
export interface ChordTry {
  held: number[];
  muted: number[];
  skipAttack: boolean;
  beats?: 0 | 1 | 2;
}
export function chordNotes(chord: ChordTry, pitch: number) {
  return [...new Set([...chord.held, pitch])].sort((a, b) => a - b);
}
export function audibleNotes(chord: ChordTry, pitch: number) {
  const sounding = chordNotes(chord, pitch).filter((n) => !chord.muted.includes(n));
  // Moving the only audible note onto a muted pitch still has to sound.
  return sounding.length ? sounding : [pitch];
}
export function atPitch(chord: ChordTry, pitch: number): ChordTry {
  const voices = chordNotes(chord, pitch);
  const live = audibleNotes(chord, pitch);
  return { ...chord, muted: voices.filter((n) => !live.includes(n)) };
}

/** Switch the moving voice without changing the others. If the learner
 * picks a muted note to move, let them hear it again before they tune it. */
export function moveVoice(chord: ChordTry, pitch: number, move: number) {
  return {
    ...chord,
    held: chordNotes(chord, pitch).filter((n) => n !== move),
    muted: chord.muted.filter((n) => n !== move),
  };
}

/** Dropping the selected pitch must also move the pitch control. Prefer
 * keeping a sounding pitch, and leave the last voice to be moved or muted
 * against a second one. */
export function releaseVoice(chord: ChordTry, pitch: number, release: number) {
  const others = chordNotes(chord, pitch).filter((n) => n !== release);
  if (!others.length) return { pitch, chord };
  const next =
    pitch !== release ? pitch : (others.find((n) => !chord.muted.includes(n)) ?? others[0] ?? pitch);
  return { pitch: next, chord: atPitch({ ...chord, held: chord.held.filter((n) => n !== release) }, next) };
}

export function afterAttack(w: PitchWindow) {
  return { ...w, startS: w.startS + Math.min(0.08, (w.endS - w.startS) * 0.25) };
}

/** Hear the cell, the learner's chord, then the two together. A solo
 * check or an overlay uses the same voicing with no extra repetitions. */
export function chordCues(mode: Audition, here: PitchChoice, rate: number, chord: ChordTry): PitchCue[] {
  const window = chord.skipAttack ? afterAttack(here.window) : here.window;
  const length = (window.endS - window.startS) / rate;
  const clip = (start: number): PitchCue => ({ kind: "recording", start, length, offset: window.startS });
  const pitches = audibleNotes(chord, here.midi);
  const duration = Math.max(0.46, length);
  const voices = (start: number, overlap = false) =>
    pitches.map(
      (midi): PitchCue => ({
        kind: "reference",
        midi,
        start,
        length: duration,
        level: (overlap ? 0.5 : 1) / Math.sqrt(pitches.length),
      }),
    );
  if (mode === "alone") return [clip(0)];
  if (mode === "together") return [clip(0), ...voices(0, true)];
  const second = length + 0.32;
  const both = second + duration + 0.32;
  return [clip(0), ...voices(second), ...(mode === "chord" ? [clip(both), ...voices(both, true)] : [])];
}

/** Raise both sides of a comparison without changing the learner's notes.
 * Each recording cell runs at double speed twice in the original slot, so
 * even a short bass note is audible and the next attack stays out. */
export function octaveHigher(cues: readonly PitchCue[]): PitchCue[] {
  return cues.flatMap<PitchCue>((cue) => {
    if (cue.kind === "reference") return [{ ...cue, midi: cue.midi + 12 }];
    const half = { ...cue, length: cue.length / 2 };
    return [half, { ...half, start: cue.start + half.length }];
  });
}

export function pitchDistance(from: number, to: number) {
  const n = Math.abs(to - from);
  if (!n) return "the same pitch";
  const direction = to > from ? "up" : "down";
  if (n === 1) return `a half step ${direction}`;
  if (n === 2) return `a whole step ${direction}`;
  if (n === 12) return `one octave ${direction}`;
  return n % 12 === 0 ? `${n / 12} octaves ${direction}` : `${n} half steps ${direction}`;
}

/** A and B use exactly the same slice of the recording and the same tone.
 * Keep the written register and audible voices of each guess. Apply the
 * current length and attack setting to both, even if A was chosen earlier. */
export function contrastCues(
  mode: Contrast,
  window: PitchWindow,
  rate: number,
  a: PitchGuess,
  b: PitchGuess,
): PitchCue[] {
  const part = (guess: PitchGuess) => {
    const chord = {
      held: guess.chord?.held ?? [],
      muted: guess.chord?.muted ?? [],
      skipAttack: b.chord?.skipAttack ?? false,
    };
    return chordCues(mode === "overlay" ? "together" : "after", { window, midi: guess.midi }, rate, chord);
  };
  const first = part(a);
  const nextAt = Math.max(...first.map((cue) => cue.start + cue.length)) + 0.45;
  return [...first, ...part(b).map((cue) => ({ ...cue, start: cue.start + nextAt }))];
}

export function guessNotes(guess: PitchGuess) {
  return guess.chord ? audibleNotes(guess.chord, guess.midi) : [guess.midi];
}
