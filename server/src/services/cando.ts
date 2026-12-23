// The can-do ledger (contracts §7.10 last bullet): `emerging` = first evidence; `solid` = ≥ 0.85 on 2
// days; `strong` = solid and F ≥ 0.9 for 30 days. F < 0.5 starts fading. Hearing recovery needs evidence.
import type { CanDoEntry, Evidence, Session, SessionSummary } from "@oak/api";
import { type CanDoDef, skillOf } from "@oak/content-kit";
import { trialMarks } from "@oak/drills";
import { freshness, nodeFreshness, SHADING } from "@oak/srs";
import { addDays, dayIndex, dayStartInstant } from "../lib/days.ts";
import { voicedResolution } from "../lib/resolution.ts";
import { starterOnly } from "./capstone-evidence.ts";
import { transcribedByEar } from "./capstone-sessions.ts";
import { LearnerTime, type ServiceContext } from "./context.ts";
import type { MasteryService } from "./mastery.ts";
import type { SrsPort } from "./ports.ts";

type Cards = ReturnType<MasteryService["shadingCards"]>;
const meanFreshness = (groups: Cards[]) =>
  groups.length === 0 ? 1 : groups.reduce((s, cards) => s + (nodeFreshness(cards) ?? 1), 0) / groups.length;

// Several performances share V01 (pitch) and V03 (degrees, sight-singing, echoes and intervals).
// A learner who used a Quiet alternative can demonstrate the actual task later, including in Practice.
const ECHO = "cd.sing.echo";
const NEIGHBOURS = "cd.sing.neighbours";
const DEGREE_HEARING = "cd.hear.degrees";
const MAJOR_DEGREES = "fam.deg.fet-major";
const CONSONANCE = "cd.hear.consonance";
const IN_KEY = "fam.int.in-key";
const ISOLATED = "fam.int.isolated";
const KEY_FROM_SIGNATURE = "cd.read.keysig";
const WRITTEN_TASKS: Record<string, string> = {
  "cd.write.bass-line": "B02",
  "cd.compose.approach-tones": "B03",
  "cd.read.ties-dots": "N08",
};
// Writing signatures can supply both N03 and S04 days. Only the reverse
// cards ask for the major key. Quick recalls earn no new evidence.
const namedMajorKey = (e: Evidence) =>
  e.sourceKind === "srs-set" && e.score === 1 && e.sourceId.startsWith("fact.keysig.from-");
const ECHO_LATER_SKILLS = ["V03", "V05"] as const;
type VocalEvidence = "attempted" | "demonstrated" | null;
const vocalEvidence = (score: number): VocalEvidence =>
  score >= SHADING.canDoSolid ? "demonstrated" : "attempted";
const VOICE_TASKS: Record<string, { mode: string; families: string[] }> = {
  [ECHO]: { mode: "echo", families: ["fam.mel.echo", "fam.har.sing-bass"] },
  [NEIGHBOURS]: { mode: "degree", families: ["fam.deg.resolve"] },
  "cd.sing.degrees": { mode: "degree", families: ["fam.deg.sing"] },
};

export interface CanDoFacts {
  /** The can-do's source (lesson, capstone, checkpoint) is done. */
  sourceDone: boolean;
  /** The fewest distinct days at ≥ 0.85 across the skills named in this statement. */
  solidDays: number;
  /** Mean freshness of its skills, 0 to 1. */
  freshness: number;
  /** Day the current run of solid or strong status began, or null. */
  solidSince: string | null;
  today: string;
  previous: CanDoEntry["status"] | null;
}

export function canDoStatus(f: CanDoFacts): CanDoEntry["status"] | null {
  // A can-do is a claim about the learner ("I can transcribe a standard"): it first appears when its
  // source (lesson, checkpoint, capstone) is done, never from stray evidence on a shared skill weeks
  // before (cd.transcribe.standard showed as "emerging" after three lessons). Once shown it is never revoked.
  if (!f.sourceDone && f.previous === null) return null;
  const wasSolid = f.previous === "solid" || f.previous === "strong" || f.previous === "fading";
  if ((wasSolid || f.solidDays >= 2) && f.freshness < SHADING.canDoFadingF) return "fading";
  if (f.solidDays >= 2 || wasSolid) {
    const since = f.solidSince;
    if (
      since !== null &&
      f.freshness >= SHADING.canDoStrongF &&
      dayIndex(f.today) - dayIndex(since) >= SHADING.canDoStrongDays
    )
      return "strong";
    return "solid";
  }
  return "emerging";
}

export class CanDoService {
  readonly time: LearnerTime;
  readonly #degreeSteps;
  readonly #pairSteps;
  constructor(
    private readonly ctx: ServiceContext,
    private readonly deps: {
      sourceDone: (id: string) => boolean;
      mastery: MasteryService;
      srs: () => SrsPort | null;
    },
  ) {
    this.time = new LearnerTime(ctx);
    const pairs = ctx.content.source.canDos.find((c) => c.id === CONSONANCE);
    this.#pairSteps = ctx.content.source.lessons.flatMap((lesson) =>
      lesson.steps.flatMap((step) => {
        const ex = step.exercise;
        if (ex?.kind !== "identify") return [];
        const comparison =
          lesson.id === pairs?.source &&
          ex.answer.ui === "choice" &&
          ex.answer.layout === "audio-cards" &&
          ex.skills.some((s) => skillOf(s.skill) === "I05");
        const generated =
          ex.answer.ui === "degree-pad" &&
          ex.stimulus.src === "generator" &&
          this.#harmonic(ex.stimulus.family, ex.stimulus.level);
        if (!comparison && !generated) return [];
        return [{ lesson: lesson.id, step: step.id, exercise: ex.id, comparison }];
      }),
    );
    this.#degreeSteps = ctx.content.source.lessons.flatMap((lesson) =>
      lesson.steps.flatMap((step) => {
        const ex = step.exercise;
        if (
          ex?.kind !== "identify" ||
          ex.answer.ui !== "degree-pad" ||
          ex.stimulus.src !== "generator" ||
          ex.stimulus.family !== MAJOR_DEGREES
        )
          return [];
        return [{ lesson: lesson.id, step: step.id, exercise: ex.id, options: ex.answer.set }];
      }),
    );
  }

  #listSnap: {
    histories: Map<string, CanDoEntry[]>;
    cards: Map<string, ReturnType<ServiceContext["repos"]["srs"]["cards"]>[number]>;
    revlogs: Map<string, ReturnType<ServiceContext["repos"]["srs"]["revlog"]>>;
    profile: ReturnType<LearnerTime["profile"]>;
  } | null = null;

  list(): CanDoEntry[] {
    // Time away can change recall without a new evidence row. Keep the actual evidence and its date.
    return this.deps.mastery.withSnapshot(() => {
      const defs = new Map(this.ctx.content.source.canDos.map((d) => [d.id, d]));
      const cache = new Map<string, Cards>();
      const today = this.time.day();
      const prevSnap = this.#listSnap;
      this.#listSnap = {
        histories: this.ctx.repos.cando.allHistory(),
        cards: new Map(this.ctx.repos.srs.cards().map((c) => [c.card.id, c])),
        revlogs: new Map(),
        profile: this.time.profile(),
      };
      try {
        return this.ctx.repos.cando.current().map((entry) => {
          const def = defs.get(entry.candoId);
          if (!def || entry.status === "emerging") return entry;
          const groups = def.skills.map((skill) => {
            const cards = cache.get(skill) ?? this.deps.mastery.shadingCards(skill);
            cache.set(skill, cards);
            return cards;
          });
          const status = this.#status(def, groups, this.#history(def), today);
          return { ...entry, status: status ?? entry.status };
        });
      } finally {
        this.#listSnap = prevSnap;
      }
    });
  }

  #hearingScores(set: string, claims: readonly CanDoDef[]) {
    const scores = new Map<CanDoDef["id"], number>();
    const marks = this.ctx.repos.srs.trials(set).flatMap((t) => {
      const family = this.ctx.content.family(t.familyId);
      if (!family || family.kind === "concept" || family.mic || t.response.skipped) return [];
      return trialMarks(family, t.category, t.params, t.revealed ? 0 : t.credit, t.response.answer?.choice);
    });
    for (const d of claims) {
      const mine = marks.filter((m) => d.skills.includes(skillOf(m.ref)));
      if (mine.length) scores.set(d.id, mine.reduce((total, m) => total + m.score, 0) / mine.length);
    }
    return scores;
  }

  /** Older versions could record a weak hearing set as a recovery. Only discount
   * it when its own trials establish that. Preserve every original ledger row. */
  #history(def: CanDoDef, before?: string): CanDoEntry[] {
    const raw = this.#listSnap
      ? (this.#listSnap.histories.get(def.id) ?? []).map((e) => ({ ...e }))
      : this.ctx.repos.cando.history(def.id);
    const history = before ? raw.filter((e) => e.at < before) : raw;
    const last = history.at(-1);
    if (
      def.area === "hear" &&
      last?.status === "solid" &&
      last.evidenceKind === "set" &&
      history.at(-2)?.status === "fading"
    ) {
      const credit = this.#hearingScores(last.evidenceId, [def]).get(def.id);
      if (credit !== undefined && credit < SHADING.canDoSolid) last.status = "fading";
    }
    return history;
  }

  /** Retain the opening status on reload. A failed refresher may have no ledger
   * change at all, so retain its first-answer credit separately from awards. */
  sessionChanges(
    session: Session,
    entries: CanDoEntry[],
    replay = false,
  ): Pick<SessionSummary, "canDo" | "hearingReviews"> {
    const defs = new Map(this.ctx.content.source.canDos.map((d) => [d.id, d]));
    const opening = new Map<CanDoDef["id"], CanDoEntry["status"] | undefined>();
    const before = (id: CanDoDef["id"]) => {
      const def = defs.get(id);
      if (!opening.has(id) && def) opening.set(id, this.#history(def, session.startedAt).at(-1)?.status);
      return opening.get(id);
    };
    const canDo = entries.map((e) => {
      const previous = before(e.candoId);
      return previous ? { ...e, previous } : { ...e };
    });
    const hearingReviews: NonNullable<SessionSummary["hearingReviews"]> = [];
    const sets = this.ctx.repos.db
      .query(
        "SELECT id FROM drill_sessions WHERE session_id = ? AND finished_at <= ? ORDER BY finished_at, rowid",
      )
      .all(session.id, session.endedAt) as { id: string }[];
    const claims = this.ctx.content.source.canDos.filter((d) => d.area === "hear");
    const scores = new Map<CanDoDef["id"], { set: string; credit: number }>();
    for (const { id } of sets) {
      for (const [claim, credit] of this.#hearingScores(id, claims)) scores.set(claim, { set: id, credit });
    }
    for (const [candoId, { set, credit }] of scores) {
      if (credit >= SHADING.canDoSolid) continue;
      const change = canDo.findLast((e) => e.candoId === candoId);
      const prior = before(candoId);
      // Older summaries credited even an Again. Correct the presentation of
      // that specific review without rewriting the saved summary or ledger.
      if (prior === "fading" && change?.status === "solid" && change.evidenceId === set)
        change.status = "fading";
      let status = change?.status ?? prior;
      // Revealing every answer produces no evidence and therefore no ledger
      // row. Capture the elapsed lapse now, never from later study on replay.
      const def = defs.get(candoId);
      if (!replay && !change && def && (prior === "solid" || prior === "strong")) {
        const groups = def.skills.map((skill) => this.deps.mastery.shadingCards(skill));
        status = this.#status(def, groups, this.#history(def), this.time.day()) ?? prior;
      }
      if (status === "fading") hearingReviews.push({ candoId, credit });
    }
    return { canDo, hearingReviews };
  }

  /** Between reviews recall only declines. Test the troughs just before each review, using the
   * scheduler's stored snapshots. A gap must count even if the learner never opened Progress. */
  #lastDip(groups: Cards[], since: string, threshold: number): string | null {
    const srs = this.deps.srs();
    const recallAt = srs?.recallAt?.bind(srs);
    if (!recallAt || groups.every((cards) => cards.length === 0)) return null;
    const dips = new Set<string>();
    const snap = this.#listSnap;
    const timelines = new Map(
      groups.flat().map(({ cardId, desiredRetention }) => {
        const card = snap ? snap.cards.get(cardId)?.card : this.ctx.repos.srs.card(cardId)?.card;
        let rows: ReturnType<ServiceContext["repos"]["srs"]["revlog"]>;
        if (snap) {
          const rk = `${cardId}\0${since}`;
          const cached = snap.revlogs.get(rk);
          if (cached) rows = cached;
          else {
            rows = this.ctx.repos.srs.revlog(cardId, since);
            snap.revlogs.set(rk, rows);
          }
        } else {
          rows = this.ctx.repos.srs.revlog(cardId, since);
        }
        for (const { revlog, reviewedAt } of rows) {
          if (revlog?.prev?.reps && freshness(revlog.recallBefore, desiredRetention) < threshold)
            dips.add(reviewedAt);
        }
        return [cardId, { card, rows }] as const;
      }),
    );
    for (const instant of [...dips].sort().reverse()) {
      const at = new Date(instant);
      const before = groups.map((group) =>
        group.flatMap((item) => {
          const timeline = timelines.get(item.cardId);
          if (!timeline?.card) return [];
          const next = timeline.rows.find((row) => row.reviewedAt >= instant);
          const snapshot = { ...timeline.card, ...next?.revlog?.prev };
          if (!snapshot.reps) return [];
          return [{ ...item, retrievability: recallAt(snapshot, at) }];
        }),
      );
      if (meanFreshness(before) < threshold) return instant;
    }
    return null;
  }

  #freshMonth(groups: Cards[], today: string): boolean {
    const { timezone, rolloverHour } = this.#listSnap ? this.#listSnap.profile : this.time.profile();
    // A dip on the first day of the window can be followed by 30 full learner-day boundaries.
    const since = dayStartInstant(
      addDays(today, 1 - SHADING.canDoStrongDays),
      timezone,
      rolloverHour,
    ).toISOString();
    return this.#lastDip(groups, since, SHADING.canDoStrongF) === null;
  }

  /** An Again also resets the scheduler's recall estimate. It is not evidence that
   * a learner can hear the distinction again. Only apply this rule to statements
   * with a repeatable ear exercise, never to a written-only review path. */
  #needsHearingReview(def: CanDoDef, groups: Cards[], history: CanDoEntry[]): boolean {
    const last = history.at(-1);
    if (def.area !== "hear" || !last || last.status === "emerging") return false;
    const audible = (family: string) => {
      const f = this.ctx.content.family(family);
      return !!f && f.kind !== "concept" && !f.mic;
    };
    if (!def.skills.some((s) => this.ctx.content.familiesOfSkill(s).some((f) => audible(f.id)))) return false;
    const dip = this.#lastDip(groups, last.at, SHADING.canDoFadingF);
    const since = dip ?? (last.status === "fading" ? last.at : null);
    if (!since) return false;
    for (const skill of def.skills) {
      for (const e of this.ctx.repos.mastery.evidenceOf(skill)) {
        if (e.at < since || e.score < SHADING.canDoSolid) continue;
        const [source, suffix] = e.sourceId.split("#");
        if (e.sourceKind === "srs-set" || e.sourceKind === "anchor-set" || e.sourceKind === "gym-set") {
          if (!source || !suffix || !audible(suffix)) continue;
          const credit = this.#hearingScores(source, [def]).get(def.id);
          if (credit !== undefined && credit < SHADING.canDoSolid) continue;
        } else if (e.sourceKind === "checkpoint") {
          const [attempt, idx] = (suffix ?? "").split("/").map(Number);
          if (!source || attempt === undefined || idx === undefined) continue;
          const item = this.ctx.repos.checkpoints.attempt(source, attempt)?.items.find((x) => x.idx === idx);
          if (item?.source.kind !== "family" || !audible(item.source.familyId)) continue;
        } else if (e.sourceKind === "step") {
          const kind = source && this.ctx.content.exercise(source)?.exercise.kind;
          if (kind !== "identify" && kind !== "dictation" && kind !== "tap") continue;
        } else continue;
        if (this.deps.mastery.setCredit(e) >= SHADING.canDoSolid) return false;
      }
    }
    return true;
  }

  #status(
    def: CanDoDef,
    groups: Cards[],
    history: CanDoEntry[],
    today: string,
    evidence?: Pick<CanDoFacts, "sourceDone" | "solidDays">,
  ) {
    const firstSolid = history
      .slice(history.findLastIndex((h) => h.status === "fading") + 1)
      .find((h) => h.status === "solid" || h.status === "strong");
    const status = canDoStatus({
      sourceDone: evidence?.sourceDone ?? false,
      solidDays: evidence?.solidDays ?? 0,
      freshness: meanFreshness(groups),
      solidSince: firstSolid === undefined ? null : this.time.day(new Date(firstSolid.at)),
      today,
      previous: history.at(-1)?.status ?? null,
    });
    if ((status === "solid" || status === "strong") && this.#needsHearingReview(def, groups, history))
      return "fading";
    if (status !== "strong") return status;
    // A pre-existing solid claim can reach strong even on a read of Progress.
    // Keep that award while waiting for any missing direct identifications.
    if (!history.some((entry) => entry.status === "strong") && !this.#identified(def)) return "solid";
    return this.#freshMonth(groups, today) ? "strong" : "solid";
  }

  /** Resolution sets and optional sung answers include many starting degrees.
   * This statement names two of them, which can be practised in separate sets. */
  #neighbourEvidence(set: string, heard: Set<string>): VocalEvidence {
    let attempted = false;
    for (const t of this.ctx.repos.srs.trials(set)) {
      const direct = t.familyId === "fam.deg.resolve";
      const r = voicedResolution(t);
      const degree = direct ? t.category.split("-")[0] : r?.path[0];
      if (degree !== "2" && degree !== "4") continue;
      if (
        direct &&
        (t.revealed ||
          t.response.skipped ||
          (t.modality ?? "normal") !== "normal" ||
          !t.response.sung?.some((n) => Number.isFinite(n.midi)))
      )
        continue;
      attempted = true;
      if ((direct ? t.credit : (r?.credit ?? 0)) >= SHADING.canDoSolid) heard.add(degree);
    }
    return heard.size === 2 ? "demonstrated" : attempted ? "attempted" : null;
  }

  /** Evidence for the named vocal task, or null for a different task on the same skill.
   * Evidence already excludes listening, quiet, skipped and unvoiced responses. */
  #vocalEvidence(def: CanDoDef, e: Evidence, neighbours: Set<string>): VocalEvidence {
    const task = VOICE_TASKS[def.id];
    if (!task) return vocalEvidence(e.score);
    if (def.id !== ECHO && e.skillId !== "V03") return null;
    const [source, suffix] = e.sourceId.split("#");
    if (e.sourceKind === "srs-set" || e.sourceKind === "anchor-set" || e.sourceKind === "gym-set") {
      if (!source || !suffix || !task.families.includes(suffix)) return null;
      return def.id === NEIGHBOURS ? this.#neighbourEvidence(source, neighbours) : vocalEvidence(e.score);
    }
    if (!source || (e.sourceKind !== "step" && e.sourceKind !== "retry")) return null;
    const ex = this.ctx.content.exercise(source)?.exercise;
    if (!ex) return null;
    const parts = ex.kind === "all" ? ex.parts : [ex];
    if (def.id === NEIGHBOURS && !source.startsWith(`${def.source}/`)) return null;
    if (!parts.every((p) => p.kind === "sing" && p.mode === task.mode)) return null;
    const id = Number(suffix);
    const take = Number.isSafeInteger(id) ? this.ctx.repos.lessons.attempt(id) : null;
    if (
      !take ||
      take.disputed ||
      take.practice ||
      take.tutorAssisted ||
      `${take.lessonId}/${take.exerciseId}` !== source
    )
      return null;
    if (!take.passed) return "attempted";
    if (ex.kind !== "all") return vocalEvidence(e.score);
    // A skipped or weak part must not be hidden by the aggregate score of a grouped exercise.
    const scores = take.result?.partScores;
    return scores?.length === parts.length ? vocalEvidence(Math.min(e.score, ...scores)) : "attempted";
  }

  /** Skill days can come from recognition, even in a programming lesson.
   * For a new playing claim require the named source's own performance.
   * Reuses stored work without awarding any additional skill days. */
  #played(def: CanDoDef): boolean {
    const { content, repos } = this.ctx;
    const project = content.capstoneDef(def.source);
    if (project) {
      const track = repos.album.trackOfCapstone(def.source);
      if (!track || !repos.album.versions(track.id).some((v) => !v.tutorAssisted)) return false;
      if (def.area === "transcribe") return transcribedByEar(this.ctx, def.source);
      if (!repos.mastery.hasIndependentCapstonePass(def.source)) return false;
      return repos.mastery.capstoneMarks(def.source).some(
        (m) =>
          m.score >= SHADING.canDoSolid &&
          // One independent effect cannot stand for the contrast between two arrangements.
          (project.id !== "AC1" || m.skillId === "D09"),
      );
    }
    // The usual onboarding route saves Sketch 001 without a graded
    // attempt. The next Make asks the learner to change a loop too.
    const sources = def.id === "cd.code.first-loop" ? [def.source, "U00.L02", "U01.L01"] : [def.source];
    return sources.some((id) => {
      const lesson = content.lessonDef(id);
      if (!lesson) return false;
      return lesson.steps.some((step) => {
        const ex = step.exercise;
        if (ex?.kind !== "code-make") return false;
        return repos.lessons
          .attemptsOfStep(lesson.id, step.id)
          .some(
            (take) =>
              take.exerciseId === ex.id &&
              take.passed &&
              take.adjusted >= SHADING.canDoSolid &&
              !take.practice &&
              !take.assisted &&
              !take.tutorAssisted &&
              !take.disputed &&
              !take.result?.assist.revealed &&
              !!take.code &&
              !starterOnly(take.code, [ex.code.starter]),
          );
      });
    });
  }

  #identified(def: CanDoDef): boolean {
    if (def.id === CONSONANCE) return this.#heardPair();
    if (def.id === KEY_FROM_SIGNATURE) return this.ctx.repos.mastery.evidenceOf("S04").some(namedMajorKey);
    // A transcription or performance can establish another day on a
    // concept. A writing claim still needs an independent written task.
    const written = WRITTEN_TASKS[def.id];
    if (written) {
      const evidence = this.ctx.repos.mastery
        .evidenceOf(written)
        .filter((e) => e.score >= SHADING.canDoSolid && this.deps.mastery.setCredit(e) >= SHADING.canDoSolid);
      const exerciseKind = (e: Evidence) => {
        if (e.sourceKind !== "step" && e.sourceKind !== "retry") return null;
        const [id] = e.sourceId.split("#");
        return id && this.ctx.content.exercise(id)?.exercise.kind;
      };
      if (
        written === "N08" &&
        !evidence.some(
          (e) =>
            exerciseKind(e) === "staff-read" ||
            e.sourceId.endsWith("#fam.rhy.read") ||
            (e.sourceKind === "checkpoint" && e.sourceId.startsWith("U13.CP#")),
        )
      )
        return false;
      return evidence.some((e) => {
        if (e.sourceKind === "rubric-rule") return true;
        // U09's bass checkpoint asks for a written line. U13's notation
        // checkpoint reads a score, so it cannot establish writing.
        if (e.sourceKind === "checkpoint") return written !== "N08" && e.sourceId.startsWith("U09.CP#");
        if (e.sourceKind === "srs-set" || e.sourceKind === "anchor-set" || e.sourceKind === "gym-set")
          return written === "N08" && e.sourceId.endsWith("#fam.rhy.dictation");
        const kind = exerciseKind(e);
        return kind === "staff-write" || kind === "code-modify";
      });
    }
    // D02 also has written review cards. Its claim explicitly includes
    // hearing the sound, tested in the lesson and again in the checkpoint.
    if (def.id === "cd.code.harmonics")
      return this.ctx.repos.mastery.evidenceOf("D02").some((e) => {
        if (e.score < SHADING.canDoSolid) return false;
        if (e.sourceKind === "checkpoint") return e.sourceId.startsWith("A.CP#");
        if (e.sourceKind !== "step" && e.sourceKind !== "retry") return false;
        const [id] = e.sourceId.split("#");
        return !!id && this.ctx.content.exercise(id)?.exercise.kind === "identify";
      });
    if (
      def.area === "code" ||
      def.area === "compose" ||
      (def.area === "transcribe" && this.ctx.content.capstoneDef(def.source))
    )
      return this.#played(def);
    if (def.id !== DEGREE_HEARING) return true;
    const sources = new Map<string, Evidence>();
    for (const skill of def.skills) {
      for (const e of this.ctx.repos.mastery.evidenceOf(skill)) {
        if (e.sourceKind === "checkpoint" || e.sourceId.endsWith(`#${MAJOR_DEGREES}`))
          sources.set(e.sourceId, e);
      }
    }
    return this.#allMajorDegrees(sources.values());
  }

  #harmonic(family: string, level: number): boolean {
    const spec = this.ctx.content.family(family)?.levels[level - 1];
    return (
      (family === IN_KEY && spec?.shape === "harmonic") ||
      (family === ISOLATED && spec?.direction === "harmonic")
    );
  }

  /** I05 and I03 can both be earned through code and theory. The comparison
   * tests hearing the contrast directly. Correctly identifying simultaneous
   * notes on a fresh draw also demonstrates the distinction by ear. */
  #heardPair(): boolean {
    for (const { lesson, step, exercise, comparison } of this.#pairSteps) {
      const series = this.ctx.repos.lessons.earSeries(lesson, step, exercise);
      // Replaying the same static comparison is not a fresh example.
      for (const take of comparison ? series.slice(0, 1) : series) {
        if (
          take.passed &&
          !take.tutorAssisted &&
          !take.revealed &&
          take.modality === "normal" &&
          take.adjusted >= SHADING.canDoSolid &&
          (comparison || take.degrees.length === 2)
        )
          return true;
      }
    }
    for (const e of this.ctx.repos.mastery.evidenceOf("E06")) {
      const [source, suffix] = e.sourceId.split("#");
      if (!source || !suffix) continue;
      if (e.sourceKind === "checkpoint" && e.score === 1) {
        const spec = this.#checkpointSource(source, suffix);
        if (spec?.kind === "family" && this.#harmonic(spec.familyId, spec.level)) return true;
      } else if (
        (suffix === IN_KEY || suffix === ISOLATED) &&
        (e.sourceKind === "srs-set" || e.sourceKind === "gym-set" || e.sourceKind === "anchor-set")
      ) {
        for (const t of this.ctx.repos.srs.trials(source)) {
          if (
            t.familyId !== suffix ||
            !this.#harmonic(suffix, t.level) ||
            !t.correct ||
            t.credit !== 1 ||
            t.response.skipped ||
            t.revealed ||
            (t.modality ?? "normal") !== "normal"
          )
            continue;
          const level = this.ctx.content.family(suffix)?.levels[t.level - 1];
          if (level && t.replays > level.replays) continue;
          if (
            suffix === IN_KEY
              ? t.response.answer?.degrees?.length === 2
              : t.response.answer?.choice?.length === 1
          )
            return true;
        }
      }
    }
    return false;
  }

  #checkpointSource(source: string, suffix: string) {
    const [attempt, idx] = suffix.split("/").map(Number);
    if (!attempt || idx === undefined || !Number.isSafeInteger(idx)) return;
    return this.ctx.repos.checkpoints.attempt(source, attempt)?.items.find((item) => item.idx === idx)
      ?.source;
  }

  /** The E04 and E05 skill days alone can come from shared tasks or a small subset
   * of the scale. Look for each named degree once across first answers, in any key. */
  #allMajorDegrees(sources: Iterable<Evidence>): boolean {
    const remaining = new Set(["1", "2", "3", "4", "5", "6", "7"]);
    // A new ear example after passing the step is practice. Its first answer
    // can show a different degree without changing the grade or skill days.
    for (const { lesson, step, exercise, options } of this.#degreeSteps) {
      for (const take of this.ctx.repos.lessons.earSeries(lesson, step, exercise)) {
        if (
          !take.passed ||
          take.tutorAssisted ||
          take.revealed ||
          take.modality !== "normal" ||
          take.adjusted < SHADING.canDoSolid ||
          take.degrees.length !== 1
        )
          continue;
        const d = take.degrees[0];
        if (d && options?.some((option) => option === d)) remaining.delete(d);
      }
    }
    if (!remaining.size) return true;
    for (const e of sources) {
      const [source, suffix] = e.sourceId.split("#");
      if (!source || !suffix) continue;
      if (e.sourceKind === "checkpoint" && e.score === 1) {
        // Checkpoint history keeps the tested category but not the individual response.
        const spec = this.#checkpointSource(source, suffix);
        if (spec?.kind === "family" && spec.familyId === MAJOR_DEGREES && spec.category?.startsWith("deg."))
          remaining.delete(spec.category.slice(4));
      } else if (
        suffix === MAJOR_DEGREES &&
        (e.sourceKind === "srs-set" || e.sourceKind === "gym-set" || e.sourceKind === "anchor-set")
      ) {
        // A mixed set's average can hide a miss. The first stored choices survive retries.
        for (const t of this.ctx.repos.srs.trials(source)) {
          if (
            t.familyId !== MAJOR_DEGREES ||
            !t.correct ||
            t.credit !== 1 ||
            t.response.skipped ||
            t.revealed
          )
            continue;
          const degrees = t.response.answer?.degrees;
          if (!degrees?.length || t.category !== `deg.${degrees[0]}`) continue;
          for (const d of degrees) remaining.delete(d);
        }
      }
      if (!remaining.size) return true;
    }
    return false;
  }

  #earned(def: CanDoDef, history: CanDoEntry[]) {
    const groups = def.skills.map((skill) => this.deps.mastery.shadingCards(skill));
    const today = this.time.day();
    const prior = history.at(-1)?.status;
    // Once earned, the two days stand. Only recall and the first strong check can change the status.
    if (prior && prior !== "emerging") return this.#status(def, groups, history, today);
    // Evidence from two listening days cannot carry a claim about a performance.
    // Components can be demonstrated on different days. Never remove an existing award.
    let solidDays = def.skills.length > 0 ? 2 : 0;
    let performance: VocalEvidence = null;
    const neighbours = new Set<string>();
    const skills = def.id === ECHO ? [...def.skills, ...ECHO_LATER_SKILLS] : def.skills;
    for (const skill of skills) {
      const solid = new Set<string>();
      const voice = this.ctx.content.skill(skill)?.category === "voice";
      for (const e of this.ctx.repos.mastery.evidenceOf(skill)) {
        if (def.area === "sing" && voice && performance !== "demonstrated")
          performance = this.#vocalEvidence(def, e, neighbours) ?? performance;
        if (
          solid.size < 2 &&
          !solid.has(e.day) &&
          e.sourceKind !== "self-transcription" &&
          e.score >= SHADING.canDoSolid &&
          (def.area !== "hear" || this.deps.mastery.setCredit(e) >= SHADING.canDoSolid)
        )
          solid.add(e.day);
      }
      if (def.skills.includes(skill)) solidDays = Math.min(solidDays, solid.size);
    }
    if (def.area === "sing" && performance !== "demonstrated") solidDays = 0;
    if (solidDays >= 2 && !this.#identified(def)) solidDays = 0;
    return this.#status(def, groups, history, today, {
      sourceDone: this.deps.sourceDone(def.source) && (def.area !== "sing" || performance !== null),
      solidDays,
    });
  }

  /**
   * Re-evaluates can-dos (all, or those touching `skills`, or sourced from `sourceId`) and appends a
   * history row for each status change. Returns the new rows.
   */
  evaluate(opts: {
    skills?: readonly string[];
    sourceId?: string;
    evidence: { kind: CanDoEntry["evidenceKind"]; id: string };
  }): CanDoEntry[] {
    const touched = new Set(opts.skills ?? []);
    const fromSource = new Set(
      opts.sourceId ? this.ctx.content.canDosOf(opts.sourceId).map((c) => c.id) : [],
    );
    const out: CanDoEntry[] = [];
    for (const def of this.ctx.content.source.canDos) {
      const relevant =
        (opts.skills === undefined && opts.sourceId === undefined) ||
        def.source === opts.sourceId ||
        fromSource.has(def.id) ||
        (def.id === "cd.code.first-loop" &&
          opts.evidence.kind === "lesson" &&
          (opts.evidence.id === "U00.L02" || opts.evidence.id === "U01.L01")) ||
        (def.id === CONSONANCE &&
          (touched.has("E06") ||
            (opts.evidence.kind === "lesson" &&
              this.#pairSteps.some((s) => s.lesson === opts.evidence.id)))) ||
        (def.id === DEGREE_HEARING &&
          opts.evidence.kind === "lesson" &&
          this.#degreeSteps.some((s) => s.lesson === opts.evidence.id)) ||
        (def.id === ECHO && ECHO_LATER_SKILLS.some((s) => touched.has(s))) ||
        def.skills.some((s) => touched.has(s));
      if (!relevant) continue;
      const history = this.#history(def);
      const status = this.#earned(def, history);
      const last = history.at(-1);
      if (status === null || status === last?.status) continue;
      let at = this.time.iso();
      // The primary key is (cando_id, at): keep a strictly later instant than the last row.
      if (last !== undefined && last.at >= at) at = new Date(Date.parse(last.at) + 1).toISOString();
      out.push(
        this.ctx.repos.cando.append({
          candoId: def.id,
          status,
          evidenceKind: opts.evidence.kind,
          evidenceId: opts.evidence.id,
          at,
        }),
      );
    }
    return out;
  }
}
