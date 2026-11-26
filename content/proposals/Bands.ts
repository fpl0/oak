// Playable proposals from docs/decisions.md › Listen (Oak 2.0 W2) › Bands.
import { defineProposal, type ProposalDef } from "./schema.ts";

export const BANDS_PROPOSALS: readonly ProposalDef[] = [
  defineProposal({
    id: "Bands.acid-off-kick",
    area: "Bands",
    title: "The acid bass plays between the kicks",
    listenFor: "Does the off-beat bass make the kick clearer?",
    source:
      "docs/decisions.md › Listen (Oak 2.0 W2) › Bands: (1) `acidCell` → `[~ r r ~ ~ r r r ~ r r ~ ~ r ~ r]`",
    base: {
      kind: "band",
      band: "band.two-chord-vamp",
      flavour: "flavour.electronic",
      key: {
        tonic: "C",
        mode: "major",
      },
      bpm: 100,
    },
    edits: [
      {
        find: 'bass: n("<[-14 ~ -14 -14 -14 ~ -14 ~ -14 ~ -14 -14 -14 ~ ~ -14] [-11 ~ -11 -11 -11 ~ -11 ~ -11 ~ -11 -11 -11 ~ ~ -11]>").scale("C4:major").s("sawtooth").lpf(700).lpq(12).ftype("ladder").lpenv("<3 1.5 2 4>*8").lpd(.14).lps(0).decay(.2).sustain(.4).gain(.75)',
        replace:
          'bass: n("<[~ -14 -14 ~ ~ -14 -14 -14 ~ -14 -14 ~ ~ -14 ~ -14] [~ -11 -11 ~ ~ -11 -11 -11 ~ -11 -11 ~ ~ -11 ~ -11]>").scale("C4:major").s("sawtooth").lpf(700).lpq(12).ftype("ladder").lpenv("<3 1.5 2 4>*8").lpd(.14).lps(0).decay(.2).sustain(.4).gain(.75)',
      },
    ],
    loop: {
      fromBar: 0,
      bars: 2,
    },
    authorNote:
      "C major at 100 BPM from A1.L01. The two-chord vamp represents the shared acidCell used by vamp, axis, phrase, aeolian, modal and sections. Its two-bar loop is the Band’s full length.",
  }),
  defineProposal({
    id: "Bands.shuffle-off-beat",
    area: "Bands",
    title: "The bass lands between the beats",
    listenFor: "Does the off-beat bass leave the kick more room?",
    source: 'docs/decisions.md › Listen (Oak 2.0 W2) › Bands: (1) `ACID_SHUFFLE` → `.struct("[~ x]*4")`',
    base: {
      kind: "band",
      band: "band.blues-12bar",
      flavour: "flavour.electronic",
      key: {
        tonic: "F",
        mode: "major",
      },
      bpm: 132,
    },
    edits: [
      {
        find: 'bass: note("<[-24 -24 -17 -24 -24 -17 -24 -17] [-24 -24 -17 -24 -24 -17 -24 -17] [-24 -24 -17 -24 -24 -17 -24 -17] [-24 -24 -17 -24 -24 -17 -24 -17] [-19 -19 -12 -19 -19 -12 -19 -12] [-19 -19 -12 -19 -19 -12 -19 -12] [-24 -24 -17 -24 -24 -17 -24 -17] [-24 -24 -17 -24 -24 -17 -24 -17] [-17 -17 -10 -17 -17 -10 -17 -10] [-19 -19 -12 -19 -19 -12 -19 -12] [-24 -24 -17 -24 -24 -17 -24 -17] [-17 -17 -10 -17 -17 -10 -17 -10]>").add(n("0").scale("F4:major")).swingBy(1/3, 4).s("sawtooth").lpf(700).lpq(12).ftype("ladder").lpenv("<3 1.5 2 4>*8").lpd(.14).lps(0).decay(.2).sustain(.4).gain(.75)',
        replace:
          'bass: note("<[-24 -24 -17 -24 -24 -17 -24 -17] [-24 -24 -17 -24 -24 -17 -24 -17] [-24 -24 -17 -24 -24 -17 -24 -17] [-24 -24 -17 -24 -24 -17 -24 -17] [-19 -19 -12 -19 -19 -12 -19 -12] [-19 -19 -12 -19 -19 -12 -19 -12] [-24 -24 -17 -24 -24 -17 -24 -17] [-24 -24 -17 -24 -24 -17 -24 -17] [-17 -17 -10 -17 -17 -10 -17 -10] [-19 -19 -12 -19 -19 -12 -19 -12] [-24 -24 -17 -24 -24 -17 -24 -17] [-17 -17 -10 -17 -17 -10 -17 -10]>").add(n("0").scale("F4:major")).swingBy(1/3, 4).s("sawtooth").lpf(700).lpq(12).ftype("ladder").lpenv("<3 1.5 2 4>*8").lpd(.14).lps(0).decay(.2).sustain(.4).gain(.75).struct("[~ x]*4")',
      },
    ],
    loop: {
      fromBar: 0,
      bars: 8,
    },
    authorNote:
      "F major at 132 BPM from J4.L02; blues-12bar represents both blues variants using ACID_SHUFFLE.",
  }),
  defineProposal({
    id: "Bands.two-feel-off-beat",
    area: "Bands",
    title: "The bass lands between the beats",
    listenFor: "Does the off-beat bass leave the kick more room?",
    source:
      'docs/decisions.md › Listen (Oak 2.0 W2) › Bands: (1) electronic `TWO_FEEL` → `.struct("[~ x]*4")`',
    base: {
      kind: "band",
      band: "band.two-five-one",
      flavour: "flavour.electronic",
      key: {
        tonic: "C",
        mode: "major",
      },
      bpm: 132,
    },
    edits: [
      {
        find: 'bass: n("<[-13 -16] [-10 -13] [-14 -10] [-14 -10]>").scale("C4:major").s("sawtooth").lpf(700).lpq(12).ftype("ladder").lpenv("<3 1.5 2 4>*8").lpd(.14).lps(0).decay(.2).sustain(.4).gain(.75)',
        replace:
          'bass: n("<[-13 -16] [-10 -13] [-14 -10] [-14 -10]>").scale("C4:major").s("sawtooth").lpf(700).lpq(12).ftype("ladder").lpenv("<3 1.5 2 4>*8").lpd(.14).lps(0).decay(.2).sustain(.4).gain(.75).struct("[~ x]*4")',
      },
    ],
    loop: {
      fromBar: 0,
      bars: 4,
    },
    authorNote:
      "C major at 132 BPM from J1.L01; two-five-one represents the electronic TWO_FEEL uses, including ii-v-i-comp.",
  }),
  defineProposal({
    id: "Bands.ride-led-jazz",
    area: "Bands",
    title: "The ride leads a softer jazz drum groove",
    listenFor: "Does the ride carry the groove above the softer kick and snare?",
    source:
      'docs/decisions.md › Listen (Oak 2.0 W2) › Bands: (2) top-down `JAZZ_4`: `s("rd [rd rd] rd [rd rd]").velocity("[.95 [.7 .8]]*2")`',
    base: {
      kind: "band",
      band: "band.two-chord-vamp",
      flavour: "flavour.jazz-soul",
      key: {
        tonic: "C",
        mode: "major",
      },
      bpm: 100,
    },
    edits: [
      {
        find: 'drums: s("bd ~ sd [~ bd], rd*8").bank("jazzkit").swingBy(1/3, 4).velocity("[1 .86 .94 .86]*2").gain(.65)',
        replace:
          'drums: stack(s("rd [rd rd] rd [rd rd]").velocity("[.95 [.7 .8]]*2"), s("~ hh ~ hh").velocity(.8), s("bd*4").velocity(.3), s("~ ~ ~ [~ sd]").velocity(.4)).bank("jazzkit").swingBy(1/3, 4).gain(.65)',
      },
    ],
    loop: {
      fromBar: 0,
      bars: 2,
    },
    authorNote:
      "C major at 100 BPM from A1.L01. The vamp represents JAZZ_4 users. Uses the exact stack, replacing the old global velocity with its per-part velocities; preserves the Band’s swing and gain.",
  }),
  defineProposal({
    id: "Bands.funk-ghosts-push",
    area: "Bands",
    title: "Soft snare strokes and uneven hats push the groove",
    listenFor: "Does the light snare chatter give the groove more movement?",
    source:
      "docs/decisions.md › Listen (Oak 2.0 W2) › Bands: (3) `FUNK_4` stack with ghosts and `.swingBy(1/12, 8)`",
    base: {
      kind: "band",
      band: "band.two-chord-vamp",
      flavour: "flavour.funk",
      key: {
        tonic: "C",
        mode: "major",
      },
      bpm: 100,
    },
    edits: [
      {
        find: 'drums: s("bd ~ sd ~, hh*16").bank("RolandTR808").decay(.35).sustain(0).velocity("[1 .86 .94 .86]*4").gain(.47)',
        replace:
          'drums: stack(s("bd [~ ~ ~ bd] sd ~"), s("[~ ~ ~ sd] ~ [~ sd ~ ~] [~ ~ ~ sd]").velocity(.25), s("hh*16").velocity("[1 .6 .85 .6]*4")).swingBy(1/12, 8).bank("RolandTR808").decay(.35).sustain(0).gain(.47)',
      },
    ],
    loop: {
      fromBar: 0,
      bars: 2,
    },
    authorNote:
      "C major at 100 BPM from A1.L01. The vamp represents FUNK_4 users. Uses the exact stack and swing; preserves the Band’s bank, 808 choke and gain.",
  }),
  defineProposal({
    id: "Bands.pop-verse-fill",
    area: "Bands",
    title: "A short drum fill leads into the chorus",
    listenFor: "Does the fill make the chorus entrance clearer?",
    source:
      "docs/decisions.md › Listen (Oak 2.0 W2) › Bands: (4) pop verse fill `<[bd ~ sd ~, hh*8]!3 [bd ~ sd [sd sd], hh*8]>`",
    base: {
      kind: "band",
      band: "band.sections",
      flavour: "flavour.pop",
      key: {
        tonic: "C",
        mode: "major",
      },
      bpm: 96,
    },
    edits: [
      {
        find: 'const drumsVerse = s("bd ~ sd ~, hh*8")',
        replace: 'const drumsVerse = s("<[bd ~ sd ~, hh*8]!3 [bd ~ sd [sd sd], hh*8]>")',
      },
    ],
    loop: {
      fromBar: 0,
      bars: 8,
    },
    authorNote:
      "C major at 96 BPM: no lesson references this Band. Changes both occurrences of the verse, each ending with the exact fill. Pop also represents indie.",
  }),
  defineProposal({
    id: "Bands.jazz-soul-verse-fill",
    area: "Bands",
    title: "A short drum fill leads into the chorus",
    listenFor: "Does the fill make the chorus entrance clearer?",
    source:
      "docs/decisions.md › Listen (Oak 2.0 W2) › Bands: (4) jazz-soul verse fill `<[bd ~ sd ~, rd*4]!3 [bd ~ sd [sd sd], rd*4]>`",
    base: {
      kind: "band",
      band: "band.sections",
      flavour: "flavour.jazz-soul",
      key: {
        tonic: "C",
        mode: "major",
      },
      bpm: 96,
    },
    edits: [
      {
        find: 'const drumsVerse = s("bd ~ sd ~, rd*4")',
        replace: 'const drumsVerse = s("<[bd ~ sd ~, rd*4]!3 [bd ~ sd [sd sd], rd*4]>")',
      },
    ],
    loop: {
      fromBar: 0,
      bars: 8,
    },
    authorNote:
      "C major at 96 BPM: no lesson references this Band. Changes both occurrences of the verse, each ending with the exact fill. The existing track production is preserved.",
  }),
  defineProposal({
    id: "Bands.funk-verse-fill",
    area: "Bands",
    title: "A short drum fill leads into the chorus",
    listenFor: "Does the fill make the chorus entrance clearer?",
    source:
      "docs/decisions.md › Listen (Oak 2.0 W2) › Bands: (4) funk verse fill `<[bd ~ sd ~, hh*16]!3 [bd ~ sd [sd sd], hh*16]>`",
    base: {
      kind: "band",
      band: "band.sections",
      flavour: "flavour.funk",
      key: {
        tonic: "C",
        mode: "major",
      },
      bpm: 96,
    },
    edits: [
      {
        find: 'const drumsVerse = s("bd ~ sd ~, hh*16")',
        replace: 'const drumsVerse = s("<[bd ~ sd ~, hh*16]!3 [bd ~ sd [sd sd], hh*16]>")',
      },
    ],
    loop: {
      fromBar: 0,
      bars: 8,
    },
    authorNote:
      "C major at 96 BPM: no lesson references this Band. Changes both occurrences of the verse, each ending with the exact fill. The existing track production is preserved.",
  }),
  defineProposal({
    id: "Bands.electronic-verse-fill",
    area: "Bands",
    title: "A short drum fill leads into the chorus",
    listenFor: "Does the fill make the chorus entrance clearer?",
    source:
      "docs/decisions.md › Listen (Oak 2.0 W2) › Bands: (4) electronic verse fill `<[bd*4, ~ cp ~ cp, [~ hh]*4]!3 [bd*4, ~ cp ~ [cp cp], [~ hh ~ ~]]>`",
    base: {
      kind: "band",
      band: "band.sections",
      flavour: "flavour.electronic",
      key: {
        tonic: "C",
        mode: "major",
      },
      bpm: 96,
    },
    edits: [
      {
        find: 'const drumsVerse = s("bd*4, ~ cp ~ cp, [~ hh]*4")',
        replace: 'const drumsVerse = s("<[bd*4, ~ cp ~ cp, [~ hh]*4]!3 [bd*4, ~ cp ~ [cp cp], [~ hh ~ ~]]>")',
      },
    ],
    loop: {
      fromBar: 0,
      bars: 8,
    },
    authorNote:
      "C major at 96 BPM: no lesson references this Band. Changes both occurrences of the verse, each ending with the exact fill. The existing track production is preserved.",
  }),
  defineProposal({
    id: "Bands.darker-pop-chords",
    area: "Bands",
    title: "The piano chords sound darker",
    listenFor: "Do the darker chords sit more comfortably behind the tune?",
    source: 'docs/decisions.md › Listen (Oak 2.0 W2) › Bands: (5) Pop `chordsFx: ".lpf(2200)"`',
    base: {
      kind: "band",
      band: "band.two-chord-vamp",
      flavour: "flavour.pop",
      key: {
        tonic: "C",
        mode: "major",
      },
      bpm: 100,
    },
    edits: [
      {
        find: 'chords: n("<[-7,-5,-3] [-4,-2,0]>").scale("C4:major").struct("x x x x").s("piano").velocity("1 .86 .92 .86").gain(.4).pan(.42).room(.25)',
        replace:
          'chords: n("<[-7,-5,-3] [-4,-2,0]>").scale("C4:major").struct("x x x x").s("piano").lpf(2200).velocity("1 .86 .92 .86").gain(.4).pan(.42).room(.25)',
      },
    ],
    loop: {
      fromBar: 0,
      bars: 2,
    },
    authorNote:
      "C major at 100 BPM from A1.L01. The vamp represents pop Bands using chordsFx; all other production stays.",
  }),
];
