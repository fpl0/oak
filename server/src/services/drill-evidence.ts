import type { DrillSession, DrillTrialRecord, Evidence } from "@oak/api";
import { type FamilyDef, practiceWeight, type SkillId, skillOf } from "@oak/content-kit";
import { trialMarks } from "@oak/drills";
import { demonstrates } from "../content/evidence.ts";
import type { ContentIndex } from "../content/index.ts";
import { evidenceWeight } from "./mastery.ts";

type Mark = Pick<DrillTrialRecord, "category" | "params" | "credit" | "response" | "revealed" | "modality">;
type EvidenceRow = Omit<Evidence, "at" | "day">;

/** Keep one observation per skill per set. Allocate a split family's base weight across
 * the trials actually given. Two answers to the same category still earn its category
 * bonus, but a successful major scale can neither rescue nor sink a harmonic minor. */
export function drillEvidence(
  content: ContentIndex,
  family: FamilyDef,
  trials: readonly Mark[],
  purpose: DrillSession["purpose"],
  sourceId: string,
): EvidenceRow[] {
  const split = family.categories.some((c) => c.skill);
  const marks = new Map<
    SkillId,
    { weight: number; refs: Set<string>; scores: number[]; share: number; counts: Map<string, number> }
  >();
  const informative = trials.filter(
    (t) => !t.response.skipped && !t.revealed && !(family.mic && (t.modality ?? "normal") !== "normal"),
  );
  for (const t of informative) {
    const parts = trialMarks(family, t.category, t.params, t.credit, t.response.answer?.choice);
    for (const { ref, score } of parts) {
      const id = skillOf(ref);
      const skill = content.skill(id);
      if (!skill || !demonstrates(skill, t.response, t.modality)) continue;
      const weight = practiceWeight(skill, family);
      if (!weight) continue;
      const group = marks.get(id) ?? {
        weight,
        refs: new Set<string>(),
        scores: [] as number[],
        share: 0,
        counts: new Map<string, number>(),
      };
      group.refs.add(ref);
      group.scores.push(score);
      group.share += 1 / parts.length;
      const category = ref.includes("/") ? ref : t.category;
      group.counts.set(category, (group.counts.get(category) ?? 0) + 1);
      marks.set(id, group);
    }
  }
  const sourceKind = purpose === "gym" ? "gym-set" : purpose === "anchor" ? "anchor-set" : "srs-set";
  const base = evidenceWeight(sourceKind);
  const result: EvidenceRow[] = [];
  for (const [skillId, { weight, refs, scores, counts, share }] of marks) {
    const single = refs.size === 1 ? [...refs][0] : null;
    const bonus = [...counts.values()].filter((n) => n >= 2).length;
    const extra = sourceKind === "srs-set" ? evidenceWeight(sourceKind, bonus) - base : 0;
    const fraction = split ? share / informative.length : 1;
    result.push({
      skillId,
      category: single?.includes("/") ? single : null,
      score: scores.reduce((s, n) => s + n, 0) / scores.length,
      weight: weight * (base * fraction + extra),
      sourceKind,
      sourceId,
    });
  }
  return result;
}
