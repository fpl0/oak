// AST utilities over acorn (ecma2022, the parser options of @strudel/transpiler, so the lint sees exactly
// what the transpiler will rewrite): a generic walker, call chains, labels, top-level consts, string
// arguments by callee, mini-notation literals, and the per-track `arrange()` sections of contracts §6.3.
//
// Pure and synchronous; no Strudel import (the mini-notation reader lives in ./mini.ts).
import { parse } from "acorn";
import { sectionName } from "../song/section-name.ts";
import type { SectionInfo } from "../types.ts";

export interface AstNode {
  type: string;
  start: number;
  end: number;
  [key: string]: unknown;
}

export interface ParseError {
  message: string;
  pos: number;
  line: number;
  column: number;
}

export type ParseResult = { ok: true; ast: AstNode } | { ok: false; error: ParseError };

/** Parses a Strudel program the way the transpiler does. Never throws. */
export function parseProgram(code: string): ParseResult {
  try {
    const ast = parse(code, {
      ecmaVersion: 2022,
      allowAwaitOutsideFunction: true,
      locations: true,
    }) as unknown as AstNode;
    return { ok: true, ast };
  } catch (e) {
    const err = e as { message?: string; pos?: number; loc?: { line: number; column: number } };
    const pos = typeof err.pos === "number" ? err.pos : 0;
    const where = lineCol(code, pos);
    // acorn appends " (line:col)" to its messages; the diagnostic carries the line itself.
    const message = String(err.message ?? e).replace(/\s*\(\d+:\d+\)$/, "");
    return { ok: false, error: { message, pos, line: err.loc?.line ?? where.line, column: where.column } };
  }
}

/** 1-based line and 0-based column of an offset. */
export function lineCol(code: string, pos: number): { line: number; column: number } {
  let line = 1;
  let last = -1;
  const end = Math.min(pos, code.length);
  for (let i = 0; i < end; i++) {
    if (code.charCodeAt(i) === 10) {
      line++;
      last = i;
    }
  }
  return { line, column: pos - last - 1 };
}

const SKIP_KEYS = new Set(["type", "start", "end", "loc", "range", "raw"]);

export function isNode(value: unknown): value is AstNode {
  return (
    typeof value === "object" && value !== null && typeof (value as { type?: unknown }).type === "string"
  );
}

/** Depth-first walk; `visit` sees each node with its ancestors (nearest last). Return `false` to skip children. */
export function walk(
  root: AstNode,
  visit: (node: AstNode, ancestors: readonly AstNode[]) => boolean | undefined,
): void {
  const ancestors: AstNode[] = [];
  const go = (node: AstNode) => {
    if (visit(node, ancestors) === false) return;
    ancestors.push(node);
    for (const key of Object.keys(node)) {
      if (SKIP_KEYS.has(key)) continue;
      const child = node[key];
      if (Array.isArray(child)) {
        for (const c of child) if (isNode(c)) go(c);
      } else if (isNode(child)) go(child);
    }
    ancestors.pop();
  };
  go(root);
}

export const child = (node: AstNode, key: string): AstNode | null => {
  const c = node[key];
  return isNode(c) ? c : null;
};
export const children = (node: AstNode, key: string): AstNode[] => {
  const c = node[key];
  return Array.isArray(c) ? c.filter(isNode) : [];
};
export const nameOf = (node: AstNode | null): string | null =>
  node && node.type === "Identifier" ? (node.name as string) : null;

/**
 * The name a member access reaches: `a.voicing` → "voicing", and a computed key the lint can read in full
 * (`a["voicing"]`, `` a[`voicing`] ``, `a["voi" + "cing"]`) → the same name, so `x["voicing"]()` is checked
 * against the toolbox exactly like `x.voicing()`. `null` for a key only known at run time (`a[k]`, `a[f()]`).
 */
export function memberName(member: AstNode): string | null {
  const prop = child(member, "property");
  if (!member.computed) return nameOf(prop);
  return staticString(prop);
}

/** The value of a string expression made only of literals and `+` (no variables, no calls). */
export function staticString(node: AstNode | null): string | null {
  if (!node) return null;
  const lit = stringLit(node);
  if (lit) return lit.value;
  if (node.type === "BinaryExpression" && node.operator === "+") {
    const l = staticString(child(node, "left"));
    const r = staticString(child(node, "right"));
    if (l !== null && r !== null) return l + r;
    // `"voi" + 1` is still static text.
    const ln = l ?? literalText(child(node, "left"));
    const rn = r ?? literalText(child(node, "right"));
    return (l !== null || r !== null) && ln !== null && rn !== null ? ln + rn : null;
  }
  if (node.type === "ParenthesizedExpression") return staticString(child(node, "expression"));
  return null;
}
function literalText(node: AstNode | null): string | null {
  if (node?.type === "Literal" && (typeof node.value === "number" || typeof node.value === "boolean"))
    return String(node.value);
  return null;
}

/** A computed member access whose key is not a number and cannot be read statically (`a[k]`, `a[f()]`). */
export function isDynamicMember(member: AstNode): boolean {
  if (member.type !== "MemberExpression" || !member.computed) return false;
  const prop = child(member, "property");
  if (prop?.type === "Literal" && typeof prop.value === "number") return false;
  return staticString(prop) === null;
}

/** A string literal and how it was quoted. Template literals without `${}` count as backtick strings. */
export interface StringLit {
  node: AstNode;
  value: string;
  quote: '"' | "'" | "`";
  /** Offset of the first character of the content. */
  contentStart: number;
}

export function stringLit(node: AstNode | null): StringLit | null {
  if (!node) return null;
  if (node.type === "Literal" && typeof node.value === "string") {
    const raw = String(node.raw ?? "");
    const quote = raw.startsWith("'") ? "'" : '"';
    return { node, value: node.value, quote, contentStart: node.start + 1 };
  }
  if (node.type === "TemplateLiteral" && children(node, "expressions").length === 0) {
    const q = children(node, "quasis")[0];
    const cooked = (q?.value as { cooked?: string; raw: string } | undefined) ?? { raw: "" };
    return { node, value: cooked.cooked ?? cooked.raw, quote: "`", contentStart: node.start + 1 };
  }
  return null;
}

/** Mini-notation is every double-quoted and backtick string (the transpiler's rule). */
export const isMiniLiteral = (s: StringLit): boolean => s.quote !== "'";

/** A constant numeric expression (`92/4`, `1/3`, `-1`, `2 * 4`), or null. */
export function numericValue(node: AstNode | null): number | null {
  if (!node) return null;
  switch (node.type) {
    case "Literal":
      return typeof node.value === "number" ? node.value : null;
    case "UnaryExpression": {
      const v = numericValue(child(node, "argument"));
      if (v === null) return null;
      return node.operator === "-" ? -v : node.operator === "+" ? v : null;
    }
    case "BinaryExpression": {
      const a = numericValue(child(node, "left"));
      const b = numericValue(child(node, "right"));
      if (a === null || b === null) return null;
      switch (node.operator) {
        case "+":
          return a + b;
        case "-":
          return a - b;
        case "*":
          return a * b;
        case "/":
          return b === 0 ? null : a / b;
        default:
          return null;
      }
    }
    case "ParenthesizedExpression":
      return numericValue(child(node, "expression"));
    default:
      return null;
  }
}

// --- call chains ---------------------------------------------------------------------------------

export interface ChainLink {
  /** Method or function name. */
  name: string;
  call: AstNode;
  args: AstNode[];
  /** The identifier node of the name (for ranges). */
  nameNode: AstNode;
}

/**
 * A call chain in application order: `note("c4").s("piano").room(.2)` → root `note(…)`, then `s`, `room`.
 * `rootCall` is the first link when the chain starts with a call to a plain identifier; otherwise `base`
 * holds the expression the methods are applied to (an identifier like `melVerse`, a literal string, …).
 */
export interface Chain {
  node: AstNode;
  base: AstNode | null;
  links: ChainLink[];
  /** True when links[0] is a call to a bare function (`note(…)`), false when it is a method on `base`. */
  rootIsCall: boolean;
}

export function chainOf(expr: AstNode): Chain {
  const links: ChainLink[] = [];
  let cur: AstNode | null = expr;
  let base: AstNode | null = null;
  let rootIsCall = false;
  while (cur) {
    if (cur.type === "ChainExpression") {
      cur = child(cur, "expression");
      continue;
    }
    if (cur.type === "CallExpression") {
      const callee = child(cur, "callee");
      const args = children(cur, "arguments");
      if (callee?.type === "Identifier") {
        links.push({ name: callee.name as string, call: cur, args, nameNode: callee });
        rootIsCall = true;
        cur = null;
        break;
      }
      if (callee?.type === "MemberExpression") {
        const name = memberName(callee);
        const prop = child(callee, "property");
        if (name !== null && prop !== null) {
          links.push({ name, call: cur, args, nameNode: prop });
          cur = child(callee, "object");
          continue;
        }
      }
      base = cur;
      cur = null;
      break;
    }
    base = cur;
    cur = null;
  }
  links.reverse();
  return { node: expr, base, links, rootIsCall };
}

/** Every call in the program: its name (identifier callee or member property), node and arguments. */
export interface CallSite {
  name: string;
  call: AstNode;
  args: AstNode[];
  nameNode: AstNode;
  /** `obj.name(…)` rather than `name(…)`. */
  isMethod: boolean;
  /** For a method call: the object, when it is a plain identifier (`Math` in `Math.round`). */
  objectName: string | null;
}

export function callSites(ast: AstNode): CallSite[] {
  const out: CallSite[] = [];
  walk(ast, (n) => {
    if (n.type !== "CallExpression") return;
    const callee = child(n, "callee");
    const args = children(n, "arguments");
    if (callee?.type === "Identifier") {
      out.push({
        name: callee.name as string,
        call: n,
        args,
        nameNode: callee,
        isMethod: false,
        objectName: null,
      });
    } else if (callee?.type === "MemberExpression") {
      const prop = child(callee, "property");
      const name = memberName(callee);
      if (name !== null && prop !== null) {
        out.push({
          name,
          call: n,
          args,
          nameNode: prop,
          isMethod: true,
          objectName: nameOf(child(callee, "object")),
        });
      }
    }
    return undefined;
  });
  return out;
}

/** Every string literal with the call it is a direct argument of (if any). */
export interface StringArg extends StringLit {
  /** Name of the call this literal is a direct argument of. */
  callee: string | null;
  argIndex: number;
  call: AstNode | null;
}

export function stringArgs(ast: AstNode): StringArg[] {
  const out: StringArg[] = [];
  walk(ast, (n, ancestors) => {
    const lit = stringLit(n);
    if (!lit) return undefined;
    const parent = ancestors[ancestors.length - 1] ?? null;
    let callee: string | null = null;
    let argIndex = -1;
    let call: AstNode | null = null;
    if (parent?.type === "CallExpression") {
      const args = children(parent, "arguments");
      argIndex = args.indexOf(n);
      if (argIndex >= 0) {
        const c = child(parent, "callee");
        callee =
          c?.type === "Identifier"
            ? (c.name as string)
            : c?.type === "MemberExpression" && !c.computed
              ? nameOf(child(c, "property"))
              : null;
        call = parent;
      }
    }
    out.push({ ...lit, callee, argIndex, call });
    return false;
  });
  return out;
}

// --- program structure ---------------------------------------------------------------------------

export interface LabelInfo {
  label: string;
  node: AstNode;
  /** The labelled expression (null when the body is not an expression statement). */
  expr: AstNode | null;
  labelStart: number;
  labelEnd: number;
}

export interface ConstInfo {
  name: string;
  node: AstNode;
  init: AstNode | null;
  kind: "const" | "let" | "var";
}

export interface ProgramInfo {
  labels: LabelInfo[];
  consts: ConstInfo[];
  /** Top-level expression statements that are not labelled (`setcpm(…)`, a bare pattern). */
  expressions: AstNode[];
  body: AstNode[];
}

export function programInfo(ast: AstNode): ProgramInfo {
  const info: ProgramInfo = { labels: [], consts: [], expressions: [], body: children(ast, "body") };
  for (const stmt of info.body) {
    if (stmt.type === "LabeledStatement") {
      const id = child(stmt, "label");
      const body = child(stmt, "body");
      info.labels.push({
        label: nameOf(id) ?? "",
        node: stmt,
        expr: body?.type === "ExpressionStatement" ? child(body, "expression") : null,
        labelStart: id?.start ?? stmt.start,
        labelEnd: id?.end ?? stmt.start,
      });
    } else if (stmt.type === "VariableDeclaration") {
      for (const d of children(stmt, "declarations")) {
        const name = nameOf(child(d, "id"));
        if (name)
          info.consts.push({ name, node: d, init: child(d, "init"), kind: stmt.kind as ConstInfo["kind"] });
      }
    } else if (stmt.type === "ExpressionStatement") {
      const e = child(stmt, "expression");
      if (e) info.expressions.push(e);
    }
  }
  return info;
}

/** Names bound anywhere in the program (consts, function and arrow parameters): callees that are not Strudel's. */
export function declaredNames(ast: AstNode): Set<string> {
  const names = new Set<string>();
  const collect = (p: AstNode | null) => {
    if (!p) return;
    switch (p.type) {
      case "Identifier":
        names.add(p.name as string);
        break;
      case "ObjectPattern":
        for (const prop of children(p, "properties"))
          collect(child(prop, prop.type === "RestElement" ? "argument" : "value"));
        break;
      case "ArrayPattern":
        for (const el of children(p, "elements")) collect(el);
        break;
      case "RestElement":
        collect(child(p, "argument"));
        break;
      case "AssignmentPattern":
        collect(child(p, "left"));
        break;
    }
  };
  walk(ast, (n) => {
    if (n.type === "VariableDeclarator") collect(child(n, "id"));
    if (
      n.type === "FunctionDeclaration" ||
      n.type === "FunctionExpression" ||
      n.type === "ArrowFunctionExpression"
    ) {
      if (n.type === "FunctionDeclaration") collect(child(n, "id"));
      for (const p of children(n, "params")) collect(p);
    }
    if (n.type === "CatchClause") collect(child(n, "param"));
    return undefined;
  });
  return names;
}

// --- sections: one arrange() per labelled track (contracts §6.3) -------------------------------------

export interface ArrangedTrack {
  track: string;
  arrange: AstNode;
  sections: {
    name: string | null;
    /**
     * The const a call or chain wraps (`chord(A)`, `note(melB).fast(2)`): names the section only where no track
     * names it outright, and never makes two tracks disagree (Wave 7 integration).
     */
    wrapped: string | null;
    bars: number | null;
    node: AstNode;
    pattern: AstNode | null;
  }[];
  /** A method after `arrange()` that changes the length of every bar (`.fast(2)`, `.slow(2)`), as written. */
  timeScale?: string;
}

/** Methods that stretch or squeeze time: after `arrange()` they make every section's bar count wrong. */
const TIME_SCALE_METHODS = new Set(["fast", "slow", "hurry", "density", "sparsity"]);

// A direct use of a shared score can voice the chords, play the roots, or apply audio effects.
// Reject methods that reorder, shift, or combine patterns so sections no longer match.
const SECTION_ALTERING_METHODS = new Set([
  "rev",
  "iter",
  "chunk",
  "ply",
  "cat",
  "seq",
  "arrange",
  "stack",
  "early",
]);

function arrangementChain(bindings: ReadonlyMap<string, ConstInfo>, expr: AstNode): ChainLink[] | null {
  const track = chainOf(expr);
  if (track.rootIsCall) return track.links[0]?.name === "arrange" ? track.links : null;
  const name = nameOf(track.base);
  if (!name) return null;
  const declared = bindings.get(name);
  if (!declared?.init || declared.kind !== "const" || declared.node.end > expr.start) return null;
  const score = chainOf(declared.init);
  if (!score.rootIsCall || score.links[0]?.name !== "arrange") return null;
  const links = [...score.links, ...track.links];
  if (links.slice(1).some((link) => SECTION_ALTERING_METHODS.has(link.name))) return null;
  return links;
}

// Only static, whole-track mutes. Event analysis handles the actual dynamics.
// Strudel replaces a previous gain setter, and rootNotes builds fresh note events.
function mutedArrangement(links: ChainLink[]) {
  const zero = new Set<string>();
  for (const { name, args } of links) {
    if (name === "q") return true;
    if (name === "rootNotes") zero.clear();
    const arg = args[0] ?? null;
    const text = staticString(arg)?.trim();
    if (name === "struct" && text && /^[~0\s]+$/.test(text)) return true;
    if (name !== "gain" && name !== "postgain" && name !== "velocity") continue;
    if (numericValue(arg) === 0 || (text && Number(text) === 0)) zero.add(name);
    else zero.delete(name);
  }
  return zero.size > 0;
}

/** A labelled track may start from its own arrange() or the same top-level score as another track. */
export function arrangedTracks(info: ProgramInfo): ArrangedTrack[] {
  const out: ArrangedTrack[] = [];
  const labels = info.labels.filter((l) => !l.label.startsWith("_") && !l.label.endsWith("_"));
  const last = new Map(labels.map((l) => [l.label, l]));
  const bindings = new Map(info.consts.map((c) => [c.name, c]));
  const solo = (l: LabelInfo) => l.label.length > 1 && l.label.startsWith("S");
  const hasSolo = labels.some(solo);
  for (const l of labels) {
    if (!l.expr || (hasSolo && !solo(l))) continue;
    // As in the player, a repeated label replaces its previous part. Dollar labels get unique IDs.
    if (!l.label.includes("$") && last.get(l.label) !== l) continue;
    const links = arrangementChain(bindings, l.expr);
    const first = links?.[0];
    if (!links || !first || mutedArrangement(links)) continue;
    const scale = links.slice(1).find((x) => {
      if (!TIME_SCALE_METHODS.has(x.name)) return false;
      const k = numericValue(x.args[0] ?? null);
      return k !== 1;
    });
    out.push({
      track: l.label,
      arrange: first.call,
      ...(scale
        ? {
            timeScale: `.${scale.name}(${numericValue(scale.args[0] ?? null) ?? (staticString(scale.args[0] ?? null) !== null ? `"${staticString(scale.args[0] ?? null)}"` : "…")})`,
          }
        : {}),
      sections: first.args.map((a) => {
        if (a.type !== "ArrayExpression")
          return { name: null, wrapped: null, bars: null, node: a, pattern: null };
        const [bars, pat] = children(a, "elements");
        return {
          name: pat ? nameOf(pat) : null,
          wrapped: pat && pat.type !== "Identifier" ? sectionIdent(pat) : null,
          bars: numericValue(bars ?? null),
          node: a,
          pattern: pat ?? null,
        };
      }),
    });
  }
  return out;
}

/**
 * The const a section plays: `melA` itself, or the one const a call or a chain wraps (`chord(A)`, `note(melB)`,
 * `chord(A3).voicing()`), so a form written `arrange([8, chord(A)], …, [8, chord(A3)])` reads A A B A
 * (build-author-J4b: it read four resting sections).
 */
function sectionIdent(node: AstNode | null): string | null {
  if (!node) return null;
  if (node.type === "Identifier") return node.name as string;
  if (node.type !== "CallExpression") return null;
  const callee = child(node, "callee");
  if (callee?.type === "MemberExpression") return sectionIdent(child(callee, "object"));
  const args = children(node, "arguments");
  return callee?.type === "Identifier" && args.length === 1 ? sectionIdent(args[0] ?? null) : null;
}

export { sectionName };

export type SectionsResult =
  | { sections: SectionInfo[]; totalBars: number }
  | {
      inconsistent: { track: string; detail: string };
      /**
       * The tracks agree on every section's bars and disagree only on a name (`melVerse` reused in the chorus):
       * the piece's length is still known (wave 5 gate). Absent for every other inconsistency.
       */
      arrangedBars?: number;
      /** Equal track lengths with independent section boundaries. Enough for audio export,
       * never used to infer a common form or to award a duration grade. */
      performanceBars?: number;
    }
  | null;

/** The piece's length from `arrange()`: the section total, or the agreed bar total when only a name differs. */
export function arrangedTotal(result: SectionsResult): number | null {
  if (result === null) return null;
  if ("totalBars" in result) return result.totalBars;
  return result.arrangedBars ?? null;
}

// A chord chart can give an explicit form letter while the melody names a riff.
// In chord(A3) alongside note(hookEnd), A3 is the section and hookEnd is its tune.
// Never infer a return from a riff name alone, or resolve competing form letters.
function wrappedSection(tracks: ArrangedTrack[], index: number) {
  const names = tracks.flatMap((track) => {
    const slot = track.sections[index];
    if (!slot?.wrapped || !slot.pattern) return [];
    const name = sectionName(slot.wrapped);
    if (!name) return [];
    const chain = chainOf(slot.pattern);
    const root = chain.rootIsCall ? chain.links[0] : null;
    const call = root && nameOf(root.args[0] ?? null) === slot.wrapped ? root.name : null;
    return [
      {
        name,
        chart: call === "chord" && /^[A-Z]\d*$/.test(slot.wrapped),
        riff: (call === "note" || call === "n") && name.label.length > 1,
      },
    ];
  });
  const candidates = names.some((n) => n.chart) ? names.filter((n) => !n.riff) : names;
  const first = candidates[0];
  if (!first || !candidates.every((n) => n.name.label === first.name.label)) return null;
  return candidates.find((n) => /\d$/.test(n.name.tag))?.name ?? first.name;
}

export function sectionsFromProgram(info: ProgramInfo): SectionsResult {
  const tracks = arrangedTracks(info);
  if (tracks.length === 0) return null;
  for (const t of tracks) {
    if (t.timeScale)
      return {
        inconsistent: {
          track: t.track,
          detail: `\`${t.timeScale}\` after arrange() on ${t.track} changes how long every section lasts, so its bar counts are no longer true; set the tempo with setcpm() instead`,
        },
      };
    if (t.sections.length === 0)
      return { inconsistent: { track: t.track, detail: "arrange() has no sections" } };
    for (const [i, s] of t.sections.entries()) {
      if (s.bars === null || !Number.isInteger(s.bars) || s.bars <= 0) {
        return {
          inconsistent: {
            track: t.track,
            detail: `section ${i + 1} needs a whole number of bars: [8, ${s.name ?? "…"}]`,
          },
        };
      }
    }
  }
  const [first, ...rest] = tracks as [ArrangedTrack, ...ArrangedTrack[]];
  const sharedEnd = () => {
    const total = (t: ArrangedTrack) => t.sections.reduce((sum, s) => sum + (s.bars as number), 0);
    const bars = total(first);
    return rest.every((t) => total(t) === bars) ? { performanceBars: bars } : {};
  };
  for (const t of rest) {
    if (t.sections.length !== first.sections.length) {
      return {
        ...sharedEnd(),
        inconsistent: {
          track: t.track,
          detail: `${t.track} has ${t.sections.length} sections, ${first.track} has ${first.sections.length}`,
        },
      };
    }
    for (const [i, s] of t.sections.entries()) {
      const f = first.sections[i];
      if (f && s.bars !== f.bars) {
        return {
          ...sharedEnd(),
          inconsistent: {
            track: t.track,
            detail: `section ${i + 1} is ${s.bars} bars in ${t.track} and ${f.bars} bars in ${first.track}`,
          },
        };
      }
    }
  }
  const sections: SectionInfo[] = [];
  let start = 0;
  for (let i = 0; i < first.sections.length; i++) {
    let named: { label: string; tag: string } | null = null;
    for (const t of tracks) {
      const n = sectionName(t.sections[i]?.name ?? null);
      if (!n) continue;
      if (named && named.label !== n.label) {
        return {
          inconsistent: {
            track: t.track,
            detail: `section ${i + 1} is a ${n.label} in ${t.track} and a ${named.label} elsewhere`,
          },
          arrangedBars: first.sections.reduce((sum, x) => sum + (x.bars as number), 0),
        };
      }
      // The tag names the variant: a numbered tag (`chorus2`) on any track wins over a plain one.
      if (!named || (!/\d$/.test(named.tag) && /\d$/.test(n.tag))) named = n;
    }
    if (!named) named = wrappedSection(tracks, i);
    const bars = first.sections[i]?.bars as number;
    sections.push({ label: named?.label ?? "rest", tag: named?.tag ?? "rest", bars, startBar: start });
    start += bars;
  }
  return { sections, totalBars: start };
}

/** Public `sectionsFromAst`: `null` when no track is arranged or the code does not parse. */
export function sectionsFromAst(code: string): SectionsResult {
  const parsed = parseProgram(code);
  if (!parsed.ok) return null;
  return sectionsFromProgram(programInfo(parsed.ast));
}
