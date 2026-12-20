import type { Exercise, LearnerProfile, Trial } from "@oak/api";
import { createRng, hashString, type Rng, stimulusId } from "@oak/drills";

/** Cover the pool before repeating categories, giving new material a place in a short set.
 * Shuffle the whole allocation. A round at a time gives away every second binary question. */
function categoriesFor(
  first: string,
  pool: readonly string[],
  introduced: readonly string[],
  count: number,
  rng: Rng,
): string[] {
  const fresh = new Set(introduced);
  const rest = rng
    .shuffle(pool.filter((c) => c !== first))
    .sort((a, b) => Number(fresh.has(b)) - Number(fresh.has(a)));
  while (rest.length < count - 1) rest.push(...rng.shuffle(pool));
  const slots = rest.slice(0, count - 1);
  let order = [first, ...slots];
  if (pool.length > 1)
    for (let i = 0; i < 24; i++) {
      order = [first, ...rng.shuffle(slots)];
      const run = order.some((c, j) => c === order[j - 1] && c === order[j - 2]);
      const alternating = pool.length === 2 && count >= 4 && order.every((c, j) => c !== order[j - 1]);
      if (!run && !alternating) break;
    }
  return order;
}

interface EarSet {
  exercise: Exercise;
  id: string;
  count: number;
  series: number;
  profile: LearnerProfile;
  open: readonly string[];
  pool: readonly string[];
  introduced: readonly string[];
  /** Alternate skills within the same type of listening question, such as locating and naming chords. */
  questions?: readonly string[];
  draw: (seed: number) => Trial;
  openingSeed: number;
}

// Keep only the current batch per exercise. Repainting a lesson or editing an answer
// must not generate the earlier bars again. The cache is never needed for correctness.
const batches = new WeakMap<Exercise, { signature: string; trials: Trial[] }>();

/** Plan in bounded batches so extra practice never needs to replay a whole lesson history.
 * The chosen seed encodes the category by the same modulo as stepTrialSource. Previous
 * trials only rank candidates, so the exact question can be restored from its seed alone. */
export function earTrial(set: EarSet): Trial {
  const { exercise, id, count, series, pool, draw } = set;
  const batch = Math.floor(series / count);
  const index = series % count;
  const signature = JSON.stringify([id, count, batch, set.profile, set.open, pool]);
  const cached = batches.get(exercise);
  if (cached?.signature === signature) return cached.trials[index] as Trial;

  const rng = createRng(hashString(`${id}|ear|${batch}`));
  // Keep the original opening for an exercise already in progress.
  const first = draw(batch === 0 ? set.openingSeed : rng.seed);
  if (!pool.length) return first;
  const order = categoriesFor(first.category, pool, set.introduced, count, rng);
  const forms = set.questions;
  const questions = forms?.length
    ? rng.shuffle(
        order
          .slice(1)
          .map((_, i) => forms[(i + 1 + forms.indexOf(String(first.params.question))) % forms.length]),
      )
    : [];
  const trials = [first];
  const seen = [stimulusId(first)];
  for (const category of order.slice(1)) {
    const offset = pool.indexOf(category);
    const previous = trials.at(-1) as Trial;
    let best: Trial | undefined;
    let least = Infinity;
    const question = questions[trials.length - 1];
    for (let i = 0; i < (question ? 32 : 8); i++) {
      const seed = rng.int(0, Math.floor((0xffffffff - offset) / pool.length)) * pool.length + offset;
      const candidate = draw(seed);
      const stimulus = stimulusId(candidate);
      const adjacent = seen.at(-1) === stimulus;
      const sameKey =
        candidate.params.key !== undefined &&
        JSON.stringify(candidate.params.key) === JSON.stringify(previous.params.key);
      // Some rhythm categories have only one written pattern. Vary the pulse
      // when the same pattern needs to sound twice in a row.
      const samePulse = adjacent && Math.abs(candidate.cps / previous.cps - 1) < 0.05;
      const score =
        32 * Number(question !== undefined && candidate.params.question !== question) +
        8 * Number(adjacent) +
        4 * Number(sameKey) +
        2 * Number(samePulse) +
        seen.filter((s) => s === stimulus).length;
      if (score < least) {
        best = candidate;
        least = score;
      }
      if (!score) break;
    }
    trials.push(best as Trial);
    seen.push(stimulusId(best as Trial));
  }
  batches.set(exercise, { signature, trials });
  return trials[index] as Trial;
}
