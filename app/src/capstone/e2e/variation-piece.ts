// From the C2 attempt in docs/reviews/student-walkthrough.md.
export const ROOM = `setcpm(96/4)

chords: chord("<Am F C G Am F G C>").voicing().s("piano").gain(.4)
bass: note("<[a1 ~ [~ e2] ~] [f1 ~ [~ c2] ~] [c2 ~ [~ g1] ~] [g1 ~ d2 ~] [a1 ~ [~ e2] ~] [f1 ~ [~ c2] ~] [g1 ~ d2 g1] [c2 ~ ~ ~]>").s("ebass").lpf(740)
kick: s("<[bd ~ [~ bd] ~] [bd ~ [~ bd] ~] [bd ~ [~ bd] ~] [bd ~ [~ bd] ~] [bd ~ [~ bd] ~] [bd ~ [~ bd] ~] [bd ~ [~ bd] ~] [bd ~ ~ ~]>").gain(.55)
snare: s("<[~ sd ~ sd] [~ sd ~ sd] [~ sd ~ sd] [~ sd ~ sd] [~ sd ~ sd] [~ sd ~ sd] [~ sd ~ sd] ~>").gain(.26)
hats: s("~ hh ~ hh ~ hh ~ [hh hh]").gain(.21)
mel: note("<[c5 [~ d5] e5 ~] [a4 [~ b4] c5 ~] [e4 [~ f4] g4 ~] [g4 [~ a4] b4 d5] [c5 [~ d5] e5 ~] [a4 [~ b4] c5 ~] [b4 [~ c5] d5 g5] [e5 d5 c5 ~]>").s("triangle").gain(.5)`;
