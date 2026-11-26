// Playable proposals from docs/decisions.md › Listen (Oak 2.0 W2) › U13.
import { defineProposal, type ProposalDef } from "./schema.ts";

export const U13_PROPOSALS: readonly ProposalDef[] = [
  defineProposal({
    id: "U13.sparse-chorus-chords",
    area: "U13",
    title: "The chorus chord lands only on beat one",
    listenFor: "Does the held space make the tune easier to follow?",
    source: 'docs/decisions.md › Listen (Oak 2.0 W2) › U13: `chordsChorus` `struct("x ~ ~ ~")`',
    base: {
      kind: "song",
      song: "usong.U13",
      flavour: "flavour.pop",
    },
    edits: [
      {
        find: 'const chordsChorus = note("<[[f3,a3,c4,d4] ~@5 [f3,a3,c4,d4] ~@3 [f3,a3,c4,d4] ~@5] [[f3,g3,b3,d4] ~@5 [f3,g3,b3,d4] ~@3 [f3,g3,b3,d4] ~@5]>").velocity("[.85 1@5 .85 1@3 .85 1@5]")',
        replace:
          'const chordsChorus = note("<[[f3,a3,c4,d4] ~@5 [f3,a3,c4,d4] ~@3 [f3,a3,c4,d4] ~@5] [[f3,g3,b3,d4] ~@5 [f3,g3,b3,d4] ~@3 [f3,g3,b3,d4] ~@5]>").velocity("[.85 1@5 .85 1@3 .85 1@5]").struct("x ~ ~ ~")',
      },
    ],
    loop: {
      fromBar: 13,
      bars: 8,
    },
    authorNote:
      "Pop represents every flavour. Adds the literal struct to Oak’s shared chorus chord constant in the opening listen; learner takes remain unchanged.",
  }),
];
