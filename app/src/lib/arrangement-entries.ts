import type { CodeLine } from "@oak/content-kit";

export interface Entry {
  bars: number;
  /** The entry's pattern, as written, with its offsets into the whole code. */
  expr: string;
  from: number;
  to: number;
}

/**
 * Where a skippable stretch at `i` ends: a string, a template or a comment (so their brackets and commas never
 * count), or `i` itself when there is none.
 */
function skipOpaque(t: string, i: number): number {
  const c = t[i];
  if (c === '"' || c === "'" || c === "`") {
    let j = i + 1;
    while (j < t.length && t[j] !== c) j += t[j] === "\\" ? 2 : 1;
    return j + 1;
  }
  if (c === "/" && t[i + 1] === "*") {
    const end = t.indexOf("*/", i + 2);
    return end < 0 ? t.length : end + 2;
  }
  if (c === "/" && t[i + 1] === "/") {
    const end = t.indexOf("\n", i);
    return end < 0 ? t.length : end;
  }
  return i;
}

/** Leave examples in comments or strings untouched when a grid cell changes. */
export function arrangeOpen(text: string): number {
  const call = /\barrange\s*\(/y;
  for (let i = 0; i < text.length; ) {
    call.lastIndex = i;
    if (text[i] === "a" && call.test(text)) return call.lastIndex - 1;
    i = Math.max(i + 1, skipOpaque(text, i));
  }
  return -1;
}

/** The index of the bracket closing the one at `open`, or -1. */
function closing(t: string, open: number): number {
  let depth = 0;
  let i = open;
  while (i < t.length) {
    const skip = skipOpaque(t, i);
    if (skip !== i) {
      i = skip;
      continue;
    }
    const c = t[i] as string;
    if (c === "(" || c === "[" || c === "{") depth++;
    else if (c === ")" || c === "]" || c === "}") {
      depth--;
      if (depth === 0) return i;
    }
    i++;
  }
  return -1;
}

/** The first top-level comma in `t[from, to)`, or -1. */
function topComma(t: string, from: number, to: number): number {
  let depth = 0;
  let i = from;
  while (i < to) {
    const skip = skipOpaque(t, i);
    if (skip !== i) {
      i = skip;
      continue;
    }
    const c = t[i] as string;
    if (c === "(" || c === "[" || c === "{") depth++;
    else if (c === ")" || c === "]" || c === "}") depth--;
    else if (c === "," && depth === 0) return i;
    i++;
  }
  return -1;
}

/** The entries of a part's first `arrange(…)`, or `null` when it has none or one this reader cannot follow. */
export function entriesOf(line: CodeLine): Entry[] | null {
  const t = line.text;
  const open = arrangeOpen(t);
  if (open < 0) return null;
  const close = closing(t, open);
  if (close < 0) return null;
  const out: Entry[] = [];
  let i = open + 1;
  while (i < close) {
    const c = t[i] as string;
    if (/\s|,/.test(c)) {
      i++;
      continue;
    }
    if (c !== "[") return null;
    const end = closing(t, i);
    if (end < 0 || end > close) return null;
    const comma = topComma(t, i + 1, end);
    if (comma < 0) return null;
    const bars = Number(t.slice(i + 1, comma).trim());
    if (!Number.isSafeInteger(bars) || bars <= 0) return null;
    const raw = t.slice(comma + 1, end);
    const lead = raw.length - raw.trimStart().length;
    const expr = raw.trim();
    if (!expr) return null;
    const from = line.from + comma + 1 + lead;
    out.push({ bars, expr, from, to: from + expr.length });
    i = end + 1;
  }
  return out.length > 0 ? out : null;
}
