// Playable proposals from docs/decisions.md › Listen (Oak 2.0 W2) › U10.
import { defineProposal, type ProposalDef } from "./schema.ts";

export const U10_PROPOSALS: readonly ProposalDef[] = [
  defineProposal({
    id: "U10.unison-double",
    area: "U10",
    title: "The string double joins the tune at the same height",
    listenFor: "Does the string double make the tune clearer at the same height?",
    source: "docs/decisions.md › Listen (Oak 2.0 W2) › U10: vox without `.transpose(-12)` (chorus2–3)",
    base: {
      kind: "song",
      song: "usong.U10",
      flavour: "flavour.pop",
    },
    edits: [
      {
        find: 'const voxChorus = note("<[e5@3 d5@3 c5@2] [c5@3 a4@3 c5@2] [e5@3 d5@3 c5@2] [d5@3 b4@3 g4@2] [e5@3 d5@3 c5@2] [f5@3 e5 d5@2 c5@2] [e5@3 g5@3 e5@2] [d5@6 ~@2]>").transpose(-12)',
        replace:
          'const voxChorus = note("<[e5@3 d5@3 c5@2] [c5@3 a4@3 c5@2] [e5@3 d5@3 c5@2] [d5@3 b4@3 g4@2] [e5@3 d5@3 c5@2] [f5@3 e5 d5@2 c5@2] [e5@3 g5@3 e5@2] [d5@6 ~@2]>")',
      },
      {
        find: 'const voxChorus3 = note("<[e5@3 d5@3 c5@2] [c5@3 a4@3 c5@2] [e5@3 d5@3 c5@2] [d5@3 b4@3 g4@2] [e5@3 d5@3 c5@2] [f5@3 e5 d5@2 c5@2] [e5@2 d5@2 b4@2 g#4@2] [a4@8]>").transpose(-12)',
        replace:
          'const voxChorus3 = note("<[e5@3 d5@3 c5@2] [c5@3 a4@3 c5@2] [e5@3 d5@3 c5@2] [d5@3 b4@3 g4@2] [e5@3 d5@3 c5@2] [f5@3 e5 d5@2 c5@2] [e5@2 d5@2 b4@2 g#4@2] [a4@8]>")',
      },
    ],
    loop: {
      fromBar: 36,
      bars: 8,
    },
    authorNote: "Heard in pop as the representative flavour; the same idea applies to every flavour.",
  }),
  defineProposal({
    id: "U10.late-sidestick",
    area: "U10",
    title: "A quiet sidestick waits until beat four",
    listenFor: "Does the quiet sidestick open up the verse?",
    source: "docs/decisions.md › Listen (Oak 2.0 W2) › U10: jazz-soul `[~ ~ ~ rim]` at .4",
    base: {
      kind: "song",
      song: "usong.U10",
      flavour: "flavour.jazz-soul",
    },
    edits: [
      {
        find: 'const snareVerse = s("<[~ rim ~ rim]!7 [~ rim ~ [sd sd]]>")',
        replace: 'const snareVerse = s("[~ ~ ~ rim]").velocity(.4)',
      },
    ],
    loop: {
      fromBar: 4,
      bars: 8,
    },
    authorNote:
      "Places the literal pattern on snareVerse, replacing its fill as well; the paragraph gives no fill-preservation exception.",
  }),
  defineProposal({
    id: "U10.light-quarter-kick",
    area: "U10",
    title: "The chorus kick marks every beat softly",
    listenFor: "Does the quiet kick support the ride more gently?",
    source: 'docs/decisions.md › Listen (Oak 2.0 W2) › U10: kick `s("bd*4").velocity(.3)`',
    base: {
      kind: "song",
      song: "usong.U10",
      flavour: "flavour.jazz-soul",
    },
    edits: [
      {
        find: 'const kickChorus = s("bd ~ bd ~")',
        replace: 'const kickChorus = s("bd*4").velocity(.3)',
      },
    ],
    loop: {
      fromBar: 16,
      bars: 8,
    },
    authorNote: "Heard on the shared chorus kick.",
  }),
  defineProposal({
    id: "U10.second-climb-hats",
    area: "U10",
    title: "The second climb ends with an open hat",
    listenFor: "Does the second climb feel more distinct from the first?",
    source:
      'docs/decisions.md › Listen (Oak 2.0 W2) › U10: Repeats: `hatsPre2 = s("<[hh*16]!3 [hh!14 oh ~]>")`',
    base: {
      kind: "song",
      song: "usong.U10",
      flavour: "flavour.pop",
    },
    edits: [
      {
        find: 'const hatsPre = s("hh*16").velocity(saw.range(.4, 1).slow(4))',
        replace:
          'const hatsPre = s("hh*16").velocity(saw.range(.4, 1).slow(4))\nconst hatsPre2 = s("<[hh*16]!3 [hh!14 oh ~]>")',
      },
      {
        find: "hats: arrange([4, hatsIntro], [8, hatsVerse], [4, hatsPre], [8, hatsChorus], [8, hatsVerse], [4, hatsPre], [8, hatsChorus], [8, silence], [8, hatsChorus], [4, hatsOutro]).gain(.11)",
        replace:
          "hats: arrange([4, hatsIntro], [8, hatsVerse], [4, hatsPre], [8, hatsChorus], [8, hatsVerse], [4, hatsPre2], [8, hatsChorus], [8, silence], [8, hatsChorus], [4, hatsOutro]).gain(.11)",
      },
    ],
    loop: {
      fromBar: 32,
      bars: 4,
    },
    authorNote:
      "Splits hatsPre so only pre2 changes; the builder will need the same split. Pop represents every flavour; the new expression is the literal proposal.",
  }),
  defineProposal({
    id: "U10.second-climb-tambourine",
    area: "U10",
    title: "A tambourine marks eighths in the second climb",
    listenFor: "Does the second climb feel more distinct from the first?",
    source: "docs/decisions.md › Listen (Oak 2.0 W2) › U10: Repeats: `percPre2` tambourine `tb*8`",
    base: {
      kind: "song",
      song: "usong.U10",
      flavour: "flavour.pop",
    },
    edits: [
      {
        find: 'const percPre = s("<[sh*8]!3 [sh*16]>")',
        replace: 'const percPre = s("<[sh*8]!3 [sh*16]>")\nconst percPre2 = s("tb*8")',
      },
      {
        find: "perc: arrange([4, percIntro], [8, percVerse], [4, percPre], [8, percChorus], [8, percVerse2], [4, percPre], [8, percChorus], [8, percBridge], [8, percChorus3], [4, percOutro]).gain(.1)",
        replace:
          "perc: arrange([4, percIntro], [8, percVerse], [4, percPre], [8, percChorus], [8, percVerse2], [4, percPre2], [8, percChorus], [8, percBridge], [8, percChorus3], [4, percOutro]).gain(.1)",
      },
    ],
    loop: {
      fromBar: 32,
      bars: 4,
    },
    authorNote:
      "Splits percPre so only pre2 changes; the builder will need the same split. Pop represents every flavour; the new expression is the literal proposal.",
  }),
];
