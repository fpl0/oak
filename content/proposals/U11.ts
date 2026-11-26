// Playable proposals from docs/decisions.md › Listen (Oak 2.0 W2) › U11.
import { defineProposal, type ProposalDef } from "./schema.ts";

export const U11_PROPOSALS: readonly ProposalDef[] = [
  defineProposal({
    id: "U11.duck-bass",
    area: "U11",
    title: "The kick briefly lowers the electronic bass",
    listenFor: "Does the kick come through more clearly when the bass dips?",
    source:
      "docs/decisions.md › Listen (Oak 2.0 W2) › U11: electronic bass `.orbit(2)` with `kickChorus….duckorbit(2).duckdepth(.6)`",
    base: {
      kind: "song",
      song: "usong.U11",
      flavour: "flavour.electronic",
    },
    edits: [
      {
        find: "bass: arrange([4, bassIntro], [4, bassVamp], [4, bassVamp2], [12, bassChorus], [12, bassChorus2], [12, bassChorus3], [12, bassChorus4], [4, bassOutro]).lpf(700).gain(.75)",
        replace:
          "bass: arrange([4, bassIntro], [4, bassVamp], [4, bassVamp2], [12, bassChorus], [12, bassChorus2], [12, bassChorus3], [12, bassChorus4], [4, bassOutro]).lpf(700).gain(.75).orbit(2)",
      },
      {
        find: 'const kickChorus = s("bd*4").bank("oak909")',
        replace: 'const kickChorus = s("bd*4").bank("oak909").duckorbit(2).duckdepth(.6)',
      },
      {
        find: 'const kickChorus3 = s("bd*4").bank("oak909").swingBy(1/3, 4)',
        replace: 'const kickChorus3 = s("bd*4").bank("oak909").swingBy(1/3, 4).duckorbit(2).duckdepth(.6)',
      },
    ],
    loop: {
      fromBar: 12,
      bars: 8,
    },
    authorNote:
      "Routes the bass track to orbit 2 and adds ducking to the chorus kick constants, including the swung chorus variant.",
  }),
  defineProposal({
    id: "U11.short-sub",
    area: "U11",
    title: "The sine bass fades sooner",
    listenFor: "Does the shorter bass make the quieter passages clearer?",
    source: "docs/decisions.md › Listen (Oak 2.0 W2) › U11: or the sub `.decay(.3).sustain(0)`",
    base: {
      kind: "song",
      song: "usong.U11",
      flavour: "flavour.electronic",
    },
    edits: [
      {
        find: 'const bassIntro = note("<~ ~ [a1@8] [a1@8]>").s("sine").decay(1.2).sustain(.7).postgain(.5)',
        replace: 'const bassIntro = note("<~ ~ [a1@8] [a1@8]>").s("sine").decay(.3).sustain(0).postgain(.5)',
      },
      {
        find: 'const bassVamp = note("<[c2@7 c2@3 c2@6] [f2@7 f2@3 f2@6] [c2@7 c2@3 c2@6] [f2@7 f2@3 f2@6]>").s("sine").decay(1.2).sustain(.7).postgain(.5)',
        replace:
          'const bassVamp = note("<[c2@7 c2@3 c2@6] [f2@7 f2@3 f2@6] [c2@7 c2@3 c2@6] [f2@7 f2@3 f2@6]>").s("sine").decay(.3).sustain(0).postgain(.5)',
      },
    ],
    loop: {
      fromBar: 4,
      bars: 4,
    },
    authorNote: "Changes the constant sine envelopes in intro and vamp1; the mixed-sound outro is unchanged.",
  }),
  defineProposal({
    id: "U11.sparse-vamp",
    area: "U11",
    title: "The first vamp chord lands only on beat one",
    listenFor: "Does the open space make the riff easier to follow?",
    source: 'docs/decisions.md › Listen (Oak 2.0 W2) › U11: `chordsVamp` `struct("x ~ ~ ~")`',
    base: {
      kind: "song",
      song: "usong.U11",
      flavour: "flavour.pop",
    },
    edits: [
      {
        find: 'const chordsVamp = note("<[e3,g3,c4] [f3,a3,c4] [e3,g3,c4] [f3,a3,c4]>").struct("~ x ~ x").s("piano")',
        replace:
          'const chordsVamp = note("<[e3,g3,c4] [f3,a3,c4] [e3,g3,c4] [f3,a3,c4]>").struct("x ~ ~ ~").s("piano")',
      },
    ],
    loop: {
      fromBar: 4,
      bars: 4,
    },
    authorNote: "Heard in pop as the representative flavour; the same idea applies to every flavour.",
  }),
  defineProposal({
    id: "U11.returning-chord-voicing",
    area: "U11",
    title: "The last chorus returns to the first chord shapes",
    listenFor: "Does the familiar chord shape make the last chorus feel settled?",
    source:
      "docs/decisions.md › Listen (Oak 2.0 W2) › U11: `chordsChorus4` on chorus1’s voicing (roots kept)",
    base: {
      kind: "song",
      song: "usong.U11",
      flavour: "flavour.pop",
    },
    edits: [
      {
        find: 'const chordsChorus4 = note("<[bb3,c4,e4,g4] [bb3,c4,e4,g4] [bb3,c4,e4,g4] [bb3,c4,e4,g4] [a3,c4,eb4,f4] [a3,c4,eb4,f4] [bb3,c4,e4,g4] [bb3,c4,e4,g4] [b3,d4,f4,g4] [a3,c4,eb4,f4] [bb3,c4,e4,g4] [b3,d4,f4,g4]>").struct("x ~ x ~ x ~ x ~").s("piano").swingBy(1/3, 4)',
        replace:
          'const chordsChorus4 = note("<[e3,g3,bb3,c4] [e3,g3,bb3,c4] [e3,g3,bb3,c4] [e3,g3,bb3,c4] [eb3,f3,a3,c4] [eb3,f3,a3,c4] [e3,g3,bb3,c4] [e3,g3,bb3,c4] [f3,g3,b3,d4] [eb3,f3,a3,c4] [e3,g3,bb3,c4] [f3,g3,b3,d4]>").struct("x ~ x ~ x ~ x ~").s("piano").swingBy(1/3, 4)',
      },
    ],
    loop: {
      fromBar: 48,
      bars: 8,
    },
    authorNote:
      "Copies chorus1’s note sequence only. Both choruses share the same harmonic roots; chorus4 rhythm and swing remain.",
  }),
  defineProposal({
    id: "U11.chorus-snare-ghosts",
    area: "U11",
    title: "Soft snare strokes lead into the backbeat",
    listenFor: "Does the softer chatter make the chorus feel less rigid?",
    source:
      'docs/decisions.md › Listen (Oak 2.0 W2) › U11: `snareChorus` `s("[~ sd] sd [~ sd] sd").velocity("[1 .3] 1 [1 .3] 1")`',
    base: {
      kind: "song",
      song: "usong.U11",
      flavour: "flavour.pop",
    },
    edits: [
      {
        find: 'const snareChorus = s("<[~ ~ [sd,cp] ~ ~ ~ [sd,cp] ~]!11 [~ ~ [sd,cp] ~ sd sd [sd sd] [sd sd]]>")',
        replace: 'const snareChorus = s("[~ sd] sd [~ sd] sd").velocity("[1 .3] 1 [1 .3] 1")',
      },
    ],
    loop: {
      fromBar: 12,
      bars: 8,
    },
    authorNote:
      "Uses the named constant’s full replacement literally, including replacement of its final-bar fill.",
  }),
  defineProposal({
    id: "U11.second-chorus-chord-gaps",
    area: "U11",
    title: "The second chorus chords leave more space",
    listenFor: "Does the new chord rhythm give the tune more room?",
    source: 'docs/decisions.md › Listen (Oak 2.0 W2) › U11: `chordsChorus2` `struct("x ~ [~ x] ~")`',
    base: {
      kind: "song",
      song: "usong.U11",
      flavour: "flavour.pop",
    },
    edits: [
      {
        find: 'const chordsChorus2 = note("<[b3,d4,f4,g4] [bb3,c4,e4,g4] [b3,d4,f4,g4] [b3,d4,f4,g4] [bb3,c4,e4,g4] [bb3,c4,e4,g4] [b3,d4,f4,g4] [b3,d4,f4,g4] [c4,d4,f#4,a4] [bb3,c4,e4,g4] [[b3,d4,f4,g4] [bb3,c4,e4,g4]] [[b3,d4,f4,g4] [c4,d4,f#4,a4]]>").struct("x*8").s("piano")',
        replace:
          'const chordsChorus2 = note("<[b3,d4,f4,g4] [bb3,c4,e4,g4] [b3,d4,f4,g4] [b3,d4,f4,g4] [bb3,c4,e4,g4] [bb3,c4,e4,g4] [b3,d4,f4,g4] [b3,d4,f4,g4] [c4,d4,f#4,a4] [bb3,c4,e4,g4] [[b3,d4,f4,g4] [bb3,c4,e4,g4]] [[b3,d4,f4,g4] [c4,d4,f#4,a4]]>").struct("x ~ [~ x] ~").s("piano")',
      },
    ],
    loop: {
      fromBar: 24,
      bars: 8,
    },
    authorNote: "Heard in pop as the representative flavour; the same idea applies to every flavour.",
  }),
];
