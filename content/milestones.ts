// Milestones (ux §5.5): a full-width banner in the Coda and an entry on the /progress timeline. Each is
// reached when every condition in `when` holds; a capstone in `capstones` means that capstone is released,
// `ladder` a graded transcription-ladder session passed at that level or higher (counted only from the day
// `after` was completed, when given), and `anyOf` that at least one of its condition sets holds too.
import { defineMilestone, type MilestoneDef } from "@oak/content-kit";

export const milestones: readonly MilestoneDef[] = [
  // Core (U01–U17, strictly in course progression order; ends with Side A complete, ms.07).
  defineMilestone({
    id: "ms.01",
    title: "You can make a beat.",
    description: "You released the Intro capstone with a backbeat, steady hi-hats and a fill.",
    when: { capstones: ["C0"] },
  }),
  defineMilestone({
    id: "ms.02",
    title: "You can build a loop with a bass line.",
    description: "A groove, a bass line written in note names and a riff on top, released as one loop.",
    when: { capstones: ["C1"] },
  }),
  defineMilestone({
    id: "ms.04",
    title: "You can read a lead sheet.",
    description: "Melody on the staff, chord symbols above it: you passed the unit that reads both.",
    when: { sessions: ["U07.CP"] },
  }),
  defineMilestone({
    id: "ms.03",
    title: "You can now compose a song.",
    description: "Chords that loop and then land, and a melody of your own over them.",
    when: { capstones: ["C2"] },
  }),
  defineMilestone({
    id: "ms.10",
    title: "You can now write a bass line.",
    description:
      "Roots on the downbeat, fifths and octaves, approach notes into each change, locked to the kick.",
    when: { sessions: ["U08.L05"] },
  }),
  defineMilestone({
    id: "ms.11",
    title: "You can now write a song with a verse and a chorus.",
    description:
      "Two sections that contrast, arranged verse chorus verse chorus, with a lead sheet to show for it.",
    when: { capstones: ["C3"] },
  }),
  defineMilestone({
    id: "ms.12",
    title: "You can now write in a minor key.",
    description: "Natural, harmonic and melodic minor, and the minor-key chords: you passed the minor unit.",
    when: { sessions: ["U10.CP"] },
  }),
  defineMilestone({
    id: "ms.05",
    title: "You can transcribe a folk song's melody by ear.",
    description:
      "A public-domain folk song's melody taken down by ear at ladder level 5, with the minor unit behind you.",
    when: { ladder: { level: 5 }, sessions: ["U10.CP"] },
  }),
  defineMilestone({
    id: "ms.13",
    title: "You can now play a 12-bar blues.",
    description: "Dominant sevenths, the twelve-bar form, the quick change and the turnaround.",
    when: { sessions: ["U11.L06"] },
  }),
  defineMilestone({
    id: "ms.06",
    title: "You can write in minor and in the blues.",
    description: "A minor ballad and a 12-bar shuffle, both released.",
    when: { capstones: ["C4", "C5"] },
  }),
  defineMilestone({
    id: "ms.14",
    title: "You released your blues transcription.",
    description:
      "You worked from the bass to the changes and melody. Check the liner notes for revealed phrases. Try the next bass line by ear before looking.",
    when: { capstones: ["X2"] },
  }),
  defineMilestone({
    id: "ms.15",
    title: "You can now write with seventh chords.",
    description:
      "Major, minor and dominant sevenths, the half-diminished and the diminished, on every degree of a key and under a pianist's left hand.",
    when: { sessions: ["U12.L06"] },
  }),
  defineMilestone({
    id: "ms.16",
    title: "You can now groove with syncopation.",
    description:
      "Pushes, ghost notes, ties and dots, compound meter and triplets: you passed the sevenths and rhythm checkpoint. The jazz and rhythm tracks are open.",
    when: { sessions: ["U13.CP"] },
  }),
  defineMilestone({
    id: "ms.17",
    title: "You can now write in a mode.",
    description: "A modal vamp that leans on its colour note, released.",
    when: { capstones: ["C6"] },
  }),
  defineMilestone({
    id: "ms.18",
    title: "You can now use chords from outside the key.",
    description:
      "Secondary dominants that point at a chord, and chords borrowed from the minor: a folk tune reharmonized with both.",
    when: { sessions: ["U16.L05"] },
  }),
  defineMilestone({
    id: "ms.20",
    title: "You finished your standard transcription.",
    description:
      "You mapped the form, bass, changes and melody and arranged the piece. Try the first phrase of a different standard without hints.",
    when: { capstones: ["CF-T"] },
  }),
  defineMilestone({
    id: "ms.19",
    title: "You can now change key.",
    description: "A song with colour chords whose last chorus lifts into a new key, released.",
    when: { capstones: ["C7"] },
  }),
  defineMilestone({
    id: "ms.07",
    title: "You finished the core. Side A is complete.",
    description:
      "You released your single and your arrangement of a standard. The liner notes mark revealed answers. Try a phrase from an unfamiliar tune by ear, without hints.",
    // ux §5.5 "Core Finale", "You have completed the core": all twelve core capstones (Side A) must be released.
    when: { capstones: ["C0", "C1", "C2", "X1", "C3", "C4", "C5", "X2", "C6", "C7", "CF-A", "CF-T"] },
  }),
  // Advanced tracks (Jazz, Rhythm, Arrangement & Sound), each in track progression order, then whole course end.
  defineMilestone({
    id: "ms.21",
    title: "You can now comp a ii–V–I.",
    description:
      "Shell voicings of your own, swinging over a walking bass: the sound of a jazz rhythm section.",
    when: { sessions: ["J1.L05"] },
  }),
  defineMilestone({
    id: "ms.08",
    title: "You can transcribe a jazz standard's changes.",
    description: "A ladder level 6 transcription passed while you work through the jazz track.",
    // ux §5.5 "J-track gym L6": a level-6 pass that counts only once the jazz track has started.
    when: { ladder: { level: 6, after: "J1.L01" } },
  }),
  defineMilestone({
    id: "ms.22",
    title: "You can now walk a bass line.",
    description: "A note on every beat, roots on the strong ones, a step into every change.",
    when: { sessions: ["J3.L04"] },
  }),
  defineMilestone({
    id: "ms.23",
    title: "You can now reharmonize a tune.",
    description: "Tritone substitutes, the backdoor and secondary ii–Vs under a melody that does not change.",
    when: { sessions: ["J5.L04"] },
  }),
  defineMilestone({
    id: "ms.09",
    title: "You can reharmonize a standard.",
    description:
      "A public-domain standard reharmonized with substitutions, its melody untouched, and released.",
    // ux §5.5 "J4": the jazz track's reharmonization capstone (contracts §2.6, JC4).
    when: { capstones: ["JC4"] },
  }),
  defineMilestone({
    id: "ms.25",
    title: "You can now play three against two.",
    description:
      "Two pulses at once, meeting on the downbeat: the polyrhythm under Afro-Cuban and West African music.",
    when: { sessions: ["R2.L04"] },
  }),
  defineMilestone({
    id: "ms.24",
    title: "You can now write a funk pocket.",
    description:
      "Ghosted sixteenths, a syncopated bass that still lands on the one, and horn stabs, released.",
    when: { capstones: ["RC1"] },
  }),
  defineMilestone({
    id: "ms.26",
    title: "You can now shape a sound.",
    description:
      "Waves, filters, envelopes, space, grit, movement and FM: every sound in your songs is yours.",
    when: { sessions: ["A1.L07"] },
  }),
  defineMilestone({
    id: "ms.27",
    title: "You can now arrange one tune two ways.",
    description:
      "The same melody in two genres, with its own tempo, feel and instruments each time, released.",
    when: { capstones: ["AC1"] },
  }),
  defineMilestone({
    id: "ms.28",
    title: "You have completed Oak.",
    description:
      "You finished every unit and all twenty album tracks, including three transcription projects. Check the liner notes for revealed answers. What will you write next? Studio and the sketchbook stay open for it.",
    // Every capstone released (a capstone gates no lesson, so each is named) and the last required lesson and
    // checkpoint of each track (J5.L05 is optional enrichment, so J5.L04 closes the required jazz lessons): with
    // them every required session is done but the gym slots, which are scheduling, not sessions of the map
    // (contracts §2.5, §2.7; content/validate/wave7.test.ts proves the coverage).
    when: {
      sessions: ["J5.L04", "J.CP2", "R.CP", "A.CP"],
      // biome-ignore format: the core's capstones, then the tracks'
      capstones: [
        "C0", "C1", "C2", "X1", "C3", "C4", "C5", "X2", "C6", "C7", "CF-A", "CF-T",
        "JC1", "JC2", "JC3", "JC4", "RC1", "RC2", "AC1", "AC2",
      ],
    },
  }),
];
export default milestones;

export const milestoneById: ReadonlyMap<string, MilestoneDef> = new Map(milestones.map((m) => [m.id, m]));
