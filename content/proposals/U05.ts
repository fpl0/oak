// Playable proposals from docs/decisions.md › Listen (Oak 2.0 W2) › U05.
import { defineProposal, type ProposalDef } from "./schema.ts";

export const U05_PROPOSALS: readonly ProposalDef[] = [
  defineProposal({
    id: "U05.pad-waits",
    area: "U05",
    title: "The pad waits until the second chorus",
    listenFor: "Does the first chorus feel clearer without the held pad?",
    source: "docs/decisions.md › Listen (Oak 2.0 W2) › U05: `padChorus` → `silence` in chorus1",
    base: {
      kind: "song",
      song: "usong.U05",
      flavour: "flavour.pop",
    },
    edits: [
      {
        find: 'pad: arrange([4, padIntro], [8, silence], [4, padPrechorus], [8, padChorus], [8, silence], [8, padBridge], [8, padChorus], [4, padOutro], [1, silence]).s("strings").attack(.3).release(.6).gain(.11).pan(.5).room(.25)',
        replace:
          'pad: arrange([4, padIntro], [8, silence], [4, padPrechorus], [8, silence], [8, silence], [8, padBridge], [8, padChorus], [4, padOutro], [1, silence]).s("strings").attack(.3).release(.6).gain(.11).pan(.5).room(.25)',
      },
    ],
    loop: {
      fromBar: 16,
      bars: 8,
    },
    authorNote: "Uses the exact parenthetical change: only chorus1 loses its pad; other sections stay.",
  }),
  defineProposal({
    id: "U05.acid-gaps",
    area: "U05",
    title: "The acid bass leaves more gaps",
    listenFor: "Does the new bass rhythm leave the kick clearer?",
    source: "docs/decisions.md › Listen (Oak 2.0 W2) › U05: electronic as U01: acid cell",
    base: {
      kind: "song",
      song: "usong.U05",
      flavour: "flavour.electronic",
    },
    edits: [
      {
        find: 'const bassChorus = note("<[c2 ~ c2 c3 c2 ~ c2 ~ c2 ~ c3 c2 c2 ~ ~ c2] [g2 ~ g2 g3 g2 ~ g2 ~ g2 ~ g3 g2 g2 ~ ~ g2] [a2 ~ a2 a3 a2 ~ a2 ~ a2 ~ a3 a2 a2 ~ ~ a2] [f2 ~ f2 f3 f2 ~ f2 ~ f2 ~ f3 f2 f2 ~ ~ f2] [c2 ~ c2 c3 c2 ~ c2 ~ c2 ~ c3 c2 c2 ~ ~ c2] [g2 ~ g2 g3 g2 ~ g2 ~ g2 ~ g3 g2 g2 ~ ~ g2] [a2 ~ a2 a3 a2 ~ a2 ~ a2 ~ a3 a2 a2 ~ ~ a2] [f2 ~ f2 f3 f2 ~ f2 ~ f2 ~ f3 f2 f2 ~ ~ f2]>").s("sawtooth").lpq(12).ftype("ladder").lpenv("<3 1.5 2 4>*8").lpd(.14).lps(0).decay(.2).sustain(.4)',
        replace:
          'const bassChorus = note("<[c2 ~ c3 c2 ~ c2 c3 c2 ~ c2 c3 c2 ~ c2 c3 c2] [g2 ~ g3 g2 ~ g2 g3 g2 ~ g2 g3 g2 ~ g2 g3 g2] [a2 ~ a3 a2 ~ a2 a3 a2 ~ a2 a3 a2 ~ a2 a3 a2] [f2 ~ f3 f2 ~ f2 f3 f2 ~ f2 f3 f2 ~ f2 f3 f2] [c2 ~ c3 c2 ~ c2 c3 c2 ~ c2 c3 c2 ~ c2 c3 c2] [g2 ~ g3 g2 ~ g2 g3 g2 ~ g2 g3 g2 ~ g2 g3 g2] [a2 ~ a3 a2 ~ a2 a3 a2 ~ a2 a3 a2 ~ a2 a3 a2] [f2 ~ f3 f2 ~ f2 f3 f2 ~ f2 f3 f2 ~ f2 f3 f2]>").s("sawtooth").lpq(12).ftype("ladder").lpenv("<3 1.5 2 4>*8").lpd(.14).lps(0).decay(.2).sustain(.4)',
      },
    ],
    loop: {
      fromBar: 16,
      bars: 8,
    },
    authorNote: "Uses the literal U01 cell at each full acid cell.",
  }),
  defineProposal({
    id: "U05.short-sub",
    area: "U05",
    title: "The sine bass fades sooner",
    listenFor: "Does the shorter low end make the groove clearer?",
    source: "docs/decisions.md › Listen (Oak 2.0 W2) › U05: electronic as U01: `.decay(.3).sustain(0)`",
    base: {
      kind: "song",
      song: "usong.U05",
      flavour: "flavour.electronic",
    },
    edits: [
      {
        find: 'const bassIntro = note("<[c2@8] [g2@8] [a2@8] [f2@8]>").s("sine").decay(1.2).sustain(.7).postgain(.5)',
        replace:
          'const bassIntro = note("<[c2@8] [g2@8] [a2@8] [f2@8]>").s("sine").decay(.3).sustain(0).postgain(.5)',
      },
      {
        find: 'const bassVerse = note("<[c2@6 c2@4 c2@6] [g2@6 g2@4 g2@6] [a2@6 a2@4 a2@6] [f2@6 f2@4 f2@6] [c2@6 c2@4 c2@6] [g2@6 g2@4 g2@6] [a2@6 a2@4 a2@6] [f2@6 f2@4 f2@6]>").s("sine").decay(1.2).sustain(.7).postgain(.5)',
        replace:
          'const bassVerse = note("<[c2@6 c2@4 c2@6] [g2@6 g2@4 g2@6] [a2@6 a2@4 a2@6] [f2@6 f2@4 f2@6] [c2@6 c2@4 c2@6] [g2@6 g2@4 g2@6] [a2@6 a2@4 a2@6] [f2@6 f2@4 f2@6]>").s("sine").decay(.3).sustain(0).postgain(.5)',
      },
      {
        find: 'const bassVerse2 = note("<[c2@6 c2@4 c2@6] [b1@6 b1@4 b1@6] [a2@6 a2@4 a2@6] [f2@6 f2@4 f2@6] [c2@6 c2@4 c2@6] [b1@6 b1@4 b1@6] [a2@6 a2@4 a2@6] [f2@6 f2@4 f2@6]>").s("sine").decay(1.2).sustain(.7).postgain(.5)',
        replace:
          'const bassVerse2 = note("<[c2@6 c2@4 c2@6] [b1@6 b1@4 b1@6] [a2@6 a2@4 a2@6] [f2@6 f2@4 f2@6] [c2@6 c2@4 c2@6] [b1@6 b1@4 b1@6] [a2@6 a2@4 a2@6] [f2@6 f2@4 f2@6]>").s("sine").decay(.3).sustain(0).postgain(.5)',
      },
      {
        find: 'const bassOutro = note("<[c2@8] [a2@8] [g2@8] [c2@8]>").s("sine").decay(1.2).sustain(.7).postgain(.5)',
        replace:
          'const bassOutro = note("<[c2@8] [a2@8] [g2@8] [c2@8]>").s("sine").decay(.3).sustain(0).postgain(.5)',
      },
      {
        find: 'const bassOutro2 = note("c2").s("sine").decay(1.2).sustain(.7).postgain(.5)',
        replace: 'const bassOutro2 = note("c2").s("sine").decay(.3).sustain(0).postgain(.5)',
      },
    ],
    loop: {
      fromBar: 4,
      bars: 8,
    },
    authorNote: "Shortens constant sine envelopes; preserves postgain and the mixed bridge envelope.",
  }),
];
