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
        find: 'const chordsChorus2 = note("<[e3,g3,c4] [f3,a3,c4]>").struct("x*8").s("piano")',
        replace: 'const chordsChorus2 = note("<[e3,g3,c4] [f3,a3,c4]>").struct("x ~ x ~").s("piano")',
      },
    ],
    loop: {
      fromBar: 36,
      bars: 8,
    },
    authorNote:
      "The pop part now has its own final chorus on beats 1 and 3. The first chorus keeps its more active pattern. Other flavours have their own rhythms.",
  }),
  defineProposal({
    id: "U02.acid-rests",
    area: "U02",
    title: "The acid bass leaves space before beats 2 and 4",
    listenFor: "Can you hear more of the kick on beats 2 and 4 when the bass stops a sixteenth earlier?",
    source: "docs/decisions.md › Listen (Oak 2.0 W2) › U02: electronic acid resting on sixteenths 4, 8, 12",
    base: {
      kind: "song",
      song: "usong.U02",
      flavour: "flavour.electronic",
    },
    edits: [
      {
        find: 'const bassChorus = note("<[c2 ~ c2 c3 ~ c2 c2 ~ ~ c2 c3 c2 ~ ~ c2 ~] [f2 ~ f2 f3 ~ f2 f2 ~ ~ f2 f3 f2 ~ ~ f2 ~]>")',
        replace:
          'const bassChorus = note("<[c2 ~ c2 ~ ~ c2 c2 ~ ~ c2 c3 ~ ~ ~ c2 ~] [f2 ~ f2 ~ ~ f2 f2 ~ ~ f2 f3 ~ ~ ~ f2 ~]>")',
      },
      {
        find: 'const bassBridge = note("<c2 f2 c2 f2 [c2*8] [f2*8] [c2 ~ c2 c3 ~ c2 c2 ~ ~ c2 c3 c2 ~ ~ c2 ~] [f2 ~ f2 f3 ~ f2 f2 ~ ~ f2 f3 f2 ~ ~ f2 ~]>")',
        replace:
          'const bassBridge = note("<c2 f2 c2 f2 [c2*8] [f2*8] [c2 ~ c2 ~ ~ c2 c2 ~ ~ c2 c3 ~ ~ ~ c2 ~] [f2 ~ f2 ~ ~ f2 f2 ~ ~ f2 f3 ~ ~ ~ f2 ~]>")',
      },
    ],
    loop: {
      fromBar: 12,
      bars: 8,
    },
    authorNote:
      "The eighth sixteenth is already empty. Remove attacks on 4 and 12 in both choruses and the last two bars of the bridge, keeping the newer spaces on the kick beats.",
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
