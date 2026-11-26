// Playable proposals from docs/decisions.md › Listen (Oak 2.0 W2) › U02.
import { defineProposal, type ProposalDef } from "./schema.ts";

export const U02_PROPOSALS: readonly ProposalDef[] = [
  defineProposal({
    id: "U02.sparser-last-chorus",
    area: "U02",
    title: "The last chorus chords leave more space",
    listenFor: "Is the lower tune double easier to follow between the chords?",
    source:
      'docs/decisions.md › Listen (Oak 2.0 W2) › U02: chorus2 Oak chords `struct("x ~ x ~")` (bars 37–44)',
    base: {
      kind: "song",
      song: "usong.U02",
      flavour: "flavour.pop",
    },
    edits: [
      {
        find: 'const chordsChorus = note("<[e3,g3,c4] [f3,a3,c4]>").struct("x*8").s("piano")',
        replace:
          'const chordsChorus = note("<[e3,g3,c4] [f3,a3,c4]>").struct("x*8").s("piano")\nconst chordsChorus2 = note("<[e3,g3,c4] [f3,a3,c4]>").struct("x ~ x ~").s("piano")',
      },
      {
        find: 'chords: arrange([4, chordsIntro], [8, chordsVerse], [8, chordsChorus], [8, chordsVerse], [8, chordsBridge], [8, chordsChorus], [8, chordsOutro], [1, chordsOutro2]).velocity("1 .86 .92 .86").gain(.19).pan(.42).room(.25)',
        replace:
          'chords: arrange([4, chordsIntro], [8, chordsVerse], [8, chordsChorus], [8, chordsVerse], [8, chordsBridge], [8, chordsChorus2], [8, chordsOutro], [1, chordsOutro2]).velocity("1 .86 .92 .86").gain(.19).pan(.42).room(.25)',
      },
    ],
    loop: {
      fromBar: 36,
      bars: 8,
    },
    authorNote:
      "Splits chordsChorus so only chorus2 changes; the builder will need the same split. Pop represents every flavour.",
  }),
  defineProposal({
    id: "U02.acid-rests",
    area: "U02",
    title: "The acid bass rests on three sixteenths",
    listenFor: "Does the bass leave clearer gaps around the kick?",
    source: "docs/decisions.md › Listen (Oak 2.0 W2) › U02: electronic acid resting on sixteenths 4, 8, 12",
    base: {
      kind: "song",
      song: "usong.U02",
      flavour: "flavour.electronic",
    },
    edits: [
      {
        find: 'const bassChorus = note("<[c2 ~ c2 c3 c2 ~ c2 ~ c2 ~ c3 c2 c2 ~ ~ c2] [f2 ~ f2 f3 f2 ~ f2 ~ f2 ~ f3 f2 f2 ~ ~ f2]>").s("sawtooth").lpq(12).ftype("ladder").lpenv("<3 1.5 2 4>*8").lpd(.14).lps(0).decay(.2).sustain(.4)',
        replace:
          'const bassChorus = note("<[c2 ~ c2 ~ c2 ~ c2 ~ c2 ~ c3 ~ c2 ~ ~ c2] [f2 ~ f2 ~ f2 ~ f2 ~ f2 ~ f3 ~ f2 ~ ~ f2]>").s("sawtooth").lpq(12).ftype("ladder").lpenv("<3 1.5 2 4>*8").lpd(.14).lps(0).decay(.2).sustain(.4)',
      },
      {
        find: 'const bassBridge = note("<c2 f2 c2 f2 [c2*8] [f2*8] [c2 ~ c2 c3 c2 ~ c2 ~ c2 ~ c3 c2 c2 ~ ~ c2] [f2 ~ f2 f3 f2 ~ f2 ~ f2 ~ f3 f2 f2 ~ ~ f2]>").s("<sine!4 sawtooth!4>").lpq(12).ftype("ladder").lpenv("<0!4 3!4>").lpd(.14).lps(0).decay("<1.2!4 .2!4>").sustain("<.7!4 .4!4>")',
        replace:
          'const bassBridge = note("<c2 f2 c2 f2 [c2*8] [f2*8] [c2 ~ c2 ~ c2 ~ c2 ~ c2 ~ c3 ~ c2 ~ ~ c2] [f2 ~ f2 ~ f2 ~ f2 ~ f2 ~ f3 ~ f2 ~ ~ f2]>").s("<sine!4 sawtooth!4>").lpq(12).ftype("ladder").lpenv("<0!4 3!4>").lpd(.14).lps(0).decay("<1.2!4 .2!4>").sustain("<.7!4 .4!4>")',
      },
    ],
    loop: {
      fromBar: 12,
      bars: 8,
    },
    authorNote:
      "Rests exactly the fourth, eighth and twelfth slots of each existing acid cell; all other notes stay.",
  }),
  defineProposal({
    id: "U02.short-verse-sub",
    area: "U02",
    title: "The verse bass fades sooner",
    listenFor: "Does the shorter bass make the verse feel lighter?",
    source: "docs/decisions.md › Listen (Oak 2.0 W2) › U02: verse sub `.decay(.3).sustain(0)`",
    base: {
      kind: "song",
      song: "usong.U02",
      flavour: "flavour.electronic",
    },
    edits: [
      {
        find: 'const bassVerse = note("<[c2@6 c2@2] [f2@6 f2@2]>").s("sine").decay(1.2).sustain(.7).postgain(.5)',
        replace:
          'const bassVerse = note("<[c2@6 c2@2] [f2@6 f2@2]>").s("sine").decay(.3).sustain(0).postgain(.5)',
      },
    ],
    loop: {
      fromBar: 4,
      bars: 8,
    },
    authorNote: "Shortens only the verse sine envelopes, preserving postgain(.5).",
  }),
];
