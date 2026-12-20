import type { FamilyDef, FamilyState } from "@oak/api";
import { bindFamily, createRng, DEFAULT_PROFILE, GENERIC_INTERVALS } from "@oak/drills";
import { BLOCKED_INTRO_SETS } from "@oak/srs";
import { degreeSemitones, labelPitch } from "@oak/theory";
import { reviewCategories } from "./model.ts";
import { practicePiano } from "./piano-levels.ts";
import { notesPlan, targetMidisOf } from "./plans.ts";

const directions: Record<string, string> = {
  "from-tonic": "Up from home",
  "to-tonic": "Down to home",
  "any-up": "Up from any note",
  "any-down": "Down from any note",
  harmonic: "Both notes together",
};

/** Free practice has already checked the family's unlock and open level.
 * Respect the smaller introduction even when all seven sizes are open. */
export function intervalPreview(
  def: FamilyDef,
  level: number,
  state: Pick<FamilyState, "openCategories" | "blockedRemaining"> | undefined,
) {
  const params = def.levels[level - 1];
  if (def.id !== "fam.int.in-key" || !params || typeof params.shape !== "string") return null;
  const direction = directions[params.shape];
  if (!direction) return null;
  const open = state ?? { openCategories: params.categories, blockedRemaining: BLOCKED_INTRO_SETS };
  const seen = reviewCategories(def, level, open);
  // The opening examples and self-check use the smaller introductory
  // group. Explicit comparisons can cover any size open in free practice.
  const available = params.categories.filter((c) => open.openCategories.includes(c));
  const categories = available.filter((c) => seen.includes(c));
  if (!categories.length) return null;
  return { def, level, params, direction, categories, available, together: params.shape === "harmonic" };
}
export type IntervalPreviewSetup = NonNullable<ReturnType<typeof intervalPreview>>;

const HOME = 60;
const key = { tonic: "C", mode: "major" } as const;
const scale = [0, 2, 4, 5, 7, 9, 11, 12];
const clip = (label: string, midis: number[], beat = 0.85) => {
  const example = notesPlan(midis, beat, "piano", 0.65);
  for (const event of example.events) event.value.release = 0.04;
  return { label, example, gapSec: 0.15 };
};

function model(together: boolean, category: string, first: number, second: number, moved = false) {
  const notes = [first, second];
  const labels = notes.map((n) => labelPitch(n, key));
  const degrees = labels.map((p) => p.degree);
  const names = labels.map((p) => `${p.degree} (${p.syllable})`);
  const voices = together ? ["Lower", "Upper"] : ["First", "Second"];
  const pair = clip(together ? "Both notes together" : "The two notes", notes, together ? 1.4 : 0.85);
  if (together) {
    // The drill player preserves chords as written. Match these two solo
    // samples first so they keep their relative loudness when stacked.
    const balanced = practicePiano(pair.example);
    pair.example = {
      ...balanced,
      events: balanced.events.map((e) => ({ ...e, at: 0 })),
      durationSec: balanced.durationSec / 2,
    };
  }
  const interval = GENERIC_INTERVALS[category];
  return {
    category,
    moved,
    degrees,
    answer: `${names.join(together ? " and " : " then ")} · ${interval}`,
    home: clip("Home · C", [HOME]),
    pair,
    voices: notes.map((n, i) => clip(`${voices[i]} note alone`, [n])),
    comparisons: notes.map((n, i) => clip(`Home, then the ${voices[i]?.toLowerCase()} note`, [HOME, n])),
    walks: notes.map((n, i) => {
      const semis = degreeSemitones(labelPitch(n, key).degree);
      const distance = n === HOME + 12 ? 12 : semis;
      const steps = scale
        .filter((s) => s <= distance)
        .reverse()
        .map((s) => n - distance + s);
      return clip(
        distance ? `${voices[i]} note down to home` : `${voices[i]} note is already home`,
        steps,
        0.49,
      );
    }),
  };
}

/** Start on familiar sounds. The octave is another 1, never degree 8. */
export function intervalModels(preview: IntervalPreviewSetup) {
  const down = preview.params.shape === "to-tonic" || preview.params.shape === "any-down";
  const examples = (["i3", "i5", "i8"] as const)
    .filter((c) => preview.categories.includes(c))
    .map((category) => {
      const high = HOME + ({ i3: 4, i5: 7, i8: 12 } as const)[category];
      return model(preview.together, category, down ? high : HOME, down ? HOME : high);
    });
  if (
    preview.params.shape !== "from-tonic" &&
    preview.params.shape !== "to-tonic" &&
    preview.categories.includes("i5")
  ) {
    // Both voices rise a scale step, so the distance stays a fifth.
    examples.push(model(preview.together, "i5", down ? 69 : 62, down ? 62 : 69, true));
  }
  return examples;
}

/** Optional ascending contrasts. The two pairs have identical starts,
 * durations and sound. Replay just their endings to hear the difference. */
export function intervalContrasts(preview: IntervalPreviewSetup) {
  if (preview.level !== 1 || preview.params.shape !== "from-tonic") return [];
  const choices = [
    [3, 4, "The 4th (fa) lands a half step above the 3rd (mi)."],
    [5, 8, "The 5th lands on sol. The octave lands back on do, higher."],
    [6, 7, "The 7th (ti) is a whole step above the 6th (la) and a half step below high do."],
  ] as const;
  return choices.flatMap(([low, high, hint]) => {
    if (![low, high].every((n) => preview.available.includes(`i${n}`))) return [];
    const names = [low, high].map((n) => (n === 8 ? "octave" : n === 3 ? "3rd" : `${n}th`));
    const notes = [low, high].map((n) => HOME + (scale[n - 1] as number));
    const pairs = notes.map((n, i) => {
      const { degree, syllable } = labelPitch(n, key);
      return clip(`${names[i]} · 1 (do) then ${degree} (${syllable})`, [HOME, n]);
    });
    return [{ label: names.join(" then "), names, pairs, endings: clip("The two endings", notes), hint }];
  });
}

/** A disposable draw in C major with the chosen level's interval shape.
 * No session, saved question, learner profile or review seed is involved. */
export function intervalChallenge(
  preview: IntervalPreviewSetup,
  seed: number,
  last?: string,
  recent: readonly string[] = [],
) {
  const rng = createRng(seed);
  const fixed = preview.params.shape === "from-tonic" || preview.params.shape === "to-tonic";
  // When either voice can move, vary the degrees as well as the distance.
  // Anchored pairs and small introductions have too few answers to do this.
  let item = drawPair(preview, rng, last);
  if (!fixed && preview.categories.length > 2) {
    for (let i = 0; i < 24 && recent.includes(item.answer); i++) item = drawPair(preview, rng, last);
  }
  return item;
}

function drawPair(preview: IntervalPreviewSetup, rng: ReturnType<typeof createRng>, last?: string) {
  const { def, params, level, categories } = preview;
  const fresh = categories.filter((c) => c !== last);
  const category = rng.pick(fresh.length ? fresh : categories);
  const trial = bindFamily(def).generate(
    rng,
    { ...params, keys: "C", instruments: ["snd.piano"] },
    level,
    DEFAULT_PROFILE,
    { category, openCategories: categories },
  );
  const [a, b] = targetMidisOf(trial);
  if (a === undefined || b === undefined) throw new Error("Missing interval pair");
  const fixed = params.shape === "from-tonic" || params.shape === "to-tonic";
  const shift = fixed ? HOME - Math.min(a, b) : 0;
  return model(preview.together, category, a + shift, b + shift);
}
