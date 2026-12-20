import type { Trial } from "@oak/content-kit";
import { parsePc } from "./kernel.ts";

/** What the learner actually has to recognise or produce. A new category,
 * distractor order, octave on a pitch-class keyboard or backing instrument
 * does not by itself make a new question. */
export function stimulusId({ family, params: p, events, expected }: Trial): string {
  if (family === "fam.chd.spell" && typeof p.root === "string")
    return JSON.stringify([parsePc(p.root).pc, p.quality]);
  if (family === "fam.rhy.pulse") return JSON.stringify([p.groove, Math.round(Number(p.bpm) / 5)]);
  if (!events.length) {
    if (p.pcOnly && expected.midi?.length) return JSON.stringify(expected.midi.map((m) => m % 12));
    // Keep distinct questions sharing one answer (G can be a fifth above C
    // or a fourth below it). The correct option, not its position, is stable.
    return JSON.stringify([p.prompt, expected]);
  }
  // An ear question may share a cadence but ask for a different sung pitch,
  // marked beat or effect. Tempo and velocity jitter are not new melodies.
  const attacks = events.map((e) => `${e.onset}:${e.dur}:${e.midi ?? e.drum ?? e.s}`).sort();
  const sung = Array.isArray(p.singTargets) ? p.singTargets.map((t) => t.midi) : null;
  return JSON.stringify([
    p.meter,
    p.grouping,
    attacks,
    sung,
    p.markedBeat,
    p.markedBar,
    p.targetBar,
    p.chromaticBar,
    p.controlsByBar,
    p.sounds,
  ]);
}
