import { type Composition, compositions } from "@content/studio/composition.ts";
import type { Sketch, SketchCreate } from "@oak/api";
import { labelledLines, scrapCode } from "@oak/content-kit";
import { tempoLine } from "@oak/theory";
import { templateTitle } from "../templates.ts";

const origin = (c: Composition) => `composition/${c.after}`;

export function compositionFor(sketch: Pick<Sketch, "originId" | "originKind">) {
  return sketch.originKind === "free" ? compositions.find((c) => origin(c) === sketch.originId) : undefined;
}

/** Carry the task through a backup and a rename. No notes, backing, hints, or course credit. */
export function blankComposition(c: Composition, items: readonly Pick<Sketch, "title">[]): SketchCreate {
  return {
    title: templateTitle(c.title, items),
    originKind: "free",
    originId: origin(c),
    sessionId: null,
    code: `${tempoLine(c.bpm, c.meter)}\n\n`,
    meter: c.meter,
    bpm: c.bpm,
    key: null,
    analysis: null,
    note: null,
    band: null,
    tutorAssisted: false,
    ranOk: false,
    flags: { lockedTools: [], previewTools: [] },
  };
}

export function earlierMusic(c: Composition, items: readonly Sketch[], exclude: string) {
  const candidates = items.filter(
    (s) => !s.archived && s.id !== exclude && (!compositionFor(s) || s.currentVersion > 1),
  );
  // Match a past piece first, then its lesson Make. Only reference saved music, never a live draft.
  const rank = (s: Sketch) => {
    if (c.earlier && compositionFor(s)?.after === c.earlier) return 0;
    if (c.earlier && s.originKind === "lesson-make" && s.originId === c.earlier) return 1;
    return compositionFor(s) ? 2 : 3;
  };
  return candidates.sort((a, b) => rank(a) - rank(b) || b.updatedAt.localeCompare(a.updatedAt));
}

// Do not cut the rests off a solo. Tell a player when the part sits out entire bars.
const entrances: Record<string, number> = { "U09.L07/hats": 3, "U11.L08/chords": 2, "A2.L09/vox": 3 };
/** A by-ear comparison keeps the tempo and duration of the entire call, including rests. */
export function callParts(piece: Composition) {
  return labelledLines(piece.code).flatMap((line) => {
    const code = scrapCode(piece.code, line);
    return code
      ? [
          {
            label: line.label,
            firstBar: entrances[`${piece.after}/${line.label}`] ?? 1,
            code: `${tempoLine(piece.bpm, piece.meter)}\n${code}`,
          },
        ]
      : [];
  });
}
