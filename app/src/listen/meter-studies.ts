// The two core lessons compare a waltz pulse and a compound pulse.
// Three little pieces in D minor for R2.L01–03. Carry D F A through
// all three grooves. The original R2 three-against-four study follows.
import type { Rebuild } from "./rebuild/types.ts";
import type { Study } from "./studies.ts";
import { notes } from "./write/lines.ts";
import type { WritingStudy } from "./write/types.ts";

const waltz = { unit: "U07.L09", meter: "3/4", bpm: 90, key: { tonic: "C", mode: "major" } } as const;
const waltzBand = [
  'bass: note("<[c2 ~ ~] [f2 ~ ~] [g2 ~ ~] [c2 ~ ~]>").s("upright").gain(.57)',
  'keys: note("<[~ [e3,g3] [e3,g3]] [~ [f3,a3] [f3,a3]] [~ [f3,b3] [f3,b3]] [~ [e3,g3] [e3,g3]]>").s("rhodes").clip(.65).gain(.33)',
];

// A core study in compound time. The melodic pickup and the downbeat
// are one eighth apart. Keep the bass on the beat so either can be heard.
const harbour = { unit: "U13.L04", meter: "6/8", bpm: 66, key: { tonic: "G", mode: "major" } } as const;
const pulse = 'drums: s("bd ~ ~ rim ~ ~,hh*6").gain(.26)';
const anchors = 'bass: note("<g2 e2 d2 g2>").s("upright").gain(.52)';
const key = { tonic: "D", mode: "minor" } as const;
const five = { unit: "R2.L01", meter: "5/4", bpm: 132, key } as const;
const seven = { unit: "R2.L02", meter: "7/8", bpm: 192, key } as const;
const six = { unit: "R2.L03", meter: "6/8", bpm: 76, key } as const;
const chords = 'keys: note("<[d3,f3,a3] [d3,f3,bb3] [c3,e3,g3] [d3,f3,a3]>").s("rhodes").gain(.32)';
const twoChords = 'keys: note("<[d3,f3,a3] [c3,e3,g3]>").s("rhodes").gain(.32)';
const floor = 'bass: note("<d2 bb1 c2 d2>").s("ebass").gain(.5)';
const twoFloor = 'bass: note("<d2 c2>").s("ebass").gain(.5)';

// The sound, number of attacks and backing stay the same between takes.
// Each change is an accent pattern or the location of one stroke.
export const meterStudies: Study[] = [
  {
    ...waltz,
    name: "One step left",
    bars: 2,
    band: [
      'bass: note("<[c2 ~ ~] [f2 ~ ~]>").s("upright").gain(.57)',
      'keys: note("<[~ [e3,g3] [e3,g3]] [~ [f3,a3] [f3,a3]]>").s("rhodes").clip(.65).gain(.33)',
    ],
    part: "lead",
    lines: [
      'mel: note("<[c4 e4 ~] [f4 a4@2]>").s("triangle").gain(.46)',
      'mel: note("<[c4 e4 f4] [~ a4@2]>").s("triangle").gain(.46)',
    ],
    cue: "Trace three beats per bar. Bass on 1, keys on 2 and 3. Mark the third melody note with another finger. Does it land with the keys or with the bass?",
    question: "Which take puts that note on beat three, just before the bass changes?",
    why: "Both melodies climb C E F A. When F moves from the next 1 to the previous 3, the gap moves to the start of bar two.",
    tryIt:
      "Swap F with the rest. Try keeping F on beat three and stretching it into the new bar with a longer release. How does that change the breath?",
  },
  {
    ...harbour,
    name: "Before the bass",
    bars: 2,
    band: [pulse, 'bass: note("<g2 e2>").s("upright").gain(.52)'],
    part: "lead",
    lines: [
      'mel: note("<[b4@3 ~ ~ ~] [g4 ~ b4 e5@3]>").s("triangle").gain(.49)',
      'mel: note("<[b4@3 ~ ~ g4] [~ ~ b4 e5@3]>").s("triangle").gain(.49)',
    ],
    cue: "Sway with two big beats. Say 1-la-li, 2-la-li. Hum the first long note, then the short lower one.",
    quietCue:
      "Sway with two big beats. Count three ticks per beat in your head, 1-la-li, 2-la-li. Trace the first long note, then the short lower one.",
    question: "Which take puts that low note just before the bass changes?",
    why: "In one take the short note starts on the last li. In the other it waits for the bass. The rest trades places with the note.",
    tryIt: "Move the low note back and forth across the bar line. Sing each version before playing it.",
    quietTryIt: "Move the low note back and forth across the bar line. Tap each version before playing it.",
  },
  {
    ...five,
    name: "Five at the door",
    bars: 2,
    band: ['hats: s("hh*5").gain(.3)', twoChords],
    part: "kick",
    lines: ['kick: s("bd ~ bd ~ ~").gain(.66)', 'kick: s("bd ~ ~ bd ~").gain(.66)'],
    cue: "Tap five even quarters with the hats. Start over at each change of chord.",
    question: "Which kick waits three taps for its second stroke, then two for the next bar?",
    why: "The second kick falls on tap four in 3+2. Moving it to tap three gives 2+3. Keep your foot moving at exactly the same rate.",
    tryIt: "Write a pair of bars with 3+2 in the first and 2+3 in the second. Hum D F A across both.",
    quietTryIt:
      "Write a pair of bars with 3+2 in the first and 2+3 in the second. Imagine D F A across both.",
  },
  {
    ...seven,
    name: "Seven steps home",
    bars: 2,
    band: ['hats: s("hh*7").gain(.26)', twoFloor],
    part: "rim",
    lines: ['perc: s("rim ~ ~ rim ~ rim ~").gain(.54)', 'perc: s("rim ~ rim ~ rim ~ ~").gain(.54)'],
    cue: "Tap the seven even ticks. Say “long” whenever a rim stroke has room for three ticks.",
    quietCue: "Tap the seven even ticks. Raise a finger whenever a rim stroke has room for three ticks.",
    question: "Which take puts the long group last?",
    why: "Two short groups lead into a long one. Say “one two, one two, one two three”. The last gap carries you back to the bass.",
    quietWhy:
      "Two short groups lead into a long one. Count “one two, one two, one two three” silently. The last gap carries you back to the bass.",
    tryIt: "Move the long gap to the middle. Put a high note on the start of that new group.",
  },
  {
    ...six,
    name: "Six over two",
    bars: 2,
    band: ['drums: s("bd ~ ~ bd ~ ~,hh*6").gain(.27)', twoFloor],
    part: "rim",
    lines: ['perc: s("rim*6").gain(".65 .2 .2 .65 .2 .2")', 'perc: s("rim*6").gain(".65 .2 .65 .2 .65 .2")'],
    cue: "Rock with the two low kicks in each bar. Clap only the strongest rim strokes.",
    quietCue: "Rock with the two low kicks in each bar. Tap only the strongest rim strokes.",
    question: "Which rim part makes three even claps against those two kicks?",
    why: "All six eighths still sound. The stronger strokes group them in twos while the feet keep two groups of three. Both hands meet at the next bar.",
    tryIt:
      "Let the rim agree with the feet for one bar. In the next, push the accents back into three pairs.",
  },
];

export const meterPuzzles: Rebuild[] = [
  {
    ...waltz,
    name: "Turn at the window",
    recall: "Count three along with the band. Picture where the melody held a note, moved on or left a gap.",
    bars: 4,
    band: waltzBand,
    part: "lead",
    line: 'mel: note("<[c4 e4 g4] [{{}}] [d4 {{}} g4] [{{}}]>").s("triangle").gain(.46)',
    slots: [
      {
        label: "Bar 2",
        choices: ["a4 f4@2", "a4@2 f4", "a4 ~ f4"],
        answer: "a4@2 f4",
        hint: "Tap the two chords after the bass. Does the high note last until the first tap or the second?",
      },
      {
        label: "Bar 3, beat 2",
        choices: ["d4", "e4", "f4"],
        answer: "f4",
        hint: "Compare bar 3 to bar 1. Does the middle note stay on E, go up one, or repeat the low D?",
      },
      {
        label: "Bar 4",
        choices: ["e4 c4 ~", "e4 ~ c4", "e4 c4@2"],
        answer: "e4 c4 ~",
        hint: "Listen to the two light chords after the bass. Does the tune end before the last chord, on it, or after it?",
      },
    ],
    read: "Write three beats inside each pair of square brackets. @2 uses two beats for one note and ~ leaves one beat silent.",
    cue: "Tap 1, 2, 3 with the band. Follow the climb in bar one and compare it with the climb in bar three. Listen again for the last beat of the phrase.",
    why: "The tune reaches the same G by two routes, C E G and D F G. The final C ends as the last chord starts, leaving time to breathe.",
    tryIt:
      "Keep the first two bars and give the second climb a higher peak. Leave one beat free before the repeat.",
  },
  {
    ...harbour,
    name: "A breath before home",
    recall: "Feel two big beats in each bar. Where did the tune wait, and how did it reach the last bar?",
    bars: 4,
    band: [pulse, anchors, 'keys: note("<[b3,d4] [g3,b3] [f#3,c4] [g3,b3]>").s("rhodes").gain(.27)'],
    part: "lead",
    line: 'mel: note("<[g4 a4 b4 d5@3] [b4@3 {{}}] [{{}} a4@3] [{{}}]>").s("triangle").gain(.49)',
    slots: [
      {
        label: "Bar 2, beat 2",
        choices: ["g4 ~ ~", "~ ~ g4", "~ g4 ~"],
        answer: "~ ~ g4",
        hint: "Use the rim for 2. How many small ticks fit before the lead comes back?",
      },
      {
        label: "Bar 3, beat 1",
        choices: ["f#4@2 ~", "~ f#4 ~", "f#4 ~ ~"],
        answer: "f#4@2 ~",
        hint: "Does the note arrive with the bass? Keep humming until you hear the gap.",
        quietHint: "Does the note arrive with the bass? Hold a finger down until you hear the gap.",
      },
      {
        label: "Bar 4",
        choices: ["g4@6", "g4@3 ~ ~ ~", "~ ~ ~ g4@3"],
        answer: "g4@3 ~ ~ ~",
        hint: "Follow one whole bar to the repeat. Which half has space to breathe?",
      },
    ],
    read: "Each bar takes six eighths. A rest (~) uses one and @2 holds a note over two. Keep all six places when you move a note.",
    cue: "Sing the last two notes of bar 2 into the first sound of bar 3. Count through the silence at the end.",
    quietCue:
      "Trace the last two notes of bar 2 into the first sound of bar 3. Count through the silence at the end.",
    why: "The G on the last li leans into F♯ at the start of bar 3. The final G leaves half a bar of silence.",
    tryIt:
      "Keep the opening. Let the last G sound across the whole bar instead. Which version gives a clearer breath before the repeat?",
  },
  {
    ...five,
    name: "A door left open",
    recall:
      "Count five along with the band. Imagine the second bass note in each bar. Which way did it jump?",
    bars: 4,
    band: ['drums: s("bd ~ ~ rim ~,hh*10").gain(.26)', chords],
    part: "bass",
    line: 'bass: note("<[d2 ~ ~ {{}} ~] [bb1 ~ ~ f2 ~] [c2 ~ ~ {{}} ~] [d2 ~ ~ {{}} ~]>").s("ebass").gain(.57)',
    slots: [
      {
        label: "Bar 1",
        choices: ["d2", "f2", "a2"],
        answer: "a2",
        hint: "Hum the lowest and highest notes of the first chord. Which one does the bass reach?",
        quietHint: "Pick out the lowest and highest notes of the first chord. Which one does the bass reach?",
      },
      {
        label: "Bar 3",
        choices: ["g2", "e2", "c2"],
        answer: "g2",
        hint: "Compare the jump from C with the first jump from D.",
      },
      {
        label: "Bar 4",
        choices: ["a2", "f2", "d2"],
        answer: "f2",
        hint: "Hear the return to D. Does the bass repeat, rise a little or jump all the way up?",
      },
    ],
    cue: "Follow the two bass notes in each bar. Sing the one that begins the short group.",
    quietCue: "Follow the two bass notes in each bar. Mark the note that begins the short group.",
    read: "Each bracket holds five quarters. A tilde leaves one silent. The rim marks the start of the short group.",
    why: "Three quarters pass before the second bass note. The smaller jump in the last bar leaves F hanging above D as the loop turns.",
    tryIt:
      "Start a 2+3 answer by moving the second bass note and rim one quarter earlier. Keep all five slots.",
  },
  {
    ...seven,
    name: "The long step",
    recall:
      "Walk through the seven ticks in your head. On which ticks did the vibes land, and how high did they go?",
    bars: 4,
    band: ['drums: s("bd ~ rim ~ bd ~ ~,hh*7").gain(.28)', floor, chords],
    part: "vibes",
    line: 'mel: note("<[d4 ~ f4 ~ {{}} ~ ~] [d4 ~ f4 ~ d4 ~ ~] [e4 ~ {{}} ~ g4 ~ ~] [a4 ~ f4 ~ {{}} ~ ~]>").s("vibes").gain(.58)',
    slots: [
      {
        label: "Bar 1",
        choices: ["f4", "d4", "a4"],
        answer: "a4",
        hint: "Does the opening walk keep climbing, level out or turn back?",
      },
      {
        label: "Bar 3",
        choices: ["e4", "f4", "g4"],
        answer: "g4",
        hint: "Sing the last two strikes in this bar together. Do you change pitch?",
        quietHint: "Compare the last two strikes in this bar. Do you change pitch?",
      },
      {
        label: "Bar 4",
        choices: ["d4", "a4", "f4"],
        answer: "d4",
        hint: "Listen across the loop boundary. Compare the last strike and the very first.",
      },
    ],
    cue: "Sing the first three vibes notes. Keep the pitches in mind as you tap short, short, long.",
    quietCue: "Trace the first three vibes notes. Keep the pitches in mind as you tap short, short, long.",
    read: "Each bracket has seven eighths. The three notes land at the starts of the groups.",
    why: "The first bar climbs through D F A. The last bar reverses the climb, with D sitting at the start of the long group.",
    tryIt: "Slip one soft note into the end of each long group. Listen to the gap before the next downbeat.",
  },
  {
    ...six,
    name: "Hands across the water",
    recall:
      "Count six small ticks. In which bars did the piano divide them into pairs, and in which did you hear groups of three?",
    bars: 4,
    band: ['drums: s("bd ~ ~ rim ~ ~,hh*6").gain(.26)', floor, chords],
    part: "piano",
    line: 'mel: note("<[{{}}] [d5 ~ ~ f5 ~ ~] [{{}}] [{{}}]>").s("piano").gain(.59)',
    slots: [
      {
        label: "Bar 1",
        choices: ["d5 ~ ~ a4 ~ ~", "d5 ~ f5 ~ a4 ~", "d5 f5 ~ a4 ~ ~"],
        answer: "d5 ~ f5 ~ a4 ~",
        hint: "Clap the piano. Does the middle clap land evenly between the others?",
        quietHint: "Tap with the piano. Does the middle tap land evenly between the others?",
      },
      {
        label: "Bar 3",
        choices: ["e5 ~ ~ g5 ~ ~", "e5 ~ g5 ~ c5 ~", "e5 g5 ~ c5 ~ ~"],
        answer: "e5 ~ g5 ~ c5 ~",
        hint: "Compare the shape in time with bar one. Leave the notes themselves aside.",
      },
      {
        label: "Bar 4",
        choices: ["f5 ~ d5 ~ d5 ~", "f5 ~ d5 ~ ~ ~", "f5 ~ ~ d5 ~ ~"],
        answer: "f5 ~ ~ d5 ~ ~",
        hint: "Listen for the rim. Does the last D arrive before it, on it, or twice?",
      },
    ],
    cue: "Rock left and right with the drums. Notice where the piano fits three strikes across those two movements.",
    read: "Six even slots fill the bar. The feet mark two dotted quarters, each lasting three slots.",
    why: "The piano goes from three pairs to two threes in each two-bar phrase. The bass keeps the same slow pulse underneath.",
    tryIt:
      "Reverse which bars move in pairs. End on a long D and listen for your feet and hands coming together.",
  },
];

export const meterWriting: WritingStudy[] = [
  {
    unit: waltz.unit,
    name: "The orchard gate",
    part: "lead",
    ...notes("mel", "triangle", ".gain(.46)", [
      "<[c4 d4 e4] [f4@2 a4] [d4 d4 g4] [e4 c4 ~]>",
      "<[g4 e4 c4] [f4 a4@2] [g4 f4 d4] [c4@2 ~]>",
      "<[e4 g4 c5] [a4 f4@2] [d4 g4 b4] [c5@2 ~]>",
      "<[c5 g4 g4] [a4 c5@2] [b4 g4 d4] [e4 c4 ~]>",
      "<[e4 e4 g4] [f4@2 c5] [b4 b4 g4] [e4 c4 ~]>",
      "<[g4 c5 e5] [c5 a4@2] [g4 b4 d5] [c5@2 ~]>",
    ]),
    detail: "length",
    cue: "Hear C as home. Find it on the keys, then listen for the first note. Count 1, 2, 3 with the bass on 1. Match the four bars, including the space before the repeat.",
    hint: "Each pair of brackets holds three beats. Try [c4@2 ~] for a long home note and a breath. Compare bars 1 and 3. Does a note repeat or do all three move?",
    reply:
      "Keep the rhythm of the first bar. Write a new climb in bar three and land on C in bar four. Where did you leave room to breathe?",
  },
  {
    unit: harbour.unit,
    name: "Across the harbour",
    part: "lead",
    ...notes("mel", "triangle", ".gain(.49)", [
      "<[b4@3 a4 g4 ~] [e4@3 ~ ~ g4] [a4@2 d5 c5@3] [b4 g4@2 ~ ~ ~]>",
      "<[g4 d5@2 b4@3] [g4@2 e4 ~ b4 ~] [a4@3 ~ ~ f#4] [g4@3 ~ ~ ~]>",
      "<[d5@2 g4 ~ ~ b4] [e5@3 b4@2 ~] [a4 d5 a4 f#4@3] [g4@2 ~ ~ ~ ~]>",
      "<[g4@3 b4@2 ~] [e5@2 b4 ~ ~ g4] [f#4 a4@2 c5@3] [b4@2 g4@3 ~]>",
      "<[d5@3 b4 ~ a4] [g4@3 ~ e4@2] [f#4 a4@2 d5@2 ~] [b4 g4@2 ~ ~ ~]>",
      "<[b4 g4@2 d4@2 ~] [e4@3 g4 b4@2] [c5@2 d5 a4@2 f#4] [g4@3 ~ ~ ~]>",
    ]),
    detail: "length",
    cue: "Sway twice per bar. Count three ticks per sway, 1-la-li, 2-la-li. Sing one bar into the next and listen for a note on the last li. Match both the attacks and the lengths.",
    quietCue:
      "Sway twice per bar. Count three ticks per sway, 1-la-li, 2-la-li. Listen for a note on the final tick, just before the next bar. Match both the attacks and the lengths.",
    hint: "Use six places per bar. Count 1-la-li, 2-la-li. Try [~ ~ ~ ~ ~ g4] for a note just before the next downbeat, or g4@3 to fill a big beat.",
    reply:
      "Keep the final G. Swap a one-tick note with an empty tick in the next or previous bar. They can be several ticks apart. How does the bass sound at the turn?",
  },
  {
    unit: five.unit,
    name: "A different way in",
    part: "bass",
    ...notes("bass", "ebass", ".gain(.57)", [
      "<[d2 ~ ~ f2 ~] [bb1 ~ ~ d2 ~] [c2 ~ ~ g2 ~] [d2 ~ ~ a1 ~]>",
      "<[d2 ~ ~ a1 ~] [bb1 ~ ~ f2 ~] [c2 ~ ~ e2 ~] [d2 ~ ~ f2 ~]>",
      "<[d2 ~ ~ a2 ~] [bb1 ~ ~ d2 ~] [c2 ~ ~ g1 ~] [d2 ~ ~ d2 ~]>",
      "<[d2 ~ ~ d2 ~] [bb1 ~ ~ f2 ~] [c2 ~ ~ g1 ~] [d2 ~ ~ a2 ~]>",
      "<[d2 ~ ~ f2 ~] [bb1 ~ ~ bb1 ~] [c2 ~ ~ e2 ~] [d2 ~ ~ a2 ~]>",
      "<[d2 ~ ~ a2 ~] [bb1 ~ ~ f1 ~] [c2 ~ ~ c2 ~] [d2 ~ ~ a1 ~]>",
    ]),
    cue: "Tap the 3+2 bass rhythm first. The opening bass note returns in bar four. Sing each pair. Does the second note rise, fall or stay on the same pitch?",
    quietCue:
      "Tap the 3+2 bass rhythm first. The opening bass note returns in bar four. Trace each pair. Does the second note rise, fall or stay on the same pitch?",
    hint: "Write one bracket per bar with five slots inside. The first D is d2. B♭ below it is bb1.",
    reply: "Keep the first note of each bar. Move the others to make an answering line with a 2+3 feel.",
  },
  {
    unit: seven.unit,
    name: "Turn at the corner",
    part: "vibes",
    ...notes("mel", "vibes", ".gain(.58)", [
      "<[a4 ~ f4 ~ d4 ~ ~] [f4 ~ d4 ~ f4 ~ ~] [g4 ~ e4 ~ c4 ~ ~] [d4 ~ f4 ~ d4 ~ ~]>",
      "<[d4 ~ f4 ~ d4 ~ ~] [d4 ~ f4 ~ bb4 ~ ~] [g4 ~ e4 ~ g4 ~ ~] [f4 ~ a4 ~ d4 ~ ~]>",
      "<[f4 ~ a4 ~ f4 ~ ~] [f4 ~ d4 ~ bb3 ~ ~] [e4 ~ g4 ~ e4 ~ ~] [d4 ~ a4 ~ d4 ~ ~]>",
      "<[a4 ~ a4 ~ f4 ~ ~] [f4 ~ f4 ~ d4 ~ ~] [e4 ~ e4 ~ c4 ~ ~] [d4 ~ f4 ~ d4 ~ ~]>",
      "<[f4 ~ d4 ~ a3 ~ ~] [bb3 ~ d4 ~ f4 ~ ~] [g4 ~ c5 ~ g4 ~ ~] [a4 ~ f4 ~ d4 ~ ~]>",
      "<[d4 ~ a4 ~ f4 ~ ~] [d4 ~ bb4 ~ f4 ~ ~] [e4 ~ c5 ~ g4 ~ ~] [f4 ~ d4 ~ d4 ~ ~]>",
    ]),
    cue: "Foot on the bass, fingers on the three vibes strikes. Find the shape of each little tune before typing.",
    hint: "Write seven slots in each bar. Sing the three pitches on the starts of the 2+2+3 groups. The last note of the piece is d4.",
    quietHint:
      "Write seven slots in each bar. Mark the height of each pitch that starts a group in 2+2+3. The last note of the piece is d4.",
    reply:
      "Give the long group a new ending. Keep the first two groups recognisable and listen across the join.",
  },
  {
    unit: six.unit,
    name: "The hands come home",
    part: "piano",
    ...notes("mel", "piano", ".gain(.59)", [
      "<[d5 ~ ~ f5 ~ ~] [f5 ~ d5 ~ bb4 ~] [g4 ~ ~ e5 ~ ~] [a4 ~ f4 ~ d4 ~]>",
      "<[a4 ~ f4 ~ d4 ~] [d4 ~ ~ f4 ~ ~] [g4 ~ e4 ~ c4 ~] [f4 ~ ~ d4 ~ ~]>",
      "<[f4 ~ ~ a4 ~ ~] [bb4 ~ f4 ~ d4 ~] [e4 ~ g4 ~ e4 ~] [f4 ~ ~ d4 ~ ~]>",
      "<[d4 ~ f4 ~ a4 ~] [bb4 ~ ~ f4 ~ ~] [e4 ~ ~ g4 ~ ~] [a4 ~ f4 ~ d4 ~]>",
      "<[a4 ~ ~ d5 ~ ~] [bb4 ~ ~ d5 ~ ~] [c5 ~ g4 ~ e4 ~] [f4 ~ a4 ~ d5 ~]>",
      "<[f4 ~ a4 ~ f4 ~] [d4 ~ f4 ~ d4 ~] [c4 ~ ~ e4 ~ ~] [a4 ~ ~ d4 ~ ~]>",
    ]),
    cue: "Hold two big beats in every bar. Decide where the piano plays three evenly spaced notes, then add pitch.",
    hint: "Each bracket needs six eighths. Try one pitch throughout. Switch between two groups of three and three groups of two.",
    reply:
      "Keep the last D. Change which bars pull against the drums, then play both phrases without stopping.",
  },
];
