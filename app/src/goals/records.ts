// One score feeds the preview and the editable Studio sketch. No generated audio or hidden accompaniment.
import type { Goal, GoalCreate } from "@oak/api";
import type { StarterSong } from "../studio/templates.ts";

export type RecordId = NonNullable<Goal["source"]>;
export interface ProjectRecord extends StarterSong {
  id: RecordId;
  style: string;
  steps: string[];
}

export const records: ProjectRecord[] = [
  {
    id: "canopy",
    name: "Canopy",
    style: "Funk",
    about: "Build a pocket with drums and bass",
    hint: "Follow the first kick and bass note together, then hear where they part ways.",
    bpm: 104,
    meter: "4/4",
    key: { tonic: "D", mode: "dorian" },
    bars: 8,
    code: `setcpm(104/4)

// Your beat: replace a ~ with bd to add a kick.
kick: s("<[bd ~ ~ bd ~ ~ bd ~] [bd ~ ~ ~ ~ bd ~ ~]>").bank("RolandTR808").decay(.25).sustain(0).gain(.55)
snare: s("~ sd ~ sd").bank("RolandTR808").gain(.4)
hats: s("<[hh*8]!3 [hh!7 oh]>").bank("RolandTR808").n("[2 3]*4").gain("[.27 .49]*4")
bass: note("<[d2 ~ d3 ~ ~ c3 a2 ~] [g1 ~ ~ b1 ~ d2 f2 ~] [d2 ~ d3 ~ f2 ~ a2 c3] [g1 ~ ~ b1 ~ ~ d2 ~]>").s("fingerbass").gain(.74)
chords: chord("<Dm7 G7>").voicing().struct("~ x ~ ~ x ~ ~ x").s("cleangtr").gain(.42)
mel: n("<[~ ~ 4 5 ~ 4 2 ~] [~ 3 ~ 2 ~ 0 ~ ~] [~ ~ 4 5 ~ 7 ~ 4] ~ [~ ~ 4 5 ~ 4 2 ~] [~ 3 ~ 2 ~ 0 ~ ~] [7 ~ 5 4 ~ 2 0 ~] [~ ~ ~ ~ ~ 2 3 ~]>").scale("D4:dorian").s("rhodes").gain(.78)`,
    steps: [
      "Play the sketch and tap along with the low kick drum.",
      "In kick, swap one ~ for bd. Run it again and listen for the extra hit.",
      "Move that hit one space. Which version makes the bass feel stronger?",
      "Save the version that makes you want to move.",
    ],
  },
  {
    id: "tideline",
    name: "Tideline",
    style: "Indie pop",
    about: "Write a melody you can hum",
    hint: "Hear how the same three notes come back with a different ending.",
    bpm: 88,
    meter: "4/4",
    key: { tonic: "G", mode: "major" },
    bars: 8,
    code: `setcpm(88/4)

drums: s("<[bd ~ sd ~ bd bd sd ~]!3 [bd ~ sd ~ ~ bd sd sd]>").gain(.32)
hats: s("<[hh*8] [hh!6 oh hh]>").bank("LinnDrum").gain("[.5 .28]*4")
bass: note("<g1 d2 e2 c2>").struct("x@3 ~ x@3 ~").s("ebass").gain(.74)
chords: chord("<G D Em C>").anchor("c4").voicing().s("rhodes").gain(.38).room(.25)
keys: note("<[g3 d4 b3 d4] [a3 d4 a3 d4] [g3 e4 b3 e4] [g3 e4 c4 e4]>").s("cleangtr").gain(.51).room(.35)
// Your tune: the opening is 2 1 0. Try a new ending.
mel: n("<[2 1 0 ~ ~ 2 4 ~] [5 ~ 4 ~ 1 ~ ~ ~] [2 1 0 ~ ~ 2 4 ~] [5 ~ ~ ~] [2 1 0 ~ ~ 2 4 ~] [5 ~ 4 5 8 ~ 7 ~] [4 ~ 2 ~ 0 ~ 1 ~] [2 1 0 ~]>").scale("G4:major").s("piano").gain(.84).room(.28)`,
    steps: [
      "Play the sketch and sing back the first three piano notes.",
      "Find the last [2 1 0 ~] on the mel line. Try [2 4 5 ~] and listen again.",
      "Hum a different ending. Use numbers from 0 to 7 to find it by ear.",
      "Save your tune. Stop the loop and see which notes you remember.",
    ],
  },
  {
    id: "nightfall",
    name: "Nightfall",
    style: "Jazz soul",
    about: "Give a chord progression a new colour",
    hint: "Follow the soft keys underneath the higher, ringing notes.",
    bpm: 76,
    meter: "4/4",
    key: { tonic: "C", mode: "major" },
    bars: 8,
    code: `setcpm(76/4)

drums: s("bd ~ ~ ~ ~ bd ~ ~, ~ sd ~ sd").bank("jazzkit").gain(.33)
perc: s("rd [rd rd] rd [rd rd], ~ hh ~ hh").bank("jazzkit").swingBy(1/3,4).gain(.6)
bass: note("<[d2 ~ a2 c3] [g1 ~ b1 d2] [c2 ~ g2 c3] [a1 ~ e2 c2]>").s("upright").gain(.74)
// Your colour: try C instead of C^7.
chords: chord("<Dm7 G7 C^7 Am7>").anchor("c4").voicing().struct("x@3 ~ ~ x@2 ~").s("rhodes").gain(.47).room(.28)
mel: n("<[~ ~ 3 5 ~ 7 ~ 8] [6 ~ ~ 4] [2 ~ 1 2 4 ~ ~ ~] ~ [~ ~ 3 5 ~ 7 ~ 8] [6 ~ 4 5 6 ~ ~ ~] [7 ~ ~ 4 2 ~ 1 ~] [0 ~ ~ ~]>").scale("C4:major").swingBy(1/3,4).s("vibes").gain(.55).room(.34)`,
    steps: [
      "Count four beats per chord. Sing the highest note of the third chord.",
      "Change C^7 to C on the chords line. Listen to the third chord.",
      "Put C^7 back. Try Am in place of Am7 on the last chord.",
      "Save your favourite combination and describe what you hear in the goal note.",
    ],
  },
];

export function project(record: ProjectRecord): GoalCreate {
  return {
    kind: "project",
    title: record.about,
    note: record.hint,
    pinned: true,
    target: null,
    targetDate: null,
    steps: record.steps.map((text) => ({ text, destination: "studio", done: false })),
    source: record.id,
  };
}
