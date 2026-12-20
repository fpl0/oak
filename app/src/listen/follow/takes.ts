import { toneName } from "../../lib/tone-name.ts";
import { CURRENT_SCORE, type Edition, type Part, referencePitches, TOTAL } from "./music.ts";

export const FOLLOW_KEY = "oak.listen.melody.v1";
export interface Reading {
  text: string;
  pitches: number[];
}
interface Revision extends Reading {
  /** Older revisions only recorded assistance on the line, without timing. */
  atCheck?: { listening: boolean; shown: boolean };
}
const listeningAids = [
  "isolated melody",
  "piano comparison",
  "single jump",
  "octave lower",
  "reference after",
  "opening during revision",
  "same starting note",
] as const;
export type Aid = (typeof listeningAids)[number];
export interface Take {
  // reference freezes at the first check. pitch can change on subsequent listens.
  pitch?: number;
  comparedOpening?: boolean;
  aids?: Aid[];
  revisions?: number;
  draft: string;
  heard: boolean;
  reference: number | null;
  first: Reading | null;
  revision: Revision | null;
  help: boolean;
}
export interface Round {
  /** Rounds saved before the opening sequence have no score tag and play edition 1. */
  score?: Edition;
  index: number;
  first: Part;
  solo: Take;
  mix: Take;
  reflection: string;
}
export interface Book {
  rounds: Round[];
  current: number;
}
export const fresh = (): Take => ({
  draft: "",
  heard: false,
  reference: null,
  first: null,
  revision: null,
  help: false,
});
export function round(index: number, first: Part): Round {
  return { index, first, score: CURRENT_SCORE, solo: fresh(), mix: fresh(), reflection: "" };
}
export function freshBook(): Book {
  return { rounds: [round(0, "solo")], current: 0 };
}
export function current(book: Book): Round {
  return book.rounds.find((r) => r.index === book.current) ?? book.rounds[0] ?? round(0, "solo");
}
export function nextRound(book: Book, first: Part = "mix"): Book {
  const index = ((book.rounds[0]?.index ?? 0) + 1) % TOTAL;
  return { ...book, current: index, rounds: [round(index, first), ...book.rounds].slice(0, 12) };
}
export function putRound(book: Book, r: Round): Book {
  return { ...book, rounds: book.rounds.map((old) => (old.index === r.index ? r : old)) };
}
function validReading(r: Reading | null): boolean {
  return (
    r === null ||
    (typeof r.text === "string" &&
      Array.isArray(r.pitches) &&
      r.pitches.length === 3 &&
      r.pitches.every((p) => Number.isInteger(p) && p >= 12 && p <= 119))
  );
}
export function selectedPitch(t: Take) {
  return t.pitch ?? t.reference ?? 60;
}
export function used(t: Take, ...aids: Aid[]) {
  return Array.from(new Set([...(t.aids ?? []), ...aids]));
}
export function keepReading(t: Take, pitches: number[]): Partial<Take> {
  const saved = { text: t.draft, pitches };
  if (!t.first) return { first: saved };
  return {
    revision: { ...saved, atCheck: { listening: !!t.aids?.length, shown: t.help } },
    revisions: (t.revisions ?? 0) + 1,
  };
}
function validTake(t: Take) {
  return (
    typeof t.draft === "string" &&
    typeof t.heard === "boolean" &&
    (t.reference === null || referencePitches.includes(t.reference)) &&
    (t.comparedOpening === undefined || typeof t.comparedOpening === "boolean") &&
    (t.pitch === undefined || referencePitches.includes(t.pitch)) &&
    (t.revisions === undefined || (Number.isInteger(t.revisions) && t.revisions >= 0)) &&
    (t.aids === undefined || (Array.isArray(t.aids) && t.aids.every((a) => listeningAids.includes(a)))) &&
    validReading(t.first) &&
    validReading(t.revision) &&
    (t.revision?.atCheck === undefined ||
      (typeof t.revision.atCheck.listening === "boolean" && typeof t.revision.atCheck.shown === "boolean")) &&
    typeof t.help === "boolean"
  );
}
export function readBook(storage?: Pick<Storage, "getItem">): Book {
  try {
    const raw = (storage ?? localStorage).getItem(FOLLOW_KEY);
    if (raw) {
      const book: Book = JSON.parse(raw);
      if (
        Array.isArray(book.rounds) &&
        book.rounds.length <= 12 &&
        book.rounds.some((r) => r.index === book.current) &&
        book.rounds.every(
          (r) =>
            Number.isInteger(r.index) &&
            r.index >= 0 &&
            r.index < TOTAL &&
            (r.score === undefined || r.score === 1 || r.score === 2 || r.score === CURRENT_SCORE) &&
            (r.first === "solo" || r.first === "mix") &&
            typeof r.reflection === "string" &&
            validTake(r.solo) &&
            validTake(r.mix),
        )
      )
        return book;
    }
  } catch {
    /* An interrupted save must not stop today's listening. */
  }
  return freshBook();
}
export function saveBook(book: Book, storage?: Pick<Storage, "setItem">) {
  try {
    (storage ?? localStorage).setItem(FOLLOW_KEY, JSON.stringify(book));
    return true;
  } catch {
    return false;
  }
}
/** A drawer left open in one tab can otherwise replace a newer book in another.
 * Keep the local edits available if saving fails or the stored book changed. */
export function saveCurrentBook(book: Book, previous: Book, storage?: Pick<Storage, "getItem" | "setItem">) {
  try {
    const target = storage ?? localStorage;
    const raw = target.getItem(FOLLOW_KEY);
    const stored = raw === null ? freshBook() : JSON.parse(raw);
    if (JSON.stringify(stored) !== JSON.stringify(previous)) return "conflict";
    return saveBook(book, target) ? null : "storage";
  } catch {
    return "storage";
  }
}
export function nextPart(r: Round): Part {
  const second = r.first === "solo" ? "mix" : "solo";
  return !r[r.first].first ? r.first : !r[second].first ? second : "mix";
}
export function summary(t: Take, name: (midi: number) => string = toneName) {
  return [
    t.first ? "First take" : "Draft",
    t.reference === null ? "no reference" : `last reference ${name(t.reference)}`,
    ...(t.comparedOpening ? ["compared the opening"] : []),
    ...(t.aids?.length
      ? [
          "After the take",
          ...t.aids.map((aid) => (aid === "reference after" ? "reference during revision" : aid)),
        ]
      : []),
    t.help ? "notes shown later" : "",
    t.revisions ? `${t.revisions} revision${t.revisions === 1 ? "" : "s"}` : "",
  ]
    .filter(Boolean)
    .join(" · ");
}
