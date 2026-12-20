import type { QuickRecall, Session, SrsReviewRequest } from "@oak/api";
import { type Card, QUICK_RECALL } from "@oak/srs";
import { all, type Db, get } from "../db/index.ts";
import { badRequest, conflict } from "../errors.ts";

function openLesson(sessions: readonly Session[], id: string) {
  return sessions.some((s) => s.id === id && s.kind === "lesson" && s.endedAt === null);
}

/** Reserve the earliest short steps only once. Use each *original* scheduled
 * interval for ordering, even after an answer changes the card's due date.
 * The current card is authoritative about when it can be shown again. */
export function quickRecall(db: Db, sessions: readonly Session[], id: string, now: Date): QuickRecall {
  if (!openLesson(sessions, id)) return { cards: [] };
  const cards = all<QuickRecall["cards"][number]>(
    db,
    `WITH first_steps AS (
       SELECT id, card_id FROM srs_revlog
       WHERE fact_session_id = ? AND quick_recall_of IS NULL AND rating = 1
         AND json_extract(revlog_json, '$.scheduledDays') > 0
         AND json_extract(revlog_json, '$.scheduledDays') < 1
       ORDER BY round((julianday(reviewed_at) + json_extract(revlog_json, '$.scheduledDays')) * 86400000), id
       LIMIT ?
     )
     SELECT f.card_id AS cardId, f.id AS reviewId
     FROM first_steps f JOIN srs_cards c ON c.card_id = f.card_id
     WHERE c.kind = 'fact' AND c.status = 'active' AND c.due_at <= ?
       AND NOT EXISTS (SELECT 1 FROM srs_revlog r WHERE r.card_id = f.card_id AND r.id > f.id)
     ORDER BY c.due_at, f.id`,
    id,
    QUICK_RECALL.maxCards,
    now.toISOString(),
  );
  return { cards };
}

/** Run in the review transaction, before touching the card or awarding evidence. */
export function checkFactSession(
  db: Db,
  sessions: readonly Session[],
  req: SrsReviewRequest,
  now: Date,
  card: Pick<Card, "kind" | "status" | "dueAt" | "scheduledDays">,
  isDue: (card: Pick<Card, "kind" | "dueAt" | "scheduledDays">, now: Date) => boolean,
) {
  if (!req.factSession) return;
  const { id, recallOf } = req.factSession;
  if (req.drillSessionId !== null) throw badRequest("A drill cannot be a lesson card.");
  if (!openLesson(sessions, id)) throw conflict("That lesson session has ended.");
  if (recallOf !== undefined) {
    const { cards } = quickRecall(db, sessions, id, now);
    if (!cards.some((c) => c.cardId === req.cardId && c.reviewId === recallOf)) {
      throw conflict("This card is no longer waiting for quick recall.");
    }
    return;
  }
  if (card.kind !== "fact") throw badRequest("Only a fact card can be reviewed here.");
  if (
    card.status !== "active" ||
    !isDue(card, now) ||
    get(
      db,
      "SELECT 1 FROM srs_revlog WHERE fact_session_id = ? AND card_id = ? AND quick_recall_of IS NULL",
      id,
      req.cardId,
    )
  ) {
    throw conflict("This card is no longer due in the warm-up.");
  }
}
