// Cards, reviews, `family_state`, graduation, composites and recall, through `@oak/srs` (contracts §7.1 to
// §7.4 and §7.9; decisions 2 and 27 of docs/decisions.md: the live governor is the simulated one). The service owns the scheduling rules; storage is behind
// the ports below, which the server implements over SQLite (`db/repos/srs.ts` satisfies `SrsStore`
// structurally; `SrsStatePort` is one JSON value, e.g. the `settings` row `srs.state`).
//
// Day boundaries are the learner's: local time zone and the 04:00 rollover. Every method takes `now`.
import type {
  FamilyState as FamilyStateDto,
  SrsCard as SrsCardDto,
  SrsReviewRequest,
  SrsReviewResult,
  WarmupItem,
} from "@oak/api";
import type { FamilyDef, FamilyId, HintRung, SkillId } from "@oak/content-kit";
import {
  type ActiveFamily,
  admitCreated,
  BLOCKED_INTRO_SETS,
  type Card,
  type CardKind,
  type CardStatus,
  capLessonFacts,
  capRelearning,
  cardWeight,
  compositeSetSec,
  continuingBacklog,
  createSrs,
  DECISION_2,
  dayFromIndex,
  dayIndex,
  earlyGraduate,
  factGrade,
  factMeta,
  familyMeta,
  GOVERNOR,
  type GovernorConfig,
  gradeFor,
  intervalCap,
  isDueOn,
  isPerceptualFamily,
  LEECH,
  landingDay,
  likelyPracticeDays,
  makeDayPicker,
  memberNeedsRecall,
  type OpenDeckCard,
  type OtherWorkSource,
  otherWorkCredit,
  overdueFirstReviews,
  type PlannedItem,
  pickReleases,
  pickRestReturn,
  planCompositeSet,
  planDeckIntake,
  planOverdueReleases,
  planReviewDay,
  planWarmup,
  RATING_NAME,
  type Rating,
  RETURN,
  type ReviewItem,
  type ReviewOutcome,
  recommendedGovernor,
  reviewItem,
  type Srs,
  shouldGraduate,
  smoothBacklog,
  stepGrade,
  stepLevel,
  WARMUP_BUDGET_SEC,
  WARMUP_GYM_SEC,
  WARMUP_SHORT_SEC,
  type WaitingCard,
  type WarmupPlan,
} from "@oak/srs";
import type { SrsRepo, StoredReview } from "../db/repos/srs.ts";
import { monotonicDay } from "../lib/days.ts";

// --- ports ----------------------------------------------------------------------------------------

/** A card row as stored (`srs_cards`). */
export interface StoredCard {
  card: Card;
  desiredRetention: number;
  payload: unknown;
  introducedBy: string | null;
  releasedAt: string | null;
  createdAt: string;
  updatedAt: string;
}
/** A `family_state` row. */
export interface FamilyStateRow {
  familyId: string;
  level: number;
  promoDay: string | null;
  categoryStats: Record<string, { n: number; hits: number; lastAt: string | null }>;
  confusion: Record<string, number>;
  blockedRemaining: number;
  compositeId: string | null;
  graduatedAt: string | null;
  updatedAt: string;
}
export interface RevlogEntry {
  cardId: string;
  reviewedAt: string;
  rating: Rating;
  revlog: StoredReview | null;
  drillSessionId: string | null;
  meanCredit: number | null;
  trialsTotal: number | null;
  medianRtMs: number | null;
}
/** Storage of cards, revlog and family state. `SrsRepo` (db/repos/srs.ts) implements it. */
export interface SrsStore {
  card(cardId: string): StoredCard | null;
  cards(filter?: { status?: CardStatus; kind?: CardKind }): StoredCard[];
  saveCard(
    card: Card,
    meta: {
      desiredRetention: number;
      payload?: unknown;
      introducedBy?: string | null;
      releasedAt?: string | null;
    },
    at: string,
  ): StoredCard;
  setCardStatus(cardId: string, status: CardStatus, at: string): void;
  addRevlog(entry: RevlogEntry): number;
  family(familyId: string): FamilyStateRow | null;
  families(): FamilyStateRow[];
  saveFamily(f: FamilyStateRow): FamilyStateRow;
}

/** The governor's small working state between requests. Stored as one JSON value. */
export interface SrsWorkingState {
  /** Card → the first learner day backlog smoothing offers it on (`YYYY-MM-DD`). */
  deferUntil: Record<string, string>;
  /** The last day of the current backlog window; no new cards are released until it has passed. */
  backlogUntil: string | null;
  /** The day the return-after-gap smoothing last ran (it runs once per return). */
  smoothedOn: string | null;
  /** The previous spread followed a Light return. Older states start with a fresh Light spread. */
  smoothedAfterLightGap?: boolean;
  /** The learner day the open deck queue first had no room for a new card. */
  deckHeldSince: string | null;
  /** Today's counters (reset when `day` changes). */
  today: {
    day: string;
    agains: number;
    newFamilies: number;
    newFacts: number;
    deckIntro: Record<string, number>;
    /** Families the wait bound (decision 27) released today. */
    overdueReleased?: number;
    /** Regular releases and returns already granted, across Today and Practice. */
    releasedFamilies?: number;
    releasedFacts?: number;
    restReturned?: boolean;
    /** Graded facts on this learner day, excluding quick recalls. */
    factAnswers?: number;
    /** Answers since the first "a little more" request. Absent during the warm-up. */
    extraFacts?: number;
  };
  /** Credits of the last composite trials of each graduated member, newest last. */
  compositeCredits: Record<string, number[]>;
  /** Members recalled from a composite, waiting for a free active slot. */
  recallPending: string[];
  /**
   * Families resting in their composite below their mastery level (decision 27): family → the learner day it
   * rested. One comes back to its own card once nothing waits (`pickRestReturn`).
   */
  resting: Record<string, string>;
  /** Order of deferral: card → sequence number (oldest is released first). */
  deferredSeq: Record<string, number>;
  seq: number;
  /** Learner days with a session, newest last (at most 40 kept), for the load balancer. */
  sessionDays: string[];
}
export interface SrsStatePort {
  get(): SrsWorkingState | null;
  put(state: SrsWorkingState): void;
}
export const EMPTY_SRS_STATE: SrsWorkingState = {
  deferUntil: {},
  backlogUntil: null,
  smoothedOn: null,
  deckHeldSince: null,
  today: { day: "", agains: 0, newFamilies: 0, newFacts: 0, deckIntro: {} },
  compositeCredits: {},
  recallPending: [],
  resting: {},
  deferredSeq: {},
  seq: 0,
  sessionDays: [],
};

/** What the service needs from the content catalog and the learner's course progress. */
export interface SrsCatalogPort {
  family(id: FamilyId): FamilyDef | null;
  /** Ladder limits from the completed lessons: the highest open level and the open categories. */
  levelLimits(id: FamilyId): { maxOpenLevel: number; topLevel: number; openCategories: string[] };
  /** A fact card (deck card or tested term): its answer speed and skills. `null` if unknown. */
  fact(cardId: string): { fastRtMs: number; skills: SkillId[] } | null;
  /** Deck cards whose gate lesson is completed, in deck order, with the deck's daily intake. */
  openDeckCards(): OpenDeckCard[];
}
/** Things about the learner the planner weighs. */
export interface SrsLearnerPort {
  profile(): {
    targetMinutes: 15 | 20 | 25;
    timeZone: string;
    rolloverHour: number;
    quiet: boolean;
    weeklyGoal: number;
    singToleranceCents: number;
  };
  /** Families with repair sets left (failed checkpoint skills). */
  repairFamilies(): FamilyId[];
  /** Skills with `debt`. */
  debtSkills(): SkillId[];
  /** Skills the next lesson builds on. */
  nextLessonSkills(): SkillId[];
  /** An explicit request to shelve a card survives changes in microphone availability. */
  isShelved?(id: string): boolean;
  /** Active (`open` or `in_rehab`) leeches for cooldown throttling and rehab slot planning. */
  activeLeeches?(): ReadonlyMap<
    string,
    { status: "open" | "in_rehab"; cooldownUntil: string | null; pair: [string, string] | null }
  >;
  /** The latest learner day with recorded activity: today never runs backwards past it (`monotonicDay`). */
  dayFloor?(): string | null;
  /** Count the just-recorded fact answer and credit each completed set to this learner day. */
  recordFact?(day: string, previous: number | undefined): number;
  /**
   * The kinds of the next `n` sessions of the learner's course (the New block of each), for the intake
   * throttle: checkpoint and capstone days have shorter warm-ups. Fewer than `n` when the course runs out.
   */
  upcomingSessions?(n: number): ("lesson" | "checkpoint" | "capstone" | "gym")[];
}
export interface SrsServiceDeps {
  store: SrsStore;
  state: SrsStatePort;
  catalog: SrsCatalogPort;
  learner: SrsLearnerPort;
}

/** Card IDs of the three composite cards. */
export const COMPOSITE_IDS = {
  pitch: "fam.mix.pitch",
  harmony: "fam.mix.harmony",
  rhythm: "fam.mix.rhythm",
} as const;
const isComposite = (id: string) => id.startsWith("fam.mix.");

export interface SeedRequest {
  /** The lesson that seeds the cards (`srs_cards.introduced_by`). */
  lessonId: string;
  /** Families whose unlock lesson this is. */
  families: FamilyId[];
  /** Concept families' first-attempt `adjustedScore` in the lesson (contracts §7.2: the seeding step rates them). */
  conceptScores?: Partial<Record<FamilyId, number>>;
  /** Tested terms. Without a judged attempt the card starts unrated. */
  terms: { factId: string; score: number | null }[];
  /** Assistance on each seeding step, by family or fact ID. */
  help?: Record<string, StepHelp>;
}
type StepHelp = Pick<ReviewOutcome, "extraReplays" | "hintRung" | "revealed"> & { attemptId?: number };

/** FSRS already records the previous schedule. Keep the extra Oak state needed to undo a reported grade. */
function withOrigin(
  review: StoredReview,
  attemptId: number | undefined,
  lastRatings: Card["lastRatings"],
  family?: FamilyStateRow | null,
  deferUntil?: string,
): StoredReview {
  if (attemptId === undefined) return review;
  const lesson: NonNullable<StoredReview["lesson"]> = { attemptId, lastRatings };
  if (family) {
    const { level, promoDay, blockedRemaining, updatedAt } = family;
    lesson.family = { level, promoDay, blockedRemaining, updatedAt };
  }
  if (deferUntil !== undefined) lesson.deferUntil = deferUntil;
  return { ...review, lesson };
}

export interface SeedResult {
  active: string[];
  deferred: string[];
  /** Tested terms over the per-lesson cap: they stay glossary entries. */
  glossaryOnly: string[];
  /** A family graduated early to make room (contracts §7.4 "When the cap is hit"). */
  graduatedEarly: string[];
}

export interface PlanOptions {
  budgetSec?: number;
  /** Days missed since the last qualifying day. */
  gapDays: number;
  micSetsUsed?: number;
  continuation?: boolean;
}

// --- the service ----------------------------------------------------------------------------------

export class SrsService {
  private constructor(
    private readonly deps: SrsServiceDeps,
    /** The scheduler for the learner's current zone (`rezone` replaces it after a zone change). */
    public srs: Srs,
  ) {}

  /** Decision 2 is live: fact cards at 0.85 desired retention (docs/decisions.md row 2). */
  static async create(deps: SrsServiceDeps): Promise<SrsService> {
    const p = deps.learner.profile();
    const srs = await createSrs({
      factRetention: DECISION_2.factRetention,
      timeZone: p.timeZone,
      rolloverHour: p.rolloverHour,
    });
    return new SrsService(deps, srs);
  }

  /** The live governor: decision 2 on the contract's numbers, Quiet mode and the weekly goal applied. */
  governor(targetMinutes?: 15 | 20 | 25): GovernorConfig {
    const p = this.deps.learner.profile();
    return recommendedGovernor(targetMinutes ?? p.targetMinutes, {
      quiet: p.quiet,
      sessionsPerWeek: Math.min(7, Math.max(1, p.weeklyGoal)),
    });
  }

  /**
   * The governor for intake decisions (releases, a lesson's new cards, deck intake): the 7-day forecast is
   * measured against the MEAN warm-up budget of the sessions the window will hold, as the simulation does
   * (checkpoint and capstone days have 3-minute warm-ups, gym days 4; past the course, lesson-sized days).
   */
  intakeGovernor(): GovernorConfig {
    const cfg = this.governor();
    const p = this.deps.learner.profile();
    const n = Math.max(1, Math.round((cfg.forecastDays * Math.min(7, cfg.sessionsPerWeek)) / 7));
    const kinds = this.deps.learner.upcomingSessions?.(n) ?? [];
    const budgets = kinds.map((k) =>
      k === "checkpoint" || k === "capstone"
        ? WARMUP_SHORT_SEC
        : k === "gym"
          ? WARMUP_GYM_SEC
          : WARMUP_BUDGET_SEC[p.targetMinutes],
    );
    while (budgets.length < n) budgets.push(WARMUP_BUDGET_SEC[p.targetMinutes]);
    return {
      ...cfg,
      budgetSec: budgets.reduce((a, b) => a + b, 0) / budgets.length,
      todayBudgetSec: budgets[0] ?? cfg.budgetSec,
    };
  }

  /** Today's learner day (never earlier than the latest day with recorded activity, `monotonicDay`). */
  day(now: Date): string {
    return dayFromIndex(this.todayIndex(now));
  }
  /** Today as a day index: the scheduler's day of `now`, held at the learner's activity floor. */
  todayIndex(now: Date): number {
    const raw = this.srs.dayOf(now);
    const floor = this.deps.learner.dayFloor?.() ?? null;
    return floor === null ? raw : dayIndex(monotonicDay(dayFromIndex(raw), floor));
  }

  /**
   * The scheduler counts days in the learner's zone and rollover: after a change in the profile, a new
   * scheduler is built for the new zone (cards keep their instants; only the day arithmetic moves).
   * Returns whether it changed.
   */
  /** Whether the scheduler counts days in the profile's current zone and rollover. */
  zoneCurrent(): boolean {
    const p = this.deps.learner.profile();
    return p.timeZone === this.srs.timeZone && p.rolloverHour === this.srs.rolloverHour;
  }
  async rezone(): Promise<boolean> {
    if (this.zoneCurrent()) return false;
    const p = this.deps.learner.profile();
    this.srs = await createSrs({
      factRetention: DECISION_2.factRetention,
      timeZone: p.timeZone,
      rolloverHour: p.rolloverHour,
    });
    return true;
  }

  // --- state ---

  private loadState(now: Date): SrsWorkingState {
    // Fields a newer version added default from EMPTY_SRS_STATE.
    const s: SrsWorkingState = structuredClone({ ...EMPTY_SRS_STATE, ...(this.deps.state.get() ?? {}) });
    s.today = { ...EMPTY_SRS_STATE.today, ...s.today, deckIntro: { ...(s.today.deckIntro ?? {}) } };
    const day = this.day(now);
    if (s.today.day !== day)
      s.today = { day, agains: 0, newFamilies: 0, newFacts: 0, deckIntro: {}, factAnswers: 0 };
    return s;
  }
  private saveState(s: SrsWorkingState): void {
    this.deps.state.put(s);
  }

  /** Count answers in commit order, even after a restart or at identical clock readings. */
  extraFacts(now: Date, begin: boolean, legacy: () => number): number {
    const s = this.loadState(now);
    if (s.today.extraFacts !== undefined) return s.today.extraFacts;
    const count = legacy();
    if (begin) {
      s.today.extraFacts = count;
      this.saveState(s);
    }
    return count;
  }

  // --- reading ---

  private familyRow(id: string, at: string): FamilyStateRow {
    return (
      this.deps.store.family(id) ?? {
        familyId: id,
        level: 1,
        promoDay: null,
        categoryStats: {},
        confusion: {},
        blockedRemaining: 0,
        compositeId: null,
        graduatedAt: null,
        updatedAt: at,
      }
    );
  }
  private isPerceptualCard(c: Card): boolean {
    if (c.kind === "composite") return true;
    if (c.kind !== "family") return false;
    const def = this.deps.catalog.family(c.id as FamilyId);
    return def ? isPerceptualFamily(def) : true;
  }
  /** How a deferred card waits for release (`pickReleases`): perceptual and production families take a slot. */
  private waitingKind(c: Card): WaitingCard["kind"] {
    if (c.kind === "fact") return "fact";
    if (c.kind === "concept" || !this.isPerceptualCard(c)) return "concept";
    return this.deps.catalog.family(c.id as FamilyId)?.mic === true ? "production" : "perceptual";
  }
  /** Active perceptual families as `earlyGraduate` reads them (those with a composite to join). */
  private graduationCandidates(now: Date) {
    const at = now.toISOString();
    return this.deps.store
      .cards({ status: "active", kind: "family" })
      .filter((c) => this.isPerceptualCard(c.card) && this.deps.catalog.family(c.card.id as FamilyId)?.mix)
      .map((c) => {
        const def = this.deps.catalog.family(c.card.id as FamilyId);
        const row = this.familyRow(c.card.id, at);
        const lim = this.deps.catalog.levelLimits(c.card.id as FamilyId);
        return {
          cardId: c.card.id,
          level: row.level,
          masteryLevel: def?.masteryLevel ?? Number.POSITIVE_INFINITY,
          maxOpenLevel: lim.maxOpenLevel,
          t90Days: this.srs.intervalAt(c.card, 0.9),
          lastRatings: c.card.lastRatings,
        };
      });
  }
  /** Active perceptual families as the wait bound's room-making reads them (decision 27). */
  private activeFamilies(now: Date): ActiveFamily[] {
    const at = now.toISOString();
    return this.graduationCandidates(now).map((g) => {
      const stored = this.deps.store.card(g.cardId);
      return {
        ...g,
        mic: this.deps.catalog.family(g.cardId as FamilyId)?.mic === true,
        reps: stored?.card.reps ?? 0,
        blockedIntroPending: this.familyRow(g.cardId, at).blockedRemaining > 0,
      };
    });
  }
  private activePerceptual(): number {
    return this.deps.store
      .cards({ status: "active", kind: "family" })
      .filter((s) => this.isPerceptualCard(s.card)).length;
  }

  /** The planner's view of every active card. */
  reviewItems(now: Date, state?: SrsWorkingState): ReviewItem[] {
    return this.collectItems(now, state ?? this.loadState(now), "forecast");
  }

  /** Cards already due, including a minute-scale step only once its clock has elapsed. */
  dueItems(now: Date, state?: SrsWorkingState): ReviewItem[] {
    return this.collectItems(now, state ?? this.loadState(now), "due");
  }

  /** Whether a card is due right now: intraday fact steps by exact instant, day-scale cards by learner day. */
  isCardDue(
    c: Pick<Card, "kind" | "dueAt" | "scheduledDays">,
    now: Date,
    today = this.todayIndex(now),
  ): boolean {
    // A 5-minute fact step counts towards today's forecast immediately. Use
    // the exact instant for practice, even across a learner-day rollover.
    const step = c.kind === "fact" && c.scheduledDays > 0 && c.scheduledDays < 1;
    return step ? this.srs.isDue(c as Card, now) : isDueOn(this.srs, c, today);
  }

  private collectItems(
    now: Date,
    s: SrsWorkingState,
    scope: "forecast" | "due" | "due-or-repair",
  ): ReviewItem[] {
    const today = this.todayIndex(now);
    const cfg = this.governor();
    const repair = new Set<string>(this.deps.learner.repairFamilies());
    const debt = new Set<string>(this.deps.learner.debtSkills());
    const next = new Set<string>(this.deps.learner.nextLessonSkills());
    const leeches = this.deps.learner.activeLeeches?.();
    const todayStr = this.day(now);
    const allFamilies = this.deps.store.families();
    const familyById = new Map(allFamilies.map((f) => [f.familyId, f]));
    const byComposite = new Map<string, typeof allFamilies>();
    for (const f of allFamilies) {
      if (!f.compositeId) continue;
      const list = byComposite.get(f.compositeId);
      if (list) list.push(f);
      else byComposite.set(f.compositeId, [f]);
    }
    const out: ReviewItem[] = [];
    for (const stored of this.deps.store.cards({ status: "active" })) {
      const c = stored.card;
      if (scope !== "forecast" && !(scope === "due-or-repair" && repair.has(c.id))) {
        if (!this.isCardDue(c, now, today)) continue;
      }
      const defer = s.deferUntil[c.id];
      const deferUntilDay = defer === undefined ? undefined : dayIndex(defer);
      let meta: ReturnType<typeof factMeta>;
      if (c.kind === "fact") {
        meta = factMeta(this.deps.catalog.fact(c.id)?.skills ?? []);
      } else if (c.kind === "composite") {
        const { members } = this.compositePlan(c.id, c.reps, s, cfg.quiet, byComposite.get(c.id));
        // A mix keeps its history while empty. Its last member may have
        // returned to its own card, or every member may need a mic today.
        if (!members.length) continue;
        meta = {
          cls: "composite",
          family: c.id as FamilyId,
          domain: c.id,
          sec: compositeSetSec(members.length),
          mic: members.some((m) => this.deps.catalog.family(m.family)?.mic === true),
          perceptual: true,
          skills: [],
        };
      } else {
        const def = this.deps.catalog.family(c.id as FamilyId);
        if (!def) continue;
        const row = familyById.get(c.id) ?? null;
        const cap = intervalCap(c, isPerceptualFamily(def), cfg);
        meta = familyMeta(def, {
          blockedIntroPending: (row?.blockedRemaining ?? 0) > 0,
          repair: repair.has(def.id),
          ...(cap !== undefined ? { repeatDays: cap } : {}),
        });
      }
      if (deferUntilDay !== undefined) meta.deferUntilDay = deferUntilDay;
      const leech = leeches?.get(c.id);
      if (leech) {
        meta.leech = true;
        if (leech.status === "open" && leech.cooldownUntil && leech.cooldownUntil > todayStr) {
          const coolDay = dayIndex(leech.cooldownUntil);
          meta.deferUntilDay = Math.max(meta.deferUntilDay ?? coolDay, coolDay);
        } else if (c.kind === "family" || c.kind === "concept") {
          meta.rehab = true;
        }
      }
      meta.debt = meta.skills.some((k) => debt.has(k));
      meta.linkedToNextLesson = meta.skills.some((k) => next.has(k));
      if (cfg.quiet && meta.mic) continue; // paused in Quiet mode
      out.push(reviewItem(this.srs, c, meta, now));
    }
    return out;
  }

  private compositePlan(
    id: string,
    reps: number,
    s: SrsWorkingState,
    quiet: boolean,
    preloadedMembers?: ReturnType<SrsServiceDeps["store"]["families"]>,
  ) {
    const members = preloadedMembers ?? this.deps.store.families().filter((f) => f.compositeId === id);
    return planCompositeSet(
      members.map((m) => ({
        family: m.familyId as FamilyId,
        recentCredits: s.compositeCredits[m.familyId] ?? [],
        mic: this.deps.catalog.family(m.familyId as FamilyId)?.mic ?? false,
        recalled: s.recallPending.includes(m.familyId),
      })),
      { quiet, setKey: `${id}:${reps}` },
    );
  }

  // --- the day ---

  private continuingBacklog(today: number, gapDays: number, s: SrsWorkingState): boolean {
    if (!s.backlogUntil || !s.smoothedOn) return false;
    return continuingBacklog(today, gapDays, {
      start: dayIndex(s.smoothedOn),
      until: dayIndex(s.backlogUntil),
      light: s.smoothedAfterLightGap === true,
    });
  }

  /** Fast read-only check: whether `prepareDay` could write anything today (avoids a SQLite write lock on steady-state GETs). */
  mayWriteOnPrepare(now: Date, gapDays: number): boolean {
    const raw = this.deps.state.get();
    const day = this.day(now);
    const today = this.todayIndex(now);
    const s = this.loadState(now);
    if (raw === null || (raw as { today?: { day?: string } }).today?.day !== day) return true;
    if (!s.sessionDays.includes(day)) return true;
    if (gapDays >= RETURN.warmupGap && s.smoothedOn !== day && !this.continuingBacklog(today, gapDays, s))
      return true;
    for (const d of Object.values(s.deferUntil)) if (dayIndex(d) <= today) return true;
    const cfg = this.governor();
    if (!cfg.quiet && this.pausedByQuiet().length > 0) return true;
    const backlog = s.backlogUntil !== null && dayIndex(s.backlogUntil) >= today;
    if (!backlog && s.recallPending.length > 0) return true;
    if (this.deps.store.cards({ status: "deferred" }).length > 0) return true;
    if (!backlog && Object.keys(s.resting).length > 0) return true;
    if (!backlog) {
      const intake = this.intakeGovernor();
      if (s.today.newFacts < intake.newPerDay.facts) {
        const issued = new Set(this.deps.store.cards({ kind: "fact" }).map((row) => row.card.id));
        for (const dc of this.deps.catalog.openDeckCards()) {
          if (!issued.has(dc.cardId) && (s.today.deckIntro[dc.deckId] ?? 0) < dc.newPerDay) return true;
        }
      }
      if (s.deckHeldSince !== null) return true;
    }
    return false;
  }

  private pausedByQuiet() {
    return this.deps.store
      .cards({ status: "paused", kind: "family" })
      .filter(
        ({ card }) =>
          this.deps.catalog.family(card.id as FamilyId)?.mic === true &&
          !this.deps.learner.isShelved?.(card.id),
      );
  }

  /**
   * Once per day before planning: backlog smoothing after a gap of 3+ days, recalled members into free
   * slots, deferred cards released and deck cards introduced (none of these while a backlog is cleared).
   * Idempotent within a day.
   */
  prepareDay(now: Date, gapDays: number): void {
    const raw = this.deps.state.get();
    const s = this.loadState(now);
    const before = raw === null ? null : JSON.stringify(s);
    const day = this.day(now);
    const today = this.todayIndex(now);
    const at = now.toISOString();
    const cfg = this.governor();
    if (!s.sessionDays.includes(day)) s.sessionDays = [...s.sessionDays, day].slice(-40);

    // 1. After a gap of 3 days or more, deal the overdue backlog out over 5 to 7 days (contracts §7.9).
    if (gapDays >= RETURN.warmupGap && s.smoothedOn !== day && !this.continuingBacklog(today, gapDays, s)) {
      const overdue = this.dueItems(now, { ...s, deferUntil: {} });
      const spread = smoothBacklog(overdue, today, cfg);
      s.deferUntil = {};
      let last = today;
      for (const [id, d] of spread) {
        if (d > today) s.deferUntil[id] = dayFromIndex(d);
        last = Math.max(last, d);
      }
      s.backlogUntil = spread.size ? dayFromIndex(last) : null;
      s.smoothedOn = day;
      s.smoothedAfterLightGap = gapDays >= RETURN.lightGap;
    }
    // Spent deferrals are dropped.
    for (const [id, d] of Object.entries(s.deferUntil)) if (dayIndex(d) <= today) delete s.deferUntil[id];
    const backlog = s.backlogUntil !== null && dayIndex(s.backlogUntil) >= today;

    // Production cards seeded while the learner was in Quiet mode were created paused (contracts §8.5). Once
    // the mic is back they join the deferred queue and are released like any other waiting family.
    if (!cfg.quiet)
      for (const stored of this.pausedByQuiet()) {
        this.deps.store.setCardStatus(stored.card.id, "deferred", now.toISOString());
        s.deferredSeq[stored.card.id] = ++s.seq;
      }

    if (!backlog) {
      // 2. Recalled composite members take free slots first, in the relearning state.
      for (const id of [...s.recallPending]) {
        if (this.activePerceptual() >= cfg.maxActivePerceptual) break;
        const stored = this.deps.store.card(id);
        if (!stored) continue;
        const res = this.srs.rate({ ...stored.card, status: "active" }, 1, now);
        this.deps.store.saveCard(res.card, { desiredRetention: stored.desiredRetention }, at);
        const row = this.familyRow(id, at);
        this.deps.store.saveFamily({ ...row, compositeId: null, graduatedAt: null, updatedAt: at });
        s.recallPending = s.recallPending.filter((x) => x !== id);
        delete s.compositeCredits[id];
        delete s.resting[id];
      }
    }
    // 3. The wait bound (decision 27), a backlog or not: a family still waiting `releaseAfterDays` after its
    // lesson is released today whatever the forecast says, and room is made for it (a family at its mastery
    // level graduates early, otherwise the most stable one rests in its composite). The forecast is
    // measured against the mean warm-up budget of the upcoming sessions.
    const intake = this.intakeGovernor();
    const deferred = new Map(this.deps.store.cards({ status: "deferred" }).map((d) => [d.card.id, d]));
    const waiting: WaitingCard[] = [...deferred.values()].map((d) => ({
      cardId: d.card.id,
      kind: this.waitingKind(d.card),
      seq: s.deferredSeq[d.card.id] ?? 0,
      waitedDays: Math.max(0, today - this.srs.dayOf(d.createdAt)),
    }));
    let cachedItems: ReviewItem[] | null = null;
    const getItems = () => (cachedItems ??= this.reviewItems(now, s));
    const release = (id: string) => {
      const d = deferred.get(id);
      if (!d) return;
      this.release(d, now, s);
      deferred.delete(id);
      cachedItems = null;
    };
    if (s.today.newFamilies < intake.newPerDay.families && overdueFirstReviews(waiting, intake).length) {
      const overdue = planOverdueReleases({
        items: getItems(),
        waiting,
        active: this.activeFamilies(now),
        activePerceptual: this.activePerceptual(),
        today,
        cfg: {
          ...intake,
          newPerDay: {
            ...intake.newPerDay,
            families: Math.max(0, intake.newPerDay.families - s.today.newFamilies),
          },
        },
      });
      for (const id of overdue.graduate) {
        this.graduate(id, now);
        cachedItems = null;
      }
      for (const id of overdue.rest) {
        this.graduate(id, now);
        s.resting[id] = day;
        cachedItems = null;
      }
      for (const id of overdue.release) release(id);
      s.today.overdueReleased = (s.today.overdueReleased ?? 0) + overdue.release.length;
    }
    if (!backlog) {
      // 4. Every request sees the remainder of both daily caps, even if a
      // previous request released cards or a lesson has just opened a deck.
      if (deferred.size) {
        const { releasedFamilies = 0, releasedFacts = 0, overdueReleased = 0 } = s.today;
        const families = Math.min(
          intake.releasePerDay.families - overdueReleased - releasedFamilies,
          intake.newPerDay.families - s.today.newFamilies,
        );
        const facts = Math.min(
          intake.releasePerDay.facts - releasedFacts,
          intake.newPerDay.facts - s.today.newFacts,
        );
        const remaining = waiting.filter((w) => deferred.has(w.cardId));
        const ids = pickReleases(getItems(), remaining, this.activePerceptual(), today, {
          ...intake,
          releasePerDay: { families: Math.max(0, families), facts: Math.max(0, facts) },
        });
        for (const id of ids) {
          if (deferred.get(id)?.card.kind === "fact")
            s.today.releasedFacts = (s.today.releasedFacts ?? 0) + 1;
          else s.today.releasedFamilies = (s.today.releasedFamilies ?? 0) + 1;
          release(id);
        }
      }
      // 5. A resting family comes back to its own card, where it left off, once nothing waits (decision 27).
      // One that reached its mastery level meanwhile (evidence from other work) simply stays graduated.
      const resting = [];
      for (const [id, since] of Object.entries(s.resting)) {
        const def = this.deps.catalog.family(id as FamilyId);
        const row = this.deps.store.family(id);
        if (!def || !row?.compositeId || row.level >= def.masteryLevel) {
          delete s.resting[id];
        } else if (!s.recallPending.includes(id)) {
          resting.push({
            cardId: id,
            restedDays: today - dayIndex(since),
            mic: def.mic === true,
            sec: def.trialsPerSet * def.estTrialSec,
          });
        }
      }
      const back =
        s.today.restReturned || !resting.length
          ? null
          : pickRestReturn({
              items: getItems(),
              resting,
              waitingFamilies: waiting.filter(
                (w) => deferred.has(w.cardId) && (w.kind === "perceptual" || w.kind === "production"),
              ).length,
              activePerceptual: this.activePerceptual(),
              today,
              cfg: intake,
            });
      if (back !== null) {
        const stored = this.deps.store.card(back);
        if (stored) {
          this.deps.store.saveCard(
            { ...stored.card, status: "active", dueAt: at },
            { desiredRetention: stored.desiredRetention },
            at,
          );
          const row = this.familyRow(back, at);
          this.deps.store.saveFamily({ ...row, compositeId: null, graduatedAt: null, updatedAt: at });
          delete s.compositeCredits[back];
          s.today.restReturned = true;
          cachedItems = null;
        }
        delete s.resting[back];
      }
      // 6. Respect each deck's pace and every limit already used today.
      const deferredFacts = waiting.some((w) => w.kind === "fact" && deferred.has(w.cardId));
      const open: OpenDeckCard[] = [];
      if (!deferredFacts && s.today.newFacts < intake.newPerDay.facts) {
        const issued = new Set(this.deps.store.cards({ kind: "fact" }).map((row) => row.card.id));
        for (const dc of this.deps.catalog.openDeckCards()) {
          if (!issued.has(dc.cardId) && (s.today.deckIntro[dc.deckId] ?? 0) < dc.newPerDay) open.push(dc);
        }
      }
      const batch = planDeckIntake({
        open,
        today,
        cfg: intake,
        items: open.length ? getItems() : [],
        newFacts: s.today.newFacts,
        newByDeck: s.today.deckIntro,
        heldSince: s.deckHeldSince === null ? null : dayIndex(s.deckHeldSince),
        deferredFacts,
        deferredFamilies: deferred.size > 0,
      });
      s.deckHeldSince = batch.heldSince === null ? null : dayFromIndex(batch.heldSince);
      for (const dc of batch.cards) {
        s.today.deckIntro[dc.deckId] = (s.today.deckIntro[dc.deckId] ?? 0) + 1;
        const card = this.srs.createCard("fact", dc.cardId, now);
        this.deps.store.saveCard(
          card,
          { desiredRetention: this.srs.desiredRetention("fact"), introducedBy: dc.deckId, releasedAt: at },
          at,
        );
        s.today.newFacts++;
      }
    }
    if (before === null || JSON.stringify(s) !== before) this.saveState(s);
  }

  private release(d: StoredCard, now: Date, s: SrsWorkingState): void {
    const at = now.toISOString();
    // A concept that missed its seeding grade has waited since the lesson.
    // Giving it a new due date here would erase those days of priority.
    const card: Card = { ...d.card, status: "active", dueAt: d.card.kind === "concept" ? d.card.dueAt : at };
    this.deps.store.saveCard(card, { desiredRetention: d.desiredRetention, releasedAt: at }, at);
    delete s.deferredSeq[card.id];
    if (card.kind === "family") {
      const def = this.deps.catalog.family(card.id as FamilyId);
      const row = this.familyRow(card.id, at);
      this.deps.store.saveFamily({
        ...row,
        blockedRemaining: def && isPerceptualFamily(def) ? BLOCKED_INTRO_SETS : 0,
        updatedAt: at,
      });
      s.today.newFamilies++;
    } else if (card.kind === "concept") s.today.newFamilies++;
    else if (card.kind === "fact") s.today.newFacts++;
  }

  /**
   * Today's warm-up (contracts §7.4) as the API's `WarmupItem`s. Call `prepareDay` first. Composite sets
   * carry their sampled members; family sets carry the family's level.
   */
  planWarmup(now: Date, opts: PlanOptions): { plan: WarmupPlan; items: WarmupItem[] } {
    const s = this.loadState(now);
    const cfg = this.governor();
    const today = this.todayIndex(now);
    const due = this.offeredDue(now, s, opts.gapDays);
    const plan = planWarmup(
      due,
      {
        today,
        gapDays: opts.gapDays,
        continuingBacklog: this.continuingBacklog(today, opts.gapDays, s),
        anchorFallback: this.anchorFallback(now),
        ...(opts.budgetSec !== undefined ? { budgetSec: opts.budgetSec } : {}),
        ...(opts.micSetsUsed !== undefined ? { micSetsUsed: opts.micSetsUsed } : {}),
        ...(opts.continuation ? { continuation: true } : {}),
      },
      cfg,
    );
    return {
      plan,
      items: plan.items.map((p, i) =>
        this.toWarmupItem(p, `${this.day(now)}:${opts.continuation ? "m" : "w"}:${i}`, s, cfg.quiet),
      ),
    };
  }
  /**
   * Due items as offered right now: while a backlog is being cleared and 3 cards have already entered
   * relearning today, items with R below 0.60 wait for tomorrow (the Again cascade of contracts §7.9).
   */
  private offeredDue(now: Date, s: SrsWorkingState, gapDays: number): ReviewItem[] {
    // Repair-queue families (a failed checkpoint's skills, §7.6) are scheduled into the next warm-ups
    // whether or not their card is due: the planner takes them right after the opener.
    const today = this.todayIndex(now);
    const due = this.collectItems(now, s, "due-or-repair");
    const backlog = s.backlogUntil !== null && dayIndex(s.backlogUntil) >= today;
    return capRelearning(due, s.today.agains, backlog || gapDays >= RETURN.warmupGap).keep;
  }
  /** A reviews-only day: the budget, then "a little more" blocks up to 12 minutes. */
  planReviewDay(now: Date, gapDays: number): ReturnType<typeof planReviewDay> {
    const s = this.loadState(now);
    const today = this.todayIndex(now);
    return planReviewDay(
      this.offeredDue(now, s, gapDays),
      {
        today,
        gapDays,
        continuingBacklog: this.continuingBacklog(today, gapDays, s),
        anchorFallback: this.anchorFallback(now),
      },
      this.governor(),
      // d22 (the learner's decision of 2026-11-13, reversing decision 23): the 12-minute cap covers "a little more"
      // alone, on top of whatever the first block (the warm-up) took.
      { warmupCounts: false },
    );
  }

  /** Four trials one level down from the highest-R mastered family (no mic in Quiet mode). */
  private anchorFallback(now: Date): ReviewItem | null {
    const cfg = this.governor();
    let best: { item: ReviewItem; r: number } | null = null;
    for (const stored of this.deps.store.cards({ kind: "family" })) {
      if (stored.card.status !== "active" && stored.card.status !== "graduated") continue;
      const def = this.deps.catalog.family(stored.card.id as FamilyId);
      if (!def || !isPerceptualFamily(def) || (cfg.quiet && def.mic)) continue;
      const row = this.deps.store.family(def.id);
      if (!row || row.level < def.masteryLevel || stored.card.reps === 0) continue;
      const it = reviewItem(this.srs, stored.card, familyMeta(def), now);
      if (!best || it.recall > best.r || (it.recall === best.r && it.cardId < best.item.cardId))
        best = { item: { ...it, sec: GOVERNOR.anchorTrials * def.estTrialSec }, r: it.recall };
    }
    return best?.item ?? null;
  }

  private toWarmupItem(p: PlannedItem, id: string, s: SrsWorkingState, quiet: boolean): WarmupItem {
    // The listening break reuses the preceding set, without rating it. A mix is
    // a planner, not a sound generator, so use one of its actual sampled members.
    let familyId = p.item.family;
    if (p.kind === "listen" && familyId && isComposite(familyId)) {
      const reps = this.deps.store.card(familyId)?.card.reps ?? 0;
      familyId = this.compositePlan(familyId, reps, s, quiet).members[0]?.family ?? null;
    }
    const row = familyId && !isComposite(familyId) ? this.deps.store.family(familyId) : null;
    const def = familyId && !isComposite(familyId) ? this.deps.catalog.family(familyId) : null;
    let members: FamilyId[] = [];
    let trials = p.kind === "fact-set" ? p.cardIds.length : 0;
    if (p.kind === "composite-set" && familyId) {
      const stored = this.deps.store.card(familyId);
      const set = this.compositePlan(familyId, stored?.card.reps ?? 0, s, quiet);
      members = set.members.map((m) => m.family);
      trials = set.trials;
    } else if (def) {
      trials = p.kind === "anchor" ? GOVERNOR.anchorTrials : def.trialsPerSet;
    }
    // Never above the level its gates open (contracts §7.3): a checkpoint's level-setting item can confirm a family at
    // its mastery level before every level's lesson is done; the set itself runs at the open level (drills.start).
    const open = def ? this.deps.catalog.levelLimits(def.id).maxOpenLevel : Number.POSITIVE_INFINITY;
    const own = row ? Math.min(row.level, open) : null;
    const level = own === null ? null : p.kind === "anchor" ? Math.max(1, own - 1) : Math.max(1, own);
    return {
      id,
      kind: p.kind,
      familyId: p.kind === "fact-set" ? null : familyId,
      members,
      cardIds: p.cardIds,
      level,
      trials: p.kind === "listen" ? 0 : p.kind === "rehab" ? 6 : trials,
      estSec: p.kind === "rehab" ? LEECH.rehabSec : p.estSec,
      mic: p.kind !== "listen" && p.kind !== "fact-set" && p.item.mic,
      rated: p.rated,
      ...(p.kind === "rehab"
        ? { rehabPair: this.deps.learner.activeLeeches?.().get(p.item.cardId)?.pair ?? null }
        : {}),
    };
  }

  // --- lessons seed cards ---

  /**
   * A completed lesson seeds its families and tested terms (contracts §7.4): at most 2 fact cards per
   * lesson (decision 2), the daily caps, the active cap (graduating a family early when one qualifies) and
   * the intake throttle decide which start `active` and which wait `deferred`. Concept and term cards get
   * their first rating from the lesson step that seeded them; a perceptual family's first sets are
   * blocked-intro sets in the following warm-ups.
   */
  seedFromLesson(req: SeedRequest, now: Date): SeedResult {
    const s = this.loadState(now);
    const at = now.toISOString();
    const cfg = this.governor();
    const today = this.todayIndex(now);
    const out: SeedResult = { active: [], deferred: [], glossaryOnly: [], graduatedEarly: [] };

    const defs = req.families
      .filter((id) => !this.deps.store.card(id))
      .map((id) => this.deps.catalog.family(id))
      .filter((d): d is FamilyDef => d !== null);
    const perceptual = defs.filter((d) => isPerceptualFamily(d) && !d.mic);
    const production = defs.filter((d) => isPerceptualFamily(d) && d.mic && !cfg.quiet);
    const paused = defs.filter((d) => isPerceptualFamily(d) && d.mic && cfg.quiet);
    const concept = defs.filter((d) => !isPerceptualFamily(d));
    const { cards: tested, glossaryOnly } = capLessonFacts(
      req.terms.filter((t) => !this.deps.store.card(t.factId)),
      cfg,
    );
    out.glossaryOnly = glossaryOnly.map((t) => t.factId);

    // The cap is hit: graduate the strongest family at its mastery level early.
    const want = perceptual.length + production.length;
    while (want > 0 && this.activePerceptual() + want > cfg.maxActivePerceptual) {
      const pick = earlyGraduate(this.graduationCandidates(now), cfg);
      if (!pick) break;
      this.graduate(pick, now);
      out.graduatedEarly.push(pick);
    }

    // The intake throttle measures the forecast against the mean warm-up budget of the upcoming sessions.
    const intake = this.intakeGovernor();
    const admitNow = () =>
      admitCreated({
        items: this.reviewItems(now, s),
        today,
        perceptual: perceptual.length,
        production: production.length,
        concept: concept.length,
        facts: tested.length,
        activePerceptual: this.activePerceptual(),
        newToday: { families: s.today.newFamilies, facts: s.today.newFacts },
        cfg: intake,
      });
    let admit = admitNow();
    // The time cap is hit (contracts §7.4): the throttle would leave a new family waiting while an active
    // family already stands at its mastery level. That one graduates early (it keeps being sampled in its
    // composite), and the lesson's family starts now instead of waiting.
    while (
      admit.perceptual + admit.production < perceptual.length + production.length &&
      s.today.newFamilies + admit.perceptual + admit.production + admit.concept < cfg.newPerDay.families
    ) {
      const pick = earlyGraduate(this.graduationCandidates(now), cfg, "time");
      if (!pick) break;
      this.graduate(pick, now);
      out.graduatedEarly.push(pick);
      admit = admitNow();
    }
    s.today.newFamilies += admit.perceptual + admit.production + admit.concept;
    s.today.newFacts += admit.facts;

    const create = (kind: CardKind, id: string, status: CardStatus, rating: Rating | null) => {
      let card = this.srs.createCard(kind, id, now, status);
      if (rating !== null) {
        const res = this.srs.rate(card, rating, now);
        card = res.card;
        this.deps.store.saveCard(
          card,
          {
            desiredRetention: this.srs.desiredRetention(kind),
            introducedBy: req.lessonId,
            releasedAt: status === "active" ? at : null,
          },
          at,
        );
        this.deps.store.addRevlog({
          cardId: id,
          reviewedAt: at,
          rating: res.rating,
          revlog: withOrigin(res.revlog, req.help?.[id]?.attemptId, []),
          drillSessionId: null,
          meanCredit: null,
          trialsTotal: null,
          medianRtMs: null,
        });
      } else {
        this.deps.store.saveCard(
          card,
          {
            desiredRetention: this.srs.desiredRetention(kind),
            introducedBy: req.lessonId,
            releasedAt: status === "active" ? at : null,
          },
          at,
        );
      }
      if (status === "deferred") s.deferredSeq[id] = ++s.seq;
      (status === "active" ? out.active : out.deferred).push(id);
    };
    const seedFamily = (def: FamilyDef, active: boolean, status?: CardStatus) => {
      const perceptualFam = isPerceptualFamily(def);
      const score = req.conceptScores?.[def.id];
      const rating =
        active && !perceptualFam && score !== undefined
          ? stepGrade(score, req.help?.[def.id] ?? NO_ASSIST)
          : null;
      create(
        perceptualFam ? "family" : "concept",
        def.id,
        status ?? (active ? "active" : "deferred"),
        rating,
      );
      const row = this.familyRow(def.id, at);
      this.deps.store.saveFamily({
        ...row,
        blockedRemaining: active && perceptualFam ? BLOCKED_INTRO_SETS : 0,
        updatedAt: at,
      });
    };
    perceptual.forEach((d, i) => {
      seedFamily(d, i < admit.perceptual);
    });
    production.forEach((d, i) => {
      seedFamily(d, i < admit.production);
    });
    concept.forEach((d, i) => {
      seedFamily(d, i < admit.concept);
    });
    // Production families in Quiet mode are created paused (contracts §8.5).
    for (const d of paused) seedFamily(d, false, "paused");
    tested.forEach((t, i) => {
      const active = i < admit.facts;
      const rating =
        active && t.score !== null ? stepGrade(t.score, req.help?.[t.factId] ?? NO_ASSIST) : null;
      create("fact", t.factId, active ? "active" : "deferred", rating);
    });
    this.saveState(s);
    return out;
  }

  // --- reviews ---

  /**
   * One rated review: a family or concept set, a composite set (with its per-member trial credits), or a
   * fact card. `null` rating for a disputed attempt or a mic-less skip (contracts §7.2).
   */
  review(
    req: SrsReviewRequest & {
      trials?: readonly { familyId: string; credit: number }[];
      disputed?: boolean;
      skipped?: boolean;
      lessonStep?: boolean;
      attemptId?: number;
    },
    now: Date,
  ): SrsReviewResult {
    const stored = this.deps.store.card(req.cardId);
    if (!stored) throw new Error(`@oak/server srs: unknown card ${req.cardId}`);
    const at = now.toISOString();
    const s = this.loadState(now);
    const cfg = this.governor();
    const c = stored.card;
    const today = this.todayIndex(now);
    const famRow = c.kind === "family" || c.kind === "concept" ? this.familyRow(c.id, at) : null;
    if (req.disputed || req.skipped) {
      return this.result(stored.card, null, famRow, null, false);
    }

    const def =
      c.kind === "family" || c.kind === "concept" ? this.deps.catalog.family(c.id as FamilyId) : null;
    const fastRtMs = def?.fastRtMs ?? this.deps.catalog.fact(c.id)?.fastRtMs ?? 4000;
    const o = req.outcome;
    let rating: Rating;
    const outcome: ReviewOutcome = {
      meanCredit: o.meanCredit,
      medianRtMs: o.medianRtMs,
      fastRtMs,
      extraReplays: o.extraReplays,
      hintRung: o.hintRung as HintRung,
      revealed: o.revealed,
      atOrAboveLevel: famRow === null || o.playedLevel === null || o.playedLevel >= famRow.level,
    };
    if (def?.mic) {
      if (o.meanAbsCents !== null) outcome.meanAbsCents = o.meanAbsCents;
      outcome.tolCents = this.deps.learner.profile().singToleranceCents;
    }
    if (req.lessonStep) {
      rating = stepGrade(o.meanCredit, outcome);
    } else if (c.kind === "fact") {
      rating = o.revealed ? 1 : factGrade(o.meanCredit >= 0.5, o.medianRtMs, fastRtMs, o.hintRung >= 1);
    } else {
      rating = gradeFor(outcome);
    }

    // Oak's interval policy: the governor's cadence cap and the load-balanced due day.
    const cap = intervalCap(c, this.isPerceptualCard(c), cfg);
    const items = this.reviewItems(now, s);
    const likely = likelyPracticeDays(s.sessionDays.map(dayIndex), today);
    const loadByDay = new Map<number, number>();
    for (const it of items) {
      if (it.dueDay <= today || it.cardId === c.id) continue;
      // makeDayPicker compares the days reviews will actually land on. A
      // weekend's due cards count toward Monday for a weekday learner.
      const day = landingDay(it.dueDay, likely);
      loadByDay.set(day, (loadByDay.get(day) ?? 0) + it.sec);
    }
    const res = this.srs.rate(c, rating, now, {
      pickDay: makeDayPicker(loadByDay, today, likely),
      ...(cap !== undefined ? { maxIntervalDays: cap } : {}),
    });
    const next: Card = res.card;
    this.deps.store.saveCard(next, { desiredRetention: stored.desiredRetention }, at);
    this.deps.store.addRevlog({
      cardId: c.id,
      reviewedAt: at,
      rating,
      revlog: withOrigin(
        { ...res.revlog, outcome },
        req.attemptId,
        c.lastRatings,
        famRow,
        s.deferUntil[c.id],
      ),
      ...(req.factSession
        ? { factSessionId: req.factSession.id, quickRecallOf: req.factSession.recallOf ?? null }
        : {}),
      drillSessionId: req.drillSessionId,
      meanCredit: o.meanCredit,
      trialsTotal: req.trials?.length ?? null,
      medianRtMs: o.medianRtMs,
    });
    // The Again cascade counts cards entering relearning today (contracts §7.9).
    if (rating === 1 && c.state === 2) s.today.agains++;
    if (c.kind === "fact" && req.drillSessionId === null && !req.factSession?.recallOf) {
      if (s.today.extraFacts !== undefined) s.today.extraFacts++;
      if (this.deps.learner.recordFact)
        s.today.factAnswers = this.deps.learner.recordFact(s.today.day, s.today.factAnswers);
    }
    delete s.deferUntil[c.id];

    let levelChange: "promoted" | "demoted" | null = null;
    let graduated = false;
    let row = famRow;
    if (row && def) {
      const lim = this.deps.catalog.levelLimits(def.id);
      const stepped = stepLevel(
        { level: row.level, promoDay: row.promoDay === null ? null : dayIndex(row.promoDay) },
        o.meanCredit,
        today,
        { ...lim, atOrAboveLevel: outcome.atOrAboveLevel },
      );
      levelChange = stepped.change;
      row = {
        ...row,
        level: stepped.level,
        promoDay: stepped.promoDay === null ? null : dayFromIndex(stepped.promoDay),
        blockedRemaining: Math.max(0, row.blockedRemaining - 1),
        updatedAt: at,
      };
      this.deps.store.saveFamily(row);
      if (isPerceptualFamily(def) && def.mix && next.status === "active") {
        if (
          shouldGraduate(
            {
              level: row.level,
              masteryLevel: def.masteryLevel,
              maxOpenLevel: lim.maxOpenLevel,
              t90Days: this.srs.intervalAt(next, 0.9),
              lastRatings: next.lastRatings,
            },
            cfg,
          )
        ) {
          this.graduate(def.id, now, req.attemptId);
          graduated = true;
          row = this.familyRow(def.id, at);
        }
      }
    }
    if (c.kind === "composite" && req.trials) {
      for (const t of req.trials) {
        const credits = [...(s.compositeCredits[t.familyId] ?? []), t.credit].slice(-GOVERNOR.recallWindow);
        s.compositeCredits[t.familyId] = credits;
        if (memberNeedsRecall(credits) && !s.recallPending.includes(t.familyId)) {
          s.recallPending.push(t.familyId);
          delete s.resting[t.familyId];
        }
      }
    }
    this.saveState(s);
    const final = this.deps.store.card(c.id)?.card ?? next;
    return this.result(final, rating, row, levelChange, graduated, res.leechTriggered);
  }

  /**
   * Clean rehab recovery review: after passing a 6-trial A/B contrast micro-set (`meanCredit >= 0.80`),
   * records a standard `Good` (3) rating and resets `consecutiveAgain = 0` without inflating stability.
   */
  resolveRehabReview(
    cardId: string,
    drillSessionId: string,
    outcome: SrsReviewRequest["outcome"],
    now: Date,
  ): SrsReviewResult | null {
    const stored = this.deps.store.card(cardId);
    if (!stored) return null;
    const at = now.toISOString();
    const s = this.loadState(now);
    const c = stored.card;
    const famRow = c.kind === "family" || c.kind === "concept" ? this.familyRow(c.id, at) : null;
    const cfg = this.governor();
    const cap = intervalCap(c, this.isPerceptualCard(c), cfg);
    const res = this.srs.rate(c, 3, now, { ...(cap !== undefined ? { maxIntervalDays: cap } : {}) });
    const next: Card = { ...res.card, consecutiveAgain: 0 };
    this.deps.store.saveCard(next, { desiredRetention: stored.desiredRetention }, at);
    const revOutcome: ReviewOutcome = {
      meanCredit: outcome.meanCredit,
      medianRtMs: outcome.medianRtMs,
      fastRtMs: 4000,
      extraReplays: outcome.extraReplays,
      hintRung: outcome.hintRung as HintRung,
      revealed: outcome.revealed,
      atOrAboveLevel: true,
    };
    this.deps.store.addRevlog({
      cardId: c.id,
      reviewedAt: at,
      rating: 3,
      revlog: { ...res.revlog, outcome: revOutcome },
      drillSessionId,
      meanCredit: outcome.meanCredit,
      trialsTotal: 6,
      medianRtMs: outcome.medianRtMs,
    });
    delete s.deferUntil[c.id];
    this.saveState(s);
    return { ...this.result(next, 3, famRow, null, false, false), leechStatus: "resolved" };
  }

  /**
   * Restore an attributed lesson rating inside the QA transaction. Keep the card unlocked and keep
   * later work, replaying its ratings in commit order (the learner's clock can move backwards).
   */
  disputeStep(
    repo: Pick<SrsRepo, "cardsRatedBy" | "revlog" | "removeRating" | "updateReview" | "removeCard">,
    attemptId: number,
    now: Date,
  ): void {
    for (const id of repo.cardsRatedBy(attemptId)) {
      const stored = this.deps.store.card(id);
      if (!stored) continue;
      const rows = repo.revlog(id).sort((a, b) => a.id - b.id);
      const start = rows.findIndex((r) => r.revlog?.lesson?.attemptId === attemptId);
      const first = rows[start];
      const origin = first?.revlog?.lesson;
      if (!first?.revlog?.prev || !origin) continue;
      const work = rows.slice(start);
      // Never discard newer state when a legacy or incomplete log cannot explain the current card.
      if (first.revlog.prev.reps + work.length !== stored.card.reps || work.some((r) => !r.revlog?.prev))
        continue;
      let card: Card = { ...stored.card, ...first.revlog.prev, lastRatings: origin.lastRatings };
      const state = this.loadState(now);
      const family = this.deps.store.family(id);
      const staircase =
        family && origin.family && family.updatedAt === work.at(-1)?.reviewedAt
          ? { ...family, ...origin.family }
          : null;
      if (staircase && staircase.graduatedAt === first.reviewedAt && card.status === "graduated") {
        card.status = "active";
        staircase.compositeId = null;
        staircase.graduatedAt = null;
      }
      if (work.length === 1 && origin.deferUntil && origin.deferUntil > state.today.day)
        state.deferUntil[id] = origin.deferUntil;
      for (const row of work) {
        const log = row.revlog;
        if (!log) continue;
        const at = new Date(row.reviewedAt);
        const again = row.rating === 1 && dayFromIndex(this.srs.dayOf(at)) === state.today.day;
        if (again && log.prev.state === 2) state.today.agains = Math.max(0, state.today.agains - 1);
        if (log.lesson?.attemptId === attemptId) {
          repo.removeRating(row.id);
          continue;
        }
        if (again && card.state === 2) state.today.agains++;
        const cap = intervalCap(card, this.isPerceptualCard(card), this.governor());
        const rated = this.srs.rate(card, row.rating, at, cap === undefined ? {} : { maxIntervalDays: cap });
        repo.updateReview(
          row.id,
          withOrigin(
            { ...rated.revlog, outcome: log.outcome },
            log.lesson?.attemptId,
            card.lastRatings,
            staircase ?? (family && log.lesson?.family ? { ...family, ...log.lesson.family } : null),
            log.lesson?.deferUntil,
          ),
        );
        card = rated.card;
        if (staircase && row.meanCredit !== null) {
          const next = stepLevel(
            {
              level: staircase.level,
              promoDay: staircase.promoDay === null ? null : dayIndex(staircase.promoDay),
            },
            row.meanCredit,
            this.srs.dayOf(at),
            {
              ...this.deps.catalog.levelLimits(id as FamilyId),
              atOrAboveLevel: log.outcome?.atOrAboveLevel ?? true,
            },
          );
          staircase.level = next.level;
          staircase.promoDay = next.promoDay === null ? null : dayFromIndex(next.promoDay);
          staircase.blockedRemaining = Math.max(0, staircase.blockedRemaining - 1);
          staircase.updatedAt = row.reviewedAt;
        }
      }
      if (staircase) this.deps.store.saveFamily(staircase);
      if (card.kind === "composite" && card.reps === 0) {
        delete state.deferUntil[id];
        repo.removeCard(id);
      } else {
        this.deps.store.saveCard(card, { desiredRetention: stored.desiredRetention }, now.toISOString());
      }
      this.saveState(state);
    }
  }

  /** Graduate a family into its composite: its card is suspended and the composite card exists. */
  private graduate(familyId: string, now: Date, attemptId?: number): void {
    const at = now.toISOString();
    const def = this.deps.catalog.family(familyId as FamilyId);
    const stored = this.deps.store.card(familyId);
    if (!def?.mix || !stored) return;
    const compositeId = COMPOSITE_IDS[def.mix];
    this.deps.store.setCardStatus(familyId, "graduated", at);
    const row = this.familyRow(familyId, at);
    this.deps.store.saveFamily({ ...row, compositeId, graduatedAt: at, updatedAt: at });
    if (!this.deps.store.card(compositeId)) {
      // The graduating set doubles as the composite card's first review.
      const res = this.srs.rate(this.srs.createCard("composite", compositeId, now), 3, now);
      this.deps.store.saveCard(
        res.card,
        { desiredRetention: this.srs.desiredRetention("composite"), introducedBy: familyId, releasedAt: at },
        at,
      );
      this.deps.store.addRevlog({
        cardId: compositeId,
        reviewedAt: at,
        rating: 3,
        revlog: withOrigin(res.revlog, attemptId, []),
        drillSessionId: null,
        meanCredit: null,
        trialsTotal: null,
        medianRtMs: null,
      });
    }
  }

  /**
   * When a gating lesson opens a graduated family's next level, it is recalled like any other member
   * (contracts §7.4 "Gated ladders"). Call after a lesson completes.
   */
  recallOpenedLadders(now: Date): string[] {
    const s = this.loadState(now);
    const recalled: string[] = [];
    for (const row of this.deps.store.families()) {
      // A resting family (decision 27) comes back through the rest queue, not here.
      if (!row.compositeId || s.recallPending.includes(row.familyId) || s.resting[row.familyId]) continue;
      const def = this.deps.catalog.family(row.familyId as FamilyId);
      if (!def || row.level >= def.masteryLevel) continue;
      if (this.deps.catalog.levelLimits(def.id).maxOpenLevel > row.level) {
        s.recallPending.push(row.familyId);
        recalled.push(row.familyId);
      }
    }
    this.saveState(s);
    return recalled;
  }

  /**
   * Work outside a card's own review (contracts §7.4): an in-lesson ear, sing or tap step, a gym set, a
   * graded transcription step or a checkpoint item moves the family's level, and counts as the card's
   * review only when the card is due within 2 days. Free practice reviews only a card already due.
   */
  otherWork(
    args: Partial<StepHelp> & {
      source: OtherWorkSource;
      familyId: FamilyId;
      meanCredit: number;
      medianRtMs: number;
      playedLevel: number | null;
      /** An individual lesson check has no measured set response time, unlike a lesson drill. */
      lessonStep?: boolean;
      meanAbsCents?: number | null;
    },
    now: Date,
  ): { reviewed: SrsReviewResult | null; levelChange: "promoted" | "demoted" | null } {
    const stored = this.deps.store.card(args.familyId);
    const at = now.toISOString();
    const today = this.todayIndex(now);
    if (!stored) return { reviewed: null, levelChange: null };
    const verdict = otherWorkCredit({
      source: args.source,
      status: stored.card.status,
      dueDay: this.srs.dayOf(stored.card.dueAt),
      today,
    });
    const request: SrsReviewRequest = {
      cardId: args.familyId,
      drillSessionId: null,
      outcome: {
        meanCredit: args.meanCredit,
        medianRtMs: args.medianRtMs,
        extraReplays: args.extraReplays ?? 0,
        hintRung: args.hintRung ?? 0,
        revealed: args.revealed ?? false,
        playedLevel: args.playedLevel,
        meanAbsCents: args.meanAbsCents ?? null,
      },
    };
    if (verdict === "review" && stored.card.kind !== "composite") {
      const r = this.review(
        {
          ...request,
          lessonStep: args.lessonStep === true,
          ...(args.attemptId === undefined ? {} : { attemptId: args.attemptId }),
        },
        now,
      );
      return { reviewed: r, levelChange: r.levelChange };
    }
    // Evidence only: the level staircase moves, the schedule does not.
    const def = this.deps.catalog.family(args.familyId);
    if (!def) return { reviewed: null, levelChange: null };
    const row = this.familyRow(args.familyId, at);
    const lim = this.deps.catalog.levelLimits(def.id);
    const stepped = stepLevel(
      { level: row.level, promoDay: row.promoDay === null ? null : dayIndex(row.promoDay) },
      args.meanCredit,
      today,
      { ...lim, atOrAboveLevel: args.playedLevel === null || args.playedLevel >= row.level },
    );
    this.deps.store.saveFamily({
      ...row,
      level: stepped.level,
      promoDay: stepped.promoDay === null ? null : dayFromIndex(stepped.promoDay),
      updatedAt: at,
    });
    return { reviewed: null, levelChange: stepped.change };
  }

  // --- views ---

  cardDto(stored: StoredCard, now: Date): SrsCardDto {
    const c = stored.card;
    return {
      cardId: c.id,
      kind: c.kind,
      status: c.status,
      desiredRetention: stored.desiredRetention,
      dueAt: c.dueAt,
      state: c.state,
      stability: c.stability,
      difficulty: c.difficulty,
      reps: c.reps,
      lapses: c.lapses,
      scheduledDays: c.scheduledDays,
      lastReviewAt: c.lastReviewAt,
      model: c.model,
      retrievability: this.srs.retrievability(c, now),
      introducedBy: stored.introducedBy,
      releasedAt: stored.releasedAt,
    };
  }
  familyDto(row: FamilyStateRow): FamilyStateDto {
    const lim = this.deps.catalog.levelLimits(row.familyId as FamilyId);
    return {
      familyId: row.familyId as FamilyId,
      level: Math.max(1, row.level),
      promoDay: row.promoDay,
      categoryStats: row.categoryStats,
      confusion: row.confusion,
      blockedRemaining: row.blockedRemaining,
      compositeId: (row.compositeId as FamilyId | null) ?? null,
      graduatedAt: row.graduatedAt,
      openCategories: lim.openCategories,
      maxOpenLevel: lim.maxOpenLevel,
    };
  }
  /**
   * Every rated, non-paused card with its recall, ρ and ω, for mastery's R (contracts §7.5) and map shading
   * (§7.10). A graduated family contributes through its composite: its own row carries the composite's R.
   */
  cardRecalls(now: Date): {
    cardId: string;
    kind: CardKind;
    status: CardStatus;
    retrievability: number;
    desiredRetention: number;
    weight: number;
    viaComposite: string | null;
  }[] {
    const out: ReturnType<SrsService["cardRecalls"]> = [];
    const byId = new Map(this.deps.store.cards().map((s) => [s.card.id, s]));
    // In Quiet mode production (sing) cards are paused: not in map shading either (contracts §8.5).
    const quiet = this.deps.learner.profile().quiet;
    for (const stored of byId.values()) {
      const c = stored.card;
      if (c.status === "paused" || c.status === "retired" || c.status === "deferred") continue;
      if (quiet && c.kind === "family" && this.deps.catalog.family(c.id as FamilyId)?.mic === true) continue;
      let source = stored;
      let via: string | null = null;
      if (c.status === "graduated") {
        const row = this.deps.store.family(c.id);
        const comp = row?.compositeId ? byId.get(row.compositeId) : undefined;
        if (!comp) continue;
        source = comp;
        via = comp.card.id;
      }
      // A new card has no recall measurement yet. Its scheduler value of zero isn't a lapse.
      if (source.card.reps === 0 || source.card.status !== "active") continue;
      out.push({
        cardId: c.id,
        kind: c.kind,
        status: c.status,
        retrievability: this.srs.retrievability(source.card, now),
        desiredRetention: source.desiredRetention,
        weight: cardWeight(c.kind, this.isPerceptualCard(c)),
        viaComposite: via,
      });
    }
    return out;
  }

  private result(
    card: Card,
    rating: Rating | null,
    row: FamilyStateRow | null,
    levelChange: "promoted" | "demoted" | null,
    graduated: boolean,
    leechTriggered = false,
  ): SrsReviewResult {
    return {
      cardId: card.id,
      rating: rating === null ? null : RATING_NAME[rating],
      dueAt: card.dueAt,
      scheduledDays: card.scheduledDays,
      status: card.status,
      familyState: row ? this.familyDto(row) : null,
      levelChange,
      graduated,
      ...(leechTriggered ? { leechTriggered: true } : {}),
    };
  }
}

const NO_ASSIST = { hintRung: 0, revealed: false, extraReplays: 0 } as const;
