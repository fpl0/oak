// One arrangement for the opening screen and both U00 lessons. Keep the four labels, the four different
// bass pitches and the last note's single editable slot. The keys tuck under the tune, the 808 stops
// before the next bass attack, and the answer in bar 3 lifts the opening shape up to C5.
export const LOOP_BPM = 92;
export const DRUMS =
  'drums: s("bd sd [~ bd] sd, hh*8").bank("RolandTR808").decay(.35).sustain(0).gain("[.48 .34]*4")';
export const bassLine = (last = "g1") =>
  `bass: note("<c2 a1 f1 ${last}>").struct("x@3 x ~ x@2 ~").s("ebass").lpf(800).gain(.75)`;
export const chordLine = (last = "G") =>
  `chords: chord("<C Am F ${last}>").anchor("c4").voicing().struct("x@3 ~ ~ x@2 ~").s("rhodes").gain(.36).room(.3)`;
export const cellsOf = (last = "4") => `[4 ~ 2 4 5 ~ 4 ~] [0 ~ ~ 2] [5 ~ 3 5 7 ~ 5 ~] [${last} ~ ~ ~]`;
export const mel = (last = "4", cells = cellsOf(last)) => `mel: n("<${cells}>").scale("C4:major").s("piano")`;
export const loopOf = (...lines: string[]) => `setcpm(${LOOP_BPM}/4)\n\n${lines.join("\n")}`;
export const ONBOARDING_LOOP = loopOf(DRUMS, bassLine(), chordLine(), mel());
