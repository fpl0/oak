// G. Gershwin, I Got Rhythm, New World Music Corporation, 1930, plate S-354-4, pp. 4–5.
// https://commons.wikimedia.org/wiki/File:George_Gershwin_and_Ira_Gershwin_-_I_Got_Rhythm.pdf
// Read the vocal staff from the double bar marked REFRAIN to the closing (second) ending.
// The first ending turns back to bar 1. Playing both endings in succession would add a spurious bar.
import { standardSong } from "../standards.ts";

export const setting =
  "One 34-bar refrain in B♭, with the printed vocal pitches and durations, including the two-bar tag. Oak counts four quarters to a bar of cut time, joins ties into one attack and adds swing in playback. The accompaniment follows the chord diagrams in half bars. The melody supplies C over Gm7 in bars 3, 11 and 27. Oak keeps Cm7 to F7 in bars 6, 14 and 30, leaving out the brief E♭ minor with added C. Bar 8 moves to C♯ diminished seventh on beat 3 and omits the last beat’s F7. The bridge keeps the diminished and augmented chords, uses plain C7 without the printed G♭ in bar 23 and holds F7 through the passing C7 in bar 24.";

// Each A starts with the same six bars. The opening rest lasts a quarter, so F enters on beat 2.
const opening = [
  "[~@2 f4@3 g4@3]",
  "[bb4@3 c5@5]",
  "[~@2 c5@3 bb4@3]",
  "[g4@3 f4@5]",
  "[~@2 f4@3 g4@3]",
  "[bb4@3 c5@2 eb5@2 c5]",
];
const answer = "[d5@2 d5@2 c5 d5 c5@2]";
const close = "[bb4@3 ~]";
const changes = [
  ["Bb", "Gm"],
  ["Cm7", "F7"],
  ["Gm7", "Eo7"],
  ["Cm7", "F7"],
  ["Bb", "Gm"],
  ["Cm7", "F7"],
] as const;

export default standardSong({
  id: "song.i-got-rhythm",
  bpm: 176,
  melody: [
    ...opening,
    answer,
    close,
    ...opening,
    answer,
    "bb4",
    // The bridge begins at the very end of page 4. E natural in bar 18 is held across beat 3.
    "[~@2 d5@3 d5@3]",
    "[d5@3 e5@5]",
    "[~@2 d5@3 d5@3]",
    "[d5@3 g4@5]",
    "[~@2 c5@3 c5@3]",
    "[c5@3 d5@5]",
    "[~@2 c5@3 c5@3]",
    "c5",
    // The last A reaches F instead of settling on B♭. The B natural leads into the two-bar tag.
    ...opening,
    "[d5@2 d5@2 c5 d5 eb5@2]",
    "[f5@6 eb5 b4]",
    answer,
    close,
  ],
  harmony: [
    ...changes,
    ["Bb", "F7"],
    ["Bb", "C#o7"],
    ...changes,
    ["Bb", "F7"],
    "Bb",
    ["D7", "C"],
    ["Do7", "D7"],
    ["G", "Daug"],
    ["Dm", "G7"],
    ["C7", "Bb"],
    ["Co7", "C9"],
    "C7",
    "F7",
    ...changes,
    ["Bb", "Fm"],
    "G7",
    ["C7", "F7"],
    "Bb",
  ],
  sections: [
    { label: "A", bars: [1, 8] },
    { label: "A", bars: [9, 16] },
    { label: "B", bars: [17, 24] },
    { label: "A", bars: [25, 34] },
  ],
  phrases: [
    [1, 4],
    [5, 8],
    [9, 12],
    [13, 16],
    [17, 20],
    [21, 24],
    [25, 28],
    [29, 32],
    [33, 34],
  ],
  setting,
});
