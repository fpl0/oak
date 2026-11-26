// Playable proposals from docs/decisions.md › Listen (Oak 2.0 W2) › R3.
import { defineProposal, type ProposalDef } from "./schema.ts";

export const R3_PROPOSALS: readonly ProposalDef[] = [
  defineProposal({
    id: "R3.kick-tresillo",
    area: "R3",
    title: "The kick follows the bass rhythm",
    listenFor: "Does the shared kick rhythm make the groove feel tighter?",
    source:
      'docs/decisions.md › Listen (Oak 2.0 W2) › R3: funk and electronic `s("bd ~ ~ bd ~ ~ bd ~")` in coro, montuno and mambo',
    base: {
      kind: "song",
      song: "usong.R3",
      flavour: "flavour.funk",
    },
    edits: [
      {
        find: 'const kickChorus = s("[bd ~ ~ bd ~ ~ bd ~ ~ ~ ~ ~ bd ~ ~ bd]").velocity("[1 1 1 .8 1 1 .8 1 1 1 1 1 .8 1 1 .8]").decay(.35).sustain(0)',
        replace:
          'const kickChorus = s("bd ~ ~ bd ~ ~ bd ~").velocity("[1 1 1 .8 1 1 .8 1 1 1 1 1 .8 1 1 .8]").decay(.35).sustain(0)',
      },
      {
        find: 'const kickVamp = s("[bd ~ ~ ~ ~ ~ bd ~ ~ bd ~ ~ bd ~ ~ ~]").velocity("[1 1 1 1 1 1 .8 1 1 .8 1 1 .8 1 1 1]").decay(.35).sustain(0)',
        replace:
          'const kickVamp = s("bd ~ ~ bd ~ ~ bd ~").velocity("[1 1 1 1 1 1 .8 1 1 .8 1 1 .8 1 1 1]").decay(.35).sustain(0)',
      },
      {
        find: 'const kickLift = s("[bd ~ ~ ~ ~ ~ bd ~ ~ bd ~ ~ bd ~ ~ ~]").velocity("[1 1 1 1 1 1 .8 1 1 .8 1 1 .8 1 1 1]").decay(.35).sustain(0)',
        replace:
          'const kickLift = s("bd ~ ~ bd ~ ~ bd ~").velocity("[1 1 1 1 1 1 .8 1 1 .8 1 1 .8 1 1 1]").decay(.35).sustain(0)',
      },
    ],
    loop: {
      fromBar: 12,
      bars: 8,
    },
    authorNote:
      "Funk represents electronic. Changes only the sound pattern in the three named section constants; preserves each velocity and the 808 choke.",
  }),
  defineProposal({
    id: "R3.short-bass",
    area: "R3",
    title: "The bass notes stop earlier",
    listenFor: "Does a shorter bass leave the groove more space?",
    source: "docs/decisions.md › Listen (Oak 2.0 W2) › R3: or bass `.clip(.6)`",
    base: {
      kind: "song",
      song: "usong.R3",
      flavour: "flavour.funk",
    },
    edits: [
      {
        find: 'bass: arrange([4, bassIntro], [8, bassVerse], [8, bassChorus], [8, bassVerse], [8, bassBreak], [8, bassVamp], [8, bassLift], [4, bassOutro]).s("fingerbass").lpf(850).gain(.63)',
        replace:
          'bass: arrange([4, bassIntro], [8, bassVerse], [8, bassChorus], [8, bassVerse], [8, bassBreak], [8, bassVamp], [8, bassLift], [4, bassOutro]).s("fingerbass").lpf(850).gain(.63).clip(.6)',
      },
    ],
    loop: {
      fromBar: 12,
      bars: 8,
    },
    authorNote:
      "Funk represents electronic; clip is added to the bass track, with all notes and levels retained.",
  }),
  defineProposal({
    id: "R3.lower-mambo-keys",
    area: "R3",
    title: "The mambo keyboard moves down an octave",
    listenFor: "Are the horns easier to hear above the lower keyboard?",
    source: "docs/decisions.md › Listen (Oak 2.0 W2) › R3: the mambo keys’ montuno down an octave (C3–C4)",
    base: {
      kind: "song",
      song: "usong.R3",
      flavour: "flavour.pop",
    },
    edits: [
      {
        find: 'const keysLift = note("<[[c4,e4,g4]@2 ~@4 [e4,g4,c5]@2 ~@2 [c4,e4,g4]@2 [e4,g4,c5]@2 ~@2] [~@2 [b3,d4,g4]@2 [d4,f4,g4]@2 ~@2 [b3,d4,g4]@2 ~@2 [d4,f4,g4]@2 [e4,g4,c5]@2]>").velocity("<[.8@2 1@4 .95@2 1@2 .8@2 .95@2 1@2] [1@2 .8@2 .95@2 1@2 .8@2 1@2 .95@2 1@2]>")',
        replace:
          'const keysLift = note("<[[c4,e4,g4]@2 ~@4 [e4,g4,c5]@2 ~@2 [c4,e4,g4]@2 [e4,g4,c5]@2 ~@2] [~@2 [b3,d4,g4]@2 [d4,f4,g4]@2 ~@2 [b3,d4,g4]@2 ~@2 [d4,f4,g4]@2 [e4,g4,c5]@2]>").velocity("<[.8@2 1@4 .95@2 1@2 .8@2 .95@2 1@2] [1@2 .8@2 .95@2 1@2 .8@2 1@2 .95@2 1@2]>").transpose(-12)',
      },
    ],
    loop: {
      fromBar: 44,
      bars: 8,
    },
    authorNote:
      "The named one-octave move applies only to keysLift, the mambo section; pop represents every flavour.",
  }),
  defineProposal({
    id: "R3.mambo-ending",
    area: "R3",
    title: "The mambo drums close with one shared rhythm",
    listenFor: "Does the shared final-bar rhythm make the ending clearer?",
    source:
      'docs/decisions.md › Listen (Oak 2.0 W2) › R3: mambo bar 8 (bar 52), drum/percussion `"<…!7 [x ~ ~ x ~ ~ x ~]>"` as a `struct`',
    base: {
      kind: "song",
      song: "usong.R3",
      flavour: "flavour.pop",
    },
    edits: [
      {
        find: 'const kickLift = s("[bd ~ ~ ~ ~ ~ bd ~ ~ ~ ~ ~ bd ~ ~ ~]").velocity("[1 1 1 1 1 1 .8 1 1 1 1 1 .8 1 1 1]")',
        replace:
          'const kickLift = s("[bd ~ ~ ~ ~ ~ bd ~ ~ ~ ~ ~ bd ~ ~ ~]").velocity("[1 1 1 1 1 1 .8 1 1 1 1 1 .8 1 1 1]").lastOf(8, p => p.struct("x ~ ~ x ~ ~ x ~"))',
      },
      {
        find: 'const snareLift = s("<[cr ~ ~ ~ cp ~ ~ ~ ~ ~ ~ ~ cp ~ ~ ~] [~ ~ ~ ~ cp ~ ~ ~ ~ ~ ~ ~ cp ~ ~ ~]!6 [~ ~ ~ ~ ~ ~ ~ ~ lt ~ lt mt mt ~ ht ht]>").velocity("<[.9 1 1 1 .9 1 1 1 1 1 1 1 .9 1 1 1] [1 1 1 1 .9 1 1 1 1 1 1 1 .9 1 1 1]!6 [1 1 1 1 1 1 1 1 .85 1 .85 .85 .85 1 .85 .85]>")',
        replace:
          'const snareLift = s("<[cr ~ ~ ~ cp ~ ~ ~ ~ ~ ~ ~ cp ~ ~ ~] [~ ~ ~ ~ cp ~ ~ ~ ~ ~ ~ ~ cp ~ ~ ~]!6 [~ ~ ~ ~ ~ ~ ~ ~ lt ~ lt mt mt ~ ht ht]>").velocity("<[.9 1 1 1 .9 1 1 1 1 1 1 1 .9 1 1 1] [1 1 1 1 .9 1 1 1 1 1 1 1 .9 1 1 1]!6 [1 1 1 1 1 1 1 1 .85 1 .85 .85 .85 1 .85 .85]>").lastOf(8, p => p.struct("x ~ ~ x ~ ~ x ~"))',
      },
      {
        find: 'const hatsLift = s("[sh sh sh sh sh sh sh sh sh sh sh sh sh sh sh sh]").velocity("[1 .55 .55 .55 1 .55 .55 .55 1 .55 .55 .55 1 .55 .55 .55]")',
        replace:
          'const hatsLift = s("[sh sh sh sh sh sh sh sh sh sh sh sh sh sh sh sh]").velocity("[1 .55 .55 .55 1 .55 .55 .55 1 .55 .55 .55 1 .55 .55 .55]").lastOf(8, p => p.struct("x ~ ~ x ~ ~ x ~"))',
      },
      {
        find: 'const percLift = s("<[clave ~ ~ ~ ~ ~ clave ~ ~ ~ ~ ~ clave ~ ~ ~] [~ ~ ~ ~ clave ~ ~ ~ clave ~ ~ ~ ~ ~ ~ ~]>").velocity("<[1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1] [1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1]>")',
        replace:
          'const percLift = s("<[clave ~ ~ ~ ~ ~ clave ~ ~ ~ ~ ~ clave ~ ~ ~] [~ ~ ~ ~ clave ~ ~ ~ clave ~ ~ ~ ~ ~ ~ ~]>").velocity("<[1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1] [1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1]>").lastOf(8, p => p.struct("x ~ ~ x ~ ~ x ~"))',
      },
      {
        find: 'const perc2Lift = s("<[cb ~ ~ ~ cb ~ cb ~ ~ ~ cb ~ cb ~ ~ ~] [cb ~ ~ ~ cb ~ cb ~ ~ ~ cb ~ cb ~ ~ ~] [~ ~ cb ~ ~ ~ cb ~ cb ~ ~ ~ cb ~ cb ~] [~ ~ cb ~ ~ ~ cb ~ cb ~ ~ ~ cb ~ cb ~]>").velocity("<[1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1] [1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1] [1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1] [1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1]>")',
        replace:
          'const perc2Lift = s("<[cb ~ ~ ~ cb ~ cb ~ ~ ~ cb ~ cb ~ ~ ~] [cb ~ ~ ~ cb ~ cb ~ ~ ~ cb ~ cb ~ ~ ~] [~ ~ cb ~ ~ ~ cb ~ cb ~ ~ ~ cb ~ cb ~] [~ ~ cb ~ ~ ~ cb ~ cb ~ ~ ~ cb ~ cb ~]>").velocity("<[1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1] [1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1] [1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1] [1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1]>").lastOf(8, p => p.struct("x ~ ~ x ~ ~ x ~"))',
      },
      {
        find: 'const perc3Lift = s("[conga ~ conga ~ conga ~ conga ~ conga ~ conga ~ conga ~ conga ~]").n("[0 0 0 0 2 0 0 0 0 0 0 0 6 0 0 0]").velocity("[.4 1 .4 1 .75 1 .4 1 .4 1 .4 1 .95 1 .9 1]")',
        replace:
          'const perc3Lift = s("[conga ~ conga ~ conga ~ conga ~ conga ~ conga ~ conga ~ conga ~]").n("[0 0 0 0 2 0 0 0 0 0 0 0 6 0 0 0]").velocity("[.4 1 .4 1 .75 1 .4 1 .4 1 .4 1 .95 1 .9 1]").lastOf(8, p => p.struct("x ~ ~ x ~ ~ x ~"))',
      },
    ],
    loop: {
      fromBar: 48,
      bars: 4,
    },
    authorNote:
      "Applies the specified struct only in bar 8 using lastOf; the preceding seven bars keep their original patterns. Applies to every drum/percussion constant used in mambo; pop represents every flavour.",
  }),
];
