// What the map points at: the "what's next" path (the next map item's skills and the prerequisites feeding
// them) and where "Practise this" goes for a node (a drill, short card set or lesson). Pure.
import type { CheckpointMeta, CourseProgress, FactDeck, FamilyDef, SrsCard, SyllabusDef } from "@oak/api";
import { directFamilies, type PracticeSkill, practiceCategories, practiceWeight } from "@oak/content-kit";
import { isPendingGenerator, lessonFocus } from "@oak/drills";
import { practiceCards } from "../drills/card-practice.ts";
import { quietPracticeOf } from "../drills/quiet-practice.ts";
import { routeOfItem } from "../lib/session-route.ts";
import { isWritten } from "../session/edge.ts";
import { mapItemLabel } from "../session/tracks-model.ts";
import type { MapGraph } from "./graph.ts";

export interface NextPath {
  /** The next map item (`U01.L04`, `U01.CP`, `C0.S1`), or null when nothing is next. */
  sessionId: string | null;
  kind: "lesson" | "checkpoint" | "capstone" | "gym" | null;
  /** "U01.L04 · Eighths" style title for the header line. */
  title: string;
  /** Skills the next item teaches (or tests). */
  targets: string[];
  /** Direct prerequisites of the targets that are not targets themselves. */
  feeders: string[];
  /** `from>to` keys of the edges into the targets. */
  edges: Set<string>;
  /** False for a lesson nobody has written yet (the edge of the written course): shown, never opened. */
  written: boolean;
  /**
   * The next lesson introduces these skills (a new leaf grows); false when it deepens leaves that already exist
   * (U15.L03–L06 all practise H12) and for a checkpoint or capstone, which check them.
   */
  grows: boolean;
}

export const edgeKey = (from: string, to: string) => `${from}>${to}`;

const EMPTY: NextPath = {
  sessionId: null,
  kind: null,
  title: "",
  targets: [],
  feeders: [],
  edges: new Set(),
  written: true,
  grows: false,
};

function lessonOf(syllabus: SyllabusDef | null, id: string) {
  for (const u of syllabus?.units ?? []) for (const l of u.lessons) if (l.id === id) return l;
  return null;
}

function checkpointSkills(cps: readonly CheckpointMeta[], id: string): string[] {
  const cp = cps.find((c) => c.id === id);
  return cp ? [...new Set([...cp.gated, ...cp.levelSetting])] : [];
}

export function whatsNext(
  progress: Pick<CourseProgress, "next"> | null | undefined,
  syllabus: SyllabusDef | null,
  graph: MapGraph,
  /** Lessons with a lesson file; absent: every lesson counts as written. */
  authored?: ReadonlySet<string>,
): NextPath {
  const next = progress?.next ?? null;
  if (!next) return EMPTY;
  const known = new Set(graph.nodes.map((n) => n.id));
  const checkpoints = syllabus?.checkpoints ?? [];
  let kind: NextPath["kind"] = null;
  let title: string = next;
  let targets: string[] = [];
  let grows = false;
  const lesson = lessonOf(syllabus, next);
  if (lesson) {
    kind = "lesson";
    grows = lesson.introduces.length > 0;
    title = `${lesson.id} · ${lesson.title}`;
    targets = lesson.introduces.length > 0 ? [...lesson.introduces] : [...lesson.practises];
  } else if (/^GYM\.\d+$/.test(next)) {
    kind = "gym";
    title = `Transcription Gym · ${next}`;
  } else if (/\.CP\d*$/.test(next)) {
    kind = "checkpoint";
    const cp = checkpoints.find((c) => c.id === next);
    title = cp ? `${cp.id} · ${cp.title}` : next;
    targets = checkpointSkills(checkpoints, next);
  } else {
    // C2.S1, X1.S2, JC1.S1, CF-T.S3: the capstone is everything before the session number.
    const cap = /^(.+)\.S\d+$/.exec(next)?.[1] ?? next;
    const meta = syllabus?.capstones.find((c) => c.id === cap);
    kind = "capstone";
    title = meta ? mapItemLabel(next, meta.title, " · ") : next;
    // A capstone uses what the checkpoint before it tested.
    const order = syllabus?.defaultOrder ?? [];
    const at = order.indexOf(next as (typeof order)[number]);
    for (let i = at - 1; i >= 0; i--) {
      const s = order[i] as string;
      if (/\.CP\d*$/.test(s)) {
        targets = checkpointSkills(checkpoints, s);
        break;
      }
    }
  }
  targets = targets.filter((t) => known.has(t));
  const targetSet = new Set(targets);
  const feeders = new Set<string>();
  const edges = new Set<string>();
  for (const [a, b] of graph.edges) {
    if (!targetSet.has(b)) continue;
    edges.add(edgeKey(a, b));
    if (!targetSet.has(a)) feeders.add(a);
  }
  const written = !authored || isWritten(next, authored);
  return { sessionId: next, kind, title, targets, feeders: [...feeders].sort(), edges, written, grows };
}

/** Apply the same access checks to the main next action and each branch, even during a plan refresh. */
export function mapDestination(
  id: string,
  {
    authored,
    lessonStatus,
    locked,
  }: {
    authored: ReadonlySet<string>;
    lessonStatus: ReadonlyMap<string, string>;
    locked: ReadonlySet<string>;
  },
) {
  const target = routeOfItem(id);
  if (target.to === "/learn/$lessonId") {
    if (!isWritten(id, authored) || lessonStatus.get(id) === "locked") return null;
    return { ...target, search: { from: "map" as const } };
  }
  if (target.to === "/" || locked.has(target.to === "/capstone/$id" ? target.params.id : id)) return null;
  return target;
}

export type PractiseTarget =
  | { kind: "family"; familyId: string; title: string; focus?: string }
  | { kind: "cards"; deckId: string; title: string }
  | { kind: "lesson"; lessonId: string; title: string; completed: boolean }
  | { kind: "locked"; lessonId: string | null; title: string; unwritten?: boolean };

/** Drill families that train a skill, strongest weight first. */
export function familiesOf(skill: PracticeSkill, families: readonly FamilyDef[]): FamilyDef[] {
  // For equal weights, prefer the task that directly targets this skill
  // over one that measures it alongside another (e.g. reading before dictation).
  const primary = (f: FamilyDef) => Number(f.categories.some((c) => c.skill?.split("/")[0] === skill.id));
  return directFamilies(skill, families).sort(
    (a, b) =>
      practiceWeight(skill, b) - practiceWeight(skill, a) ||
      primary(b) - primary(a) ||
      a.id.localeCompare(b.id),
  );
}

/**
 * A family "Practise this" may send a skill to: one that trains it in earnest, at least a quarter of the weight of
 * the family that trains it most.
 */
const PRACTICE_SHARE = 0.25;

/** Some skills have more than one topic, e.g. R18's Euclidean patterns and clave. */
export function decksOf(
  skill: { id: string; introducedBy: string | null },
  ctx: { decks?: readonly FactDeck[]; lessonStatus: ReadonlyMap<string, string> },
): FactDeck[] {
  const done = (id: string) => ctx.lessonStatus.get(id) === "completed";
  if (!skill.introducedBy || !done(skill.introducedBy)) return [];
  return (ctx.decks ?? []).filter((d) => practiceCards(d, done, skill.id).length > 0);
}

/**
 * "Practise this": the strongest drill family whose card the learner already has (including listening in Quiet),
 * else a short set of open cards, else the introducing lesson or a note naming the lesson that opens it.
 */
export function practiseTarget(
  skill: PracticeSkill & { introducedBy: string | null },
  ctx: {
    families: readonly FamilyDef[];
    decks?: readonly FactDeck[];
    quiet?: { on: boolean };
    cards: readonly Pick<SrsCard, "cardId" | "status">[];
    lessonStatus: ReadonlyMap<string, string>;
    lessonTitle: (id: string) => string;
    /** Lessons with a lesson file; an open lesson nobody has written yet is not offered. */
    authored?: ReadonlySet<string>;
  },
): PractiseTarget {
  const lessonId = skill.introducedBy;
  const status = lessonId ? (ctx.lessonStatus.get(lessonId) ?? "locked") : "locked";
  // A single card may span many units. A beginner's counting set already names advanced skills.
  if (status === "completed") {
    const completed = (id: string) => ctx.lessonStatus.get(id) === "completed";
    const cards = new Map(ctx.cards.map((c) => [c.cardId, c.status]));
    const trained = familiesOf(skill, ctx.families);
    const top = trained[0] ? practiceWeight(skill, trained[0]) : 0;
    const fam = trained.find((f) => {
      if (!completed(f.unlock.lesson) || isPendingGenerator(f.generator)) return false;
      if (practiceCategories(f, skill.id).length && !lessonFocus(f, skill.id, completed)) return false;
      const quiet = quietPracticeOf(f, ctx.quiet?.on === true);
      if (quiet === "waits" || (quiet === "listening" && skill.kind === "production")) return false;
      // Cards first introduced in Quiet start paused. J07 can still ask which guide tone moved.
      const card = cards.get(f.id);
      if (card !== "active" && card !== "graduated" && !(card === "paused" && quiet === "listening"))
        return false;
      return practiceWeight(skill, f) >= top * PRACTICE_SHARE;
    });
    if (fam)
      return {
        kind: "family",
        familyId: fam.id,
        title: fam.title,
        ...(practiceCategories(fam, skill.id).length ? { focus: skill.id } : {}),
      };
    const deck = decksOf(skill, ctx)[0];
    if (deck) return { kind: "cards", deckId: deck.id, title: deck.title };
  }
  const unwrittenLesson =
    !!lessonId && !!ctx.authored && ctx.authored.size > 0 && !ctx.authored.has(lessonId);
  if (lessonId && status !== "locked" && !unwrittenLesson)
    return { kind: "lesson", lessonId, title: ctx.lessonTitle(lessonId), completed: status === "completed" };
  const unwritten = unwrittenLesson && status !== "locked";
  return {
    kind: "locked",
    lessonId,
    title: lessonId ? ctx.lessonTitle(lessonId) : "",
    ...(unwritten ? { unwritten: true } : {}),
  };
}

/** Track units count all their lessons. A side lesson contributes to its own
 * branch, independently of progress through the core (contracts §9.6). */
export function unitProgress(
  syllabus: SyllabusDef | null,
  lessonStatus: ReadonlyMap<string, string>,
  nextSession: string | null,
): Map<string, { done: number; total: number; current: boolean }> {
  const out = new Map<string, { done: number; total: number; current: boolean }>();
  const nextUnit = nextSession ? (/^([A-Z]+\d+)\./.exec(nextSession)?.[1] ?? null) : null;
  for (const u of syllabus?.units ?? []) {
    const lessons = u.track === "core" ? u.lessons.filter((l) => !l.optional) : u.lessons;
    out.set(u.id, {
      done: lessons.filter((l) => lessonStatus.get(l.id) === "completed").length,
      total: lessons.length,
      current: u.id === nextUnit,
    });
  }
  return out;
}
