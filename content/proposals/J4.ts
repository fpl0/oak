// Playable proposals from docs/decisions.md › Listen (Oak 2.0 W2) › J4.
import { defineProposal, type ProposalDef } from "./schema.ts";

export const J4_PROPOSALS: readonly ProposalDef[] = [
  defineProposal({
    id: "J4.short-funk-bass",
    area: "J4",
    title: "The funk bass notes stop earlier",
    listenFor: "Does the shorter bass leave the fast groove clearer?",
    source: "docs/decisions.md › Listen (Oak 2.0 W2) › J4: funk bass `.clip(.8)`",
    base: {
      kind: "song",
      song: "usong.J4",
      flavour: "flavour.funk",
    },
    edits: [
      {
        find: 'bass: arrange([4, bassIntro], [12, bassHead], [12, bassHead2], [12, bassSolo], [8, bassBridge], [12, bassHead3], [4, bassOutro]).swingBy(1/3, 4).s("fingerbass").lpf(850).gain(.73)',
        replace:
          'bass: arrange([4, bassIntro], [12, bassHead], [12, bassHead2], [12, bassSolo], [8, bassBridge], [12, bassHead3], [4, bassOutro]).swingBy(1/3, 4).s("fingerbass").lpf(850).gain(.73).clip(.8)',
      },
    ],
    loop: {
      fromBar: 4,
      bars: 8,
    },
    authorNote: "Applies the literal clip to the whole funk bass track.",
  }),
];
