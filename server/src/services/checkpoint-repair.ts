// A missed checkpoint may ask for a skill with no active review card. Keep the skill on the result,
// but only promise warm-up sets that the scheduler and the drill player can actually deliver.
import type { CheckpointOutcome } from "@oak/api";
import { type FamilyDef, practiceCategories } from "@oak/content-kit";
import { createRegistry, FAMILIES, isPendingGenerator, lessonFocus } from "@oak/drills";
import { CHECKPOINT } from "@oak/srs";
import type { ContentIndex } from "../content/index.ts";
import type { Repos } from "../db/repos/index.ts";
import { openFamilyLevels } from "./family-levels.ts";

type Mark = CheckpointOutcome["perSkill"][number];

/** The drill runtime excludes composite sets and pending generators. */
const PLAYABLE = new Set(
  createRegistry(FAMILIES, [])
    .families()
    .map((f) => f.def.id),
);

/** Called only after a failed hand-in. An optional level-setting check never creates an obligation. */
export function practiceTargets(marks: readonly Mark[]): Mark[] {
  const counted = marks.filter((m) => m.role === "gating" && m.items > 0);
  // Item order is shuffled. Equal marks (including tiny summation differences)
  // should still lead back to the same skill when the learner comes back.
  const weakest = (a: Mark, b: Mark) =>
    Math.round(a.mean * 1e9) - Math.round(b.mean * 1e9) || a.skillId.localeCompare(b.skillId);
  const below = counted.filter((m) => !m.ok);
  if (below.length) return below.sort(weakest);
  // Per-item and per-skill means can differ on shared tasks. Even with every floor met, a
  // missed overall mark calls for one focus, chosen from the weakest non-perfect counted skills.
  return counted
    .filter((m) => m.mean < 1)
    .sort(weakest)
    .slice(0, 1);
}

export function canScheduleRepair(
  family: FamilyDef,
  repos: Repos,
  quiet: boolean,
  skillId?: string,
): boolean {
  if (!PLAYABLE.has(family.id) || isPendingGenerator(family.generator) || (quiet && family.mic)) return false;
  const card = repos.srs.card(family.id)?.card;
  if (card?.status !== "active" || (card.kind !== "family" && card.kind !== "concept")) return false;
  const done = (id: string) => repos.lessons.progress(id)?.status === "completed";
  if (!done(family.unlock.lesson)) return false;
  if (skillId && practiceCategories(family, skillId).length)
    return lessonFocus(family, skillId, done, repos.srs.family(family.id)?.level ?? 1) !== null;
  const { maxOpenLevel, openCategories } = openFamilyLevels(family, done);
  const level = Math.min(maxOpenLevel, repos.srs.family(family.id)?.level ?? 1);
  // The engine floors maxOpenLevel at one, even when the first category or its gate remains closed.
  const gate = family.unlock.levelGates?.[level];
  if (gate && !(Array.isArray(gate) ? gate : [gate]).every(done)) return false;
  return family.levels[level - 1]?.categories.some((c) => openCategories.includes(c)) === true;
}

/** The plan and the runner must select the same debt when two skills share a card. */
export function nextRepairSkill(
  content: ContentIndex,
  repos: Repos,
  family: FamilyDef,
  quiet: boolean,
): string | null {
  return (
    repos.checkpoints
      .repairs()
      .find(
        (row) =>
          row.familyId === family.id &&
          content.familiesOfSkill(row.skillId).some((f) => f.id === family.id) &&
          canScheduleRepair(family, repos, quiet, row.skillId),
      )?.skillId ?? null
  );
}

export function checkpointRepairs(
  content: ContentIndex,
  repos: Repos,
  cpId: string,
  marks: readonly Mark[],
  quiet: boolean,
): CheckpointOutcome["repairQueue"] {
  const recipe = content.checkpointDef(cpId)?.recipe;
  return practiceTargets(marks).map(({ skillId }) => {
    // The recipe can name a related family. Prefer its choices only within the directly assessed skill.
    const direct = content.familiesOfSkill(skillId);
    const preferred = recipe?.families[skillId] ?? [];
    const candidates = new Set([...preferred, ...direct.map((family) => family.id)]);
    for (const id of candidates) {
      const family = direct.find((f) => f.id === id);
      if (family && canScheduleRepair(family, repos, quiet, skillId))
        return { skillId, familyId: family.id, sets: CHECKPOINT.repairSetsPerSkill };
    }
    return { skillId, familyId: null, sets: 0 };
  });
}
