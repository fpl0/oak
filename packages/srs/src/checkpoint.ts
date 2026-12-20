// One calculation for the player's soft-pass preview and the recorded attempt. The attempt owns
// the mapping. A submitted answer can report marks but cannot choose which skills they belong to.
import type { GradeResult, SkillId } from "@oak/content-kit";
import { CHECKPOINT } from "./constants.ts";

interface Target {
  skillId: SkillId;
  weight: number;
  parts?: readonly number[] | undefined;
  rules?: readonly string[] | undefined;
}
interface Item {
  idx: number;
  role: "gating" | "level-setting";
  skillId: SkillId;
  skills?: readonly Target[] | undefined;
}
export interface CheckpointMark {
  score: number;
  skipped: boolean;
  result?: Pick<GradeResult, "status" | "partScores" | "rubric" | "constraints"> | null;
}

// Fifteen items at exactly 0.70 can average 0.6999999999999998.
const EPS = 1e-9;
const credit = (mark: CheckpointMark | undefined) =>
  !mark || mark.skipped || !Number.isFinite(mark.score) ? 0 : Math.max(0, Math.min(1, mark.score));

export const softPassOffered = (attempt: number, score: number): boolean =>
  attempt >= CHECKPOINT.softPassAlwaysFromAttempt || (attempt >= 2 && score >= CHECKPOINT.softPass - EPS);

function creditFor(target: Target, mark: CheckpointMark | undefined): number | undefined {
  const result = mark?.result;
  if (!result || mark.skipped || result.status === "error" || result.constraints?.some((c) => !c.ok)) return;
  if (target.parts?.length && result.partScores) {
    const scores = target.parts.map((i) => result.partScores?.[i]);
    const valid = scores.filter((v): v is number => v !== undefined && Number.isFinite(v));
    if (valid.length === scores.length) return valid.reduce((sum, s) => sum + s, 0) / valid.length;
  }
  if (target.rules?.length && result.rubric) {
    const scores = target.rules.map((id) => result.rubric?.find((r) => r.ruleId === id && r.required));
    if (scores.every((r) => r !== undefined)) return scores.filter((r) => r?.ok).length / scores.length;
  }
  // An indivisible answer (or an old client) supplies a shared score, never a guessed diagnosis.
  return;
}

export function checkpointCredits(item: Item, mark: CheckpointMark | undefined) {
  const targets = item.skills?.length ? item.skills : [{ skillId: item.skillId, weight: 1 }];
  const weightOf = (t: Target) => (Number.isFinite(t.weight) && t.weight > 0 ? t.weight : 0);
  const total = targets.reduce((sum, t) => sum + weightOf(t), 0);
  return targets.map((target) => {
    const score = creditFor(target, mark);
    const shared =
      targets.length > 1 &&
      (score === undefined ||
        targets.some(
          (other) =>
            other !== target &&
            (other.rules?.some((id) => target.rules?.includes(id)) ||
              other.parts?.some((i) => target.parts?.includes(i))),
        ));
    return {
      skillId: target.skillId,
      share: total > 0 ? weightOf(target) / total : 1 / targets.length,
      score: score ?? credit(mark),
      shared,
    };
  });
}

export function scoreCheckpoint(
  items: readonly Item[],
  marks: ReadonlyMap<number, CheckpointMark>,
  attempt: number,
) {
  const bySkill = new Map<SkillId, { role: Item["role"]; sum: number; n: number; shared: number }>();
  let total = 0;
  let count = 0;
  for (const item of items) {
    const mark = marks.get(item.idx);
    if (item.role === "level-setting" && (!mark || mark.skipped)) continue;
    if (item.role === "gating") {
      total += credit(mark);
      count++;
    }
    for (const part of checkpointCredits(item, mark)) {
      let agg = bySkill.get(part.skillId);
      // A concept might also be sung. Only its non-sung tasks may influence the pass.
      if (agg && agg.role !== item.role) {
        if (agg.role === "gating") continue;
        agg = undefined;
      }
      const next = agg ?? { role: item.role, sum: 0, n: 0, shared: 0 };
      next.sum += part.score;
      next.n++;
      if (part.shared) next.shared++;
      bySkill.set(part.skillId, next);
    }
  }
  const perSkill = Array.from(bySkill, ([skillId, a]) => {
    const mean = a.sum / a.n;
    return {
      skillId,
      role: a.role,
      mean,
      items: a.n,
      ...(a.shared ? { shared: a.shared } : {}),
      ok: mean >= CHECKPOINT.perSkillPass - EPS,
    };
  }).sort((a, b) => a.skillId.localeCompare(b.skillId));
  const score = count ? total / count : 1;
  const passed = score >= CHECKPOINT.pass - EPS && perSkill.every((s) => s.role !== "gating" || s.ok);
  return { score, passed, softPassOffered: !passed && softPassOffered(attempt, score), perSkill };
}
