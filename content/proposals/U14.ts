// Playable proposals from docs/decisions.md › Listen (Oak 2.0 W2) › U14.
import { defineProposal, type ProposalDef } from "./schema.ts";

export const U14_PROPOSALS: readonly ProposalDef[] = [
  defineProposal({
    id: "U14.outro-chord-space",
    area: "U14",
    title: "The outro chords wait for four bars",
    listenFor: "Does the quiet opening make the outro feel more spacious?",
    source:
      'docs/decisions.md › Listen (Oak 2.0 W2) › U14: `chordsOutro` resting in outro bars 1–4 (`"<~!4 …>"`)',
    base: {
      kind: "song",
      song: "usong.U14",
      flavour: "flavour.pop",
    },
    edits: [
      {
        find: 'const chordsOutro = n("<[0,2,4] [0,3,5] [0,2,4] [0,3,5] [0,2,4] [0,3,5] [0,2,4] [0,2,4]>").struct("<[~ x ~ x ~ ~ x ~]!7 x>").s("piano")',
        replace:
          'const chordsOutro = n("<~!4 [0,2,4] [0,3,5] [0,2,4] [0,2,4]>").struct("<[~ x ~ x ~ ~ x ~]!7 x>").s("piano")',
      },
    ],
    loop: {
      fromBar: 56,
      bars: 8,
    },
    authorNote:
      "Uses the proposed four rests, then preserves the existing last four chord bars and their rhythm.",
  }),
  defineProposal({
    id: "U14.verse-ghosts",
    area: "U14",
    title: "Soft snare notes answer the backbeat",
    listenFor: "Do the soft snare notes make the verse move more easily?",
    source: "docs/decisions.md › Listen (Oak 2.0 W2) › U14: ghosts as U12",
    base: {
      kind: "song",
      song: "usong.U14",
      flavour: "flavour.pop",
    },
    edits: [
      {
        find: 'const snareVerse = s("<[~ sd ~ sd]!7 [~ sd ~ [sd sd]]>")',
        replace: 'const snareVerse = s("~ [sd ~ ~ sd] ~ [sd ~ ~ sd]").velocity("1 [1 0 0 .3] 1 [1 0 0 .3]")',
      },
    ],
    loop: {
      fromBar: 8,
      bars: 8,
    },
    authorNote:
      "Pop represents pop, indie and jazz-soul. Uses the exact snareVerse expression from U12, including its replacement of the old fill.",
  }),
];
