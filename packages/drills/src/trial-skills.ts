import type { FamilyDef, SkillRef } from "@oak/content-kit";
import { CHANGES_OF, SOUND_CHANGES } from "./gen/sound.ts";

/** A category can mix different questions. Classify the generated sound or chord, not
 * all the topics a learner might encounter across the family's lifetime. */
export function trialMarks(
  family: FamilyDef,
  category: string,
  params: Record<string, unknown>,
  credit: number,
  choices?: readonly string[],
): { ref: SkillRef; score: number }[] {
  const skill = (id: string) => family.categories.find((c) => c.id === id)?.skill;
  const one = (id: string) => {
    const c = family.categories.find((c) => c.id === id);
    if (!c?.skill) return [];
    return [c.skill, ...(c.alsoSkills ?? [])].map((ref) => ({ ref, score: credit }));
  };
  if (family.id === "fam.har.bass" && category === "lines") {
    // The full line is one hearing mark. The two-note movements offer
    // separate evidence only when their notes were both identified.
    const [hearing, fifth, approach] = one(category);
    if (!hearing) return [];
    const marks = [hearing];
    const { moves, bassHits } = params;
    if (!Array.isArray(moves) || !moves.length) return marks;
    const count = 2 * moves.length;
    // Old partial rows don't identify the missed notes. All-correct
    // and all-incorrect rows still identify every position.
    const hits =
      Array.isArray(bassHits) &&
      bassHits.length === count &&
      bassHits.every((b) => typeof b === "boolean") &&
      bassHits.filter(Boolean).length / count === credit
        ? bassHits
        : credit === 0 || credit === 1
          ? Array<boolean>(count).fill(credit === 1)
          : null;
    if (!hits) return marks;
    for (const [move, target] of [
      ["fifth", fifth],
      ["approach", approach],
    ] as const) {
      if (!target) continue;
      const positions = moves.flatMap((m, i) => (m === move ? [2 * i + 1] : []));
      if (!positions.length) continue;
      // The fifth follows its root. The approach leads into the next
      // root, including the first chord when the four-bar loop repeats.
      const correct = positions.filter((i) => hits[i] && hits[move === "fifth" ? i - 1 : (i + 1) % count]);
      marks.push({ ref: target.ref, score: correct.length / positions.length });
    }
    return marks;
  }
  if (family.id === "fam.chd.spell" && category === "triads") {
    if (params.quality === "maj" || params.quality === "min") return one("triad-naturals");
    if (params.quality === "dim" || params.quality === "aug") return one(category);
    return [];
  }
  if (family.id === "fam.int.spell" && category === "accidental-roots") {
    if (typeof params.interval !== "string") return [];
    return one(/^[Ad]/.test(params.interval) ? "tritone" : category);
  }
  if (family.id === "fam.snd.params" && category === "two-changes") {
    const [a, b] = Array.isArray(params.controlsByBar) ? params.controlsByBar : [];
    if (!a || !b) return [];
    const marks: { ref: SkillRef; score: number }[] = [];
    for (const [id, ids] of Object.entries(CHANGES_OF)) {
      const ref = skill(id);
      if (!ref) continue;
      for (const choice of ids) {
        const c = SOUND_CHANGES[choice];
        if (!c || a[c.internal] !== c.from || b[c.internal] !== c.to) continue;
        // The verdict still requires both changes. A mixed answer can show
        // that the listener recognised reverb but missed the envelope.
        const score = choices?.length === 2 ? Number(choices.includes(choice)) : credit;
        marks.push({ ref, score });
      }
    }
    return marks;
  }
  // An unrecognised old category in a split family cannot demonstrate every current skill.
  return family.categories.some((c) => c.skill)
    ? one(category)
    : family.skills.map((s) => ({ ref: s.skill, score: credit }));
}

export function trialSkills(
  family: FamilyDef,
  category: string,
  params: Record<string, unknown>,
): SkillRef[] {
  return trialMarks(family, category, params, 0).map((m) => m.ref);
}
