// Playable proposals from docs/decisions.md › Listen (Oak 2.0 W2) › U12.
import { defineProposal, type ProposalDef } from "./schema.ts";

export const U12_PROPOSALS: readonly ProposalDef[] = [
  defineProposal({
    id: "U12.pad-waits",
    area: "U12",
    title: "The pad waits through the first two choruses",
    listenFor: "Do the early choruses sound clearer without the pad?",
    source: "docs/decisions.md › Listen (Oak 2.0 W2) › U12: `padChorus` → `silence` in chorus1–2",
    base: {
      kind: "song",
      song: "usong.U12",
      flavour: "flavour.pop",
    },
    edits: [
      {
        find: 'pad: arrange([4, padIntro], [8, silence], [8, padChorus], [8, silence], [8, padChorus], [8, padBridge], [4, silence], [8, padChorus], [4, silence], [1, padOutro]).s("strings").attack(.3).release(.6).gain(.1).pan(.5).room(.25)',
        replace:
          'pad: arrange([4, padIntro], [8, silence], [8, silence], [8, silence], [8, silence], [8, padBridge], [4, silence], [8, padChorus], [4, silence], [1, padOutro]).s("strings").attack(.3).release(.6).gain(.1).pan(.5).room(.25)',
      },
    ],
    loop: {
      fromBar: 12,
      bars: 8,
    },
    authorNote: "Heard in pop as the representative flavour; the same idea applies to every flavour.",
  }),
  defineProposal({
    id: "U12.verse-ghosts",
    area: "U12",
    title: "Soft snare notes answer the backbeat",
    listenFor: "Do the soft snare notes make the verse move more easily?",
    source:
      'docs/decisions.md › Listen (Oak 2.0 W2) › U12: `snareVerse = s("~ [sd ~ ~ sd] ~ [sd ~ ~ sd]").velocity("1 [1 0 0 .3] 1 [1 0 0 .3]")`',
    base: {
      kind: "song",
      song: "usong.U12",
      flavour: "flavour.pop",
    },
    edits: [
      {
        find: 'const snareVerse = s("<[~ sd ~ sd]!7 [~ sd ~ [sd sd]]>")',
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
