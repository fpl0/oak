import { callSites, child, declaredNames, parseProgram, walk } from "./ast.ts";
import { toolsUsed } from "./oak.ts";
import { STRICT_SAFE_GLOBALS } from "./safety.ts";
import type { ToolIndex } from "./toolbox.ts";

// The lint's plain JS globals, plus the host's builtins. These are syntax facts only;
// lintOak remains responsible for deciding whether a call is safe to evaluate.
const BUILTIN_GLOBALS = new Set([...STRICT_SAFE_GLOBALS, ...Object.getOwnPropertyNames(globalThis)]);
const BUILTIN_METHODS = new Set(
  [Array.prototype, String.prototype, Number.prototype].flatMap(Object.getOwnPropertyNames),
);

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
  const uncatalogued = new Set<string>();
  const calls = callSites(parsed.ast).sort((a, b) => a.nameNode.start - b.nameNode.start);
  for (const site of calls) {
    const { name } = site;
    if (toolbox.lookup(`fn:${name}`) || declared.has(name) || helpers.has(name)) continue;
    if (!site.isMethod && BUILTIN_GLOBALS.has(name)) continue;
    if (
      site.isMethod &&
      (BUILTIN_METHODS.has(name) || (site.objectName !== null && BUILTIN_GLOBALS.has(site.objectName)))
    )
      continue;
    uncatalogued.add(name);
  }

  const rows = [...toolbox.byId.values()];
  return {
    toolsUsed: [...new Set(toolsUsed(code, rows).map(({ id }) => id))],
    uncatalogued: [...uncatalogued],
  };
}
