// `soundsIn(code)`: the sounds a piece of code names, read from its `s()`, `sound()` and `.bank()`
// string arguments. A coarse, static reading for lesson-level preloading; an editor that is about to
// play preloads exactly what its pattern triggers (preload.ts, `warmPattern`).
import { stripComments } from "./comments.ts";
import type { PreloadSpec } from "./types.ts";

type SoundSpec = PreloadSpec["sounds"][number];

const REST = new Set(["~", "-", "_"]);
/** A mini-notation leaf that can be a sound name, with an optional `:n`. */
const LEAF = /[A-Za-z][A-Za-z0-9_]*(?::\d+)?/g;
const NOTE = /^[a-gA-G][#bsf]*-?\d$/;

// `stripComments` lives in comments.ts (no DOM types), so the unit-song composer stays isomorphic.
export { stripComments };

/** Top-level statements: split at newlines that are outside brackets and strings. */
export function statementsOf(code: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let quote: string | null = null;
  let start = 0;
  for (let i = 0; i < code.length; i++) {
    const ch = code[i] as string;
    if (quote) {
      if (ch === "\\") i++;
      else if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === "`") quote = ch;
    else if (ch === "(" || ch === "[" || ch === "{") depth++;
    else if (ch === ")" || ch === "]" || ch === "}") depth = Math.max(0, depth - 1);
    else if (ch === "\n" && depth === 0) {
      // A line that starts with `.` continues the chain above it.
      const rest = code.slice(i + 1);
      if (/^\s*\./.test(rest)) continue;
      out.push(code.slice(start, i));
      start = i + 1;
    }
  }
  out.push(code.slice(start));
  return out.map((s) => s.trim()).filter((s) => s.length > 0);
}

/** String arguments of every call to one of `callees` in `text` (first argument only). */
export function stringArgsOf(text: string, callees: readonly string[]): string[] {
  const out: string[] = [];
  const re = new RegExp(`(?:^|[^A-Za-z0-9_$])(?:${callees.join("|")})\\s*\\(\\s*(["'\`])`, "g");
  for (const m of text.matchAll(re)) {
    const quote = m[1] as string;
    const from = (m.index ?? 0) + m[0].length;
    let i = from;
    while (i < text.length && text[i] !== quote) i += text[i] === "\\" ? 2 : 1;
    out.push(text.slice(from, i));
  }
  return out;
}

export function leavesOf(mini: string): { s: string; n?: number }[] {
  const out: { s: string; n?: number }[] = [];
  for (const m of mini.matchAll(LEAF)) {
    const [name, n] = m[0].split(":") as [string, string | undefined];
    if (REST.has(name)) continue;
    out.push(n === undefined ? { s: name } : { s: name, n: Number(n) });
  }
  return out;
}

type SoundLeaf = { s: string; n?: number };

/** Split `text` at top-level occurrences of `sep` (outside quotes and brackets). */
function splitTopLevel(text: string, sep: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let quote: string | null = null;
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i] as string;
    if (quote) {
      if (ch === "\\") i++;
      else if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === "`") quote = ch;
    else if (ch === "(" || ch === "[" || ch === "{") depth++;
    else if (ch === ")" || ch === "]" || ch === "}") depth = Math.max(0, depth - 1);
    else if (ch === sep && depth === 0) {
      out.push(text.slice(start, i));
      start = i + 1;
    }
  }
  out.push(text.slice(start));
  return out;
}

/** Find the index of the closer matching the opener at `open` (`(` or `[`), or -1. */
function matchingClose(text: string, open: number, opener: string, closer: string): number {
  let depth = 0;
  let quote: string | null = null;
  for (let i = open; i < text.length; i++) {
    const ch = text[i] as string;
    if (quote) {
      if (ch === "\\") i++;
      else if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === "`") quote = ch;
    else if (ch === opener) depth++;
    else if (ch === closer) {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function unwrapParens(expr: string): string {
  let s = expr.trim();
  while (s.startsWith("(") && matchingClose(s, 0, "(", ")") === s.length - 1) {
    s = s.slice(1, -1).trim();
  }
  return s;
}

function unwrapArrangeItem(item: string): string {
  const s = item.trim();
  if (s.startsWith("[") && matchingClose(s, 0, "[", "]") === s.length - 1) {
    const parts = splitTopLevel(s.slice(1, -1), ",");
    if (parts.length >= 2) return parts.slice(1).join(",").trim();
  }
  return s;
}

/** First top-level `stack(...)` or `arrange(...)` call in `expr`, outside strings and brackets. */
function findCombinator(
  expr: string,
): { kind: "stack" | "arrange"; start: number; open: number; close: number } | null {
  let depth = 0;
  let quote: string | null = null;
  for (let i = 0; i < expr.length; i++) {
    const ch = expr[i] as string;
    if (quote) {
      if (ch === "\\") i++;
      else if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === "`") {
      quote = ch;
      continue;
    }
    if (ch === "(" || ch === "[" || ch === "{") {
      depth++;
      continue;
    }
    if (ch === ")" || ch === "]" || ch === "}") {
      depth = Math.max(0, depth - 1);
      continue;
    }
    if (depth !== 0) continue;
    const prev = i > 0 ? (expr[i - 1] as string) : "";
    if (prev && /[A-Za-z0-9_$.]/.test(prev)) continue;
    const m = /^(stack|arrange)\s*\(/.exec(expr.slice(i));
    if (!m) continue;
    const open = i + m[0].length - 1;
    const close = matchingClose(expr, open, "(", ")");
    if (close !== -1) return { kind: m[1] as "stack" | "arrange", start: i, open, close };
  }
  return null;
}

const banksOf = (text: string): string[] =>
  stringArgsOf(text, ["bank"]).flatMap((b) => leavesOf(b).map((l) => l.s));

const notesOf = (text: string): string[] =>
  stringArgsOf(text, ["note"]).flatMap((t) => t.split(/[^A-Za-z0-9#-]+/).filter((n) => NOTE.test(n)));

const soundLeavesOf = (text: string): SoundLeaf[] => stringArgsOf(text, ["s", "sound"]).flatMap(leavesOf);

interface ChainContext {
  banks: string[];
  notes: string[];
  sounds: SoundLeaf[];
}

export function soundsIn(code: string): PreloadSpec {
  const sounds: SoundSpec[] = [];
  const seen = new Set<string>();
  const emit = (leaves: readonly SoundLeaf[], banks: readonly string[], notes: readonly string[]): void => {
    const uniqueNotes = notes.length > 0 ? [...new Set(notes)] : [];
    for (const leaf of leaves) {
      for (const bank of banks.length > 0 ? banks : [undefined]) {
        const spec: SoundSpec = { s: leaf.s };
        if (bank !== undefined) spec.bank = bank;
        if (leaf.n !== undefined) spec.n = leaf.n;
        if (uniqueNotes.length > 0) spec.notes = uniqueNotes;
        const key = JSON.stringify([spec.bank, spec.s, spec.n, spec.notes]);
        if (seen.has(key)) continue;
        seen.add(key);
        sounds.push(spec);
      }
    }
  };
  const collect = (expr: string, inherited: ChainContext): void => {
    const trimmed = unwrapParens(expr);
    if (!trimmed) return;
    const hit = findCombinator(trimmed);
    if (hit) {
      const outer = `${trimmed.slice(0, hit.start)} ${trimmed.slice(hit.close + 1)}`;
      const outerBanks = banksOf(outer);
      const outerNotes = notesOf(outer);
      const outerSounds = soundLeavesOf(outer);
      const next: ChainContext = {
        banks: outerBanks.length > 0 ? outerBanks : inherited.banks,
        notes: outerNotes.length > 0 ? [...new Set([...inherited.notes, ...outerNotes])] : inherited.notes,
        sounds: outerSounds.length > 0 ? outerSounds : inherited.sounds,
      };
      const rawArgs = splitTopLevel(trimmed.slice(hit.open + 1, hit.close), ",")
        .map((a) => a.trim())
        .filter((a) => a.length > 0);
      const branches = hit.kind === "arrange" ? rawArgs.map(unwrapArrangeItem) : rawArgs;
      if (branches.length === 0) {
        emit(next.sounds, next.banks, next.notes);
        return;
      }
      for (const branch of branches) collect(branch, next);
      return;
    }
    const localBanks = banksOf(trimmed);
    const localNotes = notesOf(trimmed);
    const localSounds = soundLeavesOf(trimmed);
    const banks = localBanks.length > 0 ? localBanks : inherited.banks;
    const notes =
      localNotes.length > 0 || inherited.notes.length > 0 ? [...localNotes, ...inherited.notes] : [];
    const leaves = localSounds.length > 0 ? localSounds : inherited.sounds;
    emit(leaves, banks, notes);
  };
  const empty: ChainContext = { banks: [], notes: [], sounds: [] };
  for (const statement of statementsOf(stripComments(code))) {
    for (const part of splitTopLevel(statement, ";")) {
      collect(part, empty);
    }
  }
  return { sounds };
}
