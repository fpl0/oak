// The music behind a cover: a released version's code, analysed once in the browser grader host (capstone mode,
// the first pass of the piece). A cover must never run code waiting for review, even if it would pass lint.
// Such versions use the seed alone, without claiming a key or bar count.
import type { FlavourId, MeterId, SketchVersion } from "@oak/api";
import { normalize } from "@oak/grader";
import { useQuery } from "@tanstack/react-query";
import { statedBars } from "../capstone/export.ts";
import { MAX_CAPSTONE_BARS, pieceAnalysis, pieceBars, truncate } from "../capstone/piece.ts";
import { graderHost } from "../lib/grader-client.ts";
import { atEditorTempo } from "../lib/meter.ts";
import { apiQuery } from "../lib/queries.ts";
import type { CoverInput } from "./cover.ts";

export type CoverMusic = Omit<CoverInput, "title" | "seed" | "albumTitle">;

const PROBE_BARS = 16;
const LONG_CYCLE_FN = /\b(?:slow|arrange|cat|seq|every|iter|chunk|firstOf|lastOf)\s*\(/;

function canProbeShort(code: string): boolean {
  if (LONG_CYCLE_FN.test(code)) return false;
  for (const m of code.matchAll(/<([^>]*)>/g)) {
    const items = (m[1] as string).trim().split(/\s+(?![^[]*\])/);
    if (items.length > PROBE_BARS / 2) return false;
  }
  return true;
}

/** How many bars to ask the grader for when growing a cover: exact when known, else a fast 16-bar probe when safe. */
export function coverQueryBars(code: string, savedBars?: number | null): { bars: number; exact: boolean } {
  const stated = statedBars(code);
  if (stated !== null && stated > 0) return { bars: Math.min(MAX_CAPSTONE_BARS, stated), exact: true };
  if (savedBars && Number.isInteger(savedBars) && savedBars > 0 && savedBars <= MAX_CAPSTONE_BARS)
    return { bars: savedBars, exact: true };
  if (canProbeShort(code)) return { bars: PROBE_BARS, exact: false };
  return { bars: MAX_CAPSTONE_BARS, exact: true };
}

function checkAborted(signal?: AbortSignal): void {
  if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
}

export async function musicOf(
  v: Pick<SketchVersion, "code" | "meter" | "key" | "flags"> &
    Partial<Pick<SketchVersion, "analysis" | "bpm">>,
  flavour: FlavourId | null,
  signal?: AbortSignal,
  prelude?: string,
): Promise<CoverMusic | null> {
  if (v.flags.reviewBeforeRun) return null;
  checkAborted(signal);
  const meter: MeterId = v.meter ?? "4/4";
  const host = await graderHost();
  checkAborted(signal);
  const plan = coverQueryBars(v.code, v.analysis?.bars);
  // The host replaces a worker that failed to start. Try that replacement
  // once before caching a seed-only cover. Never retry a score that ran.
  let retried = false;
  const analyze = async (bars: number) => {
    const opts = {
      mode: "capstone" as const,
      bars,
      lint: null,
      meter,
      ...(prelude === undefined ? {} : { prelude }),
    };
    let result = await host.analyze(v.code, opts, signal);
    checkAborted(signal);
    if (!retried && !result.ok && result.error.duringStartup) {
      retried = true;
      result = await host.analyze(v.code, opts, signal);
      checkAborted(signal);
    }
    return result;
  };
  let ev = await analyze(plan.bars);
  if (!ev.ok) return null;
  let full = normalize(atEditorTempo(ev, meter, v.bpm ?? v.analysis?.bpm), { meter });
  const saved = v.analysis?.bars;
  let bars =
    saved && Number.isInteger(saved) && saved > 0 && saved <= MAX_CAPSTONE_BARS && !statedBars(v.code)
      ? saved
      : pieceBars(v.code, full.all, plan.bars);
  // If a short probe didn't repeat inside half its window, widen to the full capstone cap so no long loop is clipped.
  if (!plan.exact && bars > PROBE_BARS / 2) {
    ev = await analyze(MAX_CAPSTONE_BARS);
    if (!ev.ok) return null;
    full = normalize(atEditorTempo(ev, meter, v.bpm ?? v.analysis?.bpm), { meter });
    bars = pieceBars(v.code, full.all, ev.bars);
  }
  const n = truncate(full, bars);
  // An early save can precede the live key reading. Let the same analysis
  // as the release read .scale() before trying a major/minor estimate.
  const analysis = pieceAnalysis(n, {
    code: v.code,
    meter,
    key: v.key,
    bars,
    ...(v.analysis?.pickup ? { pickup: v.analysis.pickup } : {}),
  });
  return {
    events: n.all,
    bars,
    key: analysis.key[0]?.key ?? null,
    bpm: n.bpm,
    flavour,
    slots: analysis.slots,
  };
}

const COVER_CACHE_PREFIX = "oak.cover.v1:";
const COVER_CACHE_MAX_BYTES = 48_000;

function readCoverCache(key: string): CoverMusic | null {
  try {
    if (typeof sessionStorage === "undefined") return null;
    const raw = sessionStorage.getItem(COVER_CACHE_PREFIX + key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CoverMusic | null;
    if (parsed && Array.isArray(parsed.events) && typeof parsed.bars === "number") return parsed;
  } catch {
    // Storage unavailable or corrupted: recompute.
  }
  return null;
}

function writeCoverCache(key: string, music: CoverMusic | null): void {
  if (!music) return;
  try {
    if (typeof sessionStorage === "undefined") return;
    const raw = JSON.stringify(music);
    if (raw.length > COVER_CACHE_MAX_BYTES) return;
    sessionStorage.setItem(COVER_CACHE_PREFIX + key, raw);
  } catch {
    // Storage quota or private mode: ignore.
  }
}

/** The cover music of one version of a sketch (`null` while loading or when the code does not evaluate). */
export function useCoverMusic(
  ref: { sketchId: string; sketchVersion: number } | null,
  flavour: FlavourId | null,
  prelude?: string,
) {
  const sketch = useQuery({
    ...apiQuery("sketches.get", { params: { id: ref?.sketchId ?? "none" } }),
    enabled: ref !== null,
    staleTime: 60_000,
  });
  const version = ref ? sketch.data?.versions.find((x) => x.version === ref.sketchVersion) : undefined;
  const cacheKey =
    ref && version && !version.flags.reviewBeforeRun
      ? `${ref.sketchId}:${ref.sketchVersion}:${flavour ?? ""}`
      : null;
  // An import may reuse the same version ID as a once-trusted local release.
  const music = useQuery({
    queryKey: [
      "cover-music",
      ref?.sketchId,
      ref?.sketchVersion,
      flavour,
      version?.flags.reviewBeforeRun,
      ...(prelude === undefined ? [] : [prelude]),
    ] as const,
    queryFn: async ({ signal }) => {
      if (cacheKey) {
        const hit = readCoverCache(cacheKey);
        if (hit) return hit;
      }
      const computed = await musicOf(version as SketchVersion, flavour, signal, prelude);
      if (cacheKey && computed) writeCoverCache(cacheKey, computed);
      return computed;
    },
    enabled: version !== undefined,
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: 30 * 60_000,
    retry: 0,
  });
  // Pending while the sketch or the analysis is on its way; a cover then shows its wood without rings.
  const pending =
    ref !== null && !sketch.isError && (sketch.isPending || (version !== undefined && music.isPending));
  return { music: music.data ?? null, pending, version: version ?? null, sketch };
}
