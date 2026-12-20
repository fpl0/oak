import type { FamilyDef, FamilyState } from "@oak/api";
import {
  type AudioPlan,
  bindFamily,
  DEFAULT_PROFILE,
  generateTrial,
  isContextCategory,
  trialAudio,
} from "@oak/drills";
import { BLOCKED_INTRO_SETS } from "@oak/srs";
import { degreeSemis, tonicMidi } from "../answers/scale.ts";
import { reviewCategories } from "./model.ts";
import { keyName, passiveCaption } from "./passive.ts";
import { keyOfTrial, notesPlan } from "./plans.ts";

/** Match the selected practice level's introduction, even when other categories are already unlocked. */
export function majorPreview(
  def: FamilyDef,
  level: number,
  state: Pick<FamilyState, "openCategories" | "blockedRemaining"> | undefined,
  completed: ReadonlySet<string>,
) {
  if (def.id !== "fam.deg.fet-major") return null;
  const open =
    state?.openCategories ?? def.categories.filter((c) => completed.has(c.unlockAt)).map((c) => c.id);
  const review = reviewCategories(def, level, {
    openCategories: open,
    blockedRemaining: state?.blockedRemaining ?? BLOCKED_INTRO_SETS,
  });
  const categories = [
    ...(def.levels[level - 1]?.categories ?? []),
    ...review.filter(isContextCategory),
  ].filter((c) => open.includes(c) && review.includes(c));
  return {
    categories,
    compare: categories.includes("deg.1") && categories.includes("deg.5"),
    third: categories.includes("deg.3"),
    numbersOnly: !categories.includes("ctx.solfege"),
  };
}
export type MajorPreview = NonNullable<ReturnType<typeof majorPreview>>;

// The drill's C major I–IV–V–I voicing and early piano register, independent of any set or trial.
// Keep a tiny gap after each attack so the held keys do not ring under the next comparison.
function cadence(): AudioPlan {
  const beat = 60 / 103;
  const chords = [
    [48, 64, 67, 72],
    [41, 69, 72, 77],
    [43, 71, 74, 79],
    [48, 64, 67, 72],
  ];
  return {
    events: chords.flatMap((chord, i) =>
      chord.map((note) => ({
        at: i * beat,
        dur: beat - 0.07,
        value: { s: "piano", note, gain: 0.58, release: 0.055 },
      })),
    ),
    durationSec: 4 * beat,
    preload: ["piano"],
  };
}

export function anchorExamples(third: boolean) {
  const clip = (label: string, hint: string, notes: number[]) => {
    const example = notesPlan(notes, 0.75);
    for (const ev of example.events) ev.value.release = 0.05;
    return { label, hint, example, gapSec: 0.32 };
  };
  const home = clip("Home alone", "", [60]);
  const pairs = [
    clip("1 to 1", "Home repeats at exactly the same pitch.", [60, 60]),
    clip("1 to 5", "Listen for the leap. It stops short of the higher home.", [60, 67]),
    clip("1 to higher 1", "A bigger leap lands on home again, one octave up.", [60, 72]),
  ];
  if (third) pairs.push(clip("1 to 3", "A shorter jump. Play 1 to 5 next to hear the difference.", [60, 64]));
  return {
    home,
    pairs,
    all: [{ label: "Chords in C major", hint: "", example: cadence(), gapSec: 0.42 }, ...pairs],
  };
}

// A disposable first-level example. Never read a live set's seed or pending items.
export function anchorChallenge(def: FamilyDef, preview: MajorPreview, seed: number, pick: number) {
  const choices = preview.third ? ["deg.1", "deg.3", "deg.5"] : ["deg.1", "deg.5"];
  const category = choices[pick % choices.length] ?? "deg.1";
  const trial = generateTrial(
    bindFamily(def),
    { family: def.id, category, level: 1, seed, index: 0 },
    DEFAULT_PROFILE,
    preview.categories,
  );
  const key = keyOfTrial(trial);
  const { cue, stimulus } = trialAudio(trial);
  const target = Number(stimulus.events[0]?.value.note);
  if (!cue || !key || !Number.isFinite(target)) throw Error("Missing major-key comparison");
  // Keep the tonic in the same fixed register as the first listening level.
  // Depending on the key, mi and sol can be below this pitch.
  const home = tonicMidi(key.tonic);
  const clip = (label: string, example: AudioPlan) => {
    for (const ev of example.events) {
      ev.dur = Math.min(ev.dur, Math.max(0.05, example.durationSec - ev.at - 0.07));
      ev.value.release = 0.05;
    }
    return { label, hint: "", example, gapSec: 0.23 };
  };
  const full = [
    clip("Home", notesPlan([home], 0.76)),
    clip("Chords", cue),
    clip("Last note", notesPlan([target], 0.92)),
  ];
  const pair = clip("Home and target", notesPlan([home, target], 0.82));
  const scale = ["1", "2", "3", "4", "5", "6", "7"].map(degreeSemis);
  const fromHome =
    target < home
      ? [
          0,
          ...scale
            .slice(1)
            .reverse()
            .map((s) => s - 12),
        ]
      : [...scale, 12];
  const walk = fromHome.filter((s) => Math.abs(s) <= Math.abs(target - home)).map((s) => home + s);
  const steps = clip("By step from home", notesPlan(walk, 0.51));
  const direction = target < home ? "below" : "above";
  const hint =
    target === home
      ? "The last note repeats home."
      : Math.abs(target - home) === 12
        ? "Home again, one octave higher."
        : `This time it sounds ${direction} the home note you heard.`;
  return {
    key: keyName(key) ?? "C major",
    full,
    pair,
    steps,
    hint,
    caption: passiveCaption(trial, false, preview.numbersOnly).caption,
  };
}
