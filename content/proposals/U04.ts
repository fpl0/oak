// Playable proposals from docs/decisions.md › Listen (Oak 2.0 W2) › U04.
import { defineProposal, type ProposalDef } from "./schema.ts";

export const U04_PROPOSALS: readonly ProposalDef[] = [
  defineProposal({
    id: "U04.hats-alternate",
    area: "U04",
    title: "The verse hi-hats alternate between two samples",
    listenFor: "Do the hats sound more like two hands playing?",
    source: 'docs/decisions.md › Listen (Oak 2.0 W2) › U04: looseness as U03: hats `.n("0 1")`',
    base: {
      kind: "song",
      song: "usong.U04",
      flavour: "flavour.pop",
    },
    edits: [
      {
        find: 'const hatsVerse = s("hh*8").velocity("[1 .86 .94 .86]*2")',
        replace: 'const hatsVerse = s("hh*8").n("0 1").velocity("[1 .86 .94 .86]*2")',
      },
    ],
    loop: {
      fromBar: 4,
      bars: 8,
    },
    authorNote: "Heard on the pop verse hats; indie takes the same edit if adopted.",
  }),
  defineProposal({
    id: "U04.hats-push",
    area: "U04",
    title: "The off-beat hats arrive a little later",
    listenFor: "Does the tiny delay make the hats feel less rigid?",
    source: 'docs/decisions.md › Listen (Oak 2.0 W2) › U04: off-beat push `.late("[0 .006]*4")` as U03',
    base: {
      kind: "song",
      song: "usong.U04",
      flavour: "flavour.pop",
    },
    edits: [
      {
        find: 'const hatsVerse = s("hh*8").velocity("[1 .86 .94 .86]*2")',
        replace: 'const hatsVerse = s("hh*8").velocity("[1 .86 .94 .86]*2").late("[0 .006]*4")',
      },
    ],
    loop: {
      fromBar: 4,
      bars: 8,
    },
    authorNote:
      "Places the literal late pattern on hatsVerse. Pop represents indie too; other hat sections stay unchanged.",
  }),
  defineProposal({
    id: "U04.light-quarter-kick",
    area: "U04",
    title: "The chorus kick marks every beat softly",
    listenFor: "Does the quiet kick let the ride carry the chorus?",
    source: "docs/decisions.md › Listen (Oak 2.0 W2) › U04: jazz-soul kick quarters `.velocity(.35)` as U03",
    base: {
      kind: "song",
      song: "usong.U04",
      flavour: "flavour.jazz-soul",
    },
    edits: [
      {
        find: 'const kickChorus = s("bd ~ ~ bd ~ ~ ~ ~")',
        replace: 'const kickChorus = s("bd*4").velocity(.35)',
      },
    ],
    loop: {
      fromBar: 12,
      bars: 8,
    },
    authorNote: "Applies the quarter-note kick expression to kickChorus only.",
  }),
  defineProposal({
    id: "U04.acid-gaps",
    area: "U04",
    title: "The acid bass leaves gaps around the kick",
    listenFor: "Does the new bass rhythm make the kick easier to hear?",
    source: "docs/decisions.md › Listen (Oak 2.0 W2) › U04: electronic low end as U01: `ACID_CHORUS`",
    base: {
      kind: "song",
      song: "usong.U04",
      flavour: "flavour.electronic",
    },
    edits: [
      {
        find: 'const bassChorus = note("<[c2 ~ c2 c3 c2 ~ c2 ~ c2 ~ c3 c2 c2 ~ ~ c2] [f2 ~ f2 f3 f2 ~ f2 ~ f2 ~ f3 f2 f2 ~ ~ f2]>").s("sawtooth").lpq(12).ftype("ladder").lpenv("<3 1.5 2 4>*8").lpd(.14).lps(0).decay(.2).sustain(.4)',
        replace:
          'const bassChorus = note("<[c2 ~ c3 c2 ~ c2 c3 c2 ~ c2 c3 c2 ~ c2 c3 c2] [f2 ~ f3 f2 ~ f2 f3 f2 ~ f2 f3 f2 ~ f2 f3 f2]>").s("sawtooth").lpq(12).ftype("ladder").lpenv("<3 1.5 2 4>*8").lpd(.14).lps(0).decay(.2).sustain(.4)',
      },
      {
        find: 'const bassBridge = note("<c2 f2 c2 f2 c2 f2 [c2 ~ c2 c3 c2 ~ c2 ~ c2 ~ c3 c2 c2 ~ ~ c2] [f2 ~ f2 f3 f2 ~ f2 ~ f2 ~ f3 f2 f2 ~ ~ f2]>").s("<sine!6 sawtooth!2>").lpq(12).ftype("ladder").lpenv("<0!6 3!2>").lpd(.14).lps(0).decay("<1.2!6 .2!2>").sustain("<.7!6 .4!2>")',
        replace:
          'const bassBridge = note("<c2 f2 c2 f2 c2 f2 [c2 ~ c3 c2 ~ c2 c3 c2 ~ c2 c3 c2 ~ c2 c3 c2] [f2 ~ f3 f2 ~ f2 f3 f2 ~ f2 f3 f2 ~ f2 f3 f2]>").s("<sine!6 sawtooth!2>").lpq(12).ftype("ladder").lpenv("<0!6 3!2>").lpd(.14).lps(0).decay("<1.2!6 .2!2>").sustain("<.7!6 .4!2>")',
      },
    ],
    loop: {
      fromBar: 12,
      bars: 8,
    },
    authorNote:
      "Uses the literal U01 cell, expanded to this song’s roots and octaves, wherever its full acid cell plays.",
  }),
  defineProposal({
    id: "U04.short-sub",
    area: "U04",
    title: "The sine bass fades sooner",
    listenFor: "Does the shorter bass leave the low end clearer?",
    source:
      "docs/decisions.md › Listen (Oak 2.0 W2) › U04: electronic low end as U01: `.decay(.3).sustain(0)`",
    base: {
      kind: "song",
      song: "usong.U04",
      flavour: "flavour.electronic",
    },
    edits: [
      {
        find: 'const bassIntro = note("<~ ~ [c2@3 c2@2 c2@3] [f2@3 f2@2 f2@3]>").s("sine").decay(1.2).sustain(.7).postgain(.5)',
        replace:
          'const bassIntro = note("<~ ~ [c2@3 c2@2 c2@3] [f2@3 f2@2 f2@3]>").s("sine").decay(.3).sustain(0).postgain(.5)',
      },
      {
        find: 'const bassVerse = note("<[c2@3 c2@2 c2@3] [f2@3 f2@2 f2@3]>").s("sine").decay(1.2).sustain(.7).postgain(.5)',
        replace:
          'const bassVerse = note("<[c2@3 c2@2 c2@3] [f2@3 f2@2 f2@3]>").s("sine").decay(.3).sustain(0).postgain(.5)',
      },
      {
        find: 'const bassOutro = note("<[c2@3 c2@5] [f2@3 f2@5]>").s("sine").decay(1.2).sustain(.7).postgain(.5)',
        replace:
          'const bassOutro = note("<[c2@3 c2@5] [f2@3 f2@5]>").s("sine").decay(.3).sustain(0).postgain(.5)',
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
    authorNote:
      "Shortens the constant sine envelopes; preserves their postgain. Mixed sine/acid envelopes are left alone.",
  }),
];
