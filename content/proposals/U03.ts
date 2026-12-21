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
  defineProposal({
    id: "U03.hats-push",
    area: "U03",
    title: "The off-beat hats arrive a little later",
    listenFor: "Does the tiny delay make the hats feel less rigid?",
    source: 'docs/decisions.md › Listen (Oak 2.0 W2) › U03: off-beat push `.late("[0 .006]*4")`',
    base: {
      kind: "song",
      song: "usong.U03",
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
    id: "U03.light-quarter-kick",
    area: "U03",
    title: "The chorus kick marks every beat softly",
    listenFor: "Does the quiet kick let the ride carry the chorus?",
    source: "docs/decisions.md › Listen (Oak 2.0 W2) › U03: jazz-soul kick quarters `.velocity(.35)`",
    base: {
      kind: "song",
      song: "usong.U03",
      flavour: "flavour.jazz-soul",
    },
    edits: [
      {
        find: 'const kickChorus = s("bd ~ ~ bd bd ~ ~ ~")',
        replace: 'const kickChorus = s("bd*4").velocity(.35)',
      },
    ],
    loop: {
      fromBar: 16,
      bars: 8,
    },
    authorNote: "Applies the quarter-note kick expression to kickChorus only.",
  }),
  defineProposal({
    id: "U03.acid-gaps",
    area: "U03",
    title: "The acid bass leaves gaps around the kick",
    listenFor: "Does the new bass rhythm make the kick easier to hear?",
    source: "docs/decisions.md › Listen (Oak 2.0 W2) › U03: electronic low end as U01: `ACID_CHORUS`",
    base: {
      kind: "song",
      song: "usong.U03",
      flavour: "flavour.electronic",
    },
    edits: [
      {
        find: 'const bassPre = n("<[0 ~ 0 -3 0 ~ 0 ~ 0 ~ -3 0 0 ~ ~ 0] [3 ~ 3 0 3 ~ 3 ~ 3 ~ 0 3 3 ~ ~ 3]>").s("sawtooth").lpq(12).ftype("ladder").lpenv("<3 1.5 2 4>*8").lpd(.14).lps(0).decay(.2).sustain(.4)',
        replace:
          'const bassPre = n("<[0 ~ -3 0 ~ 0 -3 0 ~ 0 -3 0 ~ 0 -3 0] [3 ~ 0 3 ~ 3 0 3 ~ 3 0 3 ~ 3 0 3]>").s("sawtooth").lpq(12).ftype("ladder").lpenv("<3 1.5 2 4>*8").lpd(.14).lps(0).decay(.2).sustain(.4)',
      },
      {
        find: 'const bassChorus = n("<[0 ~ 0 -3 0 ~ 0 ~ 0 ~ -3 0 0 ~ ~ 0] [3 ~ 3 0 3 ~ 3 ~ 3 ~ 0 3 3 ~ ~ 3] [0 ~ 0 -3 0 ~ 0 ~ 0 ~ -3 0 0 ~ ~ 0] [-3 ~ -3 4 -3 ~ -3 ~ -3 ~ 4 -3 -3 ~ ~ -3] [0 ~ 0 -3 0 ~ 0 ~ 0 ~ -3 0 0 ~ ~ 0] [3 ~ 3 0 3 ~ 3 ~ 3 ~ 0 3 3 ~ ~ 3] [-3 ~ -3 4 -3 ~ -3 ~ -3 ~ 4 -3 -3 ~ ~ -3] [0 ~ 0 -3 0 ~ 0 ~ 0 ~ -3 0 0 ~ ~ 0]>").s("sawtooth").lpq(12).ftype("ladder").lpenv("<3 1.5 2 4>*8").lpd(.14).lps(0).decay(.2).sustain(.4)',
        replace:
          'const bassChorus = n("<[0 ~ -3 0 ~ 0 -3 0 ~ 0 -3 0 ~ 0 -3 0] [3 ~ 0 3 ~ 3 0 3 ~ 3 0 3 ~ 3 0 3] [0 ~ -3 0 ~ 0 -3 0 ~ 0 -3 0 ~ 0 -3 0] [-3 ~ 4 -3 ~ -3 4 -3 ~ -3 4 -3 ~ -3 4 -3] [0 ~ -3 0 ~ 0 -3 0 ~ 0 -3 0 ~ 0 -3 0] [3 ~ 0 3 ~ 3 0 3 ~ 3 0 3 ~ 3 0 3] [-3 ~ 4 -3 ~ -3 4 -3 ~ -3 4 -3 ~ -3 4 -3] [0 ~ -3 0 ~ 0 -3 0 ~ 0 -3 0 ~ 0 -3 0]>").s("sawtooth").lpq(12).ftype("ladder").lpenv("<3 1.5 2 4>*8").lpd(.14).lps(0).decay(.2).sustain(.4)',
      },
      {
        find: 'const bassLift = n("<[0 ~ 0 -3 0 ~ 0 ~ 0 ~ -3 0 0 ~ ~ 0] [3 ~ 3 0 3 ~ 3 ~ 3 ~ 0 3 3 ~ ~ 3]>").s("sawtooth").lpq(12).ftype("ladder").lpenv("<3 1.5 2 4>*8").lpd(.14).lps(0).decay(.2).sustain(.4)',
        replace:
          'const bassLift = n("<[0 ~ -3 0 ~ 0 -3 0 ~ 0 -3 0 ~ 0 -3 0] [3 ~ 0 3 ~ 3 0 3 ~ 3 0 3 ~ 3 0 3]>").s("sawtooth").lpq(12).ftype("ladder").lpenv("<3 1.5 2 4>*8").lpd(.14).lps(0).decay(.2).sustain(.4)',
      },
    ],
    loop: {
      fromBar: 16,
      bars: 8,
    },
    authorNote:
      "Uses the literal U01 cell, expanded to this song’s roots and octaves, wherever its full acid cell plays.",
  }),
  defineProposal({
    id: "U03.short-sub",
    area: "U03",
    title: "The sine bass fades sooner",
    listenFor: "Does the shorter bass leave the low end clearer?",
    source:
      "docs/decisions.md › Listen (Oak 2.0 W2) › U03: electronic low end as U01: `.decay(.3).sustain(0)`",
    base: {
      kind: "song",
      song: "usong.U03",
      flavour: "flavour.electronic",
    },
    edits: [
      {
        find: 'const bassIntro = n("<~ ~ [0@2 0@2] [3@2 3@2]>").s("sine").decay(1.2).sustain(.7).postgain(.5)',
        replace:
          'const bassIntro = n("<~ ~ [0@2 0@2] [3@2 3@2]>").s("sine").decay(.3).sustain(0).postgain(.5)',
      },
      {
        find: 'const bassVerse = n("<[0@6 0@4 0@6] [3@6 3@4 3@6]>").s("sine").decay(1.2).sustain(.7).postgain(.5)',
        replace:
          'const bassVerse = n("<[0@6 0@4 0@6] [3@6 3@4 3@6]>").s("sine").decay(.3).sustain(0).postgain(.5)',
      },
      {
        find: 'const bassVamp = n("<[0@2 0@2] [3@2 3@2]>").s("sine").decay(1.2).sustain(.7).postgain(.5)',
        replace: 'const bassVamp = n("<[0@2 0@2] [3@2 3@2]>").s("sine").decay(.3).sustain(0).postgain(.5)',
      },
      {
        find: 'const bassVerse2 = n("<[-7@6 -7@4 -7@6] [-4@6 -4@4 -4@6]>").s("sine").decay(1.2).sustain(.7).postgain(.5)',
        replace:
          'const bassVerse2 = n("<[-7@6 -7@4 -7@6] [-4@6 -4@4 -4@6]>").s("sine").decay(.3).sustain(0).postgain(.5)',
      },
      {
        find: 'const bassBridge = n("<0 3>").s("sine").decay(1.2).sustain(.7).postgain(.5)',
        replace: 'const bassBridge = n("<0 3>").s("sine").decay(.3).sustain(0).postgain(.5)',
      },
      {
        find: 'const bassOutro = n("<[0@3 ~] [3@3 ~]>").s("sine").decay(1.2).sustain(.7).postgain(.5)',
        replace: 'const bassOutro = n("<[0@3 ~] [3@3 ~]>").s("sine").decay(.3).sustain(0).postgain(.5)',
      },
      {
        find: 'const bassOutro2 = n("0").s("sine").decay(1.2).sustain(.7).postgain(.5)',
        replace: 'const bassOutro2 = n("0").s("sine").decay(.3).sustain(0).postgain(.5)',
      },
    ],
    loop: {
      fromBar: 4,
      bars: 8,
    },
    authorNote:
      "Shortens the constant sine envelopes; preserves their postgain. Mixed sine/acid envelopes are left alone.",
  }),
  defineProposal({
    id: "U03.last-chorus-tambourine",
    area: "U03",
    title: "A tambourine lifts the last chorus",
    listenFor: "Does the tambourine make the returning chorus feel brighter?",
    source:
      "docs/decisions.md › Listen (Oak 2.0 W2) › U03: Repeats: jazz-soul `percChorus2` the ride plus `[~ tb]*4`",
    base: {
      kind: "song",
      song: "usong.U03",
      flavour: "flavour.jazz-soul",
    },
    edits: [
      {
        find: 'const percChorus = s("<[cr, rd ~ rd rd rd ~ rd rd] [rd ~ rd rd rd ~ rd rd]!3 [cr, rd ~ rd rd rd ~ rd rd] [rd ~ rd rd rd ~ rd rd]!3>").velocity("[1 .86 .94 .86]*2")',
        replace:
          'const percChorus = s("<[cr, rd ~ rd rd rd ~ rd rd] [rd ~ rd rd rd ~ rd rd]!3 [cr, rd ~ rd rd rd ~ rd rd] [rd ~ rd rd rd ~ rd rd]!3>").velocity("[1 .86 .94 .86]*2")\nconst percChorus2 = stack(s("<[cr, rd ~ rd rd rd ~ rd rd] [rd ~ rd rd rd ~ rd rd]!3 [cr, rd ~ rd rd rd ~ rd rd] [rd ~ rd rd rd ~ rd rd]!3>").velocity("[1 .86 .94 .86]*2"), s("[~ tb]*4"))',
      },
      {
        find: 'perc: arrange([4, percIntro], [8, percVerse], [4, percPre], [8, percChorus], [4, percVamp], [8, percVerse2], [8, percBridge], [4, percLift], [8, percChorus], [4, percOutro], [1, percOutro2]).bank("jazzkit").swingBy(1/3, 4).gain(.16)',
        replace:
          'perc: arrange([4, percIntro], [8, percVerse], [4, percPre], [8, percChorus], [4, percVamp], [8, percVerse2], [8, percBridge], [4, percLift], [8, percChorus2], [4, percOutro], [1, percOutro2]).bank("jazzkit").swingBy(1/3, 4).gain(.16)',
      },
    ],
    loop: {
      fromBar: 48,
      bars: 8,
    },
    authorNote:
      "Splits percChorus so only chorus2 changes; the builder will need the same split. Stacks the existing ride expression with the proposed tambourine; the track supplies its bank and gain.",
  }),
  defineProposal({
    id: "U03.last-chorus-shaker",
    area: "U03",
    title: "A shaker joins halfway through the last chorus",
    listenFor: "Does the shaker give the second half a lift?",
    source:
      "docs/decisions.md › Listen (Oak 2.0 W2) › U03: Repeats: electronic `percChorus2` the chorus perc plus `sh*8` in bars 5–8",
    base: {
      kind: "song",
      song: "usong.U03",
      flavour: "flavour.electronic",
    },
    edits: [
      {
        find: 'const percChorus = s("<cr ~!3 cr ~!3>").bank("oak909")',
        replace:
          'const percChorus = s("<cr ~!3 cr ~!3>").bank("oak909")\nconst percChorus2 = stack(s("<cr ~!3 cr ~!3>").bank("oak909"), arrange([4, silence], [4, s("sh*8")]))',
      },
      {
        find: "perc: arrange([4, percIntro], [8, percVerse], [4, percPre], [8, percChorus], [4, percVamp], [8, percVerse2], [8, percBridge], [4, percLift], [8, percChorus], [4, percOutro], [1, percOutro2]).gain(.05)",
        replace:
          "perc: arrange([4, percIntro], [8, percVerse], [4, percPre], [8, percChorus], [4, percVamp], [8, percVerse2], [8, percBridge], [4, percLift], [8, percChorus2], [4, percOutro], [1, percOutro2]).gain(.05)",
      },
    ],
    loop: {
      fromBar: 52,
      bars: 4,
    },
    authorNote:
      "Splits percChorus so only chorus2 changes; the builder will need the same split. The shaker uses the default kit, outside the shared expression’s oak909 bank.",
  }),
];
