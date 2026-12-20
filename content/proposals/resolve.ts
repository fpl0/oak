// Turns a ProposalDef into the two codes Settings › Listening pass plays, and says whether the proposal is still to
// be heard (`ready`), already in the code (`applied`), or no longer lands (`broken`). Pure and isomorphic: the base
// code comes from the content registries, and a lesson example through the caller's lookup (the app has the
// lessons loaded already; tests read them from disk).
import type { KeySpec, MeterId } from "@oak/content-kit";
import { bandCodeAt, bands } from "../bands/index.ts";
import { unitSongs } from "../unit-songs/index.ts";
import type { ProposalDef } from "./schema.ts";

export interface ExampleCode {
  code: string;
  bars: number;
  key: KeySpec | null;
  meter: MeterId;
}
/** `<lessonId>@<exampleId>` → the example, or null when there is no such example. */
export type ExampleLookup = (ref: string) => ExampleCode | null;

interface Played {
  code: string;
  bpm: number;
  key: KeySpec | null;
  meter: MeterId;
  /** Length of the whole code in bars. */
  bars: number;
}

export type ResolvedProposal =
  | ({ status: "ready"; id: string; before: string; after: string; hash: string } & Omit<Played, "code">)
  | { status: "applied"; id: string }
  | { status: "broken"; id: string; reason: string };

/** FNV-1a over a string, 8 hex digits (the Listening pass's `codeHash`). */
export function proposalHash(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}

function occurrences(text: string, find: string): number {
  let n = 0;
  for (let i = text.indexOf(find); i !== -1; i = text.indexOf(find, i + find.length)) n += 1;
  return n;
}

function baseOf(def: ProposalDef, example: ExampleLookup): Played | string {
  const b = def.base;
  switch (b.kind) {
    case "song": {
      const song = unitSongs.find((s) => s.id === b.song);
      if (!song) return `no unit song ${b.song}`;
      const code = song.code[b.flavour];
      if (!code) return `${b.song} has no ${b.flavour}`;
      const bars = song.sections.reduce((n, s) => n + s.bars, 0);
      return { code, bpm: song.bpm, key: song.key, meter: song.meter, bars };
    }
    case "band": {
      const band = bands.find((x) => x.id === b.band);
      if (!band) return `no Band ${b.band}`;
      if (!band.code[b.flavour]) return `${b.band} has no ${b.flavour}`;
      const code = bandCodeAt(band, b.flavour, () => true)
        .replaceAll("{{key}}", `${b.key.tonic}4:${b.key.mode.trim().replace(/\s+/g, ":")}`)
        .replaceAll("{{bpm}}", String(b.bpm));
      return { code, bpm: b.bpm, key: b.key, meter: "4/4", bars: band.bars };
    }
    case "example": {
      const ex = example(`${b.lessonId}@${b.exampleId}`);
      if (!ex) return `no example ${b.lessonId}@${b.exampleId}`;
      return { code: ex.code, bpm: b.bpm, key: ex.key, meter: ex.meter, bars: ex.bars };
    }
    case "code":
      return { code: b.code, bpm: b.bpm, key: b.key, meter: b.meter, bars: b.bars };
  }
}

export function resolveProposal(def: ProposalDef, example: ExampleLookup = () => null): ResolvedProposal {
  const base = baseOf(def, example);
  if (typeof base === "string") return { status: "broken", id: def.id, reason: base };
  let after = base.code;
  let landed = 0;
  let already = 0;
  for (const [i, e] of def.edits.entries()) {
    const n = occurrences(after, e.find);
    if (n === 1) {
      after = after.replace(e.find, () => e.replace);
      landed += 1;
    } else if (n === 0 && after.includes(e.replace)) {
      already += 1;
    } else {
      return {
        status: "broken",
        id: def.id,
        reason: `edit ${i + 1} finds its text ${n} times (it must be exactly once)`,
      };
    }
  }
  if (already === def.edits.length) return { status: "applied", id: def.id };
  if (already > 0)
    return { status: "broken", id: def.id, reason: `${already} of ${def.edits.length} edits are already in` };
  if (landed !== def.edits.length) return { status: "broken", id: def.id, reason: "not every edit landed" };
  const { code: before, ...rest } = base;
  return {
    status: "ready",
    id: def.id,
    before,
    after,
    hash: proposalHash(`${before}\u0000${after}`),
    ...rest,
  };
}
