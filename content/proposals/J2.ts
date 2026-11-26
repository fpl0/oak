// Playable proposals from docs/decisions.md › Listen (Oak 2.0 W2) › J2.
import { defineProposal, type ProposalDef } from "./schema.ts";

export const J2_PROPOSALS: readonly ProposalDef[] = [
  defineProposal({
    id: "J2.duck-bass",
    area: "J2",
    title: "The kick briefly lowers the electronic bass",
    listenFor: "Does the kick stand out more clearly when the bass dips?",
    source:
      "docs/decisions.md › Listen (Oak 2.0 W2) › J2: electronic bass `.orbit(2)` with kick `.duckorbit(2).duckdepth(.5)`",
    base: {
      kind: "song",
      song: "usong.J2",
      flavour: "flavour.electronic",
    },
    edits: [
      {
        find: "bass: arrange([4, bassIntro], [8, bassHead], [12, bassSolo], [8, bassBridge], [8, bassSolo2], [8, bassHead2], [8, bassBallad], [4, bassOutro]).swingBy(1/3, 4).lpf(700).gain(.68)",
        replace:
          "bass: arrange([4, bassIntro], [8, bassHead], [12, bassSolo], [8, bassBridge], [8, bassSolo2], [8, bassHead2], [8, bassBallad], [4, bassOutro]).swingBy(1/3, 4).lpf(700).gain(.68).orbit(2)",
      },
      {
        find: 'const kickIntro = s("<~ ~ [bd ~ ~ bd ~ ~ ~ ~] [bd ~ ~ bd ~ ~ ~ ~]>").bank("lofikit")',
        replace:
          'const kickIntro = s("<~ ~ [bd ~ ~ bd ~ ~ ~ ~] [bd ~ ~ bd ~ ~ ~ ~]>").bank("lofikit").duckorbit(2).duckdepth(.5)',
      },
      {
        find: 'const kickHead = s("bd ~ ~ bd ~ ~ ~ ~").bank("lofikit")',
        replace: 'const kickHead = s("bd ~ ~ bd ~ ~ ~ ~").bank("lofikit").duckorbit(2).duckdepth(.5)',
      },
      {
        find: 'const kickSolo = s("bd*4").bank("oak909")',
        replace: 'const kickSolo = s("bd*4").bank("oak909").duckorbit(2).duckdepth(.5)',
      },
      {
        find: 'const kickBridge = s("bd ~ ~ ~ ~ ~ bd ~").bank("oak808").decay(.35).sustain(0)',
        replace:
          'const kickBridge = s("bd ~ ~ ~ ~ ~ bd ~").bank("oak808").decay(.35).sustain(0).duckorbit(2).duckdepth(.5)',
      },
      {
        find: 'const kickBallad = s("bd ~ ~ ~ ~ ~ ~ ~").bank("lofikit")',
        replace: 'const kickBallad = s("bd ~ ~ ~ ~ ~ ~ ~").bank("lofikit").duckorbit(2).duckdepth(.5)',
      },
      {
        find: 'const kickOutro = s("bd").bank("lofikit")',
        replace: 'const kickOutro = s("bd").bank("lofikit").duckorbit(2).duckdepth(.5)',
      },
    ],
    loop: {
      fromBar: 4,
      bars: 8,
    },
    authorNote: "Routes the bass track to orbit 2 and adds the specified duck trigger to each kick constant.",
  }),
  defineProposal({
    id: "J2.short-two-feel",
    area: "J2",
    title: "The two-note bass line stops sooner",
    listenFor: "Does the shorter bass leave more space between beats?",
    source: "docs/decisions.md › Listen (Oak 2.0 W2) › J2: or `.clip(.5)` on the two-feel",
    base: {
      kind: "song",
      song: "usong.J2",
      flavour: "flavour.pop",
    },
    edits: [
      {
        find: 'const bassHead = note("<[d2@2 a1@2] [g1@2 d2@2] [c2@2 g1@2] [a1@2 e2@2] [d2@2 a1@2] [g1@2 d2@2] [c2@2 g1@2] [c2@2 g1@2]>")',
        replace:
          'const bassHead = note("<[d2@2 a1@2] [g1@2 d2@2] [c2@2 g1@2] [a1@2 e2@2] [d2@2 a1@2] [g1@2 d2@2] [c2@2 g1@2] [c2@2 g1@2]>").clip(.5)',
      },
    ],
    loop: {
      fromBar: 4,
      bars: 8,
    },
    authorNote:
      "Pop’s bassHead is the actual two-feel; electronic’s head uses a three-hit pattern. Applies the literal clip to the named two-feel, leaving the electronic duck as its separate alternative.",
  }),
  defineProposal({
    id: "J2.unison-double",
    area: "J2",
    title: "The second voice joins the tune at the same height",
    listenFor: "Does the higher double make the tune feel clearer?",
    source: "docs/decisions.md › Listen (Oak 2.0 W2) › J2: vox up an octave (unison)",
    base: {
      kind: "song",
      song: "usong.J2",
      flavour: "flavour.pop",
    },
    edits: [
      {
        find: 'const voxHead = note("<[~ d3 f3 a3 c4@3 a3] [b3@2 d4 b3 g3@2 f3@2] [e3@6 ~ g3] [a3@2 c#4 e4 g4@3 e4] [f4@2 d4 a3 c4@3 a3] [b3@2 d4 f4 e4@2 d4@2] [e4@3 d4 c4@2 a3@2] [g3@6 ~@2]>")',
        replace:
          'const voxHead = note("<[~ d3 f3 a3 c4@3 a3] [b3@2 d4 b3 g3@2 f3@2] [e3@6 ~ g3] [a3@2 c#4 e4 g4@3 e4] [f4@2 d4 a3 c4@3 a3] [b3@2 d4 f4 e4@2 d4@2] [e4@3 d4 c4@2 a3@2] [g3@6 ~@2]>").transpose(12)',
      },
    ],
    loop: {
      fromBar: 40,
      bars: 8,
    },
    authorNote: "Heard in pop as the representative flavour; the same idea applies to every flavour.",
  }),
];
