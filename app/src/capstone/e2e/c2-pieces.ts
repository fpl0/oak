// The same eight-bar song from the first session to the revised album take.
// The first six bars play I V vi IV I V. The melody repeats a note and drops
// a third, moving that shape with the chords before the final two bars.
const loop = "[0,2,4] [4,6,8] [5,7,9] [3,5,7] [0,2,4] [4,6,8]";
const motif = "[4 4 2 ~] [8 8 6 ~] [9 9 7 ~] [7 7 5 ~] [4 4 2 ~] [8 8 6 ~]";
const home = "[4,6,8] [0,2,4]";
const tune = `${motif} [4 4 1 ~] [0@4]`;

const song = (landing: string, melody: string, keys: "piano" | "rhodes" = "piano") =>
  `setcpm(96/4)

chords: n("<${loop} ${landing}>").scale("C3:major").s("${keys}")
melody: n("<${melody}>").scale("C4:major").s("piano")`;

export const C2_CHORDS = song(home, "0 ~ ~ ~ ~ ~ ~ ~");
export const C2_FULL = song(home, tune);
export const C2_RHODES = song(home, tune, "rhodes");
export const C2_HALF = song("[5,7,9] [4,6,8]", `${motif} [5 5 2 ~] [4@4]`);
