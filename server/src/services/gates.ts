// Gates and legal orders (contracts §7.6), checkpoint composition and scoring, capstone status.
// Read-only over the repositories: what is open, what a checkpoint attempt contains, what a set of
// item scores means. The writes (evidence, unlocks, repair queue) are done by the course service.
import type {
  CapstoneStatus,
  CheckpointItemSpec,
  CheckpointStatus,
  CourseProgress,
  LessonProgress,
} from "@oak/api";
import { TRACK_CHECKPOINTS } from "@oak/api";
import {
  type CapstoneMeta,
  type Exercise,
  firstStepAfterWrap,
  type GateSpec,
  hashSeed,
  type LessonId,
  pastLessonWrap,
  practiceCategories,
  type SessionId,
  type SkillId,
  skillOf,
} from "@oak/content-kit";
import { focusForSkill, levelUsesMic } from "@oak/drills";
import { CHECKPOINT, MASTERY, scoreCheckpoint, softPassOffered } from "@oak/srs";
import { measuresSkill } from "../content/evidence.ts";
import { dayIndex } from "../lib/days.ts";
import { checkpointSampler } from "./checkpoint-sampling.ts";
import { LearnerTime, type ServiceContext } from "./context.ts";
import { openFamilyLevels } from "./family-levels.ts";
import { TRACK_ORDER } from "./track-plan.ts";

type Draft = Omit<CheckpointItemSpec, "idx">;

/** Record who earned which marks at composition time. An optional goal never creates a new gate. */
function authoredTargets(ex: Exercise): NonNullable<Draft["skills"]> {
  const weights = new Map<SkillId, number>();
  for (const ref of ex.skills) {
    const id = skillOf(ref.skill);
    if (ref.w > 0) weights.set(id, (weights.get(id) ?? 0) + ref.w);
  }
  return Array.from(weights, ([skillId, weight]) => {
    const parts =
      ex.kind === "all"
        ? ex.parts.flatMap((p, i) => (p.skills.some((ref) => skillOf(ref.skill) === skillId) ? [i] : []))
        : [];
    const rules =
      ex.kind === "code-modify" && ex.matcher.m === "rubric"
        ? ex.matcher.rules
            .filter((rule) => rule.required && rule.skills.some((s) => skillOf(s) === skillId))
            .map((r) => r.id)
        : [];
    return { skillId, weight, ...(parts.length ? { parts } : {}), ...(rules.length ? { rules } : {}) };
  });
}

export type LessonStatus = LessonProgress["status"];

interface GatesSnapshot {
  lessons: Map<string, LessonProgress>;
  checkpoints: Map<string, ReturnType<ServiceContext["repos"]["checkpoints"]["allAttempts"]>>;
  capstones: Map<string, ReturnType<ServiceContext["repos"]["capstones"]["all"]>[number]>;
  gym: ReturnType<ServiceContext["repos"]["gym"]["list"]>;
  gymIds: Set<string>;
  families: Map<string, ReturnType<ServiceContext["repos"]["srs"]["families"]>[number]>;
  nowIso: string;
}

export class GatesService {
  readonly time: LearnerTime;
  #snap: GatesSnapshot | null = null;
  constructor(private readonly ctx: ServiceContext) {
    this.time = new LearnerTime(ctx);
  }

  get #content() {
    return this.ctx.content;
  }
  get #repos() {
    return this.ctx.repos;
  }

  /** Run a synchronous read pass against a single bulk-loaded DB snapshot (re-entrant). */
  withSnapshot<T>(fn: () => T): T {
    if (this.#snap !== null) return fn();
    const checkpoints = new Map<string, ReturnType<ServiceContext["repos"]["checkpoints"]["allAttempts"]>>();
    for (const a of this.#repos.checkpoints.allAttempts()) {
      const list = checkpoints.get(a.cpId);
      if (list) list.push(a);
      else checkpoints.set(a.cpId, [a]);
    }
    const gym = this.#repos.gym.list();
    this.#snap = {
      lessons: new Map(this.#repos.lessons.allProgress().map((p) => [p.lessonId, p])),
      checkpoints,
      capstones: new Map(this.#repos.capstones.all().map((c) => [c.capstoneId, c])),
      gym,
      gymIds: new Set(gym.map((g) => g.gymId)),
      families: new Map(this.#repos.srs.families().map((f) => [f.familyId, f])),
      nowIso: this.time.iso(),
    };
    try {
      return fn();
    } finally {
      this.#snap = null;
    }
  }

  #lessonRow(id: string): LessonProgress | null {
    return this.#snap ? (this.#snap.lessons.get(id) ?? null) : this.#repos.lessons.progress(id);
  }
  #checkpointRows(cpId: string) {
    return this.#snap ? (this.#snap.checkpoints.get(cpId) ?? []) : this.#repos.checkpoints.attempts(cpId);
  }
  #capstoneRow(id: string) {
    return this.#snap ? (this.#snap.capstones.get(id) ?? null) : this.#repos.capstones.get(id);
  }
  #familyRow(id: string) {
    return this.#snap ? (this.#snap.families.get(id) ?? null) : this.#repos.srs.family(id);
  }
  #gymList() {
    return this.#snap ? this.#snap.gym : this.#repos.gym.list();
  }
  #gymHas(id: string): boolean {
    return this.#snap ? this.#snap.gymIds.has(id) : this.#repos.gym.list().some((g) => g.gymId === id);
  }

  // --- simple facts -----------------------------------------------------------------------------

  lessonCompleted(id: string): boolean {
    return this.#lessonRow(id)?.status === "completed";
  }
  checkpointPassed(cpId: string): boolean {
    return this.#checkpointRows(cpId).some((a) => a.passed || a.softPass);
  }
  capstoneReleased(id: string): boolean {
    return this.#capstoneRow(id)?.status === "released";
  }

  /** Every condition of a gate holds (contracts §2.4, §4.3). */
  gateMet(gate: GateSpec): boolean {
    return this.gateMissing(gate).length === 0;
  }
  /** What is still missing, as short learner-facing phrases. */
  gateMissing(gate: GateSpec): string[] {
    const out: string[] = [];
    for (const cp of gate.checkpoints ?? [])
      if (!this.checkpointPassed(cp))
        out.push(
          TRACK_CP_PROSE[cp] ?? `the ${checkpointName(this.#content.checkpointMeta(cp)?.title ?? cp)}`,
        );
    for (const l of gate.lessonsCompleted ?? [])
      if (!this.lessonCompleted(l)) out.push(`the lesson “${this.#content.lessonTitle(l)}”`);
    for (const c of gate.capstones ?? [])
      if (!this.capstoneReleased(c)) out.push(`releasing ${this.#content.capstoneMeta(c)?.title ?? c}`);
    for (const f of gate.familyLevels ?? []) {
      const level = this.#familyRow(f.family)?.level ?? 0;
      if (level < f.level)
        out.push(`${this.#content.family(f.family)?.title ?? f.family} at level ${f.level}`);
    }
    return out;
  }

  // --- lessons ----------------------------------------------------------------------------------

  /** Whether a lesson is open by the rules of §7.6, whatever its stored progress. */
  lessonOpen(id: string): boolean {
    const site = this.#content.lessonSite(id);
    if (site === null) return false;
    const track = site.unit.track;
    const order = this.#content.trackLessons(track);
    const index = order.indexOf(site.meta.id);
    if (track === "core") {
      // Rule 1: linear across unit boundaries.
      if (index > 0 && !this.lessonCompleted(order[index - 1] as string)) return false;
      // Rule 2: L03 and later need the most recent checkpoint before the unit.
      if (site.ordinal >= 3) {
        const cp = this.#content.checkpointBefore(site.unit.id);
        if (cp !== null && !this.checkpointPassed(cp)) return false;
      }
      return true;
    }
    // Rule 5: track gates plus the previous lesson of the track; optional lessons can be passed over
    // by non-side lessons, while side lessons still open in order (A1.L02 after A1.L01).
    for (const gate of this.#content.trackGatesFor(id, site.unit.id)) if (!this.gateMet(gate)) return false;
    for (let k = index - 1; k >= 0; k--) {
      const prev = order[k] as string;
      const prevMeta = this.#content.lessonSite(prev)?.meta;
      if (prevMeta?.optional === true && site.meta.side !== true) continue;
      return this.lessonCompleted(prev);
    }
    return true;
  }

  lessonStatus(id: string): LessonStatus {
    const stored = this.#lessonRow(id)?.status;
    if (stored === "completed" || stored === "in_progress") return stored;
    return this.lessonOpen(id) ? "available" : "locked";
  }

  lessonProgress(id: string): LessonProgress {
    const stored = this.#lessonRow(id);
    const status =
      stored?.status === "completed" || stored?.status === "in_progress"
        ? stored.status
        : this.lessonOpen(id)
          ? "available"
          : "locked";
    if (stored?.splitPart && status === "in_progress") {
      // Older players also stored the half being played. Keep their place without rewriting history.
      const def = this.#content.lessonDef(id);
      if (def && pastLessonWrap(def, stored.currentStep)) return { ...stored, status, splitPart: "A" };
      if (def && stored.currentStep === def.wrapAt) {
        // Old part A saves sat on the midpoint. Require a Quick sketch and, for a graded midpoint,
        // the pass or reveal that let the learner advance. Otherwise resume the unfinished step.
        const step = def.steps.find((s) => s.id === def.wrapAt);
        const state = this.#repos.lessons.stepState(id, def.wrapAt);
        const finished = !step?.graded || state?.passed || state?.rung === 4;
        const next = firstStepAfterWrap(def);
        if (finished && next && this.#repos.sketches.hasLessonSketch(id)) {
          // A saved seed identifies guided work. A pre-set single-question pass remains valid.
          if (step?.graded && step.earTrials && step.exercise && state?.rung !== 4) {
            const draws = this.#repos.lessons.earSeries(id, def.wrapAt, step.exercise.id);
            if (draws.length < step.earTrials && draws.some((d) => d.earTrialSeed !== null))
              return { ...stored, status, splitPart: null };
          }
          return { ...stored, status, splitPart: "A", currentStep: next };
        }
      }
      return { ...stored, status, splitPart: null };
    }
    if (stored !== null) return { ...stored, status };
    return {
      lessonId: id as LessonId,
      status,
      currentStep: null,
      splitPart: null,
      startedAt: null,
      completedAt: null,
      bestScore: null,
      completedVersion: null,
      contentHash: null,
      updatedAt: this.#snap?.nowIso ?? this.time.iso(),
    };
  }

  // --- checkpoints ------------------------------------------------------------------------------

  /** Rule 3: a checkpoint opens when the last lesson it covers is completed. */
  checkpointOpen(cpId: string): boolean {
    // Wave 7: a track checkpoint waits for every lesson it covers, the optional ones included (J.CP2 tests J03,
    // which J2.L04 teaches; A.CP tests D02–D04, which the side lessons A1.L01–L03 teach).
    const track = isTrackCheckpoint(cpId);
    const lessons = this.#content
      .lessonsCovered(cpId)
      .filter((l) => track || this.#content.lessonSite(l)?.meta.optional !== true);
    if (lessons.length === 0) return false;
    return lessons.every((l) => this.lessonCompleted(l));
  }

  /** For scheduling a retake (§7.6). An open checkpoint can still be started from the map. */
  checkpointFailedOn(cpId: string): string | null {
    const last = this.#checkpointRows(cpId).findLast((a) => a.finishedAt !== null);
    if (!last?.finishedAt || last.passed || last.softPass) return null;
    // Keep the learner day at hand-in across clock changes. Older attempts store only the instant.
    const day = (last.detail as { learnerDay?: unknown } | null)?.learnerDay;
    return typeof day === "string" && /^\d{4}-\d{2}-\d{2}$/.test(day)
      ? day
      : this.time.day(new Date(last.finishedAt));
  }

  checkpointStatus(cpId: string): CheckpointStatus {
    const attempts = this.#checkpointRows(cpId);
    const finished = attempts.filter((a) => a.finishedAt !== null);
    const last = finished.at(-1) ?? null;
    const pending = attempts.find((a) => a.finishedAt === null) ?? null;
    let status: CheckpointStatus["status"];
    if (attempts.some((a) => a.passed)) status = "passed";
    else if (attempts.some((a) => a.softPass)) status = "soft-passed";
    else if (!this.checkpointOpen(cpId)) status = "locked";
    else if (last !== null) status = "failed";
    else status = "open";
    const nextNo = finished.length + 1;
    const makeSketchId = (last?.detail as { makeSketchId?: unknown } | null)?.makeSketchId;
    return {
      cpId: cpId as CheckpointStatus["cpId"],
      status,
      attempts: finished.length,
      lastScore: last?.score ?? null,
      // This flag means a retake can qualify. Only its own score determines the actual offer.
      softPassAvailable: status === "failed" && softPassOffered(nextNo, CHECKPOINT.softPass),
      pendingAttemptAt: pending && !this.attemptStale(pending.startedAt) ? pending.startedAt : null,
      lastAttempt:
        last !== null && last.finishedAt !== null && last.score !== null
          ? {
              attemptNo: last.attemptNo,
              finishedAt: last.finishedAt,
              score: last.score,
              passed: last.passed,
              softPass: last.softPass,
              perSkill: last.perSkill as NonNullable<CheckpointStatus["lastAttempt"]>["perSkill"],
              makeSketchId: typeof makeSketchId === "string" ? makeSketchId : null,
            }
          : null,
    };
  }

  // --- capstones --------------------------------------------------------------------------------

  capstoneStatus(id: string): CapstoneStatus {
    const meta = this.#content.capstoneMeta(id);
    const row = this.#capstoneRow(id);
    const missing = meta === null ? ["its content"] : this.gateMissing(meta.opensAfter);
    let status: CapstoneStatus["status"];
    if (row !== null)
      status = row.status === "released" ? "released" : row.status === "in_progress" ? "in_progress" : "open";
    else status = missing.length === 0 ? "open" : "locked";
    return {
      capstoneId: id as CapstoneStatus["capstoneId"],
      status,
      lockedReason: status === "locked" ? `Opens after ${joinWords(missing)}.` : null,
      sessionsDone: row?.sessions.length ?? 0,
      sessionsTotal: meta?.sessions ?? 0,
      sketchId: row?.sketchId ?? null,
      trackId: row?.trackId ?? null,
    };
  }

  capstoneOpen(meta: CapstoneMeta): boolean {
    return this.#capstoneRow(meta.id) !== null || this.gateMet(meta.opensAfter);
  }

  // --- sessions and the course ------------------------------------------------------------------

  /** Whether a map item is done: a lesson completed, a checkpoint passed, a capstone session or gym slot held. */
  sessionDone(id: string): boolean {
    if (/^GYM\.\d{2}$/.test(id)) return this.#gymHas(id);
    if (this.#content.lessonSite(id) !== null) return this.lessonCompleted(id);
    if (this.#content.checkpointMeta(id) !== null) return this.checkpointPassed(id);
    const m = /^(.+)\.S(\d+)$/.exec(id);
    if (m !== null) {
      const row = this.#capstoneRow(m[1] as string);
      // A released capstone has every session behind it, however many its definition has now (d13: C3 was
      // released in three sessions before it had four; the planner never offers C3.S4 of a released C3).
      return row?.status === "released" || (row?.sessions.includes(id) ?? false);
    }
    return false;
  }

  /** Whether a map item can be started now. */
  sessionOpen(id: string): boolean {
    if (/^GYM\.\d{2}$/.test(id)) return true;
    if (this.#content.lessonSite(id) !== null) return this.lessonOpen(id);
    if (this.#content.checkpointMeta(id) !== null) return this.checkpointOpen(id);
    const m = /^(.+)\.S(\d+)$/.exec(id);
    if (m !== null) {
      const meta = this.#content.capstoneMeta(m[1] as string);
      if (meta === null) return false;
      const done = this.#capstoneRow(meta.id)?.sessions ?? [];
      const n = Number(m[2]);
      return this.capstoneOpen(meta) && done.length >= n - 1;
    }
    return false;
  }

  /** The next item of the default order that is not done and can be started. */
  nextMapItem(): SessionId | null {
    return this.withSnapshot(() => {
      for (const id of this.#content.defaultOrder())
        if (!this.sessionDone(id) && this.sessionOpen(id)) return id as SessionId;
      // Wave 7 (wave7.md §5.2): the tracks are never the core's next item: Today offers them beside it, and the
      // learner's focus decides whether one is the New block (`TrackPlanService.nextSession`).
      return null;
    });
  }

  courseProgress(): CourseProgress {
    return this.withSnapshot(() => {
      const lessons = this.#content.allLessons().map((s) => this.lessonProgress(s.meta.id));
      const checkpoints = this.#content.checkpoints().map((c) => this.checkpointStatus(c.id));
      const capstones = this.#content.capstones().map((c) => this.capstoneStatus(c.id));
      const gym = this.#gymList().map((g) => ({ gymId: g.gymId, kind: g.kind, at: g.at }));
      const order = this.#content.defaultOrder();
      // Side lessons count in track A (`sideLessons`), never in the core map's done and total (contracts §9.6).
      const trackLessons = this.#content
        .allLessons()
        .filter(
          (s) =>
            s.unit.track !== "core" &&
            s.meta.side !== true &&
            // `mapTotal` stays the core's count until a track has lessons to count (wave6.md §5.3).
            this.#content.lessonDef(s.meta.id) !== null &&
            this.lessonStatus(s.meta.id) !== "locked",
        )
        .map((s) => s.meta.id as string);
      let all = [...order, ...trackLessons.filter((l) => !order.includes(l as SessionId))];
      // Wave 7 (wave7.md §5): once a track lesson is written the map counts the whole course, 259 sessions: the core's
      // order and each track's (its lessons, side lessons included, its checkpoints and its capstone sessions).
      const trackOrder = Object.values(TRACK_ORDER).flat();
      if (
        trackOrder.some(
          (id) => this.#content.lessonDef(id) !== null && this.#content.lessonSite(id)?.meta.side !== true,
        )
      )
        all = [...order, ...trackOrder];
      const side = this.#content.allLessons().filter((s) => s.meta.side === true);
      return {
        lessons,
        checkpoints,
        capstones,
        gym,
        next: this.nextMapItem(),
        mapDone: all.filter((id) => this.sessionDone(id)).length,
        mapTotal: all.length,
        sideLessons: {
          done: side.filter((s) => this.lessonCompleted(s.meta.id)).length,
          total: side.length,
        },
      };
    });
  }

  // --- checkpoint composition and scoring ---------------------------------------------------------

  /** Item role by the kind of the skill tested (§7.6 "What gates"). */
  roleOf(skillId: string): CheckpointItemSpec["role"] {
    const kind = this.#content.skill(skillId)?.kind;
    return kind === "perceptual" || kind === "production" ? "level-setting" : "gating";
  }

  /** Cover each available skill before doubling up. The authored work and final Make always fit. */
  composeCheckpoint(
    cpId: string,
    attemptNo: number,
    opts: { quiet: boolean; salt?: string } = { quiet: false },
  ): CheckpointItemSpec[] {
    const def = this.#content.checkpointDef(cpId);
    const meta = this.#content.checkpointMeta(cpId);
    if (meta === null) return [];
    const salt = opts.salt ?? "";
    const [min, max] = def?.recipe.items ?? CHECKPOINT.items;
    const perSkill = def?.recipe.perSkillMin ?? CHECKPOINT.perSkillMin;
    const drafts: Draft[] = [];
    const counts = new Map<string, number>();
    const count = (id: string) => counts.get(id) ?? 0;
    const add = (item: Draft) => {
      drafts.push(item);
      for (const { skillId } of item.skills ?? [item]) counts.set(skillId, count(skillId) + 1);
    };
    const make = def && skillOf(def.make.skills[0]?.skill ?? meta.gated[0] ?? "");
    const space = () => max - drafts.length - (make ? 1 : 0);
    if (make) counts.set(make, 1);
    for (const ex of def?.authored ?? []) {
      const skillId = skillOf(ex.skills[0]?.skill ?? meta.gated[0] ?? "");
      const sk = this.#content.skill(skillId);
      if (opts.quiet && sk?.kind === "production" && sk.category === "voice") continue;
      const skills = authoredTargets(ex);
      add({
        skillId,
        ...(skills.length > 1 ? { skills } : {}),
        role: this.roleOf(skillId),
        source: { kind: "authored", exerciseId: `${cpId}/${ex.id}` },
        debt: false,
      });
    }

    // A named recipe restricts the pool. Without one, use the catalog. Rotate within
    // each skill so alternating two other skills never strands a family on the same side.
    const pool = (skillId: SkillId, debt = false) => {
      const families =
        def && !debt
          ? (def.recipe.families[skillId] ?? []).map((id) => this.#content.family(id))
          : this.#content.familiesOfSkill(skillId);
      const sk = this.#content.skill(skillId);
      const eligible = families.flatMap((fam) => {
        if (!fam || !measuresSkill(fam, sk) || !this.lessonCompleted(fam.unlock.lesson)) return [];
        const { maxOpenLevel, openCategories } = openFamilyLevels(fam, (l) => this.lessonCompleted(l));
        const wanted = (debt && this.#repos.srs.family(fam.id)?.level) || fam.masteryLevel;
        const focus = focusForSkill(fam, skillId, openCategories, maxOpenLevel, wanted);
        // A triad cannot test spelling a seventh. Use the first open level containing the
        // requested skill when it only enters later than the family's graduation level.
        if (!focus && practiceCategories(fam, skillId).length) return [];
        const level = focus?.level ?? Math.max(1, Math.min(wanted, fam.levels.length, maxOpenLevel));
        if (opts.quiet && levelUsesMic(fam, level)) return [];
        const categories =
          focus?.targets ?? fam.levels[level - 1]?.categories.filter((c) => openCategories.includes(c)) ?? [];
        // Keep the entire open pool with the item. The target alone cannot tell the player
        // which key signatures, syllables or accompanying harmonies the learner has met.
        if (!categories.length) return [];
        const sample = checkpointSampler(fam, level, skillId, categories, openCategories);
        return [{ fam, level, sample, openCategories }];
      });
      let next = attemptNo - 1;
      const draw = () => {
        const picked = eligible[next++ % eligible.length];
        if (!picked || !space()) return;
        const { fam, level, sample, openCategories } = picked;
        const { category, seed } = sample(hashSeed(cpId, attemptNo, salt, drafts.length));
        add({
          skillId,
          // A sung trial, even for a concept skill, only sets the level.
          role: levelUsesMic(fam, level) ? "level-setting" : this.roleOf(skillId),
          source: {
            kind: "family",
            familyId: fam.id,
            level,
            category,
            openCategories,
            seed,
          },
          debt,
        });
      };
      return eligible.length ? { skillId, draw } : null;
    };
    const inRange = new Set([...meta.gated, ...meta.levelSetting]);
    const pools = Array.from(inRange, (id) => pool(id)).filter((p) => p !== null);
    for (const p of pools) if (count(p.skillId) === 0) p.draw();
    // Only usable re-tests take a slot. No mixed family, future lesson or hidden mic trial.
    let debts = 0;
    for (const state of this.#repos.mastery.allStates()) {
      if (!space() || debts >= MASTERY.maxDebtItemsPerCheckpoint) break;
      if (!state.debt || inRange.has(state.skillId as SkillId)) continue;
      const retest = pool(state.skillId as SkillId, true);
      if (retest) {
        retest.draw();
        debts++;
      }
    }
    // More skills than seats (e.g. U03): give ties to a different skill on the next attempt.
    // Bring every gated skill up to `perSkill` first, then spend remaining seats on level-setting skills.
    // Avoid ending a short recipe early because one skill has no generator.
    const gatedSet = new Set<string>(meta.gated);
    const rotate = <T>(xs: readonly T[]): T[] => {
      if (!xs.length) return [];
      const o = (attemptNo - 1) % xs.length;
      return [...xs.slice(o), ...xs.slice(0, o)];
    };
    const gatedOrder = rotate(pools.filter((p) => gatedSet.has(p.skillId)));
    const levelOrder = rotate(pools.filter((p) => !gatedSet.has(p.skillId)));
    while (space() > 0 && gatedOrder.length) {
      const least = Math.min(...gatedOrder.map((p) => count(p.skillId)));
      if (least >= perSkill) break;
      gatedOrder.find((p) => count(p.skillId) === least)?.draw();
    }
    const order = [...levelOrder, ...gatedOrder];
    while (space() > 0 && order.length) {
      const least = Math.min(...order.map((p) => count(p.skillId)));
      if (least >= perSkill && max - space() >= min) break;
      order.find((p) => count(p.skillId) === least)?.draw();
    }
    const ordered = interleave(drafts, hashSeed(cpId, attemptNo, salt, "order"));
    if (make) ordered.push({ skillId: make, role: "gating", source: { kind: "make" }, debt: false });
    return ordered.map((d, idx) => ({ ...d, idx }));
  }

  /** The score of a submitted attempt (§7.6 "Pass", "Soft pass"). Pure. */
  static scoreCheckpoint = scoreCheckpoint;

  /** An unfinished attempt older than 3 days restarts with new items. */
  attemptStale(startedAt: string): boolean {
    const started = this.time.day(new Date(startedAt));
    return dayIndex(this.time.day()) - dayIndex(started) > CHECKPOINT.staleDays;
  }
}

export { softPassOffered };

/** Deterministic interleave: a seeded shuffle that then avoids two items of one skill in a row where it can. */
export function interleave<T extends { skillId: string }>(items: readonly T[], seed: number): T[] {
  let s = seed >>> 0 || 1;
  const rand = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const pool = [...items];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [pool[i], pool[j]] = [pool[j] as T, pool[i] as T];
  }
  const out: T[] = [];
  while (pool.length > 0) {
    const prev = out.at(-1)?.skillId;
    const i = pool.findIndex((x) => x.skillId !== prev);
    out.push(pool.splice(Math.max(0, i), 1)[0] as T);
  }
  return out;
}

/** A checkpoint of an advanced track (J.CP1, J.CP2, R.CP, A.CP): it gates only its track's capstones. */
export function isTrackCheckpoint(cpId: string): boolean {
  return TRACK_CHECKPOINTS.some((c) => c.cpId === cpId);
}

function joinWords(parts: readonly string[]): string {
  if (parts.length <= 1) return parts[0] ?? "";
  return `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}`;
}

/** "the U07 checkpoint" from a checkpoint title: "Melody checkpoint" stays as it is, "Melody" gains the word. */
/**
 * How a sentence names a track checkpoint (W7 gate): the registry titles are labels ("Jazz checkpoint 1"), so a
 * locked capstone read "Opens after the Jazz checkpoint 1." while Today and Progress said "the first jazz
 * checkpoint" (app/src/session/tracks-day.ts `TRACK_CP_NAME`). Both now say the same.
 */
export const TRACK_CP_PROSE: Readonly<Record<string, string>> = {
  "J.CP1": "the first jazz checkpoint",
  "J.CP2": "the second jazz checkpoint",
  "R.CP": "the rhythm checkpoint",
  "A.CP": "the sound checkpoint",
};

export function checkpointName(title: string): string {
  return /checkpoint/i.test(title) ? title : `${title} checkpoint`;
}
