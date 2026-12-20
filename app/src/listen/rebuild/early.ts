import type { Rebuild } from "./types.ts";

export const early: Rebuild[] = [
  {
    unit: "U01",
    read: "Each pair of slots lasts one beat. ~ is a rest and hh plays a closed hi-hat.",
    name: "The missing tick",
    recall: "Tap the little ticks between the beats. Where did the hi-hat leave a gap? Try it over the band.",
    bpm: 108,
    bars: 2,
    key: { tonic: "D", mode: "minor" },
    band: [
      'kick: s("bd*4").bank("RolandTR909").decay(.25).sustain(0).gain(.45)',
      'snare: s("~ cp ~ cp").bank("RolandTR909").gain(.3)',
      'keys: note("<[d4,f4,a4] [c4,e4,g4]>").s("rhodes").gain(.37).room(.2)',
    ],
    part: "hi-hat",
    line: 'hats: s("~ {{}} ~ {{}} ~ {{}} ~ hh").bank("RolandTR909").gain(.82)',
    slots: [
      {
        label: "And of 1",
        choices: ["~", "hh"],
        answer: "hh",
        hint: "Tap the first kick. Is there a short, high tick before the first clap?",
      },
      {
        label: "And of 2",
        choices: ["~", "hh"],
        answer: "~",
        hint: "Listen between the first clap and the next low thump. Ignore the tail of the clap.",
      },
      {
        label: "And of 3",
        choices: ["~", "hh"],
        answer: "hh",
        hint: "Count the little ticks around the second clap. Is there one on each side?",
      },
    ],
    cue: "Tap four kicks and say “and” between taps. Put a hat on each “and” where you hear a tick.",
    quietCue: "Tap four kicks and think “and” between taps. Put a hat on each “and” where you hear a tick.",
    why: "The hats play after beats 1, 3 and 4. The ~ after beat 2 holds the space open while the kick keeps time.",
    tryIt: "Swap the second and third pairs of slots. Where does the long gap land now?",
  },
  {
    unit: "U02",
    read: "In note(), the digit tells you the octave. D5 is an octave above D4. Each group in < > lasts one bar here.",
    name: "High D, low D",
    recall:
      "Imagine the two Ds on the vibes. Point up for the high one and down for the low one. Which one led into bar two?",
    bpm: 88,
    bars: 2,
    key: { tonic: "D", mode: "major" },
    band: [
      'drums: s("bd ~ sd [~ bd], hh*8").gain(.14)',
      'bass: note("<[b1 ~ f#2 a1] [g1 ~ d2 a1]>").s("ebass").gain(.39)',
      'keys: note("<[a3,d4,f#4] [b3,d4,f#4]>").struct("x@3 ~").s("rhodes").attack(.11).gain(.12)',
    ],
    part: "vibes",
    line: 'mel: note("<[d4 ~ {{}} a4] [{{}} ~ f#4 {{}}]>").s("vibes").gain(.82)',
    slots: [
      {
        label: "Bar 1, beat 3",
        choices: ["d4", "d5"],
        answer: "d5",
        hint: "Hold the opening D through the rest. Does the next D match your voice or jump up?",
        quietHint:
          "Keep the opening D in mind through the rest. Does the next D match that pitch or jump up?",
      },
      {
        label: "Bar 2, beat 1",
        choices: ["d4", "d5"],
        answer: "d4",
        hint: "Follow the A just before the bass changes. Does the next note go up or down from A?",
      },
      {
        label: "Bar 2, beat 4",
        choices: ["d4", "d5"],
        answer: "d5",
        hint: "Hum the F♯ on beat 3. Listen for the direction of the last jump.",
        quietHint: "Listen for F♯ on beat 3. Listen for the direction of the last jump.",
      },
    ],
    cue: "Trace the tune with your hand. Each missing note is D, either the opening pitch or an octave above it.",
    why: "The two bars start on D4 and reach D5 at different times. The letter stays D. Raising the octave number by one doubles the frequency.",
    tryIt:
      "Move the last d5 down to d4. Play it into the first bar and count how many low Ds meet at the seam.",
  },
  {
    unit: "U03",
    read: "n() counts up the G major scale from 0. Here 4 is D, 5 is E, 6 is F♯ and 7 is the next G.",
    name: "Two quick notes",
    recall:
      "Tap the two short guitar notes before the next bar. Trace the way they reached the first note of bar two.",
    bpm: 82,
    bars: 2,
    key: { tonic: "G", mode: "major" },
    band: [
      'drums: s("bd ~ ~ sd ~ ~ bd ~, ~ hh ~ hh").gain(.12)',
      'bass: note("<[d2 ~ a1 ~] [g1 ~ d2 g2]>").s("ebass").gain(.35)',
      'chords: chord("<D7 G>").anchor("g4").mode("below").voicing().struct("x@3 ~").s("rhodes").attack(.11).gain(.12).room(.2)',
    ],
    part: "guitar",
    line: 'mel: n("<[1 ~ 4 5 4 ~ {{}} {{}}] [{{}} ~ 2 4]>").scale("G3:major").s("cleangtr").gain(.83)',
    slots: [
      {
        label: "Bar 1, beat 4",
        choices: ["4", "5"],
        answer: "5",
        hint: "Compare this note with the D on beat 3. Does the guitar repeat D after the gap?",
      },
      {
        label: "And of 4",
        choices: ["4", "5", "6"],
        answer: "6",
        hint: "Sing the two quick notes together. Does the second step up, step down or stay put?",
        quietHint: "Tap the two quick notes as a pair. Does the second step up, step down or stay put?",
      },
      {
        label: "Bar 2, beat 1",
        choices: ["4", "7"],
        answer: "7",
        hint: "As the bass changes, does the tune rise by a tiny step or turn back down to D?",
      },
    ],
    cue: "Slow down the guitar. Sing the two quick notes after the gap and the long note they lead to.",
    quietCue:
      "Slow down the guitar. Tap the two quick notes after the gap and hold a finger down for the long note they lead to.",
    why: "In G major, 5 6 7 gives E F♯ G. E to F♯ takes a whole step. F♯ sits just a half step below home.",
    tryIt: "Swap 6 and 7. Hold the new landing note over the G chord and sing where you expect it to go.",
    quietTryIt:
      "Swap 6 and 7. Hold the new landing note over the G chord and point where you expect it to go.",
  },
  {
    unit: "U04",
    read: "Read each group from left to right, one beat per slot. The ~ gives you a whole beat to sing the note you just heard.",
    quietRead:
      "Read each group from left to right, one beat per slot. The ~ gives you a whole beat to imagine the note you just heard.",
    name: "Echo on the vibes",
    recall: "Picture the two leaps on the vibes. Start one from G and the other from A. Where did each land?",
    bpm: 99,
    bars: 2,
    key: { tonic: "G", mode: "major" },
    band: [
      'drums: s("bd ~ ~ bd ~ ~ bd ~, ~ sd ~ sd, hh*8").bank("RolandTR808").decay(.24).sustain(0).gain(.26)',
      'bass: note("<[g1 ~ d2 b1] [a1 ~ e2 c2]>").s("fingerbass").gain(.73)',
      'keys: note("<[b3,d4] [c4,e4]>").struct("~ x ~ x").s("rhodes").gain(.34)',
    ],
    part: "vibes",
    line: 'mel: note("<[g4 {{}} ~ b4] [a4 {{}} ~ c5]>").s("vibes").gain(.86)',
    slots: [
      {
        label: "Above G",
        choices: ["c5", "d5"],
        answer: "d5",
        hint: "Sing G up to the second note. Compare it with the lower bass leap on beats 1 and 3.",
        quietHint: "Trace G up to the second note. Compare it with the lower bass leap on beats 1 and 3.",
      },
      {
        label: "Above A",
        choices: ["d5", "e5"],
        answer: "d5",
        hint: "Keep humming the top note from bar one. Does the second leap arrive at that pitch or above it?",
        quietHint:
          "Keep the top note from bar one in mind. Does the second leap arrive at that pitch or above it?",
      },
    ],
    cue: "Sing the first two notes of each bar. Does the top note move when the starting note rises?",
    quietCue: "Trace the first two notes of each bar. Does the top note move when the starting note rises?",
    why: "Both leaps land on D5. G to D spans seven semitones, a perfect fifth. A to D spans five, a perfect fourth.",
    tryIt: "Move the second d5 up to e5. Sing the two jumps again and check their size on the piano roll.",
    quietTryIt:
      "Move the second d5 up to e5. Trace the two jumps again and check their size on the piano roll.",
  },
  {
    unit: "U05",
    read: "Commas sound the notes together. Keep D and A in your ear while you try F and F♯ between them.",
    name: "The middle voice",
    recall:
      "Keep the outside piano notes in mind. Which way did the note between them move when the chord changed?",
    bpm: 80,
    bars: 2,
    key: { tonic: "D", mode: "minor" },
    band: [
      'drums: s("bd ~ sd ~, rd ~ rd [rd rd]").bank("jazzkit").gain(.36)',
      'bass: note("<[d2 ~ a1 ~] [d2 ~ a1 d2]>").s("upright").gain(.73)',
    ],
    part: "piano",
    line: 'chords: note("<[d4,{{}},a4] [d4,{{}},a4]>").struct("x@2 ~ x").s("piano").gain(.57).room(.18)',
    slots: [
      {
        label: "Bar 1, third",
        choices: ["f4", "f#4"],
        answer: "f4",
        hint: "Sing the note between D and A. Is it lower or higher than the middle voice in bar two?",
        quietHint:
          "Pick out the note between D and A. Is it lower or higher than the middle voice in bar two?",
      },
      {
        label: "Bar 2, third",
        choices: ["f4", "f#4"],
        answer: "f#4",
        hint: "Follow the last short piano chord into bar two. Which way does the middle voice move?",
      },
    ],
    cue: "Listen past the bass. The piano repeats two notes and moves one by a semitone. Sing that moving note.",
    quietCue:
      "Listen past the bass. The piano repeats two notes and moves one by a semitone. Point in the direction that note moves.",
    why: "D F A is minor. Raising F to F♯ makes D major. The commas put all three notes at the same instant, so one small edit changes the whole chord.",
    tryIt: "Reverse the two middle notes. How does it feel to arrive on the minor chord instead?",
  },
  {
    unit: "U06",
    read: "Each chord name in < > lasts one bar. The m means minor. voicing() chooses which octaves the pianist plays.",
    name: "The long way to G",
    recall:
      "Imagine the tune over the bass. What chord came after G? Where did the last chord take the tune?",
    bpm: 91,
    bars: 4,
    key: { tonic: "G", mode: "major" },
    band: [
      'drums: s("bd ~ sd ~, <[hh*8]!3 [hh!7 oh]>").gain(.25)',
      'bass: note("<[g2 ~ d2 ~] ~ [d2 ~ a1 ~] ~>").s("ebass").gain(.56)',
      'mel: note("<[b4 ~ a4 g4] [e4 ~ g4 ~] [a4 ~ d5 f#4] g4>").s("vibes").gain(.68)',
    ],
    part: "piano",
    line: 'chords: chord("<G {{}} D {{}}>").anchor("g4").mode("below").voicing().s("piano").gain(.49).room(.18)',
    slots: [
      {
        label: "Bar 2",
        choices: ["Am", "C"],
        answer: "C",
        hint: "Hold E from the tune. Is the chord around it major, like the opening G, or minor?",
      },
      {
        label: "Bar 4",
        choices: ["Em", "G"],
        answer: "Em",
        hint: "Hum the final G through the restart. Does the piano hold the same chord when bar one returns?",
        quietHint:
          "Keep the final G in mind through the restart. Does the piano hold the same chord when bar one returns?",
      },
    ],
    cue: "Listen to the piano when the bass drops out in bars two and four. Does the last chord feel like home?",
    why: "In G major, D often leads back to G. Going to E minor instead gives a deceptive cadence. The tune reaches G, but that G is the third of E minor.",
    tryIt: "Replace Em with G. Keep the tune intact and listen to how the last bar connects to the first.",
  },
  {
    unit: "U07",
    read: "In F major, 0 through 5 give you F, G, A, B♭, C and D. Try singing the first three numbers down to 0.",
    quietRead:
      "In F major, 0 through 5 give you F, G, A, B♭, C and D. Trace the first three numbers down to 0.",
    name: "Answer in three notes",
    recall:
      "Tap the rhythm of the first bar, then trace the piano’s answer with a finger. Where did it leave room to breathe?",
    bpm: 103,
    bars: 2,
    key: { tonic: "F", mode: "major" },
    band: [
      'drums: s("bd ~ ~ bd ~ bd ~ ~, ~ sd ~ sd, hh*8").bank("LinnDrum").gain(.3)',
      'bass: note("<[f2 ~ c2 f2] [g2 ~ d2 g2]>").s("fingerbass").gain(.74)',
      'keys: note("<[a3,c4,e4] [bb3,d4,f4]>").struct("~ x ~ [~ x]").s("rhodes").gain(.36)',
    ],
    part: "piano",
    line: 'mel: n("<[4 2 ~ 0] [{{}} {{}} ~ {{}}]>").scale("F4:major").s("piano").gain(.79)',
    slots: [
      {
        label: "Reply, beat 1",
        choices: ["3", "4", "5"],
        answer: "5",
        hint: "Compare the highest note in each bar. Does the reply start above, below or on the same note?",
      },
      {
        label: "Reply, beat 2",
        choices: ["2", "3", "4"],
        answer: "3",
        hint: "Echo the first two notes of the reply. Count the scale steps you sing on the way down.",
        quietHint: "Trace the first two notes of the reply. Count the scale steps on the way down.",
      },
      {
        label: "Reply, beat 4",
        choices: ["0", "1", "2"],
        answer: "1",
        hint: "Listen after the gap. Does the last piano note share its name with the bass note underneath?",
      },
    ],
    cue: "Sing the falling call, leaving beat 3 empty. Match each note of the answer to its partner in the call.",
    quietCue:
      "Trace the falling call, leaving beat 3 empty. Match each note of the answer to its partner in the call.",
    why: "4 2 ~ 0 becomes 5 3 ~ 1. Adding one to every pitch moves the line up a scale step, including A to B♭. The rest holds its place.",
    tryIt:
      "Move only the last note of the answer to 0. Sing how the new ending leads back into the opening C.",
    quietTryIt: "Move only the last note of the answer to 0. Follow the new ending back into the opening C.",
  },
  {
    unit: "U08",
    read: "A # raises a pitch by one semitone. Compare the last bass note in each bar with the note that follows it.",
    name: "Just below the root",
    recall: "Hear each bass landing in your head, then work back one note. How did the bass reach D and A?",
    bpm: 96,
    bars: 4,
    key: { tonic: "A", mode: "dorian" },
    band: [
      'drums: s("bd ~ sd [~ bd], ~ hh ~ hh").gain(.27)',
      'keys: chord("<Am7 D7>").anchor("g4").mode("below").voicing().struct("x x ~ ~").s("rhodes").gain(.35)',
      'mel: note("<[e4 g4 ~ ~] [f#4 a4 ~ ~]>").s("cleangtr").gain(.53)',
    ],
    part: "bass",
    line: 'bass: note("<[a1 ~ e2 {{}}] [d2 ~ a1 {{}}]>").s("fingerbass").gain(.87)',
    slots: [
      {
        label: "Into D",
        choices: ["c2", "c#2"],
        answer: "c#2",
        hint: "Sing the low note on beat 4 into D on the next downbeat. Is the rise a whole step or a half step?",
        quietHint:
          "Trace the low note on beat 4 into D on the next downbeat. Is the rise a whole step or a half step?",
      },
      {
        label: "Into A",
        choices: ["g1", "g#1"],
        answer: "g1",
        hint: "Listen across bars 2 and 3. Compare the rise back to A with the rise into D. Which sounds wider?",
      },
    ],
    cue: "This two-bar bass line plays twice. Follow the last note of each bar into the next root.",
    why: "C♯ lies one semitone below D. G sits two semitones below A. The sharper pull in the first bar comes from borrowing C♯ from outside A Dorian.",
    tryIt: "Change g1 to g#1. Loop the bass alone and sing the two half-step approaches.",
    quietTryIt: "Change g1 to g#1. Loop the bass alone and mark both half-step approaches.",
  },
  {
    unit: "U09",
    read: "Each item in < > takes a whole bar. A lone ~ rests for that bar. Four slots in brackets split it into beats.",
    name: "Leave a bar for the band",
    recall:
      "Imagine the first guitar phrase returning. Which bar was silent, and which one gave you a new ending?",
    bpm: 112,
    bars: 4,
    key: { tonic: "A", mode: "minor" },
    band: [
      'drums: s("bd ~ sd ~ bd bd sd ~, <[hh*8]!3 [hh!6 oh hh]>").bank("LinnDrum").gain(.3)',
      'bass: note("<a1 f1 c2 g1>").struct("x@3 ~ x ~ x ~").s("ebass").gain(.72)',
      'chords: chord("<Am F C G>").anchor("g4").mode("below").voicing().struct("x@3 ~ ~ x@2 ~").s("rhodes").gain(.36).room(.2)',
    ],
    part: "guitar",
    line: 'mel: n("<[4 ~ 2 0] {{}} {{}} {{}}>").scale("A4:minor").s("cleangtr").gain(.85)',
    slots: [
      {
        label: "Bar 2",
        choices: ["[4 ~ 2 0]", "~"],
        answer: "~",
        hint: "After the first bass change, listen above the keys. Do you hear a fresh guitar attack?",
      },
      {
        label: "Bar 3",
        choices: ["~", "[4 ~ 2 0]"],
        answer: "[4 ~ 2 0]",
        hint: "Sing the opening three notes over the C chord. Does the guitar join you?",
        quietHint: "Follow the opening three notes over the C chord. Does the guitar join you?",
      },
      {
        label: "Bar 4",
        choices: ["[4 ~ 2 0]", "[1 ~ 3 6]", "~"],
        answer: "[1 ~ 3 6]",
        hint: "Listen for the direction of the last three notes. Do they repeat the falling call or climb away?",
      },
    ],
    cue: "Count the four chords. In each bar, listen for a falling guitar hook, a rising reply or a whole bar of space.",
    why: "Inside < > each group takes one bar. The ~ inside a four-slot group silences one beat. The ~ between groups leaves bar two to the band.",
    tryIt:
      "Move the empty bar to the end of the phrase. Does the longer wait before the hook returns change its impact?",
  },
];
