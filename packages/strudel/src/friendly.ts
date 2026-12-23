// Friendly evaluation errors (ux §7.11 voice: second person, short, musical words, no blame). Strudel's raw
// messages ("[mini] parse error at line 1: Expected "!", "(", "*", … but "\"" found.", "note(...).s(...).fooBar
// is not a function") are accurate but unreadable for a learner. This maps them to one calm sentence and,
// where the raw error carries no position, finds the place in the code it is about. Pure: tested under Bun.
import type { CodeRange } from "@oak/content-kit";
import { stripComments } from "./comments.ts";

export interface FriendlyError {
  /** One or two short sentences for the learner. */
  message: string;
  /** Where in the code it is about, when that can be found. */
  range: CodeRange | null;
  /** The raw message, prefixes stripped (for a "details" disclosure). */
  detail: string;
}

const PAIRS: readonly (readonly [string, string])[] = [
  ["[", "]"],
  ["<", ">"],
  ["{", "}"],
  ["(", ")"],
];

interface StringLit {
  from: number;
  to: number;
  body: string;
}

/** Double-quoted, single-quoted and backtick string literals (Strudel parses them as mini-notation). Unclosed ones run to EOL. */
export function stringLiterals(source: string): StringLit[] {
  const code = stripComments(source);
  const out: StringLit[] = [];
  let i = 0;
  while (i < code.length) {
    const ch = code[i];
    if (ch === '"' || ch === "`" || ch === "'") {
      const quote = ch;
      const start = i;
      i++;
      while (i < code.length && code[i] !== quote && (quote === "`" || code[i] !== "\n")) {
        if (code[i] === "\\") i++;
        i++;
      }
      const end = Math.min(i + 1, code.length);
      out.push({ from: start, to: end, body: code.slice(start + 1, Math.max(start + 1, i)) });
      i = end;
      continue;
    }
    i++;
  }
  return out;
}

/** The first bracket problem in a mini-notation body: an unclosed opener or a stray closer. */
export function bracketProblem(body: string): { offset: number; text: string } | null {
  const stack: { ch: string; at: number }[] = [];
  for (let i = 0; i < body.length; i++) {
    const ch = body[i] as string;
    const open = PAIRS.find((p) => p[0] === ch);
    if (open) {
      stack.push({ ch, at: i });
      continue;
    }
    const close = PAIRS.find((p) => p[1] === ch);
    if (!close) continue;
    const top = stack.pop();
    if (!top) return { offset: i, text: `There is a "${ch}" with no "${close[0]}" before it.` };
    if (top.ch !== close[0]) {
      const want = PAIRS.find((p) => p[0] === top.ch)?.[1] ?? "";
      return { offset: i, text: `The "${top.ch}" is closed with "${ch}"; it needs "${want}".` };
    }
  }
  const left = stack.pop();
  if (left) {
    const want = PAIRS.find((p) => p[0] === left.ch)?.[1] ?? "";
    return { offset: left.at, text: `A "${left.ch}" is never closed: add a "${want}".` };
  }
  return null;
}

function lineAt(code: string, offset: number): number {
  let line = 1;
  for (let i = 0; i < Math.min(offset, code.length); i++) if (code.charCodeAt(i) === 10) line++;
  return line;
}

/** Drops "Error:", "TypeError:", "pattern string:" … prefixes. */
export function stripPrefixes(raw: string): string {
  let s = raw.trim();
  for (;;) {
    const next = s.replace(/^(?:[A-Z][A-Za-z]*Error|Error|pattern string|evaluation error|oak)\s*:\s*/, "");
    if (next === s) return s;
    s = next;
  }
}

const escapeRe = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function prefixed(line: string, body: string): string {
  return line ? `${line}${body}` : body.charAt(0).toUpperCase() + body.slice(1);
}

function findWord(
  code: string,
  word: string,
  before: RegExp | null,
  after: RegExp | null,
  unique = false,
): CodeRange | null {
  const text = stripComments(code);
  const escaped = escapeRe(word);
  const re = new RegExp(
    `(${before ? `(?:${before.source})` : "\\b"})(${escaped})${after ? `(?:${after.source})` : "\\b"}`,
    "g",
  );
  let last: CodeRange | null = null;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    if (unique && last) return null;
    const at = m.index + (m[1] as string).length;
    last = { from: at, to: at + word.length };
  }
  return last;
}

/** A raw evaluation error (message, and optionally its offset) to a learner-facing sentence and a range. */
export function friendlyEvalError(raw: string, code: string, offset?: number | null): FriendlyError {
  const detail = stripPrefixes(raw);
  const at = (from: number, to = from + 1): CodeRange => ({
    from: Math.max(0, Math.min(from, code.length)),
    to: Math.max(0, Math.min(Math.max(to, from), code.length)),
  });
  const known = typeof offset === "number" && offset >= 0 ? at(offset) : null;

  // Strudel's own parser errors only: "[mini] parse error …". Not any message that mentions mini-notation (Oak's
  // lint says "The mini-notation `,` unlocks in the lesson “Together Now”", which is not a typo).
  if (/\[mini\]|\bparse error\b/i.test(detail)) {
    for (const lit of stringLiterals(code)) {
      const problem = bracketProblem(lit.body);
      if (problem) {
        const pos = lit.from + 1 + problem.offset;
        return {
          message: `Line ${lineAt(code, pos)}: ${problem.text} The pattern in quotes can't be read until then.`,
          range: at(pos),
          detail,
        };
      }
    }
    const found = /but "(.+?)" found/.exec(detail)?.[1];
    const lit = stringLiterals(code).find((l) => found !== undefined && l.body.includes(found)) ?? null;
    const range = known ?? (lit ? at(lit.from, lit.to) : null);
    const line = range ? `Line ${lineAt(code, range.from)}: ` : "";
    return {
      message: prefixed(
        line,
        `a pattern in quotes has a typo the mini-notation can't read${found && found !== '\\"' ? ` (near "${found}")` : ""}. Check its brackets and symbols.`,
      ),
      range,
      detail,
    };
  }

  const scale = /Scale name (.+?) is incomplete\./.exec(detail)?.[1];
  if (scale) {
    // The pinned tonal package reports "C4 bogus" even for a correctly
    // punctuated argument like "C4:bogus". Select only a unique literal.
    const matches = stringLiterals(code).filter((lit) => lit.body.replaceAll(":", " ") === scale);
    const lit = matches.length === 1 ? matches[0] : undefined;
    const range = lit ? at(lit.from + 1, lit.to - 1) : null;
    const line = range ? `Line ${lineAt(code, range.from)}: ` : "";
    return {
      message: `${line}Check the root and scale name. Try .scale("C4:major") or .scale("D4:minor").`,
      range,
      detail,
    };
  }

  if (/can only use scaleTranspose after \.scale/.test(detail)) {
    const range = findWord(code, "scaleTranspose", /\./, /\s*\(/, true);
    const line = range ? `Line ${lineAt(code, range.from)}: ` : "";
    return {
      message: `${line}Add .scale("C4:major") before .scaleTranspose() to move by scale steps. For semitones, use .transpose() instead.`,
      range,
      detail,
    };
  }

  const calledResult = /([A-Za-z_$][\w$]*)\([^)]*\)\s+is not a function/.exec(detail);
  if (calledResult) {
    const name = calledResult[1] as string;
    const range = known ?? findWord(code, name, /(?:\.|\b)/, /\s*\(/);
    const line = range ? `Line ${lineAt(code, range.from)}: ` : "";
    return {
      message: `${line}\`${name}(...)\` can't be followed directly by \`(...)\`. Remove the extra parentheses, or add a \`.\` and a function name between them.`,
      range,
      detail,
    };
  }

  const notFn = /([A-Za-z_$][\w$]*)\s+is not a function/.exec(detail);
  if (notFn) {
    const name = notFn[1] as string;
    const range = known ?? findWord(code, name, /(?:\.|\b)/, /\s*\(/);
    const line = range ? `Line ${lineAt(code, range.from)}: ` : "";
    return {
      message: `${line}\`${name}\` isn't a Strudel function. Check its spelling, or remove it.`,
      range,
      detail,
    };
  }

  const notDefined = /([A-Za-z_$][\w$]*) is not defined/.exec(detail);
  if (notDefined) {
    const name = notDefined[1] as string;
    const range = known ?? findWord(code, name, null, null);
    const line = range ? `Line ${lineAt(code, range.from)}: ` : "";
    if (/^setbpm$/i.test(name)) {
      return {
        message: `${line}Strudel uses \`setcpm(bpm/4)\` for tempo, not \`${name}\`.`,
        range,
        detail,
      };
    }
    const stripped = stripComments(code);
    const isCall =
      range && stripped.slice(range.from, range.from + name.length) === name
        ? /^\s*\(/.test(stripped.slice(range.from + name.length))
        : new RegExp(`\\b${escapeRe(name)}\\s*\\(`).test(stripped);
    if (isCall) {
      return {
        message: `${line}\`${name}\` isn't something Strudel knows. Check the spelling of the function name.`,
        range,
        detail,
      };
    }
    // A part named for a section (`drumsChorus`, `melA`) or used inside `arrange()`: it is a const the learner
    // has not written yet, not a pattern that wants quotes.
    const inArrange = new RegExp(`arrange\\s*\\([^;]*\\b${escapeRe(name)}\\b`).test(stripped);
    if (inArrange || /^[a-z]+[A-Z][A-Za-z0-9]*$/.test(name))
      return {
        message: `${line}\`${name}\` isn't defined yet. Write \`const ${name} = …\` above the line that uses it, or check the spelling against the const you wrote.`,
        range,
        detail,
      };
    return {
      message: `${line}\`${name}\` isn't something Strudel knows. Check the spelling; a pattern goes in quotes, like "${name}".`,
      range,
      detail,
    };
  }

  if (/Unterminated string|Unterminated template/i.test(detail)) {
    const line = known ? `Line ${lineAt(code, known.from)}: ` : "";
    return { message: prefixed(line, "a quote is never closed."), range: known, detail };
  }

  if (/Unexpected (token|character|end of input)|Unexpected/i.test(detail)) {
    const line = known ? `Line ${lineAt(code, known.from)}: ` : "";
    return {
      message: prefixed(line, "the code can't be read here. Check brackets, commas and quotes."),
      range: known,
      detail,
    };
  }

  if (/Cannot read propert(y|ies) of (undefined|null)/i.test(detail)) {
    return {
      message: "Something in this code is empty where a pattern was expected. Check the last change.",
      range: known,
      detail,
    };
  }

  // Unknown: the raw message's first sentence, without the error class.
  const first = (detail.split(/(?<=\.)\s/)[0] ?? detail).slice(0, 200);
  return { message: first.length > 0 ? first : "The code didn't run.", range: known, detail };
}
