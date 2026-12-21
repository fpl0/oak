// Rolling-window confusion-pair extraction from stored `drill_trials`.
// Pure and deterministic: normalizes (expected, chosen) pairs bidirectionally across categorical
// drill families so rehab drills and Tutor context can target the exact boundary a learner misses.
import type { FamilyId } from "@oak/content-kit";

export interface ConfusionTrialInput {
  familyId: string;
  category: string;
  level: number;
  credit: number;
  correct: boolean;
  confusion: readonly [string, string] | null;
  params?: Readonly<Record<string, unknown>>;
  response?: {
    answer?: {
      choice?: readonly string[] | null;
      qualities?: readonly string[] | null;
      degrees?: readonly string[] | null;
      rn?: readonly string[] | null;
      text?: readonly string[] | null;
      grouping?: readonly number[] | null;
    } | null;
    skipped?: boolean;
  };
  revealed?: boolean;
  at: string;
}

export interface ConfusionExample {
  expected: string;
  chosen: string;
  level: number;
  at: string;
}

export interface ConfusionPair {
  familyId: FamilyId;
  /** Canonical sorted first category (`a < b`). */
  a: string;
  /** Canonical sorted second category (`a < b`). */
  b: string;
  /** Total wrong substitutions between `a` and `b` in either direction. */
  count: number;
  /** Times `expected = a` and learner chose `b`. */
  aToB: number;
  /** Times `expected = b` and learner chose `a`. */
  bToA: number;
  /** Total non-skipped attempts whose target category was `a` or `b`. */
  totalOnPair: number;
  /** Accuracy across attempts targeting `a` or `b` in [0, 1]. */
  accuracyOnPair: number;
  /** ISO timestamp of the latest confusion instance. */
  lastAt: string;
  /** Up to 3 most recent confusion examples. */
  examples: ConfusionExample[];
}

export interface ExtractConfusionOptions {
  /** Rolling lookback window in days (default: 30). */
  windowDays?: number;
  /** Minimum bidirectional wrong count required to emit a pair (default: 3). */
  minWrong?: number;
  /** Reference clock (default: current time). */
  now?: Date | string;
}

const DAY_MS = 86_400_000;
const BLANK_ANSWERS = new Set(["", "—", "-", "?", "none", "skip"]);

function cleanToken(raw: string | undefined | null): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (BLANK_ANSWERS.has(trimmed)) return null;
  return trimmed;
}

/** Canonical token emitted by graders for degree (`deg.s4` -> `#4`) and meter-prefixed (`5/4:3+2` -> `3+2`) categories. */
function normalizedCategoryAlias(cat: string): string | null {
  if (cat.startsWith("deg.")) return cat.slice(4).replace(/^s/, "#");
  if (cat.includes(":") && /^\d+\/\d+:/.test(cat)) return cat.slice(cat.indexOf(":") + 1);
  return null;
}

/** Extract a normalized `(expected, chosen)` substitution pair, or `null` when missing/blank. */
function pairFromTrial(t: ConfusionTrialInput): [string, string] | null {
  if (t.correct) return null;
  if (t.confusion && t.confusion.length === 2) {
    const exp = cleanToken(t.confusion[0]);
    const got = cleanToken(t.confusion[1]);
    if (exp && got && exp !== got) return [exp, got];
  }
  const ans = t.response?.answer;
  if (!ans) return null;
  const chosen =
    cleanToken(ans.choice?.[0]) ??
    cleanToken(ans.qualities?.[0]) ??
    cleanToken(ans.degrees?.[0]) ??
    cleanToken(ans.rn?.[0]) ??
    cleanToken(ans.text?.[0]) ??
    (ans.grouping && ans.grouping.length > 0 ? ans.grouping.join("+") : null);
  const rawExpected = cleanToken(t.category);
  const alias = rawExpected ? normalizedCategoryAlias(rawExpected) : null;
  const expected = alias && (ans.degrees || ans.choice) ? alias : rawExpected;
  if (expected && chosen && expected !== chosen) return [expected, chosen];
  return null;
}

/**
 * Extracts ranked bidirectional confusion pairs from rolling-window `drill_trials`.
 * Skipped and revealed trials are ignored; missing/blank answers never form confusion pairs.
 */
export function extractConfusionPairs(
  trials: readonly ConfusionTrialInput[],
  opts: ExtractConfusionOptions = {},
): ConfusionPair[] {
  const windowDays = opts.windowDays ?? 30;
  const minWrong = opts.minWrong ?? 3;
  const nowMs = opts.now instanceof Date ? opts.now.getTime() : opts.now ? Date.parse(opts.now) : Date.now();
  const cutoffMs = Number.isFinite(nowMs) ? nowMs - Math.max(1, windowDays) * DAY_MS : 0;

  // Per-family, per-category attempts (for pair accuracy).
  const catStats = new Map<string, { n: number; correct: number }>();
  const bumpCat = (familyId: string, cat: string, ok: boolean) => {
    const key = `${familyId}\0${cat}`;
    const prev = catStats.get(key) ?? { n: 0, correct: 0 };
    catStats.set(key, { n: prev.n + 1, correct: prev.correct + (ok ? 1 : 0) });
  };

  interface Acc {
    familyId: FamilyId;
    a: string;
    b: string;
    aToB: number;
    bToA: number;
    lastAt: string;
    examples: ConfusionExample[];
  }
  const pairs = new Map<string, Acc>();

  for (const t of trials) {
    if (t.response?.skipped === true || t.revealed === true) continue;
    const atMs = Date.parse(t.at);
    if (!Number.isFinite(atMs) || atMs < cutoffMs || (Number.isFinite(nowMs) && atMs > nowMs + DAY_MS))
      continue;

    const targetCat = cleanToken(t.category);
    if (targetCat) {
      bumpCat(t.familyId, targetCat, t.correct);
      const alias = normalizedCategoryAlias(targetCat);
      if (alias && alias !== targetCat) bumpCat(t.familyId, alias, t.correct);
    }

    const sub = pairFromTrial(t);
    if (!sub) continue;
    const [expected, chosen] = sub;
    const [a, b] = expected < chosen ? [expected, chosen] : [chosen, expected];
    const key = `${t.familyId}\0${a}\0${b}`;
    const acc = pairs.get(key) ?? {
      familyId: t.familyId as FamilyId,
      a,
      b,
      aToB: 0,
      bToA: 0,
      lastAt: t.at,
      examples: [],
    };
    if (expected === a) acc.aToB++;
    else acc.bToA++;
    if (t.at > acc.lastAt) acc.lastAt = t.at;
    acc.examples.push({ expected, chosen, level: t.level, at: t.at });
    pairs.set(key, acc);
  }

  const out: ConfusionPair[] = [];
  for (const acc of pairs.values()) {
    const count = acc.aToB + acc.bToA;
    if (count < minWrong) continue;
    const sa = catStats.get(`${acc.familyId}\0${acc.a}`) ?? { n: 0, correct: 0 };
    const sb = catStats.get(`${acc.familyId}\0${acc.b}`) ?? { n: 0, correct: 0 };
    const totalOnPair = sa.n + sb.n;
    const correctOnPair = sa.correct + sb.correct;
    const examples = [...acc.examples].sort((x, y) => (x.at < y.at ? 1 : x.at > y.at ? -1 : 0)).slice(0, 3);
    out.push({
      familyId: acc.familyId,
      a: acc.a,
      b: acc.b,
      count,
      aToB: acc.aToB,
      bToA: acc.bToA,
      totalOnPair,
      accuracyOnPair: totalOnPair > 0 ? Math.round((correctOnPair / totalOnPair) * 1000) / 1000 : 0,
      lastAt: acc.lastAt,
      examples,
    });
  }

  return out.sort(
    (x, y) =>
      y.count - x.count ||
      x.accuracyOnPair - y.accuracyOnPair ||
      (x.familyId < y.familyId ? -1 : x.familyId > y.familyId ? 1 : 0) ||
      (x.a < y.a ? -1 : x.a > y.a ? 1 : 0) ||
      (x.b < y.b ? -1 : x.b > y.b ? 1 : 0),
  );
}
