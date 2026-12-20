import { drums, notes } from "./lines.ts";
import type { WritingStudy } from "./types.ts";

// Keep an active first-edition draft paired with its own performance until the
// learner chooses a fresh take. The new swing takes have different entrances.
export const previousJ4 = notes("mel", "piano", ".swingBy(1/3,4).gain(.7)", [
  "<[d4 ~ f4 a4] [g4 ~ d4 b3] [c4 ~ eb4 g4] [f4 ~ c4 a3]>",
  "<[d4 f4 ~ a4] [b4 g4 ~ f4] [eb4 g4 ~ bb4] [a4 f4 ~ eb4]>",
  "<[d4 ~ a3 bb3] [d4 ~ f4 b3] [c4 ~ g4 bb4] [a4 ~ eb4 c4]>",
]);

export const advanced: WritingStudy[] = [
  {
    unit: "J1",
    name: "Two strings at a time",
    part: "guitar",
    ...notes("chords", "cleangtr", ".swingBy(1/3,4).gain(.55)", [
      "<[[bb3,f4] ~ [~ [bb3,e4]] ~] [[a3,e4] ~ ~ ~]>",
      "<[[~ [f4,bb4]] ~ [e4,bb4] ~] [~ [e4,a4] ~ ~]>",
      "<[~ [bb3,f4] [bb3,e4] ~] [[~ [a3,e4]] ~ ~ ~]>",
      "<[[f4,bb4] ~ [e4,bb4] ~] [~ [~ [e4,a4]] ~ ~]>",
      "<[[~ [bb3,f4]] ~ ~ [bb3,e4]] [[a3,e4] ~ ~ ~]>",
      "<[~ [f4,bb4] ~ [~ [e4,bb4]]] [[e4,a4] ~ ~ ~]>",
    ]),
    cue: "Find the one guitar strike between bass steps. Hum the higher string through both chord changes, then the lower. Which moves first?",
    quietCue:
      "Find the one guitar strike between bass steps. Track the higher string through both chord changes, then the lower. Which moves first?",
    hint: "Trace the thirds and sevenths of Gm7, C7 and F major seven. Is B♭ above or below F? For a late pair, fill the inner brackets in [~ [~,~]] with two pitches.",
    reply:
      "Keep the guitar pairs. Move the first pair to the swung “and” of beat 2 and land the second on beat 3. Which string moves?",
  },
  {
    unit: "J2",
    name: "A narrow doorway",
    part: "vibes",
    ...notes("mel", "vibes", ".gain(.61)", [
      "<[g4 bb4 ~ d5] [c#5 ~ bb4 a4] [f4 ~ e4 d4] [b3 ~ d4 ~]>",
      "<[e4 ~ g4 bb4] [a4 ~ c#5 e5] [d5 ~ a4 f4] [e4 ~ d4 b3]>",
      "<[d5 g4 ~ bb4] [e5 c#5 ~ bb4] [a4 f4 ~ d4] [e4 d4 ~ b3]>",
      "<[bb4 g4 e4 ~] [e4 ~ g4 c#5] [a4 ~ f4 d4] [f4 e4 ~ b3]>",
      "<[e4 bb4 ~ g4] [a4 c#5 e5 ~] [f5 ~ d5 a4] [b3 d4 e4 ~]>",
      "<[g4 d5 bb4 ~] [g4 ~ e4 a4] [d4 f4 ~ a4] [b4 a4 ~ b3]>",
    ]),
    cue: "Hold the first vibes note in your head. Follow the line across the change to D minor. Does it arrive above or below where it began?",
    hint: "Place the first note of each bar against the bass. Compare B♭ in the first bar with B natural over D minor in the last. Listen for the sixth that brightens the ending.",
    reply:
      "Find the first vibes note in bar 3. End bar 2 with a short note one semitone below it. Compare that approach with one from above.",
  },
  {
    unit: "J3",
    name: "Windows on the seventh",
    part: "piano",
    ...notes("chords", "piano", ".gain(.55)", [
      "<[f#4,c#5] [g4,d5] [a4,e5] [b4,f#5]>",
      "<[c#4,f#4] [d4,g4] [e4,a4] [f#4,b4]>",
      "<[f#4,c#5] [d4,g4] [e4,a4] [b4,f#5]>",
      "<[c#4,f#4] [g4,d5] [a4,e5] [f#4,b4]>",
      "<[f#4,c#5] [g4,d5] [e4,a4] [f#4,b4]>",
      "<[c#4,f#4] [d4,g4] [a4,e5] [b4,f#5]>",
    ]),
    cue: "Trace the top piano note as the bass climbs. Does the distance between the two piano voices stay the same?",
    hint: "Each pair holds the third and seventh above a different bass in D major. Follow the top voice first. Then decide which note sits a fourth or a fifth below it.",
    reply: "Keep the top line, add a fifth above each bass and spread the lowest piano voice down an octave.",
  },
  {
    unit: "J4",
    name: "Back before midnight",
    part: "piano",
    ...notes("mel", "piano", ".swingBy(1/3,4).gain(.7)", [
      "<[d4 [~ f4] a4 ~] [b4 [~ a4] g4 ~] [eb4 [~ g4] bb4 ~] [a4 [~ g4] f4 ~]>",
      "<[f4 ~ [g4 a4] ~] [g4 ~ [d5 b4] ~] [c5 ~ [g4 eb4] ~] [f4 ~ [c5 a4] ~]>",
      "<[[~ bb4] f4 ~ a4] [[~ b4] g4 ~ f4] [[~ eb4] g4 ~ bb4] [[~ c5] a4 ~ f4]>",
      "<[~ [d5 bb4] f4 ~] [~ [d5 b4] g4 ~] [~ [c5 g4] eb4 ~] [~ [a4 f4] c4 ~]>",
      "<[a4 ~ [~ d5] f4] [g4 ~ [~ b4] f4] [bb4 ~ [~ eb5] g4] [a4 ~ [~ c5] f4]>",
      "<[[bb3 d4] ~ ~ a4] [[g4 f4] ~ ~ d4] [[g4 eb4] ~ ~ c4] [[a4 f4] ~ ~ eb4]>",
    ]),
    cue: "Follow the piano through the softer electric chords. Where does its rhythm sit against the walking bass?",
    hint: "Tap the piano rhythm against the ride cymbal. Try [~ c4] for a lone offbeat or [c4 e4] for two eighths. Let swingBy place the offbeat.",
    reply:
      "Keep bar 2 (G7). In bar 3 (C minor), write three notes. Choose a new first note one step up or down from the last note of bar 2.",
  },
  {
    unit: "J5",
    name: "Two paths to G",
    part: "bass",
    ...notes("bass", "fingerbass", ".gain(.75)", [
      "<[a2 ~ c3 ~] [ab2 ~ c3 ~] [g2 ~ b2 ~] [e2 ~ g2 ~]>",
      "<[a2 ~ e2 ~] [d2 ~ f#2 ~] [g2 ~ d2 ~] [e2 ~ b1 ~]>",
      "<[a2 e2 ~ ~] [ab2 eb2 ~ ~] [g2 d2 ~ ~] [e2 b1 ~ ~]>",
      "<[a2 ~ ~ g2] [d2 ~ ~ a1] [g2 ~ ~ f#2] [e2 ~ ~ g2]>",
      "<[a2 ~ c3 ~] [ab2 ~ gb2 ~] [g2 ~ d2 ~] [e2 ~ b1 ~]>",
      "<[a2 g2 ~ ~] [d2 f#2 ~ ~] [g2 b2 ~ ~] [e2 d2 ~ ~]>",
    ]),
    cue: "Hum the bass on each downbeat. Does it slide down through bar two or leap away before coming back?",
    quietCue:
      "Follow the bass on each downbeat. Does it slide down through bar two or leap away before coming back?",
    hint: "In bar two, the keys hold C and F♯. Test D and A♭ underneath them, then find the second bass note in each bar.",
    reply:
      "Switch the first bass note of bar 2 from D to A♭ or from A♭ to D. On beat 4, lead into G by a half step from below.",
  },
  {
    unit: "R1",
    name: "Find the heavy ticks",
    part: "hi-hat",
    starter: 'hats: s("~").bank("RolandTR808").gain(.4)',
    lines: [
      'hats: s("hh hh hh hh ~ hh hh hh").bank("RolandTR808").gain(".72 .16 .16 .72 .16 .16 .72 .16")',
      'hats: s("hh hh ~ hh hh hh hh hh").bank("RolandTR808").gain(".16 .72 .16 .16 .72 .16 .16 .72")',
      'hats: s("hh hh hh hh hh hh hh ~").bank("RolandTR808").gain(".72 .16 .72 .16 .16 .72 .16 .16")',
      'hats: s("hh ~ hh hh hh hh hh hh").bank("RolandTR808").gain(".72 .16 .16 .16 .72 .16 .16 .72")',
      'hats: s("hh hh hh ~ hh hh hh hh").bank("RolandTR808").gain(".16 .72 .16 .16 .72 .16 .72 .16")',
      'hats: s("hh hh hh hh hh ~ hh hh").bank("RolandTR808").gain(".16 .16 .72 .16 .72 .16 .16 .72")',
    ],
    detail: "gain",
    cue: "Count eight even steps. Find the silent step, then clap only the accents. Keep the two patterns separate as you write.",
    quietCue:
      "Count eight even steps. Find the silent step, then tap only the accents. Keep the two patterns separate as you write.",
    hint: 'Write eight slots. Put a parallel eight-number pattern in .gain("…"), with a place even for the rest. Try roughly .15 for a tap and .7 for an accent.',
    reply: "Keep the silent step. Shift the three accents along by one sounding tick and tap the difference.",
  },
  {
    unit: "R2",
    name: "Where the hands meet",
    part: "vibes",
    ...notes("mel", "vibes", ".gain(.62)", [
      "<a4*3 c5*3 g4*4 f4*3>",
      "<f4*4 a4*3 e4*3 d4*4>",
      "<d5*3 c5*4 c5*4 bb4*3>",
      "<d4*3 f4*4 e4*3 f4*4>",
      "<a4*4 c5*4 c5*3 d5*3>",
      "<f4*3 c5*3 g4*4 d4*4>",
    ]),
    cue: "Tap four with the kick through all four bars. When the vibes play evenly across your taps, count how many strikes fit before the next downbeat.",
    hint: "Each bar repeats a single pitch. Write the four pitches in angle brackets. Attach *3 or *4 directly to each note to divide its bar.",
    reply:
      "Keep the pitches and exchange the groups of three and four. Find where the hands meet in both versions.",
  },
  {
    unit: "R3",
    name: "Turning the claps",
    part: "handclaps",
    ...drums("perc", "RolandTR808", 0.28, [
      "<cp(3,8,1) cp(3,8,2)>",
      "<cp(5,8,2) cp(3,8,1)>",
      "<cp(3,8,3) cp(5,8,1)>",
      "<cp(5,8,7) cp(3,8,6)>",
      "<cp(3,8,5) cp(5,8,2)>",
      "<cp(5,8,0) cp(5,8,4)>",
    ]),
    cue: "Point to eight steps in each bar. Count the claps. Does the first clap in each bar land with the opening kick or one tick later?",
    hint: "You can write cp and ~ in each bar, or use cp(hits,8,rotation). Compare the first two claps when adjusting the rotation.",
    reply:
      "Keep the clap count. Rotate the pattern in bar 2 until a kick that had no clap gets one. On which tick do they meet?",
  },
  {
    unit: "A1",
    name: "Cut through the bass",
    part: "synth",
    starter: 'mel: note("~").s("sawtooth").decay(.16).sustain(0).gain(.66)',
    lines: [
      'mel: note("a3 c4 e4 g4").s("sawtooth").lpf("420 3200 420 3200").decay(.16).sustain(0).gain(.66)',
      'mel: note("c4 e4 d4 g3").s("sawtooth").lpf("3200 420 3200 420").decay(.16).sustain(0).gain(.66)',
      'mel: note("e4 c4 g4 a3").s("sawtooth").lpf("420 420 3200 420").decay(.16).sustain(0).gain(.66)',
      'mel: note("g4 e4 c4 a3").s("sawtooth").lpf("420 3200 420 420").decay(.16).sustain(0).gain(.66)',
      'mel: note("c4 a3 e4 d4").s("sawtooth").lpf("420 420 3200 3200").decay(.16).sustain(0).gain(.66)',
      'mel: note("d4 g3 c4 e4").s("sawtooth").lpf("3200 420 420 3200").decay(.16).sustain(0).gain(.66)',
    ],
    detail: "cutoff",
    cue: "Find the four synth notes. Replay the loop and mark each beat as muffled or bright.",
    hint: 'Write one bar that repeats. Add .lpf("…") with a frequency per beat. Compare a few hundred hertz with a few thousand.',
    reply:
      "Keep the notes. Open the filter only on the two lowest pitches. Does the bass become easier to follow?",
  },
  {
    unit: "A2",
    name: "A wall behind the guitar",
    part: "guitar",
    starter: 'mel: note("~").s("cleangtr").gain(.73)',
    lines: [
      'mel: note("<[b4 d5 ~ ~] [c5 e5 ~ ~]>").s("cleangtr").room("<.02 .8>").gain(.73)',
      'mel: note("<[d5 g4 ~ ~] [e5 g4 ~ ~]>").s("cleangtr").room("<.8 .02>").gain(.73)',
      'mel: note("<[g4 b4 ~ ~] [g4 c5 ~ ~]>").s("cleangtr").room("<.02 .8>").gain(.73)',
      'mel: note("<[g4 d5 ~ ~] [e5 c5 ~ ~]>").s("cleangtr").room("<.8 .02>").gain(.73)',
      'mel: note("<[d5 b4 ~ ~] [c5 g4 ~ ~]>").s("cleangtr").room("<.02 .8>").gain(.73)',
      'mel: note("<[b4 g4 ~ ~] [g4 e5 ~ ~]>").s("cleangtr").room("<.8 .02>").gain(.73)',
    ],
    detail: "room",
    cue: "Follow the two guitar notes in each bar. Then listen through the two empty beats. Which pair leaves a longer trail?",
    hint: 'Write both pairs before adding .room("<… …>"). Try one setting near zero and another around .8. Compare the tails with the guitar alone.',
    reply:
      "Trade the two room settings. Move the second note of the wetter pair a beat later to hear the tail cross the bar line.",
  },
];
