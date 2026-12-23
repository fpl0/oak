// These receipts refer to a particular course history. A restored backup
// can reuse today's item IDs while having entirely different due work.
export const FACT_SITTINGS_KEY = "oak.facts.sittings";
export const FACT_ROUND_KEY = "oak.facts.round.v1";
export const FACT_REVIEW_KEY = "oak.facts.review.v1";
export const INFLIGHT_KEY = "oak.drills.inflight.v1";
export const DONE_KEY = "oak.drills.done.v1";
export const SUMMARY_KEY = "oak.drills.warmup-summary.v1";

/** Call only after a successful course restart, data reset or backup import. */
export function forgetReviewCache(
  host: Pick<Window, "localStorage" | "sessionStorage"> = window,
  scope: "all" | "tab" = "all",
) {
  for (const [area, keys] of [
    ["localStorage", [FACT_SITTINGS_KEY, INFLIGHT_KEY, DONE_KEY, SUMMARY_KEY]],
    ["sessionStorage", [FACT_SITTINGS_KEY, FACT_ROUND_KEY, FACT_REVIEW_KEY]],
  ] as const) {
    if (scope === "tab" && area === "localStorage") continue;
    try {
      for (const key of keys) host[area].removeItem(key);
    } catch {
      // The other store can still be available.
    }
  }
}
