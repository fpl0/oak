import { describe, expect, test } from "bun:test";
import {
  type ActiveFamily,
  admitCreated,
  admitNew,
  atMasteryForGraduation,
  capLessonFacts,
  capRelearning,
  continuingBacklog,
  DECISION_27,
  deckRoom,
  earlyGraduate,
  forecastLoad,
  type GovernorConfig,
  governorFor,
  intakeForecast,
  intervalCap,
  likelyPracticeDays,
  makeDayPicker,
  micRoom,
  otherWorkCredit,
  pickReleases,
  pickRestReturn,
  planDeckIntake,
  planOverdueReleases,
  RECOMMENDED_GOVERNOR,
  type ReviewItem,
  recommendedGovernor,
  restCandidate,
  returnMode,
  returnRank,
  shouldGraduate,
  smoothBacklog,
  type WaitingCard,
} from "./index.ts";

const T = 20_000;
let n = 0;
export const item = (o: Partial<ReviewItem> = {}): ReviewItem => ({
  cardId: o.cardId ?? `c${n++}`,
  cls: "family",
  family: null,
  domain: "pitch",
  sec: 60,
  dueDay: T,
  recall: 0.85,
  mic: false,
  perceptual: true,
  blockedIntroPending: false,
  linkedToNextLesson: false,
  debt: false,
  repair: false,
  skills: [],
  ...o,
});

describe("configuration", () => {
  test("the contract's numbers, and decision 2 on top of them", () => {
    expect([15, 20, 25].map((t) => governorFor(t as 15).budgetSec)).toEqual([240, 300, 360]);
    const c = governorFor(20);
    expect(c).toMatchObject({
      maxActivePerceptual: 12,
      graduateDays: 21,
      activeMaxIntervalDays: null,
      maxFactCardsPerLesson: null,
    });
    expect(c.releasePerDay).toEqual({ families: 1, facts: 4 });
    expect(c.newPerDay).toEqual({ families: 2, facts: 6 });
    const r = recommendedGovernor(15, { quiet: true });
    expect(r).toMatchObject({
      budgetSec: 240,
      activeMaxIntervalDays: 7,
      maxFactCardsPerLesson: 2,
      quiet: true,
    });
    expect(RECOMMENDED_GOVERNOR.budgetSec).toBe(300);
  });
});

describe("forecast and intake throttle", () => {
  const cfg = recommendedGovernor(20);
  test("forecastLoad puts everything overdue on today and respects deferral", () => {
    const load = forecastLoad(
      [
        item({ dueDay: T - 5 }),
        item({ dueDay: T + 2, sec: 30 }),
        item({ dueDay: T, deferUntilDay: T + 3 }),
        item({ dueDay: T + 9 }),
      ],
      T,
      7,
    );
    expect(load).toEqual([60, 0, 30, 60, 0, 0, 0, 0]);
  });

  test("states by the mean per session: open below 0.70, closed above 0.85, hold between", () => {
    // The window is today and the next 6 days: 7 days at 5 sessions a week = 5 sessions. Budget 300.
    const mean = (sec: number) =>
      intakeForecast([item({ sec, cls: "concept", perceptual: false })], T, cfg).meanSec;
    expect(mean(500)).toBeCloseTo(100, 6);
    const state = (sec: number) =>
      intakeForecast([item({ sec, cls: "concept", perceptual: false })], T, cfg).state;
    // All of it on one day: that day is over 1.25 × budget, which closes intake whatever the mean.
    expect(state(0.6 * 300 * 5)).toBe("closed");
    expect(state(1.2 * 300)).toBe("open");
    const spread = (perSession: number) =>
      intakeForecast(
        Array.from({ length: 7 }, (_, d) =>
          item({ dueDay: T + d, sec: (perSession * 5) / 7, cls: "concept", perceptual: false }),
        ),
        T,
        cfg,
      ).state;
    expect(spread(0.6 * 300)).toBe("open");
    expect(spread(0.8 * 300)).toBe("hold");
    expect(spread(0.9 * 300)).toBe("closed");
    // A card due on day 7 is outside the 7-day window.
    expect(mean(0) + intakeForecast([item({ dueDay: T + 7 })], T, cfg).meanSec).toBe(0);
  });

  test("per class: facts against their share, sets against the budget less what the facts need", () => {
    const facts = Array.from({ length: 7 }, (_, d) =>
      item({ dueDay: T + d, cls: "fact", perceptual: false, sec: (0.5 * 120 * 5) / 7 }),
    );
    const f = intakeForecast(facts, T, cfg, 0, "facts");
    expect(f.budgetSec).toBeCloseTo(0.4 * 300, 6);
    expect(f.meanSec).toBeCloseTo(60, 6);
    expect(f.state).toBe("open");
    // Sets may use the 240 s the facts leave; with no facts due they may use all 300 s.
    expect(intakeForecast(facts, T, cfg, 0, "sets")).toMatchObject({ meanSec: 0, budgetSec: 240 });
    expect(intakeForecast([], T, cfg, 0, "sets").budgetSec).toBe(300);
    // Facts never take more than their share from the sets.
    const heavy = facts.map((x) => ({ ...x, sec: x.sec * 3 }));
    expect(intakeForecast(heavy, T, cfg, 0, "facts").state).toBe("closed");
    expect(intakeForecast(heavy, T, cfg, 0, "sets").budgetSec).toBeCloseTo(180, 6);
    expect(intakeForecast(heavy, T, cfg, 0, "all").state).toBe("open");
  });

  test("every return inside the window counts; a blocked intro adds its extra set once; quiet leaves mic out", () => {
    const once = intakeForecast([item({ dueDay: T })], T, cfg, 0, "sets").meanSec;
    expect(intakeForecast([item({ dueDay: T, repeatDays: 7 })], T, cfg, 0, "sets").meanSec).toBeCloseTo(
      once,
      6,
    );
    expect(intakeForecast([item({ dueDay: T, repeatDays: 3 })], T, cfg, 0, "sets").meanSec).toBeCloseTo(
      3 * once,
      6,
    );
    const daily = item({ dueDay: T, repeatDays: 1, cls: "fact", sec: 8, perceptual: false });
    for (const sessionsPerWeek of [1, 3, 5, 7]) {
      const forecast = intakeForecast([daily], T, { ...cfg, sessionsPerWeek }, 0, "facts");
      expect(forecast.meanSec).toBe(daily.sec);
    }
    const blocked = intakeForecast(
      [item({ dueDay: T, repeatDays: 3, blockedIntroPending: true })],
      T,
      cfg,
      0,
      "sets",
    );
    expect(blocked.meanSec).toBeCloseTo(4 * once, 6);
    expect(intakeForecast([item({ mic: true })], T, { ...cfg, quiet: true }).meanSec).toBe(0);
  });

  test("pickReleases: oldest first, a family without a slot or mic room is passed over, facts while open", () => {
    const waiting: WaitingCard[] = [
      { cardId: "fam.a", kind: "perceptual", seq: 1 },
      { cardId: "fam.b", kind: "concept", seq: 2 },
      { cardId: "fam.c", kind: "perceptual", seq: 3 },
      ...Array.from(
        { length: 6 },
        (_, i): WaitingCard => ({ cardId: `fact.${i}`, kind: "fact", seq: 10 + i }),
      ),
    ];
    expect(pickReleases([], waiting, 5, T, cfg)).toEqual(["fam.a", "fact.0", "fact.1", "fact.2", "fact.3"]);
    // No active slot: the perceptual family waits, the concept family behind it starts.
    expect(pickReleases([], waiting, 12, T, cfg).slice(0, 1)).toEqual(["fam.b"]);
    // A production family with no mic room (quiet mode) is passed over too.
    const mic: WaitingCard[] = [
      { cardId: "fam.sing", kind: "production", seq: 1 },
      { cardId: "fam.ear", kind: "perceptual", seq: 2 },
    ];
    expect(pickReleases([], mic, 0, T, { ...cfg, quiet: true })).toEqual(["fam.ear"]);
    // Nothing is released while the forecast is not open.
    const busy = Array.from({ length: 30 }, () => item({ cls: "concept", perceptual: false, sec: 90 }));
    expect(pickReleases(busy, waiting, 0, T, cfg).filter((id) => id.startsWith("fam."))).toEqual([]);
  });

  test("pickReleases with the wait bound: a family past it starts whatever the forecast, within the caps", () => {
    const busy = Array.from({ length: 30 }, () => item({ cls: "concept", perceptual: false, sec: 90 }));
    const waiting: WaitingCard[] = [
      { cardId: "fam.young", kind: "perceptual", seq: 1, waitedDays: 3 },
      { cardId: "fam.old", kind: "perceptual", seq: 2, waitedDays: 14 },
      { cardId: "fam.older", kind: "perceptual", seq: 3, waitedDays: 20 },
    ];
    const bounded = { ...cfg, releaseAfterDays: 14 };
    // Off (the contract as written): nothing while the forecast is closed.
    expect(pickReleases(busy, waiting, 0, T, { ...cfg, releaseAfterDays: null })).toEqual([]);
    // On: the oldest family past the bound, one a day.
    expect(pickReleases(busy, waiting, 0, T, bounded)).toEqual(["fam.old"]);
    // Still no slot past 12.
    expect(pickReleases(busy, waiting, 12, T, bounded)).toEqual([]);
    // With the forecast open, the plain oldest-first rule applies.
    expect(pickReleases([], waiting, 0, T, bounded)).toEqual(["fam.young"]);
  });

  // The wait bound of decision 27: the room-making side.
  const fam = (o: Partial<ActiveFamily> & { cardId: string }): ActiveFamily => ({
    level: 2,
    masteryLevel: 4,
    maxOpenLevel: 7,
    t90Days: 10,
    lastRatings: [3, 3],
    mic: false,
    reps: 6,
    blockedIntroPending: false,
    ...o,
  });

  test("decision 27 is live: release after 2 days, rest after 3 sets of its own", () => {
    expect(cfg.releaseAfterDays).toBe(DECISION_27.releaseAfterDays);
    expect(cfg.restMinReps).toBe(DECISION_27.restMinReps);
    expect(DECISION_27.releaseAfterDays).toBeLessThan(DECISION_27.firstReviewWithinDays);
    // The contract's bare numbers have neither.
    expect(governorFor(20).releaseAfterDays ?? null).toBeNull();
    expect(governorFor(20).restMinReps ?? null).toBeNull();
  });

  test("restCandidate: the most stable family with 3 sets of its own, intro done, last rating Good", () => {
    const active = [
      fam({ cardId: "fam.stable", t90Days: 30 }),
      fam({ cardId: "fam.young", t90Days: 60, reps: 2 }),
      fam({ cardId: "fam.intro", t90Days: 60, blockedIntroPending: true }),
      fam({ cardId: "fam.lapsed", t90Days: 60, lastRatings: [3, 1] }),
      fam({ cardId: "fam.mid", t90Days: 20 }),
    ];
    expect(restCandidate(active, cfg)).toBe("fam.stable");
    expect(restCandidate(active.slice(1, 4), cfg)).toBeNull();
    expect(restCandidate(active, { ...cfg, restMinReps: null })).toBeNull();
  });

  test("planOverdueReleases: a family past the bound starts today; room comes from graduation, then resting", () => {
    const late: WaitingCard[] = [{ cardId: "fam.w", kind: "perceptual", seq: 1, waitedDays: 2 }];
    const active = [fam({ cardId: "fam.m", level: 4, t90Days: 25 }), fam({ cardId: "fam.low", t90Days: 40 })];
    const base = { items: [], waiting: late, active, today: T, cfg };
    // A free slot and an open forecast: no room needed.
    expect(planOverdueReleases({ ...base, activePerceptual: 5 })).toEqual({
      graduate: [],
      rest: [],
      release: ["fam.w"],
    });
    // Full slots: the family at its mastery level graduates early.
    expect(planOverdueReleases({ ...base, activePerceptual: 12 })).toEqual({
      graduate: ["fam.m"],
      rest: [],
      release: ["fam.w"],
    });
    // None at its mastery level: the most stable one rests in its composite.
    expect(
      planOverdueReleases({ ...base, active: [active[1] as ActiveFamily], activePerceptual: 12 }),
    ).toEqual({ graduate: [], rest: ["fam.low"], release: ["fam.w"] });
    // Nobody can make room and no slot is free: it waits (the 12 slots are never exceeded).
    expect(planOverdueReleases({ ...base, active: [], activePerceptual: 12 }).release).toEqual([]);
    // Not yet past the bound, or the bound off: nothing.
    expect(
      planOverdueReleases({
        ...base,
        waiting: [{ ...(late[0] as WaitingCard), waitedDays: 1 }],
        activePerceptual: 12,
      }),
    ).toEqual({ graduate: [], rest: [], release: [] });
    expect(
      planOverdueReleases({ ...base, activePerceptual: 12, cfg: { ...cfg, releaseAfterDays: null } }).release,
    ).toEqual([]);
  });

  test("planOverdueReleases: the forecast not open makes room too; a sung family frees a sung one; longest wait first, 2 a day", () => {
    const busy = Array.from({ length: 30 }, (_, i) => item({ cardId: `busy${i}`, sec: 90 }));
    const active = [
      fam({ cardId: "fam.ear", t90Days: 40 }),
      fam({ cardId: "fam.sing", mic: true, t90Days: 20 }),
    ];
    const waiting: WaitingCard[] = [
      { cardId: "fam.a", kind: "perceptual", seq: 1, waitedDays: 2 },
      { cardId: "fam.b", kind: "perceptual", seq: 2, waitedDays: 5 },
      { cardId: "fam.c", kind: "perceptual", seq: 3, waitedDays: 3 },
      { cardId: "fam.concept", kind: "concept", seq: 4, waitedDays: 9 },
    ];
    const plan = planOverdueReleases({ items: busy, waiting, active, activePerceptual: 4, today: T, cfg });
    expect(plan.release).toEqual(["fam.b", "fam.c"]);
    expect(plan.rest).toEqual(["fam.ear", "fam.sing"]);
    // A sung family without mic room: only a sung family can make it.
    const mics = Array.from({ length: 12 }, (_, i) => item({ cardId: `m${i}`, mic: true }));
    const sung: WaitingCard[] = [{ cardId: "fam.echo", kind: "production", seq: 1, waitedDays: 3 }];
    expect(
      planOverdueReleases({ items: mics, waiting: sung, active, activePerceptual: 4, today: T, cfg }),
    ).toEqual({
      graduate: [],
      rest: ["fam.sing"],
      release: ["fam.echo"],
    });
    // Without an active mic family to free room, needMic is not bypassed even when slots are free.
    expect(
      planOverdueReleases({
        items: mics,
        waiting: sung,
        active: [active[0] as ActiveFamily],
        activePerceptual: 4,
        today: T,
        cfg,
      }),
    ).toEqual({ graduate: [], rest: [], release: [] });
    // Quiet mode never releases production cards or evicts active mic families.
    const quietCfg = { ...cfg, quiet: true };
    expect(
      planOverdueReleases({ items: [], waiting: sung, active, activePerceptual: 4, today: T, cfg: quietCfg }),
    ).toEqual({ graduate: [], rest: [], release: [] });
    expect(
      planOverdueReleases({
        items: busy,
        waiting: [{ cardId: "fam.ear2", kind: "perceptual", seq: 1, waitedDays: 3 }],
        active: [fam({ cardId: "fam.sing", mic: true, t90Days: 40 })],
        activePerceptual: 12,
        today: T,
        cfg: quietCfg,
      }),
    ).toEqual({ graduate: [], rest: [], release: [] });
  });

  test("planOverdueReleases: needMic only rests mic families contributing to the 7-day window and updates mic load between releases", () => {
    // Out-of-window mic family has higher t90Days than in-window mic family: must rest the in-window one.
    const far = fam({ cardId: "fam.sing.far", mic: true, t90Days: 60 });
    const near = fam({ cardId: "fam.sing.near", mic: true, t90Days: 15 });
    const windowMics = [
      ...Array.from({ length: 8 }, (_, i) => item({ cardId: `m${i}`, mic: true, dueDay: T })),
      item({ cardId: "fam.sing.near", mic: true, dueDay: T }),
      item({ cardId: "fam.sing.far", mic: true, dueDay: T + 10 }),
    ];
    const sung: WaitingCard[] = [{ cardId: "fam.echo", kind: "production", seq: 1, waitedDays: 3 }];
    expect(
      planOverdueReleases({
        items: windowMics,
        waiting: sung,
        active: [far, near],
        activePerceptual: 4,
        today: T,
        cfg,
      }),
    ).toEqual({ graduate: [], rest: ["fam.sing.near"], release: ["fam.echo"] });

    // If the only restable active mic family is outside the 7-day window, do not rest it or release the waiting family.
    expect(
      planOverdueReleases({
        items: windowMics,
        waiting: sung,
        active: [far],
        activePerceptual: 4,
        today: T,
        cfg,
      }),
    ).toEqual({ graduate: [], rest: [], release: [] });

    // Releasing a production family appends a synthetic forecast item so a second overdue production family
    // does not see stale micRoom === true (7 visits / 5 = 1.4 < 1.7; after +2 blocked-intro visits -> 9/5 = 1.8 >= 1.7).
    const edgeMics = Array.from({ length: 7 }, (_, i) => item({ cardId: `e${i}`, mic: true, dueDay: T }));
    const twoSung: WaitingCard[] = [
      { cardId: "fam.sung1", kind: "production", seq: 1, waitedDays: 4 },
      { cardId: "fam.sung2", kind: "production", seq: 2, waitedDays: 3 },
    ];
    expect(
      planOverdueReleases({
        items: edgeMics,
        waiting: twoSung,
        active: [],
        activePerceptual: 4,
        today: T,
        cfg,
      }),
    ).toEqual({ graduate: [], rest: [], release: ["fam.sung1"] });
  });

  test("pickRestReturn: the longest-resting family comes back once nothing waits and there is room", () => {
    const resting = [
      { cardId: "fam.new", restedDays: 3, mic: false },
      { cardId: "fam.old", restedDays: 20, mic: false },
    ];
    const base = { items: [], resting, waitingFamilies: 0, activePerceptual: 5, today: T, cfg };
    expect(pickRestReturn(base)).toBe("fam.old");
    expect(pickRestReturn({ ...base, waitingFamilies: 1 })).toBeNull();
    expect(pickRestReturn({ ...base, activePerceptual: 12 })).toBeNull();
    const busy = Array.from({ length: 30 }, () => item({ sec: 90 }));
    expect(pickRestReturn({ ...base, items: busy })).toBeNull();
    // A sung family needs mic room.
    const mics = Array.from({ length: 12 }, () => item({ mic: true }));
    expect(
      pickRestReturn({ ...base, items: mics, resting: [{ cardId: "fam.sing", restedDays: 9, mic: true }] }),
    ).toBeNull();
  });

  test("a long rest may end during a hold only when the returning set fits", () => {
    const available = { ...cfg, budgetSec: 300, sessionsPerWeek: 5 };
    const items = Array.from({ length: 5 }, (_, i) => item({ sec: 210, dueDay: T + i }));
    expect(intakeForecast(items, T, available, 0, "sets").state).toBe("hold");
    const back = (restedDays: number, sec: number) =>
      pickRestReturn({
        resting: [{ cardId: "old", restedDays, sec, mic: false }],
        items,
        waitingFamilies: 0,
        activePerceptual: 5,
        today: T,
        cfg: available,
      });
    expect(back(2, 50)).toBeNull();
    expect(back(10, 50)).toBe("old");
    expect(back(10, 120)).toBeNull();
  });
  test("a future peak alone cannot strand a family already practising in its mix", () => {
    const tomorrow = Array.from({ length: 4 }, () => item({ sec: 100, dueDay: T + 1 }));
    const back = (items: ReviewItem[], restedDays: number) =>
      pickRestReturn({
        resting: [{ cardId: "old", mic: false, restedDays, sec: 72 }],
        items,
        waitingFamilies: 0,
        activePerceptual: 4,
        today: T,
        cfg,
      });
    expect(intakeForecast(tomorrow, T, cfg, 0, "sets").state).toBe("closed");
    expect(back(tomorrow, 1)).toBeNull();
    expect(back(tomorrow, 8)).toBe("old");
    expect(back([...tomorrow, item({ sec: 240 })], 8)).toBeNull();
    expect(back([...tomorrow, ...tomorrow, ...tomorrow], 8)).toBeNull();
  });
  test("earlyGraduate never takes a family before its first review set", () => {
    const g = { level: 4, masteryLevel: 4, maxOpenLevel: 7, t90Days: 0 };
    expect(earlyGraduate([{ ...g, cardId: "fam.unreviewed", lastRatings: [] }], cfg, "time")).toBeNull();
    expect(earlyGraduate([{ ...g, cardId: "fam.reviewed", lastRatings: [3] }], cfg, "time")).toBe(
      "fam.reviewed",
    );
  });

  test("an open week still limits fact releases to today's available time", () => {
    const waiting = Array.from({ length: 5 }, (_, seq) => ({
      kind: "fact" as const,
      cardId: `f${seq}`,
      seq,
    }));
    const due = item({ cls: "fact", perceptual: false, sec: 96 });
    const full = [due, item({ sec: 200 })];
    expect(pickReleases(full, waiting, 0, T, cfg)).toEqual(["f0", "f1"]);
    expect(pickReleases(full, waiting, 0, T, { ...cfg, todayBudgetSec: 180 })).toEqual([]);
    expect(pickReleases([due], waiting, 0, T, cfg)).toEqual(["f0", "f1", "f2", "f3"]);
  });

  test("deck intake counts today's releases and respects both peak day and weekly share", () => {
    const full = { ...cfg, budgetSec: 300, sessionsPerWeek: 5 };
    const busy = item({ sec: 280 });
    const fact = (sec: number, d = 0) => item({ cls: "fact", perceptual: false, sec, dueDay: T + d });
    expect(deckRoom([], T, full, 4)).toBe(2);
    expect(deckRoom([busy], T, full, 0)).toBe(6);
    expect(deckRoom([busy, fact(142)], T, full, 0)).toBe(1);
    expect(deckRoom([busy, fact(151)], T, full, 0)).toBe(0);
    expect(
      deckRoom([busy, fact(100), fact(100, 1), fact(100, 2), fact(100, 3), fact(101, 4)], T, full, 0),
    ).toBe(1);
  });

  test("decks only borrow spare time when the whole forecast is light and no new fact waits", () => {
    const due = item({ cls: "fact", perceptual: false, sec: 144 });
    expect(deckRoom([{ ...due, sec: 160 }], T, cfg, 0)).toBe(0);
    expect(deckRoom([due], T, cfg, 0)).toBe(6);
    // A three-minute checkpoint leaves room for just three cards at the planner's 94% limit.
    expect(deckRoom([due], T, { ...cfg, todayBudgetSec: 180 }, 0)).toBe(3);
    expect(deckRoom([{ ...due, fresh: true }], T, cfg, 0)).toBe(0);
    const tomorrow = [item({ sec: 180, dueDay: T + 1 }), item({ sec: 180, dueDay: T + 1 })];
    expect(deckRoom([due, ...tomorrow], T, cfg, 0)).toBe(0);
  });

  test("over-budget sets rated Hard or Again get one day ahead of new deck cards", () => {
    const open = [{ cardId: "fact.1", deckId: "deck", newPerDay: 1 }];
    const items = [
      item({ sec: cfg.budgetSec, lastRatings: [2] }),
      item({ sec: 60, mic: true, lastRatings: [3, 1] }),
    ];
    const batch = {
      open,
      items,
      today: T,
      cfg,
      newFacts: 0,
      deferredFacts: false,
      deferredFamilies: false,
      heldSince: null,
    };
    const held = planDeckIntake(batch);
    expect(held).toEqual({ cards: [], heldSince: T });
    expect(planDeckIntake({ ...batch, heldSince: T })).toEqual(held);
    expect(planDeckIntake({ ...batch, heldSince: T, today: T + 1 }).cards).toEqual(open);
    expect(
      planDeckIntake({ ...batch, items: [item({ sec: cfg.budgetSec + 1, lastRatings: [3, 1] })] }),
    ).toEqual(held);
    expect(
      planDeckIntake({ ...batch, items: [item({ sec: cfg.budgetSec + 1, lastRatings: [1, 3] })] }).cards,
    ).toEqual(open);
    expect(
      planDeckIntake({
        ...batch,
        items: [item({ sec: cfg.budgetSec, lastRatings: [2] }), item({ lastRatings: [3] })],
      }).cards,
    ).toEqual(open);
    expect(planDeckIntake({ ...batch, cfg: { ...cfg, quiet: true } }).cards).toEqual(open);
    expect(
      planDeckIntake({ ...batch, items: items.map((x) => ({ ...x, deferUntilDay: T + 1 })) }).cards,
    ).toEqual(open);
  });

  test("a stalled deck keeps its pace and yields to deferred work, first looks and old facts", () => {
    const due = item({ cls: "fact", perceptual: false, sec: 160 });
    const cards = (deckId: string, count: number, newPerDay: number) =>
      Array.from({ length: count }, (_, n) => ({ deckId, cardId: `${deckId}.${n}`, newPerDay }));
    const fast = cards("fast", 6, 4);
    const slow = cards("slow", 8, 1);
    const batch = {
      open: [...fast, ...slow],
      today: T,
      cfg,
      items: [due],
      newFacts: 0,
      deferredFacts: false,
      deferredFamilies: false,
      heldSince: T - DECISION_27.releaseAfterDays,
    };
    expect(planDeckIntake({ ...batch, heldSince: null })).toEqual({ cards: [], heldSince: T });
    const caughtUp = planDeckIntake(batch);
    expect(caughtUp.cards).toEqual([...slow.slice(0, 1), ...fast.slice(0, 3)]);
    expect(caughtUp.heldSince).toBeNull();
    expect(planDeckIntake({ ...batch, newFacts: 5, newByDeck: { slow: 1 } }).cards).toEqual(fast.slice(0, 1));
    expect(planDeckIntake({ ...batch, items: [] }).cards).toEqual([...fast.slice(0, 4), ...slow.slice(0, 1)]);
    expect(planDeckIntake({ ...batch, deferredFacts: true }).cards).toEqual([]);
    expect(planDeckIntake({ ...batch, deferredFamilies: true }).cards).toEqual([]);
    expect(planDeckIntake({ ...batch, items: [{ ...due, fresh: true }] }).cards).toEqual([]);
    expect(planDeckIntake({ ...batch, items: [{ ...due, dueDay: T - cfg.forecastDays }] }).cards).toEqual([]);
  });

  test("admitNew releases 1 family and 4 facts a day while open, within the active cap and mic room", () => {
    expect(admitNew([], { families: 3, facts: 9 }, 5, T, cfg)).toEqual({ families: 1, facts: 4 });
    expect(admitNew([], { families: 3, facts: 9 }, 12, T, cfg)).toEqual({ families: 0, facts: 4 });
    const full = Array.from({ length: 30 }, () => item({ cls: "concept", perceptual: false, sec: 90 }));
    expect(admitNew(full, { families: 3, facts: 9 }, 0, T, cfg)).toEqual({ families: 0, facts: 4 });
    const mics = Array.from({ length: 12 }, () => item({ mic: true }));
    expect(micRoom(mics, T, cfg)).toBe(false);
    expect(admitNew(mics, { families: 1, facts: 0, nextFamilyMic: true }, 0, T, cfg).families).toBe(0);
    expect(micRoom([], T, { ...cfg, quiet: true })).toBe(false);
  });

  test("micRoom accumulates repeatDays across forecastDays (< cfg.forecastDays)", () => {
    // 3 repeating mic families every 2 days: d = 0, 2, 4, 6 → 4 visits each = 12 visits / 5 sessions = 2.4 >= 1.7.
    const repeating = Array.from({ length: 3 }, (_, i) =>
      item({ cardId: `mr${i}`, mic: true, dueDay: T, repeatDays: 2 }),
    );
    expect(micRoom(repeating, T, cfg)).toBe(false);
    // Items due on day T + forecastDays (day 7) fall outside the 7-day window [0, 7).
    const outside = Array.from({ length: 12 }, (_, i) =>
      item({ cardId: `mo${i}`, mic: true, dueDay: T + cfg.forecastDays }),
    );
    expect(micRoom(outside, T, cfg)).toBe(true);
  });

  test("admitCreated: daily caps, the active cap, closed classes and one production family a day", () => {
    const base = {
      items: [],
      today: T,
      concept: 0,
      facts: 0,
      activePerceptual: 0,
      newToday: { families: 0, facts: 0 },
      cfg,
    };
    expect(admitCreated({ ...base, perceptual: 3, concept: 1, facts: 9 })).toMatchObject({
      perceptual: 2,
      concept: 0,
      facts: 6,
      production: 0,
    });
    expect(admitCreated({ ...base, perceptual: 3, activePerceptual: 11 }).perceptual).toBe(1);
    expect(admitCreated({ ...base, perceptual: 0, production: 2 }).production).toBe(1);
    expect(
      admitCreated({ ...base, perceptual: 1, newToday: { families: 2, facts: 6 }, facts: 2 }),
    ).toMatchObject({ perceptual: 0, facts: 0 });
    const heavySets = Array.from({ length: 30 }, () => item({ sec: 90 }));
    const r = admitCreated({ ...base, items: heavySets, perceptual: 1, concept: 1, facts: 2 });
    expect(r).toMatchObject({ perceptual: 0, concept: 0, facts: 2, closed: false });
  });

  test("decision 2: at most 2 fact cards per lesson; the contract alone keeps every tested term", () => {
    expect(capLessonFacts(["a", "b", "c"], cfg)).toEqual({ cards: ["a", "b"], glossaryOnly: ["c"] });
    expect(capLessonFacts(["a", "b", "c"], governorFor(20)).cards).toHaveLength(3);
  });
});

describe("graduation and the active cap", () => {
  const cfg = recommendedGovernor(20);
  const g = {
    level: 4,
    masteryLevel: 4,
    maxOpenLevel: 7,
    t90Days: 25,
    lastRatings: [3, 4] as (1 | 2 | 3 | 4)[],
  };
  test("level at mastery, t90 ≥ 21 days, last two Good or Easy", () => {
    expect(shouldGraduate(g, cfg)).toBe(true);
    expect(shouldGraduate({ ...g, level: 3 }, cfg)).toBe(false);
    expect(shouldGraduate({ ...g, t90Days: 20.9 }, cfg)).toBe(false);
    expect(shouldGraduate({ ...g, lastRatings: [2, 3] }, cfg)).toBe(false);
    expect(shouldGraduate({ ...g, lastRatings: [3] }, cfg)).toBe(false);
  });
  test("a gated ladder counts as at mastery while it sits at its highest open level", () => {
    expect(atMasteryForGraduation({ level: 2, masteryLevel: 4, maxOpenLevel: 2 })).toBe(true);
    expect(atMasteryForGraduation({ level: 1, masteryLevel: 4, maxOpenLevel: 2 })).toBe(false);
    expect(shouldGraduate({ ...g, level: 2, maxOpenLevel: 2 }, cfg)).toBe(true);
  });
  test("earlyGraduate picks the highest t90 at mastery, only when the cap is hit", () => {
    const active = Array.from({ length: 12 }, (_, i) => ({
      ...g,
      cardId: `f${i}`,
      level: i < 3 ? 4 : 1,
      t90Days: 10 + i,
    }));
    expect(earlyGraduate(active, cfg)).toBe("f2");
    expect(earlyGraduate(active.slice(0, 11), cfg)).toBeNull();
    // The time cap: the same pick without 12 active families.
    expect(earlyGraduate(active.slice(0, 11), cfg, "time")).toBe("f2");
    expect(earlyGraduate(active.slice(3, 11), cfg, "time")).toBeNull();
    expect(
      earlyGraduate(
        active.map((a) => ({ ...a, level: 1 })),
        cfg,
      ),
    ).toBeNull();
  });
  test("earlyGraduate: a family held at level 1 by a gate needs the gated-ladder proof, never a seeded one", () => {
    const gated = { ...g, cardId: "fam.gated", level: 1, masteryLevel: 2, maxOpenLevel: 1 };
    // Seeded today: no stability, no ratings yet.
    expect(earlyGraduate([{ ...gated, t90Days: 0, lastRatings: [] }], cfg, "time")).toBeNull();
    expect(earlyGraduate([{ ...gated, t90Days: 25, lastRatings: [3] }], cfg, "time")).toBeNull();
    expect(earlyGraduate([{ ...gated, t90Days: 25, lastRatings: [3, 4] }], cfg, "time")).toBe("fam.gated");
  });
  test("intervalCap: an active perceptual family runs on the 7-day cadence under decision 2 only", () => {
    expect(intervalCap({ kind: "family", status: "active" }, true, cfg)).toBe(7);
    expect(intervalCap({ kind: "family", status: "active" }, true, governorFor(20))).toBeUndefined();
    expect(intervalCap({ kind: "concept", status: "active" }, false, cfg)).toBeUndefined();
    expect(intervalCap({ kind: "composite", status: "active" }, true, cfg)).toBeUndefined();
    expect(intervalCap({ kind: "family", status: "graduated" }, true, cfg)).toBeUndefined();
  });
});

describe("return policy (contracts §7.9)", () => {
  const cfg: GovernorConfig = recommendedGovernor(20);
  test("modes by gap", () => {
    expect([0, 2, 3, 9, 10, 20, 21, 60].map(returnMode)).toEqual([
      "normal",
      "normal",
      "warmup",
      "warmup",
      "light",
      "light",
      "light+loosen",
      "light+loosen",
    ]);
  });
  test("the return order: 0.75–0.90 highest first, then above it, then just under it", () => {
    const rs = [0.95, 0.6, 0.76, 0.89, 0.92, 0.74];
    expect([...rs].sort((a, b) => returnRank(b) - returnRank(a))).toEqual([
      0.89, 0.76, 0.92, 0.95, 0.74, 0.6,
    ]);
  });
  test("a repeat return gives the previous spread a turn, with fresh plans for a later break", () => {
    const spread = (start: number, days = 1, light = false) => ({ start, until: start + days - 1, light });
    expect(continuingBacklog(T, 6, null)).toBe(false);
    expect(continuingBacklog(T, 6, spread(T))).toBe(false);
    expect(continuingBacklog(T, 6, spread(T - 7))).toBe(true);
    expect(continuingBacklog(T, 3, spread(T - 8, 5))).toBe(true);
    expect(continuingBacklog(T, 3, spread(T - 9, 5))).toBe(false);
    expect(continuingBacklog(T, 6, spread(T - 3))).toBe(true);
    expect(continuingBacklog(T, 6, spread(T - 8))).toBe(false);
    expect(continuingBacklog(T, 10, spread(T - 11))).toBe(false);
    expect(continuingBacklog(T, 13, spread(T - 14, 5, true))).toBe(true);
    expect(continuingBacklog(T, 21, spread(T - 22, 5, true))).toBe(true);
    expect(continuingBacklog(T, 21, spread(T - 27, 5, true))).toBe(false);
  });
  test("smoothBacklog spreads over clamp(ceil(total / budget), 5, 7) days, band first", () => {
    const overdue = Array.from({ length: 40 }, (_, i) =>
      item({ cardId: `o${i}`, recall: 0.5 + (i % 10) * 0.05, sec: 60 }),
    );
    const m = smoothBacklog(overdue, T, cfg); // 2400 s / 300 = 8 → 7 days
    const days = [...m.values()];
    expect(Math.min(...days)).toBe(T);
    expect(Math.max(...days)).toBe(T + 6);
    const perDay = new Map<number, number>();
    for (const d of days) perDay.set(d, (perDay.get(d) ?? 0) + 60);
    for (const s of perDay.values()) expect(s).toBeLessThanOrEqual(2400 / 7 + 60);
    const inBand = overdue
      .filter((it) => it.recall >= 0.75 && it.recall <= 0.9)
      .map((it) => m.get(it.cardId) as number);
    const below = overdue.filter((it) => it.recall < 0.75).map((it) => m.get(it.cardId) as number);
    expect(Math.max(...inBand)).toBeLessThanOrEqual(Math.min(...below));
    expect(smoothBacklog(overdue.slice(0, 2), T, cfg).size).toBe(2);
    expect(Math.max(...smoothBacklog(overdue.slice(0, 2), T, cfg).values())).toBeLessThanOrEqual(T + 4);
    expect(smoothBacklog([item({ mic: true })], T, { ...cfg, quiet: true }).size).toBe(0);
  });
  test("a small backlog offers a set on the day back and keeps the spacing to the next", () => {
    const due = [item({ cardId: "first", recall: 0.88 }), item({ cardId: "second", recall: 0.7 })];
    expect([...smoothBacklog(due, T, cfg)]).toEqual([
      ["first", T],
      ["second", T + 2],
    ]);
  });

  test("smoothBacklog assigns all items to today when total <= 0 or budgetSec <= 0", () => {
    const zeroSec = [item({ cardId: "z1", sec: 0 }), item({ cardId: "z2", sec: 0 })];
    expect([...smoothBacklog(zeroSec, T, cfg)]).toEqual([
      ["z1", T],
      ["z2", T],
    ]);
    const normal = [item({ cardId: "b1", sec: 60 }), item({ cardId: "b2", sec: 60 })];
    expect([...smoothBacklog(normal, T, { ...cfg, budgetSec: 0 })]).toEqual([
      ["b1", T],
      ["b2", T],
    ]);
  });
  test("the Again cascade: after the third Again in a backlog, items with R < 0.60 wait", () => {
    const rest = [item({ recall: 0.5 }), item({ recall: 0.7 }), item({ recall: 0.1, fresh: true })];
    expect(capRelearning(rest, 2, true).held).toHaveLength(0);
    expect(capRelearning(rest, 3, false).held).toHaveLength(0);
    const r = capRelearning(rest, 3, true);
    expect(r.held.map((x) => x.recall)).toEqual([0.5]);
    expect(r.keep).toHaveLength(2);
  });
  test("the Again cascade never holds a family's first set (decision 27)", () => {
    const first = item({ recall: 0, firstSet: true });
    expect(capRelearning([first, item({ recall: 0.4 })], 5, true).keep).toEqual([first]);
  });
});

describe("evidence from other work and day picking", () => {
  test("review-if-due within 2 days; free practice only when already due; only active cards", () => {
    const c = (
      source: Parameters<typeof otherWorkCredit>[0]["source"],
      dueIn: number,
      status: "active" | "deferred" = "active",
    ) => otherWorkCredit({ source, status, dueDay: T + dueIn, today: T });
    expect(c("lesson", 2)).toBe("review");
    expect(c("gym", -4)).toBe("review");
    expect(c("transcription", 3)).toBe("evidence-only");
    expect(c("practice", 0)).toBe("review");
    expect(c("practice", 1)).toBe("evidence-only");
    expect(c("lesson", 0, "deferred")).toBe("evidence-only");
  });
  test("the day picker takes the least-loaded day in the window and counts days off on the next practice day", () => {
    const load = new Map([
      [T + 5, 300],
      [T + 6, 50],
      [T + 7, 200],
    ]);
    expect(makeDayPicker(load, T)(6, 5, 7)).toBe(6);
    const weekdays = (d: number) => ((d % 7) + 7) % 7 !== 2; // one weekday off
    const pick = makeDayPicker(new Map([[T + 6, 0]]), T, weekdays)(5, 4, 6);
    expect(weekdays(T + pick)).toBe(true);
  });
  test("likely practice days are learned from 2+ weeks of history", () => {
    expect(likelyPracticeDays([], T)).toBeUndefined();
    expect(likelyPracticeDays([T - 3, T - 1], T)).toBeUndefined();
    const hist: number[] = [];
    for (let d = T - 28; d < T; d++) if (d % 7 !== 0) hist.push(d);
    const likely = likelyPracticeDays(hist, T);
    expect(likely).toBeDefined();
    expect(likely?.(T + (7 - (T % 7)))).toBe(false);
    expect(likely?.(T + (8 - (T % 7)))).toBe(true);
  });

  test("likelyPracticeDays deduplicates days in [today-28, today) and requires >=2 weeks of recent history", () => {
    // Old session 60 days ago + only 1 recent session 3 days ago: recent span < 2 weeks → undefined.
    expect(likelyPracticeDays([T - 60, T - 3], T)).toBeUndefined();
    // Only sessions outside [today - 28, today) → undefined.
    expect(likelyPracticeDays([T - 40, T - 35, T], T)).toBeUndefined();
    // Duplicate sessions on a single day 28 days ago cannot inflate hits above 1/4 (< 0.5).
    const duped = likelyPracticeDays([T - 28, T - 28, T - 28, T - 28], T);
    expect(duped).toBeDefined();
    expect(duped?.(T - 28)).toBe(false);
  });
});
