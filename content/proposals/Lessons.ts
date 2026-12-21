// Playable proposals from docs/decisions.md › Listen (Oak 2.0 W2) › Lessons.
import { defineProposal, type ProposalDef } from "./schema.ts";

export const LESSONS_PROPOSALS: readonly ProposalDef[] = [
  defineProposal({
    id: "Lessons.crash-on-landing",
    area: "Lessons",
    title: "A crash marks the chorus landing",
    listenFor: "Does the crash make the chorus arrival clearer?",
    source:
      'docs/decisions.md › Listen (Oak 2.0 W2) › U09: U09.L04 S1 `perc: arrange([8, silence], [4, s("<cr ~ ~ ~>")])` in SONG',
    base: {
      kind: "example",
      lessonId: "U09.L04",
      exampleId: "hook",
      bpm: 112,
    },
    edits: [
      {
        find: 'fx: arrange([4, silence], [4, fxBuild], [4, silence]).s("sawtooth").lpf(1200).gain(.4)',
        replace:
          'fx: arrange([4, silence], [4, fxBuild], [4, silence]).s("sawtooth").lpf(1200).gain(.4)\nperc: arrange([4, silence], [4, silence], [4, s("<cr ~ ~ ~>")])',
      },
    ],
    loop: {
      fromBar: 8,
      bars: 4,
    },
    authorNote:
      "Adds the perc line after fx in the live SONG hook example; the reviewer's 8 silent bars are written as two 4-bar rests, which sound the same and keep the lesson's 4-bar sections. The other tracks stay unchanged.",
  }),
  defineProposal({
    id: "Lessons.example-hats-alternate",
    area: "Lessons",
    title: "The example hats alternate between two samples",
    listenFor: "Do the hats sound more like two hands playing?",
    source: 'docs/decisions.md › Listen (Oak 2.0 W2) › U09: U09.L05 example hats `.n("0 1")`',
    base: {
      kind: "example",
      lessonId: "U09.L05",
      exampleId: "hook",
      bpm: 104,
    },
    edits: [
      {
        find: 'hats: s("hh*8").gain(.5)',
        replace: 'hats: s("hh*8").n("0 1").gain(.5)',
      },
    ],
    loop: {
      fromBar: 0,
      bars: 8,
    },
    authorNote:
      "Uses the hook example, also heard as who-comes-in-when; one representative copy of the same example code.",
  }),
  defineProposal({
    id: "Lessons.verse-pickup",
    area: "Lessons",
    title: "Two notes lead from the verse into the chorus",
    listenFor: "Does the pickup make the chorus feel more connected?",
    source:
      "docs/decisions.md › Listen (Oak 2.0 W2) › U09: U09.L02 `melVerse` bar 4 `[1 ~ ~ ~]` → `[1 ~ 4 5]`",
    base: {
      kind: "example",
      lessonId: "U09.L02",
      exampleId: "hook",
      bpm: 100,
    },
    edits: [
      {
        find: 'const melVerse = n("<[2 ~ 4 2] [0 ~ 2 ~] [3 ~ 5 3] [1 ~ ~ ~]>").scale("C4:major")',
        replace: 'const melVerse = n("<[2 ~ 4 2] [0 ~ 2 ~] [3 ~ 5 3] [1 ~ 4 5]>").scale("C4:major")',
      },
    ],
    loop: {
      fromBar: 0,
      bars: 8,
    },
    authorNote:
      "Uses the hook, shared with the what-changes example. Adoption also needs the documented S3 roll-question check.",
  }),
  defineProposal({
    id: "Lessons.higher-tune",
    area: "Lessons",
    title: "The tune uses the proposed higher scale plan",
    listenFor: "Does the higher tune stand out above the chords?",
    source: 'docs/decisions.md › Listen (Oak 2.0 W2) › U17: U17.L02 tune `.scale("<C5:major!8 D5:major!4>")`',
    base: {
      kind: "example",
      lessonId: "U17.L02",
      exampleId: "hook",
      bpm: 112,
    },
    edits: [
      {
        find: 'mel: arrange([4, melVerse], [4, melChorus], [4, melChorus], [1, melOutro]).scale("<C4:major!8 D4:major!5>").s("piano")',
        replace:
          'mel: arrange([4, melVerse], [4, melChorus], [4, melChorus], [1, melOutro]).scale("<C5:major!8 D5:major!4>").s("piano")',
      },
    ],
    loop: {
      fromBar: 5,
      bars: 8,
    },
    authorNote:
      "Uses the quoted 12-bar scale plan literally. The current hook has 13 bars: its last melody note consequently becomes C6 rather than D6 as the scale plan wraps. The owner should judge that ending as well as the raised register; no graded content changes here.",
  }),
  defineProposal({
    id: "Lessons.lower-chord-anchor",
    area: "Lessons",
    title: "The piano chords use a lower anchor",
    listenFor: "Does the lower chord shape give the tune more space?",
    source: 'docs/decisions.md › Listen (Oak 2.0 W2) › U17: U17.L02 `chord(…).anchor("e4").voicing()`',
    base: {
      kind: "example",
      lessonId: "U17.L02",
      exampleId: "hook",
      bpm: 112,
    },
    edits: [
      {
        find: 'const chordsVerse = chord("<C Am F G>").voicing().struct("x ~ x ~")',
        replace:
          'const chordsVerse = chord("<C Am F G>").dict("triads").anchor("d4").mode("below").voicing().struct("x ~ x ~")',
      },
      {
        find: 'const chordsChorus = chord("<C G Am F>").voicing().struct("x*4")',
        replace:
          'const chordsChorus = chord("<C G Am F>").dict("triads").anchor("e4").mode("below").voicing().struct("x*4")',
      },
      {
        find: 'const chordsChorus2 = chord("<D A Bm G>").voicing().struct("x*4")',
        replace:
          'const chordsChorus2 = chord("<D A Bm G>").dict("triads").anchor("e4").mode("below").voicing().struct("x*4")',
      },
      {
        find: 'const chordsOutro = chord("D").voicing()',
        replace: 'const chordsOutro = chord("D").dict("triads").anchor("e4").mode("below").voicing()',
      },
    ],
    loop: {
      fromBar: 4,
      bars: 8,
    },
    authorNote:
      "Applies the literal anchor before voicing to all four chord constants in the hook. If adopted, re-pin graded corrections as the Listen paragraph requires.",
  }),
  defineProposal({
    id: "Lessons.pad-pickup",
    area: "Lessons",
    title: "The pad enters just before the chorus",
    listenFor: "Does the small pad pickup make the chorus entrance smoother?",
    source: 'docs/decisions.md › Listen (Oak 2.0 W2) › A2: A2.L02 `padVerse = n("<~ ~ ~ [~ [0,4]]>")`',
    base: {
      kind: "example",
      lessonId: "A2.L02",
      exampleId: "hook",
      bpm: 90,
    },
    edits: [
      {
        find: "const padVerse = silence",
        replace: 'const padVerse = n("<~ ~ ~ [~ [0,4]]>")',
      },
    ],
    loop: {
      fromBar: 0,
      bars: 8,
    },
    authorNote:
      "Uses the hook, also heard as verse-and-chorus; keeps the existing pad sound, scale and gain.",
  }),
  defineProposal({
    id: "Lessons.drive-bass-offbeat",
    area: "Lessons",
    title: "The driving bass plays between the kicks",
    listenFor: "Does the off-beat bass make the driving section feel lighter?",
    source: "docs/decisions.md › Listen (Oak 2.0 W2) › A2: A2.L06 drive bass `[~ a1]*4`",
    base: {
      kind: "example",
      lessonId: "A2.L06",
      exampleId: "hook",
      bpm: 90,
    },
    edits: [
      {
        find: 'const bassDrive = note("<a1*8 f1*8 c2*8 g1*8>").s("sawtooth").lpf(500)',
        replace: 'const bassDrive = note("[~ a1]*4").s("sawtooth").lpf(500)',
      },
    ],
    loop: {
      fromBar: 4,
      bars: 4,
    },
    authorNote:
      "Uses the literal A-only bass expression, replacing the existing A–F–C–G bass progression while the chords keep that progression. If adopted, S3, hints and tests need the same change.",
  }),
  defineProposal({
    id: "Lessons.bridge-hats-crash",
    area: "Lessons",
    title: "The bridge adds busy hats and an opening crash",
    listenFor: "Does the bridge sound like a lift above the earlier sections?",
    source: 'docs/decisions.md › Listen (Oak 2.0 W2) › J4: J4.L03 B hats `s("hh*8")`, crash on bar 17',
    base: {
      kind: "example",
      lessonId: "J4.L03",
      exampleId: "the-whole-form",
      bpm: 176,
    },
    edits: [
      {
        find: "const hatsB = hatsA",
        replace: 'const hatsB = s("hh*8")',
      },
      {
        find: "const drumsB = drumsA",
        replace: 'const drumsB = stack(drumsA, s("<cr ~!7>"))',
      },
    ],
    loop: {
      fromBar: 16,
      bars: 8,
    },
    authorNote:
      "Uses the-whole-form, also heard as read-the-form. Stacks the one crash onto drumsB and replaces hatsB; both inherit their existing track banks.",
  }),
  defineProposal({
    id: "Lessons.second-a-comp",
    area: "Lessons",
    title: "The returning section has a different chord rhythm",
    listenFor: "Does the changed chord rhythm make the return feel fresh?",
    source: 'docs/decisions.md › Listen (Oak 2.0 W2) › J4: J4.L03 A2 `struct("x ~ [~ x] ~ ~ x ~ ~")`',
    base: {
      kind: "example",
      lessonId: "J4.L03",
      exampleId: "the-whole-form",
      bpm: 176,
    },
    edits: [
      {
        find: 'chords: arrange([8, chord(A)], [8, chord(A)], [8, chord(B)], [8, chord(A3)]).dict("lefthand").anchor("a4").voicing().struct("x ~ ~ x ~ ~ x ~").swingBy(1/3, 4).clip(.65).s("rhodes").gain(.6)',
        replace:
          'chords: arrange([8, chord(A).struct("x ~ ~ x ~ ~ x ~")], [8, chord(A).struct("x ~ [~ x] ~ ~ x ~ ~")], [8, chord(B).struct("x ~ ~ x ~ ~ x ~")], [8, chord(A3).struct("x ~ ~ x ~ ~ x ~")]).dict("lefthand").anchor("a4").voicing().swingBy(1/3, 4).clip(.65).s("rhodes").gain(.6)',
      },
    ],
    loop: {
      fromBar: 8,
      bars: 8,
    },
    authorNote:
      "Moves the existing common struct into each arranged chord item so only A2 takes the quoted rhythm; voicing, swing and sound remain shared.",
  }),
  defineProposal({
    id: "Lessons.ride-accents",
    area: "Lessons",
    title: "The ride alternates stronger and lighter strokes",
    listenFor: "Do the lighter ride strokes make the fast pulse feel easier?",
    source: 'docs/decisions.md › Listen (Oak 2.0 W2) › J4: J4.L03 ride `.velocity("[1 [.7 .85]]*2")`',
    base: {
      kind: "example",
      lessonId: "J4.L03",
      exampleId: "the-whole-form",
      bpm: 176,
    },
    edits: [
      {
        find: 'const drumsA = s("rd [rd rd] rd [rd rd]")',
        replace: 'const drumsA = s("rd [rd rd] rd [rd rd]").velocity("[1 [.7 .85]]*2")',
      },
      {
        find: 'const drumsA3 = s("<[rd [rd rd] rd [rd rd]]!7 [rd ~ ~ ~]>")',
        replace: 'const drumsA3 = s("<[rd [rd rd] rd [rd rd]]!7 [rd ~ ~ ~]>").velocity("[1 [.7 .85]]*2")',
      },
    ],
    loop: {
      fromBar: 0,
      bars: 8,
    },
    authorNote:
      "Adds the exact velocity to drumsA and the final-section drumsA3 variant. drumsB inherits drumsA; the final ride rest stays intact.",
  }),
  defineProposal({
    id: "Lessons.bridge-tune-pickup",
    area: "Lessons",
    title: "Two tune notes lead out of the bridge",
    listenFor: "Does the pickup make the tune’s return feel more natural?",
    source: 'docs/decisions.md › Listen (Oak 2.0 W2) › J4: J4.L03 B pickup `note("<~!7 [~@6 a4 c5]>")`',
    base: {
      kind: "example",
      lessonId: "J4.L03",
      exampleId: "the-whole-form",
      bpm: 176,
    },
    edits: [
      {
        find: 'mel: arrange([8, note(riff)], [8, note(riff)], [8, note("~")], [8, note(riff3)]).swingBy(1/3, 4).s("vibes")',
        replace:
          'mel: arrange([8, note(riff)], [8, note(riff)], [8, note("<~!7 [~@6 a4 c5]>")], [8, note(riff3)]).swingBy(1/3, 4).s("vibes")',
      },
    ],
    loop: {
      fromBar: 20,
      bars: 8,
    },
    authorNote:
      "Replaces only the B item in the melody arrange. The loop includes the last four bridge bars and first four of A3.",
  }),
];
