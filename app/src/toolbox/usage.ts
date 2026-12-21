// "Lessons that use it" for the tool pages: loads the tiny precomputed `content/.generated/tool-usage.json`
// written by `bun run content:build`, avoiding downloading and linting the 2.6 MB `examples.json` on the client.
// `computeUsageFromRows` stays exported for tests and as a fallback if `tool-usage.json` is absent.
import type { LintContext, ToolEntry } from "@oak/content-kit";
import { lintOak } from "@oak/grader";
import { useQuery } from "@tanstack/react-query";
import { type ExampleRow, usageFrom, usedOf } from "./model.ts";

const precomputed =
  typeof import.meta.glob === "function"
    ? import.meta.glob<unknown>("../../../content/.generated/tool-usage.json", {
        import: "default",
      })
    : {};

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
  const load = Object.values(precomputed)[0];
  if (!load) return new Map();
  const raw = await load();
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return new Map();
  const out = new Map<string, string[]>();
  for (const [id, list] of Object.entries(raw as Record<string, unknown>)) {
    if (Array.isArray(list))
      out.set(
        id,
        list.filter((x): x is string => typeof x === "string"),
      );
  }
  return out;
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
