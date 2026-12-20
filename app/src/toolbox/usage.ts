// "Lessons that use it" for the tool pages: every authored code snippet of the built course
// (`content/.generated/examples.json`, written by `bun run content:build`) linted once in time-sliced chunks
// with the pure `lintOak` analyser (never flooding the single-FIFO grader worker queue); the lint's `used`
// list credits the snippet's lesson. Cached for the session.
import type { LintContext, ToolEntry } from "@oak/content-kit";
import { lintOak } from "@oak/grader";
import { useQuery } from "@tanstack/react-query";
import { loadContent } from "../lib/content.ts";
import { type ExampleRow, usageFrom, usedOf } from "./model.ts";

const generated =
  typeof import.meta.glob === "function"
    ? import.meta.glob<unknown>("../../../content/.generated/examples.json", {
        import: "default",
      })
    : {};

async function loadExamples(): Promise<ExampleRow[]> {
  const load = Object.values(generated)[0];
  if (!load) return [];
  const raw = await load();
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (r): r is ExampleRow =>
      !!r &&
      typeof r === "object" &&
      typeof (r as ExampleRow).ref === "string" &&
      typeof (r as ExampleRow).code === "string",
  );
}

const CTX: LintContext = {
  profile: "studio",
  unlocked: new Set(),
  allowPreview: true,
  meter: "4/4",
  key: null,
};

const SLICE_MS = 12;
const yieldSlice = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

/** Pure, time-sliced usage scan over authored examples so the UI stays responsive and never stalls the worker. */
export async function computeUsageFromRows(
  rows: readonly ExampleRow[],
  toolbox: readonly ToolEntry[],
): Promise<Map<string, string[]>> {
  const seen = new Map<string, string[]>();
  const out: { ref: string; used: string[] }[] = [];
  let sliceStart = performance.now();
  for (const r of rows) {
    const meter = r.meter ?? "4/4";
    const key = `${meter}\0${r.code}`;
    let used = seen.get(key);
    if (!used) {
      try {
        used = usedOf(lintOak(r.code, { ...CTX, meter }, toolbox));
      } catch {
        used = [];
      }
      seen.set(key, used);
      if (performance.now() - sliceStart >= SLICE_MS) {
        await yieldSlice();
        sliceStart = performance.now();
      }
    }
    out.push({ ref: r.ref, used });
  }
  return usageFrom(out);
}

async function computeUsage(): Promise<Map<string, string[]>> {
  const [rows, content] = await Promise.all([loadExamples(), loadContent()]);
  return computeUsageFromRows(rows, content.toolbox);
}

export function useToolUsage() {
  return useQuery({
    queryKey: ["toolbox", "usage"],
    queryFn: computeUsage,
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: Number.POSITIVE_INFINITY,
    retry: 0,
  });
}
