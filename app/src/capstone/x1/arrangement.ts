// The comparison clock always speaks in song bars. The Workbench and the
// album play the whole arrangement, including any intro and ending.
import { sectionsFromAst } from "@oak/grader";
import { parse } from "acorn";

export function arrangementWindow(code: string, cycles: number, lengths: readonly number[]) {
  const song = { total: cycles, offset: 0 };
  if (!code.includes("arrange")) return song;
  const ast = sectionsFromAst(code);
  if (!ast) return song;
  const total = "totalBars" in ast ? ast.totalBars : ast.arrangedBars;
  if (!total || total <= cycles || total > 128) return song;
  if (!("sections" in ast)) return { total, offset: 0 };
  const sections = ast.sections;
  const intro = sections.find((s) => s.label !== "intro")?.startBar ?? 0;
  if (intro && intro + cycles <= total) return { total, offset: intro };
  // A single unambiguous fit also works for a differently named count-in.
  // Leave the downbeat at one if several windows fit or the song has a pickup.
  if (!lengths.length || lengths.reduce((n, b) => n + b, 0) !== cycles) return { total, offset: 0 };
  const fits = sections.filter((_, i) => lengths.every((length, j) => sections[i + j]?.bars === length));
  return { total, offset: fits.length === 1 ? (fits[0]?.startBar ?? 0) : 0 };
}

/** Shift every learner pattern together, even an unarranged beat underneath
 * the tune. Never shift the reference, the editor text or any saved take. */
export function compareFrom(code: string, offset: number): string {
  if (!Number.isInteger(offset) || offset <= 0 || offset >= 128) return code;
  try {
    let aligned = code;
    for (const statement of parse(code, { ecmaVersion: "latest" }).body.reverse()) {
      if (statement.type !== "LabeledStatement" || statement.body.type !== "ExpressionStatement") continue;
      const { start, end } = statement.body.expression;
      aligned =
        aligned.slice(0, start) +
        "(" +
        code.slice(start, end) +
        ").early(" +
        offset +
        ")" +
        aligned.slice(end);
    }
    return aligned;
  } catch {
    // Surface the learner's own syntax error during an edit.
    return code;
  }
}
