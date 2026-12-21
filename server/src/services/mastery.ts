// Mastery (contracts §7.5, §7.7, §7.10; exercises §5.3): evidence in, per-skill P, D, R, level with
// hysteresis, debt and provisional flags out. `computeSkill` is pure and table-tested; the service
// gathers its inputs from the repositories and writes `skill_state`.
import type { Evidence, SkillMap, SkillState } from "@oak/api";
import { practiceCategories, type SkillDef, type SkillKind, skillOf } from "@oak/content-kit";
import { lessonFocus, trialSkills } from "@oak/drills";
import {
  cardWeight,
  EVIDENCE_WEIGHTS,
  MASTERY,
  nodeFreshness,
  nodeRetrievability,
  type ShadingCard,
} from "@oak/srs";
import type { DebtReason, MasteryLevel, SkillStateRow } from "../db/repos/mastery.ts";
import { addDays, dayIndex } from "../lib/days.ts";
import { creativePieceId } from "./capstone-evidence.ts";
import { LearnerTime, type ServiceContext } from "./context.ts";

export interface EvidenceItem {
  score: number;
  /** First-answer credit for confirming a provisional placement, including Show me. */
  setCredit?: number;
  weight: number;
  day: string;
  at: string;
  sourceKind: Evidence["sourceKind"];
  sourceId: string;
}

export interface SkillInput {
  kind: SkillKind;
  evidence: readonly EvidenceItem[];
  today: string;
  /** The introducing lesson is open (available, in progress or completed). */
  lessonOpen: boolean;
  /** The introducing lesson has been started or completed, or evidence exists. */
  introduced: boolean;
  /** Linked cards with their current recall; paused cards already left out. */
  cards: readonly ShadingCard[];
  /** P/Pr nodes with a linked family: is it at `masteryLevel`? `null` when no family is linked. */
  familyAtMastery: boolean | null;
  /** Nodes in a checkpoint's range: passed or soft-passed? `null` when the node has no checkpoint. */
  checkpointPassed: boolean | null;
  /** This skill requires voice input and there is no microphone. */
  noMic: boolean;
  previous: Pick<SkillStateRow, "level" | "debt" | "debtReason" | "provisional"> | null;
  /** A checked success was just added, as distinct from simply reading or refreshing this node. */
  newSuccess?: boolean;
  /** Day the node was last tested in a checkpoint (for `provisional`). */
  checkpointDay: string | null;
}

export interface SkillResult {
  P: number;
  D: number;
  R: number | null;
  M: number;
  weight: number;
  level: MasteryLevel;
  debt: boolean;
  debtReason: DebtReason | null;
  provisional: boolean;
  paused: boolean;
  freshness: number;
}

const SET_SOURCES = new Set<Evidence["sourceKind"]>(["srs-set", "gym-set", "anchor-set"]);

export function tauOf(kind: SkillKind): number {
  return kind === "fact" || kind === "concept" ? MASTERY.tau : MASTERY.tauEar;
}

/** `decay = 0.5 ^ (ageDays / 45)`; `P = (Σ w·decay·s + 0.5) / (Σ w·decay + 1)`. */
export function performance(evidence: readonly EvidenceItem[], today: string): number {
  let num = MASTERY.priorNum;
  let den = MASTERY.priorDen;
  for (const e of evidence) {
    const age = Math.max(0, dayIndex(today) - dayIndex(e.day));
    const decay = 0.5 ** (age / MASTERY.halfLifeDays);
    num += e.weight * decay * e.score;
    den += e.weight * decay;
  }
  return num / den;
}

/** Days in the last 60 with a checked success. Self-assessment contributes to P only. */
export function spreadDays(evidence: readonly EvidenceItem[], today: string): number {
  const from = addDays(today, -(MASTERY.daysWindow - 1));
  const days = new Set<string>();
  for (const e of evidence)
    if (
      e.sourceKind !== "self-transcription" &&
      e.score >= MASTERY.dayScore &&
      e.day >= from &&
      e.day <= today
    )
      days.add(e.day);
  return days.size;
}

export function computeSkill(input: SkillInput): SkillResult {
  const { evidence, today, kind } = input;
  const P = performance(evidence, today);
  const D = spreadDays(evidence, today);
  // The level moves only on evidence (contracts §7.5: "Low R never revokes mastery"; time away shows as
  // fading, §7.10). P decays with the age of the evidence, so judging the level by today's P would demote a
  // node after a long gap with nothing new to go on. The level, debt and lag rules read P and D as of the
  // node's latest evidence; the P returned (and M) are today's, for display and planning.
  const asOf = levelDay(evidence, today);
  const Pl = asOf === today ? P : performance(evidence, asOf);
  const Dl = asOf === today ? D : spreadDays(evidence, asOf);
  const weight = evidence.reduce((s, e) => s + e.weight, 0);
  const R = nodeRetrievability(input.cards);
  const freshness = nodeFreshness(input.cards) ?? 1;
  const tau = tauOf(kind);
  // Count successful work on distinct tasks. Multiple rules, retakes and
  // separately saved copies of one capstone are one creative assignment.
  const pieces = new Set(
    evidence
      .filter(
        (e) =>
          e.score >= MASTERY.dayScore &&
          (e.sourceKind === "rubric-rule" ||
            (e.sourceKind === "checkpoint" && e.sourceId.startsWith("piece/"))),
      )
      .map((e) => creativePieceId(e.sourceId)),
  ).size;

  let level: MasteryLevel;
  if (!input.lessonOpen && evidence.length === 0) level = "new";
  else if (!input.introduced && evidence.length === 0) level = "available";
  else if (Pl < MASTERY.practiced || weight < MASTERY.minWeight) level = "learning";
  else level = "practiced";

  if (level === "practiced") {
    const familyOk = input.familyAtMastery !== false;
    const checkpointOk = input.checkpointPassed !== false;
    const creativeOk = kind !== "creative" || pieces >= MASTERY.creativePieces;
    const meets = Pl >= tau && Dl >= MASTERY.minDays && familyOk && checkpointOk && creativeOk;
    // Hysteresis: mastered → practiced only when P < τ − 0.10. Low R never revokes mastery.
    const keeps = input.previous?.level === "mastered" && Pl >= tau - MASTERY.hysteresis;
    if (meets || keeps) level = "mastered";
  } else if (
    input.previous?.level === "mastered" &&
    Pl >= tau - MASTERY.hysteresis &&
    weight >= MASTERY.minWeight
  ) {
    level = "mastered";
  }

  // Decision 22. Moving the assessment date forward can lower P even on
  // a perfect return. Retain the earned level in that case, leaving P, R,
  // debt and the next review independent. A miss on the same day counts.
  const prior = input.previous?.level;
  if (
    ((prior === "mastered" && level !== "mastered") || (prior === "practiced" && level === "learning")) &&
    weight >= MASTERY.minWeight &&
    evidence.some((e) => e.day < asOf) &&
    evidence.every((e) => e.day !== asOf || e.score === 1)
  ) {
    level = prior;
  }

  // A checkpoint can assign debt even while earlier successes keep P high.
  // Recomputing its range, or opening the map, must not count as a follow-up.
  let debt = input.previous?.debt ?? false;
  let debtReason: DebtReason | null = debt ? (input.previous?.debtReason ?? null) : null;
  if (debt && input.newSuccess && Pl >= MASTERY.debtClear) {
    const checkedDays = new Set(
      evidence.filter((e) => e.sourceKind !== "self-transcription").map((e) => e.day),
    );
    if (checkedDays.size >= MASTERY.minDays) {
      debt = false;
      debtReason = null;
    }
  }
  if (!debt && kind === "production" && productionLags(evidence, today, Pl)) {
    debt = true;
    debtReason = "production-lag";
  }

  // Provisional (§7.5): a perceptual node in a passed checkpoint's range until a set ≥ 0.85 on a second day.
  let provisional = input.previous?.provisional ?? false;
  if (provisional) {
    const after = input.checkpointDay;
    const cleared = evidence.some(
      (e) =>
        SET_SOURCES.has(e.sourceKind) &&
        (e.setCredit ?? e.score) >= MASTERY.provisionalSet &&
        (after === null || e.day > after),
    );
    if (cleared) provisional = false;
  }

  return {
    P,
    D,
    R,
    M: P * (R ?? 1),
    weight,
    level,
    debt,
    debtReason: debt ? debtReason : null,
    provisional,
    paused: kind === "production" && input.noMic,
    freshness,
  };
}

/**
 * The day a node's level is judged on: its latest evidence day (today when it has none). Also when that day
 * is after today (a clock stepped back): the level does not move with the clock in either direction.
 */
export function levelDay(evidence: readonly EvidenceItem[], today: string): string {
  let last = "";
  for (const e of evidence) if (e.day > last) last = e.day;
  return last === "" ? today : last;
}

/** A production node lags when it has had evidence for 14 days or more and is still below `practiced`. */
export function productionLags(evidence: readonly EvidenceItem[], today: string, P: number): boolean {
  if (evidence.length === 0 || P >= MASTERY.practiced) return false;
  let first = today;
  for (const e of evidence) if (e.day < first) first = e.day;
  return dayIndex(today) - dayIndex(first) >= 14;
}

/** Evidence weight of a source (contracts §7.5). */
export function evidenceWeight(source: Evidence["sourceKind"], categoryBonus = 0): number {
  switch (source) {
    case "step":
      return EVIDENCE_WEIGHTS.step;
    case "retry":
      return EVIDENCE_WEIGHTS.retry;
    case "predict":
      return EVIDENCE_WEIGHTS.predict;
    case "checkpoint":
      return EVIDENCE_WEIGHTS.checkpoint;
    case "srs-set":
      return EVIDENCE_WEIGHTS.srsSet + EVIDENCE_WEIGHTS.srsCategoryBonus * categoryBonus;
    case "gym-set":
      return EVIDENCE_WEIGHTS.gymSet;
    case "anchor-set":
      return EVIDENCE_WEIGHTS.anchorSet;
    case "rubric-rule":
      return EVIDENCE_WEIGHTS.rubricRule;
    case "self-transcription":
      return EVIDENCE_WEIGHTS.selfTranscription;
  }
}

/** Per-card recall for the skill map and R. Provided by the SRS service when it is wired. */
export type CardRecall = (cardId: string) => { retrievability: number; desiredRetention: number } | null;

export interface MasteryDeps {
  /** Per-card recall from the SRS service; without it nodes have `R = null` and full freshness. */
  recall?: CardRecall;
  /** The lesson status the gates compute (`locked` … `completed`). */
  lessonStatus?: (lessonId: string) => "locked" | "available" | "in_progress" | "completed";
}

interface MasterySnapshot {
  evidence: Map<string, ReturnType<ServiceContext["repos"]["mastery"]["allEvidence"]>>;
  states: Map<string, SkillStateRow>;
  lessons: Map<string, ReturnType<ServiceContext["repos"]["lessons"]["allProgress"]>[number]>;
  checkpoints: Map<string, ReturnType<ServiceContext["repos"]["checkpoints"]["allAttempts"]>>;
  cards: Map<string, ReturnType<ServiceContext["repos"]["srs"]["cards"]>[number]>;
  families: Map<string, ReturnType<ServiceContext["repos"]["srs"]["families"]>[number]>;
  profile: ReturnType<LearnerTime["profile"]>;
  today: string;
  nowIso: string;
}

export class MasteryService {
  readonly time: LearnerTime;
  readonly #recall: CardRecall;
  readonly #lessonStatus: NonNullable<MasteryDeps["lessonStatus"]>;
  #snap: MasterySnapshot | null = null;
  constructor(
    private readonly ctx: ServiceContext,
    deps: MasteryDeps = {},
  ) {
    this.time = new LearnerTime(ctx);
    this.#recall = deps.recall ?? (() => null);
    this.#lessonStatus = deps.lessonStatus ?? ((id) => ctx.repos.lessons.progress(id)?.status ?? "locked");
  }

  /** Run a synchronous read pass against a single bulk-loaded snapshot (re-entrant). */
  withSnapshot<T>(fn: () => T): T {
    if (this.#snap !== null) return fn();
    const evidence = new Map<string, ReturnType<ServiceContext["repos"]["mastery"]["allEvidence"]>>();
    for (const e of this.ctx.repos.mastery.allEvidence()) {
      const list = evidence.get(e.skillId);
      if (list) list.push(e);
      else evidence.set(e.skillId, [e]);
    }
    const checkpoints = new Map<string, ReturnType<ServiceContext["repos"]["checkpoints"]["allAttempts"]>>();
    for (const a of this.ctx.repos.checkpoints.allAttempts()) {
      const list = checkpoints.get(a.cpId);
      if (list) list.push(a);
      else checkpoints.set(a.cpId, [a]);
    }
    const profile = this.time.profile();
    this.#snap = {
      evidence,
      states: new Map(this.ctx.repos.mastery.allStates().map((s) => [s.skillId, s])),
      lessons: new Map(this.ctx.repos.lessons.allProgress().map((p) => [p.lessonId, p])),
      checkpoints,
      cards: new Map(this.ctx.repos.srs.cards().map((c) => [c.card.id, c])),
      families: new Map(this.ctx.repos.srs.families().map((f) => [f.familyId, f])),
      profile,
      today: this.time.day(),
      nowIso: this.time.iso(),
    };
    try {
      return fn();
    } finally {
      this.#snap = null;
    }
  }

  /** Adds evidence (skipped for disputed or tutor-typed work by the caller) and recomputes the skills touched. */
  addEvidence(items: readonly Omit<Evidence, "at" | "day">[]): Evidence[] {
    const at = this.time.iso();
    const day = this.time.day();
    const out: Evidence[] = [];
    for (const item of items) {
      if (!this.#attributable(item)) continue;
      const e: Evidence = { ...item, score: Math.min(1, Math.max(0, item.score)), at, day };
      const saved = this.ctx.repos.mastery.addEvidence(e);
      out.push({ ...e, at: saved.at });
    }
    const succeeded = new Set(
      out
        .filter((e) => e.sourceKind !== "self-transcription" && e.score >= MASTERY.dayScore)
        .map((e) => e.skillId),
    );
    for (const skill of new Set(out.map((e) => e.skillId))) this.recompute(skill, succeeded.has(skill));
    return out;
  }

  /**
   * Evidence a family hands to every skill it lists (a drill set, a gym or anchor set, an own-audio checklist row)
   * counts only for the skills whose introducing lesson the learner has started: a composite family such as
   * `fam.mix.harmony` lists the skills of later units and of the advanced tracks, and a set played at U13 is not
   * evidence for applied chords (U15.L02) or a jazz voicing (J1.L04). Mastery moves only on evidence (decision 22);
   * the skill map then shows nothing as practised before it is taught. Direct evidence (steps, predictions,
   * checkpoints, rubric rules) names its skills itself and is kept.
   */
  #attributable(item: Omit<Evidence, "at" | "day">): boolean {
    if (!SET_SOURCES.has(item.sourceKind) && item.sourceKind !== "self-transcription") return true;
    const by = this.ctx.content.skill(item.skillId)?.introducedBy;
    if (by === undefined || by === null) return true;
    const status = this.#lessonStatus(by);
    return status === "in_progress" || status === "completed";
  }

  shadingCards(skillId: string): (ShadingCard & { cardId: string })[] {
    const def = this.ctx.content.skill(skillId);
    if (!def) return [];
    const snap = this.#snap;
    const out: (ShadingCard & { cardId: string })[] = [];
    const counted = new Set<string>();
    const families = this.ctx.content.familiesOfSkill(def.id);
    for (const f of families) {
      const stored = snap ? (snap.cards.get(f.id) ?? null) : this.ctx.repos.srs.card(f.id);
      if (stored === null || stored.card.status === "paused" || stored.card.status === "retired") continue;
      // Earlier questions in a mixed family say nothing about recall
      // for a later topic while its category or level is still locked.
      if (
        practiceCategories(f, def.id).length &&
        !lessonFocus(f, def.id, (id) =>
          snap
            ? snap.lessons.get(id)?.status === "completed"
            : this.ctx.repos.lessons.progress(id)?.status === "completed",
        )
      )
        continue;
      const state = snap ? (snap.families.get(f.id) ?? null) : this.ctx.repos.srs.family(f.id);
      // A graduated family contributes through its composite card (§7.10).
      const id = stored.card.status === "graduated" && state?.compositeId ? state.compositeId : f.id;
      if (counted.has(id)) continue;
      // The scheduler projects a mix's recall onto the eligible members only (e.g. Quiet mode).
      const r = this.#recall(f.id);
      if (r === null) continue;
      counted.add(id);
      const perceptual = f.kind !== "concept";
      out.push({ ...r, cardId: id, weight: cardWeight(stored.card.kind, perceptual) });
    }
    for (const cardId of this.ctx.content.factIdsOfSkill(def.id)) {
      const stored = snap ? (snap.cards.get(cardId) ?? null) : this.ctx.repos.srs.card(cardId);
      if (stored === null || stored.card.status === "paused" || stored.card.status === "retired") continue;
      const r = this.#recall(cardId);
      if (r !== null) out.push({ ...r, cardId, weight: 1 });
    }
    return out;
  }

  #familyAtMastery(def: SkillDef): boolean | null {
    if (def.kind !== "perceptual" && def.kind !== "production") return null;
    const families = this.ctx.content.familiesOfSkill(def.id).filter((f) => f.kind !== "concept");
    if (families.length === 0) return null;
    const snap = this.#snap;
    return families.some(
      (f) =>
        ((snap ? snap.families.get(f.id) : this.ctx.repos.srs.family(f.id))?.level ?? 0) >= f.masteryLevel,
    );
  }

  #checkpointPassed(def: SkillDef): boolean | null {
    const cp = def.checkpoint;
    if (cp === undefined) return null;
    const attempts = this.#snap
      ? (this.#snap.checkpoints.get(cp) ?? [])
      : this.ctx.repos.checkpoints.attempts(cp);
    return attempts.some((a) => a.passed || a.softPass);
  }

  #checkpointDay(evidence: readonly EvidenceItem[]): string | null {
    let day: string | null = null;
    for (const e of evidence) if (e.sourceKind === "checkpoint") day = e.day;
    return day;
  }

  /** Show me gives no skill evidence. Check the first-answer rate including those zero-credit
   * questions before treating the set as a day of independent hearing. A mixed review can
   * still establish another skill whose questions were answered without help. */
  setCredit(e: Evidence): number {
    if (!SET_SOURCES.has(e.sourceKind)) return e.score;
    const [set, familyId] = e.sourceId.split("#");
    if (!set || !familyId) return e.score;
    const family = this.ctx.content.family(familyId);
    if (!family) return e.score;
    const trials = this.ctx.repos.srs.trials(set);
    if (!trials.some((t) => t.familyId === familyId && t.revealed)) return e.score;
    const relevant = trials.filter(
      (t) =>
        t.familyId === familyId &&
        !t.response.skipped &&
        (!family.mic || (t.modality ?? "normal") === "normal") &&
        trialSkills(family, t.category, t.params).some((ref) => skillOf(ref) === e.skillId),
    );
    const answered = relevant.filter((t) => !t.revealed).length;
    return relevant.length ? (e.score * answered) / relevant.length : e.score;
  }

  inputOf(skillId: string): SkillInput | null {
    const def = this.ctx.content.skill(skillId);
    if (def === null) return null;
    const snap = this.#snap;
    const status = this.#lessonStatus(def.introducedBy);
    const evidence = snap ? (snap.evidence.get(def.id) ?? []) : this.ctx.repos.mastery.evidenceOf(def.id);
    const profile = snap ? snap.profile : this.time.profile();
    const prev = snap ? (snap.states.get(def.id) ?? null) : this.ctx.repos.mastery.state(def.id);
    const checkpointDay = this.#checkpointDay(evidence);
    return {
      kind: def.kind,
      evidence: prev?.provisional
        ? evidence.map((e) =>
            e.score >= MASTERY.provisionalSet && (!checkpointDay || e.day > checkpointDay)
              ? { ...e, setCredit: this.setCredit(e) }
              : e,
          )
        : evidence,
      today: snap ? snap.today : this.time.day(),
      lessonOpen: status !== "locked",
      introduced: status === "in_progress" || status === "completed" || evidence.length > 0,
      cards: this.shadingCards(def.id),
      familyAtMastery: this.#familyAtMastery(def),
      checkpointPassed: this.#checkpointPassed(def),
      noMic: def.category === "voice" && profile.inputKind === "none",
      previous: prev,
      checkpointDay,
    };
  }

  recompute(skillId: string, newSuccess = false): SkillStateRow | null {
    const input = this.inputOf(skillId);
    if (input === null) return null;
    const r = computeSkill({ ...input, newSuccess });
    return this.ctx.repos.mastery.saveState({
      skillId,
      P: r.P,
      R: r.R,
      D: r.D,
      level: r.level,
      debt: r.debt,
      debtReason: r.debtReason,
      provisional: r.provisional,
      paused: r.paused,
      updatedAt: this.time.iso(),
    });
  }

  /** Sets `debt` on a skill (soft pass, checkpoint level) without touching the rest. */
  setDebt(skillId: string, reason: DebtReason): void {
    const s = this.recompute(skillId);
    if (s === null) return;
    this.ctx.repos.mastery.saveState({ ...s, debt: true, debtReason: reason, updatedAt: this.time.iso() });
  }

  setProvisional(skillId: string): void {
    const s = this.recompute(skillId);
    if (s === null) return;
    this.ctx.repos.mastery.saveState({ ...s, provisional: true, updatedAt: this.time.iso() });
  }

  recomputeAll(): void {
    for (const s of this.ctx.content.skills()) this.recompute(s.id);
  }

  debts(): string[] {
    return this.ctx.repos.mastery
      .allStates()
      .filter((s) => s.debt)
      .map((s) => s.skillId);
  }

  /** `GET /api/skills/map`: every node of the graph, recomputed, with freshness and drying. */
  map(plannedSkills: ReadonlySet<string> = new Set(), reviveSec = 0): SkillMap {
    return this.withSnapshot(() => {
      const snap = this.#snap;
      const nodes: SkillState[] = [];
      for (const def of this.ctx.content.skills()) {
        const input = this.inputOf(def.id);
        if (input === null) continue;
        const r = computeSkill(input);
        nodes.push({
          skillId: def.id,
          P: r.P,
          R: r.R,
          D: r.D,
          M: r.M,
          level: r.level,
          debt: r.debt,
          debtReason: r.debtReason,
          provisional: r.provisional,
          paused: r.paused,
          freshness: r.freshness,
          drying: r.freshness < 1 && plannedSkills.has(def.id),
          updatedAt: snap?.states.get(def.id)?.updatedAt ?? snap?.nowIso ?? this.time.iso(),
          introducedAt: this.introducedAt(def, input),
        });
      }
      return { nodes, reviveSec };
    });
  }

  /**
   * Wave 7 (carry f1; wave7.md §5.6): when the skill was first introduced to this learner — the first evidence from
   * its introducing lesson, or that lesson's completion when the learner was found past it (the earlier of the two),
   * else the first evidence of any kind. Derived from append-only rows that never move (evidence, a lesson's
   * `completedAt`), so it is set once and never changes, through a backup round trip too. `null` while not introduced.
   */
  introducedAt(def: SkillDef, input: SkillInput | null = this.inputOf(def.id)): string | null {
    if (input === null || !input.introduced) return null;
    const by = def.introducedBy ?? null;
    let at: string | null = null;
    const take = (x: string | null | undefined) => {
      if (x !== null && x !== undefined && (at === null || x < at)) at = x;
    };
    if (by !== null) {
      for (const e of input.evidence) if (e.sourceId === by || e.sourceId.startsWith(`${by}/`)) take(e.at);
      const prog = this.#snap ? this.#snap.lessons.get(by) : this.ctx.repos.lessons.progress(by);
      take(prog?.completedAt);
    }
    if (at === null) for (const e of input.evidence) take(e.at);
    return at;
  }
}
