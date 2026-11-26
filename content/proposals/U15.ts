// Playable proposals from docs/decisions.md › Listen (Oak 2.0 W2) › U15.
import { defineProposal, type ProposalDef } from "./schema.ts";

export const U15_PROPOSALS: readonly ProposalDef[] = [
  defineProposal({
    id: "U15.higher-ending-horns",
    area: "U15",
    title: "The horns rise an octave at the end",
    listenFor: "Does the higher horn ending feel like a stronger finish?",
    source: "docs/decisions.md › Listen (Oak 2.0 W2) › U15: horns up an octave in outro bar 8 and the end",
    base: {
      kind: "song",
      song: "usong.U15",
      flavour: "flavour.pop",
    },
    edits: [
      {
        find: 'const hornsOutro = note("<[g3,c4,e4] [g#3,d4,e4] [a3,c#4,g4] [a3,c#4,g4] [f#3,c4,d4] [g3,b3,f4] [g3,c4,e4] [g3,b3,f4]>").struct("x ~ ~ x ~ ~ x ~").s("horns")',
        replace:
          'const hornsOutro = note("<[g3,c4,e4] [g#3,d4,e4] [a3,c#4,g4] [a3,c#4,g4] [f#3,c4,d4] [g3,b3,f4] [g3,c4,e4] [g3,b3,f4]>").struct("x ~ ~ x ~ ~ x ~").s("horns").lastOf(8, p => p.transpose(12))',
      },
      {
        find: 'const hornsOutro2 = note("<[g3,c4,e4]>").struct("x").s("horns")',
        replace: 'const hornsOutro2 = note("<[g3,c4,e4]>").struct("x").s("horns").transpose(12)',
      },
    ],
    loop: {
      fromBar: 56,
      bars: 5,
    },
    authorNote:
      "The specified octave move uses lastOf(8) on hornsOutro and a fixed transpose on the end; pop represents every flavour.",
  }),
  defineProposal({
    id: "U15.chords-between-horns",
    area: "U15",
    title: "The chords rest while the horns speak",
    listenFor: "Are the horn phrases easier to hear between the chords?",
    source:
      "docs/decisions.md › Listen (Oak 2.0 W2) › U15: chords resting on the horns’ beats in the choruses (the complement of `hornsChorus`)",
    base: {
      kind: "song",
      song: "usong.U15",
      flavour: "flavour.pop",
    },
    edits: [
      {
        find: 'const chordsChorus = note("<[g3,c4,e4] [g#3,b3,d4,e4] [a3,c4,e4] [g3,bb3,c4,e4] [a3,c4,f4] [g3,a3,c#4,e4] [a3,d4,f4] [g3,b3,d4,f4]>").struct("x*8").s("piano")',
        replace:
          'const chordsChorus = note("<[g3,c4,e4] [g#3,b3,d4,e4] [a3,c4,e4] [g3,bb3,c4,e4] [a3,c4,f4] [g3,a3,c#4,e4] [a3,d4,f4] [g3,b3,d4,f4]>").struct("<[~@2 x x x x x x] [x*8] [~@2 x x x x x x] [x*8] [~@2 x x x x x x] [x*8] [~@2 x x x x x x] [x x x x ~ x ~@2]>").s("piano")',
      },
    ],
    loop: {
      fromBar: 12,
      bars: 8,
    },
    authorNote:
      "The literal complement of hornsChorus’s sounding durations on the existing eighth grid: no chord during its held first beat or final-bar horn hits. Pop represents every flavour.",
  }),
  defineProposal({
    id: "U15.verse-ghosts",
    area: "U15",
    title: "Soft snare notes answer the backbeat",
    listenFor: "Do the soft snare notes make the verse move more easily?",
    source: "docs/decisions.md › Listen (Oak 2.0 W2) › U15: ghosts as U12",
    base: {
      kind: "song",
      song: "usong.U15",
      flavour: "flavour.pop",
    },
    edits: [
      {
        find: 'const snareVerse = s("<[~ ~ sd ~ ~ ~ sd ~]!7 [~ ~ sd ~ ~ ~ sd [sd sd]]>")',
        replace: 'const snareVerse = s("~ [sd ~ ~ sd] ~ [sd ~ ~ sd]").velocity("1 [1 0 0 .3] 1 [1 0 0 .3]")',
      },
    ],
    loop: {
      fromBar: 4,
      bars: 8,
    },
    authorNote:
      "Pop represents pop, indie and jazz-soul. Uses the exact snareVerse expression from U12, including its replacement of the old fill.",
  }),
];
