// The review-load governor of contracts §7.4 and §7.9. Pure policy: no ts-fsrs, no clock, no RNG. The
// caller (server/services/srs, or the simulation) owns the cards and feeds plain numbers in.
// Promoted from spikes/s7-srs/governor.ts and re-cut to the contract's rules.
//
// Levers, in the order they act on a day:
//   1. smoothBacklog   after a gap of 3 days or more, overdue items are dealt out over 5 to 7 days
//   2. planOverdueReleases  the wait bound (decision 27): a family still waiting `releaseAfterDays` after
//                      its lesson is released whatever the forecast says; room is made for it by graduating
//                      a family at its mastery level early or resting the most stable one in its composite
//                      (`restCandidate`); a resting family comes back once nothing waits (`pickRestReturn`)
//      pickReleases    then deferred cards are released, oldest first, while the 7-day forecast is below
//                      0.70 × budget (`admitNew` gives the counts only, and lets the oldest block the rest)
//   3. planWarmup      (planner.ts) a strict budget; leftovers stay due and are never shown as a count
//   4. capRelearning   after a gap, at most 3 cards a day enter relearning
//   5. shouldGraduate  a family at its mastery level with a 21-day stability joins a composite card
//   6. admitCreated    cards a lesson seeds are created `deferred` while the forecast is over 0.85 × budget;
//                      before that, `earlyGraduate(…, "time")` may graduate a family already at its mastery level
//
// The forecast (Wave 2): the window is today and the next 6 days; every return of a card inside it counts
// (a card returns after the interval a Good rating would give it today, or its cap); sets are measured
// against the budget less what the fact cards need (`classBudget`); and the caller passes as `budgetSec`
// the mean warm-up budget of the sessions the window will hold (checkpoint and capstone days are shorter).
//   7. makeDayPicker   a rescheduled card takes the least-loaded day inside its fuzz window
import { DECISION_2, DECISION_27, GOVERNOR, LEECH, RETURN, WARMUP_BUDGET_SEC } from "./constants.ts";
import type {
  Card,
  GovernorConfig,
  GraduationInput,
  IntakeForecast,
  OtherWorkSource,
  ReturnMode,
  ReviewItem,
} from "./types.ts";

/** The governor configuration for a session target, from the constants (the contract's numbers). */
export function governorFor(targetMinutes: 15 | 20 | 25, opts?: Partial<GovernorConfig>): GovernorConfig {
  return {
    budgetSec: WARMUP_BUDGET_SEC[targetMinutes],
    maxActivePerceptual: GOVERNOR.maxActivePerceptual,
    graduateDays: GOVERNOR.graduateDays,
    activeMaxIntervalDays: GOVERNOR.activeMaxIntervalDays,
    forecastDays: GOVERNOR.forecastDays,
    intakeMeanHigh: GOVERNOR.intakeMeanHigh,
    intakeDayHigh: GOVERNOR.intakeDayHigh,
    intakeMeanLow: GOVERNOR.intakeMeanLow,
    releasePerDay: { ...GOVERNOR.releasePerDay },
    newPerDay: { ...GOVERNOR.newPerDay },
    maxFactCardsPerLesson: GOVERNOR.maxFactCardsPerLesson,
    planFraction: GOVERNOR.planFraction,
    maxMicSets: GOVERNOR.maxMicSets,
    quiet: false,
    factShare: GOVERNOR.factShare,
    agingPerDay: GOVERNOR.agingPerDay,
    sessionsPerWeek: GOVERNOR.sessionsPerWeek,
    ...opts,
  };
}
/**
 * Decision 2 of docs/decisions.md applied: the configuration the 300-day simulation passes with. This is
 * the LIVE configuration: with the contract's bare numbers the gate of contracts §7.4 cannot hold (the
 * deferred queue grows without bound, see simulation.test.ts). Fact cards also need
 * `createSrs({ factRetention: DECISION_2.factRetention })`.
 */
export function recommendedGovernor(
  targetMinutes: 15 | 20 | 25,
  opts?: Partial<GovernorConfig>,
): GovernorConfig {
  return governorFor(targetMinutes, {
    activeMaxIntervalDays: DECISION_2.activeMaxIntervalDays,
    maxFactCardsPerLesson: DECISION_2.maxFactCardsPerLesson,
    releaseAfterDays: DECISION_27.releaseAfterDays,
    restMinReps: DECISION_27.restMinReps,
    ...opts,
  });
}
/** The live governor at the default 20-minute target. */
export const RECOMMENDED_GOVERNOR: Readonly<GovernorConfig> = recommendedGovernor(20);

// --- forecast and intake ------------------------------------------------------------------------

/** Seconds of review falling due on each of the next `days` + 1 days; index 0 is today and includes everything overdue. */
export function forecastLoad(items: readonly ReviewItem[], today: number, days: number): number[] {
  const load = new Array<number>(days + 1).fill(0);
  for (const it of items) {
    const d = Math.max(it.dueDay, it.deferUntilDay ?? it.dueDay, today) - today;
    if (d <= days) load[d] = (load[d] ?? 0) + it.sec;
  }
  return load;
}

/** Which work a forecast measures: everything, the sets (family, concept, composite), or fact cards. */
export type IntakeClass = "all" | "sets" | "facts";
const inClass = (it: ReviewItem, cls: IntakeClass) =>
  cls === "all" || (cls === "facts" ? it.cls === "fact" : it.cls !== "fact");
/**
 * Planning cost of an item in the forecast: its own seconds plus its half of the listen-only block that
 * follows every second perceptual set, and the blocked-intro sets still to come for a new family.
 */
export function forecastCost(it: ReviewItem): number {
  if (it.cls === "fact" || !it.perceptual) return it.sec;
  const listen = (GOVERNOR.listenBlockSec[0] + GOVERNOR.listenBlockSec[1]) / 4;
  return (it.sec + listen) * (it.blockedIntroPending ? 2 : 1);
}

/**
 * The intake throttle on the 7-day forecast (contracts §7.4). "Mean" is seconds per expected session: the
 * window's total divided by the sessions it holds at the learner's weekly goal, so a day off does not look
 * like spare room. With `cls` "sets" or "facts" the forecast covers that class only and the thresholds
 * apply to its share of the budget, which is how spike S7 made the throttle bind before the warm-up
 * overflows (a total-only throttle lets one class fill the other's room). `extraSec` adds work that is
 * about to be created (to ask "would it still fit?").
 */
export function intakeForecast(
  items: readonly ReviewItem[],
  today: number,
  cfg: GovernorConfig,
  extraSec = 0,
  cls: IntakeClass = "all",
): IntakeForecast {
  const { meanSec, maxDaySec, load } = classLoad(items, today, cfg, cls, extraSec);
  const budget = classBudget(items, today, cfg, cls);
  const state =
    meanSec > cfg.intakeMeanHigh * budget || maxDaySec > cfg.intakeDayHigh * budget
      ? "closed"
      : meanSec < cfg.intakeMeanLow * budget
        ? "open"
        : "hold";
  return { state, meanSec, maxDaySec, load, budgetSec: budget };
}
/** Number of practice sessions expected in the forecast, including today. */
function forecastSessions(cfg: GovernorConfig): number {
  return Math.max(1, (cfg.forecastDays * Math.min(7, Math.max(1, cfg.sessionsPerWeek))) / 7);
}

/** Time for first looks after existing reviews in the fact share and the whole warm-up. */
function factHeadroom(facts: IntakeForecast, all: IntakeForecast, cfg: GovernorConfig) {
  const limit = (cfg.todayBudgetSec ?? cfg.budgetSec) * cfg.planFraction;
  return {
    reserved: limit * cfg.factShare - (facts.load[0] ?? 0),
    spare: limit - (all.load[0] ?? 0),
  };
}

/**
 * Deck cards are introduced last, after deferred cards. Count every new
 * presentation against the week and its peak day, including those already
 * waiting for their first look. Checking only at the start of a batch could
 * introduce six cards on a day with room for one.
 */
export function deckRoom(
  items: readonly ReviewItem[],
  today: number,
  cfg: GovernorConfig,
  already: number,
): number {
  const capacity = Math.max(0, cfg.newPerDay.facts - already);
  if (!capacity) return 0;
  const facts = intakeForecast(items, today, cfg, 0, "facts");
  const sessions = forecastSessions(cfg);
  const meanRoom = (cfg.intakeMeanHigh * facts.budgetSec - facts.meanSec) * sessions;
  const dayRoom = cfg.intakeDayHigh * facts.budgetSec - (facts.load[0] ?? 0);
  let room = facts.state === "closed" ? 0 : Math.min(meanRoom, dayRoom);

  // A peak on another day can close the week even when today's reserved
  // fact time would sit idle. Use it if no first look is waiting. Borrow
  // additional time only inside the whole warm-up and weekly budgets.
  if (dayRoom >= 0 && room < capacity * GOVERNOR.factCardSec && !items.some((it) => it.fresh)) {
    const all = intakeForecast(items, today, cfg);
    const { reserved, spare } = factHeadroom(facts, all, cfg);
    const spareWeek =
      all.state === "closed" ? 0 : (cfg.intakeMeanHigh * cfg.budgetSec - all.meanSec) * sessions;
    room = Math.max(room, Math.min(reserved, dayRoom), Math.min(spareWeek, spare));
  }
  return Math.max(0, Math.min(capacity, Math.floor(room / GOVERNOR.factCardSec)));
}

export interface OpenDeckCard {
  cardId: string;
  deckId: string;
  newPerDay: number;
}

/**
 * When a stalled queue would take longer than the forecast window to
 * clear, protect decks with a slow daily pace. Rank the next card by how
 * many visits its deck still needs, spreading ties across the decks and
 * keeping catalog order within each deck.
 */
function catchUpOrder(
  open: readonly OpenDeckCard[],
  sessions: number,
  used: ReadonlyMap<string, number>,
): readonly OpenDeckCard[] {
  const counts = new Map<string, number>();
  for (const card of open) counts.set(card.deckId, (counts.get(card.deckId) ?? 0) + 1);
  const next = new Map<string, number>();
  const queue = open.map((card) => {
    const index = next.get(card.deckId) ?? 0;
    next.set(card.deckId, index + 1);
    const remaining = (counts.get(card.deckId) ?? 0) - index;
    const visits = Math.ceil(remaining / card.newPerDay);
    return { card, visits, position: index + (used.get(card.deckId) ?? 0) };
  });
  if (!queue.some((entry) => entry.visits > sessions)) return open;
  return queue.sort((a, b) => b.visits - a.visits || a.position - b.position).map((entry) => entry.card);
}

/**
 * Select cards from the open, unissued catalog in order. A long stretch of
 * short warm-ups can leave a deck stalled even after the learner has seen
 * every card dealt so far. After the wait bound, allow one deferred-size
 * batch as filler, then start the wait again. Older work takes precedence.
 */
export function planDeckIntake(args: {
  open: readonly OpenDeckCard[];
  items: readonly ReviewItem[];
  today: number;
  cfg: GovernorConfig;
  newFacts: number;
  newByDeck?: Readonly<Record<string, number>>;
  heldSince: number | null;
  deferredFacts: boolean;
  deferredFamilies: boolean;
}): { cards: OpenDeckCard[]; heldSince: number | null } {
  const { open, items, today, cfg, newFacts } = args;
  const capacity = cfg.newPerDay.facts - newFacts;
  if (!open.length || args.deferredFacts || capacity <= 0) return { cards: [], heldSince: null };
  // The fact share can have room even when sets last rated Hard or Again
  // would take the whole warm-up. Give those reviews a day ahead of new
  // deck cards. Reopening the plan must neither cancel nor renew the hold.
  const heldSince = args.heldSince ?? today;
  if (cfg.releaseAfterDays != null && heldSince === today) {
    let difficultSec = 0;
    for (const it of items) {
      if (
        it.cls === "fact" ||
        (cfg.quiet && it.mic) ||
        it.dueDay > today ||
        (it.deferUntilDay ?? today) > today
      )
        continue;
      const last = it.lastRatings?.at(-1);
      if (last === 1 || last === 2) difficultSec += it.sec;
      if (difficultSec > cfg.budgetSec) return { cards: [], heldSince };
    }
  }
  const used = new Map(Object.entries(args.newByDeck ?? {}));
  let queue = open;
  let room = deckRoom(items, today, cfg, newFacts);
  if (!room) {
    if (
      cfg.releaseAfterDays == null ||
      today - heldSince < cfg.releaseAfterDays ||
      args.deferredFamilies ||
      items.some((it) => it.fresh || (it.cls === "fact" && today - it.dueDay >= cfg.forecastDays))
    )
      return { cards: [], heldSince };
    room = Math.min(capacity, cfg.releasePerDay.facts);
    queue = catchUpOrder(open, forecastSessions(cfg), used);
  }
  const cards: OpenDeckCard[] = [];
  for (const card of queue) {
    if (cards.length >= room) break;
    const count = used.get(card.deckId) ?? 0;
    if (count >= card.newPerDay) continue;
    used.set(card.deckId, count + 1);
    cards.push(card);
  }
  return { cards, heldSince: null };
}

/** The forecast of one class: seconds per expected session, the heaviest day, the per-day load. */
function classLoad(
  items: readonly ReviewItem[],
  today: number,
  cfg: GovernorConfig,
  cls: IntakeClass,
  extraSec = 0,
): { meanSec: number; maxDaySec: number; load: number[] } {
  const usable = items.filter((it) => inClass(it, cls) && !(cfg.quiet && it.mic));
  // The window is the next `forecastDays` days, today included: day 0 … forecastDays − 1. A card capped at
  // a 7-day cadence returns exactly once inside it.
  const load = new Array<number>(cfg.forecastDays).fill(0);
  const sessions = forecastSessions(cfg);
  for (const it of usable) {
    const step = it.repeatDays !== undefined && it.repeatDays >= 1 ? it.repeatDays : Number.POSITIVE_INFINITY;
    // Each session can offer this card once. Seven calendar days with five
    // visits cannot produce seven warm-ups for a daily relearning card.
    let visits = 0;
    for (
      let d = Math.max(it.dueDay, it.deferUntilDay ?? it.dueDay, today) - today;
      d < cfg.forecastDays && visits < sessions;
      d += step
    ) {
      load[d] =
        (load[d] ?? 0) +
        (visits === 0 ? forecastCost(it) : forecastCost({ ...it, blockedIntroPending: false }));
      visits++;
    }
  }
  return {
    meanSec: (load.reduce((a, b) => a + b, 0) + extraSec) / sessions,
    maxDaySec: Math.max(0, ...load),
    load,
  };
}
/**
 * The seconds of a session a class may plan for. Facts keep up to their share (`factShare`); sets may use
 * the whole budget less what the fact cards are forecast to need, so room the facts leave is not wasted
 * (the planner's second pass gives it to sets on the day as well).
 */
export function classBudget(
  items: readonly ReviewItem[],
  today: number,
  cfg: GovernorConfig,
  cls: IntakeClass,
): number {
  if (cls === "all") return cfg.budgetSec;
  const factRoom = cfg.factShare * cfg.budgetSec;
  if (cls === "facts") return factRoom;
  const facts = classLoad(items, today, cfg, "facts").meanSec;
  return cfg.budgetSec - Math.min(factRoom, facts);
}
/** Mic visits one item contributes inside the 7-day forecast window. */
function micVisits(it: ReviewItem, today: number, cfg: GovernorConfig, sessions: number): number {
  if (!it.mic || it.cls === "fact") return 0;
  const step = it.repeatDays !== undefined && it.repeatDays >= 1 ? it.repeatDays : Number.POSITIVE_INFINITY;
  let n = 0;
  let visits = 0;
  for (
    let d = Math.max(it.dueDay, it.deferUntilDay ?? it.dueDay, today) - today;
    d < cfg.forecastDays && visits < sessions;
    d += step
  ) {
    const add = visits === 0 && it.blockedIntroPending ? 2 : 1;
    n += add;
    visits += add;
  }
  return n;
}

/**
 * Mic sets a session can hold are capped at `maxMicSets` (0 in Quiet mode). A production family is admitted
 * only while the 7-day forecast of mic sets per session stays under that cap × `intakeMeanHigh`, or the
 * mic sets would overflow every day however much time is left.
 */
export function micRoom(items: readonly ReviewItem[], today: number, cfg: GovernorConfig): boolean {
  if (cfg.quiet || cfg.maxMicSets === 0) return false;
  const sessions = forecastSessions(cfg);
  let n = 0;
  for (const it of items) n += micVisits(it, today, cfg, sessions);
  return n / sessions < cfg.maxMicSets * cfg.intakeMeanHigh;
}

/**
 * How many deferred cards may be released today, given the 7-day forecast: oldest first, at most 1 family
 * and 4 fact cards a day, only while the forecast mean is below 0.70 × budget, and never past the cap of
 * 12 active perceptual families. `waiting.families` counts the families that would take an active slot;
 * pass `activePerceptual: 0` for concept families, which the cap does not cover.
 */
export function admitNew(
  items: readonly ReviewItem[],
  waiting: {
    families: number;
    facts: number /** The oldest waiting family needs the microphone. */;
    nextFamilyMic?: boolean;
  },
  activePerceptual: number,
  today: number,
  cfg: GovernorConfig,
): { families: number; facts: number } {
  const setsOpen = intakeForecast(items, today, cfg, 0, "sets").state === "open";
  const factsOpen = intakeForecast(items, today, cfg, 0, "facts").state === "open";
  const slots = Math.max(0, cfg.maxActivePerceptual - activePerceptual);
  const micOk = !waiting.nextFamilyMic || micRoom(items, today, cfg);
  return {
    families:
      setsOpen && micOk ? Math.max(0, Math.min(waiting.families, cfg.releasePerDay.families, slots)) : 0,
    facts: factsOpen ? Math.max(0, Math.min(waiting.facts, cfg.releasePerDay.facts)) : 0,
  };
}

/** A card waiting in the deferred queue, as `pickReleases` sees it. */
export interface WaitingCard {
  cardId: string;
  /** `perceptual` and `production` families take an active slot; production ones also need mic room. */
  kind: "perceptual" | "production" | "concept" | "fact";
  /** Position in the queue: lower is older. */
  seq: number;
  /** Days the card has waited since it was created deferred (for `releaseAfterDays`). */
  waitedDays?: number;
}
/**
 * The deferred cards to release today (contracts §7.4): oldest first, at most 1 family and 4 fact cards a
 * day, families while the set forecast is open and facts while the fact forecast is open. A family that
 * cannot start today (no active slot, or a production family with no mic room) is passed over rather than
 * holding up the families behind it: a waiting concept family needs no slot.
 *
 * With `cfg.releaseAfterDays` (the wait bound of decision 27), a family that has waited that many days is
 * released whatever the set forecast says, within the same daily cap, slots and mic room. The live
 * callers run `planOverdueReleases` first, which also makes room; this covers what it left.
 */
export function pickReleases(
  items: readonly ReviewItem[],
  waiting: readonly WaitingCard[],
  activePerceptual: number,
  today: number,
  cfg: GovernorConfig,
): string[] {
  const out: string[] = [];
  const order = [...waiting].sort((a, b) => a.seq - b.seq || (a.cardId < b.cardId ? -1 : 1));
  const setsOpen = intakeForecast(items, today, cfg, 0, "sets").state === "open";
  const bound = cfg.releaseAfterDays ?? null;
  const overdue = (w: WaitingCard) => bound !== null && (w.waitedDays ?? 0) >= bound;
  let slots = Math.max(0, cfg.maxActivePerceptual - activePerceptual);
  let n = 0;
  for (const w of order) {
    if (n >= cfg.releasePerDay.families) break;
    if (w.kind === "fact" || !(setsOpen || overdue(w))) continue;
    if (w.kind !== "concept") {
      if (slots === 0) continue;
      if (w.kind === "production" && !micRoom(items, today, cfg)) continue;
      slots--;
    }
    out.push(w.cardId);
    n++;
  }
  const facts = intakeForecast(items, today, cfg, 0, "facts");
  if (facts.state === "open" && waiting.some((w) => w.kind === "fact")) {
    const { reserved, spare } = factHeadroom(facts, intakeForecast(items, today, cfg), cfg);
    const room = Math.floor(Math.max(0, reserved, spare) / GOVERNOR.factCardSec);
    out.push(
      ...order
        .filter((w) => w.kind === "fact")
        .slice(0, Math.min(room, cfg.releasePerDay.facts))
        .map((w) => w.cardId),
    );
  }
  return out;
}

/** An active perceptual or production family as the wait bound's room-making reads it. */
export interface ActiveFamily extends GraduationInput {
  cardId: string;
  /** A production (sung) family: resting it frees mic room. */
  mic: boolean;
  /** Review sets of its own so far (`Card.reps`). */
  reps: number;
  /** Its blocked-intro sets are not all done yet. */
  blockedIntroPending: boolean;
}
/** What `planOverdueReleases` decided for today. */
export interface OverdueReleasePlan {
  /** Active families at their mastery level that graduate into their composite now. */
  graduate: string[];
  /** Active families below their mastery level that rest in their composite now (decision 27). */
  rest: string[];
  /** Waiting families released now, whatever the forecast says. */
  release: string[];
}

/** The waiting perceptual and production families past `releaseAfterDays`, longest wait first. */
export function overdueFirstReviews(waiting: readonly WaitingCard[], cfg: GovernorConfig): WaitingCard[] {
  const bound = cfg.releaseAfterDays ?? null;
  if (bound === null) return [];
  const allowMic = !cfg.quiet && cfg.maxMicSets > 0;
  return waiting
    .filter(
      (w) =>
        (w.kind === "perceptual" || (w.kind === "production" && allowMic)) && (w.waitedDays ?? 0) >= bound,
    )
    .sort(
      (a, b) => (b.waitedDays ?? 0) - (a.waitedDays ?? 0) || a.seq - b.seq || (a.cardId < b.cardId ? -1 : 1),
    );
}

/**
 * The active family that rests in its composite to make room (decision 27): the most stable one (highest
 * `t90Days`) with at least `restMinReps` sets of its own, its blocked-intro sets done and its last rating
 * Good or Easy. A resting family is a composite member like a graduated one (2 trials whenever it is drawn,
 * recalled below 0.65) and comes back to its own card, where it left off, once nothing waits
 * (`pickRestReturn`). `null` when none qualifies or resting is off.
 */
export function restCandidate(active: readonly ActiveFamily[], cfg: GovernorConfig): string | null {
  const minReps = cfg.restMinReps ?? null;
  if (minReps === null) return null;
  let best: ActiveFamily | null = null;
  for (const f of active) {
    if (f.reps < minReps || f.blockedIntroPending || (f.consecutiveAgain ?? 0) > 0) continue;
    const last = f.lastRatings[f.lastRatings.length - 1];
    if (last === undefined || last < 3) continue;
    if (best === null || f.t90Days > best.t90Days || (f.t90Days === best.t90Days && f.cardId < best.cardId)) {
      best = f;
    }
  }
  return best?.cardId ?? null;
}

/**
 * The wait bound of decision 27 (contracts §7.4 as amended): a perceptual or production family still waiting
 * `releaseAfterDays` after the lesson that seeded it is released today whatever the forecast says, longest
 * wait first, at most `newPerDay.families` a day. Room is made for each one that needs it — no free slot,
 * the set forecast `closed`, or a sung family without mic room — by moving one active family into its
 * composite: one at its mastery level graduates early (`earlyGraduate(…, "time")`); otherwise the most
 * stable family rests there (`restCandidate`; for a sung family a sung one, which frees mic room). Runs
 * before `pickReleases`, also while a backlog is being cleared. Pure: `items` are today's planner items;
 * a family moved out is taken out of them for the next decision.
 */
export function planOverdueReleases(args: {
  items: readonly ReviewItem[];
  waiting: readonly WaitingCard[];
  active: readonly ActiveFamily[];
  activePerceptual: number;
  today: number;
  cfg: GovernorConfig;
}): OverdueReleasePlan {
  const { cfg, today } = args;
  const out: OverdueReleasePlan = { graduate: [], rest: [], release: [] };
  const overdue = overdueFirstReviews(args.waiting, cfg);
  let items = [...args.items];
  let active = [...args.active];
  let slots = Math.max(0, cfg.maxActivePerceptual - args.activePerceptual);
  const sessions = forecastSessions(cfg);
  for (const w of overdue) {
    if (out.release.length >= cfg.newPerDay.families) break;
    const needSlot = slots === 0;
    const needTime = intakeForecast(items, today, cfg, 0, "sets").state !== "open";
    const needMic = w.kind === "production" && !micRoom(items, today, cfg);
    const hardWait =
      cfg.releaseAfterDays !== null &&
      cfg.releaseAfterDays !== undefined &&
      (w.waitedDays ?? 0) >= cfg.releaseAfterDays * 2;
    if (needSlot || needTime || needMic) {
      let pool: ActiveFamily[];
      if (needMic) {
        const micActive = active.filter((f) => f.mic);
        const hasTrackedMic = micActive.some((f) => items.some((it) => it.cardId === f.cardId));
        pool = hasTrackedMic
          ? micActive.filter((f) => {
              const it = items.find((x) => x.cardId === f.cardId);
              return it !== undefined && micVisits(it, today, cfg, sessions) > 0;
            })
          : micActive;
      } else {
        pool = cfg.quiet ? active.filter((f) => !f.mic) : active;
      }
      const grad = earlyGraduate(pool, cfg, "time");
      const pick = grad ?? restCandidate(pool, cfg);
      if (pick !== null) {
        (grad !== null ? out.graduate : out.rest).push(pick);
        active = active.filter((f) => f.cardId !== pick);
        items = items.filter((it) => it.cardId !== pick);
        slots++;
        // If one eviction still leaves the 7-day set forecast closed (e.g. a small set left while a long
        // blocked-intro family enters), move a second mastered or stable family into its composite.
        if (!needMic && intakeForecast(items, today, cfg, 0, "sets").state === "closed") {
          const pool2 = (cfg.quiet ? active.filter((f) => !f.mic) : active).filter((f) => {
            const it = items.find((x) => x.cardId === f.cardId);
            return (
              it === undefined ||
              Math.max(it.dueDay, it.deferUntilDay ?? it.dueDay, today) - today < cfg.forecastDays
            );
          });
          const grad2 = earlyGraduate(pool2, cfg, "time");
          const pick2 =
            grad2 ??
            (active.length >= Math.floor(cfg.maxActivePerceptual / 2) ? restCandidate(pool2, cfg) : null);
          if (pick2 !== null) {
            (grad2 !== null ? out.graduate : out.rest).push(pick2);
            active = active.filter((f) => f.cardId !== pick2);
            items = items.filter((it) => it.cardId !== pick2);
            slots++;
          }
        }
      } else if (needSlot || (needMic && !hardWait)) continue; // slots are never exceeded; mic waits until hard bound
    }
    out.release.push(w.cardId);
    slots--;
    if (w.kind === "production") {
      items.push({
        cardId: w.cardId,
        cls: "family",
        family: null,
        domain: "production",
        sec: 0,
        dueDay: today,
        recall: 0,
        mic: true,
        perceptual: true,
        blockedIntroPending: true,
        linkedToNextLesson: false,
        debt: false,
        repair: false,
        skills: [],
      });
    }
  }
  return out;
}

/**
 * The resting family that comes back to its own card today (decision 27), or `null`: the one resting
 * longest, once no perceptual or production family is waiting, a slot is free and the set forecast is
 * open. After a full forecast window, a returning member already practising in a mix may
 * use spare time today if the projected mean still fits. A peak on another day should
 * not keep it in the mix indefinitely. At most one a day. A sung family also needs mic
 * room. It comes back where it left off (its card is
 * due at once, its level unchanged); a member recalled for low composite credit takes precedence (§7.4).
 */
export function pickRestReturn(args: {
  items: readonly ReviewItem[];
  resting: readonly { cardId: string; restedDays: number; mic: boolean; sec?: number }[];
  waitingFamilies: number;
  activePerceptual: number;
  today: number;
  cfg: GovernorConfig;
}): string | null {
  const { cfg } = args;
  if (args.waitingFamilies > 0 || args.activePerceptual >= cfg.maxActivePerceptual) return null;
  const forecast = intakeForecast(args.items, args.today, cfg, 0, "sets");
  const maxMean = forecast.budgetSec * cfg.intakeMeanHigh;
  if (forecast.meanSec > maxMean) return null;
  const due = forecast.load[0] ?? 0;
  const order = [...args.resting].sort(
    (a, b) => b.restedDays - a.restedDays || (a.cardId < b.cardId ? -1 : 1),
  );
  for (const r of order) {
    if (r.mic && !micRoom(args.items, args.today, cfg)) continue;
    // A light weekly mean can hide a full queue today. Keep a member in its
    // composite until its own set fits alongside the other scheduled sets.
    if (r.sec && r.sec + due > cfg.budgetSec * cfg.planFraction) continue;
    if (forecast.state !== "open") {
      if (r.restedDays < cfg.forecastDays || !r.sec) continue;
      const sec = r.sec + (GOVERNOR.listenBlockSec[0] + GOVERNOR.listenBlockSec[1]) / 4;
      if (sec + due > forecast.budgetSec) continue;
      if (forecast.meanSec + sec / forecastSessions(cfg) > maxMean) continue;
    }
    return r.cardId;
  }
  return null;
}

/**
 * Cards a lesson is about to seed: how many start `active` and how many are created `deferred`. Families are
 * deferred while the set forecast is closed (mean over 0.85 × the set share of the budget, or one day over
 * 1.25 × it), fact cards while the fact forecast is closed. Otherwise the daily caps apply (2 new families,
 * 6 new fact cards, counting what today already took), perceptual families stop at the active cap and
 * production (mic) families also need mic room (`micRoom`).
 */
export function admitCreated(args: {
  items: readonly ReviewItem[];
  today: number;
  /** Perceptual families the lesson seeds (no microphone). */
  perceptual: number;
  /** Production families the lesson seeds (they need the microphone; also capped by `micRoom`). */
  production?: number;
  /** Concept families the lesson seeds. */
  concept: number;
  facts: number;
  activePerceptual: number;
  /** New cards that already started today (seeded or released). */
  newToday: { families: number; facts: number };
  cfg: GovernorConfig;
}): { perceptual: number; production: number; concept: number; facts: number; closed: boolean } {
  const { cfg } = args;
  const setsForecast = intakeForecast(args.items, args.today, cfg, 0, "sets");
  const setsClosed =
    setsForecast.state === "closed" ||
    (setsForecast.meanSec >= 0.5 * setsForecast.budgetSec &&
      (setsForecast.load[0] ?? 0) > setsForecast.budgetSec);
  const factsClosed = intakeForecast(args.items, args.today, cfg, 0, "facts").state === "closed";
  let familyRoom = setsClosed ? 0 : Math.max(0, cfg.newPerDay.families - args.newToday.families);
  let slots = Math.max(0, cfg.maxActivePerceptual - args.activePerceptual);
  const perceptual = Math.min(args.perceptual, familyRoom, slots);
  familyRoom -= perceptual;
  slots -= perceptual;
  const production =
    (args.production ?? 0) > 0 && micRoom(args.items, args.today, cfg)
      ? Math.min(args.production ?? 0, familyRoom, slots, 1)
      : 0;
  familyRoom -= production;
  const concept = Math.min(args.concept, familyRoom);
  const facts = factsClosed
    ? 0
    : Math.min(args.facts, Math.max(0, cfg.newPerDay.facts - args.newToday.facts));
  return { perceptual, production, concept, facts, closed: setsClosed && factsClosed };
}

/**
 * The per-lesson limit on fact cards (decision 2: 2). The first `max` tested terms become cards; the rest
 * stay glossary entries.
 */
export function capLessonFacts<T>(
  tested: readonly T[],
  cfg: GovernorConfig,
): { cards: T[]; glossaryOnly: T[] } {
  const max = cfg.maxFactCardsPerLesson ?? tested.length;
  return { cards: tested.slice(0, max), glossaryOnly: tested.slice(max) };
}

// --- graduation ---------------------------------------------------------------------------------

/**
 * Whether a family stands at its mastery level for graduation: really there, or held at its highest open
 * level by a gate the learner has not reached (the gated-ladder rule of contracts §7.4).
 */
export function atMasteryForGraduation(
  input: Pick<GraduationInput, "level" | "masteryLevel" | "maxOpenLevel">,
): boolean {
  if (input.level >= input.masteryLevel) return true;
  return input.maxOpenLevel < input.masteryLevel && input.level >= input.maxOpenLevel;
}
/**
 * Graduation into a composite (contracts §7.4): at the mastery level (or gated at its highest open level),
 * `intervalAt(card, 0.9)` of at least 21 days, and the last two ratings Good or Easy.
 */
export function shouldGraduate(input: GraduationInput, cfg: GovernorConfig): boolean {
  if (!atMasteryForGraduation(input)) return false;
  if (!(input.t90Days >= cfg.graduateDays)) return false;
  const last = input.lastRatings.slice(-2);
  return last.length === 2 && last.every((r) => r >= 3);
}
/**
 * When the cap is hit: the family to graduate early (highest stability at or above its mastery level), or
 * `null`. "The cap" is the 12 active slots; with `reason: "time"` it is the warm-up time, when the intake
 * throttle would leave a new family waiting (see `admitCreated`) while an active family already stands at
 * its mastery level. It is read the same way in both cases: a family at its mastery level keeps being
 * sampled in its composite and is recalled the moment its composite credit falls below 0.65.
 */
export function earlyGraduate(
  active: readonly (GraduationInput & { cardId: string })[],
  cfg: GovernorConfig,
  reason: "slots" | "time" = "slots",
): string | null {
  if (reason === "slots" && active.length < cfg.maxActivePerceptual) return null;
  let best: (GraduationInput & { cardId: string }) | null = null;
  for (const f of active) {
    if (!atMasteryForGraduation(f)) continue;
    if ((f.consecutiveAgain ?? 0) >= LEECH.family.warnAt) continue;
    // Never before its first review set: a waiting family can reach its mastery level from in-lesson
    // evidence alone, and must still have its own first sets (decision 27).
    if (f.lastRatings.length === 0) continue;
    // A family held below its mastery level by a gate counts as there only with the gated-ladder proof
    // (contracts §7.4): a 21-day stability and two Good-or-better ratings. Without it a family seeded today
    // at level 1 of a gated ladder would graduate before its first review.
    if (f.level < f.masteryLevel && !shouldGraduate(f, cfg)) continue;
    if (best === null || f.t90Days > best.t90Days || (f.t90Days === best.t90Days && f.cardId < best.cardId)) {
      best = f;
    }
  }
  return best?.cardId ?? null;
}
/** The interval cap for a card of this status, or `undefined` for none beyond the kind's own. */
export function intervalCap(
  card: Pick<Card, "kind" | "status">,
  perceptual: boolean,
  cfg: GovernorConfig,
): number | undefined {
  if (card.kind === "family" && card.status === "active" && perceptual) {
    return cfg.activeMaxIntervalDays ?? undefined;
  }
  return undefined;
}

// --- return policy ------------------------------------------------------------------------------

/** The return policy of contracts §7.9 by gap length. */
export function returnMode(gapDays: number): ReturnMode {
  if (gapDays >= RETURN.loosenGap) return "light+loosen";
  if (gapDays >= RETURN.lightGap) return "light";
  if (gapDays >= RETURN.warmupGap) return "warmup";
  return "normal";
}

/** 0: inside the 0.75–0.90 band · 1: above it · 2: below it. The order a returning learner meets due items in. */
export function returnTier(recall: number): 0 | 1 | 2 {
  const [lo, hi] = RETURN.band;
  if (recall >= lo && recall <= hi) return 0;
  return recall > hi ? 1 : 2;
}
/** Sort key for the return order: band first (highest first), then just above it, then just under it. */
export function returnRank(recall: number): number {
  const tier = returnTier(recall);
  if (tier === 0) return 300 + recall;
  if (tier === 1) return 200 - recall;
  return 100 + recall;
}

/**
 * A learner who studies weekly can return from a gap at every visit. If the
 * last study day was still inside a spread, give it a turn to finish before
 * spreading the queue again. Otherwise the same low-recall cards move to the
 * end of every new window and intake never reopens. A second visit while the
 * original window is still active keeps its promised dates. The first Light
 * return starts its own spread. Two successive Light returns have the same
 * risk of starvation as weekly visits. The lesson policy uses the real gap.
 */
export function continuingBacklog(
  today: number,
  gapDays: number,
  previous: { start: number; until: number; light: boolean } | null,
): boolean {
  return (
    gapDays >= RETURN.warmupGap &&
    previous !== null &&
    (gapDays < RETURN.lightGap || previous.light) &&
    previous.start < today &&
    // Intake is still frozen on the final day. A four-day cadence can
    // land exactly there on every second visit, with no free turn at all.
    previous.until >= today - gapDays - 1
  );
}

/**
 * Spreads an overdue backlog over `N = clamp(ceil(overdueSeconds / budget), 5, 7)` days: card ID → the first
 * day it is offered. Items in the 0.75–0.90 band come first, highest first. FSRS state is untouched; the
 * rating uses the real elapsed time when the review happens. A family's first set is left out (offered today).
 */
export function smoothBacklog(
  overdue: readonly ReviewItem[],
  today: number,
  cfg: GovernorConfig,
): Map<string, number> {
  const out = new Map<string, number>();
  // A family's first set is never spread: it is planned first on the day back (contracts §7.4 "a family's first
  // set is planned before the opener and the priority order, after a gap too"). Dealt to the last day of the
  // spread, as its zero recall used to rank it, a family seeded on the eve of a break waited seven days.
  const items = (cfg.quiet ? overdue.filter((it) => !it.mic) : overdue).filter((it) => !it.firstSet);
  if (items.length === 0) return out;
  const total = items.reduce((a, it) => a + it.sec, 0);
  if (!(total > 0) || !(cfg.budgetSec > 0)) {
    for (const it of items) out.set(it.cardId, today);
    return out;
  }
  const [minDays, maxDays] = RETURN.backlogDays;
  const days = Math.min(maxDays, Math.max(minDays, Math.ceil(total / cfg.budgetSec)));
  const slice = total / days;
  const order = [...items].sort(
    (a, b) =>
      returnRank(b.recall) - returnRank(a.recall) || (a.cardId < b.cardId ? -1 : a.cardId > b.cardId ? 1 : 0),
  );
  let acc = 0;
  let first = 0;
  for (const it of order) {
    // An item belongs to the day its midpoint falls in, so a day's slice is never overfilled by a whole item.
    const k = Math.min(days - 1, Math.floor((acc + it.sec / 2) / slice));
    // With only one or two sets, the first midpoint can fall after today. Start
    // on the learner's return, keeping the spacing between later sets.
    if (out.size === 0) first = k;
    out.set(it.cardId, today + k - first);
    acc += it.sec;
  }
  return out;
}

/**
 * The Again-cascade cap of contracts §7.9: while a backlog is being cleared, at most 3 cards a day enter
 * relearning. After the third Again, items still to come with R below 0.60 wait for tomorrow (a family's
 * first set excepted).
 */
export function capRelearning<T extends Pick<ReviewItem, "recall" | "fresh" | "firstSet">>(
  remaining: readonly T[],
  againsToday: number,
  backlogMode: boolean,
): { keep: T[]; held: T[] } {
  if (!backlogMode || againsToday < RETURN.maxRelearnPerDay) return { keep: [...remaining], held: [] };
  const keep: T[] = [];
  const held: T[] = [];
  // A family's first set is not relearning: it is never held (its first review is bounded, decision 27).
  for (const it of remaining)
    (it.fresh || it.firstSet || it.recall >= RETURN.holdBelowR ? keep : held).push(it);
  return { keep, held };
}

// --- evidence from other work -------------------------------------------------------------------

/**
 * Whether work outside a card's own review counts as its review (contracts §7.4). An in-lesson ear, sing
 * or tap step, a gym set, a graded transcription step and a passed checkpoint review a linked card that is
 * due within the next 2 days; otherwise they are evidence only. Free practice reviews a card only when it
 * is already due. Only an active card can be reviewed at all.
 */
export function otherWorkCredit(args: {
  source: OtherWorkSource;
  status: Card["status"];
  /** The card's due day and today, as day indices. */
  dueDay: number;
  today: number;
}): "review" | "evidence-only" {
  if (args.status !== "active") return "evidence-only";
  const within = args.source === "practice" ? 0 : GOVERNOR.reviewIfDueDays;
  return args.dueDay - args.today <= within ? "review" : "evidence-only";
}

// --- load-balanced due days ---------------------------------------------------------------------

/** The day a card due on `day` will really be met: the first likely practice day on or after it (within a week). */
export function landingDay(day: number, likelyPracticeDay?: (day: number) => boolean): number {
  if (!likelyPracticeDay) return day;
  for (let k = 0; k < 7; k++) if (likelyPracticeDay(day + k)) return day + k;
  return day;
}
/**
 * Load balancer for `ReviewOptions.pickDay`. `loadByDay` maps a day index to the seconds already due that
 * day; the caller adds the reviewed card's seconds after each review so later reviews in the same session
 * spread out. `likelyPracticeDay` says whether the learner usually practises on a day: a card due on an
 * unlikely day is really met on the next likely one, so its load is counted there.
 */
export function makeDayPicker(
  loadByDay: ReadonlyMap<number, number>,
  today: number,
  likelyPracticeDay?: (day: number) => boolean,
): (ideal: number, lo: number, hi: number) => number {
  return (ideal, lo, hi) => {
    let pick = lo;
    let best = Number.POSITIVE_INFINITY;
    for (let d = lo; d <= hi; d++) {
      const land = landingDay(today + d, likelyPracticeDay);
      const cost = (loadByDay.get(land) ?? 0) + (land !== today + d ? 1e-2 : 0) + Math.abs(d - ideal) * 1e-3;
      if (cost < best) {
        best = cost;
        pick = d;
      }
    }
    return pick;
  };
}
/**
 * The learner's usual practice weekdays from recent session days (day indices): a weekday is likely when it
 * was used in at least half of the last 4 weeks. `undefined` until two weeks of history exist.
 */
export function likelyPracticeDays(
  sessionDays: readonly number[],
  today: number,
): ((day: number) => boolean) | undefined {
  const recent = new Set<number>();
  for (const d of sessionDays) {
    if (d >= today - 28 && d < today) recent.add(d);
  }
  if (recent.size === 0) return undefined;
  let earliest = Number.POSITIVE_INFINITY;
  for (const d of recent) if (d < earliest) earliest = d;
  const weeksSeen = Math.min(4, Math.floor((today - earliest) / 7));
  if (weeksSeen < 2) return undefined;
  const hits = new Array<number>(7).fill(0);
  for (const d of recent) {
    const w = ((d % 7) + 7) % 7;
    hits[w] = (hits[w] ?? 0) + 1;
  }
  return (day: number) => (hits[((day % 7) + 7) % 7] ?? 0) / weeksSeen >= 0.5;
}
