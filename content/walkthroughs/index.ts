// The walkthroughs (spec docs/superpowers/specs/2026-11-26-walkthroughs-design.md §5.1): one folder per walkthrough,
// content/walkthroughs/<slug>/def.ts, each validated by `defineWalkthrough` when it is imported. Isomorphic: no fs.
// Only Oak's writing and facts about each video live here; its local files are in ~/.oak/walkthroughs/<id>/.
import type { WalkthroughDef, WalkthroughId } from "@oak/content-kit";
import { SAMPLE_WALKTHROUGH } from "./_sample/def.ts";

export const walkthroughs: readonly WalkthroughDef[] = Object.freeze([SAMPLE_WALKTHROUGH]);

export const walkthroughById: ReadonlyMap<WalkthroughId, WalkthroughDef> = new Map(
  walkthroughs.map((w) => [w.id, w]),
);
