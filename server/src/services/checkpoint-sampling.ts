import { type FamilyDef, hashSeed } from "@oak/content-kit";
import { bindFamily, DEFAULT_PROFILE, focusSeed, generateTrial } from "@oak/drills";

// Seeds 0–127 span every clap position on each of the four grids.
export const COUNT_SEED_RANGE = 128;

/** One sampler for each eligible family within a skill on this attempt.
 * The final interleave shuffles these draws before the learner sees them. */
export function checkpointSampler(
  family: FamilyDef,
  level: number,
  skill: string,
  targets: readonly string[],
  openCategories: readonly string[],
) {
  const remaining = new Set<string>();
  const claps: { beat: number; part: number }[] = [];
  return (seed: number) => {
    if (!remaining.size) for (const c of targets) remaining.add(c);
    // R08 includes the simple-meter foils as well as triple itself. A draw
    // of two foils would never actually ask the learner to recognize triple.
    const category =
      skill === "R08" && family.id === "fam.rhy.meter" && remaining.has("3/4")
        ? "3/4"
        : ([...remaining][seed % remaining.size] as string);
    remaining.delete(category);
    if (family.generator !== "rhythm-count")
      return { category, seed: focusSeed(family, level, category, seed) };

    // Count it has just one category per skill. Test the subdivision itself
    // and contrast it on another beat. In a sixteenth grid only e and a
    // require hearing anything finer than an eighth.
    const runtime = bindFamily(family);
    const beats = category === "compound" ? 2 : 4;
    const perBeat = category === "eighths" ? 2 : category === "sixteenths" ? 4 : 3;
    const used = claps.slice(Math.floor(claps.length / beats) * beats);
    const target = claps.length % 2 === 0;
    for (let i = 0; i < 2 * COUNT_SEED_RANGE; i++) {
      // Inspect the audible hit from the same generator as the player. Keep
      // the selected seed, so replay needs no sampling logic or prior items.
      // The final fixed sweep also covers every position on the current grids.
      const candidate =
        i === 0 ? seed : i < COUNT_SEED_RANGE ? hashSeed(seed, "clap", i) : i - COUNT_SEED_RANGE;
      const trial = generateTrial(
        runtime,
        { index: 0, family: family.id, category, level, seed: candidate },
        DEFAULT_PROFILE,
        openCategories,
      );
      const hit = trial.events.find((e) => e.s === "cp");
      if (!hit) break;
      const [n, d] = hit.onset;
      const slot = Math.round((n / d - 1) * beats * perBeat);
      const beat = Math.floor(slot / perBeat);
      const part = slot % perBeat;
      const subdivided = perBeat === 4 ? part % 2 === 1 : part !== 0;
      if (subdivided !== target) continue;
      if (used.some((c) => c.beat === beat)) continue;
      // On a third draw, use the other sixteenth or triplet syllable.
      if ((perBeat === 4 || (perBeat === 3 && target)) && part === claps.at(-2)?.part) continue;
      claps.push({ beat, part });
      return { category, seed: candidate };
    }
    throw new Error(`No matching clap in ${family.id}/${category}`);
  };
}
