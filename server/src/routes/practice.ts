// skills map, SRS, drill families and sessions, unlocks, can-do ledger, progress page, streak.
import type { DrillFinish, DueBatch, ProgressReport, SrsReviewRequest, SrsReviewResult } from "@oak/api";
import { practiceCategories } from "@oak/content-kit";
import { introStage } from "@oak/drills";
import { STREAK } from "@oak/srs";
import type { ContentSource } from "../content/types.ts";
import type { AppDeps } from "../deps.ts";
import { ApiError, notFound } from "../errors.ts";
import { idempotent } from "../idempotency.ts";
import { addDays, dayIndex } from "../lib/days.ts";
import { nextRepairSkill } from "../services/checkpoint-repair.ts";
import { openFamilyLevels } from "../services/family-levels.ts";
import { listeningHistory, listeningTakes, remember } from "../services/listening.ts";
import type { SrsPort } from "../services/ports.ts";
import type { Mounter } from "./define.ts";

/** Purposes whose finished set is a review set for the streak (contracts §7.8 a). */
const REVIEW_PURPOSES = new Set(["srs", "practice", "gym", "anchor", "repair", "keepalive"]);

function needSrs(d: AppDeps): SrsPort {
  const srs = d.srs();
  if (srs === null) throw new ApiError("unavailable", "the review scheduler is not available yet");
  return srs;
}

export function progressReport(d: AppDeps): ProgressReport {
  const s = d.services;
  return s.gates.withSnapshot(() => {
    const today = s.streak.time.day();
    const lessonsDone = d.repos.lessons.allProgress().filter((p) => p.status === "completed");
    const sessionDoneAt = new Map<string, string>(
      lessonsDone.map((p) => [p.lessonId, p.completedAt ?? p.updatedAt]),
    );
    for (const a of d.repos.checkpoints.allAttempts())
      if ((a.passed || a.softPass) && a.finishedAt !== null && !sessionDoneAt.has(a.cpId))
        sessionDoneAt.set(a.cpId, a.finishedAt);
    const doneAt = new Map(sessionDoneAt);
    const allCapstones = d.repos.capstones.all();
    for (const c of allCapstones) {
      if (c.releasedAt !== null) doneAt.set(c.capstoneId, c.releasedAt);
      for (const sid of c.sessions) {
        const at = d.repos.capstoneSessions.get(sid)?.completedAt ?? c.updatedAt;
        if (!sessionDoneAt.has(sid)) sessionDoneAt.set(sid, at);
        if (!doneAt.has(sid)) doneAt.set(sid, at);
      }
    }
    for (const g of d.repos.gym.list()) {
      sessionDoneAt.set(g.gymId, g.at);
      doneAt.set(g.gymId, g.at);
    }
    const candoHistory = d.repos.cando.allHistory();
    const canDo = s.cando.list().map((entry) => ({
      ...entry,
      firstAt: candoHistory.get(entry.candoId)?.[0]?.at ?? entry.at,
    }));
    const canDoAt = new Map(canDo.map((c) => [c.candoId as string, c.firstAt]));
    // A graded transcription-ladder pass (gym, X1, X2, CF-T): Wave 4 counts only a graded pass (≥ 0.85, not revealed,
    // every L3 stage; `TranscriptionSchema.gradedPass`), never a merely finished project. A released transcribe
    // capstone is a pass at its level (X1: L5, X2: L6, CF-T: L8, contracts §2.9).
    const ladderPasses = d.repos.transcriptions
      .list()
      // Wave 5: an L5/L6 song item (a `pd-song` project the ladder cut) counts like a generated one.
      .filter(
        (t) =>
          (t.sourceKind === "generated" || (t.sourceKind === "pd-song" && t.ladder != null)) &&
          t.gradedPass === true &&
          t.ladderLevel !== null,
      )
      .map((t) => ({ level: t.ladderLevel as number, at: t.updatedAt }));
    const CAPSTONE_LADDER: Record<string, number> = { X1: 5, X2: 6, "CF-T": 8 };
    for (const c of allCapstones)
      if (c.releasedAt !== null && CAPSTONE_LADDER[c.capstoneId] !== undefined)
        ladderPasses.push({ level: CAPSTONE_LADDER[c.capstoneId] as number, at: c.releasedAt });
    const milestones = d.content.source.milestones.map((m) => {
      const anyOf = m.when.anyOf ?? [];
      const at = conditionReachedAt(m.when, doneAt, canDoAt, ladderPasses);
      // `anyOf` (Wave 3): at least one of its condition sets holds too; the earliest one that does counts.
      const alt = anyOf
        .map((c) => conditionReachedAt(c, doneAt, canDoAt, ladderPasses))
        .filter((t): t is string => t !== null)
        .sort()[0];
      const own = hasCondition(m.when);
      const reachedAt =
        anyOf.length === 0
          ? at
          : alt === undefined || (own && at === null)
            ? null
            : own
              ? ([at as string, alt].sort().at(-1) ?? null)
              : alt;
      return { id: m.id as string, title: m.title, description: m.description, reachedAt };
    });
    // Pace: actual sessions completed in the last 28 days (excluding aggregate capstone entries),
    // projected over remaining core sessions only (never optional track sessions).
    const recent = [...sessionDoneAt.values()].filter(
      (at) => dayIndex(s.streak.time.day(new Date(at))) > dayIndex(today) - 28,
    ).length;
    const perWeek = recent / 4;
    let paceEstimate: ProgressReport["paceEstimate"] = null;
    if (sessionDoneAt.size >= 3 && perWeek > 0) {
      const coreRemaining = d.content.defaultOrder().filter((id) => !s.gates.sessionDone(id)).length;
      const weeks = coreRemaining / perWeek;
      paceEstimate = {
        coreDoneBy: addDays(today, Math.ceil(weeks * 7)).slice(0, 7),
        sessionsPerWeek: Math.round(perWeek * 10) / 10,
      };
    }
    return { canDo, milestones, paceEstimate, streak: s.streak.summary(today) };
  });
}

type MilestoneCondition = NonNullable<ContentSource["milestones"][number]["when"]>;

function hasCondition(c: MilestoneCondition): boolean {
  return (
    (c.sessions?.length ?? 0) + (c.capstones?.length ?? 0) + (c.canDos?.length ?? 0) > 0 ||
    c.ladder !== undefined
  );
}

/**
 * When one milestone condition set was reached (the latest of its parts), or `null`: sessions done,
 * capstones released, can-dos held, and (Wave 3) a ladder pass at `level` or higher, on or after the day
 * `after` was done when it is given. An empty set is never reached.
 */
export function conditionReachedAt(
  c: MilestoneCondition,
  doneAt: ReadonlyMap<string, string>,
  canDoAt: ReadonlyMap<string, string>,
  ladderPasses: readonly { level: number; at: string }[],
): string | null {
  if (!hasCondition(c)) return null;
  const times: (string | null)[] = [
    ...[...(c.sessions ?? []), ...(c.capstones ?? [])].map((id) => doneAt.get(id) ?? null),
    ...(c.canDos ?? []).map((id) => canDoAt.get(id) ?? null),
  ];
  if (c.ladder !== undefined) {
    const { level, after } = c.ladder;
    const from = after === undefined ? "" : (doneAt.get(after) ?? null);
    const pass =
      from === null
        ? undefined
        : ladderPasses
            .filter((p) => p.level >= level && p.at >= from)
            .map((p) => p.at)
            .sort()[0];
    times.push(pass ?? null);
  }
  return times.every((t) => t !== null) ? ((times as string[]).sort().at(-1) ?? null) : null;
}

/** `POST /srs/review`: one fact card answered on its own counts towards a review set (contracts §7.8 a). */
export async function reviewCard(d: AppDeps, body: SrsReviewRequest): Promise<SrsReviewResult> {
  const result = await needSrs(d).review(body);
  // Fact cards answered on their own make a review set every 5 cards of the day (contracts §7.8 a: "≥ 5
  // fact cards"). Each card arrives in its own request, so the day's count comes from the revlog; passing
  // a count of 1 per card (as before) never reached 5 and never qualified the day.
  if (
    body.drillSessionId === null &&
    !body.factSession?.recallOf &&
    result.rating !== null &&
    d.repos.srs.card(body.cardId)?.card.kind === "fact"
  ) {
    const time = d.services.streak.time;
    const today = time.day();
    const since = new Date(d.clock.now().getTime() - 36 * 3_600_000).toISOString();
    const n = d.repos.srs.factAnswersSince(since).filter((at) => time.day(new Date(at)) === today).length;
    if (n > 0 && n % STREAK.factCards === 0) d.services.streak.reviewSet(n, { facts: true });
  }
  return result;
}

/** `POST /drills/sessions/:id/finish`: the set's reviews, the repair queue, and the streak's review set. */
/**
 * Finishes of one set run one at a time: `already` is read before the SRS call, which awaits a re-zone after a
 * time-zone change, so two raced finishes (a retried request, a second tab) both counted the set for the
 * streak. The second now waits and sees the set finished. The repair queue is updated in the SRS transaction.
 */
const finishing = new WeakMap<AppDeps["repos"]["db"], Map<string, Promise<unknown>>>();
export async function finishDrill(d: AppDeps, id: string): Promise<DrillFinish> {
  let running = finishing.get(d.repos.db);
  if (running === undefined) {
    running = new Map();
    finishing.set(d.repos.db, running);
  }
  for (;;) {
    const pending = running.get(id);
    if (pending === undefined) break;
    await pending.catch(() => {});
  }
  const run = finishDrillOnce(d, id);
  running.set(id, run);
  try {
    return await run;
  } finally {
    if (running.get(id) === run) running.delete(id);
  }
}
async function finishDrillOnce(d: AppDeps, id: string): Promise<DrillFinish> {
  const drill = d.repos.srs.drill(id);
  if (drill === null) throw notFound(`drill session ${id}`);
  const already = drill.finishedAt !== null;
  const finished = await needSrs(d).finishDrill(id);
  const trials = d.repos.srs.answeredTrials(id);
  // A set finished twice (a retried request) counts once.
  const streak =
    !already && REVIEW_PURPOSES.has(drill.purpose)
      ? d.services.streak.reviewSet(trials)
      : d.services.streak.summary();
  return { ...finished, streak };
}

/**
 * A shared card can be due long before its current level reaches this topic.
 * Only offer skills its open pool can include. The actual draw still happens
 * when the learner starts, and only the answered questions contribute evidence.
 */
function reviveTopics(
  d: AppDeps,
  item: DueBatch["items"][number],
  linked: Map<string, string[]>,
  quiet: boolean,
) {
  if (item.kind === "fact-set") return new Set(item.cardIds.flatMap((id) => linked.get(id) ?? []));
  const result = new Set<string>();
  const members = item.kind === "composite-set" ? item.members : item.familyId ? [item.familyId] : [];
  for (const id of members) {
    const family = d.content.family(id);
    if (!family || (family.mic && quiet)) continue;
    if (item.kind === "repair") {
      const skill = nextRepairSkill(d.content, d.repos, family, quiet);
      if (skill) result.add(skill);
      continue;
    }
    const row = d.repos.srs.family(id);
    const { openCategories, maxOpenLevel } = openFamilyLevels(family, (l) =>
      d.services.gates.lessonCompleted(l),
    );
    const level = Math.min(maxOpenLevel, item.level ?? row?.level ?? 1);
    const def = family.levels[level - 1];
    if (!def) continue;
    const intro =
      item.kind !== "composite-set" && introStage(def, openCategories, row?.blockedRemaining ?? 0);
    const candidates = intro ? intro.open : def.categories;
    for (const skill of linked.get(id) ?? []) {
      const targets = practiceCategories(family, skill);
      if (!targets.length || targets.some((c) => openCategories.includes(c) && candidates.includes(c)))
        result.add(skill);
    }
  }
  return result;
}

/** Show the very same sets and minutes in a leaf, on the whole map and when the learner starts. */
export function revivePlan(d: AppDeps, warmup: DueBatch["items"], skillId: string | null, more: boolean) {
  return d.services.gates.withSnapshot(() => {
    const links = new Map<string, string[]>();
    for (const skill of d.content.skills()) {
      for (const card of d.content.practiceIds(skill.id)) {
        const topics = links.get(card) ?? [];
        topics.push(skill.id);
        links.set(card, topics);
      }
    }
    const quiet = d.services.voice.quiet();
    const topics = warmup.map((item) => reviveTopics(d, item, links, quiet));
    const map = d.services.mastery.map(new Set(topics.flatMap((t) => [...t])));
    const stale = new Set<string>(
      map.nodes
        .filter((n) => (more ? n.freshness < 1 : n.drying) && (skillId === null || n.skillId === skillId))
        .map((n) => n.skillId),
    );
    const items = warmup.filter((_, i) => [...(topics[i] ?? [])].some((id) => stale.has(id)));
    const reviveSec = items.reduce((sum, i) => sum + i.estSec, 0);
    return { map: { ...map, reviveSec }, items };
  });
}

/**
 * The map's "Revive" (contracts §7.10, wave2 §4 `skills.revive`): the planned warm-up sets of drying nodes,
 * never more than the day's budget. With `skillId`, that node's sets only (404 for an unknown skill).
 * `more` ("Revive more") is the explicit opt-in: the next budget-sized block, restricted to stale nodes.
 */
export async function reviveBatch(d: AppDeps, skillId: string | null, more: boolean): Promise<DueBatch> {
  if (skillId !== null && d.content.skill(skillId) === null) throw notFound(`skill ${skillId}`);
  const due = await needSrs(d).due({ budgetSec: null, more });
  const { map, items } = revivePlan(d, due.items, skillId, more);
  const plannedSec = map.reviveSec;
  return {
    budgetSec: due.budgetSec,
    plannedSec,
    items,
    label:
      items.length === 0
        ? "Nothing to revive today"
        : `Revive ≈ ${Math.max(1, Math.round(plannedSec / 60))} min`,
    moreAvailable: due.moreAvailable,
  };
}

export function practiceRoutes(mount: Mounter, d: AppDeps): void {
  const s = d.services;

  mount("listening.history", () => ({ items: listeningHistory(d.db) }));
  mount("listening.takes", () => ({ items: listeningTakes(d.db) }));
  mount("listening.record", ({ body }) => remember(d.db, s.streak.time.day(), body));

  mount("skills.map", async () => {
    const srs = d.srs();
    const due = srs === null ? null : await srs.due({ budgetSec: null, more: false });
    return revivePlan(d, due?.items ?? [], null, false).map;
  });

  mount("srs.due", async ({ query }) =>
    needSrs(d).due({
      budgetSec: query.budgetSec === undefined ? null : Number(query.budgetSec),
      more: query.more === "1",
    }),
  );
  // Wave 3 (wave3.md §5.2): a retried or double-submitted review with the same key is rated once.
  mount("srs.review", async ({ body }) => {
    const { idempotencyKey, ...rest } = body;
    return idempotent(d, "srs.review", idempotencyKey, rest, () => reviewCard(d, rest));
  });
  mount("families.list", async () => needSrs(d).families());
  mount("families.state", async ({ params }) => {
    const state = await needSrs(d).familyState(params.familyId);
    if (state === null) throw notFound(`family ${params.familyId}`);
    return state;
  });
  mount("drills.start", async ({ body }) => {
    for (const f of body.familyIds) if (d.content.family(f) === null) throw notFound(`family ${f}`);
    return needSrs(d).startDrill(body);
  });
  mount("drills.trials", async ({ params, body }) => {
    const drill = d.repos.srs.drill(params.id);
    if (drill === null) throw notFound(`drill session ${params.id}`);
    if (drill.finishedAt !== null) throw new ApiError("conflict", "this set is finished");
    await needSrs(d).recordTrials(params.id, body.trials);
    return { ok: true as const };
  });
  mount("drills.finish", async ({ params }) => finishDrill(d, params.id));

  mount("unlocks.list", () => ({ items: s.unlocks.list() }));
  mount("unlocks.seen", ({ params }) => {
    if (!s.unlocks.markSeen(params.id)) throw notFound(`unlock ${params.id}`);
    return { ok: true as const };
  });
  mount("cando.list", () => ({ items: s.cando.list() }));
  mount("progress.get", () => progressReport(d));
  mount("streak.get", ({ query }) =>
    s.streak.history(Math.min(104, Math.max(1, Number(query.weeks ?? "12")))),
  );

  // Wave 2 (docs/design/wave2.md §4).
  mount("unlocks.next", () => ({ items: s.unlocks.next() }));
  mount("skills.revive", ({ query }) => reviveBatch(d, query.skillId ?? null, query.more === "1"));

  // Wave 3 (docs/design/wave3.md §5): one set with its stored trials (resume after a reload, the summary).
  mount("drills.get", ({ params }) => {
    const drill = d.repos.srs.drill(params.id);
    if (drill === null) throw notFound(`drill session ${params.id}`);
    const { warmupItemId: _w, meanCredit: _m, ...session } = drill;
    return { session, trials: d.repos.srs.trials(params.id) };
  });

  // Wave 4 (docs/design/wave4.md §5.4): the generated ladder, graded exactly on the server.
  mount("ladder.get", () => s.ladder.state());
  mount("ladder.setLevel", ({ body }) => s.ladder.setLevel(body.level));
  mount("ladder.next", ({ body }) => s.ladder.next(body));
  // A retried or double-submitted answer with the same key is graded and counted once (wave3.md §5.2).
  mount("ladder.submit", ({ params, body }) => {
    const { idempotencyKey, ...rest } = body;
    return idempotent(d, "ladder.submit", idempotencyKey, { itemId: params.id, body: rest }, () =>
      s.ladder.submit(params.id, rest),
    );
  });

  // Wave 5 (docs/design/wave5.md §5.3): the L5/L6 repertoire pool with what the learner passed.
  mount("ladder.songs", () => s.ladder.songs());

  // Smarter Adaptive Learning: leech diagnostics, actions, and lifelong practice routines.
  mount("practice.diagnostics", () => s.adaptive.diagnostics(d.clock.now()));
  mount("practice.leechAction", async ({ params, body }) =>
    s.adaptive.applyAction(params.cardId, body.action, d.clock.now(), d.srs()),
  );
  mount("practice.routines.list", () => s.routines.list(d.clock.now()));
  mount("practice.routines.create", ({ body }) => s.routines.create(body, d.clock.now()));
  mount("practice.routines.update", ({ params, body }) => s.routines.update(params.id, body, d.clock.now()));
  mount("practice.routines.delete", ({ params }) => {
    s.routines.delete(params.id);
    return { ok: true as const };
  });
}
