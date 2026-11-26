// Playable proposals from docs/decisions.md › Listen (Oak 2.0 W2) › U06.
import { defineProposal, type ProposalDef } from "./schema.ts";

export const U06_PROPOSALS: readonly ProposalDef[] = [
  defineProposal({
    id: "U06.pad-waits",
    area: "U06",
    title: "The pad waits until the later sections",
    listenFor: "Does the opening arrangement feel clearer with fewer held chords?",
    source:
      'docs/decisions.md › Listen (Oak 2.0 W2) › U06: pad only in chorus3, lift and outro; exclude `["pre1", "pre2", "chorus1", "chorus2"]`',
    base: {
      kind: "song",
      song: "usong.U06",
      flavour: "flavour.pop",
    },
    edits: [
      {
        find: 'pad: arrange([4, silence], [8, silence], [4, padPrechorus], [8, padChorus], [8, silence], [4, padPrechorus], [8, padChorus], [4, padLift], [4, silence], [8, padChorus], [4, padOutro]).s("strings").gain(.15).pan(.5).room(.25)',
        replace:
          'pad: arrange([4, silence], [8, silence], [4, silence], [8, silence], [8, silence], [4, silence], [8, silence], [4, padLift], [4, silence], [8, padChorus], [4, padOutro]).s("strings").gain(.15).pan(.5).room(.25)',
      },
    ],
    loop: {
      fromBar: 16,
      bars: 8,
    },
    authorNote: "Heard in pop as the representative flavour; the same idea applies to every flavour.",
  }),
  defineProposal({
    id: "U06.acid-gaps",
    area: "U06",
    title: "The acid bass makes room on the strong beats",
    listenFor: "Does the bass leave the kick more space?",
    source:
      'docs/decisions.md › Listen (Oak 2.0 W2) › U06: `ACID_BAR = "R ~ R O ~ ~ R ~ ~ ~ O R ~ ~ ~ R"`, `ACID_HALF = "R ~ R O ~ ~ R ~"`',
    base: {
      kind: "song",
      song: "usong.U06",
      flavour: "flavour.electronic",
    },
    edits: [
      {
        find: 'const bassChorus = note("<[c2 ~ c2 c3 c2 ~ c2 ~ c2 ~ c3 c2 c2 ~ ~ c2] [g2 ~ g2 g3 g2 ~ g2 ~ g2 ~ g3 g2 g2 ~ ~ g2] [a2 ~ a2 a3 a2 ~ a2 ~ a2 ~ a3 a2 a2 ~ ~ a2] [[f2 ~ f2 f3 f2 ~ f2 ~] [g2 ~ g2 g3 g2 ~ g2 ~]] [c2 ~ c2 c3 c2 ~ c2 ~ c2 ~ c3 c2 c2 ~ ~ c2] [g2 ~ g2 g3 g2 ~ g2 ~ g2 ~ g3 g2 g2 ~ ~ g2] [[f2 ~ f2 f3 f2 ~ f2 ~] [g2 ~ g2 g3 g2 ~ g2 ~]] [c2 ~ c2 c3 c2 ~ c2 ~ c2 ~ c3 c2 c2 ~ ~ c2]>").s("sawtooth").lpq(12).ftype("ladder").lpenv("<3 1.5 2 4>*8").lpd(.14).lps(0).decay(.2).sustain(.4)',
        replace:
          'const bassChorus = note("<[c2 ~ c2 c3 ~ ~ c2 ~ ~ ~ c3 c2 ~ ~ ~ c2] [g2 ~ g2 g3 ~ ~ g2 ~ ~ ~ g3 g2 ~ ~ ~ g2] [a2 ~ a2 a3 ~ ~ a2 ~ ~ ~ a3 a2 ~ ~ ~ a2] [[f2 ~ f2 f3 ~ ~ f2 ~] [g2 ~ g2 g3 ~ ~ g2 ~]] [c2 ~ c2 c3 ~ ~ c2 ~ ~ ~ c3 c2 ~ ~ ~ c2] [g2 ~ g2 g3 ~ ~ g2 ~ ~ ~ g3 g2 ~ ~ ~ g2] [[f2 ~ f2 f3 ~ ~ f2 ~] [g2 ~ g2 g3 ~ ~ g2 ~]] [c2 ~ c2 c3 ~ ~ c2 ~ ~ ~ c3 c2 ~ ~ ~ c2]>").s("sawtooth").lpq(12).ftype("ladder").lpenv("<3 1.5 2 4>*8").lpd(.14).lps(0).decay(.2).sustain(.4)',
      },
    ],
    loop: {
      fromBar: 16,
      bars: 8,
    },
    authorNote: "Expands both literal cells using the existing full-bar and half-bar roots.",
  }),
  defineProposal({
    id: "U06.short-sub",
    area: "U06",
    title: "The sine bass fades sooner",
    listenFor: "Does the shorter bass keep the low end from lingering?",
    source: 'docs/decisions.md › Listen (Oak 2.0 W2) › U06: `SUB = ".decay(.3).sustain(0).postgain(.5)"`',
    base: {
      kind: "song",
      song: "usong.U06",
      flavour: "flavour.electronic",
    },
    edits: [
      {
        find: 'const bassIntro = note("<[~] [~] [a2@6 a2@4 a2@6] [e2@6 e2@4 e2@6]>").s("sine").decay(1.2).sustain(.7).postgain(.5)',
        replace:
          'const bassIntro = note("<[~] [~] [a2@6 a2@4 a2@6] [e2@6 e2@4 e2@6]>").s("sine").decay(.3).sustain(0).postgain(.5)',
      },
      {
        find: 'const bassVerse = note("<[c2@6 c2@4 c2@6] [g2@6 g2@4 g2@6] [a2@6 a2@4 a2@6] [f2@6 f2@4 f2@6] [c2@6 c2@4 c2@6] [g2@6 g2@4 g2@6] [a2@6 a2@4 a2@6] [f2@6 f2@4 f2@6]>").s("sine").decay(1.2).sustain(.7).postgain(.5)',
        replace:
          'const bassVerse = note("<[c2@6 c2@4 c2@6] [g2@6 g2@4 g2@6] [a2@6 a2@4 a2@6] [f2@6 f2@4 f2@6] [c2@6 c2@4 c2@6] [g2@6 g2@4 g2@6] [a2@6 a2@4 a2@6] [f2@6 f2@4 f2@6]>").s("sine").decay(.3).sustain(0).postgain(.5)',
      },
      {
        find: 'const bassLift = note("<[e2@8] [c2@8] [g2@8] [d2@8]>").s("sine").decay(1.2).sustain(.7).postgain(.5)',
        replace:
          'const bassLift = note("<[e2@8] [c2@8] [g2@8] [d2@8]>").s("sine").decay(.3).sustain(0).postgain(.5)',
      },
      {
        find: 'const bassOutro = note("<[c2@6 c2@4 c2@6] [f2@6 f2@4 f2@6] [g2@6 g2@4 g2@6] [c2@16]>").s("sine").decay(1.2).sustain(.7).postgain(.5)',
        replace:
          'const bassOutro = note("<[c2@6 c2@4 c2@6] [f2@6 f2@4 f2@6] [g2@6 g2@4 g2@6] [c2@16]>").s("sine").decay(.3).sustain(0).postgain(.5)',
      },
    ],
    loop: {
      fromBar: 4,
      bars: 8,
    },
    authorNote: "Replaces SUB at every generated constant-envelope use.",
  }),
  defineProposal({
    id: "U06.verse-ghosts",
    area: "U06",
    title: "Quiet snare strokes fill the verse gaps",
    listenFor: "Do the soft strokes make the backbeat feel more alive?",
    source: "docs/decisions.md › Listen (Oak 2.0 W2) › U06: pop/indie `snare.verse` ghosts at `.25`",
    base: {
      kind: "song",
      song: "usong.U06",
      flavour: "flavour.pop",
    },
    edits: [
      {
        find: 'const snareVerse = s("<[~ sd ~ sd]!7 [~ sd ~ [sd sd]]>")',
        replace:
          'const snareVerse = s("<[~ ~ ~ ~ sd ~ ~ sd ~ ~ ~ ~ sd ~ ~ sd]!7 [~ sd ~ [sd sd]]>").velocity("<[1 1 1 1 1 1 1 .25 1 1 1 1 1 1 1 .25]!7 1>")',
      },
    ],
    loop: {
      fromBar: 4,
      bars: 8,
    },
    authorNote:
      "Pop represents indie. Uses the full snare.verse expression literally, including the final fill.",
  }),
  defineProposal({
    id: "U06.hats-alternate",
    area: "U06",
    title: "The verse hi-hats alternate between two samples",
    listenFor: "Do the hats sound more like two hands playing?",
    source: 'docs/decisions.md › Listen (Oak 2.0 W2) › U06: hats `.n("[0 1]*4")`',
    base: {
      kind: "song",
      song: "usong.U06",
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
    id: "U06.chorus-ride",
    area: "U06",
    title: "The ride carries a skipping chorus rhythm",
    listenFor: "Does the skipping ride give the chorus more lift?",
    source:
      'docs/decisions.md › Listen (Oak 2.0 W2) › U06: jazz-soul `perc.chorus: v("<[cr, rd ~ rd rd rd ~ rd rd] [rd ~ rd rd rd ~ rd rd]!3 [cr, rd ~ rd rd rd ~ rd rd] [rd ~ rd rd rd ~ rd rd]!3>", V8)`',
    base: {
      kind: "song",
      song: "usong.U06",
      flavour: "flavour.jazz-soul",
    },
    edits: [
      {
        find: 'const percChorus = s("<[cr, rd*8] [rd*8]!3 [cr, rd*8] [rd*8]!3>").velocity("[1 .86 .94 .86]*2").swingBy(1/3, 4)',
        replace:
          'const percChorus = s("<[cr, rd ~ rd rd rd ~ rd rd] [rd ~ rd rd rd ~ rd rd]!3 [cr, rd ~ rd rd rd ~ rd rd] [rd ~ rd rd rd ~ rd rd]!3>").velocity("[1 .86 .94 .86]*2").swingBy(1/3, 4)',
      },
    ],
    loop: {
      fromBar: 16,
      bars: 8,
    },
    authorNote:
      "Changes the named shared chorus ride; preserves V8, swing and section-specific percussion variants.",
  }),
  defineProposal({
    id: "U06.light-chorus-kick",
    area: "U06",
    title: "Most chorus kicks become softer",
    listenFor: "Does the light kick keep the chorus moving under the ride?",
    source:
      'docs/decisions.md › Listen (Oak 2.0 W2) › U06: `kick.chorus: s("bd [bd bd] bd bd").velocity("[.35 [.35 1] .35 .35]")`',
    base: {
      kind: "song",
      song: "usong.U06",
      flavour: "flavour.jazz-soul",
    },
    edits: [
      {
        find: 'const kickChorus = s("bd ~ ~ bd bd ~ ~ ~").swingBy(1/3, 4)',
        replace: 'const kickChorus = s("bd [bd bd] bd bd").velocity("[.35 [.35 1] .35 .35]")',
      },
    ],
    loop: {
      fromBar: 16,
      bars: 8,
    },
    authorNote: "Changes the shared chorus kick; section-specific kick variants stay intact.",
  }),
];
