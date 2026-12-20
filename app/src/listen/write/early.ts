import { drums, notes } from "./lines.ts";
import type { WritingStudy } from "./types.ts";

export const early: WritingStudy[] = [
  {
    unit: "U01",
    name: "Four small steps",
    part: "hi-hat",
    ...drums("hats", "RolandTR909", 0.76, [
      "hh ~ hh ~",
      "~ hh ~ hh",
      "hh hh ~ hh",
      "hh ~ ~ hh",
      "~ hh hh ~",
      "~ hh hh hh",
    ]),
    cue: "Tap along with the low drum and count to four. Say “tick” on the beats where you hear the hi-hat. The same bar plays twice.",
    quietCue:
      "Tap along with the low drum and count to four. Lift a finger on the beats where you hear the hi-hat. The same bar plays twice.",
    hint: "Inside the quotes, write one symbol per beat. Use hh for a tick and ~ for a silent beat. Leave a space between symbols.",
    reply: "Move one tick to a silent beat. Can you tap the old pattern while the new one plays?",
  },
  {
    unit: "U02",
    name: "Three silver keys",
    part: "vibes",
    ...notes("mel", "vibes", ".gain(.79)", [
      "<[d4 ~ f#4 ~] [b4 ~ f#4 ~]>",
      "<[f#4 d4 ~ ~] [f#4 ~ b4 ~]>",
      "<[b4 ~ ~ f#4] [d4 ~ f#4 ~]>",
      "<[~ d4 b4 ~] [d4 ~ ~ f#4]>",
      "<[b4 ~ d4 ~] [~ f#4 d4 ~]>",
      "<[~ f#4 ~ d4] [b4 f#4 ~ ~]>",
    ]),
    cue: "Hum the four strikes and lift a finger each time the next one is higher.",
    quietCue: "Track the four strikes and lift a finger each time the next one is higher.",
    hint: "Try d4, f#4 and b4 on the keys. Write two bars as <[~ ~ ~ ~] [~ ~ ~ ~]> and replace just the beats you hear.",
    reply: "Keep both rhythms. Move only the highest note down an octave and sing the new shape.",
    quietReply: "Keep both rhythms. Move only the highest note down an octave and trace the new shape.",
  },
  {
    unit: "U03",
    name: "At the garden gate",
    part: "guitar",
    ...notes("mel", "cleangtr", ".gain(.78)", [
      "<[a4 ~ c5 a4] [g4 ~ b4 g4]>",
      "<[f#4 c5 ~ a4] [g4 b4 ~ d5]>",
      "<[d5 ~ a4 c5] [b4 a4 g4 ~]>",
      "<[a4 ~ c5 d5] [g4 d5 b4 ~]>",
      "<[d5 c5 a4 ~] [~ b4 g4 d5]>",
      "<[f#4 a4 ~ d5] [b4 g4 ~ b4]>",
    ]),
    cue: "Hum the first two notes of each bar. Which jump is wider? Check the distance on the keys.",
    quietCue: "Trace the first two notes of each bar. Which jump is wider? Check the distance on the keys.",
    hint: 'These notes belong to G major. Give each bar four slots. For scale numbers, swap note("~") for n("~").scale("G4:major") and count up from 0. Use -1 for the note below G.',
    reply: "Transpose the second bar up one step in G major. Listen for the new note above the bass.",
  },
  {
    unit: "U04",
    name: "Jump and turn",
    part: "vibes",
    ...notes("mel", "vibes", ".gain(.8)", [
      "<[g4 ~ d5 b4] [c5 ~ a4 e5]>",
      "<[b4 d5 g4 ~] [c5 e5 a4 ~]>",
      "<[d5 g4 ~ b4] [e5 a4 ~ c5]>",
      "<[g4 b4 d5 ~] [c5 ~ e5 a4]>",
      "<[d5 ~ b4 g4] [e5 c5 ~ a4]>",
      "<[~ b4 g4 d5] [a4 e5 ~ c5]>",
    ]),
    cue: "Sing from the first note of each bar to the second. Are the jumps the same size?",
    quietCue: "Trace the first note of each bar to the second. Are the jumps the same size?",
    hint: "Try each jump on the keys. Count the black keys too when you compare the distances. Now place the silence in each group of four beats.",
    reply:
      "Keep the rhythm of bar two but reverse its three notes. After the last note, hum the jump back to the first note.",
    quietReply:
      "Keep the rhythm of bar two but reverse its three notes. After the last note, imagine the jump back to the first note.",
  },
  {
    unit: "U05",
    name: "Two at the piano",
    part: "piano",
    ...notes("chords", "piano", ".gain(.55).room(.16)", [
      "<[d4,f4] [d4,f#4]>",
      "<[f4,a4] [f#4,a4]>",
      "<[a3,f4] [a3,f#4]>",
      "<[f4,d5] [f#4,d5]>",
      "<[d3,f4] [d3,f#4]>",
      "<[[f4,a4] [f4,a4]] [[f#4,a4] [f#4,a4]]>",
    ]),
    cue: "Listen through the change of bar. Two keys sound together. Which voice stays put as the other rises?",
    hint: "Hum the moving voice. Listen for F and its neighbour. Use <[~,~] [~,~]> for two bars. A comma joins two keys. If the pair plays twice, group both strikes in another set of brackets.",
    quietHint:
      "Trace the moving voice. Listen for F and its neighbour. Use <[~,~] [~,~]> for two bars. A comma joins two keys. If the pair plays twice, group both strikes in another set of brackets.",
    reply:
      "Complete both D chords with the same missing note, D or A. Can you hear F rise to F♯? Try placing that change on top.",
  },
  {
    unit: "U06",
    name: "What follows D?",
    part: "piano",
    ...notes("chords", "piano", ".gain(.46).room(.16)", [
      "<[g3,b3,d4] [c4,e4,g4] [d4,f#4,a4] [g3,b3,d4]>",
      "<[g3,b3,d4] [e4,g4,b4] [d4,f#4,a4] [c4,e4,g4]>",
      "<[g3,b3,d4] [a3,c4,e4] [d4,f#4,a4] [e4,g4,b4]>",
      "<[g3,b3,d4] [c4,e4,g4] [d4,f#4,a4] [e3,g3,b3]>",
      "<[g3,b3,d4] [e3,g3,b3] [d4,f#4,a4] [g3,b3,d4]>",
      "<[g3,b3,d4] [a3,c4,e4] [d4,f#4,a4] [c4,e4,g4]>",
    ]),
    cue: "There is one piano chord in each bar. Sing its lowest note. Keep singing when the bass drops out in bars two and four.",
    quietCue:
      "There is one piano chord in each bar. Pick out its lowest note. Keep tracking it when the bass drops out in bars two and four.",
    hint: "The piano starts on [g3,b3,d4]. Each chord has its root at the bottom. Find the four roots, then stack thirds in G major over each one.",
    reply:
      "Choose another chord in G major for bar four that still contains the melody note G. Does the loop feel finished sooner?",
  },
  {
    unit: "U07",
    name: "A question on the keys",
    part: "piano",
    ...notes("mel", "piano", ".gain(.74)", [
      "<[a4 c5 ~ e5] [bb4 d5 ~ f5]>",
      "<[c5 ~ e5 a4] [d5 ~ f5 bb4]>",
      "<[e5 [c5 a4] ~ f4] [f5 [d5 bb4] ~ g4]>",
      "<[f4 c5 ~ a4] [g4 d5 ~ bb4]>",
      "<[~ e5 c5 a4] [~ f5 d5 bb4]>",
      "<[c5 [a4 c5] e5 ~] [d5 [bb4 d5] f5 ~]>",
    ]),
    cue: "Clap the first bar, then keep clapping through the second. What changes when the piano answers?",
    quietCue: "Tap the first bar, then keep tapping through the second. What changes when the piano answers?",
    hint: "Find the first note, then try shifting the whole answer up one step in F major. If two notes share a beat, put them together in square brackets.",
    reply:
      "Leave bar 1, the question, alone. In bar 2, make the answer end on D and change the rhythm of its last two beats.",
  },
  {
    unit: "U08",
    name: "Footsteps to D",
    part: "bass",
    ...notes("bass", "fingerbass", ".gain(.83)", [
      "<[a1 ~ e2 d2] [d2 ~ a1 c2]>",
      "<[c2 a1 ~ e2] [d2 f#2 ~ e2]>",
      "<[e2 ~ g2 a1] [d2 ~ c2 b1]>",
      "<[a1 e2 ~ c2] [d2 a1 ~ f#2]>",
      "<[e2 g2 ~ c2] [d2 ~ c2 a1]>",
      "<[c2 ~ g1 e2] [d2 a1 ~ c2]>",
    ]),
    cue: "Follow the bass for four bars. How soon does its pattern repeat? Hum the last two notes before each change of chord.",
    quietCue:
      "Follow the bass for four bars. How soon does its pattern repeat? Follow the last two notes before each change of chord.",
    hint: "Listen for the start of bar two on d2. Try singing the line an octave higher before looking for the low notes on the keys.",
    quietHint:
      "Listen for the start of bar two on d2. Imagine the line an octave higher before looking for the low notes on the keys.",
    reply:
      "On beat four, play a semitone below the note that starts the next bar. Keep the rest of the line intact.",
  },
  {
    unit: "U09",
    name: "A seat for the band",
    part: "guitar",
    ...notes("mel", "cleangtr", ".gain(.8)", [
      "<[a4 c5 ~ e5] [a4 c5 ~ f5] ~ [g4 b4 ~ d5]>",
      "<[c5 ~ e5 a4] ~ [c5 ~ e5 g4] [b4 ~ d5 g4]>",
      "<[e5 c5 a4 ~] [f5 c5 a4 ~] [e5 c5 g4 ~] ~>",
      "<~ [a4 f4 ~ c5] [g4 e4 ~ c5] [b4 g4 ~ d5]>",
      "<[~ c5 a4 e5] [~ c5 a4 f5] [~ c5 g4 e5] ~>",
      "<[a4 ~ e5 c5] ~ [g4 ~ e5 c5] [g4 ~ d5 b4]>",
    ]),
    cue: "Draw four boxes. Leave one empty for the bar without guitar. Clap the rhythm that fits the other three boxes.",
    quietCue:
      "Draw four boxes. Leave one empty for the bar without guitar. Tap the rhythm that fits the other three boxes.",
    hint: "Each played bar has three notes from its chord. The band goes Am, F, C, G. Inside the angle brackets, use ~ for a whole bar of silence.",
    reply: "Fill the empty bar with a three-note answer. Leave a different bar silent.",
  },
];
