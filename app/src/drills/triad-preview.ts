import type { FamilyDef, FamilyState } from "@oak/api";
import type { AudioPlan } from "@oak/drills";
import { chordNotes, chordOf, chordSpelling } from "@oak/theory";

const contrasts = [
  {
    first: "maj",
    second: "min",
    voice: 1,
    title: "Major and minor",
    hint: "The 3rd drops a half step in minor. The root and 5th stay put.",
  },
  {
    first: "min",
    second: "dim",
    voice: 2,
    title: "Minor and diminished",
    hint: "Keep the minor 3rd. The 5th drops a half step in diminished.",
  },
  {
    first: "maj",
    second: "aug",
    voice: 2,
    title: "Major and augmented",
    hint: "Keep the major 3rd. The 5th rises a half step in augmented.",
  },
] as const;
type Pair = (typeof contrasts)[number];
const names = { maj: "major", min: "minor", dim: "diminished", aug: "augmented" };

/** The learner can opt into a contrast from a finished lesson even when
 * starting at an easier level. The opening pair always belongs to that level. */
export function triadPreview(
  def: FamilyDef,
  level: number,
  state: Pick<FamilyState, "openCategories"> | undefined,
  completed: ReadonlySet<string>,
) {
  if (def.id !== "fam.chd.quality-triad") return null;
  const current = def.levels[level - 1]?.categories;
  if (!current) return null;
  const open =
    state?.openCategories ?? def.categories.filter((c) => completed.has(c.unlockAt)).map((c) => c.id);
  const pairs = contrasts.filter((c) => open.includes(c.first) && open.includes(c.second));
  const initial = pairs.filter((c) => current.includes(c.first) && current.includes(c.second)).at(-1);
  return initial ? { pairs, initial, extra: pairs.filter((c) => !current.includes(c.second)) } : null;
}
export type TriadPreviewSetup = NonNullable<ReturnType<typeof triadPreview>>;

/** Independent piano models. Like the introductory drill, double the root on top.
 * The stripped-down version drops every note except the root and moving voice. */
export function triadExamples(pair: Pair, root: "C" | "D") {
  const voice = pair.voice === 1 ? "3rd" : "5th";
  const model = (quality: keyof typeof names) => {
    const chord = chordOf(root, quality);
    const bass = 48 + chord.rootPc;
    const notes = [...chordSpelling(quality).intervals, 12].map((i) => bass + i);
    const label = `${root} ${names[quality]}`;
    const clip = (label: string, focus = false) => {
      const example: AudioPlan = {
        events: notes.flatMap((note, i) => {
          if (focus && i !== 0 && i !== pair.voice) return [];
          const at = focus && i === pair.voice ? 0.48 : 0;
          return [{ at, dur: 1.28 - at, value: { s: "piano", note, gain: 0.62, release: 0.06 } }];
        }),
        preload: ["piano"],
        durationSec: 1.42,
      };
      return { label, example, gapSec: 0.27 };
    };
    const spelling = chordNotes(chord).map((n) => n.replace("b", "♭").replace("#", "♯"));
    return { spelling, whole: clip(label), focus: clip(`${voice} in ${label}`, true) };
  };
  const first = model(pair.first);
  const second = model(pair.second);
  return {
    pair,
    root,
    voice,
    first,
    second,
    whole: [first.whole, second.whole],
    focus: [first.focus, second.focus],
  };
}
