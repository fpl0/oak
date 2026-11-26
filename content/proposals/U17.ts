// Playable proposals from docs/decisions.md › Listen (Oak 2.0 W2) › U17.
import { defineProposal, type ProposalDef } from "./schema.ts";

export const U17_PROPOSALS: readonly ProposalDef[] = [
  defineProposal({
    id: "U17.unison-double",
    area: "U17",
    title: "The string double joins the tune at the same height",
    listenFor: "Does the double sound clearer alongside the tune?",
    source:
      "docs/decisions.md › Listen (Oak 2.0 W2) › U17: vox without its octave-down transpose (unison, 69–76)",
    base: {
      kind: "song",
      song: "usong.U17",
      flavour: "flavour.pop",
    },
    edits: [
      {
        find: 'const voxChorus = n("<[-3@2 -3 -2@3 -3@2] [-3@2 ~ -3 -6@3 ~] [-2@2 -2 0@3 0@2] [0 -2@5 ~@2] [-3@2 -3 -2@3 -3@2] [-3@2 ~ -3 1@3 ~] [2@2 2 0@3 -2@2] [0@2 -2@2 -4@4]>")',
        replace:
          'const voxChorus = n("<[4@2 4 5@3 4@2] [4@2 ~ 4 1@3 ~] [5@2 5 7@3 7@2] [7 5@5 ~@2] [4@2 4 5@3 4@2] [4@2 ~ 4 8@3 ~] [9@2 9 7@3 5@2] [7@2 5@2 3@4]>")',
      },
      {
        find: 'const voxOutro = n("<[-3@2 -3 -2@3 -3@2] [-3@2 ~ -3 -6@3 ~] [-2@2 -2 0@3 0@2] [0 -2@5 ~@2] [-3@2 -3 -2@3 -3@2] [-3@2 ~ -3 1@3 ~] [0@2 -2@2 -4@4] [-3@2 0@6]>")',
        replace:
          'const voxOutro = n("<[4@2 4 5@3 4@2] [4@2 ~ 4 1@3 ~] [5@2 5 7@3 7@2] [7 5@5 ~@2] [4@2 4 5@3 4@2] [4@2 ~ 4 8@3 ~] [7@2 5@2 3@4] [4@2 7@6]>")',
      },
    ],
    loop: {
      fromBar: 44,
      bars: 8,
    },
    authorNote:
      "The builder applies -7 scale degrees while generating VOX; adds those seven degrees back without changing durations. 69–76 describes pitch, not bars: the song has 60 bars.",
  }),
  defineProposal({
    id: "U17.pad-enters-later",
    area: "U17",
    title: "The final chorus pad waits four bars",
    listenFor: "Does the delayed pad give the chorus room to grow?",
    source: "docs/decisions.md › Listen (Oak 2.0 W2) › U17: `silence` in chorus2 bars 1–4",
    base: {
      kind: "song",
      song: "usong.U17",
      flavour: "flavour.pop",
    },
    edits: [
      {
        find: 'const padChorus = note("<[f#3,a3,d4] [e3,a3,c#4] [f#3,b3,d4] [g3,b3,d4] [f#3,a3,d4] [e3,a3,c#4] [f#3,b3,d4] [g3,b3,d4]>").struct("x").s("strings").attack(.3).release(.8)',
        replace:
          'const padChorus = note("<~!4 [f#3,a3,d4] [e3,a3,c#4] [f#3,b3,d4] [g3,b3,d4]>").struct("x").s("strings").attack(.3).release(.8)',
      },
    ],
    loop: {
      fromBar: 44,
      bars: 8,
    },
    authorNote: "Replaces only the first four pad bars with silence; keeps the final four note groups.",
  }),
];
