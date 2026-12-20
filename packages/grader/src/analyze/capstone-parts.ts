// Shared readings for the capstone release checks and the learner’s checklist.
import { LABEL_ROLES, R } from "@oak/content-kit";
import { parseChordSymbol } from "@oak/theory";
import { type AstNode, callSites, child, nameOf, parseProgram, programInfo, walk } from "../lint/ast.ts";
import type { Normalized } from "../types.ts";
import type { ChordSlot } from "./chords.ts";
import { mod12 } from "./events.ts";
import { melodyLine } from "./melody.ts";
import { roleOfTrack, selectTrack } from "./tracks.ts";
import { slotsFor } from "./wave7-views.ts";

/** Bars where the tune enters, allowing pickups, rests and sparse answers anywhere
 * in a complete group of bars. Ignore partial groups (a tag after two choruses). */
export function melodyGroups(n: Normalized, bars: number, groupBars = bars, melody = "@melody") {
  const tune = melodyLine(selectTrack(n, melody).filter((e) => !e.drum));
  const width = Math.max(1, Math.min(Math.floor(groupBars), bars));
  return Array.from({ length: Math.floor(bars / width) }, (_, i) => {
    const start = i * width;
    const events = tune.filter((e) => R.floor(e.onset) >= start && R.floor(e.onset) < start + width);
    return {
      from: start + 1,
      to: start + width,
      played: new Set(events.map((e) => R.floor(e.onset))).size,
      pitches: new Set(events.map((e) => e.midi)).size,
    };
  });
}

// A capstone head can leave space and still make a phrase. Count the bars in
// which notes enter, allowing pickups, rests and sparse answers anywhere.
export function melodyGap(
  n: Normalized,
  bars: number,
  goal: { minBars: number; perBars?: number },
  melody = "@melody",
) {
  for (const { from, to, played, pitches } of melodyGroups(n, bars, goal.perBars, melody)) {
    const movement = pitches >= 2;
    if (played >= goal.minBars && movement) continue;
    const where = `bars ${from}–${to}`;
    return {
      ok: false,
      value: movement ? played : 0,
      target: goal.minBars,
      where: { bar: from },
      detail:
        played < goal.minBars
          ? `Listen to ${where}. The tune enters in ${played} ${played === 1 ? "bar" : "bars"}. Try a short idea and an answer, playing in at least ${goal.minBars} bars`
          : `The tune stays on one note in ${where}. Try a different pitch in the answer, then listen for the return`,
    };
  }
  return null;
}
/** Trace each sounding part to the named chart it reads. Two copies of the same
 * literal can sound alike, but changing one copy won't drive the other player. */
export function sharedChordPattern(code: string, n?: Normalized) {
  const parsed = parseProgram(code);
  if (!parsed.ok) return { ok: false, detail: "Check the code before comparing the chord patterns." };
  const info = programInfo(parsed.ast);
  const defs = new Map(info.consts.map((c) => [c.name, c.init]));
  const labels = LABEL_ROLES as Record<string, string | undefined>;
  const source = (node: AstNode | null) => {
    let name = nameOf(node);
    const seen = new Set<string>();
    while (name && !seen.has(name)) {
      seen.add(name);
      const ref = nameOf(defs.get(name) ?? null);
      if (!ref) break;
      name = ref;
    }
    return name;
  };
  const tracks = info.labels.flatMap(({ label, expr }) => {
    if (!expr || (n && !n.byTrack[label]?.some((e) => e.midi !== null && !e.drum))) return [];
    const role = n ? roleOfTrack(n, label) : labels[label];
    if (role !== "chords" && role !== "bass") return [];
    const visited = new Set<AstNode>();
    const charts = new Set<string>();
    let roots = false;
    let hasChart = false;
    const visit = (node: AstNode, binding?: string) => {
      if (visited.has(node)) return;
      visited.add(node);
      for (const call of callSites(node)) {
        if (call.name === "rootNotes" || call.name === "set") roots = true;
        if (call.name === "chord") {
          hasChart = true;
          const name = source(call.args[0] ?? null) ?? binding;
          if (name) charts.add(name);
        }
      }
      walk(node, (cur, parents) => {
        if (cur.type !== "Identifier") return;
        const parent = parents.at(-1);
        if (parent?.type === "MemberExpression" && !parent.computed && child(parent, "property") === cur)
          return;
        const name = String(cur.name);
        const init = defs.get(name);
        if (init) visit(init, name);
      });
    };
    visit(expr);
    return [{ label, role, charts, roots, hasChart }];
  });
  const harmony = tracks.filter((t) => t.role === "chords" && t.charts.size);
  const bass = tracks.filter((t) => t.role === "bass" && t.roots);
  for (const a of harmony) {
    for (const b of bass) {
      if (a.charts.size !== b.charts.size || ![...a.charts].every((c) => b.charts.has(c))) continue;
      const names = [...a.charts].map((x) => `\`${x}\``).join(" and ");
      return { ok: true, detail: `\`${a.label}\` and \`${b.label}\` both read ${names}.` };
    }
  }
  const main = harmony[0] ?? bass.find((t) => t.charts.size);
  if (!main)
    return {
      ok: false,
      detail: tracks.some((t) => t.hasChart)
        ? "Give the `chord()` pattern a name so both parts can read it."
        : "No `chord()` pattern yet.",
    };
  if (!harmony.length || !bass.some((t) => t.charts.size)) {
    return {
      ok: false,
      detail: `Only \`${main.label}\` reads \`${[...main.charts][0]}\`. Point both parts to that chart.`,
    };
  }
  return {
    ok: false,
    detail: "The comping and bass read separate changes. Give both parts one named chart.",
  };
}

/** Whether a chord carries a 9th, 11th or 13th: from its symbol, or from its notes over the bass's root. */
function extended(s: ChordSlot): boolean {
  if (s.symbol) {
    const c = parseChordSymbol(s.symbol);
    if (c && /9|11|13|alt|69/.test(c.quality)) return true;
    if (c) return false;
  }
  const root = s.bassMidi ?? s.midis[0];
  if (root === undefined) return false;
  const rels = new Set(s.midis.map((m) => mod12(m - root)));
  const has3 = rels.has(3) || rels.has(4);
  const has7 = rels.has(10) || rels.has(11);
  return (
    (rels.has(2) && (has3 || has7)) ||
    (rels.has(5) && rels.has(3) && has7) ||
    (rels.has(9) && has7 && rels.has(4))
  );
}
/** An extension sounds in this bar, even if the player leaves beat 1 to the bass.
 * A bar without a chord remains part of the denominator. */
export function extendedBars(n: Normalized, bars: number, harmony: string): boolean[] {
  const colour = slotsFor(n, harmony).filter(extended);
  return Array.from({ length: bars }, (_, bar) =>
    colour.some((s) => R.toNum(s.span[0]) < bar + 1 && R.toNum(s.span[1]) > bar),
  );
}
