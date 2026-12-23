// Oak 2.0 W3: the worker's reading of a Studio piece (PLAN §4 S5, S6). `readPiece` evaluates the code in the browser
// grader host in capstone mode and analyses exactly the piece's bars (the same reading a capstone's cover is grown
// from: app/src/capstone/piece.ts). `analysisForSave` is the copy every Studio save attaches to its version
// (`sketch_versions.analysis_json`; the habits mirror reads its key and schemas): it never throws, and a slow or hung
// worker gives `null` after ANALYSIS_SAVE_TIMEOUT_MS, so the save is never held up (W3 Review Focus 5).
import {
  type AnalysisSummary,
  type KeySpec,
  type MeterId,
  type PickupSpec,
  R,
  type Rat,
} from "@oak/content-kit";
import { keyEstimate, type Normalized, normalize, type PieceView } from "@oak/grader";
import { hasPitches, MAX_CAPSTONE_BARS, pieceAnalysis, pieceBars, truncate } from "../capstone/piece.ts";
import { atEditorTempo } from "../lib/meter.ts";
import { MAX_PHRASE, phrasePeriod } from "../lib/phrase-period.ts";
import { pickupStart } from "../lib/pickup.ts";

/** How long a save waits for the analysis before it saves without one. Oak's call. */
export const ANALYSIS_SAVE_TIMEOUT_MS = 3000;

export interface PieceRead {
  /** The piece's first `bars` bars and its code (what `diffDimensions` compares). */
  view: PieceView;
  analysis: AnalysisSummary;
  bars: number;
}

interface ReadOptions {
  meter: MeterId;
  key: KeySpec | null;
  defaultBpm?: number | null;
  /** The bars to read: the `arrange()` total, else the sketch's loop length. */
  bars: number;
  /** A lesson specifies a range. Read two passes to distinguish a short loop from a longer phrase. */
  minimumBars?: number;
  /** A finished performance keeps every bar the learner selected, even if the groove repeats. */
  keepLength?: boolean;
  /** A blank follows a repeating phrase until the learner chooses a length. */
  followPhrase?: boolean;
  pickup?: PickupSpec;
  /** Test seam: override how the grader host is loaded. */
  loadHost?: () => Promise<{
    analyze: Awaited<ReturnType<typeof import("../lib/grader-client.ts").graderHost>>["analyze"];
  }>;
  /**
   * Inside a walkthrough: its prelude (`walkthroughPrelude` in @oak/strudel), so the worker reads code that uses the
   * creator's helpers. Absent: Oak's own realm.
   */
  prelude?: string;
}

const clampBars = (bars: number): number => Math.max(1, Math.min(MAX_CAPSTONE_BARS, Math.floor(bars) || 1));

function probeBars(o: ReadOptions) {
  if (o.followPhrase) return 2 * MAX_PHRASE;
  return clampBars(o.minimumBars === undefined ? o.bars : 2 * o.bars);
}

function lessonSpan(n: Normalized, o: ReadOptions, detected: number) {
  const limit = clampBars(o.bars);
  if (o.minimumBars === undefined) return Math.min(limit, detected);
  const first = Math.max(o.minimumBars, detected);
  if (first >= limit) return limit;
  // The pitches and attacks might repeat while the second pass gets
  // softer or changes colour. Verify a shorter span against both passes.
  return phrasePeriod(n.all, Math.ceil(first), probeBars(o)) ?? limit;
}

function readNormalized(n: Normalized, o: ReadOptions & { code: string }): PieceRead {
  // The piece's own length (its `arrange()` total, else its period), never more than the bars asked for.
  // The last sounded event can be followed by one or more bars of rest.
  const detected = pieceBars(o.code, n.all, probeBars(o));
  const bars = o.followPhrase
    ? (phrasePeriod(n.all, 1) ?? clampBars(o.bars))
    : o.keepLength
      ? clampBars(o.bars)
      : lessonSpan(n, o, detected);
  const t = truncate(n, bars);
  // No key chosen: the estimate of the notes; a piece with no pitched notes has none.
  const key = o.key ?? (hasPitches(t) ? (keyEstimate(t.all)[0]?.key ?? null) : null);
  // An edit can turn the lead-in into a complete opening bar. In that case
  // the new notes must survive every subsequent preview and release.
  const pad = pickupStart(o.meter, o.pickup);
  const pickup = pad && !t.all.some((e) => e.onset[0] / e.onset[1] < pad - 1e-9) ? o.pickup : undefined;
  const analysis = pieceAnalysis(t, { code: o.code, meter: o.meter, key, bars, ...(pickup && { pickup }) });
  // Source order need not match playback. Keep only the first audible
  // entrance per part, including ties. Older saves can omit this field.
  const starts = new Map<string, Rat>();
  for (const e of t.all) {
    if (e.track.startsWith("band.") || e.gain <= 0) continue;
    const first = starts.get(e.track);
    if (!first || R.cmp(e.onset, first) < 0) starts.set(e.track, e.onset);
  }
  analysis.entrances = [...starts].map(([track, onset]) => ({ track, onset }));
  if (pickup && t.cps > 0) analysis.durationSec = Math.round(((bars - pad) / t.cps) * 10) / 10;
  return { view: { n: t, code: o.code }, analysis, bars };
}

/** The analysis of the piece's first bars: `pieceBars` + `truncate` + the key estimate + `pieceAnalysis`. */
export function analysisOfNormalized(n: Normalized, o: ReadOptions & { code: string }): AnalysisSummary {
  return readNormalized(n, o).analysis;
}

/**
 * Evaluates `code` in the browser grader host (capstone mode) and reads it. `null` when it does not evaluate (or
 * the host fails or the read is aborted).
 */
export async function readPiece(
  code: string,
  o: ReadOptions,
  signal?: AbortSignal,
): Promise<PieceRead | null> {
  try {
    // Loaded on first use: the host module pulls in the worker (a Vite `?worker` import).
    const host = o.loadHost
      ? await o.loadHost()
      : await (await import("../lib/grader-client.ts")).graderHost();
    const ev = await host.analyze(
      code,
      {
        mode: "capstone",
        bars: probeBars(o),
        lint: null,
        meter: o.meter,
        ...(o.prelude !== undefined && { prelude: o.prelude }),
      },
      signal,
    );
    if (!ev.ok) return null;
    return readNormalized(normalize(atEditorTempo(ev, o.meter, o.defaultBpm), { meter: o.meter }), {
      ...o,
      code,
    });
  } catch {
    return null;
  }
}

/** `p`'s value, or `null` when it rejects or takes longer than `ms`. Never rejects. */
export function withTimeout<T>(p: Promise<T>, ms: number): Promise<T | null> {
  return new Promise<T | null>((resolve) => {
    const timer = setTimeout(() => resolve(null), ms);
    p.then(
      (v) => {
        clearTimeout(timer);
        resolve(v);
      },
      () => {
        clearTimeout(timer);
        resolve(null);
      },
    );
  });
}

/**
 * The analysis a Studio save attaches to its version. Never throws: `null` when the code does not evaluate, the
 * worker fails, or the read takes longer than ANALYSIS_SAVE_TIMEOUT_MS (the read is then aborted, so a hung worker
 * is replaced instead of holding up the next request).
 */
export async function analysisForSave(code: string, o: ReadOptions): Promise<AnalysisSummary | null> {
  const ac = new AbortController();
  try {
    const read = await withTimeout(readPiece(code, o, ac.signal), ANALYSIS_SAVE_TIMEOUT_MS);
    if (read === null) ac.abort();
    return read?.analysis ?? null;
  } catch {
    ac.abort();
    return null;
  }
}
