// Track one changing voice through increasingly dense mixes. The A/B example,
// gap task and six full writing takes have different music. No answer from
// these practice clips comes from the lesson checks or from a personal file.
import type { Rebuild } from "./rebuild/types.ts";
import type { Study } from "./studies.ts";
import { notes } from "./write/lines.ts";
import type { WritingStudy } from "./write/types.ts";

const third = { unit: "U05.L02", bars: 2, bpm: 86, part: "piano" } as const;
const seventh = { unit: "U12.L02", bars: 4, bpm: 100, part: "electric piano" } as const;
const returnHome = { unit: "U16.L03", bars: 4, bpm: 88, part: "guitar" } as const;
const major = (tonic: string) => ({ tonic, mode: "major" as const });
const brush = 'drums: s("bd ~ rim ~, hh*8").gain(.19)';

export const insideComparisons: Study[] = [
  {
    ...third,
    key: major("G"),
    name: "Between two still notes",
    band: ['bass: note("g2 ~ d3 ~").s("upright").gain(.47)'],
    lines: [
      'keys: note("<[g3,b3,d4] [g3,b3,d4]>").s("piano").gain(.6)',
      'keys: note("<[g3,b3,d4] [g3,bb3,d4]>").s("piano").gain(.6)',
    ],
    cue: "Follow the middle piano note from the first chord into the second. Keep an imaginary finger on the two outside notes.",
    question: "In which take does the second chord turn minor?",
    why: "G and D stay still. B moves down one half step to B♭. That one change turns G major into G minor, even over the same bass.",
    tryIt: "Swap the two piano chords. Which direction does the middle note move now?",
  },
  {
    ...seventh,
    key: major("C"),
    name: "A seventh below the tune",
    band: [
      'bass: note("<c2 c2 f2 f2>").s("fingerbass").gain(.56)',
      'mel: note("<[g4 ~ c5 ~] [g4 ~ c5 ~] [a4 ~ c5 ~] [g4 a4 c5 ~]>").s("marimba").gain(.39)',
      brush,
    ],
    lines: [
      'keys: note("<[b3,e4] [b3,e4] [a3,e4] [a3,c4]>").s("rhodes").gain(.64)',
      'keys: note("<[b3,e4] [bb3,e4] [a3,e4] [a3,c4]>").s("rhodes").gain(.64)',
    ],
    cue: "Let the high wooden taps pass. In the electric piano, follow the lower note of each pair. Listen across the first three bars.",
    question: "Which take walks down in two half steps as the bass heads to F?",
    why: "B, B♭, A is a pair of half steps. B♭ makes the second chord C7. That note leads down to A, the third of F. The piano keeps E above it.",
    tryIt:
      "Keep both piano notes in bar two. Try F under them a bar early. Does B♭ still sound ready to move?",
  },
  {
    ...returnHome,
    key: major("G"),
    name: "Same bass, different road",
    band: [
      'bass: note("<g1 c2 c2 g1>").s("upright").gain(.6)',
      'mel: note("<[d5 b4 ~ g4] [g4 ~ d5 c5] [g4 ~ d5 c5] [b4 a4 g4@2]>").s("vibes").gain(.34)',
      brush,
    ],
    lines: [
      'chords: note("<[b3,d4] [c4,e4] [c4,e4] [b3,d4]>").s("cleangtr").gain(.69)',
      'chords: note("<[b3,d4] [c4,e4] [c4,eb4] [b3,d4]>").s("cleangtr").gain(.69)',
    ],
    cue: "The bass and tune repeat in bars two and three. Listen between them for the shorter sound of two guitar strings.",
    question: "Which guitar brings the minor iv into the return home?",
    why: "Over C, the high guitar note falls from E to E♭ while the lower string stays on C. E♭ falls again to D when the bass reaches G. Hear how the two half steps pull the phrase home.",
    tryIt:
      "Keep the guitar. Drop the high tune for bar three, then bring it back for the return. What comes into focus?",
  },
];

export const insidePuzzles: Rebuild[] = [
  {
    ...third,
    name: "Find the third",
    recall:
      "Imagine the two outside piano notes over the bass. Did the middle note rise, fall or stay still? Rebuild both chords from memory.",
    key: major("F"),
    band: ['bass: note("f2 ~ c3 ~").s("fingerbass").gain(.52)', brush],
    line: 'keys: note("<[f3,{{}},c4] [f3,{{}},c4]>").s("piano").gain(.6)',
    slots: [
      {
        label: "Bar 1",
        choices: ["a3", "ab3"],
        answer: "ab3",
        hint: "Start on F, then listen up to the middle note. Which of the two gaps is smaller?",
      },
      {
        label: "Bar 2",
        choices: ["ab3", "a3"],
        answer: "a3",
        hint: "Imagine holding the middle pitch while the band starts again. Does it fit the second bar?",
      },
    ],
    read: "Commas sound the three notes together. Try a3 and ab3 (A flat) between the same F and C.",
    cue: "Find the two outside piano notes first. Trace the middle note with your hand. Does it move up, down or stay still?",
    why: "The middle note rises from A♭ to A. F minor becomes F major. You can trace the whole change with one finger.",
    tryIt:
      "Repeat one chord, then surprise the listener on the fourth bar. Keep the two outside notes steady.",
  },
  {
    ...seventh,
    name: "Under a held third",
    recall:
      "Trace the lower piano line as the bass moves. Can you remember what happened to the higher note at the same time?",
    key: major("G"),
    band: [
      'bass: note("<d2 d2 g2 g2>").s("upright").gain(.58)',
      'mel: note("<[a4 ~ d5 ~] [a4 ~ d5 ~] [d5 g4 a4 ~] [d5 ~ g4 ~]>").s("vibes").gain(.36)',
      brush,
    ],
    line: 'keys: note("<[{{}},f#4] [{{}},f#4] [b3,{{}}] [b3,d4]>").s("rhodes").gain(.67)',
    slots: [
      {
        label: "Bar 1, lower",
        choices: ["c4", "c#4"],
        answer: "c#4",
        hint: "Listen just under the D above the bass. Is the gap a half step or a whole step?",
      },
      {
        label: "Bar 2, lower",
        choices: ["c4", "c#4"],
        answer: "c4",
        hint: "Follow that lower note on the way to B. Does it move as soon as the second bar starts?",
      },
      {
        label: "Bar 3, higher",
        choices: ["f#4", "f4"],
        answer: "f#4",
        hint: "Follow the upper piano note from the first chord. Does that pitch move when the bass lands on G?",
      },
    ],
    read: "Each bracket plays two keys together. The bass supplies the root. # raises a note by a half step.",
    cue: "Hear both piano notes before choosing either. Follow the lower one until the bass moves, then return to the higher one.",
    why: "The lower line steps down from C♯ to C to B. Over D the two sevenths give Dmaj7 then D7. F♯ stays and becomes the major seventh over G.",
    tryIt:
      "Put the lower line an octave higher. Can you still hear D7 pull toward G when its seventh is on top?",
  },
  {
    ...returnHome,
    name: "A turn before home",
    recall:
      "Remember the guitar in bar three. Which way did each string move before the last chord? Try both pairs over the bass.",
    key: major("F"),
    band: [
      'bass: note("<bb1 bb1 c2 f2>").s("fingerbass").gain(.58)',
      'mel: note("<[f5@2 c5 bb4] [f5@2 c5 bb4] [c5 g4 c5 ~] [a4 c5 f4@2]>").s("marimba").gain(.35)',
      brush,
    ],
    line: 'chords: note("<[{{}},f4] [{{}},f4] [[{{}},a3] [e3,{{}}]] [f3,a3]>").s("cleangtr").gain(.71)',
    slots: [
      {
        label: "Bar 1",
        choices: ["db4", "d4"],
        answer: "d4",
        hint: "Find the B♭ in the bass. Try a major third and a minor third above B♭ in the guitar’s octave.",
      },
      {
        label: "Bar 2",
        choices: ["d4", "db4"],
        answer: "db4",
        hint: "Keep listening to the lower guitar string under F. Did both strings stay put?",
      },
      {
        label: "Bar 3, beat 1",
        choices: ["e3", "f3"],
        answer: "f3",
        hint: "The guitar moves lower. Trace the next two changes into the final F. Does this note come back?",
      },
      {
        label: "Bar 3, beat 3",
        choices: ["bb3", "a3"],
        answer: "bb3",
        hint: "Play the upper string of the last chord in your head. Does it arrive early or step down into that last chord?",
      },
    ],
    read: "A comma pairs the two strings. In bar three, a space separates two pairs. Each lasts two beats.",
    cue: "Find the bass first. When does it move? Next follow the guitar. Listen for a change that happens while the bass holds still.",
    why: "D slips to D♭ over B♭. Over C the guitar plays F and A, then E and B♭. The strings pull apart before moving back together on F and A.",
    tryIt:
      "Keep the guitar. Change the bass in bar three from C to F for two beats, then back to C. Which return to F feels stronger?",
  },
];

export const insideWriting: WritingStudy[] = [
  {
    unit: third.unit,
    part: third.part,
    name: "Two shapes on F",
    ...notes("keys", "piano", ".gain(.6)", [
      "<[f3,a3,c4] [f3,ab3,c4]>",
      "<[a3,c4,f4] [ab3,c4,f4]>",
      "<[ab3,c4,f4] [a3,c4,f4]>",
      "<[c4,f4,a4] [c4,f4,ab4]>",
      "<[f3,c4,ab4] [f3,c4,a4]>",
      "<[a3,f4,c5] [ab3,f4,c5]>",
    ]),
    cue: "Work out the piano, one note at a time. Check the lowest and highest notes over the bass. Which of the three voices changes?",
    hint: "Two piano notes are F and C. Find the octave of each one. The third of the chord can sit at the bottom of the piano part.",
    reply:
      "Keep the two common notes steady. Let the moving one change halfway through a bar. Where do you want the listener to notice it?",
  },
  {
    unit: seventh.unit,
    part: seventh.part,
    name: "Two keys between the lines",
    ...notes("keys", "rhodes", ".gain(.67)", [
      "<[c4,f#4] [c#4,f#4] [b3,f#4] [b3,d4]>",
      "<[f#3,c#4] [f#3,c4] [f#3,b3] [d3,b3]>",
      "<[f#3,c4] [f#3,c#4] [f#3,b3] [f#3,b3]>",
      "<[f#3,c#4] [f#3,c4] [g3,b3] [f#3,b3]>",
      "<[c#3,f#3] [c3,f#3] [d3,g3] [g3,b3]>",
      "<[c3,f#4] [c#3,f#4] [d3,f#4] [d3,b3]>",
    ]),
    cue: "Listen for two long electric piano notes under the high taps. Follow one through all four bars. Add the second without changing the first.",
    hint: "Try F♯ as the steady note in bars one and two. Is it above or below the changing voice? Check the octave before moving on.",
    reply:
      "Change one note in bar two to give a stronger or gentler push toward G. Try both versions over the bass and explain the difference.",
  },
  {
    unit: returnHome.unit,
    part: returnHome.part,
    name: "Two strings at the turn",
    ...notes("chords", "cleangtr", ".gain(.71)", [
      "<[f3,d4] [f3,db4] [[f3,a3] [e3,bb3]] [f3,a3]>",
      "<[db4,f4] [d4,f4] [[a3,c4] [bb3,e4]] [a3,f4]>",
      "<[bb3,d4] [bb3,db4] [[a3,f4] [bb3,e4]] [a3,c4]>",
      "<[f3,db4] [f3,d4] [[g3,d4] [bb3,e4]] [a3,f4]>",
      "<[d4,f4] [db4,f4] [[c4,f4] [bb3,e4]] [a3,c4]>",
      "<[bb3,db4] [bb3,d4] [[g3,bb3] [e3,bb3]] [f3,a3]>",
    ]),
    cue: "Listen through the marimba for the guitar’s two strings. Mark each strike first, then write the two pitches at each one. What changes while the bass stays?",
    hint: "Each pair shares an attack. Bar three has two pairs. Try the changing note above the steady one, then below it. Which order matches the guitar?",
    reply:
      "Keep the bass and choose your own route into F. Delay one guitar note, then let it move at the last possible moment. Explain the effect.",
  },
];
