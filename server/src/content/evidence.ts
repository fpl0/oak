import type { SkillDef } from "@oak/content-kit";

export { measuresSkill } from "@oak/content-kit";

function hasPitch(note: unknown) {
  return !!note && typeof note === "object" && "midi" in note && Number.isFinite(note.midi);
}

/** A response can contain sub-answers, empty captures, or a quiet alternative. */
export function demonstrates(skill: SkillDef | null, response: unknown, modality = "normal"): boolean {
  if (skill?.kind !== "production") return true;
  if (modality !== "normal" || !response || typeof response !== "object") return false;
  if ("parts" in response && Array.isArray(response.parts))
    return response.parts.some((part) => demonstrates(skill, part));
  if (skill.category === "voice")
    return "sung" in response && Array.isArray(response.sung) && response.sung.some(hasPitch);
  return (
    ("taps" in response && Array.isArray(response.taps) && response.taps.some(Number.isFinite)) ||
    ("lanes" in response &&
      Array.isArray(response.lanes) &&
      response.lanes.some((x) => Array.isArray(x) && x.some(Number.isFinite)))
  );
}
