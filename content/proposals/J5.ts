// Playable proposals from docs/decisions.md › Listen (Oak 2.0 W2) › J5.
import { defineProposal, type ProposalDef } from "./schema.ts";

export const J5_PROPOSALS: readonly ProposalDef[] = [
  defineProposal({
    id: "J5.brush-accents",
    area: "J5",
    title: "The brushes alternate stronger and softer strokes",
    listenFor: "Do the quieter brush strokes make the groove breathe?",
    source: 'docs/decisions.md › Listen (Oak 2.0 W2) › J5: brushes `.velocity("[.5 .35 .45 .35]")`',
    base: {
      kind: "song",
      song: "usong.J5",
      flavour: "flavour.jazz-soul",
    },
    edits: [
      {
        find: 'const snareIntro = s("sd ~ sd ~").n(2)',
        replace: 'const snareIntro = s("sd ~ sd ~").n(2).velocity("[.5 .35 .45 .35]")',
      },
      {
        find: 'const snareA = s("sd sd sd sd").n("2 0 2 0")',
        replace: 'const snareA = s("sd sd sd sd").n("2 0 2 0").velocity("[.5 .35 .45 .35]")',
      },
      {
        find: 'const snareSolo = s("<[~ sd ~ sd]!7 [~ sd [~ sd] [sd sd]]>").n(1)',
        replace:
          'const snareSolo = s("<[~ sd ~ sd]!7 [~ sd [~ sd] [sd sd]]>").n(1).velocity("[.5 .35 .45 .35]")',
      },
      {
        find: 'const snareOutro = s("<[sd sd sd sd]!7 ~>").n("2 0 2 0")',
        replace: 'const snareOutro = s("<[sd sd sd sd]!7 ~>").n("2 0 2 0").velocity("[.5 .35 .45 .35]")',
      },
    ],
    loop: {
      fromBar: 8,
      bars: 8,
    },
    authorNote:
      "Places the literal velocity pattern on the jazz-soul snare/brush constants; preserves their rhythms and sample indices.",
  }),
  defineProposal({
    id: "J5.light-kick",
    area: "J5",
    title: "The kick becomes quieter under the brushes",
    listenFor: "Do the brushes carry the groove more clearly with a softer kick?",
    source: "docs/decisions.md › Listen (Oak 2.0 W2) › J5: kick `.velocity(.3)`",
    base: {
      kind: "song",
      song: "usong.J5",
      flavour: "flavour.jazz-soul",
    },
    edits: [
      {
        find: 'const kickIntro = s("<~!4 [bd ~ bd ~]!4>")',
        replace: 'const kickIntro = s("<~!4 [bd ~ bd ~]!4>").velocity(.3)',
      },
      {
        find: 'const kickA = s("bd ~ bd ~")',
        replace: 'const kickA = s("bd ~ bd ~").velocity(.3)',
      },
      {
        find: 'const kickSolo = s("bd ~ bd ~")',
        replace: 'const kickSolo = s("bd ~ bd ~").velocity(.3)',
      },
      {
        find: 'const kickOutro = s("<[bd ~ bd ~]!7 bd>")',
        replace: 'const kickOutro = s("<[bd ~ bd ~]!7 bd>").velocity(.3)',
      },
    ],
    loop: {
      fromBar: 8,
      bars: 8,
    },
    authorNote: "Places the literal velocity on each jazz-soul kick constant.",
  }),
];
