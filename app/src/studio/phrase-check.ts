import type { CodeRange, NEvent } from "@oak/content-kit";
import { phraseBars } from "../lib/phrase-period.ts";
import { soundingEvents } from "../listen/write/compare.ts";
import { type fourBarPart, type phrasePart, phraseSlots } from "./eight-bars.ts";

type Piece = NonNullable<ReturnType<typeof phrasePart> | ReturnType<typeof fourBarPart>>;
type Phrase = Piece["call"];
const overlaps = (a: CodeRange, b: CodeRange) => a.from < b.to && b.from < a.to;
const barOf = (e: NEvent) => Math.floor(e.onset[0] / e.onset[1]);

/** Use the actual pitches and entrances inside the section. A mini-notation
 * alternate can have more options than arrange() will ever reach. */
function readSection(events: readonly NEvent[], part: Phrase | null, start: number, length = 2) {
  const tokens = part && phraseSlots(part.expr, part.decl.to - part.expr.length);
  const hits = tokens
    ? events.filter((event) => {
        const bar = barOf(event);
        return (
          bar >= start && bar < start + length && event.locs.some((loc) => overlaps(loc, tokens.literal))
        );
      })
    : [];
  const slots = hits.flatMap((e) => {
    const range = tokens?.choices.find((c) => e.locs.some((loc) => overlaps(c, loc)));
    return range ? [{ range, bar: barOf(e) }] : [];
  });
  const selected = slots.at(-1)?.range;
  const shared =
    !!selected && new Set(slots.filter((s) => s.range.from === selected.from).map((s) => s.bar)).size > 1;
  const bars = phraseBars(hits, 8).slice(start, start + length);
  return { selected, shared, bars, audible: hits.length > 0 };
}
export function readArrangement(piece: Piece, events: readonly NEvent[]) {
  const sounding = soundingEvents(events);
  const call = readSection(sounding, piece.call, 0, piece.length);
  const reply = readSection(sounding, piece.reply, piece.length, piece.length);
  const returning = readSection(sounding, piece.length === 2 ? piece.returning : null, 4);
  const ending = readSection(sounding, piece.length === 2 ? piece.ending : null, 6);
  const differs = (s: typeof reply) => s.bars.some((b, i) => b !== call.bars[i]);
  return {
    call,
    reply,
    returning,
    ending,
    replyChanged: differs(reply),
    endingChanged: differs(ending),
    returnChanged: differs(returning),
  };
}

/** Check the proposed sound before touching the editor. Changes after
 * bar 2 need a choice. Changes to the opening itself need a different plan. */
export function checkGrowth(
  piece: Piece,
  original: readonly NEvent[],
  arranged: readonly NEvent[],
  target: "reply" | "ending" = "reply",
) {
  const heard = readArrangement(piece, arranged);
  const old = phraseBars(soundingEvents(original), 8);
  const next = phraseBars(soundingEvents(arranged), 8);
  const changedAt = old.findIndex((b, i) => b !== next[i]);
  if (changedAt >= 0 && changedAt < piece.length)
    return { error: "This would change your opening bars. Your code is untouched." } as const;
  const selection = heard[target].selected;
  if (!selection || !heard.call.audible)
    return {
      error: `Choose a part with a note or hit in bars 1–${piece.length}. Your code is untouched.`,
    } as const;
  const span =
    changedAt >= 2
      ? [3, 4, 5, 6, 7, 8].find((n) => n > piece.length && old.slice(n).every((b, i) => old[i] === b))
      : null;
  return { selection, changedAt, span, shared: heard[target].shared, heard } as const;
}
