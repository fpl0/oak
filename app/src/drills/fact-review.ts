import { type DueBatch, type WarmupItem, WarmupItemSchema } from "@oak/api";
import { factSitting } from "./retry.ts";
import { FACT_REVIEW_KEY as CURRENT } from "./review-storage.ts";
import { dayOfItem } from "./warmup-model.ts";

// A session freezes its whole plan. Independent Practice replans on refresh,
// so the server may already have removed the answered cards or the entire set.
export function rememberFactReview(item: WarmupItem | null) {
  try {
    if (item) sessionStorage.setItem(CURRENT, JSON.stringify(item));
    else sessionStorage.removeItem(CURRENT);
  } catch {
    // The active page still holds the frozen set.
  }
}

export function resumeFactReview(batch: DueBatch, day: string): DueBatch {
  try {
    const raw = sessionStorage.getItem(CURRENT);
    if (!raw || !day) return batch;
    const item = WarmupItemSchema.parse(JSON.parse(raw));
    if (item.kind !== "fact-set" || dayOfItem(item.id) !== day) {
      rememberFactReview(null);
      return batch;
    }
    const sitting = factSitting(item.id, localStorage);
    if (!item.cardIds.some((id) => sitting.first(id))) return batch;
    // Keep only saved attempts and still-eligible cards. Any others in today's
    // new plan remain in place, with each scheduled card shown at most once.
    const due = new Set(batch.items.flatMap((i) => i.cardIds));
    const keep = item.cardIds.filter((id) => sitting.first(id) || due.has(id));
    const remaining = batch.items.flatMap((i) => {
      if (i.kind !== "fact-set") return [i];
      const cardIds = i.cardIds.filter((id) => !keep.includes(id));
      return cardIds.length ? [{ ...i, cardIds, trials: cardIds.length }] : [];
    });
    return { ...batch, items: [{ ...item, cardIds: keep, trials: keep.length }, ...remaining] };
  } catch {
    return batch;
  }
}
