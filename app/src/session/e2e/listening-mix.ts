import { renderPiece } from "@oak/strudel/offline";
import { bpmToCps } from "@oak/theory";
import { puzzles } from "../../listen/rebuild/puzzles.ts";
import { score } from "../../listen/rebuild/score.ts";
import { studies, take } from "../../listen/studies.ts";
import type { StarterSong } from "../../studio/templates.ts";

// Use the shipped instruments and voicings. The .gain() arguments alone
// cannot tell us how a quiet sample competes with a five-note chord.
async function attacks(song: StarterSong) {
  const { left, right, sampleRate, cps } = await renderPiece({
    code: song.code,
    defaultCps: bpmToCps(song.bpm, song.meter),
    loopBars: song.bars,
    key: song.key,
  });
  return Array.from({ length: song.bars }, (_, bar) => {
    const from = Math.round((bar / cps + 0.008) * sampleRate);
    const length = Math.round(0.18 * sampleRate);
    let power = 0;
    for (let i = from; i < from + length; i++) power += (left[i] ?? 0) ** 2 + (right[i] ?? 0) ** 2;
    return 10 * Math.log10(power / (2 * length));
  });
}

export async function openingBalance(unit: string) {
  const study = studies.find((s) => s.unit === unit);
  const puzzle = puzzles.get(unit);
  if (!study || !puzzle) throw new Error("Missing listening study");
  const band = await attacks(take({ ...study, lines: ["", ""] }, false));
  const compare: number[] = [];
  for (const changed of [false, true]) {
    const melody = await attacks(take(study, changed, true));
    compare.push(...melody.map((n, i) => n - Number(band[i])));
  }
  // The rebuild and writing modes share a band. The opening is fixed
  // before the first gap, so any legal combination will do.
  const choices = puzzle.slots.map((slot) => slot.choices[0] ?? "");
  const part = await attacks(score(puzzle, choices, "solo"));
  const backing = await attacks(score(puzzle, [], "band"));
  return { compare, rebuild: Number(part[0]) - Number(backing[0]) };
}
