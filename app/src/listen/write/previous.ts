// Existing browser tabs can contain an unfinished line or a matched call and
// an original reply. Keep the corresponding recordings until the next take.
// Only music shipped with Oak may be played as a target, never cached code.
import { previousJ4 } from "./advanced.ts";

export const previousLines: Readonly<Record<string, readonly (string | null)[]>> = {
  J4: previousJ4.lines,
  U02: [
    null,
    'mel: note("<[d4 f#4 ~ ~] [d4 ~ b4 ~]>").s("vibes").gain(.79)',
    'mel: note("<[d4 ~ ~ b4] [f#4 ~ d4 ~]>").s("vibes").gain(.79)',
  ],
  U03: [
    null,
    'mel: note("<[a4 c5 ~ f#4] [g4 b4 ~ d5]>").s("cleangtr").gain(.78)',
    'mel: note("<[a4 ~ d5 c5] [b4 a4 g4 ~]>").s("cleangtr").gain(.78)',
  ],
  U04: [
    'mel: note("<[g4 ~ d5 b4] [a4 ~ e5 c5]>").s("vibes").gain(.8)',
    'mel: note("<[g4 b4 d5 ~] [a4 c5 e5 ~]>").s("vibes").gain(.8)',
    'mel: note("<[g4 d5 ~ g5] [a4 e5 ~ c5]>").s("vibes").gain(.8)',
  ],
  U07: [
    null,
    'mel: note("<[a4 ~ e5 c5] [bb4 ~ f5 d5]>").s("piano").gain(.74)',
    'mel: note("<[a4 [c5 a4] ~ f4] [bb4 [d5 bb4] ~ g4]>").s("piano").gain(.74)',
  ],
  U08: [
    null,
    'bass: note("<[a1 c2 ~ e2] [d2 f#2 ~ e2]>").s("fingerbass").gain(.83)',
    'bass: note("<[a1 ~ g2 e2] [d2 ~ c2 b1]>").s("fingerbass").gain(.83)',
  ],
  U10: [
    null,
    'gtr: note("<[d5 a4 c5 ~] [e5 g4 ~ c#5]>").s("acgtr").gain(.75).room(.15)',
    'gtr: note("<[d5 [c5 a4] ~ f4] [e4 ~ a4 c#5]>").s("acgtr").gain(.75).room(.15)',
  ],
  U11: [
    null,
    'gtr: note("<[a4 [c5 d5] ~ e5] [[eb5 d5] c5 ~ a4]>").s("crunch").swingBy(1/3,4).gain(.68)',
    'gtr: note("<[a4 ~ [c5 a4] d5] [[e5 eb5] d5 ~ c5]>").s("crunch").swingBy(1/3,4).gain(.68)',
  ],
  U12: [
    null,
    'mel: note("<[bb4 ~ e5 g4] [a4 ~ c5 e5]>").s("vibes").gain(.72).room(.15)',
    'mel: note("<[bb4 e4 g4 ~] [a4 c5 e5 ~]>").s("vibes").gain(.72).room(.15)',
  ],
  U13: [
    null,
    'gtr: note("<[a4 [~ c5] ~ [e5 c5]] [a4 [~ c5] ~ [f5 c5]]>").s("cleangtr").swingBy(1/3,4).gain(.73)',
    'gtr: note("<[[a4 c5] ~ [e5 ~] [~ c5]] [[a4 c5] ~ [f5 ~] [~ c5]]>").s("cleangtr").swingBy(1/3,4).gain(.73)',
  ],
  U14: [
    null,
    'mel: note("<[e4 [g4 a4] b4 ~] [d5 [c#5 b4] a4 ~]>").s("marimba").gain(.76)',
    'mel: note("<[e4 b4 ~ d5] [c#5 g4 ~ e4]>").s("marimba").gain(.76)',
  ],
  U16: [
    null,
    'mel: note("<[a4@2 ~ d4] [g4 b4@2 ~] [g4 bb4@2 ~] [a4@3 ~]>").s("tenor").gain(.58).room(.17)',
    'mel: note("<[a4 d5@2 ~] [b4@2 ~ d5] [bb4@3 ~] [a4 f#4 d4@2]>").s("tenor").gain(.58).room(.17)',
  ],
  J2: [
    null,
    'mel: note("<[g4 ~ e4 bb4] [a4 ~ c#5 e5] [d5 ~ a4 f4] [e4 ~ d4 b3]>").s("vibes").gain(.61)',
    'mel: note("<[g4 d5 ~ bb4] [e5 c#5 ~ bb4] [a4 f4 ~ d4] [e4 d4 ~ b3]>").s("vibes").gain(.61)',
  ],
  A1: [
    null,
    'mel: note("a3 e4 d4 g3").s("sawtooth").lpf("3200 420 3200 420").decay(.16).sustain(0).gain(.66)',
    'mel: note("a3 c4 g4 e4").s("sawtooth").lpf("420 420 3200 420").decay(.16).sustain(0).gain(.66)',
  ],
  "U13.L04": [
    null,
    'mel: note("<[b4 d5@2 b4@3] [g4@2 e4 ~ b4 ~] [a4@3 ~ ~ f#4] [g4@3 ~ ~ ~]>").s("triangle").gain(.49)',
    'mel: note("<[b4@2 g4 ~ ~ d5] [e5@3 b4@2 ~] [a4 d5 a4 f#4@3] [g4@2 ~ ~ ~ ~]>").s("triangle").gain(.49)',
  ],
};
