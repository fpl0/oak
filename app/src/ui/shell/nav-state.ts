// The guided gym begins at U07. The Album is already available through
// Studio, even before a learner releases a course project.
import type { NavId } from "../../lib/nav.ts";

export interface NavGate {
  /** The toolbox row that opens it (content/toolbox.ts). */
  unlock: string;
  /** When it opens, as a short clause after the label. */
  opens: string;
}

export const NAV_GATES: Readonly<Partial<Record<NavId, NavGate>>> = {
  transcribe: { unlock: "tb.feature.transcribe", opens: "the Transcription Gym opens with U07 · Melody" },
};

export interface NavItemState {
  /** Not opened yet (the item stays reachable). */
  pending: boolean;
  /** Tooltip and accessible name. */
  label: string;
}

/**
 * The rail state of one item. While the unlock list has not loaded (`ready` false) nothing is marked, so the
 * rail never flashes a lock at a learner who has the item.
 */
export function navItemState(
  id: NavId,
  label: string,
  unlocked: ReadonlySet<string>,
  ready: boolean,
): NavItemState {
  const gate = NAV_GATES[id];
  if (!gate || !ready || unlocked.has(gate.unlock)) return { pending: false, label };
  return { pending: true, label: `${label}: ${gate.opens}` };
}
