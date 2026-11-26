// Playable proposals from docs/decisions.md › Listen (Oak 2.0 W2) › R1.
import { defineProposal, type ProposalDef } from "./schema.ts";

export const R1_PROPOSALS: readonly ProposalDef[] = [
  defineProposal({
    id: "R1.no-opening-crash",
    area: "R1",
    title: "The opening starts without a crash",
    listenFor: "Is the single drum line clearer without the opening crash?",
    source: 'docs/decisions.md › Listen (Oak 2.0 W2) › R1: `intro: "................"` in `BASE_PERC`',
    base: {
      kind: "song",
      song: "usong.R1",
      flavour: "flavour.pop",
    },
    edits: [
      {
        find: 'const percIntro = s("<[cr ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~] [~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~]!3>").velocity("<[1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1] [1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1]!3>")',
        replace: "const percIntro = silence",
      },
    ],
    loop: {
      fromBar: 0,
      bars: 4,
    },
    authorNote: "The all-rest BASE_PERC intro generates silence; pop represents every flavour.",
  }),
  defineProposal({
    id: "R1.linear-intro",
    area: "R1",
    title: "The opening drums take turns",
    listenFor: "Can you hear one drum hit at a time in the opening?",
    source:
      'docs/decisions.md › Listen (Oak 2.0 W2) › R1: kick `"X.....x.....x..."`, snare `"...g.....g....X."`, hats `".xx.xx.xx.xx.x.x"`',
    base: {
      kind: "song",
      song: "usong.R1",
      flavour: "flavour.pop",
    },
    edits: [
      {
        find: 'const kickIntro = s("<[bd ~ ~ bd ~ ~ bd ~ ~ ~ bd ~ ~ ~ ~ ~]!4>").velocity("<[1 1 1 .8 1 1 .8 1 1 1 .8 1 1 1 1 1]!4>")',
        replace:
          'const kickIntro = s("[bd ~ ~ ~ ~ ~ bd ~ ~ ~ ~ ~ bd ~ ~ ~]").velocity("[1 1 1 1 1 1 .8 1 1 1 1 1 .8 1 1 1]")',
      },
      {
        find: 'const snareIntro = s("<[~ ~ ~ ~ sd ~ ~ sd ~ sd ~ sd sd ~ ~ sd]!3 [~ ~ ~ ~ sd ~ ~ sd ~ sd ~ ~ sd sd sd sd]>").velocity("<[1 1 1 1 1 1 1 .3 1 .3 1 .3 1 1 1 .3]!3 [1 1 1 1 1 1 1 .3 1 .3 1 1 1 .3 1 1]>")',
        replace:
          'const snareIntro = s("[~ ~ ~ sd ~ ~ ~ ~ ~ sd ~ ~ ~ ~ sd ~]").velocity("[1 1 1 .3 1 1 1 1 1 .3 1 1 1 1 1 1]")',
      },
      {
        find: 'const hatsIntro = s("<[hh hh hh hh hh hh hh hh hh hh hh hh hh hh hh hh]!4>").velocity("<[1 .4 .6 .4 1 .4 .6 .4 1 .4 .6 .4 1 .4 .6 .4]!4>")',
        replace:
          'const hatsIntro = s("[~ hh hh ~ hh hh ~ hh hh ~ hh hh ~ hh ~ hh]").velocity("[1 .6 .6 1 .6 .6 1 .6 .6 1 .6 .6 1 .6 1 .6]")',
      },
    ],
    loop: {
      fromBar: 0,
      bars: 4,
    },
    authorNote:
      "Expands the exact slot strings with the builder’s velocities. Pop represents every flavour; the existing bass lock in intro bars 3–4 is intentionally not changed.",
  }),
  defineProposal({
    id: "R1.verse-chords-on-one",
    area: "R1",
    title: "The verse chords land only on beat one",
    listenFor: "Does the space after each chord make the groove clearer?",
    source: 'docs/decisions.md › Listen (Oak 2.0 W2) › R1: `comp.verse: "x---............"` in every kit',
    base: {
      kind: "song",
      song: "usong.R1",
      flavour: "flavour.pop",
    },
    edits: [
      {
        find: 'const chordsVerse = note("<[[e3,g3,b3,d4]@6 [e3,g3,b3,d4]@2 ~@4 [e3,g3,b3,d4]@4] [[c3,e3,g3,b3]@6 [c3,e3,g3,b3]@2 ~@4 [c3,e3,g3,b3]@4] [[g3,b3,d4,f#4]@6 [g3,b3,d4,f#4]@2 ~@4 [g3,b3,d4,f#4]@4] [[d3,f#3,a3,c4]@6 [d3,f#3,a3,c4]@2 ~@4 [d3,f#3,a3,c4]@4]>").velocity("[.8@6 .8@2 1@4 .8@4]")',
        replace:
          'const chordsVerse = note("<[[e3,g3,b3,d4]@4 ~@12] [[c3,e3,g3,b3]@4 ~@12] [[g3,b3,d4,f#4]@4 ~@12] [[d3,f#3,a3,c4]@4 ~@12]>").velocity("[.8@4 1@12]")',
      },
    ],
    loop: {
      fromBar: 4,
      bars: 8,
    },
    authorNote:
      "Pop represents every kit. Expands x--- as one beat at the existing .8 chord velocity, followed by three beats of rest; keeps the four chord voicings.",
  }),
  defineProposal({
    id: "R1.clav-leaves-horn-space",
    area: "R1",
    title: "The keyboard leaves the horns room on beat one",
    listenFor: "Do the horns sound clearer when the keyboard waits?",
    source:
      'docs/decisions.md › Listen (Oak 2.0 W2) › R1: `KEYS.chorus1/chorus2: (i) => (i % 4 === 0 ? ".....x.x.....x.." : CLAV_POCKET)`',
    base: {
      kind: "song",
      song: "usong.R1",
      flavour: "flavour.pop",
    },
    edits: [
      {
        find: 'const keysChorus = note("[[e4,g4,b4,d5] ~@4 [e4,g4,b4,d5] ~ [e4,g4,b4,d5] ~@5 [e4,g4,b4,d5] ~@2]").velocity("[.85 1@4 .85 1 .85 1@5 .85 1@2]")',
        replace:
          'const keysChorus = note("<[~@5 [e4,g4,b4,d5] ~ [e4,g4,b4,d5] ~@5 [e4,g4,b4,d5] ~@2] [[e4,g4,b4,d5] ~@4 [e4,g4,b4,d5] ~ [e4,g4,b4,d5] ~@5 [e4,g4,b4,d5] ~@2]!3>").velocity("<[1@5 .85 1 .85 1@5 .85 1@2] [.85 1@4 .85 1 .85 1@5 .85 1@2]!3>")',
      },
    ],
    loop: {
      fromBar: 12,
      bars: 8,
    },
    authorNote:
      "Changes bars 1 and 5 of the shared chorus keyboard pattern; preserves other notes and .85 velocity. Pop represents every flavour.",
  }),
];
