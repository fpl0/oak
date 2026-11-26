// Playable proposals from docs/decisions.md › Listen (Oak 2.0 W2) › U01.
import { defineProposal, type ProposalDef } from "./schema.ts";

export const U01_PROPOSALS: readonly ProposalDef[] = [
  defineProposal({
    id: "U01.acid-gaps",
    area: "U01",
    title: "The acid bass leaves more gaps",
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
        find: 'const bassChorus = n("<[0 0 7 0 ~ 0 7 0 0 ~ 7 0 0 0 7 ~] [4 4 11 4 ~ 4 11 4 4 ~ 11 4 4 4 11 ~] [5 5 12 5 ~ 5 12 5 5 ~ 12 5 5 5 12 ~] [3 3 10 3 ~ 3 10 3 3 ~ 10 3 3 3 10 ~]>").s("sawtooth").lpq(14).ftype("ladder").lpenv("<4 2 3 6>*8").lpd(.16).lps(0).decay(.2).sustain(.4)',
        replace:
          'const bassChorus = n("<[0 ~ 7 0 ~ 0 7 0 ~ 0 7 0 ~ 0 7 0] [4 ~ 11 4 ~ 4 11 4 ~ 4 11 4 ~ 4 11 4] [5 ~ 12 5 ~ 5 12 5 ~ 5 12 5 ~ 5 12 5] [3 ~ 10 3 ~ 3 10 3 ~ 3 10 3 ~ 3 10 3]>").s("sawtooth").lpq(14).ftype("ladder").lpenv("<4 2 3 6>*8").lpd(.16).lps(0).decay(.2).sustain(.4)',
      },
      {
        find: 'const bassBridge = n("<5 3 4 [4 4 11 4 ~ 4 11 4 4 ~ 11 4 4 4 11 ~]>").s("sine").decay(1.2).sustain(.6).postgain(.5)',
        replace:
          'const bassBridge = n("<5 3 4 [4 ~ 11 4 ~ 4 11 4 ~ 4 11 4 ~ 4 11 4]>").s("sine").decay(1.2).sustain(.6).postgain(.5)',
      },
      {
        find: 'const bassOutro = n("<[0 0 7 0 ~ 0 7 0 0 ~ 7 0 0 0 7 ~] [3 3 10 3 ~ 3 10 3 3 ~ 10 3 3 3 10 ~] [4 4 11 4 ~ 4 11 4 4 ~ 11 4 4 4 11 ~] 0>").s("sawtooth").lpq(12).ftype("ladder").lpenv("<3 1.5 2 4>*8").lpd(.14).lps(0).decay(.2).sustain(.4)',
        replace:
          'const bassOutro = n("<[0 ~ 7 0 ~ 0 7 0 ~ 0 7 0 ~ 0 7 0] [3 ~ 10 3 ~ 3 10 3 ~ 3 10 3 ~ 3 10 3] [4 ~ 11 4 ~ 4 11 4 ~ 4 11 4 ~ 4 11 4] 0>").s("sawtooth").lpq(12).ftype("ladder").lpenv("<3 1.5 2 4>*8").lpd(.14).lps(0).decay(.2).sustain(.4)',
      },
    ],
    loop: {
      fromBar: 13,
      bars: 8,
    },
    authorNote:
      "Expands the literal degree cell at each existing ACID_CHORUS use, including the bridge pickup and outro; the downbeat root stays.",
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
        find: 'const bassIntro = n("<[0@2 0@2] [3@2 3@2] [0@2 0@2] [4@2 4 4]>").s("sine").decay(1.2).sustain(.6).postgain(.5)',
        replace:
          'const bassIntro = n("<[0@2 0@2] [3@2 3@2] [0@2 0@2] [4@2 4 4]>").s("sine").decay(.3).sustain(0).postgain(.5)',
      },
      {
        find: 'const bassBridge = n("<5 3 4 [4 4 11 4 ~ 4 11 4 4 ~ 11 4 4 4 11 ~]>").s("sine").decay(1.2).sustain(.6).postgain(.5)',
        replace:
          'const bassBridge = n("<5 3 4 [4 4 11 4 ~ 4 11 4 4 ~ 11 4 4 4 11 ~]>").s("sine").decay(.3).sustain(0).postgain(.5)',
      },
    ],
    loop: {
      fromBar: 0,
      bars: 4,
    },
    authorNote: "Changes only the intro and bridge sine envelopes; preserves postgain(.5).",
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
        find: 'chords: arrange([4, chordsIntro], [8, chordsVerse], [1, chordsBreak], [8, chordsChorus], [4, chordsBridge], [8, chordsChorus], [4, chordsOutro]).scale("C3:major").s("piano").gain(.23).pan(.42).room(.25)',
        replace:
          'chords: arrange([4, chordsIntro], [8, chordsVerse], [1, chordsBreak], [8, chordsChorus], [4, chordsBridge], [8, chordsChorus], [4, chordsOutro]).scale("C3:major").s("piano").gain(.23).pan(.42).lpf(2200).room(.4)',
      },
    ],
    loop: {
      fromBar: 4,
      bars: 8,
    },
    authorNote: "Applies the filter and room change to pop chords only.",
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
        find: 'mel: arrange([4, silence], [8, melVerse], [1, silence], [8, melChorus], [4, melBridge], [8, melChorus], [4, melOutro]).scale("C4:major").s("piano").gain(.61).pan(.58).room(.25)',
        replace:
          'mel: arrange([4, silence], [8, melVerse], [1, silence], [8, melChorus], [4, melBridge], [8, melChorus], [4, melOutro]).scale("C4:major").s("piano").gain(.61).pan(.58).room(.15)',
      },
    ],
    loop: {
      fromBar: 4,
      bars: 8,
    },
    authorNote: "The tune change follows the pop chords clause; heard in pop.",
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
