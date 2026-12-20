// Playable proposals from docs/decisions.md › Listen (Oak 2.0 W2) › U07.
import { defineProposal, type ProposalDef } from "./schema.ts";

export const U07_PROPOSALS: readonly ProposalDef[] = [
  defineProposal({
    id: "U07.last-chords",
    area: "U07",
    title: "The last chorus chords leave wider gaps",
    listenFor: "Is the doubled tune easier to follow in the gaps?",
    source: "docs/decisions.md › Listen (Oak 2.0 W2) › U07: comp.chorus3: `x ~ x ~ x ~ x ~`",
    base: {
      kind: "song",
      song: "usong.U07",
      flavour: "flavour.pop",
    },
    edits: [
      {
        find: 'const chordsChorus3 = note("<[e3,g3,c4] [d3,g3,b3] [c3,a3] [f3,a3,c4] [e3,g3,c4] [d3,g3,b3] [c3,a3] [f3,a3,c4]>").struct("x*8").s("piano")',
        replace:
          'const chordsChorus3 = note("<[e3,g3,c4] [d3,g3,b3] [c3,a3] [f3,a3,c4] [e3,g3,c4] [d3,g3,b3] [c3,a3] [f3,a3,c4]>").struct("x ~ x ~ x ~ x ~").s("piano")',
      },
    ],
    loop: {
      fromBar: 45,
      bars: 8,
    },
    authorNote: "Pop · Only the final chorus changes. Keep the voicing under the doubled tune.",
  }),
  defineProposal({
    id: "U07.last-funk-chords",
    area: "U07",
    title: "The last chorus chords leave wider gaps",
    listenFor: "Is the doubled tune easier to follow in the gaps?",
    source: "docs/decisions.md › Listen (Oak 2.0 W2) › U07: comp.chorus3: `x ~ ~ ~ ~ x ~ ~ ~ ~ x ~ ~ ~ ~ ~`",
    base: {
      kind: "song",
      song: "usong.U07",
      flavour: "flavour.funk",
    },
    edits: [
      {
        find: 'const chordsChorus3 = note("<[c3,e3,g3,a3] [b2,d3,f3,g3] [c3,g3,a3] [f3,a3,c4,d4] [c3,e3,g3,a3] [b2,d3,f3,g3] [c3,g3,a3] [f3,a3,c4,d4]>").struct("x ~ x ~ ~ x ~ x ~ ~ x ~ x ~ ~ ~").s("clav")',
        replace:
          'const chordsChorus3 = note("<[c3,e3,g3,a3] [b2,d3,f3,g3] [c3,g3,a3] [f3,a3,c4,d4] [c3,e3,g3,a3] [b2,d3,f3,g3] [c3,g3,a3] [f3,a3,c4,d4]>").struct("x ~ ~ ~ ~ x ~ ~ ~ ~ x ~ ~ ~ ~ ~").s("clav")',
      },
    ],
    loop: {
      fromBar: 45,
      bars: 8,
    },
    authorNote: "Funk · Only the final chorus changes. Keep the voicing under the doubled tune.",
  }),
  defineProposal({
    id: "U07.acid-gaps",
    area: "U07",
    title: "The acid bass leaves room around the kick",
    listenFor: "Does the new bass rhythm make the kick clearer?",
    source: 'docs/decisions.md › Listen (Oak 2.0 W2) › U07: `ACID_CELL = "R ~ R O ~ ~ R ~ ~ ~ O R ~ ~ ~ R"`',
    base: {
      kind: "song",
      song: "usong.U07",
      flavour: "flavour.electronic",
    },
    edits: [
      {
        find: 'const bassChorus = note("<[c2 ~ c2 c3 c2 ~ c2 ~ c2 ~ c3 c2 c2 ~ ~ c2] [g1 ~ g1 g2 g1 ~ g1 ~ g1 ~ g2 g1 g1 ~ ~ g1] [a1 ~ a1 a2 a1 ~ a1 ~ a1 ~ a2 a1 a1 ~ ~ a1] [f1 ~ f1 f2 f1 ~ f1 ~ f1 ~ f2 f1 f1 ~ ~ f1] [c2 ~ c2 c3 c2 ~ c2 ~ c2 ~ c3 c2 c2 ~ ~ c2] [g1 ~ g1 g2 g1 ~ g1 ~ g1 ~ g2 g1 g1 ~ ~ g1] [a1 ~ a1 a2 a1 ~ a1 ~ a1 ~ a2 a1 a1 ~ ~ a1] [f1 ~ f1 f2 f1 ~ f1 ~ f1 ~ f2 f1 f1 ~ ~ f1]>").s("sawtooth").lpq(12).ftype("ladder").lpenv("<3 1.5 2 4>*8").lpd(.14).lps(0).decay(.2).sustain(.4)',
        replace:
          'const bassChorus = note("<[c2 ~ c2 c3 ~ ~ c2 ~ ~ ~ c3 c2 ~ ~ ~ c2] [g1 ~ g1 g2 ~ ~ g1 ~ ~ ~ g2 g1 ~ ~ ~ g1] [a1 ~ a1 a2 ~ ~ a1 ~ ~ ~ a2 a1 ~ ~ ~ a1] [f1 ~ f1 f2 ~ ~ f1 ~ ~ ~ f2 f1 ~ ~ ~ f1] [c2 ~ c2 c3 ~ ~ c2 ~ ~ ~ c3 c2 ~ ~ ~ c2] [g1 ~ g1 g2 ~ ~ g1 ~ ~ ~ g2 g1 ~ ~ ~ g1] [a1 ~ a1 a2 ~ ~ a1 ~ ~ ~ a2 a1 ~ ~ ~ a1] [f1 ~ f1 f2 ~ ~ f1 ~ ~ ~ f2 f1 ~ ~ ~ f1]>").s("sawtooth").lpq(12).ftype("ladder").lpenv("<3 1.5 2 4>*8").lpd(.14).lps(0).decay(.2).sustain(.4)',
      },
      {
        find: 'const bassBridge = note("<[c2] [b1@3 ~] [a1] [f1] [c2] [b1@3 ~] [a1*8] [f1 ~ f1 f2 f1 ~ f1 ~ f1 ~ f2 f1 f1 ~ ~ f1]>").s("<sine!6 sawtooth!2>").lpq(12).ftype("ladder").lpenv("<0!6 3!2>").lpd(.14).lps(0).decay("<1.2!6 .2!2>").sustain("<.7!6 .4!2>")',
        replace:
          'const bassBridge = note("<[c2] [b1@3 ~] [a1] [f1] [c2] [b1@3 ~] [a1*8] [f1 ~ f1 f2 ~ ~ f1 ~ ~ ~ f2 f1 ~ ~ ~ f1]>").s("<sine!6 sawtooth!2>").lpq(12).ftype("ladder").lpenv("<0!6 3!2>").lpd(.14).lps(0).decay("<1.2!6 .2!2>").sustain("<.7!6 .4!2>")',
      },
    ],
    loop: {
      fromBar: 12,
      bars: 8,
    },
    authorNote: "Expands the literal cell at each existing use, including the bridge’s last bar.",
  }),
  defineProposal({
    id: "U07.short-sub",
    area: "U07",
    title: "The sine bass fades sooner",
    listenFor: "Does the low end feel clearer when the bass stops sooner?",
    source: "docs/decisions.md › Listen (Oak 2.0 W2) › U07: electronic low end with the short sub",
    base: {
      kind: "song",
      song: "usong.U07",
      flavour: "flavour.electronic",
    },
    edits: [
      {
        find: 'const bassIntro = note("<[~] [~] [c2@2 c2@2] [f1@2 f1@2]>").s("sine").decay(1.2).sustain(.7).postgain(.5)',
        replace:
          'const bassIntro = note("<[~] [~] [c2@2 c2@2] [f1@2 f1@2]>").s("sine").decay(.3).sustain(0).postgain(.5)',
      },
      {
        find: 'const bassVerse = note("<[c2@3 c2@2 c2@3] [f1@3 f1@2 f1@3] [c2@3 c2@2 c2@3] [g1@3 g1@2 g1@3] [c2@3 c2@2 c2@3] [f1@3 f1@2 f1@3] [g1@3 g1@2 g1@3] [c2@3 c2@2 c2@3]>").s("sine").decay(1.2).sustain(.7).postgain(.5)',
        replace:
          'const bassVerse = note("<[c2@3 c2@2 c2@3] [f1@3 f1@2 f1@3] [c2@3 c2@2 c2@3] [g1@3 g1@2 g1@3] [c2@3 c2@2 c2@3] [f1@3 f1@2 f1@3] [g1@3 g1@2 g1@3] [c2@3 c2@2 c2@3]>").s("sine").decay(.3).sustain(0).postgain(.5)',
      },
      {
        find: 'const bassBreak = note("<[g1@2 ~ ~]>").s("sine").decay(1.2).sustain(.7).postgain(.5)',
        replace: 'const bassBreak = note("<[g1@2 ~ ~]>").s("sine").decay(.3).sustain(0).postgain(.5)',
      },
      {
        find: 'const bassOutro = note("<[c2] [f1] [g1] [c2]>").s("sine").decay(1.2).sustain(.7).postgain(.5)',
        replace:
          'const bassOutro = note("<[c2] [f1] [g1] [c2]>").s("sine").decay(.3).sustain(0).postgain(.5)',
      },
    ],
    loop: {
      fromBar: 4,
      bars: 8,
    },
    authorNote: "Uses U06’s explicit short SUB; mixed bridge envelope stays unchanged.",
  }),
  defineProposal({
    id: "U07.bass-seam",
    area: "U07",
    title: "The second chorus bass leaves a gap at the end",
    listenFor: "Does the bass gap make the next section arrive more clearly?",
    source:
      'docs/decisions.md › Listen (Oak 2.0 W2) › U07: `bass.chorus2: [ACID_CELL ×7, "R ~ R O R ~ R ~ ~ ~ ~ ~ ~ ~ ~ ~"]`',
    base: {
      kind: "song",
      song: "usong.U07",
      flavour: "flavour.electronic",
    },
    edits: [
      {
        find: 'const bassChorus = note("<[c2 ~ c2 c3 c2 ~ c2 ~ c2 ~ c3 c2 c2 ~ ~ c2] [g1 ~ g1 g2 g1 ~ g1 ~ g1 ~ g2 g1 g1 ~ ~ g1] [a1 ~ a1 a2 a1 ~ a1 ~ a1 ~ a2 a1 a1 ~ ~ a1] [f1 ~ f1 f2 f1 ~ f1 ~ f1 ~ f2 f1 f1 ~ ~ f1] [c2 ~ c2 c3 c2 ~ c2 ~ c2 ~ c3 c2 c2 ~ ~ c2] [g1 ~ g1 g2 g1 ~ g1 ~ g1 ~ g2 g1 g1 ~ ~ g1] [a1 ~ a1 a2 a1 ~ a1 ~ a1 ~ a2 a1 a1 ~ ~ a1] [f1 ~ f1 f2 f1 ~ f1 ~ f1 ~ f2 f1 f1 ~ ~ f1]>").s("sawtooth").lpq(12).ftype("ladder").lpenv("<3 1.5 2 4>*8").lpd(.14).lps(0).decay(.2).sustain(.4)',
        replace:
          'const bassChorus = note("<[c2 ~ c2 c3 c2 ~ c2 ~ c2 ~ c3 c2 c2 ~ ~ c2] [g1 ~ g1 g2 g1 ~ g1 ~ g1 ~ g2 g1 g1 ~ ~ g1] [a1 ~ a1 a2 a1 ~ a1 ~ a1 ~ a2 a1 a1 ~ ~ a1] [f1 ~ f1 f2 f1 ~ f1 ~ f1 ~ f2 f1 f1 ~ ~ f1] [c2 ~ c2 c3 c2 ~ c2 ~ c2 ~ c3 c2 c2 ~ ~ c2] [g1 ~ g1 g2 g1 ~ g1 ~ g1 ~ g2 g1 g1 ~ ~ g1] [a1 ~ a1 a2 a1 ~ a1 ~ a1 ~ a2 a1 a1 ~ ~ a1] [f1 ~ f1 f2 f1 ~ f1 ~ f1 ~ f2 f1 f1 ~ ~ f1]>").s("sawtooth").lpq(12).ftype("ladder").lpenv("<3 1.5 2 4>*8").lpd(.14).lps(0).decay(.2).sustain(.4)\nconst bassChorus2 = note("<[c2 ~ c2 c3 c2 ~ c2 ~ c2 ~ c3 c2 c2 ~ ~ c2] [g1 ~ g1 g2 g1 ~ g1 ~ g1 ~ g2 g1 g1 ~ ~ g1] [a1 ~ a1 a2 a1 ~ a1 ~ a1 ~ a2 a1 a1 ~ ~ a1] [f1 ~ f1 f2 f1 ~ f1 ~ f1 ~ f2 f1 f1 ~ ~ f1] [c2 ~ c2 c3 c2 ~ c2 ~ c2 ~ c3 c2 c2 ~ ~ c2] [g1 ~ g1 g2 g1 ~ g1 ~ g1 ~ g2 g1 g1 ~ ~ g1] [a1 ~ a1 a2 a1 ~ a1 ~ a1 ~ a2 a1 a1 ~ ~ a1] [f1 ~ f1 f2 f1 ~ f1 ~ ~ ~ ~ ~ ~ ~ ~ ~]>").s("sawtooth").lpq(12).ftype("ladder").lpenv("<3 1.5 2 4>*8").lpd(.14).lps(0).decay(.2).sustain(.4)',
      },
      {
        find: "bass: arrange([4, bassIntro], [8, bassVerse], [8, bassChorus], [8, bassVerse], [8, bassChorus], [8, bassBridge], [1, bassBreak], [8, bassChorus], [4, bassOutro]).lpf(700).gain(.57)",
        replace:
          "bass: arrange([4, bassIntro], [8, bassVerse], [8, bassChorus], [8, bassVerse], [8, bassChorus2], [8, bassBridge], [1, bassBreak], [8, bassChorus], [4, bassOutro]).lpf(700).gain(.57)",
      },
    ],
    loop: {
      fromBar: 28,
      bars: 8,
    },
    authorNote:
      "Splits bassChorus so only chorus2 changes; the builder will need the same split. ACID_CELL in bars 1–7 remains today’s cell, so this proposal changes only the seam.",
  }),
  defineProposal({
    id: "U07.hats-alternate",
    area: "U07",
    title: "The verse hi-hats alternate between two samples",
    listenFor: "Do the hats sound more like two hands playing?",
    source: 'docs/decisions.md › Listen (Oak 2.0 W2) › U07: hats `.n("[0 1]*4")`',
    base: {
      kind: "song",
      song: "usong.U07",
      flavour: "flavour.pop",
    },
    edits: [
      {
        find: 'const hatsVerse = s("hh*8").velocity("[1 .86 .94 .86]*2")',
        replace: 'const hatsVerse = s("hh*8").n("[0 1]*4").velocity("[1 .86 .94 .86]*2")',
      },
    ],
    loop: {
      fromBar: 4,
      bars: 8,
    },
    authorNote: "Heard on the pop verse hats; indie takes the same edit if adopted.",
  }),
  defineProposal({
    id: "U07.funk-verse-ghosts",
    area: "U07",
    title: "Quiet snare strokes answer the verse backbeat",
    listenFor: "Does the softer snare chatter help the verse move?",
    source: "docs/decisions.md › Listen (Oak 2.0 W2) › U07: funk verse ghosts as U06 funk’s",
    base: {
      kind: "song",
      song: "usong.U07",
      flavour: "flavour.funk",
    },
    edits: [
      {
        find: 'const snareVerse = s("<[~ ~ ~ ~ sd ~ ~ ~ ~ ~ ~ ~ sd ~ ~ ~]!7 [~ ~ ~ ~ sd ~ ~ ~ ~ ~ ~ ~ sd ~ sd sd]>")',
        replace:
          'const snareVerse = s("~ ~ ~ ~ sd ~ ~ sd ~ ~ ~ ~ sd ~ ~ sd").velocity("1 1 1 1 1 1 1 .35 1 1 1 1 1 1 1 .35")',
      },
    ],
    loop: {
      fromBar: 4,
      bars: 8,
    },
    authorNote: "Copies U06 funk’s exact verse pattern and velocity expression onto snareVerse.",
  }),
];
