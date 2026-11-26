// Proposed sound changes the owner decides by ear (spec docs/superpowers/specs/2026-11-26-feedback-design.md §3).
//
// The "Listen" list in docs/decisions.md holds changes reviewers proposed with exact code and nobody heard. Each
// becomes a ProposalDef here: the code that plays now (`base`, read live from the song, Band or lesson so it is
// never a stale copy), exact edits on it (`edits`), and where to listen (`loop`). Settings › Listening pass plays
// "Now" against "Proposed" and the owner answers Keep, Adopt or Neither. Adopting records a verdict only: Claude
// applies adopted proposals to the song builders in a batch (`bun run proposals`), after which a proposal reads as
// "applied" (its edits are already in the code) and drops out of the queue.
import type { BandId, FlavourId, KeySpec, MeterId, UnitSongId } from "@oak/content-kit";

/** Where the code that plays now comes from. */
export type ProposalBase =
  /** One flavour of a unit song (`UnitSongDef.code[flavour]`), at the song's tempo, key and meter. */
  | { kind: "song"; song: UnitSongId; flavour: FlavourId }
  /** One flavour of a Band (`BandDef.code[flavour]`), `{{key}}`/`{{bpm}}` filled with `key`/`bpm` below. */
  | { kind: "band"; band: BandId; flavour: FlavourId; key: KeySpec; bpm: number }
  /** A lesson step's example (`LessonDef.steps[].example`, ref `<lessonId>@<exampleId>`), at the lesson's key. */
  | { kind: "example"; lessonId: string; exampleId: string; bpm: number }
  /**
   * Code that lives in TypeScript, not content (a drill family's stimulus): copied here, so "applied" cannot be
   * read from the source. Use only when nothing above fits.
   */
  | { kind: "code"; code: string; bpm: number; key: KeySpec | null; meter: MeterId; bars: number };

/** One exact replacement. `find` must occur exactly once in the base code. */
export interface ProposalEdit {
  find: string;
  replace: string;
}

export interface ProposalDef {
  /** `<area>.<kebab-slug>`, e.g. `U03.hats-alternate`. Unique. */
  id: string;
  /** Where it belongs, for grouping: a unit song id (`U03`), `Bands`, `Drills`, `Lessons`. */
  area: string;
  /** What changes, in plain words the owner reads before listening ("The hi-hats alternate two samples"). */
  title: string;
  /** What to listen for, one sentence, sound-first ("Do the hats sound less like a machine?"). */
  listenFor: string;
  /** Where it was proposed: `docs/decisions.md` › Listen › the paragraph's label, plus the decision number if any. */
  source: string;
  base: ProposalBase;
  /** Applied in order, each to the result of the one before. At least one. */
  edits: ProposalEdit[];
  /** The bars to loop, 0-based from the start of the code (`fromBar`), and how many. `null`: from the top. */
  loop: { fromBar: number; bars: number } | null;
  /** Anything the author had to decide that the proposal did not say (which flavour stands for "pop/indie", …). */
  authorNote?: string;
}

const ID = /^[A-Z][A-Za-z0-9]*\.[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Checks the shape; content tests check that every edit lands (proposals.test.ts). */
export function defineProposal(def: ProposalDef): ProposalDef {
  if (!ID.test(def.id)) throw new Error(`proposal ${def.id}: id must look like U03.hats-alternate`);
  if (!def.id.startsWith(`${def.area}.`)) throw new Error(`proposal ${def.id}: id must start with its area`);
  for (const [k, v] of [
    ["title", def.title],
    ["listenFor", def.listenFor],
    ["source", def.source],
  ] as const)
    if (v.trim().length === 0) throw new Error(`proposal ${def.id}: ${k} is empty`);
  if (def.edits.length === 0) throw new Error(`proposal ${def.id}: no edits`);
  for (const e of def.edits) {
    if (e.find.length === 0) throw new Error(`proposal ${def.id}: an edit finds nothing`);
    if (e.find === e.replace) throw new Error(`proposal ${def.id}: an edit changes nothing`);
  }
  if (def.loop && (def.loop.fromBar < 0 || def.loop.bars < 1))
    throw new Error(`proposal ${def.id}: loop must start at bar 0 or later and last a bar or more`);
  return def;
}
