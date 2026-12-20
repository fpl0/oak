import { type AbcResult, barBeat, type NoteItem, pitchToStep, type Score } from "@oak/notation";
import { keySignature, parseNote } from "@oak/theory";

/** Describe the printed position without solving a pitch-reading exercise. */
export function staffPosition(clef: "treble" | "bass", note: string): string {
  const pitch = parseNote(note);
  if (!pitch) return "note";
  const distance = 8 - pitchToStep(pitch, clef);
  if (distance >= 0 && distance <= 8)
    return `${distance % 2 === 0 ? "line" : "space"} ${Math.floor(distance / 2) + 1} from the bottom`;
  const side = distance < 0 ? "below" : "above";
  const outside = distance < 0 ? -distance : distance - 8;
  if (outside === 1) return `space ${side} the ${distance < 0 ? "bottom" : "top"} line`;
  const n = Math.floor(outside / 2);
  const ordinal = ["first", "second", "third", "fourth", "fifth", "sixth"][n - 1] ?? `${n}th`;
  return outside % 2 === 0 ? `${ordinal} ledger line ${side}` : `space ${side} the ${ordinal} ledger line`;
}

/** A triplet or a compound beat is counted in thirds. Never announce a long floating-point tail. */
export function beatLocation(beat: number): string {
  const third = Math.round(beat * 3);
  if (third % 3 && Math.abs(beat - third / 3) < 1e-6)
    return `beat ${Math.floor(beat)}, subdivision ${(third % 3) + 1} of 3`;
  return `beat ${Number(beat.toFixed(4))}`;
}

const VALUE = { 1: "whole", 2: "half", 4: "quarter", 8: "eighth", 16: "sixteenth", 32: "thirty-second" };
const SIGN = ["double flat", "flat", "natural", "sharp", "double sharp"];

function duration(item: NoteItem) {
  const dots = ["", "dotted ", "double dotted "][item.written.dots];
  const tuplet = item.tupletStart;
  const group = !tuplet
    ? ""
    : tuplet.p === 3 && tuplet.q === 2
      ? "triplet, "
      : `${tuplet.p} in the time of ${tuplet.q}, `;
  return `${group}${dots}${VALUE[item.written.base]} ${item.kind === "rest" ? "rest" : "note"}`;
}

/** Match the engraved score, including rests and tied segments. A sign already
 * carried by the signature or the preceding note is not printed a second time. */
export function staffReading(score: Score, abc: AbcResult) {
  const notes = new Map<number, string[]>();
  const meter = `${score.groupingText ?? score.meter.num}/${score.meter.den}`;
  const header = [meter];
  const text = [meter];
  const rests: string[] = [];
  for (const staff of score.staves) {
    const clef = staff.clef;
    const name = clef === "perc" ? "Rhythm staff" : `${clef} clef`;
    const key = staff.key === undefined ? score.key : staff.key;
    const count = key && clef !== "perc" ? keySignature(key).accidentals : 0;
    const signature = count
      ? `, ${Math.abs(count)} ${count > 0 ? "sharp" : "flat"}${Math.abs(count) === 1 ? "" : "s"}`
      : "";
    header.push(name + signature);
    text.push(name + signature);
    for (const voice of staff.voices) {
      for (const bar of voice.bars) {
        for (const item of bar.items) {
          if (item.hidden) continue;
          const at = barBeat(score, item.onset);
          const place = `${at.bar === 0 ? "pickup " : ""}bar ${at.bar}, ${beatLocation(at.beat)}`;
          if (item.n === null) {
            const rest = `${duration(item)}, ${place}`;
            rests.push(`${name}, ${rest}`);
            text.push(rest);
            continue;
          }
          // A note held over from a previous page can restate its sign on this page.
          const segments = notes.get(item.n) ?? [];
          const signs = segments.length ? null : abc.idMap[item.n]?.printedAccidentals;
          const position =
            clef === "perc"
              ? ""
              : item.pitches
                  .map((p, i) => {
                    const sign = signs?.[i];
                    return staffPosition(clef, p.name) + (sign == null ? "" : `, ${SIGN[sign + 2]}`);
                  })
                  .join(" and ");
          const detail = [
            position,
            duration(item),
            place,
            item.tieFromPrev && "tied from previous",
            item.tieToNext && "tied to next",
          ]
            .filter(Boolean)
            .join(", ");
          text.push(detail);
          segments.push(`${name}, ${detail}`);
          notes.set(item.n, segments);
        }
      }
    }
  }
  return { notes, text: text.join(". "), summary: [...header, ...rests].join(". ") };
}
