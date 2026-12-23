// Adaptive learning diagnostics, leech rehab state transitions, and rolling confusion extraction.
import type {
  ConfusionPairDto,
  DrillSession,
  FamilyState,
  FamilyTrendDelta,
  LeechActionRequest,
  LeechActionResponse,
  LeechItem,
  LeechStatus,
  PracticeDiagnostics,
} from "@oak/api";
import type { FamilyId } from "@oak/content-kit";
import { type ConfusionPair, extractConfusionPairs } from "@oak/drills";
import { type Card, LEECH } from "@oak/srs";
import type { LeechRow } from "../db/repos/adaptive.ts";
import { notFound } from "../errors.ts";
import { addDays, dayStartInstant } from "../lib/days.ts";
import type { ServiceContext } from "./context.ts";
import { LearnerTime } from "./context.ts";
import type { SrsPort } from "./ports.ts";

const WINDOW_DAYS = 30;
const TREND_DAYS = 14;
const MIN_TREND_TRIALS = 4;
const isFamilyCard = (kind: string | undefined): boolean => kind === "family" || kind === "concept";

export interface ActiveLeechHint {
  status: "open" | "in_rehab";
  cooldownUntil: string | null;
  pair: [string, string] | null;
}

function toDto(p: ConfusionPair): ConfusionPairDto {
  return {
    familyId: p.familyId,
    a: p.a,
    b: p.b,
    count: p.count,
    aToB: p.aToB,
    bToA: p.bToA,
    totalOnPair: p.totalOnPair,
    accuracyOnPair: p.accuracyOnPair,
    lastAt: p.lastAt,
  };
}

export class AdaptiveService {
  readonly time: LearnerTime;
  constructor(private readonly ctx: ServiceContext) {
    this.time = new LearnerTime(ctx);
  }

  #titleOf(cardId: string): string {
    const fam = this.ctx.content.family(cardId);
    if (fam) return fam.title;
    const fact = this.ctx.content.fact(cardId);
    if (fact) return fact.card.prompt.text ?? fact.deck.title;
    for (const lesson of this.ctx.content.source.lessons) {
      const term = lesson.terms.find((t) => t.id === cardId);
      if (term) return term.id.replace(/^term\./, "").replaceAll("-", " ");
    }
    return cardId;
  }

  /** Rolling confusion pairs across all families (or one family) using @oak/drills. */
  topConfusions(
    now: Date = this.ctx.clock.now(),
    opts: { familyId?: string; windowDays?: number; minWrong?: number; limit?: number } = {},
  ): ConfusionPairDto[] {
    const windowDays = opts.windowDays ?? WINDOW_DAYS;
    const since = new Date(now.getTime() - windowDays * 86_400_000).toISOString();
    const rows = this.ctx.repos.adaptive.recentTrials(since, opts.familyId, 2000);
    const pairs = extractConfusionPairs(
      rows.map((r) => ({
        ...r,
        response: {
          skipped: r.response.skipped,
          ...(r.response.answer && typeof r.response.answer === "object"
            ? { answer: r.response.answer as { choice?: readonly string[] | null } }
            : {}),
        },
      })),
      {
        windowDays,
        minWrong: opts.minWrong ?? 3,
        now,
      },
    );
    const limit = opts.limit ?? 12;
    return pairs.slice(0, limit).map(toDto);
  }

  topConfusionsForFamily(
    familyId: string,
    now: Date = this.ctx.clock.now(),
    minWrong = 2,
    limit = 2,
  ): ConfusionPairDto[] {
    return this.topConfusions(now, { familyId, windowDays: WINDOW_DAYS, minWrong, limit });
  }

  /** Active (`open` or `in_rehab`) leech hints consumed by `SrsService.collectItems`. */
  activeLeechesMap(): Map<string, ActiveLeechHint> {
    const out = new Map<string, ActiveLeechHint>();
    for (const row of this.ctx.repos.adaptive.activeLeeches()) {
      out.set(row.cardId, {
        status: row.status as "open" | "in_rehab",
        cooldownUntil: row.cooldownUntil,
        pair: row.confusion,
      });
    }
    return out;
  }

  /** Record leech trigger or recovery after an FSRS review. Returns the resulting leech status. */
  onReviewResult(
    nextCard: Card,
    res: { rating: "Again" | "Hard" | "Good" | "Easy" | null; leechTriggered?: boolean | undefined },
    now: Date = this.ctx.clock.now(),
  ): LeechStatus | null {
    if (nextCard.kind === "composite" || res.rating === null) {
      return this.ctx.repos.adaptive.get(nextCard.id)?.status ?? null;
    }
    const at = now.toISOString();
    const existing = this.ctx.repos.adaptive.get(nextCard.id);
    if (res.leechTriggered) {
      const count = Math.max(1, nextCard.leechCount ?? (existing?.leechCount ?? 0) + 1);
      const pauseDays = LEECH.pauseDays[Math.min(1, count - 1)] ?? LEECH.pauseDays[0];
      const cooldownUntil = addDays(this.time.day(), pauseDays);
      const pair = isFamilyCard(nextCard.kind)
        ? (this.topConfusionsForFamily(nextCard.id, now, 2, 1)[0] ?? null)
        : null;
      const saved = this.ctx.repos.adaptive.upsert({
        cardId: nextCard.id,
        status: "open",
        triggeredAt:
          existing?.status === "open" || existing?.status === "in_rehab" ? existing.triggeredAt : at,
        consecutiveAgain: nextCard.consecutiveAgain ?? 0,
        leechCount: count,
        cooldownUntil,
        confusion: pair ? [pair.a, pair.b] : (existing?.confusion ?? null),
        resolvedAt: null,
        updatedAt: at,
      });
      return saved.status;
    }
    if (existing && (existing.status === "open" || existing.status === "in_rehab")) {
      const tail = nextCard.lastRatings.slice(-2);
      if ((res.rating === "Good" || res.rating === "Easy") && tail.length >= 2 && tail.every((r) => r >= 3)) {
        this.ctx.repos.adaptive.updateStatus(nextCard.id, "resolved", at, {
          resolvedAt: at,
          cooldownUntil: null,
          consecutiveAgain: 0,
        });
        return "resolved";
      }
      this.ctx.repos.adaptive.upsert({
        ...existing,
        consecutiveAgain: nextCard.consecutiveAgain ?? 0,
        updatedAt: at,
      });
      return existing.status;
    }
    return existing?.status ?? null;
  }

  markInRehab(cardId: string, now: Date = this.ctx.clock.now()): LeechRow {
    const at = now.toISOString();
    const existing = this.ctx.repos.adaptive.get(cardId);
    const stored = this.ctx.repos.srs.card(cardId);
    const pair = isFamilyCard(stored?.card.kind)
      ? (this.topConfusionsForFamily(cardId, now, 2, 1)[0] ?? null)
      : null;
    return this.ctx.repos.adaptive.upsert({
      cardId,
      status: "in_rehab",
      triggeredAt: existing?.triggeredAt ?? at,
      consecutiveAgain: stored?.card.consecutiveAgain ?? existing?.consecutiveAgain ?? 0,
      leechCount: Math.max(1, stored?.card.leechCount ?? existing?.leechCount ?? 1),
      cooldownUntil: null,
      confusion: existing?.confusion ?? (pair ? [pair.a, pair.b] : null),
      resolvedAt: null,
      updatedAt: at,
    });
  }

  resolveRehab(cardId: string, now: Date = this.ctx.clock.now()): LeechRow | null {
    const at = now.toISOString();
    return this.ctx.repos.adaptive.updateStatus(cardId, "resolved", at, {
      resolvedAt: at,
      cooldownUntil: null,
      consecutiveAgain: 0,
    });
  }

  #toItem(row: LeechRow, now: Date): LeechItem {
    const stored = this.ctx.repos.srs.card(row.cardId);
    const fam = this.ctx.repos.srs.family(row.cardId);
    const livePair = isFamilyCard(stored?.card.kind)
      ? (this.topConfusionsForFamily(row.cardId, now, 2, 1)[0] ?? null)
      : null;
    let topPair: ConfusionPairDto | null = livePair;
    if (!topPair && row.confusion) {
      topPair = {
        familyId: row.cardId,
        a: row.confusion[0],
        b: row.confusion[1],
        count: 0,
        aToB: 0,
        bToA: 0,
        totalOnPair: 0,
        accuracyOnPair: 0,
        lastAt: row.triggeredAt,
      };
    }
    return {
      cardId: row.cardId,
      kind: stored?.card.kind ?? "family",
      title: this.#titleOf(row.cardId),
      status: row.status,
      consecutiveAgain: stored?.card.consecutiveAgain ?? row.consecutiveAgain,
      leechCount: stored?.card.leechCount ?? row.leechCount,
      triggeredAt: row.triggeredAt,
      cooldownUntil: row.cooldownUntil,
      level: fam?.level ?? null,
      topPair,
    };
  }

  #trendDeltas(now: Date): FamilyTrendDelta[] {
    const ms = TREND_DAYS * 86_400_000;
    const recentSince = new Date(now.getTime() - ms);
    const priorSince = new Date(now.getTime() - 2 * ms);
    const rows = this.ctx.repos.adaptive.recentTrials(priorSince.toISOString(), undefined, 2000);
    const buckets = new Map<string, { rSum: number; rN: number; pSum: number; pN: number }>();
    for (const r of rows) {
      if (r.response.skipped || r.revealed) continue;
      const t = Date.parse(r.at);
      if (!Number.isFinite(t)) continue;
      const b = buckets.get(r.familyId) ?? { rSum: 0, rN: 0, pSum: 0, pN: 0 };
      if (t >= recentSince.getTime()) {
        b.rSum += r.credit;
        b.rN++;
      } else {
        b.pSum += r.credit;
        b.pN++;
      }
      buckets.set(r.familyId, b);
    }
    const out: FamilyTrendDelta[] = [];
    for (const [familyId, b] of buckets) {
      if (b.rN < MIN_TREND_TRIALS || b.pN < MIN_TREND_TRIALS) continue;
      const recentAcc = b.rSum / b.rN;
      const priorAcc = b.pSum / b.pN;
      out.push({
        familyId,
        title: this.#titleOf(familyId),
        recentAcc,
        priorAcc,
        delta: recentAcc - priorAcc,
        recentTrials: b.rN,
      });
    }
    out.sort((a, b) => a.delta - b.delta || a.familyId.localeCompare(b.familyId));
    return out.slice(0, 8);
  }

  diagnostics(now: Date = this.ctx.clock.now()): PracticeDiagnostics {
    const leeches = this.ctx.repos.adaptive
      .activeLeeches()
      .filter((r) => {
        const card = this.ctx.repos.srs.card(r.cardId);
        return card === null || (card.card.status !== "paused" && card.card.status !== "retired");
      })
      .map((r) => this.#toItem(r, now));
    const shelvedLeeches = this.ctx.repos.adaptive.list(["shelved"]).map((r) => this.#toItem(r, now));
    const topConfusions = this.topConfusions(now, { windowDays: WINDOW_DAYS, minWrong: 3, limit: 8 }).map(
      (p) => ({ ...p, familyTitle: this.#titleOf(p.familyId) }),
    );
    const trendDeltas = this.#trendDeltas(now);
    return { leeches, shelvedLeeches, topConfusions, trendDeltas };
  }

  async applyAction(
    cardId: string,
    action: LeechActionRequest["action"],
    now: Date,
    srs: SrsPort | null,
  ): Promise<LeechActionResponse> {
    const stored = this.ctx.repos.srs.card(cardId);
    const existing = this.ctx.repos.adaptive.get(cardId);
    if (stored === null && existing === null) throw notFound(`card ${cardId}`);
    const at = now.toISOString();
    let drillSession: DrillSession | null = null;
    let familyState: FamilyState | null = null;

    switch (action) {
      case "start-rehab": {
        const row = this.markInRehab(cardId, now);
        if (srs && stored && isFamilyCard(stored.card.kind)) {
          drillSession = await srs.startDrill({
            sessionId: null,
            purpose: "repair",
            familyIds: [cardId as FamilyId],
            warmupItemId: null,
            rehab: true,
            ...(row.confusion ? { rehabPair: row.confusion } : {}),
          });
          familyState = await srs.familyState(cardId);
        }
        return { leech: this.#toItem(row, now), drillSession, familyState };
      }
      case "step-down-level": {
        const fam = this.ctx.repos.srs.family(cardId);
        if (fam) {
          this.ctx.repos.srs.saveFamily({
            ...fam,
            level: Math.max(1, fam.level - 1),
            promoDay: null,
            updatedAt: at,
          });
        }
        if (stored) {
          // A learner day crossing a clock change may be 23 or 25 hours.
          const { timezone, rolloverHour } = this.time.profile();
          const tomorrow = dayStartInstant(addDays(this.time.day(), 1), timezone, rolloverHour).toISOString();
          this.ctx.repos.srs.saveCard(
            { ...stored.card, consecutiveAgain: 0, dueAt: tomorrow },
            { desiredRetention: stored.desiredRetention },
            at,
          );
          srs?.invalidateRecall?.();
        }
        const resolved = this.resolveRehab(cardId, now);
        if (srs && isFamilyCard(stored?.card.kind)) familyState = await srs.familyState(cardId);
        return { leech: resolved ? this.#toItem(resolved, now) : null, drillSession: null, familyState };
      }
      case "shelve": {
        if (stored) {
          this.ctx.repos.srs.setCardStatus(cardId, "paused", at);
          srs?.invalidateRecall?.();
        }
        const row = this.ctx.repos.adaptive.upsert({
          cardId,
          status: "shelved",
          triggeredAt: existing?.triggeredAt ?? at,
          consecutiveAgain: stored?.card.consecutiveAgain ?? existing?.consecutiveAgain ?? 0,
          leechCount: Math.max(1, stored?.card.leechCount ?? existing?.leechCount ?? 1),
          cooldownUntil: null,
          confusion: existing?.confusion ?? null,
          resolvedAt: null,
          updatedAt: at,
        });
        return { leech: this.#toItem(row, now), drillSession: null, familyState: null };
      }
      case "resume": {
        if (stored) {
          this.ctx.repos.srs.saveCard(
            { ...stored.card, status: "active", consecutiveAgain: 0, dueAt: at },
            { desiredRetention: stored.desiredRetention },
            at,
          );
          srs?.invalidateRecall?.();
        }
        const resolved = this.resolveRehab(cardId, now);
        return {
          leech: resolved ? this.#toItem(resolved, now) : null,
          drillSession: null,
          familyState: null,
        };
      }
    }
  }
}
