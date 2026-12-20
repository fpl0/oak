import { type Diagnostic, lineAt, roleOfLabel } from "@oak/content-kit";

// These are choices the learner can audition, not aliases in Strudel.
const substitutes = new Map<string, readonly string[]>([
  ["kick", ["bd"]],
  ["bassdrum", ["bd"]],
  ["snare", ["sd"]],
  ["clap", ["cp"]],
  ["hihat", ["hh", "oh"]],
  ["hat", ["hh", "oh"]],
  ["cymbal", ["cr", "rd"]],
  ["bass", ["fingerbass", "upright"]],
  ["bassguitar", ["fingerbass", "ebass"]],
  ["doublebass", ["upright"]],
  ["pizz", ["upright", "acgtr"]],
  ["pizzicato", ["upright", "acgtr"]],
  ["pluck", ["acgtr", "kalimba"]],
  ["guitar", ["acgtr", "cleangtr"]],
  ["acousticguitar", ["acgtr"]],
  ["electricguitar", ["cleangtr", "crunch"]],
  ["violin", ["strings"]],
  ["cello", ["strings", "upright"]],
  ["sax", ["tenor"]],
  ["saxophone", ["tenor"]],
  ["keys", ["piano", "rhodes"]],
  ["electricpiano", ["rhodes"]],
  ["vibraphone", ["vibes"]],
  ["bells", ["glockenspiel", "vibes"]],
  ["flute", ["sine", "tenor"]],
  ["synth", ["triangle", "sawtooth"]],
]);

/** Use exact parsed sound atoms only. A matching word in a note, comment,
 * scale or label can never become an edit. Preserve any sample number. */
export function soundHelp(code: string, diagnostics: readonly Diagnostic[]) {
  for (const d of diagnostics) {
    if (d.id !== "code.uncatalogued" || d.params.kind !== "sound") continue;
    const { name } = d.params;
    const span = d.where?.code?.[0];
    if (!span || typeof name !== "string" || !name) continue;
    const raw = code.slice(span.from, span.to);
    if (raw !== name && !raw.startsWith(`${name}:`)) continue;
    const label = lineAt(code, span.from)?.label;
    const role = roleOfLabel(label ?? "");
    const key = name.toLowerCase().replace(/[-_]/g, "");
    const fallback =
      role === "bass" ? ["upright", "fingerbass"] : role === "drums" ? ["bd", "hh"] : ["piano", "triangle"];
    const choices =
      role === "bass" && key === "guitar" ? ["fingerbass", "acgtr"] : (substitutes.get(key) ?? fallback);
    return { from: span.from, to: span.from + name.length, name, label, choices };
  }
  return null;
}

/** Use exact parsed chord atoms only. A matching word in a comment or note
 * pattern can never become an edit. Skip alias hints that Strudel already voices. */
export function chordHelp(code: string, diagnostics: readonly Diagnostic[]) {
  for (const d of diagnostics) {
    if (d.id !== "code.unknown-chord") continue;
    const { sym, suggest, why } = d.params;
    const span = d.where?.code?.[0];
    if (!span || typeof sym !== "string" || !sym) continue;
    if (typeof why === "string" && why.startsWith("plays,")) continue;
    const raw = code.slice(span.from, span.to);
    if (raw !== sym && !raw.startsWith(`${sym}:`)) continue;
    const label = lineAt(code, span.from)?.label;
    const replacement = typeof suggest === "string" && suggest && suggest !== sym ? suggest : null;
    return {
      from: span.from,
      to: span.from + sym.length,
      sym,
      why: typeof why === "string" && why ? why : "isn't a Strudel chord name",
      suggest: replacement,
      label,
    };
  }
  return null;
}
