// Playable proposals from docs/decisions.md › Listen (Oak 2.0 W2) › A1.
import { defineProposal, type ProposalDef } from "./schema.ts";

export const A1_PROPOSALS: readonly ProposalDef[] = [
  defineProposal({
    id: "A1.higher-second-riser",
    area: "A1",
    title: "The second noise rise starts brighter",
    listenFor: "Does the brighter rise make the last chorus arrive with more energy?",
    source:
      'docs/decisions.md › Listen (Oak 2.0 W2) › A1: lift2 riser `s("pink").lpf("<600 1200 2400 4800>").lpenv(2).lpa(2.4).velocity("<.3 .45 .6 .8>")`',
    base: {
      kind: "song",
      song: "usong.A1",
      flavour: "flavour.pop",
    },
    edits: [
      {
        find: 'const percLift = s("pink").lpf("<300 600 1200 2400>").lpenv(2).lpa(2.4).velocity("<.3 .45 .6 .8>")',
        replace:
          'const percLift = s("pink").lpf("<300 600 1200 2400>").lpenv(2).lpa(2.4).velocity("<.3 .45 .6 .8>")\nconst percLift2 = s("pink").lpf("<600 1200 2400 4800>").lpenv(2).lpa(2.4).velocity("<.3 .45 .6 .8>")',
      },
      {
        find: "perc: arrange([4, percIntro], [8, percVerse], [4, percLift], [8, percChorus], [8, percVerse], [8, percBridge], [4, percLift], [8, percChorus2], [4, percOutro], [1, percOutro2]).gain(.11)",
        replace:
          "perc: arrange([4, percIntro], [8, percVerse], [4, percLift], [8, percChorus], [8, percVerse], [8, percBridge], [4, percLift2], [8, percChorus2], [4, percOutro], [1, percOutro2]).gain(.11)",
      },
    ],
    loop: {
      fromBar: 40,
      bars: 4,
    },
    authorNote:
      "Splits percLift so only lift2 changes; the builder will need the same split. Pop represents every flavour.",
  }),
  defineProposal({
    id: "A1.fewer-verse-hats",
    area: "A1",
    title: "The second verse hats play eighths",
    listenFor: "Does the less busy hat line give the verse more room?",
    source: "docs/decisions.md › Listen (Oak 2.0 W2) › A1: `hatsVerse2` `HH16` → `HH8` in pop and funk",
    base: {
      kind: "song",
      song: "usong.A1",
      flavour: "flavour.pop",
    },
    edits: [
      {
        find: 'const hatsVerse2 = s("[hh hh hh hh hh hh hh hh hh hh hh hh hh hh hh hh]").velocity("[1 .4 .6 .4 1 .4 .6 .4 1 .4 .6 .4 1 .4 .6 .4]")',
        replace:
          'const hatsVerse2 = s("[hh ~ hh ~ hh ~ hh ~ hh ~ hh ~ hh ~ hh ~]").velocity("[1 1 .6 1 1 1 .6 1 1 1 .6 1 1 1 .6 1]")',
      },
    ],
    loop: {
      fromBar: 24,
      bars: 8,
    },
    authorNote:
      "Pop represents funk. Expands HH8’s X.x.X.x.X.x.X.x. slots using the builder’s hat velocities (X=1, x=.6, rest=1).",
  }),
  defineProposal({
    id: "A1.duck-quiet-bass",
    area: "A1",
    title: "The kick briefly lowers the low electronic bass",
    listenFor: "Does the kick come through more clearly under the bass?",
    source:
      "docs/decisions.md › Listen (Oak 2.0 W2) › A1: electronic duck `.orbit(2)` on sub/wavetable bass; `.duckorbit(2).duckdepth(.6)` on intro, verse1, outro kick",
    base: {
      kind: "song",
      song: "usong.A1",
      flavour: "flavour.electronic",
    },
    edits: [
      {
        find: 'const bassIntro = note("<[c2@8 c2@8] [f1@8 f1@8]>").velocity("[1@8 1@8]").s("sine").decay(1.2).sustain(.7).postgain(.5)',
        replace:
          'const bassIntro = note("<[c2@8 c2@8] [f1@8 f1@8]>").velocity("[1@8 1@8]").s("sine").decay(1.2).sustain(.7).postgain(.5).orbit(2)',
      },
      {
        find: 'const bassVerse = note("<[c2@4 ~@2 c2@2 c2@4 ~@2 c2@2] [f1@4 ~@2 f1@2 f1@4 ~@2 f1@2]>").velocity("[1@4 1@2 1@2 1@4 1@2 1@2]").s("wt_bass").lpf(900).decay(.3).sustain(.5)',
        replace:
          'const bassVerse = note("<[c2@4 ~@2 c2@2 c2@4 ~@2 c2@2] [f1@4 ~@2 f1@2 f1@4 ~@2 f1@2]>").velocity("[1@4 1@2 1@2 1@4 1@2 1@2]").s("wt_bass").lpf(900).decay(.3).sustain(.5).orbit(2)',
      },
      {
        find: 'const bassBridge = note("<[c2@16] [f1@16]>").velocity("[1@16]").s("sine").decay(1.2).sustain(.7).postgain(.5)',
        replace:
          'const bassBridge = note("<[c2@16] [f1@16]>").velocity("[1@16]").s("sine").decay(1.2).sustain(.7).postgain(.5).orbit(2)',
      },
      {
        find: 'const bassOutro = note("<[c2@8 c2@8] [f1@8 f1@8]>").velocity("[1@8 1@8]").s("sine").decay(1.2).sustain(.7).postgain(.5)',
        replace:
          'const bassOutro = note("<[c2@8 c2@8] [f1@8 f1@8]>").velocity("[1@8 1@8]").s("sine").decay(1.2).sustain(.7).postgain(.5).orbit(2)',
      },
      {
        find: 'const bassOutro2 = note("[c2@16]").velocity("[1@16]").s("sine").decay(1.2).sustain(.7).postgain(.5)',
        replace:
          'const bassOutro2 = note("[c2@16]").velocity("[1@16]").s("sine").decay(1.2).sustain(.7).postgain(.5).orbit(2)',
      },
      {
        find: 'const kickIntro = s("[bd ~ ~ ~ ~ ~ ~ bd bd ~ bd ~ ~ ~ ~ ~]").velocity("[1 1 1 1 1 1 1 .8 1 1 .8 1 1 1 1 1]").bank("lofikit")',
        replace:
          'const kickIntro = s("[bd ~ ~ ~ ~ ~ ~ bd bd ~ bd ~ ~ ~ ~ ~]").velocity("[1 1 1 1 1 1 1 .8 1 1 .8 1 1 1 1 1]").bank("lofikit").duckorbit(2).duckdepth(.6)',
      },
      {
        find: 'const kickVerse = s("<[bd ~ ~ ~ bd ~ ~ ~ bd ~ ~ ~ bd ~ ~ ~]!7 [bd ~ ~ ~ bd ~ ~ ~ bd ~ ~ ~ bd ~ bd ~]>").velocity("<[1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1]!7 [1 1 1 1 1 1 1 1 1 1 1 1 1 1 .8 1]>").bank("oak909")',
        replace:
          'const kickVerse = s("<[bd ~ ~ ~ bd ~ ~ ~ bd ~ ~ ~ bd ~ ~ ~]!7 [bd ~ ~ ~ bd ~ ~ ~ bd ~ ~ ~ bd ~ bd ~]>").velocity("<[1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1]!7 [1 1 1 1 1 1 1 1 1 1 1 1 1 1 .8 1]>").bank("oak909").duckorbit(2).duckdepth(.6)',
      },
      {
        find: 'const kickOutro = s("<[bd ~ ~ ~ ~ ~ ~ bd bd ~ bd ~ ~ ~ ~ ~]!3 [bd ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~]>").velocity("<[1 1 1 1 1 1 1 .8 1 1 .8 1 1 1 1 1]!3 [1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1]>").bank("lofikit")',
        replace:
          'const kickOutro = s("<[bd ~ ~ ~ ~ ~ ~ bd bd ~ bd ~ ~ ~ ~ ~]!3 [bd ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~]>").velocity("<[1 1 1 1 1 1 1 .8 1 1 .8 1 1 1 1 1]!3 [1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1]>").bank("lofikit").duckorbit(2).duckdepth(.6)',
      },
    ],
    loop: {
      fromBar: 4,
      bars: 8,
    },
    authorNote:
      "Routes all sub/wavetable constants to orbit 2; duck triggers change only in the three named sections.",
  }),
  defineProposal({
    id: "A1.open-fifth-pad",
    area: "A1",
    title: "The pad holds two widely spaced notes",
    listenFor: "Does the open pad leave more room above the chords?",
    source: 'docs/decisions.md › Listen (Oak 2.0 W2) › A1: `CHORD.C.pad = "c5,g5"`, `CHORD.F.pad = "f4,c5"`',
    base: {
      kind: "song",
      song: "usong.A1",
      flavour: "flavour.pop",
    },
    edits: [
      {
        find: 'const padLift = note("<[[g3,c4,e4]@16] [[a3,c4,f4]@16]>").s("supersaw").attack(.6).release(.6).lpf(saw.range(500, 5000).slow(4)).postgain(.6).room(.25)',
        replace:
          'const padLift = note("<[[c5,g5]@16] [[f4,c5]@16]>").s("supersaw").attack(.6).release(.6).lpf(saw.range(500, 5000).slow(4)).postgain(.6).room(.25)',
      },
      {
        find: 'const padBridge = note("<[[g3,c4,e4]@16] [[a3,c4,f4]@16]>").s("supersaw").lpf(2000).postgain(.6).attack(1).release(2).room(.6).roomsize(6).orbit(3)',
        replace:
          'const padBridge = note("<[[c5,g5]@16] [[f4,c5]@16]>").s("supersaw").lpf(2000).postgain(.6).attack(1).release(2).room(.6).roomsize(6).orbit(3)',
      },
      {
        find: 'const padChorus = note("<[[g3,c4,e4]@16] [[a3,c4,f4]@16]>").s("supersaw").attack(.2).release(.8).lpf(3000).postgain(.6).room(.25)',
        replace:
          'const padChorus = note("<[[c5,g5]@16] [[f4,c5]@16]>").s("supersaw").attack(.2).release(.8).lpf(3000).postgain(.6).room(.25)',
      },
    ],
    loop: {
      fromBar: 44,
      bars: 8,
    },
    authorNote:
      "Expands the two literal pad voicings at every pad use. Pop represents all flavours; adoption still needs the documented chorus-tune clash check.",
  }),
];
