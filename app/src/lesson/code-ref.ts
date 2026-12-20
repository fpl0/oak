import type { ToolEntry } from "@oak/content-kit";

const symbols = new Map([
  ["~", "tb.mini.rest"],
  ["[a b]", "tb.mini.sub"],
  ["..", "tb.mini.range"],
  ["@", "tb.mini.elongate"],
  [",", "tb.mini.stack"],
  ["perlin", "tb.signal"],
]);

/** Lesson prose uses the same CodeRef tag for functions and mini-notation. */
export function codeRef(fn: string, tools: readonly ToolEntry[] = []) {
  const symbol = symbols.get(fn);
  const id = symbol ?? `tb.${fn}`;
  // Prefer the function itself over a similarly named lens or mini-notation entry.
  const tool =
    tools.find((t) => t.id === id) ??
    tools.find((t) => t.matches?.includes(fn)) ??
    tools.find((t) => t.id.endsWith(`.${fn}`));
  return { text: symbol || tool?.id === "tb.signal" ? fn : `${fn}()`, tool };
}
