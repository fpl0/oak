// Where the trials of a set come from (pure; the machine asks `source.at(i, outcomes)`): a planned SRS set
// fixed by the session's setId, a composite review interleaving its members, or the free-practice staircase.
// Deterministic for a given session, so a reload regenerates the very same trials.
import type { DrillSession, FamilyDef, FamilyState, LearnerProfile, Trial } from "@oak/api";
import {
  createRng,
  type DrillFamilyRuntime,
  type DrillRegistry,
  focusForSkill,
  focusOrder,
  focusSeed,
  generateRehabContrastTrials,
  generateSet,
  generateSetTrial,
  generateTrial,
  hashString,
  type MelodyHistory,
  planCompositeSet,
  planRehabContrastSet,
  repairSkill,
  staircaseStep,
  trialSeed,
} from "@oak/drills";
import { devForceAt, devOpenAll } from "./dev.ts";
import type { TrialSource } from "./machine.ts";
import { type PlannedTrial, planDrillSet, type TrialOutcome } from "./model.ts";
import { neighbourResolution } from "./wave6.ts";

/**
 * Every trial as the runner asks it (Wave 6): a chromatic degree's way home is its lean to the nearest note of the
 * key, two notes, not the whole walk to 1. Deterministic, so a reload asks the same thing.
 */
export function asAsked(source: TrialSource): TrialSource {
  return {
    ...source,
    at(i, outcomes) {
      const planned = source.at(i, outcomes);
      const trial = neighbourResolution(planned.trial);
      return trial === planned.trial ? planned : { ...planned, trial };
    },
  };
}

export interface SourceEnv {
  registry: DrillRegistry;
  defs?: ReadonlyMap<string, FamilyDef>;
  states: ReadonlyMap<string, FamilyState>;
  profile: LearnerProfile;
  easyFirst: boolean;
  sungResolutions: number;
}

/** Planned single-family set: the trials are fixed by the session's setId. */
export function plannedSource(
  env: SourceEnv,
  family: DrillFamilyRuntime,
  session: DrillSession,
  history?: MelodyHistory,
): TrialSource {
  // The server binds a new repair to a skill and an already-open level. A pre-existing
  // repair without this marker keeps its original plan on reload.
  const id = family.def.id;
  if (session.setId.startsWith("rehab:")) {
    const level = session.levels[id] ?? 1;
    const open = session.openCategories[id] ?? family.def.levels[Math.max(0, level - 1)]?.categories ?? [];
    const plan = planRehabContrastSet(family, {
      setId: session.setId,
      categories: session.rehabPair ?? null,
      level,
      openCategories: open,
      profile: env.profile,
    });
    const generated = generateRehabContrastTrials(family, plan, env.profile, open);
    const trials: PlannedTrial[] = plan.trials.map((spec, i) => ({
      spec,
      trial: generated[i] as Trial,
    }));
    return { total: trials.length, at: (i) => trials[i] as PlannedTrial };
  }
  const skill = session.purpose === "repair" ? repairSkill(session.focus[id]) : null;
  const level = session.levels[id] ?? 1;
  if (skill && focusForSkill(family.def, skill, session.openCategories[id] ?? [], level, level))
    return staircaseSource(family, session, env.profile, level, level, env.sungResolutions, skill, history);
  const { trials } = planDrillSet(family, session, env.states.get(family.def.id) ?? null, env.profile, {
    easyFirst: env.easyFirst,
    sungResolutions: env.sungResolutions,
    ...(history ? { history } : {}),
  });
  return { total: trials.length, at: (i) => trials[i] as PlannedTrial };
}

/** A composite review: one plan per member, interleaved round-robin. */
export function compositeSource(env: SourceEnv, session: DrillSession): TrialSource {
  const members = session.familyIds.map((id) => {
    const family = env.registry.family(id);
    const st = env.states.get(id);
    const stats = Object.values(st?.categoryStats ?? {});
    const n = stats.reduce((a, s) => a + s.n, 0);
    return {
      family,
      input: {
        family: id,
        setId: session.setId,
        level: session.levels[id] ?? 1,
        openCategories: session.openCategories[id] ?? [],
        categoryStats: st?.categoryStats ?? {},
        ...(st?.sungStats ? { sungStats: st.sungStats } : {}),
        blockedRemaining: 0,
        quiet: env.profile.quiet,
      },
      recentAccuracy: n === 0 ? 0.5 : stats.reduce((a, s) => a + s.hits, 0) / n,
    };
  });
  const plans = planCompositeSet(members, session.setId, env.profile.quiet);
  const lists = plans.map((plan) => {
    const family = env.registry.family(plan.family);
    const trials = generateSet(family, plan, env.profile, session.openCategories[plan.family] ?? []);
    return plan.trials.map((spec, i) => ({ spec, trial: trials[i] as Trial }));
  });
  const out: PlannedTrial[] = [];
  for (let round = 0; out.length < lists.reduce((a, l) => a + l.length, 0); round++)
    for (const l of lists) if (l[round]) out.push(l[round] as PlannedTrial);
  return { total: out.length, at: (i) => out[i] as PlannedTrial };
}

/**
 * Free practice: Kaernbach's weighted up-down on continuous difficulty (correct +0.10, error −0.567, converging
 * on about 85% success). The level of trial i follows from the answers before it, so the source stays
 * deterministic and a reload regenerates the same trials.
 */
/**
 * Which trials of a free-practice FET set sing their resolution: `count` of them (2–3, contracts §8.3), never
 * the first, fixed by the set's ID so a reload asks the same ones.
 */
export function practiceResolutions(setId: string, total: number, count: number): Set<number> {
  const want = Math.max(0, Math.min(3, count, total - 1));
  const rng = createRng(hashString(`${setId}|practice-resolutions`));
  const pool = rng.shuffle(Array.from({ length: Math.max(0, total - 1) }, (_, i) => i + 1));
  return new Set(pool.slice(0, want));
}

export function staircaseSource(
  family: DrillFamilyRuntime,
  session: DrillSession,
  profile: LearnerProfile,
  startLevel: number,
  maxLevel: number,
  sungResolutions = 2,
  practiceSkill?: string | null,
  history?: MelodyHistory,
): TrialSource & { levelAt(outcomes: readonly TrialOutcome[]): number } {
  const id = family.def.id;
  const open = devOpenAll() ? family.def.categories.map((c) => c.id) : (session.openCategories[id] ?? []);
  const focus = practiceSkill ? focusForSkill(family.def, practiceSkill, open, maxLevel, startLevel) : null;
  const order = focus ? focusOrder(focus, family.def.trialsPerSet, session.setId) : [];
  const levels = family.def.levels.length;
  const sungAt =
    family.def.generator === "degree-id"
      ? practiceResolutions(session.setId, family.def.trialsPerSet, sungResolutions)
      : new Set<number>();
  const levelAt = (outcomes: readonly TrialOutcome[]): number => {
    if (focus) return focus.level;
    let st = { d: Math.max(1, Math.min(maxLevel, startLevel)), levels };
    for (const o of outcomes) if (o && o.result.skipped !== true) st = staircaseStep(st, o.result.correct);
    return Math.max(1, Math.min(maxLevel, Math.floor(st.d)));
  };
  const cache = new Map<string, PlannedTrial>();
  return {
    total: family.def.trialsPerSet,
    levelAt,
    at(i, outcomes) {
      // A reload can request trial i before its predecessors. Reconstruct the
      // same path, including any earlier level changes, to choose the same music.
      const earlier: Trial[] = [];
      let path = "";
      for (let index = 0; index <= i; index++) {
        const force = devForceAt(index);
        const level = force?.level ?? levelAt(outcomes.slice(0, index));
        path += `/${level}`;
        let item = cache.get(path);
        if (!item) {
          const spec = {
            index,
            family: id,
            level,
            category: force?.category ?? order[index] ?? "",
            seed: trialSeed(id, session.setId, index) + (force?.seed ?? 0),
            ...((force?.sung ?? sungAt.has(index)) ? { sungResolution: true } : {}),
          };
          if (!force && focus?.targets.includes(spec.category))
            spec.seed = focusSeed(family.def, level, spec.category, spec.seed, earlier.at(-1));
          const trial = force
            ? generateTrial(family, spec, profile, open, earlier.at(-1))
            : generateSetTrial(family, spec, profile, open, earlier, undefined, history?.answered?.[index]);
          item = { spec: { ...spec, category: trial.category }, trial };
          cache.set(path, item);
        }
        earlier.push(item.trial);
      }
      return cache.get(path) as PlannedTrial;
    },
  };
}
