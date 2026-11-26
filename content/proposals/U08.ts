// Playable proposals from docs/decisions.md › Listen (Oak 2.0 W2) › U08.
import { defineProposal, type ProposalDef } from "./schema.ts";

export const U08_PROPOSALS: readonly ProposalDef[] = [
  defineProposal({
    id: "U08.pad-waits",
    area: "U08",
    title: "The pad waits until the bridge and final chorus",
    listenFor: "Does the earlier part feel clearer without the pad?",
    source:
      'docs/decisions.md › Listen (Oak 2.0 W2) › U08: `PAD_SECTIONS = ["bridge", "chorus3", "outro", "end"]`',
    base: {
      kind: "song",
      song: "usong.U08",
      flavour: "flavour.pop",
    },
    edits: [
      {
        find: 'pad: arrange([4, silence], [8, silence], [8, padChorus], [8, silence], [8, padChorus], [8, padBridge], [1, silence], [8, padChorus], [4, padOutro], [1, padOutro2]).s("strings").gain(.15).pan(.5).room(.25)',
        replace:
          'pad: arrange([4, silence], [8, silence], [8, silence], [8, silence], [8, silence], [8, padBridge], [1, silence], [8, padChorus], [4, padOutro], [1, padOutro2]).s("strings").gain(.15).pan(.5).room(.25)',
      },
    ],
    loop: {
      fromBar: 12,
      bars: 8,
    },
    authorNote: "Heard in pop as the representative flavour; the same idea applies to every flavour.",
  }),
  defineProposal({
    id: "U08.bridge-kick-bass",
    area: "U08",
    title: "The bridge bass answers the kick between beats",
    listenFor: "Do the alternating bass and kick make the bridge move?",
    source:
      "docs/decisions.md › Listen (Oak 2.0 W2) › U08: kick `bd ~ bd ~`, bass `[~ {r} ~ {o} ~ {r} {r} ~]` in bars 5–8",
    base: {
      kind: "song",
      song: "usong.U08",
      flavour: "flavour.electronic",
    },
    edits: [
      {
        find: 'const kickBridge = s("<[bd ~ ~ ~]!4 [bd ~ bd ~]!2 [bd*4]!2>").bank("lofikit")',
        replace: 'const kickBridge = s("<[bd ~ ~ ~]!4 [bd ~ bd ~]!4>").bank("lofikit")',
      },
      {
        find: 'const bassBridge = note("<a1 f1 c2 g1 [a1@4 e2@4] [f1@4 c2@4] [c2 ~ c2 c3 c2 ~ c2 ~ c2 ~ c3 c2 c2 ~ ~ c2] [g1 ~ g1 g2 g1 ~ g1 ~ g1 ~ g2 g1 g1 ~ ~ g1]>").s("<sine!6 sawtooth!2>").lpq(12).ftype("ladder").lpenv("<0!6 3!2>").lpd(.14).lps(0).decay("<1.2!6 .2!2>").sustain("<.7!6 .4!2>")',
        replace:
          'const bassBridge = note("<a1 f1 c2 g1 [~ a1 ~ a2 ~ a1 a1 ~] [~ f1 ~ f2 ~ f1 f1 ~] [~ c2 ~ c3 ~ c2 c2 ~] [~ g1 ~ g2 ~ g1 g1 ~]>").s("<sine!6 sawtooth!2>").lpq(12).ftype("ladder").lpenv("<0!6 3!2>").lpd(.14).lps(0).decay("<1.2!6 .2!2>").sustain("<.7!6 .4!2>")',
      },
    ],
    loop: {
      fromBar: 40,
      bars: 4,
    },
    authorNote:
      "Changes only bridge bars 5–8. The proposed bass rests on the downbeat; adoption still needs the documented shared-downbeat-root rule decision.",
  }),
];
