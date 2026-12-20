import type { OakStrudel } from "@oak/strudel";
import { midiToFreq } from "@oak/theory";
import { pitchBalance } from "./bass-level.ts";
import {
  type Audition,
  type ChordTry,
  chordCues,
  contrastCues,
  octaveHigher,
  type PitchChoice,
  type PitchGuess,
  pitchCues,
} from "./pitch-pair.ts";
import type { PitchWindow } from "./pitch-window.ts";
import type { RecordingFocus } from "./recording-focus.ts";
import { recordingStudy } from "./recording-study.ts";

export const NOTE_TONES = ["Soft", "Bright", "Pure", "Keys"] as const;
export type NoteTone = (typeof NOTE_TONES)[number];

export type { Audition } from "./pitch-pair.ts";

/** Attack and release durations for a reference cue, clamped so `0 < a <= length - r < length`. */
export function referenceEnvelope(tone: NoteTone, length: number): { a: number; r: number } {
  const a = Math.min(tone === "Keys" ? 0.006 : 0.014, length * 0.25);
  const r = Math.min(0.09, Math.min(Math.max(0.005, length - a - 0.005), Math.max(0, length - a)));
  return { a, r };
}

/** The cue with maximum `start + length`, so `onended` never cuts off a longer earlier cue. */
export function lastEndingCue<T extends { start: number; length: number }>(sequence: readonly T[]): T | null {
  let last: T | null = null;
  for (const cue of sequence) {
    if (!last || cue.start + cue.length >= last.start + last.length) last = cue;
  }
  return last;
}

/** Independent of the stretch loop. Keep the fine tuning and filter the same
 * part of the original spectrum even in the optional higher comparison. */
export function auditionPitch(
  oak: OakStrudel,
  buffer: AudioBuffer,
  window: PitchWindow,
  o: {
    midi: number;
    mode: Audition;
    kept?: PitchChoice;
    first?: PitchGuess;
    chord?: ChordTry;
    tone: NoteTone;
    focus: RecordingFocus;
    cents: number;
    raiseBass: boolean;
    onEnd(): void;
  },
) {
  const { ctx } = oak;
  const raised = o.focus === "low" && o.raiseBass;
  return recordingStudy(
    oak,
    buffer,
    "transcribe-pitch",
    window.label,
    o.focus,
    o.cents,
    raised ? 1 : 0,
    o.onEnd,
    ({ sources, levels, input, stop }) => {
      const rate = 2 ** (o.cents / 1200);
      const here = { window, midi: o.midi };
      const cues =
        o.first && (o.mode === "separate" || o.mode === "overlay")
          ? contrastCues(o.mode, window, rate, o.first, { midi: o.midi, chord: o.chord ?? null })
          : o.chord
            ? chordCues(o.mode, here, rate, o.chord)
            : pitchCues(o.mode, here, rate, o.kept);
      // Measure the exact cuts, including Skip the attack, before raising
      // bass by replaying each cut twice. A and B share the same gain.
      const spans = new Map<number, { startS: number; endS: number }>();
      for (const cue of cues) {
        if (cue.kind === "recording")
          spans.set(cue.offset, { startS: cue.offset, endS: cue.offset + cue.length * rate });
      }
      const balance =
        o.mode === "alone"
          ? { recording: 1, reference: 1 }
          : pitchBalance(buffer, [...spans.values()], o.focus);
      const sequence = raised ? octaveHigher(cues) : cues;
      const lastCue = lastEndingCue(sequence);
      const when = ctx.currentTime + 0.055;
      for (const cue of sequence) {
        const start = when + cue.start;
        const end = start + cue.length;
        const level = ctx.createGain();
        levels.push(level);
        level.gain.setValueAtTime(0, start);
        if (cue.kind === "recording") {
          const clip = ctx.createBufferSource();
          sources.push(clip);
          const fade = Math.min(0.008, cue.length / 4);
          clip.buffer = buffer;
          clip.playbackRate.value = raised ? 2 * rate : rate;
          clip.connect(level).connect(input);
          const overlay = sequence.some(
            (other) =>
              other.kind === "reference" &&
              other.start <= cue.start &&
              other.start + other.length > cue.start,
          );
          const volume = balance.recording * (overlay ? 0.5 : 1);
          level.gain.linearRampToValueAtTime(volume, start + fade);
          level.gain.setValueAtTime(volume, end - fade);
          level.gain.linearRampToValueAtTime(0, end);
          if (cue === lastCue) clip.onended = stop;
          clip.start(start, cue.offset);
          clip.stop(end);
          continue;
        }
        const note = ctx.createOscillator();
        sources.push(note);
        if (o.tone === "Keys") {
          const partials = Float32Array.of(0, 1, 0.27, 0.12, 0.02, 0.08);
          note.setPeriodicWave(ctx.createPeriodicWave(new Float32Array(partials.length), partials));
        } else if (o.tone === "Bright") {
          // A short, brass-like buzz. Strong fundamental, with the second
          // and third partials loud enough to bridge to brighter soloists.
          const partials = Float32Array.of(0, 1, 0.62, 0.5, 0.31, 0.26, 0.19, 0.12, 0.06);
          note.setPeriodicWave(ctx.createPeriodicWave(new Float32Array(partials.length), partials));
        } else {
          note.type = o.tone === "Pure" ? "sine" : "triangle";
        }
        note.frequency.value = midiToFreq(cue.midi);
        note.connect(level).connect(oak.master.input);
        const amplitude =
          balance.reference *
          0.19 *
          (cue.level ?? (o.mode === "together" ? 0.5 : 1)) *
          (o.tone === "Pure" ? 0.85 : 1);
        const { a, r } = referenceEnvelope(o.tone, cue.length);
        level.gain.linearRampToValueAtTime(amplitude, start + a);
        if (o.tone === "Keys" && end - r > start + a)
          level.gain.exponentialRampToValueAtTime(Math.max(0.00001, amplitude * 0.38), end - r);
        else level.gain.setValueAtTime(amplitude, end - r);
        level.gain.linearRampToValueAtTime(0, end);
        if (cue === lastCue) note.onended = stop;
        note.start(start);
        note.stop(end);
      }
    },
  );
}
