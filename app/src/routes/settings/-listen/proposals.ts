// Settings › Listening pass › Proposed changes (spec docs/superpowers/specs/2026-11-26-feedback-design.md §3): the
// proposals of content/proposals, resolved against today's code, with the owner's Keep / Adopt / Neither. Pure.
import type { ProposalMark, ProposalVerdict } from "@oak/api";
import {
  type ExampleCode,
  type ProposalDef,
  type ResolvedProposal,
  resolveProposal,
} from "../../../../../content/proposals/index.ts";

export const PROPOSALS_UNIT = "Proposals";

export interface ProposalItem {
  def: ProposalDef;
  resolved: ResolvedProposal;
}

export type ProposalStatus = "unheard" | ProposalVerdict | "changed";

export const PROPOSAL_VERDICT_LABEL: Record<ProposalVerdict, string> = {
  keep: "Keep",
  adopt: "Adopt",
  neither: "Neither",
};
export const PROPOSAL_VERDICT_HINT: Record<ProposalVerdict, string> = {
  keep: "Now sounds better: leave it as it is",
  adopt: "Proposed sounds better: make the change",
  neither: "Both miss: say why in the note",
};

/** Every proposal resolved; examples come from the Listening pass's own list (`<lesson>@<example>` refs). */
export function proposalItems(
  defs: readonly ProposalDef[],
  examples: ReadonlyMap<string, ExampleCode>,
): ProposalItem[] {
  return defs.map((def) => ({ def, resolved: resolveProposal(def, (ref) => examples.get(ref) ?? null) }));
}

export function marksByRef(marks: readonly ProposalMark[]): Record<string, ProposalMark> {
  return Object.fromEntries(marks.map((m) => [m.ref, m]));
}

/** "changed": the code moved on since the verdict (either side), so the verdict no longer counts. */
export function proposalStatus(item: ProposalItem, mark: ProposalMark | undefined): ProposalStatus {
  if (!mark) return "unheard";
  if (item.resolved.status === "ready" && mark.hash !== item.resolved.hash) return "changed";
  return mark.verdict;
}

export interface ProposalCounts {
  /** Proposals still to be decided by ear (ready and unheard or changed). */
  open: number;
  decided: number;
  /** Ready to hear. */
  ready: number;
  /** Already in the code (adopted and applied): out of the queue. */
  applied: number;
  /** Their text no longer lands (a song changed under them). */
  broken: number;
}

export function proposalCounts(
  items: readonly ProposalItem[],
  marks: Readonly<Record<string, ProposalMark>>,
): ProposalCounts {
  const c: ProposalCounts = { open: 0, decided: 0, ready: 0, applied: 0, broken: 0 };
  for (const it of items) {
    if (it.resolved.status === "applied") c.applied += 1;
    else if (it.resolved.status === "broken") c.broken += 1;
    else {
      c.ready += 1;
      const s = proposalStatus(it, marks[it.def.id]);
      if (s === "unheard" || s === "changed") c.open += 1;
      else c.decided += 1;
    }
  }
  return c;
}

/** What the list shows: applied proposals leave it; with `openOnly`, so do decided ones. Course order kept. */
export function visibleProposals(
  items: readonly ProposalItem[],
  marks: Readonly<Record<string, ProposalMark>>,
  openOnly: boolean,
): ProposalItem[] {
  return items.filter((it) => {
    if (it.resolved.status === "applied") return false;
    if (!openOnly) return true;
    if (it.resolved.status === "broken") return true;
    const s = proposalStatus(it, marks[it.def.id]);
    return s === "unheard" || s === "changed";
  });
}

/** The next proposal after `id` still to be decided, wrapping to the top; null when none is left. */
export function nextOpen(
  items: readonly ProposalItem[],
  marks: Readonly<Record<string, ProposalMark>>,
  id: string | null,
): string | null {
  const ready = items.filter((it) => it.resolved.status === "ready");
  const start = id === null ? -1 : ready.findIndex((it) => it.def.id === id);
  for (let k = 1; k <= ready.length; k++) {
    const it = ready[(start + k + ready.length) % ready.length];
    if (!it || it.def.id === id) continue;
    const s = proposalStatus(it, marks[it.def.id]);
    if (s === "unheard" || s === "changed") return it.def.id;
  }
  return null;
}

/** "bars 5–12" (1-based, as the owner counts), or "from the top". */
export function loopLabel(loop: ProposalDef["loop"]): string {
  if (!loop) return "from the top";
  return loop.bars === 1 ? `bar ${loop.fromBar + 1}` : `bars ${loop.fromBar + 1}–${loop.fromBar + loop.bars}`;
}

/** Where the base code comes from, in words ("U03's song, pop", "Band two-chord-vamp, funk", …). */
export function baseLabel(def: ProposalDef): string {
  const b = def.base;
  const flavour = (f: string) => f.replace(/^flavour\./, "");
  switch (b.kind) {
    case "song":
      return `${b.song.replace(/^usong\./, "")} song, ${flavour(b.flavour)}`;
    case "band":
      return `Band ${b.band.replace(/^band\./, "")}, ${flavour(b.flavour)}`;
    case "example":
      return `${b.lessonId} example ${b.exampleId}`;
    case "code":
      return "drill sound";
  }
}
