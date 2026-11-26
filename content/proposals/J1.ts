// Playable proposals from docs/decisions.md › Listen (Oak 2.0 W2) › J1.
import { defineProposal, type ProposalDef } from "./schema.ts";

export const J1_PROPOSALS: readonly ProposalDef[] = [
  defineProposal({
    id: "J1.bass-stop",
    area: "J1",
    title: "The bass stops after the first beat with the drums",
    listenFor: "Does the short bass note make the band’s stop feel more complete?",
    source: "docs/decisions.md › Listen (Oak 2.0 W2) › J1: `bassA3` bar 4 `{r} ~ ~ ~`",
    base: {
      kind: "song",
      song: "usong.J1",
      flavour: "flavour.jazz-soul",
    },
    edits: [
      {
        find: 'const bassA3 = note("<[d2 d3 c3 a2] [g2 g1 a1 b1] [c2 c3 g2 e2] [c2 c3 a2 e2] [d2 d3 c3 a2] [g2 g1 a1 b1] [c2 c3 g2 e2] [c2 c3 g2 d2]>")',
        replace:
          'const bassA3 = note("<[d2 d3 c3 a2] [g2 g1 a1 b1] [c2 c3 g2 e2] [c2 ~ ~ ~] [d2 d3 c3 a2] [g2 g1 a1 b1] [c2 c3 g2 e2] [c2 c3 g2 d2]>")',
      },
    ],
    loop: {
      fromBar: 44,
      bars: 4,
    },
    authorNote: "Jazz-soul has the named bassA3 walking variant; replaces only its fourth bar’s notes.",
  }),
  defineProposal({
    id: "J1.later-bridges-without-pad",
    area: "J1",
    title: "The returning bridges leave out the pad",
    listenFor: "Do the bridge chords sound clearer without the held pad?",
    source: "docs/decisions.md › Listen (Oak 2.0 W2) › J1: or `silence` in bridge-bb2/bridge-f2",
    base: {
      kind: "song",
      song: "usong.J1",
      flavour: "flavour.pop",
    },
    edits: [
      {
        find: 'pad: arrange([4, silence], [8, silence], [4, padBridge], [4, padBridge2], [8, silence], [8, silence], [4, padBridge], [4, padBridge2], [8, silence], [4, padOutro], [1, padOutro2]).swingBy(1/3, 4).s("strings").attack(.3).release(.6).gain(.1).pan(.5).room(.25)',
        replace:
          'pad: arrange([4, silence], [8, silence], [4, padBridge], [4, padBridge2], [8, silence], [8, silence], [4, silence], [4, silence], [8, silence], [4, padOutro], [1, padOutro2]).swingBy(1/3, 4).s("strings").attack(.3).release(.6).gain(.1).pan(.5).room(.25)',
      },
    ],
    loop: {
      fromBar: 36,
      bars: 8,
    },
    authorNote: "Heard in pop as the representative flavour; the same idea applies to every flavour.",
  }),
  defineProposal({
    id: "J1.light-quarter-kick",
    area: "J1",
    title: "The kick marks every beat more softly",
    listenFor: "Does the quieter kick let the cymbal lead the groove?",
    source: 'docs/decisions.md › Listen (Oak 2.0 W2) › J1: `kickA = s("bd*4").velocity(.3)`',
    base: {
      kind: "song",
      song: "usong.J1",
      flavour: "flavour.jazz-soul",
    },
    edits: [
      {
        find: 'const kickA = s("bd*4")',
        replace: 'const kickA = s("bd*4").velocity(.3)',
      },
    ],
    loop: {
      fromBar: 4,
      bars: 8,
    },
    authorNote: "Uses the exact kickA replacement; the a3 stop variant stays.",
  }),
  defineProposal({
    id: "J1.sparse-snare",
    area: "J1",
    title: "A quiet snare answer replaces the busy brush pattern",
    listenFor: "Does the quieter snare leave the tune more room?",
    source:
      'docs/decisions.md › Listen (Oak 2.0 W2) › J1: `snareA = s("~ ~ [~ sd] ~").velocity(.45)` keeping the fill',
    base: {
      kind: "song",
      song: "usong.J1",
      flavour: "flavour.jazz-soul",
    },
    edits: [
      {
        find: 'const snareA = s("<[sd*4]!7 [sd sd [~ sd] [sd sd]]>").n("<[2 0 2 0]!7 [2 0 0 0]>")',
        replace:
          'const snareA = s("<[~ ~ [~ sd] ~]!7 [sd sd [~ sd] [sd sd]]>").n("<0!7 [2 0 0 0]>").velocity("<.45!7 1>")',
      },
    ],
    loop: {
      fromBar: 4,
      bars: 8,
    },
    authorNote:
      "Expands the literal pattern through bars 1–7, with .45 velocity and the default stroke; preserves the existing last-bar fill, sample indices and velocity.",
  }),
];
