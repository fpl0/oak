// Playable proposals from docs/decisions.md › Listen (Oak 2.0 W2) › U01.
import { defineProposal, type ProposalDef } from "./schema.ts";

export const U01_PROPOSALS: readonly ProposalDef[] = [
  defineProposal({
    id: "U01.acid-gaps",
    area: "U01",
    title: "The acid bass leaves beats 2, 3 and 4 to the kick",
    listenFor: "Does the kick come through more clearly between the bass notes?",
    source:
      "docs/decisions.md › Listen (Oak 2.0 W2) › U01: electronic `ACID_CHORUS` → `[r ~ r+7 r ~ r r+7 r ~ r r+7 r ~ r r+7 r]`",
    base: {
      kind: "song",
      song: "usong.U01",
      flavour: "flavour.electronic",
    },
    edits: [
      {
        find: 'const bassChorus = n("<[0 0 7 0 ~ 0 7 0 0 ~ 7 0 0 0 7 ~] [4 4 11 4 ~ 4 11 4 4 ~ 11 4 4 4 11 ~] [5 5 12 5 ~ 5 12 5 5 ~ 12 5 5 5 12 ~] [3 3 10 3 ~ 3 10 3 3 ~ 10 3 3 3 10 ~]>")',
        replace:
          'const bassChorus = n("<[0 ~ 7 0 ~ 0 7 0 ~ 0 7 0 ~ 0 7 ~] [4 ~ 11 4 ~ 4 11 4 ~ 4 11 4 ~ 4 11 ~] [5 ~ 12 5 ~ 5 12 5 ~ 5 12 5 ~ 5 12 ~] [3 ~ 10 3 ~ 3 10 3 ~ 3 10 3 ~ 3 10 ~]>")',
      },
      {
        find: 'const bassBridge = n("<5 3 4 [4 4 11 4 ~ 4 11 4 4 ~ 11 4 4 4 11 ~]>")',
        replace: 'const bassBridge = n("<5 3 4 [4 ~ 11 4 ~ 4 11 4 ~ 4 11 4 ~ 4 11 ~]>")',
      },
      {
        find: 'const bassOutro = n("<[0 0 7 0 ~ 0 7 0 0 ~ 7 0 0 0 7 ~] [3 3 10 3 ~ 3 10 3 3 ~ 10 3 3 3 10 ~] [4 4 11 4 ~ 4 11 4 4 ~ 11 4 4 4 11 ~] 0>")',
        replace:
          'const bassOutro = n("<[0 ~ 7 0 ~ 0 7 0 ~ 0 7 0 ~ 0 7 ~] [3 ~ 10 3 ~ 3 10 3 ~ 3 10 3 ~ 3 10 ~] [4 ~ 11 4 ~ 4 11 4 ~ 4 11 4 ~ 4 11 ~] 0>")',
      },
    ],
    loop: {
      fromBar: 13,
      bars: 8,
    },
    authorNote:
      "The current line keeps the first root and leaves beats 2, 3 and 4 to the kick. Its extra rest on the last sixteenth gives the next downbeat space. The same change is in the bridge pickup and outro.",
  }),
  defineProposal({
    id: "U01.short-sub",
    area: "U01",
    title: "The low sine bass fades sooner",
    listenFor: "Does the low end feel clearer when the bass fades sooner?",
    source: "docs/decisions.md › Listen (Oak 2.0 W2) › U01: intro/bridge sine sub `.decay(.3).sustain(0)`",
    base: {
      kind: "song",
      song: "usong.U01",
      flavour: "flavour.electronic",
    },
    edits: [
      {
        find: 'const bassIntro = n("<[0@2 0@2] [3@2 3@2] [0@2 0@2] [4@2 4 4]>").s("sine").decay(1.2).sustain(.6)',
        replace:
          'const bassIntro = n("<[0@2 0@2] [3@2 3@2] [0@2 0@2] [4@2 4 4]>").s("sine").decay(.3).sustain(0)',
      },
      {
        find: 'const bassBridge = n("<5 3 4 [4 ~ 11 4 ~ 4 11 4 ~ 4 11 4 ~ 4 11 ~]>").s("sine").decay(1.2).sustain(.6)',
        replace:
          'const bassBridge = n("<5 3 4 [4 ~ 11 4 ~ 4 11 4 ~ 4 11 4 ~ 4 11 ~]>").s("sine").decay(.3).sustain(0)',
      },
    ],
    loop: {
      fromBar: 0,
      bars: 4,
    },
    authorNote:
      "Both sine parts already use the short decay. The bridge keeps its revised pickup and postgain.",
  }),
  defineProposal({
    id: "U01.warmer-chords",
    area: "U01",
    title: "The piano chords sound darker and more spacious",
    listenFor: "Do the darker chords leave more room for the tune?",
    source: "docs/decisions.md › Listen (Oak 2.0 W2) › U01: pop chords `.lpf(2200).room(.4)`",
    base: {
      kind: "song",
      song: "usong.U01",
      flavour: "flavour.pop",
    },
    edits: [
      {
        find: '.scale("C3:major").s("piano").gain(.23).pan(.42).room(.25)',
        replace: '.scale("C3:major").s("piano").lpf(2200).gain(.23).pan(.42).room(.4)',
      },
    ],
    loop: {
      fromBar: 4,
      bars: 8,
    },
    authorNote: "The pop piano now has its 2200 Hz filter before gain and a room setting of .4.",
  }),
  defineProposal({
    id: "U01.closer-tune",
    area: "U01",
    title: "The tune has less room around it",
    listenFor: "Does the tune feel closer with less room sound?",
    source: "docs/decisions.md › Listen (Oak 2.0 W2) › U01: tune `.room(.15)`",
    base: {
      kind: "song",
      song: "usong.U01",
      flavour: "flavour.pop",
    },
    edits: [
      {
        find: '.scale("C4:major").s("piano").gain(.61).pan(.58).room(.25)',
        replace: '.scale("C4:major").s("piano").gain(.61).pan(.58).room(.15)',
      },
    ],
    loop: {
      fromBar: 4,
      bars: 8,
    },
    authorNote: "Both pop choruses share the closer room setting on the tune.",
  }),
  defineProposal({
    id: "U01.bass-fifths",
    area: "U01",
    title: "The bass uses smaller jumps on two chords",
    listenFor: "Do the smaller bass jumps make the chorus feel steadier?",
    source:
      "docs/decisions.md › Listen (Oak 2.0 W2) › U01: indie `INDIE_CHORUS_BASS` `[r r+4]*4` on the Am and F bars",
    base: {
      kind: "song",
      song: "usong.U01",
      flavour: "flavour.indie",
    },
    edits: [
      {
        find: 'const bassChorus = n("<[[0 7]*4] [[4 11]*4] [[5 12]*4] [[3 10]*4]>")',
        replace: 'const bassChorus = n("<[[0 7]*4] [[4 11]*4] [[5 9]*4] [[3 7]*4]>")',
      },
      {
        find: 'const bassOutro = n("<[[0 7]*4] [[3 10]*4] [[4 11]*4] 0>")',
        replace: 'const bassOutro = n("<[[0 7]*4] [[3 7]*4] [[4 11]*4] 0>")',
      },
    ],
    loop: {
      fromBar: 13,
      bars: 8,
    },
    authorNote:
      "Changes only Am and F cells generated by INDIE_CHORUS_BASS; includes the F cell in the outro.",
  }),
  defineProposal({
    id: "U01.hats-alternate",
    area: "U01",
    title: "The verse hi-hats alternate between two samples",
    listenFor: "Do the hats sound more like two hands playing?",
    source: 'docs/decisions.md › Listen (Oak 2.0 W2) › U01: hats `.n("0 1")`',
    base: {
      kind: "song",
      song: "usong.U01",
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
    id: "U01.softer-fill",
    area: "U01",
    title: "The verse snare fill ends with softer strokes",
    listenFor: "Does the fill lead into the next section more smoothly?",
    source: 'docs/decisions.md › Listen (Oak 2.0 W2) › U01: snare fills `.velocity("<1!7 [1 1 .7 .85]>")`',
    base: {
      kind: "song",
      song: "usong.U01",
      flavour: "flavour.pop",
    },
    edits: [
      {
        find: 'const snareVerse = s("<[~ sd ~ sd]!7 [~ sd ~ [sd sd]]>")',
        replace: 'const snareVerse = s("<[~ sd ~ sd]!7 [~ sd ~ [sd sd]]>").velocity("<1!7 [1 1 .7 .85]>")',
      },
    ],
    loop: {
      fromBar: 4,
      bars: 8,
    },
    authorNote:
      "Places the literal eight-bar velocity fragment on snareVerse, the pop eight-bar snare-fill line. Other fills have different lengths or existing clap accents.",
  }),
  defineProposal({
    id: "U01.light-quarter-kick",
    area: "U01",
    title: "The kick marks every beat softly",
    listenFor: "Does the quiet kick support the ride without weighing it down?",
    source: 'docs/decisions.md › Listen (Oak 2.0 W2) › U01: jazz-soul kick `s("bd*4").velocity(.35)`',
    base: {
      kind: "song",
      song: "usong.U01",
      flavour: "flavour.jazz-soul",
    },
    edits: [
      {
        find: 'const kickVerse = s("bd ~ bd ~")',
        replace: 'const kickVerse = s("bd*4").velocity(.35)',
      },
    ],
    loop: {
      fromBar: 4,
      bars: 8,
    },
    authorNote: "Heard in the verse alongside the sidestick; only kickVerse changes.",
  }),
  defineProposal({
    id: "U01.sidestick-on-four",
    area: "U01",
    title: "The verse sidestick waits until beat four",
    listenFor: "Does the later sidestick leave the verse more open?",
    source: "docs/decisions.md › Listen (Oak 2.0 W2) › U01: sidestick on 4 only in the verse",
    base: {
      kind: "song",
      song: "usong.U01",
      flavour: "flavour.jazz-soul",
    },
    edits: [
      {
        find: 'const snareVerse = s("<[~ rim ~ rim]!7 [~ rim ~ [sd sd]]>")',
        replace: 'const snareVerse = s("<[~ ~ ~ rim]!7 [~ ~ ~ [sd sd]]>")',
      },
    ],
    loop: {
      fromBar: 4,
      bars: 8,
    },
    authorNote: "Removes beat-two sidesticks while preserving the last-bar snare fill on beat four.",
  }),
];
