// Optional comparisons in a capstone. Only edit a literal whose exact location
// the running piece gave us. An arranged or repeated note can have many uses.
import { type CodeRange, type NEvent, roleOfLabel } from "@oak/content-kit";
import type { MuteMap } from "@oak/strudel";

export const variations = {
  C2: "Hum the turn home. Without looking at your notes, write a different last bar. Does it sound settled?",
  C3: "Hum the end of the chorus. From memory, write a new answer. Leave a breath or change where the last note lands.",
  C4: "Hum the tune over the bass. Change one pitch and listen for a darker colour or a stronger pull towards A.",
  C5: "Change one pitch in the riff. Try a blue note beside a chord tone. Which one gives the line more bite?",
  C6: "Keep the vamp steady. Change one pitch and listen for the Dorian sixth or Mixolydian flat seventh. Which mood fits?",
};
export type VariationProject = keyof typeof variations;
export type Mix = "all" | "solo" | "backing";

export function variationProject(id: string, sessionIndex: number): VariationProject | null {
  if (!Object.hasOwn(variations, id)) return null;
  // C2 and C3 begin with the backing. The second session introduces the tune.
  if ((id === "C2" || id === "C3") && sessionIndex < 1) return null;
  return id as VariationProject;
}

export type Spot = CodeRange & {
  track: string;
  kind: "n" | "note";
  ending: boolean;
  // One-based bars sharing this piece of source, in time order.
  bars: number[];
  bar: number;
  pitch: number;
  ordinal: number;
};

type Literal = CodeRange & { kind: Spot["kind"] };
function literals(code: string): Literal[] {
  const found: Literal[] = [];
  // A direct string only. The event location, never a guessed label or line
  // number, is what associates this with a melody or bass, including consts.
  for (const m of code.matchAll(/\b(note|n)\s*\(\s*(["'`])([^"'`\\]+)\2\s*\)/g)) {
    const body = m[3] as string;
    if (body.includes("${")) continue;
    const from = m.index + m[0].indexOf(m[2] as string) + 1;
    found.push({ kind: m[1] as Spot["kind"], from, to: from + body.length });
  }
  return found;
}

const pitch = { note: /^[a-g][#b]?[0-8]$/i, n: /^-?\d{1,2}[#b]?$/ };
const atBar = (e: NEvent) => 1 + Math.floor(e.onset[0] / e.onset[1]);

/** The slot inside a bar-per-cycle alternation, including its brackets.
 * Never split a chord, a weighted cycle, or another layer of alternation. */
function barSlot(code: string, literal: Literal, note: CodeRange): CodeRange | null {
  const body = code.slice(literal.from, literal.to).trim();
  if (/[{},|?!]/.test(body)) return null;
  if (!/[<>]/.test(body)) return { from: literal.from, to: literal.to };
  if (!/^<[^<>]+>$/.test(body)) return null;
  const start = code.indexOf(body, literal.from) + 1;
  let from = start;
  let depth = 0;
  for (let i = start; i < start + body.length - 1; i++) {
    const ch = code[i] as string;
    if (ch === "[") depth++;
    if (ch === "]") depth--;
    if (!depth && (ch === ">" || /\s/.test(ch))) {
      if (from <= note.from && note.to <= i) {
        const part = code.slice(from, i);
        return (part.startsWith("[") && part.endsWith("]")) || pitch[literal.kind].test(part)
          ? { from, to: i }
          : null;
      }
      from = i + 1;
    }
  }
  return null;
}

export function variationSpots(project: VariationProject, code: string, notes: readonly NEvent[]): Spot[] {
  const ending = project === "C2" || project === "C3";
  const patterns = literals(code);
  const uses = new Map<number, Spot[]>();
  const shared = new Set<number>();
  const ordinals = new Map<string, number>();
  for (const note of notes) {
    if (note.drum || note.midi === null || !note.track || note.gain <= 0) continue;
    const bar = atBar(note);
    const key = `${note.track}:${bar}`;
    const ordinal = (ordinals.get(key) ?? 0) + 1;
    ordinals.set(key, ordinal);
    for (const loc of note.locs) {
      const pattern = patterns.find((s) => loc.from >= s.from && loc.to <= s.to);
      if (!pattern || !pitch[pattern.kind].test(code.slice(loc.from, loc.to))) continue;
      const span = ending ? barSlot(code, pattern, loc) : loc;
      if (!span) continue;
      // Every return is a place to listen, but the edit is to one source.
      // Keep local ordinals and pitches in case the part is transposed later.
      const occurrences = uses.get(span.from) ?? [];
      const first = occurrences[0];
      if (first && first.track !== note.track) shared.add(span.from);
      const bars = first?.bars ?? [];
      if (bars.includes(bar)) break;
      bars.push(bar);
      occurrences.push({
        ...span,
        track: note.track,
        kind: pattern.kind,
        ending,
        bars,
        bar,
        pitch: note.midi,
        ordinal,
      });
      uses.set(span.from, occurrences);
      break;
    }
  }
  const rank = (s: Spot) => (roleOfLabel(s.track) === "tune" ? 0 : roleOfLabel(s.track) === "bass" ? 1 : 2);
  const options = [...uses.values()]
    .flat()
    .filter((s) => !shared.has(s.from) && !["drums", "chords"].includes(roleOfLabel(s.track)));
  return options.sort((a, b) => rank(a) - rank(b) || (ending ? b.bar - a.bar : a.bar - b.bar));
}

export function tryVariation(code: string, spot: Spot, text: string): { code: string } | { error: string } {
  const answer = text.trim();
  const hint =
    spot.kind === "note" ? "Use a note and octave, like d4." : "Use a Strudel scale step. Home is 0.";
  if (!spot.ending && !pitch[spot.kind].test(answer)) return { error: hint };
  if (spot.ending) {
    const atoms = answer.replace(/[[\]]/g, " ").split(/\s+/).filter(Boolean);
    let depth = 0;
    for (const c of answer) {
      if (c === "[") depth++;
      if (c === "]") depth--;
      if (depth < 0 || depth > 4) return { error: "Check the square brackets in this bar." };
    }
    if (depth) return { error: "Close every [ with a ]." };
    const tokens = atoms.map((x) => x.replace(/[@*](?:[1-9]|1[0-6])$/, ""));
    if (
      answer.length > 120 ||
      !tokens.some((x) => pitch[spot.kind].test(x)) ||
      tokens.some((x) => x !== "~" && !pitch[spot.kind].test(x))
    )
      return { error: `Write one bar of notes and rests. ${hint}` };
  }
  // Bracket an answer as one bar, whether replacing a bracket group or one note.
  const source = spot.ending ? `[${answer}]` : answer;
  return { code: code.slice(0, spot.from) + source + code.slice(spot.to) };
}

/** Verify the sound before offering B. A shared source must not silently change other parts. */
export function checkVariation(
  spot: Spot,
  before: readonly NEvent[],
  after: readonly NEvent[],
): string | null {
  const bars = new Set(spot.bars);
  const groups = (notes: readonly NEvent[]) => {
    const changed: string[] = [];
    const other: string[] = [];
    const rhythm: string[] = [];
    let playable = true;
    for (const e of notes) {
      const key = [e.track, e.onset, e.dur, e.s, e.gain];
      const sound = JSON.stringify([...key, e.midi]);
      if (
        e.track === spot.track &&
        bars.has(atBar(e)) &&
        (spot.ending || e.locs.some((loc) => loc.from === spot.from))
      ) {
        changed.push(sound);
        rhythm.push(JSON.stringify(key));
        if (e.midi === null || e.midi < 0 || e.midi > 127) playable = false;
      } else other.push(sound);
    }
    return {
      changed: changed.sort().join("|"),
      other: other.sort().join("|"),
      rhythm: rhythm.sort().join("|"),
      playable,
    };
  };
  const a = groups(before);
  const b = groups(after);
  if (a.other !== b.other || (!spot.ending && a.rhythm !== b.rhythm))
    return "This edit also changes music outside the selected notes. Try another part.";
  if (a.changed === b.changed) return "That sounds the same as A. Try another note.";
  if (!b.changed || !b.playable) return "Try a note that can be heard in this bar.";
  return null;
}

export function variationMix(mix: Mix, track: string): MuteMap {
  return { muted: new Set(mix === "backing" ? [track] : []), solo: mix === "solo" ? track : null };
}

export function variationClip(spot: Spot, total: number) {
  const fromBar = Math.max(0, spot.bar - 2);
  const end = spot.ending ? spot.bar : Math.min(total, spot.bar + 1);
  return { fromBar, bars: end - fromBar };
}
