import { type ListeningTake, WRITING_SUPPORTS, type WritingSupport } from "@oak/api";
import { hashSeed } from "@oak/content-kit";
import { expression } from "./phrase.ts";
import { previousLines } from "./previous.ts";
import { MAX_REPLY } from "./reply-length.ts";
import type { WritingStudy } from "./types.ts";

export type { WritingSupport } from "@oak/api";

export interface Draft {
  take: number;
  line: string;
  /** A blank attempt saw neither a written starting line nor the opening
   * prompt. Showing the starter supersedes this even if the line is undone. */
  setup?: "starter" | "blank";
  helped: boolean;
  /** This match came after a saved first match. Its own listening aids
   * travel with the reply, separate from the historical record. */
  replay?: true;
  /** Absent on older work, which did not track listening supports. */
  supports?: WritingSupport[];
  previousEdition?: true;
  /** A practice match can be newer than the spaced review. Keep it in the tab only. */
  priorMatch?: { take: number; setup?: "blank"; supports: WritingSupport[] };
  /** The first complete play of learner-written music, kept only with this take. */
  firstPlay?: string;
  /** A learner's last matching rhythm. It never substitutes for the full check. */
  rhythmLine?: string;
  firstSupports?: WritingSupport[];
  /** Keep an ear on the last problem spot while the learner edits. */
  listenAt?: number;
  /** A successful match is frozen while a reply is being written. */
  reply: string | null;
  replyBars?: number;
  ownIdea?: true;
  /** A and B have their own editor text, length choice and version note. */
  otherReply?: { slot: "A" | "B"; code: string; length: number; note: string; ownIdea?: true };
  reflection?: string;
  /** Optional work on a copy of the matched line, separate from the reply. */
  phrasing?: { code: string; at: number } | "matched";
}

/** Keep an audible reply as A, then try a second ending on a copy.
 * Always swap both ways. A half-typed idea is still the learner's work. */
export function switchReply(draft: Draft): Draft {
  if (draft.reply === null || typeof draft.phrasing === "object") return draft;
  const { otherReply: other, replyBars, reflection, ownIdea, ...rest } = draft;
  const length = other?.length ?? replyBars;
  return {
    ...rest,
    reply: other?.code ?? draft.reply,
    ...(length ? { replyBars: length } : {}),
    ...(other?.note ? { reflection: other.note } : {}),
    ...((other ? other.ownIdea : ownIdea) ? { ownIdea: true as const } : {}),
    otherReply: {
      slot: other?.slot === "A" ? "B" : "A",
      code: draft.reply,
      length: replyBars ?? 0,
      note: reflection ?? "",
      ...(ownIdea ? { ownIdea } : {}),
    },
  };
}

export function changeBrief(draft: Draft, free: boolean): Draft {
  if (draft.reply === null) return draft;
  const { ownIdea: _, ...original } = draft;
  return free ? { ...original, ownIdea: true } : original;
}

/** Keep an edited reply. An untouched copy follows the improved first line. */
export function finishPhrasing(draft: Draft, keepEdit: boolean): Draft {
  const { phrasing, ...previous } = draft;
  if (!keepEdit || draft.reply === null) return previous;
  const line = typeof phrasing === "object" ? phrasing.code : draft.line;
  return {
    ...previous,
    line,
    reply: draft.reply === draft.line ? line : draft.reply,
    phrasing: "matched",
  };
}

function recordedSupports(raw: unknown): raw is WritingSupport[] {
  return Array.isArray(raw) && raw.every((x) => WRITING_SUPPORTS.includes(x));
}

const PREFIX = "oak.listening.write.";
const key = (id: string) => PREFIX + id;
/** On a new visit prefer a line without a recorded attempt, including
 * extra work between review dates. Once all have been tried, rotate.
 * Manual changes within a visit still step through every take in order. */
export function nextLine(count: number, previous?: number, attempted: readonly number[] = []): number {
  const next = ((previous ?? -1) + 1) % count;
  for (let n = 0; n < count; n++) {
    const index = (next + n) % count;
    if (index !== previous && !attempted.includes(index)) return index;
  }
  return next;
}

export const freshLine = (study: WritingStudy, previous?: number, attempted?: readonly number[]): Draft => ({
  take: nextLine(study.lines.length, previous, attempted),
  line: study.starter,
  setup: "starter",
  reply: null,
  helped: false,
  supports: [],
});

export function nextTake(study: WritingStudy, draft: Draft, blank = false) {
  const match =
    draft.reply !== null && draft.supports
      ? {
          take: draft.take,
          supports: draft.supports,
          ...(draft.setup === "blank" ? { setup: "blank" as const } : {}),
        }
      : draft.priorMatch;
  return {
    ...freshLine(study, draft.take),
    ...(match ? { priorMatch: match } : {}),
    ...(blank ? { setup: "blank" as const, line: "" } : {}),
  };
}

export function showStarter(study: WritingStudy, draft: Draft): Draft {
  if (draft.setup !== "blank" || draft.reply !== null) return draft;
  return { ...draft, setup: "starter", line: draft.line.trim() ? draft.line : study.starter };
}

/** Listening supports describe how the first match happened. They never
 * withdraw independent matching credit or change while composing a reply. */
export function withSupports(draft: Draft, ...used: WritingSupport[]): Draft {
  if (draft.reply !== null || !draft.supports || !used.length) return draft;
  const supports = [...new Set([...draft.supports, ...used])];
  return supports.length === draft.supports.length ? draft : { ...draft, supports };
}

/** Freeze the help on the first match along with the matched code. An earlier
 * unfinished attempt can belong to another tab. A completed take is a replay. */
export function completeMatch(draft: Draft, prior?: ListeningTake): Draft {
  const match = { ...draft, reply: draft.line };
  if (!prior || prior.take !== draft.take) return match;
  if (prior.result !== "retry") return { ...match, replay: true as const };
  const { setup, supports, ...saved } = match;
  const starter = setup === "starter" || prior.setup === "starter";
  return {
    ...saved,
    helped: true,
    ...(starter ? { setup: "starter" } : setup && prior.setup ? { setup: "blank" } : {}),
    ...(supports && prior.supports ? { supports: [...new Set([...supports, ...prior.supports])] } : {}),
  };
}

export function takeLine(study: WritingStudy, draft: Draft): string {
  const previous = draft.previousEdition ? previousLines[study.unit]?.[draft.take] : null;
  return previous ?? (study.lines[draft.take] as string);
}

/** Keep each take and its assistance together while navigating between studies. */
export function readLine(
  study: WritingStudy,
  previous?: number,
  day?: string,
  storage?: Storage,
  attempted?: readonly number[],
): Draft {
  return storedLine(study, previous, day, storage, "normal") ?? freshLine(study, previous, attempted);
}

/** A due reminder asks for new music. Ordinary entry points still resume creative work.
 * The old reply stays in the tab's one-step undo slot when the new review is edited. */
export function readVisit(
  study: WritingStudy,
  {
    previous,
    day,
    attempted,
    due,
  }: {
    previous: number | undefined;
    day: string | undefined;
    attempted: readonly number[];
    due: boolean;
  },
  storage?: Storage,
): { draft: Draft; previous: Draft | null } {
  const saved = storedLine(study, previous, day, storage, due ? "due" : "normal");
  const paused = storedLine(study, previous, day, storage, "paused");
  if (due && saved && saved.reply !== null && typeof saved.phrasing !== "object") {
    // Looking back at a reply must not erase the review the learner was writing.
    const unfinished =
      paused &&
      (typeof paused.phrasing === "object" ||
        (paused.reply === null && paused.line !== study.starter && paused.line.trim() !== ""));
    return {
      draft: unfinished ? paused : freshLine(study, previous ?? saved.take, attempted),
      previous: saved,
    };
  }
  return {
    draft: saved ?? freshLine(study, previous, attempted),
    previous: paused,
  };
}

function storedLine(
  study: WritingStudy,
  previous: number | undefined,
  day: string | undefined,
  storage: Storage | undefined,
  source: "normal" | "due" | "paused",
): Draft | null {
  try {
    const raw = (storage ?? sessionStorage).getItem(key(study.unit));
    if (raw) {
      const saved = JSON.parse(raw);
      const d = source === "paused" ? saved.paused : saved;
      if (!d) return null;
      // Both replies belong to this take, even when the open one has
      // been put back to the original call overnight.
      const other =
        (d.otherReply?.slot === "A" || d.otherReply?.slot === "B") &&
        typeof d.otherReply.code === "string" &&
        typeof d.otherReply.note === "string" &&
        Number.isInteger(d.otherReply.length) &&
        d.otherReply.length >= 0 &&
        d.otherReply.length <= MAX_REPLY
          ? d.otherReply
          : null;
      if (
        Number.isInteger(d.take) &&
        (source === "paused" ||
          d.day === day ||
          (source === "due" && d.reply === null && d.line !== study.starter) ||
          (d.reply === null && previous !== d.take) ||
          (typeof d.reply === "string" &&
            (d.reply !== d.line ||
              (other && other.code !== d.line) ||
              typeof d.phrasing?.code === "string"))) &&
        study.lines[d.take] &&
        typeof d.line === "string" &&
        typeof d.helped === "boolean" &&
        (d.reply === null || typeof d.reply === "string") &&
        d.starter === study.starter
      ) {
        // Never try to render an unparseable restored call as a Studio arrangement.
        // Leave an unfinished edit available to repair, even if the cached success is invalid.
        const previousLine = previousLines[study.unit]?.[d.take];
        const old = previousLine != null && d.target === hashSeed(previousLine);
        const unchanged = old || d.target === hashSeed(study.lines[d.take] as string);
        let reply: string | null = d.reply;
        if (reply !== null) {
          try {
            if (d.line.trim() === study.starter || !unchanged) reply = null;
            else expression(d.line);
          } catch {
            reply = null;
          }
        }
        return {
          take: d.take,
          line: d.line,
          ...(unchanged && (d.setup === "blank" || d.setup === "starter") ? { setup: d.setup } : {}),
          helped: d.helped || !unchanged || reply !== d.reply,
          reply,
          ...(reply !== null && d.replay === true ? { replay: true as const } : {}),
          ...(reply !== null && d.ownIdea === true ? { ownIdea: true as const } : {}),
          ...(reply !== null && other
            ? {
                otherReply: {
                  slot: other.slot,
                  ...(other.ownIdea === true ? { ownIdea: true as const } : {}),
                  code: other.code,
                  note: other.note.slice(0, 400),
                  length: other.length,
                },
              }
            : {}),
          ...(reply !== null && d.phrasing === "matched" ? { phrasing: "matched" as const } : {}),
          ...(reply !== null &&
          typeof d.phrasing?.code === "string" &&
          Number.isFinite(d.phrasing.at) &&
          d.phrasing.at >= 0
            ? { phrasing: { code: d.phrasing.code, at: d.phrasing.at } }
            : {}),
          ...(reply !== null && Number.isInteger(d.replyBars) && d.replyBars > 0 && d.replyBars <= MAX_REPLY
            ? { replyBars: d.replyBars }
            : {}),
          ...(reply !== null && typeof d.reflection === "string" && d.reflection
            ? { reflection: d.reflection.slice(0, 400) }
            : {}),
          ...(unchanged &&
          typeof d.firstPlay === "string" &&
          d.firstPlay.trim() &&
          d.firstPlay.trim() !== study.starter
            ? {
                firstPlay: d.firstPlay,
                ...(recordedSupports(d.firstSupports) &&
                recordedSupports(d.supports) &&
                d.firstSupports.every((x: WritingSupport) => d.supports.includes(x))
                  ? { firstSupports: [...new Set<WritingSupport>(d.firstSupports)] }
                  : {}),
              }
            : {}),
          ...(unchanged &&
          reply === null &&
          typeof d.rhythmLine === "string" &&
          d.rhythmLine.trim() &&
          recordedSupports(d.supports) &&
          d.supports.includes("rhythm")
            ? { rhythmLine: d.rhythmLine }
            : {}),
          ...(old ? { previousEdition: true as const } : {}),
          ...(unchanged &&
          d.day === day &&
          Number.isInteger(d.priorMatch?.take) &&
          study.lines[d.priorMatch.take] &&
          recordedSupports(d.priorMatch.supports)
            ? {
                priorMatch: {
                  take: d.priorMatch.take,
                  ...(d.priorMatch.setup === "blank" ? { setup: "blank" as const } : {}),
                  supports: [...new Set<WritingSupport>(d.priorMatch.supports)],
                },
              }
            : {}),
          ...(unchanged && reply === d.reply && recordedSupports(d.supports)
            ? { supports: [...new Set<WritingSupport>(d.supports)] }
            : {}),
          ...(unchanged && reply === null && d.helped && Number.isFinite(d.listenAt) && d.listenAt >= 0
            ? { listenAt: d.listenAt }
            : {}),
        };
      }
    }
  } catch {
    /* The editor also works when the tab cannot store data. */
  }
  return null;
}

export function saveLine(
  study: WritingStudy,
  draft: Draft,
  day?: string,
  storage?: Storage,
  paused?: Draft | null,
) {
  try {
    const stored = (line: Draft) => ({
      ...line,
      day,
      starter: study.starter,
      target: hashSeed(takeLine(study, line) ?? ""),
    });
    (storage ?? sessionStorage).setItem(
      key(study.unit),
      JSON.stringify({ ...stored(draft), ...(paused ? { paused: stored(paused) } : {}) }),
    );
  } catch {
    /* Tab storage can be disabled. */
  }
}
export function clearWrittenLines() {
  try {
    for (const id of Object.keys(sessionStorage)) if (id.startsWith(PREFIX)) sessionStorage.removeItem(id);
  } catch {
    /* Tab storage can be disabled. */
  }
}
