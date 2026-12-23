// John W. Green, Body and Soul. Harms, New York, 1930, plate S-305-5, pp. 5–7.
// Baylor, Frances G. Spencer Collection, R454 .167-3. The refrain starts on p. 5.
// https://digitalcollections-baylor.quartexcollections.com/Documents/Detail/body-and-soul-from-threes-a-crowd/2220259
import { standardSong } from "../standards.ts";

export const setting =
  "One 32-bar chorus of the Harms vocal line, up a semitone from C to D♭. Take the first ending for the loop. The dotted eighths and sixteenths are written out, as is the triplet on beat four of bars 7, 15 and 31. The low option in bar 19 ties into bar 20. The bridge moves to D, then C, before returning to D♭. Oak plays a two-feel bass and a reduced chart, changing harmony at most once inside a bar. Bar 2 brings the dominant in on beat three. Bar 5 delays the sixth of E♭ minor until D♭ has moved away. Bar 7 uses the augmented dominant under the triplet’s E natural. Bar 24 keeps the first and last dominants.";

// A in D♭. Leave the breath before the sixteenth, and the space before the leap in bar 5.
const a = [
  "[~@3 eb4 f4@3 eb4 f4@4 eb4@4]",
  "[bb4 bb4@3]",
  "[~@3 ab4 bb4@3 ab4 bb4@4 ab4@4]",
  "[eb5 db5 c5 bb4]",
  "[~@2 db5@2 bb4 gb4@2 bb3]",
  "[f4 eb4]",
  "[~@3 db4 eb4@3 f4 ab4@4 [ab4 bb4 e4]@4]",
];
const changes = [
  "Ebm7",
  ["Ebm7", "Ab7"],
  ["Db6", "Ab7b13"],
  ["Db6", "Eo7"],
  ["Ebm7", "Cm7b5"],
  ["Ab7", "F7"],
  ["Bbm7", "Abaug"],
] as const;

export default standardSong({
  id: "song.body-and-soul",
  bpm: 68,
  melody: [
    ...a,
    "db4",
    ...a,
    "[db4@3 ~]",
    // B. Bar 19's last eighth lasts through the first five eighths of bar 20.
    "[~@3 d4 e4@3 f#4 a4@2 a4@4 a4@2]",
    "[d5 d5@2 f#4 a4 a4@2 g4]",
    "[f#4 f#4@2 d4 e4@2 c#4 a3@6 ~@3]@2",
    "[~@3 d4 e4@3 f4 a4@2 a4@4 g4@2]",
    "[e5 e5@2 b4 d5 d5@2 a4]",
    "[c5 c5@2 a4 b4 b4@2 g4]",
    "[e4 eb4 d4 bb4]",
    ...a,
    "[db4 ~]",
  ],
  harmony: [
    ...changes,
    ["Db6", "Bbm7"],
    ...changes,
    ["Db6", "A7"],
    ["D", "A7"],
    ["D", "G"],
    ["D", "A7"],
    "D",
    ["Dm7", "G7"],
    "C",
    ["F", "G7"],
    ["C7", "Bb7"],
    ...changes,
    ["Db6", "Bb7"],
  ],
  sections: [
    { label: "A", bars: [1, 8] },
    { label: "A", bars: [9, 16] },
    { label: "B", bars: [17, 24] },
    { label: "A", bars: [25, 32] },
  ],
  keyPlan: [
    { bar: 1, key: { tonic: "Db", mode: "major" } },
    { bar: 17, key: { tonic: "D", mode: "major" } },
    { bar: 21, key: { tonic: "C", mode: "major" } },
    { bar: 25, key: { tonic: "Db", mode: "major" } },
  ],
  phrases: Array.from({ length: 8 }, (_, i) => [i * 4 + 1, i * 4 + 4]),
  setting,
});
