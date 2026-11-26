// U03 "Home in three keys": proposals from docs/decisions.md › Listen (Oak 2.0 W2) › U03.
import { defineProposal, type ProposalDef } from "./schema.ts";

export const U03_PROPOSALS: readonly ProposalDef[] = [
  defineProposal({
    id: "U03.hats-alternate",
    area: "U03",
    title: "The verse hi-hats alternate between two hat samples",
    listenFor: "Do the eighth-note hats sound less like one machine repeating?",
    source: 'docs/decisions.md › Listen (Oak 2.0 W2) › U03: pop/indie hats `.n("0 1")`',
    base: { kind: "song", song: "usong.U03", flavour: "flavour.pop" },
    edits: [
      {
        find: 'const hatsVerse = s("hh*8").velocity("[1 .86 .94 .86]*2")',
        replace: 'const hatsVerse = s("hh*8").n("0 1").velocity("[1 .86 .94 .86]*2")',
      },
    ],
    loop: { fromBar: 4, bars: 8 },
    authorNote: "Heard on pop's first verse only; indie takes the same edit if adopted.",
  }),
];
