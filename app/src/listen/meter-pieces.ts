// Practice the other meters available in Studio. In the two nines the bass
// changes at the very same speed. The grouping is what moves under the hand.
import type { Rebuild } from "./rebuild/types.ts";
import type { Study } from "./studies.ts";
import { drums, notes } from "./write/lines.ts";
import type { WritingStudy } from "./write/types.ts";

const march = {
  unit: "U01.L08",
  meter: "2/4",
  bpm: 92,
  key: { tonic: "C", mode: "major" },
  part: "snare",
} as const;
const marchBand = [
  'kick: s("bd bd").bank("RolandTR909").gain(.49)',
  'bass: note("<[c2 g2] [f2 c3] [g2 d3] [c2 g2]>").s("upright").gain(.48)',
];
const five = {
  unit: "R2.58",
  meter: "5/8",
  bpm: 180,
  key: { tonic: "D", mode: "minor" },
  part: "guitar",
} as const;
const fiveBand = [
  'bass: note("<d2 bb1 c2 d2>").s("ebass").gain(.51)',
  'drums: s("bd ~ rim ~ ~,hh*5").gain(.28)',
];
const shuffle = {
  unit: "U13.L06",
  meter: "12/8",
  bpm: 72,
  key: { tonic: "F", mode: "major" },
  part: "kick",
} as const;
const shuffleBand = [
  'hats: s("hh*12, ~ sd ~ sd").bank("RolandTR808").gain(.26)',
  'bass: note("<[f2 a2 c3 a2] [bb1 d2 f2 d2] [c2 g2 bb2 g2] [f2 c2 a1 c2]>").s("upright").gain(.46)',
];
const home = { tonic: "C", mode: "major" } as const;
const lilt = { unit: "R2.98", meter: "9/8", bpm: 60, key: home, part: "marimba" } as const;
const uneven = { unit: "R2.98i", meter: "9/8i", bpm: 180, key: home, part: "marimba" } as const;
const nineBass = 'bass: note("<c2 a1 g1 c2>").s("upright").gain(.53)';
const liltBand = [nineBass, 'drums: s("bd ~ ~ rim ~ ~ rim ~ ~,hh*9").gain(.26)'];
const unevenBand = [nineBass, 'drums: s("bd ~ rim ~ rim ~ rim ~ ~,hh*9").gain(.26)'];
const ticks = ['bass: note("<c2 a1>").s("upright").gain(.53)', 'hats: s("hh*9").gain(.23)'];
const earlyMiddle = 'mel: note("<[c5 ~ g4 ~ ~ ~ e4 ~ ~] [c5 ~ a4 ~ ~ ~ e4 ~ ~]>").s("marimba").gain(.64)';
const triple = 'mel: note("<[c5 ~ ~ g4 ~ ~ e4 ~ ~] [c5 ~ ~ a4 ~ ~ e4 ~ ~]>").s("marimba").gain(.64)';
const longLast = 'mel: note("<[c5 ~ g4 ~ e4 ~ g4 ~ ~] [c5 ~ a4 ~ e4 ~ a4 ~ ~]>").s("marimba").gain(.64)';

export const moreComparisons: Study[] = [
  {
    ...march,
    name: "On the second foot",
    bars: 2,
    band: [
      'kick: s("bd bd").bank("RolandTR909").gain(.49)',
      'bass: note("<[c2 g2] [g2 d3]>").s("upright").gain(.48)',
    ],
    lines: [
      'snare: s("~ ~ sd ~").bank("RolandTR909").gain(.57)',
      'snare: s("~ sd ~ ~").bank("RolandTR909").gain(.57)',
    ],
    cue: "Walk two steps per bar with the deep drum. Listen for the sharper snare.",
    quietCue: "Tap two steps per bar with the deep drum. Listen for the sharper snare.",
    question: "Which take puts the snare between your first and second steps?",
    why: "There are two steps and four equal spaces. The snare moves from space 3, on the second step, to space 2, halfway between steps.",
    tryIt: "Play a snare in both places. Take one away and check which foot you want to move next.",
  },
  {
    ...shuffle,
    name: "A shuffled pair",
    bars: 2,
    band: [
      'hats: s("hh*12, ~ sd ~ sd").bank("RolandTR808").gain(.26)',
      'bass: note("<[f2 a2 c3 a2] [c2 g2 bb2 g2]>").s("upright").gain(.46)',
    ],
    lines: [
      'kick: s("bd ~ ~ ~ ~ ~ bd bd ~ ~ ~ ~").bank("RolandTR909").gain(.63)',
      'kick: s("bd ~ ~ ~ ~ ~ bd ~ bd ~ ~ ~").bank("RolandTR909").gain(.63)',
    ],
    cue: "Tap four big beats. Count the hats in threes, 1-la-li, 2-la-li. Follow the two deep kicks on beat three.",
    question: "Which take leaves more time between those two kicks?",
    why: "Both pairs start on 3. A second kick on la follows one tick later. On li it waits two ticks and leads straight into the snare on 4.",
    tryIt: "Give beat one a pair of kicks too. Try la on beat one and li on beat three.",
  },
  {
    ...five,
    name: "A longer step",
    bars: 2,
    band: ['bass: note("<d2 c2>").s("ebass").gain(.51)', 'drums: s("bd ~ rim ~ ~,hh*5").gain(.28)'],
    lines: [
      'mel: note("<[d4 ~ ~ a4 ~] [c4 ~ ~ g4 ~]>").s("cleangtr").gain(.7)',
      'mel: note("<[d4 ~ a4 ~ ~] [c4 ~ g4 ~ ~]>").s("cleangtr").gain(.7)',
    ],
    cue: "Trace five small ticks. Mark the deep drum with one hand and the dry rim click with the other.",
    question: "In which take does the second guitar note land with the rim click?",
    why: "The rim marks tick 3. Guitar attacks on 1 and 3 divide the bar into 2+3. Attacks on 1 and 4 divide it into 3+2.",
    tryIt: "Put the long group first in the second bar only. Can your hands keep the drum pattern going?",
  },
  {
    ...lilt,
    name: "Three waves",
    bars: 2,
    band: ticks,
    lines: [earlyMiddle, triple],
    cue: "Count nine little ticks from each bass note. Tap three even beats and listen for the middle marimba strike.",
    question: "Which take divides each bar into three equal groups?",
    why: "Both takes have three strikes. Ticks 1, 4 and 7 give three equal gaps. Moving the middle note to tick 3 makes the first gap shorter and the next one longer.",
    tryIt:
      "Play the middle note one tick late. Keep tapping three even beats. Which two notes now sound closer together?",
  },
  {
    ...uneven,
    name: "A long way home",
    bars: 2,
    band: ticks,
    lines: [
      'mel: note("<[c5 ~ ~ g4 ~ e4 ~ g4 ~] [c5 ~ ~ a4 ~ e4 ~ a4 ~]>").s("marimba").gain(.64)',
      longLast,
    ],
    cue: "Feel four marimba strikes in nine ticks. One gap lasts a tick longer. Keep counting across the bass change.",
    question: "Which version saves the long gap for the end of each bar?",
    why: "The last attack on tick 7 leaves three ticks until the new bass note. An attack on tick 8 leaves two. The bar still lasts nine ticks.",
    tryIt:
      "Start with 2+2+2+3. Delay the last two strikes by one tick each. Can you tap 2+3+2+2 at the same speed?",
  },
];

export const morePuzzles: Rebuild[] = [
  {
    ...march,
    name: "Four corners",
    recall: "Tap two steady steps per bar. Imagine the snare part from memory before you fill the gaps.",
    bars: 4,
    band: marchBand,
    line: 'snare: s("<[~ ~ sd ~] [~ {{}} sd ~] [~ ~ {{}} ~] [{{}}]>").bank("RolandTR909").gain(.57)',
    slots: [
      {
        label: "Bar 2, between steps",
        choices: ["~", "sd"],
        answer: "sd",
        hint: "Is there a quick pair or a single crack?",
      },
      {
        label: "Bar 3, second step",
        choices: ["~", "sd"],
        answer: "~",
        hint: "Keep tapping with the deep drum. Do you hear a snare with your second tap?",
      },
      {
        label: "Bar 4",
        choices: ["~ ~ sd ~", "~ ~ sd sd", "sd ~ sd ~"],
        answer: "~ ~ sd sd",
        hint: "Listen right up to the end. Does one snare arrive after your second tap?",
      },
    ],
    read: "Each bracket holds one short bar. Count 1 and 2 and. Use sd for the snare and ~ for a gap.",
    cue: "Tap two steps four times. Listen for the snare both on and between your taps.",
    why: "The snare sits out bar three while the kick and bass keep moving. That space makes the final pair of snare hits stand out.",
    tryIt: "Keep the gap. Bring the snare back on a different step in bar four.",
  },
  {
    ...shuffle,
    name: "One tick ahead",
    recall: "Count the little ticks inside each beat. Which kicks arrived just before the next beat or bar?",
    bars: 4,
    band: shuffleBand,
    line: 'kick: s("<[bd ~ ~ ~ ~ ~ {{}} ~ ~ ~] [bd ~ ~ ~ ~ {{}} bd ~ ~ ~ ~ ~] [bd ~ ~ ~ ~ ~ bd ~ ~ ~ ~ ~] [bd ~ ~ ~ ~ ~ ~ ~ ~ {{}}]>").bank("RolandTR909").gain(.63)',
    slots: [
      {
        label: "Bar 1, beat 3",
        choices: ["bd ~ ~", "bd bd ~", "bd ~ bd"],
        answer: "bd ~ bd",
        hint: "Is there another kick right before the snare?",
      },
      {
        label: "Bar 2, last tick of beat 2",
        choices: ["bd", "~"],
        answer: "bd",
        hint: "The bass steps up to beat 3. Does a kick sneak in just before that higher note?",
      },
      {
        label: "Bar 4, beat 4",
        choices: ["~ ~ bd", "bd ~ ~", "~ ~ ~"],
        answer: "~ ~ bd",
        hint: "Does the last kick sound with the snare, after it or nowhere at all?",
      },
    ],
    read: "Each bar has four beats with three slots each. Write bd for a kick. A group of three slots can be all rests.",
    cue: "Keep four taps against the hats. Mark any kick between taps.",
    why: "A kick can lead into a beat from the last tick of the beat before it, even across a bar line.",
    tryIt: "Copy the late kick from the end of bar four into the end of bar three. Does it help the return?",
  },
  {
    ...five,
    name: "Stepping stones",
    recall:
      "Keep five ticks going and picture each guitar entrance. In the last bar did it still follow the drums?",
    bars: 4,
    band: fiveBand,
    line: 'mel: note("<[d4 ~ f4 ~ a4] [{{}} ~ f4 ~ ~] [e4 ~ {{}} ~ e4] [{{}}]>").s("cleangtr").gain(.7)',
    slots: [
      {
        label: "Bar 2, tick 1",
        choices: ["d4", "f4", "a4"],
        answer: "d4",
        hint: "Compare the first notes of bars one and two.",
      },
      {
        label: "Bar 3, tick 3",
        choices: ["c4", "e4", "g4"],
        answer: "g4",
        hint: "The bar begins and ends on E. Which way does it turn in the middle?",
      },
      {
        label: "Bar 4",
        choices: ["d4 ~ a4 ~ ~", "d4 ~ ~ a4 ~", "d4 ~ ~ ~ a4"],
        answer: "d4 ~ ~ a4 ~",
        hint: "How many ticks pass between the rim and the final A?",
      },
    ],
    read: "Each bar has five spaces. The rim hits the third one. A ~ leaves one space empty.",
    cue: "Keep a finger on tick 3. Which bars have a guitar note right there?",
    why: "In the last bar the guitar waits a tick after the rim. It plays 3+2 against the drums’ 2+3.",
    tryIt: "Change the drums to follow that last bar. Compare the feeling of arriving back on D.",
  },
  {
    ...lilt,
    name: "A ripple after three",
    recall:
      "Feel three big beats. Imagine the taps of the marimba on the last beat and the way they led into bar four.",
    bars: 4,
    band: liltBand,
    line: 'mel: note("<[c4 ~ ~ e4 ~ ~ g4 ~ ~] [a4 ~ ~ {{}} ~ ~ c4 ~ ~] [d4 ~ ~ g4 ~ ~ {{}}] [{{}}]>").s("marimba").gain(.64)',
    slots: [
      {
        label: "Bar 2, middle beat",
        choices: ["c4", "e4", "a4"],
        answer: "e4",
        hint: "Compare the middle note with the one in bar one.",
      },
      {
        label: "Bar 3, last three ticks",
        choices: ["b4 ~ ~", "~ b4 ~", "~ ~ b4"],
        answer: "~ ~ b4",
        hint: "Follow the last rim click. When does the marimba come in?",
      },
      {
        label: "Bar 4",
        choices: ["c5 ~ ~ g4 ~ ~ c4 ~ ~", "c4 ~ ~ g4 ~ ~ c5 ~ ~", "c5 ~ ~ ~ ~ ~ c4 ~ ~"],
        answer: "c5 ~ ~ g4 ~ ~ c4 ~ ~",
        hint: "Does the last bar start high or low? Is there a note between the two Cs?",
      },
    ],
    read: "Each bar has three big beats. Write three spaces per beat in the brackets. A note on li lands in the last space of its group.",
    cue: "Mark each beat with the drums. Listen for a high note leading into the last bar.",
    why: "The high B on 3 li and the C that follows are only one tick and one half step apart.",
    tryIt: "Put B on 3 instead. Compare the space before C.",
  },
  {
    ...uneven,
    name: "The fourth stride",
    recall:
      "Count four groups over the band. Picture where the marimba waited before a note or left a whole group empty.",
    bars: 4,
    band: unevenBand,
    line: 'mel: note("<[c4 ~ e4 ~ g4 ~ e4 ~ ~] [a4 ~ e4 ~ {{}} ~ e4 ~ ~] [d4 ~ b3 ~ d4 ~ {{}}] [c4 ~ g4 ~ {{}} ~ c4 ~ ~]>").s("marimba").gain(.64)',
    slots: [
      {
        label: "Bar 2, tick 5",
        choices: ["a4", "c4", "e4"],
        answer: "c4",
        hint: "Does the first half of the bar go down twice, turn back or settle on E?",
      },
      {
        label: "Bar 3, last three ticks",
        choices: ["g4 ~ ~", "~ g4 ~", "~ ~ g4"],
        answer: "~ g4 ~",
        hint: "Listen for the last rim. How soon does the high G follow it?",
      },
      {
        label: "Bar 4, tick 5",
        choices: ["~", "e4", "g4"],
        answer: "~",
        hint: "Is there a marimba attack with the second rim?",
      },
    ],
    read: "Count nine eighths in groups of 2+2+2+3. The four groups start at slots 1, 3, 5 and 7.",
    cue: "Tap the four groups with the drums. Follow the marimba into each long group.",
    why: "In bar three the last note waits one tick. In bar four an entire group passes without a marimba note.",
    tryIt: "Fill the gap in bar four with two quick notes and listen for the return of the first bar.",
  },
];

export const moreWriting: WritingStudy[] = [
  {
    unit: march.unit,
    part: march.part,
    name: "Parade shoes",
    ...drums("snare", "RolandTR909", 0.57, [
      "<[sd ~ sd ~] [~ sd ~ ~] [sd ~ sd ~] [sd ~ sd sd]>",
      "<[sd ~ ~ sd] [~ ~ sd ~] [sd ~ ~ sd] [~ sd sd ~]>",
      "<[~ sd ~ sd] [sd ~ ~ ~] [~ sd ~ sd] [~ ~ sd sd]>",
      "<[sd sd ~ ~] [~ ~ ~ sd] [sd sd ~ ~] [~ ~ sd ~]>",
      "<[~ sd sd ~] [sd ~ ~ ~] [~ sd sd ~] [sd ~ sd ~]>",
      "<[~ ~ sd sd] [~ sd ~ ~] [~ ~ sd sd] [sd sd sd ~]>",
    ]),
    cue: "Tap two steps in each bar. Does each snare land on a step or between steps? Find the bar that repeats the first snare rhythm.",
    hint: "Count 1 and 2 and. Write four slots in each bracket, sd for a snare and ~ for a rest. Bars one and three have the same rhythm.",
    reply:
      "Keep the snare rhythm in bars 1 and 3. Give the last bar a new rhythm. What happens if the snare rests for both slots of beat two?",
  },
  {
    unit: shuffle.unit,
    part: shuffle.part,
    name: "Room for the low drum",
    ...drums("kick", "RolandTR909", 0.63, [
      "<[bd ~ ~ ~ ~ bd bd ~ ~ ~ ~ ~] [bd ~ ~ ~ bd ~ ~ ~ bd ~ ~ ~] [bd ~ ~ ~ ~ bd bd ~ ~ ~ ~ ~] [bd ~ ~ ~ ~ ~ ~ ~ bd ~ ~ bd]>",
      "<[bd ~ bd ~ ~ ~ bd ~ ~ ~ ~ ~] [bd ~ ~ ~ ~ ~ ~ bd ~ ~ ~ ~] [bd ~ bd ~ ~ ~ bd ~ ~ ~ ~ ~] [bd ~ ~ ~ ~ bd bd ~ ~ ~ ~ bd]>",
      "<[bd ~ ~ ~ ~ ~ bd ~ ~ ~ ~ bd] [bd ~ ~ ~ ~ ~ bd bd ~ ~ ~ ~] [bd ~ ~ ~ ~ ~ bd ~ ~ ~ ~ bd] [bd ~ ~ ~ ~ ~ ~ ~ ~ bd ~ ~]>",
      "<[bd ~ ~ ~ bd ~ bd ~ ~ ~ ~ ~] [bd ~ ~ ~ ~ bd bd ~ ~ ~ ~ ~] [bd ~ ~ ~ bd ~ bd ~ ~ ~ ~ ~] [bd ~ ~ ~ ~ ~ ~ ~ bd ~ ~ bd]>",
      "<[bd ~ ~ ~ ~ ~ bd bd ~ ~ ~ ~] [bd ~ bd ~ ~ ~ ~ ~ bd ~ ~ ~] [bd ~ ~ ~ ~ ~ bd bd ~ ~ ~ ~] [bd ~ ~ ~ ~ ~ bd ~ ~ ~ ~ ~]>",
      "<[bd ~ ~ bd ~ ~ ~ ~ bd ~ ~ ~] [bd ~ ~ ~ ~ ~ bd ~ ~ bd ~ ~] [bd ~ ~ bd ~ ~ ~ ~ bd ~ ~ ~] [bd ~ ~ ~ ~ ~ bd bd ~ ~ ~ bd]>",
    ]),
    cue: "Tap four big beats. Listen for two kicks just a tick apart. Keep tapping across the bar lines.",
    hint: "Write four bars with twelve slots each. Start each bar with bd. The kick rhythm in bar three repeats bar one. Listen for a pair of kicks around beat three.",
    reply:
      "Find two kicks one tick apart around beat three. Leave one out. How does the other lead into the snare on four?",
  },
  {
    unit: five.unit,
    part: five.part,
    name: "Lopsided echo",
    ...notes("mel", "cleangtr", ".gain(.7)", [
      "<[d4 ~ f4 ~ ~] [f4 ~ ~ d4 ~] [e4 ~ g4 ~ c5] [a4 ~ d4 ~ ~]>",
      "<[f4 ~ d4 ~ a4] [f4 ~ ~ d4 ~] [g4 ~ e4 ~ c4] [d4 ~ a4 ~ ~]>",
      "<[a4 ~ ~ d4 ~] [d4 ~ f4 ~ ~] [g4 ~ ~ e4 ~] [f4 ~ d4 ~ d4]>",
      "<[d4 ~ ~ a4 ~] [bb4 ~ f4 ~ d4] [c4 ~ ~ e4 ~] [f4 ~ a4 ~ ~]>",
      "<[f4 ~ a4 ~ d5] [bb4 ~ ~ f4 ~] [e4 ~ ~ g4 ~] [a4 ~ f4 ~ d4]>",
      "<[a4 ~ f4 ~ ~] [f4 ~ d4 ~ bb3] [c4 ~ ~ g4 ~] [d4 ~ f4 ~ ~]>",
    ]),
    cue: "Count two ticks then three. Listen for how the guitar lines up with the rim click in each bar.",
    hint: "Give each bar five slots. Map each strike with d4 first. Does the second strike land on tick three with the rim or wait until tick four? Check the pitches against the bass.",
    reply:
      "Play just two notes in the last bar, on ticks 1 and 4. Compare the second note with its old place on the rim click. Which gives the return more lift?",
  },
  {
    unit: lilt.unit,
    part: lilt.part,
    name: "The ferry bell",
    ...notes("mel", "marimba", ".gain(.64)", [
      "<[c4 ~ ~ g4 ~ ~ e4 ~ ~] [e4 ~ ~ c4 ~ ~ ~ ~ a4] [g4 ~ ~ d4 ~ ~ b3 ~ ~] [c4 ~ ~ e4 ~ ~ c4 ~ ~]>",
      "<[g4 ~ ~ e4 ~ ~ c4 ~ ~] [e4 ~ ~ a4 ~ ~ e4 ~ ~] [d4 ~ ~ g4 ~ ~ ~ ~ b4] [c5 ~ ~ ~ ~ ~ g4 ~ ~]>",
      "<[e4 ~ ~ g4 ~ ~ ~ ~ e4] [c4 ~ ~ ~ ~ ~ a4 ~ ~] [b4 ~ ~ g4 ~ ~ d4 ~ ~] [c4 ~ ~ e4 ~ ~ g4 ~ ~]>",
      "<[g4 ~ ~ c5 ~ ~ g4 ~ ~] [a4 ~ ~ c5 ~ ~ a4 ~ ~] [g4 ~ ~ ~ ~ ~ d4 ~ ~] [e4 ~ ~ c4 ~ ~ ~ ~ e4]>",
      "<[c5 ~ ~ g4 ~ ~ e4 ~ ~] [c4 ~ ~ e4 ~ ~ ~ ~ c4] [b3 ~ ~ d4 ~ ~ g4 ~ ~] [e4 ~ ~ ~ ~ ~ c4 ~ ~]>",
      "<[e4 ~ ~ c4 ~ ~ e4 ~ ~] [a4 ~ ~ e4 ~ ~ c4 ~ ~] [d4 ~ ~ b3 ~ ~ ~ ~ d4] [e4 ~ ~ g4 ~ ~ c5 ~ ~]>",
    ]),
    cue: "Ride three big beats, each with three little ticks. Tap the beats and listen for where the marimba and drums part ways.",
    hint: "Give each bar nine slots. Tap the drum accents on 1, 4 and 7. Listen for a note on 3 li, in slot 9. Leave a rest wherever only the drums and bass play.",
    reply:
      "Let the late note start beat three instead. Move a different note to the last tick of its bar. Which approach sounds more expectant?",
  },
  {
    unit: uneven.unit,
    part: uneven.part,
    name: "One stone missing",
    ...notes("mel", "marimba", ".gain(.64)", [
      "<[c4 ~ g4 ~ ~ ~ e4 ~ ~] [a4 ~ c5 ~ a4 ~ e4 ~ ~] [g4 ~ d4 ~ ~ ~ b3 ~ ~] [c4 ~ e4 ~ g4 ~ c5 ~ ~]>",
      "<[e4 ~ c4 ~ g4 ~ c5 ~ ~] [a4 ~ ~ ~ e4 ~ c4 ~ ~] [d4 ~ b3 ~ d4 ~ g4 ~ ~] [c5 ~ ~ ~ g4 ~ e4 ~ ~]>",
      "<[g4 ~ e4 ~ c4 ~ ~ ~ ~] [a4 ~ e4 ~ c4 ~ a3 ~ ~] [g4 ~ d4 ~ b3 ~ ~ ~ ~] [c4 ~ e4 ~ g4 ~ c5 ~ ~]>",
      "<[e4 ~ ~ ~ g4 ~ c5 ~ ~] [c5 ~ a4 ~ e4 ~ c4 ~ ~] [d4 ~ ~ ~ g4 ~ b4 ~ ~] [c5 ~ g4 ~ e4 ~ c4 ~ ~]>",
      "<[c5 ~ g4 ~ e4 ~ g4 ~ ~] [a4 ~ e4 ~ c4 ~ ~ ~ ~] [b3 ~ d4 ~ g4 ~ d4 ~ ~] [e4 ~ g4 ~ c5 ~ ~ ~ ~]>",
      "<[c4 ~ e4 ~ g4 ~ c5 ~ ~] [a4 ~ e4 ~ ~ ~ a3 ~ ~] [b3 ~ d4 ~ g4 ~ b4 ~ ~] [c5 ~ g4 ~ ~ ~ c4 ~ ~]>",
    ]),
    cue: "Tap three short groups and one long group. Listen for a missing marimba stroke on the same drum accent in two different bars.",
    hint: "Write each bar in nine slots. The group starts are 1, 3, 5 and 7. Trace the heights of the attacks you hear and leave the missing group silent.",
    reply:
      "Add one quiet answer where a stroke is missing. Leave the other gap intact. Can you point to the changed bar with your eyes closed?",
  },
];
