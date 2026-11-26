// Playable proposals from docs/decisions.md › Listen (Oak 2.0 W2) › Drills.
import { defineProposal, type ProposalDef } from "./schema.ts";

export const DRILLS_PROPOSALS: readonly ProposalDef[] = [
  defineProposal({
    id: "Drills.role-levels",
    area: "Drills",
    title: "The bass, pad and tune have different levels",
    listenFor: "Is the changing bass line easier to hear with a quieter pad?",
    source: "docs/decisions.md › Listen (Oak 2.0 W2) › Drills (X12): “per-role gains 0.8, 0.45 and 0.65”",
    base: {
      kind: "code",
      code: 'setcpm(81/4)\n\nbass: note("<[f#2 a2 f#2 a2] [d2 f#2 d2 f#2] [g2 b2 g2 b2] [e2 g2 e2 g2]>").s("ebass").gain(.55)\npad: note("<[d4,f#4,a4] [d4,f#4,a4] [d4,f#4,a4] [d4,f#4,a4]>").s("strings").gain(.55)\nmel: note("<[d3 f#3 d3 f#3 d3 f#3 d3 f#3] [d3 f#3 d3 f#3 d3 f#3 d3 f#3] [d3 f#3 d3 f#3 d3 f#3 d3 f#3] [d3 f#3 d3 f#3 d3 f#3 d3 f#3]>").s("acgtr").gain(.55)',
      bpm: 81,
      key: {
        tonic: "D",
        mode: "major",
      },
      meter: "4/4",
      bars: 4,
    },
    edits: [
      {
        find: 'bass: note("<[f#2 a2 f#2 a2] [d2 f#2 d2 f#2] [g2 b2 g2 b2] [e2 g2 e2 g2]>").s("ebass").gain(.55)',
        replace:
          'bass: note("<[f#2 a2 f#2 a2] [d2 f#2 d2 f#2] [g2 b2 g2 b2] [e2 g2 e2 g2]>").s("ebass").gain(.8)',
      },
      {
        find: 'pad: note("<[d4,f#4,a4] [d4,f#4,a4] [d4,f#4,a4] [d4,f#4,a4]>").s("strings").gain(.55)',
        replace: 'pad: note("<[d4,f#4,a4] [d4,f#4,a4] [d4,f#4,a4] [d4,f#4,a4]>").s("strings").gain(.45)',
      },
      {
        find: 'mel: note("<[d3 f#3 d3 f#3 d3 f#3 d3 f#3] [d3 f#3 d3 f#3 d3 f#3 d3 f#3] [d3 f#3 d3 f#3 d3 f#3 d3 f#3] [d3 f#3 d3 f#3 d3 f#3 d3 f#3]>").s("acgtr").gain(.55)',
        replace:
          'mel: note("<[d3 f#3 d3 f#3 d3 f#3 d3 f#3] [d3 f#3 d3 f#3 d3 f#3 d3 f#3] [d3 f#3 d3 f#3 d3 f#3 d3 f#3] [d3 f#3 d3 f#3 d3 f#3 d3 f#3]>").s("acgtr").gain(.65)',
      },
    ],
    loop: {
      fromBar: 0,
      bars: 4,
    },
    authorNote:
      "Exact fam.snd.roles level 3, front category, seed 0 stimulus from bindFamily with DEFAULT_PROFILE and all family categories open. Interprets the gains in the generator’s role order: bass .8, pad .45, lead .65. frontChecks must read the same table if adopted; grading is not changed here. Literal drill bases cannot detect later source adoption.",
  }),
];
