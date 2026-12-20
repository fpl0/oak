import type { NEvent } from "@oak/content-kit";
import type { RenderedPiece } from "@oak/strudel/offline";

export type RhythmProject = "RC1" | "RC2" | "C0";
export type FourBars = Pick<RenderedPiece, "left" | "right" | "sampleRate" | "cps">;

export const question = {
  C0: "Which drum will you hear first when the music comes back?",
  RC1: "Keep the sixteenths going in your head. Will the kick and bass land with your clap?",
  RC2: "Keep the two-bar clave going in your head. Which side will you hear when the music returns?",
};

// The return is the fourth bar as written, even when its first note waits.
// Read the notes of the first pass, which may be shorter than four bars.
export function listenAgain(project: RhythmProject, notes: readonly NEvent[], bars: number): string {
  const fourth = 3 % bars;
  const attacks = notes.filter((n) => n.gain > 0 && Math.floor(n.onset[0] / n.onset[1]) === fourth);
  if (!attacks.length)
    return "Your fourth bar has no new hits. Try clapping a rhythm there, then play the opening again.";
  if (project === "RC2")
    return "In son clave 3–2, the two strokes of bar 4 fall on beats 2 and 3. Can you clap beat 1 and then tap those strokes?";
  const onOne = attacks.some((n) => n.onset[0] === fourth * n.onset[1]);
  if (!onOne)
    return "Your parts come in after beat 1. Keep clapping the beat and listen for the space before the first sound.";
  return project === "RC1"
    ? "Play all four bars. Whisper “one e and a” on each beat. Keep that spacing through the gap."
    : "Play all four bars. Did your clap come before, with or after the first hit in bar 4?";
}

/** Keep only the four bars needed for both listens. Most drafts are rendered
 * as four bars directly. An explicit short arrange() has its own loop length. */
export function opening(piece: FourBars & { bars: number }): FourBars {
  const { sampleRate, cps } = piece;
  const frame = (bar: number) => Math.round((bar * sampleRate) / cps);
  // A short written loop must not multiply the renderer’s ten-minute safety limit.
  if (!Number.isFinite(cps) || cps <= 0 || 4 / cps > 600) throw new RangeError("Check the tempo.");
  const channel = (src: Float32Array) => {
    const out = new Float32Array(frame(4));
    for (let bar = 0; bar < 4; bar++) {
      const first = frame(bar % piece.bars);
      out.set(src.subarray(first, first + frame(bar + 1) - frame(bar)), frame(bar));
    }
    return out;
  };
  return { left: channel(piece.left), right: channel(piece.right), sampleRate, cps };
}

/** Silence a whole bar of the finished mix. Neither a held note nor the room
 * can give away the pulse. Fade outside the gap so both boundaries stay on
 * the audio clock, independent of how often the screen can redraw. */
export function rehearsalChannel(src: Float32Array, { sampleRate, cps }: FourBars, gap: boolean) {
  const out = src.slice();
  const edge = Math.min(Math.round(0.003 * sampleRate), Math.floor(src.length / 8));
  const fadeOut = (end: number) => {
    for (let i = 0; i < edge; i++) {
      const j = end - 1 - i;
      out[j] = (out[j] ?? 0) * (i / edge);
    }
  };
  fadeOut(out.length);
  if (gap) {
    const start = Math.round((2 * sampleRate) / cps);
    const end = Math.round((3 * sampleRate) / cps);
    fadeOut(start);
    out.fill(0, start, end);
    // A very short ramp keeps the attack of a kick right on one.
    const rise = Math.ceil(edge / 10);
    for (let i = 0; i < rise; i++) out[end + i] = (out[end + i] ?? 0) * ((i + 1) / rise);
  }
  return out;
}
