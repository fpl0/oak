import type { GradeResult } from "@oak/api";

/** A pass can still have a pitch to polish. Offer that bar without calling the take wrong. */
export function firstBarToPractice(
  result: Pick<GradeResult, "status" | "diagnostics"> | null,
): number | null {
  if (result?.status !== "fail" && result?.status !== "pass") return null;
  let first: number | null = null;
  for (const d of result.diagnostics) {
    if (d.severity !== "error" && d.severity !== "warn") continue;
    const bar = d.where?.bar ?? (typeof d.params.bar === "number" ? d.params.bar : undefined);
    if (typeof bar !== "number" || !Number.isFinite(bar)) continue;
    if (first === null || bar < first) first = bar;
  }
  return first;
}
