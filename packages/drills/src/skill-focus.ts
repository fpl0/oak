import { type FamilyDef, isSkillId, practiceCategories, skillOf, type Trial } from "@oak/content-kit";
import { bindFamily, DEFAULT_PROFILE, generateTrial, maxOpenLevel } from "./engine.ts";
import { createRng, hashString } from "./rng.ts";
import { trialSkills } from "./trial-skills.ts";

export interface SkillFocus {
  skill: string;
  level: number;
  targets: string[];
  contrasts: string[];
}

/** First prefer the card's current level. A non-cumulative ladder can also need an earlier level.
 * A later one is allowed only after its lessons and the category itself have opened. */
export function focusForSkill(
  family: FamilyDef,
  skill: string,
  open: readonly string[],
  maxLevel: number,
  preferred: number,
): SkillFocus | null {
  const relevant = new Set(practiceCategories(family, skill));
  if (!relevant.size) return null;
  const levels = family.levels
    .slice(0, maxLevel)
    .map((_, i) => i + 1)
    .sort((a, b) => Math.abs(a - preferred) - Math.abs(b - preferred) || a - b);
  for (const level of levels) {
    const pool = (family.levels[level - 1]?.categories ?? []).filter(
      (c) => open.includes(c) && !c.startsWith("ctx."),
    );
    const targets = pool.filter((c) => relevant.has(c));
    if (!targets.length) continue;
    // The question is to tap the score. Different rhythms within each
    // figure already supply contrasts, and the topic cannot give the taps away.
    if (family.id === "fam.rhy.read" && targets.includes("tied") && targets.includes("dotted"))
      return { skill, level, targets, contrasts: [] };
    const others = pool.filter((c) => !relevant.has(c));
    const near = family.categories.filter((c) => targets.includes(c.id)).flatMap((c) => c.contrastOf ?? []);
    const contrasts = others.filter((c) => near.includes(c));
    return { skill, level, targets, contrasts: contrasts.length ? contrasts : others };
  }
  return null;
}

export function lessonFocus(
  family: FamilyDef,
  skill: string,
  done: (lesson: string) => boolean,
  preferred = 1,
): SkillFocus | null {
  if (!done(family.unlock.lesson)) return null;
  const first = family.unlock.levelGates?.[1];
  if (first && !(Array.isArray(first) ? first : [first]).every(done)) return null;
  const gates = Object.values(family.unlock.levelGates ?? {}).flat();
  const open = family.categories.filter((c) => done(c.unlockAt)).map((c) => c.id);
  return focusForSkill(family, skill, open, maxOpenLevel(family, open, gates.filter(done)), preferred);
}

/** Mix near neighbours in unpredictable positions so naming an octave or a minor cadence
 * as the topic of an ear drill never means picking that same answer on every trial. */
export function focusOrder(focus: SkillFocus, count: number, setId: string): string[] {
  const rng = createRng(hashString(`${setId}|${focus.skill}|focus`));
  const targets = rng.shuffle(focus.targets);
  const contrasts = rng.shuffle(focus.contrasts);
  const own = contrasts.length ? Math.ceil(count / 2) : count;
  return rng.shuffle(
    Array.from(
      { length: count },
      (_, i) => (i < own ? targets[i % targets.length] : contrasts[(i - own) % contrasts.length]) as string,
    ),
  );
}

/** Old sessions stored a category as focus. Only a new repair binds a saved skill to a set. */
export function repairFocus(skillId: string): string {
  return `repair/${skillId}`;
}
export function repairSkill(focus: string | null | undefined): string | null {
  const skill = focus?.startsWith("repair/") ? focus.slice(7) : null;
  return isSkillId(skill) ? skill : null;
}

/** A spelling or bass-line category can mix skills. Draw with its real generator
 * until the required skills are present. The chosen seed is also the replay seed. */
export function focusSeed(
  family: FamilyDef,
  level: number,
  category: string,
  seed: number,
  previous?: Trial,
): number {
  if (
    !(
      (family.id === "fam.chd.spell" && category === "triads") ||
      (family.id === "fam.int.spell" && category === "accidental-roots") ||
      (family.id === "fam.har.bass" && category === "lines")
    )
  )
    return seed;
  const c = family.categories.find((c) => c.id === category);
  if (!c?.skill) return seed;
  const targets = [c.skill, ...(c.alsoSkills ?? [])].map(skillOf);
  const runtime = bindFamily(family);
  for (let i = 0; i < 64; i++) {
    const candidate = i === 0 ? seed : hashString(`${seed}|focus|${i}`);
    const trial = generateTrial(
      runtime,
      { index: 0, family: family.id, level, category, seed: candidate },
      DEFAULT_PROFILE,
      [category],
      previous,
    );
    const measured = trialSkills(family, category, trial.params).map(skillOf);
    if (targets.every((t) => measured.includes(t))) return candidate;
  }
  throw Error(`No ${targets.join("/")} trial in ${family.id}/${category}`);
}

export { trialMarks, trialSkills } from "./trial-skills.ts";
