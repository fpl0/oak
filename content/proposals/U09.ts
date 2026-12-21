// Playable proposals from docs/decisions.md › Listen (Oak 2.0 W2) › U09.
import { defineProposal, type ProposalDef } from "./schema.ts";

export const U09_PROPOSALS: readonly ProposalDef[] = [
  defineProposal({
    id: "U09.acid-gaps",
    area: "U09",
    title: "The acid bass leaves more gaps",
    listenFor: "Does the new bass rhythm make room for the kick?",
    source: "docs/decisions.md › Listen (Oak 2.0 W2) › U09: acid `[r ~ r+7 r ~ r r+7 r ~ r r+7 r ~ r r+7 r]`",
    base: {
      kind: "song",
      song: "usong.U09",
      flavour: "flavour.electronic",
    },
    edits: [
      {
        find: 'const bassChorus = note("<[f1 ~ f1 f2 f1 ~ f1 f1 f1 ~ f2 f1 f1 ~ f1 f1] [g1 ~ g1 g2 g1 ~ g1 g1 g1 ~ g2 g1 g1 ~ g1 g1] [c2 ~ c2 c3 c2 ~ c2 c2 c2 ~ c3 c2 c2 ~ c2 c2] [c2 ~ c2 c3 c2 ~ c2 c2 c2 ~ c3 c2 c2 ~ c2 c2] [f1 ~ f1 f2 f1 ~ f1 f1 f1 ~ f2 f1 f1 ~ f1 f1] [g1 ~ g1 g2 g1 ~ g1 g1 g1 ~ g2 g1 g1 ~ g1 g1] [c2 ~ c2 c3 c2 ~ c2 c2 c2 ~ c3 c2 c2 ~ c2 c2] [c2 ~ c2 c3 c2 ~ c2 c2 c2 ~ c3 c2 c2 ~ c2 c2]>").s("sawtooth").lpq(12).ftype("ladder").lpenv("<3 1.5 2 4>*8").lpd(.14).lps(0).decay(.2).sustain(.4)',
        replace:
          'const bassChorus = note("<[f1 ~ f2 f1 ~ f1 f2 f1 ~ f1 f2 f1 ~ f1 f2 f1] [g1 ~ g2 g1 ~ g1 g2 g1 ~ g1 g2 g1 ~ g1 g2 g1] [c2 ~ c3 c2 ~ c2 c3 c2 ~ c2 c3 c2 ~ c2 c3 c2] [c2 ~ c3 c2 ~ c2 c3 c2 ~ c2 c3 c2 ~ c2 c3 c2] [f1 ~ f2 f1 ~ f1 f2 f1 ~ f1 f2 f1 ~ f1 f2 f1] [g1 ~ g2 g1 ~ g1 g2 g1 ~ g1 g2 g1 ~ g1 g2 g1] [c2 ~ c3 c2 ~ c2 c3 c2 ~ c2 c3 c2 ~ c2 c3 c2] [c2 ~ c3 c2 ~ c2 c3 c2 ~ c2 c3 c2 ~ c2 c3 c2]>").s("sawtooth").lpq(12).ftype("ladder").lpenv("<3 1.5 2 4>*8").lpd(.14).lps(0).decay(.2).sustain(.4)',
      },
      {
        find: 'const bassA = note("<[c2 ~ c2 c3 c2 ~ c2 c2 c2 ~ c3 c2 c2 ~ c2 c2] [a1 ~ a1 a2 a1 ~ a1 a1 a1 ~ a2 a1 a1 ~ a1 a1] [f1 ~ f1 f2 f1 ~ f1 f1 f1 ~ f2 f1 f1 ~ f1 f1] ~>").s("sawtooth").lpq(12).ftype("ladder").lpenv(saw.range(1, 5).slow(4)).lpd(.14).lps(0).decay(.2).sustain(.4)',
        replace:
          'const bassA = note("<[c2 ~ c3 c2 ~ c2 c3 c2 ~ c2 c3 c2 ~ c2 c3 c2] [a1 ~ a2 a1 ~ a1 a2 a1 ~ a1 a2 a1 ~ a1 a2 a1] [f1 ~ f2 f1 ~ f1 f2 f1 ~ f1 f2 f1 ~ f1 f2 f1] ~>").s("sawtooth").lpq(12).ftype("ladder").lpenv(saw.range(1, 5).slow(4)).lpd(.14).lps(0).decay(.2).sustain(.4)',
      },
    ],
    loop: {
      fromBar: 12,
      bars: 8,
    },
    authorNote:
      "Uses the quoted cell literally, rather than the conflicting prose about resting on sixteenths 4, 8 and 12; expands existing roots and octaves.",
  }),
  defineProposal({
    id: "U09.short-sub",
    area: "U09",
    title: "The sine bass fades sooner",
    listenFor: "Does the low end feel clearer between bass notes?",
    source: "docs/decisions.md › Listen (Oak 2.0 W2) › U09: sine sub `.decay(.3).sustain(0)`",
    base: {
      kind: "song",
      song: "usong.U09",
      flavour: "flavour.electronic",
    },
    edits: [
      {
        find: 'const bassIntro = note("<~ [a1] [f1] [g1]>").s("sine").decay(1.2).sustain(.7).postgain(.5)',
        replace: 'const bassIntro = note("<~ [a1] [f1] [g1]>").s("sine").decay(.3).sustain(0).postgain(.5)',
      },
      {
        find: 'const bassVerse = note("<[c2@10 c2@6] [a1@10 a1@6] [f1@10 f1@6] [g1@10 g1@6] [c2@10 c2@6] [a1@10 a1@6] [f1@10 f1@6] ~>").s("sine").decay(1.2).sustain(.7).postgain(.5)',
        replace:
          'const bassVerse = note("<[c2@10 c2@6] [a1@10 a1@6] [f1@10 f1@6] [g1@10 g1@6] [c2@10 c2@6] [a1@10 a1@6] [f1@10 f1@6] ~>").s("sine").decay(.3).sustain(0).postgain(.5)',
      },
      {
        find: 'const bassB = note("<[f1] [e2] [d2] [g1] [f1] [e2] [d2] [g1]>").s("sine").decay(1.2).sustain(.7).postgain(.5)',
        replace:
          'const bassB = note("<[f1] [e2] [d2] [g1] [f1] [e2] [d2] [g1]>").s("sine").decay(.3).sustain(0).postgain(.5)',
      },
      {
        find: 'const bassOutro = note("<[c2@10 c2@6] [f1@10 f1@6] [c2@10 c2@6] [g1@10 g1@6] [c2@10 c2@6] [f1@10 f1@6] [g1@10 g1@6] ~>").s("sine").decay(1.2).sustain(.7).postgain(.5)',
        replace:
          'const bassOutro = note("<[c2@10 c2@6] [f1@10 f1@6] [c2@10 c2@6] [g1@10 g1@6] [c2@10 c2@6] [f1@10 f1@6] [g1@10 g1@6] ~>").s("sine").decay(.3).sustain(0).postgain(.5)',
      },
    ],
    loop: {
      fromBar: 4,
      bars: 8,
    },
    authorNote: "Shortens each SUB use; preserves postgain(.5).",
  }),
];
