import type { DrillTrialRecord, Trial } from "@oak/api";
import { barPosition, METERS } from "@oak/theory";

/** Read the spoken counts from the sounded second bar, including triplets and 6/8. */
export function countReview(trial: Trial<unknown>) {
  if (trial.family !== "fam.rhy.count") return null;
  const meter = trial.params.meter === "6/8" ? "6/8" : "4/4";
  const attack = trial.events.find((e) => e.track === "perc");
  if (!attack) return null;
  const target = barPosition(attack.onset, meter);
  const ticks = trial.events
    .filter((e) => e.track === "hats")
    .map((e) => barPosition(e.onset, meter))
    .filter((p) => p.bar === target.bar)
    .sort((a, b) => a.beat - b.beat)
    .map(({ beat, label }, index) => ({
      beat: Math.floor(beat),
      label: label.replace("-", ""),
      word: label.replace(/^\d+-?/, "") || label,
      index,
    }));
  const clap = ticks.findIndex((t) => t.label === target.label.replace("-", ""));
  const hit = ticks[clap];
  if (!hit) return null;
  const where =
    hit.label === hit.word
      ? `beat ${hit.beat}`
      : `the “${hit.word === "&" ? "and" : hit.word}” of beat ${hit.beat}`;
  const groups = Array.from({ length: METERS[meter].unitsPerBar }, (_, i) =>
    ticks.filter((t) => t.beat === i + 1),
  );
  return { groups, clap, steps: ticks.length, where };
}

/** Use context time so a delayed frame never pushes later counts off the beat. */
export function countPosition(steps: number, elapsed: number, cps: number) {
  const n = Math.floor(elapsed * cps * steps + 1e-8);
  if (elapsed < 0 || n >= 2 * steps) return null;
  return { bar: n < steps ? 1 : 2, step: n % steps };
}

const grids = [
  ["eighths", "4/4", 8, "1 and 2 and"],
  ["sixteenths", "4/4", 16, "1 e and a, 2 e and a"],
  ["triplets", "4/4", 12, "1 trip let, 2 trip let"],
  ["compound", "6/8", 6, "1 la li, 2 la li"],
] as const;

/** Compare chosen positions within one bar. The options can wrap around
 * the bar line, and the same label can be a different distance on another grid. */
export function countPattern(records: readonly DrillTrialRecord[]) {
  let adjacent = null;
  for (const [category, meter, steps, words] of grids) {
    const misses = records.filter(
      (r) =>
        r.familyId === "fam.rhy.count" &&
        r.category === category &&
        r.params.meter === meter &&
        !r.correct &&
        !r.revealed &&
        !r.response.skipped &&
        r.response.answer?.choice?.length === 1,
    );
    if (misses.length < 3) continue;
    const labels = Array.from({ length: steps }, (_, i) =>
      barPosition([i, steps], meter).label.replace("-", ""),
    );
    const offsets = misses.map((r) => {
      if (!r.confusion || r.response.answer?.choice?.[0] !== r.confusion[1]) return null;
      const heard = labels.indexOf(r.confusion[0]);
      const picked = labels.indexOf(r.confusion[1]);
      return heard < 0 || picked < 0 ? null : picked - heard;
    });
    // At least three first choices and a strict majority of that grid's misses.
    for (const offset of [1, -1]) {
      const n = offsets.filter((d) => d === offset).length;
      if (n >= 3 && n * 2 > misses.length)
        return { category, words, n, misses: misses.length, direction: offset > 0 ? "later" : "earlier" };
    }
    // Both sides of the clap. Keep looking for a stronger directional pattern
    // on another grid, without treating bar-end wraparound as adjacent.
    if (offsets.every((d) => d === -1 || d === 1) && (!adjacent || adjacent.misses < misses.length))
      adjacent = { category, words, n: misses.length, misses: misses.length, direction: null };
  }
  return adjacent;
}
