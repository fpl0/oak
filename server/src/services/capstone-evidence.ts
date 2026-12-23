// The full checklist is useful from day one. Only the work currently asked
// for can raise or lower the skill map. Keep this independent of release.
import {
  type CapstoneDef,
  type GradeResult,
  type RubricRule,
  ruleMeasuresSkill,
  stripMarkers,
} from "@oak/content-kit";
import { MASTERY } from "@oak/srs";

type Row = NonNullable<GradeResult["rubric"]>[number];
type PriorMark = { sourceId: string; skillId: string; score: number };
export type RuleSource = (rule: RubricRule, row: Row, skill: string, score: number) => string | null;

/** Match what the editor opens, including its removed markers. Whitespace
 * around lines and whole-line comments alone do not make a new piece. */
export function starterOnly(code: string, starters: readonly (string | undefined)[]) {
  const music = (s: string) =>
    s
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line && !line.startsWith("//"))
      .join("\n");
  const played = music(code);
  return !played || starters.some((s) => !!s && music(stripMarkers(s).code) === played);
}

/** Some rows only become evidence with the music they refer to. The
 * checklist still gives feedback on every partial draft. */
const NEEDS: Record<string, Record<string, string[]>> = {
  C3: { contrast: ["parts"], leadsheet: ["parts", "form"], duration: ["form"] },
  "CF-A": { duration: ["bridge"] },
  JC4: { tensions: ["melody"], devices: ["melody"] },
  AC1: { differ: ["melody"] },
};

export function capstoneSource(
  def: CapstoneDef,
  completed: readonly string[],
  sessionItem: string | null,
  versionId: string,
  result: GradeResult,
  prior: readonly PriorMark[],
  pairId: string | null = versionId,
): RuleSource {
  // Old rows used only the version ID. They stay counted exactly once.
  const counted = (id: string) => prior.some((e) => e.sourceId === id || e.sourceId.startsWith(`${id}/`));
  const checked = counted(versionId);
  const pairChecked = !pairId || counted(pairId);
  const sessions = def.sessionDefs;
  const next = sessions.findIndex((s) => !completed.includes(s.id));
  const requested = sessions.findIndex((s) => s.id === sessionItem);
  // A stale tab may still be checking a previous brief. A later one
  // cannot bring future requirements forward.
  const index = Math.min(
    next < 0 ? sessions.length - 1 : next,
    requested < 0 ? sessions.length - 1 : requested,
  );
  const stage = sessions[index];
  const met = new Set(result.rubric?.filter((r) => r.ok).map((r) => r.ruleId));
  const complete = result.status === "pass" && def.brief?.rubric.every((r) => !r.required || met.has(r.id));
  const focus = complete || stage?.release || index === sessions.length - 1 ? null : stage?.focusRules;
  const stageId = stage?.id ?? def.id;
  const devices = result.rubric?.find((r) => r.ruleId === "devices");
  const changedHarmony = devices?.ok || (devices?.value ?? 0) > 0;
  // AC1 starts with the entire tune, chords and tempo. A new part,
  // an audible effect or a second arrangement makes it the learner's.
  const parts = result.analysis?.roles;
  const arranged = met.has("sound") || met.has("differ") || !!parts?.bass || !!parts?.drums;
  // Scope by the musical assignment, independent of tabs, daily sessions
  // or saving another copy. Several skills may share one rubric row.
  const best = new Map<string, number>();
  for (const mark of prior) {
    const [, assignment, rule] = mark.sourceId.split("/");
    if (assignment !== stageId || !rule) continue;
    const key = `${rule}/${mark.skillId}`;
    best.set(key, Math.max(best.get(key) ?? 0, mark.score));
  }
  return (rule, row, skill, score) => {
    const comparison = def.id === "AC1" && rule.id === "differ";
    if (comparison ? pairChecked : checked) return null;
    if (focus?.length && !focus.includes(rule.id)) return null;
    if (NEEDS[def.id]?.[rule.id]?.some((id) => !met.has(id))) return null;
    if (def.id === "AC1" && !arranged) return null;
    // two-versions-differ reports zero when the partner or the common
    // tune is missing, and half credit when both are there but too alike.
    if (def.id === "AC1" && rule.id === "differ" && !row.ok && !row.value) return null;
    if (def.id === "JC4") {
      // The first task is one substitution. The release brief asks for
      // three. Don't penalise a single change or rate the supplied chart.
      if (rule.id === "devices" && index === 0 && !row.ok) return null;
      if ((rule.id === "tensions" || rule.id === "tempo") && !changedHarmony) return null;
    }
    if (!ruleMeasuresSkill(rule, row, skill, result.analysis)) return null;
    const previous = best.get(`${rule.id}/${skill}`);
    // Repeated drafts with the same result are practice. Keep the first
    // correction and allow an assisted pass to become an independent one.
    if (
      previous !== undefined &&
      !(previous === 0 && score > 0) &&
      !(previous < MASTERY.dayScore && score >= MASTERY.dayScore)
    )
      return null;
    return `${comparison ? pairId : versionId}/${stageId}/${rule.id}`;
  };
}

/** Saving another copy of a project is still the same creative assignment. */
export function creativePieceId(sourceId: string): string {
  const capstone = /^([^:/#]+):[^#]+#v\d+(?:\/|$)/.exec(sourceId);
  return capstone?.[1] ?? sourceId.split("#")[0] ?? sourceId;
}
