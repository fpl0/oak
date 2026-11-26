import { tokenizer } from "acorn";
import {
  callSites,
  chainOf,
  child,
  declaredNames,
  isMiniLiteral,
  parseProgram,
  stringLit,
  walk,
} from "./ast.ts";
import { knownStrudelNames, toolsUsed } from "./oak.ts";
import type { ToolIndex } from "./toolbox.ts";

// Fixed ECMAScript globals and common host APIs. evalScope can add Strudel names to
// globalThis before this module loads, so the live realm cannot identify JS builtins.
// lintOak remains responsible for deciding whether a call is safe to evaluate.
const BUILTIN_GLOBALS = new Set(
  (
    "globalThis Infinity NaN undefined eval isFinite isNaN parseFloat parseInt " +
    "decodeURI decodeURIComponent encodeURI encodeURIComponent escape unescape " +
    "Object Function Boolean Symbol Error AggregateError EvalError RangeError ReferenceError " +
    "SyntaxError TypeError URIError Number BigInt Math Date String RegExp Array " +
    "Int8Array Uint8Array Uint8ClampedArray Int16Array Uint16Array Int32Array Uint32Array " +
    "BigInt64Array BigUint64Array Float16Array Float32Array Float64Array " +
    "Map Set WeakMap WeakSet ArrayBuffer SharedArrayBuffer DataView Atomics JSON " +
    "Promise Reflect Proxy WeakRef FinalizationRegistry Iterator Intl " +
    "console setTimeout clearTimeout setInterval clearInterval setImmediate clearImmediate queueMicrotask " +
    "URL URLSearchParams TextEncoder TextDecoder AbortController AbortSignal fetch"
  ).split(" "),
);
const BUILTIN_METHODS = new Set(
  [Array.prototype, String.prototype, Number.prototype].flatMap(Object.getOwnPropertyNames),
);

/** The transpiler's nested mini-off/mini-on comment pairs, excluding text inside strings. */
function miniDisabledRanges(code: string): [number, number][] {
  if (!code.includes("mini-off")) return [];
  const starts: number[] = [];
  const ranges: [number, number][] = [];
  const tokens = tokenizer(code, {
    ecmaVersion: 2022,
    onComment(_block, value, start, end) {
      const directive = value.trim();
      if (directive.startsWith("mini-off")) starts.push(start);
      else if (directive.startsWith("mini-on")) {
        const from = starts.pop();
        if (from !== undefined) ranges.push([from, end]);
      }
    },
  });
  while (tokens.getToken().type.label !== "eof") {
    // Consume tokens so onComment visits every actual comment.
  }
  for (const start of starts) ranges.push([start, code.length]);
  return ranges;
}

/** Catalogued IDs and unexplained call names, each in first-occurrence source order. */
export function stepFacts(
  code: string,
  toolbox: ToolIndex,
  helperNames: readonly string[],
): { toolsUsed: string[]; uncatalogued: string[] } {
  const parsed = parseProgram(code);
  if (!parsed.ok) return { toolsUsed: [], uncatalogued: [] };

  const declared = declaredNames(parsed.ast);
  // declaredNames handles declarations and parameters; named function expressions also bind a name.
  walk(parsed.ast, (node) => {
    if (node.type === "FunctionExpression") {
      const id = child(node, "id");
      if (id?.type === "Identifier") declared.add(id.name as string);
    }
    return undefined;
  });
  const helpers = new Set(helperNames);
  const strudelNames = knownStrudelNames();
  const disabledRanges = miniDisabledRanges(code);
  const uncatalogued = new Set<string>();
  const calls = callSites(parsed.ast).sort((a, b) => a.nameNode.start - b.nameNode.start);
  for (const site of calls) {
    const { name } = site;
    // As in lintOak, these calls are catalogued by argument rather than an fn: key.
    if (name === "dict" || name === "mode") continue;
    if (toolbox.lookup(`fn:${name}`) || declared.has(name) || helpers.has(name)) continue;
    if (!site.isMethod && BUILTIN_GLOBALS.has(name)) continue;
    if (site.isMethod && site.objectName !== null && BUILTIN_GLOBALS.has(site.objectName)) continue;
    if (site.isMethod && BUILTIN_METHODS.has(name)) {
      // A prototype namesake alone cannot hide a Strudel method. JS literal/builtin chains
      // still count as JS, including [1, 2].filter(...).join(...) and Array.from(...).join(...).
      const { base, rootIsCall, links } = chainOf(site.call);
      const literal = stringLit(base);
      // The transpiler turns double quotes and untagged backticks into mini patterns.
      const patternString = base?.type === "TemplateLiteral" || (literal !== null && isMiniLiteral(literal));
      if (!patternString && !strudelNames.has(name)) continue;
      if (
        base?.type === "ArrayExpression" ||
        literal?.quote === "'" ||
        (patternString &&
          base !== null &&
          disabledRanges.some(([from, to]) => base.start >= from && base.start < to)) ||
        (base?.type === "Literal" && typeof base.value === "number") ||
        (base?.type === "Identifier" && BUILTIN_GLOBALS.has(base.name as string)) ||
        (rootIsCall && ["Array", "String", "Number"].includes(links[0]?.name ?? ""))
      )
        continue;
    }
    uncatalogued.add(name);
  }

  const rows = [...toolbox.byId.values()];
  return {
    toolsUsed: [...new Set(toolsUsed(code, rows).map(({ id }) => id))],
    uncatalogued: [...uncatalogued],
  };
}
