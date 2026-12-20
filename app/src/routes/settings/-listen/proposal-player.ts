// Plays a proposal as Now against Proposed (spec docs/superpowers/specs/2026-11-26-feedback-design.md §3): two
// hidden pattern players, one per side, each looping the proposal's bars. Pressing a side stops the other and starts
// the loop again from its first bar, so both are always heard from the same place. One proposal at a time; the
// playback coordinator stops it when anything else starts (and the panic stop stops it).
import type { KeySpec, LintContext, MeterId, UnlockableId } from "@oak/content-kit";
import type { OakStrudel, PatternPlayer } from "@oak/strudel";
import { bpmToCps } from "@oak/theory";
import { create } from "zustand";
import { toolbox } from "../../../../../content/toolbox.ts";
import { getOak } from "../../../lib/oak.ts";
import { useShell } from "../../../lib/shell-store.ts";

export type Side = "now" | "proposed";

export interface ProposalSound {
  id: string;
  hash: string;
  before: string;
  after: string;
  bpm: number;
  key: KeySpec | null;
  meter: MeterId;
  bars: number;
  loop: { fromBar: number; bars: number } | null;
  /** Band and song code lint as the `band` profile; examples and drill code as `content`. */
  profile: "band" | "content";
}

export interface ProposalPlayerState {
  /** The proposal and side playing now. */
  playing: { id: string; side: Side } | null;
  /** The side being loaded. */
  loading: { id: string; side: Side } | null;
  /** Why the last play did not start, by proposal. */
  errors: Record<string, string>;
}

export const useProposalPlayer = create<ProposalPlayerState>(() => ({
  playing: null,
  loading: null,
  errors: {},
}));

const ALL_UNLOCKED: ReadonlySet<UnlockableId> = new Set(toolbox.map((t) => t.id as UnlockableId));
const players: Partial<Record<Side, PatternPlayer>> = {};
const loaded: Partial<Record<Side, string>> = {};
let unsubscribe: (() => void) | null = null;
let generation = 0;
const LABEL = "Proposal: ";

function playerFor(oak: OakStrudel, side: Side): PatternPlayer {
  let p = players[side];
  if (!p) {
    p = oak.createPatternPlayer();
    players[side] = p;
  }
  // The coordinator stops a side when another source starts (and on panic stop): reflect that.
  unsubscribe ??= oak.coordinator.subscribe(() => {
    const now = useProposalPlayer.getState().playing;
    if (now && !players[now.side]?.playing) {
      useProposalPlayer.setState({ playing: null });
      const np = useShell.getState().nowPlaying;
      if (np?.label.startsWith(LABEL)) useShell.getState().setNowPlaying(null);
    }
  });
  return p;
}

export function stopProposal(): void {
  generation++;
  players.now?.stop();
  players.proposed?.stop();
  useProposalPlayer.setState({ playing: null, loading: null });
  const np = useShell.getState().nowPlaying;
  if (np?.label.startsWith(LABEL)) useShell.getState().setNowPlaying(null);
}

/** Plays one side of a proposal from the first bar of its loop; the other side stops. */
export async function playSide(sound: ProposalSound, side: Side, title: string): Promise<void> {
  const my = ++generation;
  players.now?.stop();
  players.proposed?.stop();
  useProposalPlayer.setState((s) => ({
    playing: null,
    loading: { id: sound.id, side },
    errors: { ...s.errors, [sound.id]: "" },
  }));
  try {
    const oak = await getOak();
    if (my !== generation) return;
    const other: Side = side === "now" ? "proposed" : "now";
    players[other]?.stop();
    const p = playerFor(oak, side);
    p.stop();
    const code = side === "now" ? sound.before : sound.after;
    const tag = `${sound.id}#${sound.hash}`;
    if (loaded[side] !== tag) {
      delete loaded[side];
      const lint: LintContext = {
        profile: sound.profile,
        unlocked: ALL_UNLOCKED,
        allowPreview: true,
        meter: sound.meter,
        key: sound.key,
      };
      const outcome = await p.load(code, {
        bars: Math.max(1, Math.min(64, sound.bars)),
        cps: bpmToCps(sound.bpm, sound.meter),
        lint,
      });
      if (my !== generation) return;
      if (!outcome.ok) {
        const first = outcome.diagnostics.find((d) => d.severity === "error") ?? outcome.diagnostics[0];
        throw new Error(first?.message ?? "Oak could not run this code.");
      }
      loaded[side] = tag;
    }
    p.setLoop(sound.loop ?? { fromBar: 0, bars: Math.max(1, Math.min(64, sound.bars)) });
    await p.play();
    if (my !== generation) {
      if (useProposalPlayer.getState().playing?.side !== side) p.stop();
      return;
    }
    useProposalPlayer.setState({ playing: { id: sound.id, side }, loading: null });
    useShell.getState().setNowPlaying({
      label: `${LABEL}${title} (${side === "now" ? "now" : "proposed"})`,
      stop: stopProposal,
    });
  } catch (e) {
    if (my !== generation) return;
    useProposalPlayer.setState((s) => ({
      loading: null,
      playing: null,
      errors: { ...s.errors, [sound.id]: e instanceof Error ? e.message : String(e) },
    }));
  }
}

/** Tests and HMR. */
export function disposeProposalPlayer(): void {
  generation++;
  unsubscribe?.();
  unsubscribe = null;
  for (const side of ["now", "proposed"] as const) {
    players[side]?.dispose();
    delete players[side];
    delete loaded[side];
  }
  useProposalPlayer.setState({ playing: null, loading: null, errors: {} });
}
