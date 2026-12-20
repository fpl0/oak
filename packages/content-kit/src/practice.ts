// The skill map receives the published graph, the server the full SkillDef.
// Both need the same answer to "can a trial here demonstrate this skill?"
import type { FactCardDef, FactDeck, FamilyDef, Trial } from "./schema/catalog.ts";

/** In the first two in-key interval levels, the start or end is always
 * home. Naming that fixed note alone says nothing about the interval.
 * The pair is one response, with both slots still available for feedback. */
export function degreeSequenceCredit(
  draw: Pick<Trial, "family" | "level">,
  length: number,
  positional: number,
): number {
  if (draw.family === "fam.int.in-key" && (draw.level === 1 || draw.level === 2) && length === 2)
    return Number(positional === 1);
  return positional;
}

/** A deck can grow with the course. Recall and evidence belong to the question actually asked. */
export function factSkill(deck: FactDeck, card: FactCardDef) {
  return card.skill ?? deck.unlock.skill;
}

export interface PracticeSkill {
  id: string;
  kind: string;
  category: string;
}

/** Check the response type. Checkpoint recipes can name their own skill for a family. */
export function measuresSkill(family: FamilyDef, skill: PracticeSkill | null): boolean {
  // Mixed sets borrow their trials. Only the participating members can attest to a skill.
  if (family.id.startsWith("fam.mix.") || family.generator.startsWith("mix.")) return false;
  if (skill?.kind !== "production") return true;
  return skill.category === "voice" ? family.mic === true : family.answer === "tap";
}

/** Positive for a direct practice family. Category weights roll up to the parent skill. */
export function practiceWeight(skill: PracticeSkill, family: FamilyDef): number {
  if (!measuresSkill(family, skill)) return 0;
  let total = 0;
  for (const { skill: ref, w } of family.skills)
    if (ref === skill.id || ref.startsWith(`${skill.id}/`)) total += w;
  // A later category can teach a new skill without changing the family card's scheduling priorities.
  return total || (practiceCategories(family, skill.id).length ? 0.5 : 0);
}

/** A category can focus on a different node, e.g. harmonic minor inside Spell the scale. */
export function practiceCategories(family: FamilyDef, skillId: string): string[] {
  const found: string[] = [];
  for (const c of family.categories)
    if ([c.skill, ...(c.alsoSkills ?? [])].some((ref) => ref === skillId || ref?.startsWith(`${skillId}/`)))
      found.push(c.id);
  return found;
}

/** Preserve catalog order for checkpoint rotations and repair plans. */
export function directFamilies(skill: PracticeSkill, families: readonly FamilyDef[]): FamilyDef[] {
  return families.filter((f) => practiceWeight(skill, f) > 0);
}
