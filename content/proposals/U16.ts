// Playable proposals from docs/decisions.md › Listen (Oak 2.0 W2) › U16.
import { defineProposal, type ProposalDef } from "./schema.ts";

export const U16_PROPOSALS: readonly ProposalDef[] = [
  defineProposal({
    id: "U16.verse-ghosts",
    area: "U16",
    title: "Soft snare notes answer the backbeat",
    listenFor: "Do the soft snare notes make the verse move more easily?",
    source: "docs/decisions.md › Listen (Oak 2.0 W2) › U16: ghosts as U12",
    base: {
      kind: "song",
      song: "usong.U16",
      flavour: "flavour.pop",
    },
    edits: [
      {
        find: 'const snareVerse = s("<[~ rim ~ rim]!7 [~ rim ~ [sd sd]]>")',
        replace: 'const snareVerse = s("~ [sd ~ ~ sd] ~ [sd ~ ~ sd]").velocity("1 [1 0 0 .3] 1 [1 0 0 .3]")',
      },
    ],
    loop: {
      fromBar: 4,
      bars: 8,
    },
    authorNote:
      "Pop represents pop, indie and jazz-soul. Uses the exact snareVerse expression from U12, including its replacement of the old fill.",
  }),
];
