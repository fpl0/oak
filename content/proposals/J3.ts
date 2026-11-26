// Playable proposals from docs/decisions.md › Listen (Oak 2.0 W2) › J3.
import { defineProposal, type ProposalDef } from "./schema.ts";

export const J3_PROPOSALS: readonly ProposalDef[] = [
  defineProposal({
    id: "J3.duck-head-bass",
    area: "J3",
    title: "The kick briefly lowers the held bass",
    listenFor: "Does the kick come through clearly under the held bass?",
    source:
      'docs/decisions.md › Listen (Oak 2.0 W2) › J3: `SUB = ".decay(1.2).sustain(.7).postgain(.5).orbit(2)"` with `.duckorbit(2).duckdepth(.5)`',
    base: {
      kind: "song",
      song: "usong.J3",
      flavour: "flavour.electronic",
    },
    edits: [
      {
        find: 'const bassIntro = note("<[g1@8] [c2@8] [f1@8] [f1@8]>").s("sine").decay(1.2).sustain(.7).postgain(.5)',
        replace:
          'const bassIntro = note("<[g1@8] [c2@8] [f1@8] [f1@8]>").s("sine").decay(1.2).sustain(.7).postgain(.5).orbit(2)',
      },
      {
        find: 'const bassHead = note("<[g1@8] [c2@8] [f1@8] [f1@8]>").s("sine").decay(1.2).sustain(.7).postgain(.5)',
        replace:
          'const bassHead = note("<[g1@8] [c2@8] [f1@8] [f1@8]>").s("sine").decay(1.2).sustain(.7).postgain(.5).orbit(2)',
      },
      {
        find: 'const bassHead2 = note("<[d2@8] [g1@8] [c2@8] [c2@8]>").s("sine").decay(1.2).sustain(.7).postgain(.5)',
        replace:
          'const bassHead2 = note("<[d2@8] [g1@8] [c2@8] [c2@8]>").s("sine").decay(1.2).sustain(.7).postgain(.5).orbit(2)',
      },
      {
        find: 'const bassHead3 = note("<[c2@8] [f1@8] [bb1@8] [bb1@8]>").s("sine").decay(1.2).sustain(.7).postgain(.5)',
        replace:
          'const bassHead3 = note("<[c2@8] [f1@8] [bb1@8] [bb1@8]>").s("sine").decay(1.2).sustain(.7).postgain(.5).orbit(2)',
      },
      {
        find: 'const bassHead4 = note("<[a1@8] [d2@8] [g1@8] [g1@8]>").s("sine").decay(1.2).sustain(.7).postgain(.5)',
        replace:
          'const bassHead4 = note("<[a1@8] [d2@8] [g1@8] [g1@8]>").s("sine").decay(1.2).sustain(.7).postgain(.5).orbit(2)',
      },
      {
        find: 'const bassOutro = note("<[g1@4 c2@4] [a1@4 d2@4] [g1@4 c2@4] [g1@4 c2@4]>").s("sine").decay(1.2).sustain(.7).postgain(.5)',
        replace:
          'const bassOutro = note("<[g1@4 c2@4] [a1@4 d2@4] [g1@4 c2@4] [g1@4 c2@4]>").s("sine").decay(1.2).sustain(.7).postgain(.5).orbit(2)',
      },
      {
        find: 'const bassOutro2 = note("<[f1@8]>").s("sine").decay(1.2).sustain(.7).postgain(.5)',
        replace: 'const bassOutro2 = note("<[f1@8]>").s("sine").decay(1.2).sustain(.7).postgain(.5).orbit(2)',
      },
      {
        find: 'const kickIntro = s("bd ~ ~ bd ~ ~ ~ ~").bank("lofikit")',
        replace: 'const kickIntro = s("bd ~ ~ bd ~ ~ ~ ~").bank("lofikit").duckorbit(2).duckdepth(.5)',
      },
      {
        find: 'const kickHead = s("bd ~ ~ bd ~ ~ ~ ~").bank("lofikit")',
        replace: 'const kickHead = s("bd ~ ~ bd ~ ~ ~ ~").bank("lofikit").duckorbit(2).duckdepth(.5)',
      },
      {
        find: 'const kickBreak = s("bd ~ ~ bd ~ ~ ~ ~").bank("lofikit")',
        replace: 'const kickBreak = s("bd ~ ~ bd ~ ~ ~ ~").bank("lofikit").duckorbit(2).duckdepth(.5)',
      },
      {
        find: 'const kickSolo = s("bd ~ bd ~ bd ~ bd ~").bank("oak909")',
        replace: 'const kickSolo = s("bd ~ bd ~ bd ~ bd ~").bank("oak909").duckorbit(2).duckdepth(.5)',
      },
      {
        find: 'const kickBreak2 = s("bd ~ bd ~ bd ~ bd ~").bank("oak909")',
        replace: 'const kickBreak2 = s("bd ~ bd ~ bd ~ bd ~").bank("oak909").duckorbit(2).duckdepth(.5)',
      },
      {
        find: 'const kickHead5 = s("bd ~ bd ~ bd ~ bd ~").bank("oak909")',
        replace: 'const kickHead5 = s("bd ~ bd ~ bd ~ bd ~").bank("oak909").duckorbit(2).duckdepth(.5)',
      },
      {
        find: 'const kickOutro = s("bd ~ ~ bd ~ ~ ~ ~").bank("lofikit")',
        replace: 'const kickOutro = s("bd ~ ~ bd ~ ~ ~ ~").bank("lofikit").duckorbit(2).duckdepth(.5)',
      },
      {
        find: 'const kickOutro2 = s("bd").bank("lofikit")',
        replace: 'const kickOutro2 = s("bd").bank("lofikit").duckorbit(2).duckdepth(.5)',
      },
    ],
    loop: {
      fromBar: 4,
      bars: 4,
    },
    authorNote:
      "Adds orbit 2 at every SUB use and the trigger on electronic kick constants, as the proposed builder-level change specifies.",
  }),
];
