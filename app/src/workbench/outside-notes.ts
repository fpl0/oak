import { toneName } from "../lib/tone-name.ts";
import { type MelodyMark, ROLE_WORDS } from "./harmony.ts";
import { glyph } from "./key-tools.ts";
import type { ViewEvent, WorkbenchModel } from "./model.ts";

const prompt: Partial<Record<MelodyMark["role"], string>> = {
  passing: "Does this step help you hear a smooth path between the notes on either side?",
  neighbour: "Does the brief step away make the return sound stronger?",
  anticipation: "Listen into the next chord. Does playing its note early pull you forward?",
  suspension: "Follow the held pitch as the chord changes. Where do you hear it settle?",
  appoggiatura: "Does the leap draw attention to the note before it settles by step?",
  escape: "Listen to the small step and the leap away. Would you miss that change of direction?",
  other:
    "Listen for the tension between the tune and the chord. Does it draw attention to a beat you care about?",
};

/** Follow the exact notes counted by the chord-tone lens. The count describes
 * the music. No score, advice on passing a task, or automatic substitution. */
export function outsideNotes(model: WorkbenchModel) {
  const h = model.harmony;
  if (!h) return [];
  return h.view.melody.flatMap((m, i) => {
    if (!m.strongBeat || m.role === "no-chord" || m.role === "chord-tone") return [];
    const note = model.byId.get(m.id);
    if (!note || note.band) return [];
    const from = Math.floor(note.onset + 1e-8);
    const chord = h.regions.find((r) => r.from <= note.onset + 1e-8 && r.to > note.onset + 1e-8)?.symbol;
    const name = note.label?.display ?? glyph(toneName(m.midi, model.key));
    const next = h.view.melody[i + 1];
    const following = next ? model.byId.get(next.id) : null;
    const after =
      following &&
      !following.band &&
      following.track === note.track &&
      following.onset < from + 2 &&
      following.midi !== null
        ? following
        : null;
    const landing =
      after?.midi != null ? (after.label?.display ?? glyph(toneName(after.midi, model.key))) : null;
    return [
      {
        name,
        chord,
        from,
        note,
        role: ROLE_WORDS[m.role],
        question: prompt[m.role],
        landing,
        settles: !!landing && next?.role === "chord-tone",
        bars: Math.min(model.bars - from, after && after.onset >= from + 1 ? 2 : 1),
        label: `${note.bar === 0 ? "Pickup" : `Bar ${note.bar}`}, beat ${note.beatLabel} · ${name}${chord ? ` over ${chord}` : ""}`,
      },
    ];
  });
}

/** Repeat an edit anywhere the same source range produces a note.
 * Include the chord-tone occurrences the guide itself leaves out. */
export function occurrences(model: WorkbenchModel, note: ViewEvent) {
  const token = note.primary[0];
  if (!token) return [];
  return model.events.filter(
    (event) =>
      !event.band && event.primary.some((range) => range.from === token.from && range.to === token.to),
  );
}

export function barChoices(model: WorkbenchModel, selected: ViewEvent) {
  const uses = occurrences(model, selected);
  const bars = new Map<number, { from: number; bar: number; label: string }>();
  for (const note of uses) {
    const chord = model.harmony?.regions.find(
      (r) => r.from <= note.onset + 1e-8 && r.to > note.onset + 1e-8,
    )?.symbol;
    const bar = note.bar;
    if (!bars.has(bar) || note.id === selected.id)
      bars.set(bar, {
        from: Math.floor(note.onset + 1e-8),
        bar,
        label: `${bar ? `Bar ${bar}` : "Pickup"}${chord ? ` · ${chord}` : ""}`,
      });
  }
  return { count: uses.length, bars: [...bars.values()].sort((a, b) => a.from - b.from) };
}
