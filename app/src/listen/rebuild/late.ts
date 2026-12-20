import type { Rebuild } from "./types.ts";

export const late: Rebuild[] = [
  {
    unit: "U10",
    read: "The two notes in [a4 bb4] share a beat. e5@2 takes two beats. In bb4, the second b means flat.",
    name: "One fret from home",
    recall:
      "Picture the guitar’s last two notes. Where did you hear the small step toward home? Follow it across both bars.",
    bpm: 84,
    bars: 2,
    key: { tonic: "D", mode: "minor" },
    band: [
      'bass: note("<[d2 ~ a1 d2] [a1 ~ e2 a1]>").s("upright").gain(.65)',
      'pad: note("<[d3,f3,a3] [e3,g3,a3]>").s("strings").gain(.22)',
      'drums: s("bd ~ ~ bd ~ ~ ~ ~, ~ rim ~ rim").gain(.24)',
    ],
    part: "acoustic guitar",
    line: 'gtr: note("<[d5 [a4 bb4] {{}} a4] [e5@2 {{}} {{}}]>").s("acgtr").gain(.79).room(.16)',
    slots: [
      {
        label: "Bar 1, beat 3",
        choices: ["bb4", "c5", "d5"],
        answer: "c5",
        hint: "Sing the quick A and B♭ on beat two. Does the next note repeat, step up or leap back to the opening D?",
        quietHint:
          "Mark the quick A and B♭ on beat two. Does the next note repeat, step up or leap back to the opening D?",
      },
      {
        label: "Bar 2, beat 3",
        choices: ["c5", "a4", "d5"],
        answer: "c5",
        hint: "Hold the note you heard on beat three of bar one. Compare it with the first note after the long E.",
      },
      {
        label: "Bar 2, beat 4",
        choices: ["b4", "c5", "c#5"],
        answer: "c#5",
        hint: "Sing the last two notes into the opening D. Does the first note repeat, dip or rise before you get to D?",
        quietHint:
          "Trace the last two notes into the opening D. Does the first note repeat, dip or rise before you get to D?",
      },
    ],
    cue: "Follow the guitar across the end of the loop. Sing “three, four, ONE” as it comes back to D.",
    quietCue: "Follow the guitar across the end of the loop. Tap “three, four, ONE” as it comes back to D.",
    why: "C belongs to D natural minor. Just before the loop repeats, the guitar raises C to C♯. That one fret turns the last chord into A7 and leaves a half step to D.",
    tryIt:
      "Replace the last two notes with c5@2. Then try c#5@2. Which version makes you want to sing D sooner?",
    quietTryIt:
      "Replace the last two notes with c5@2. Then try c#5@2. Which version makes you expect D sooner?",
  },
  {
    unit: "U11",
    read: "A pair in brackets shares one beat. swingBy(1/3,4) delays the second note. Read eb5 as E flat and c#5 as C sharp.",
    name: "Blue on the way down",
    recall:
      "Trace the guitar down from its high note. Recall the pitch just before the bar line and the one that led back to A.",
    bpm: 100,
    bars: 2,
    key: { tonic: "A", mode: "blues" },
    band: [
      'drums: s("bd ~ sd ~ bd bd sd ~, hh*8").swingBy(1/3,4).gain(.22)',
      'bass: note("<[a1 e2 f#2 e2] [a1 c#2 e2 g2]>").s("ebass").gain(.55)',
      'keys: note("~ [g3,c#4] ~ [g3,c#4]").s("piano").gain(.29)',
    ],
    part: "electric guitar",
    line: 'gtr: note("<[a4 [c5 d5] e5 {{}}] [d5 ~ [{{}} a4] ~]>").s("crunch").swingBy(1/3,4).gain(.74)',
    slots: [
      {
        label: "Bar 1, beat 4",
        choices: ["d5", "e5", "eb5"],
        answer: "eb5",
        hint: "Slow it down. From E to D, does the guitar repeat one of those notes or pass through the pitch between them?",
      },
      {
        label: "Bar 2, beat 3",
        choices: ["c5", "c#5", "d5"],
        answer: "c5",
        hint: "Hum the short note just before A. Compare it with the C the guitar played on beat two of bar one.",
        quietHint:
          "Pick out the short note just before A. Compare it with the C the guitar played on beat two of bar one.",
      },
    ],
    cue: "Sing the guitar’s high E, then trace its fall. Keep tapping through the gap before the last two notes.",
    quietCue:
      "Catch the guitar’s high E, then trace its fall. Keep tapping through the gap before the last two notes.",
    why: "E♭ is the flattened fifth of A. Passing through it turns E to D into two half steps. The guitar then plays C against the band’s A7, another familiar blues sound.",
    tryIt:
      "Put E♭ between D and E on the way up too. Try [c5 d5 eb5] on beat two and listen for the extra attack.",
  },
  {
    unit: "U12",
    read: "The fourth note follows the chord’s root, third and fifth. Read bb4 as B flat and eb5 as E flat.",
    name: "The last note rings",
    recall:
      "Imagine each broken chord on the vibes from the bottom up. What colour did the last note add to each chord?",
    bpm: 90,
    bars: 2,
    key: { tonic: "F", mode: "major" },
    band: [
      'bass: note("<[c2 ~ g2 c2] [f2 ~ c2 a1]>").s("upright").gain(.7)',
      'keys: note("<[~ [e3,g3] ~ ~] [~ [a3,c4] ~ ~]>").s("rhodes").gain(.38)',
      'perc: s("rd [rd rd] rd ~, ~ hh ~ hh").bank("jazzkit").swingBy(1/3,4).gain(.42)',
    ],
    part: "vibraphone",
    line: 'mel: note("<[c4 e4 g4 {{}}] [f4 a4 c5 {{}}]>").s("vibes").gain(.73).room(.18)',
    slots: [
      {
        label: "Bar 1, beat 4",
        choices: ["b4", "bb4", "a4"],
        answer: "bb4",
        hint: "Sing an octave above the opening C. How far below that high C does the fourth note stop?",
        quietHint:
          "Imagine an octave above the opening C. How far below that high C does the fourth note stop?",
      },
      {
        label: "Bar 2, beat 4",
        choices: ["eb5", "d5", "e5"],
        answer: "e5",
        hint: "Try the same trick with F. Sing the high F just after beat four and measure the gap.",
        quietHint: "Try the same trick with F. Catch the high F just after beat four and measure the gap.",
      },
    ],
    cue: "Each climb starts on the root of a chord. Sing that root an octave higher and listen for the gap below it.",
    quietCue:
      "Each climb starts on the root of a chord. Imagine that root an octave higher and listen for the gap below it.",
    why: "C to B♭ is a minor seventh, a whole step short of the octave. F to E is a major seventh, just a half step short. The two climbs spell C7 and Fmaj7.",
    tryIt:
      "Stack each group with commas so the four notes sound together. Lower e5 to eb5. Can you pick out F7 by ear?",
  },
  {
    unit: "U13",
    read: "[a4 ~] plays on the beat and [~ a4] plays between beats. A swing amount of 0 keeps the halves even. 1/3 delays the second half.",
    name: "A late pickup",
    recall:
      "Tap the offbeats against the band. How far behind the beat was the guitar? Where did it come back in at the end?",
    bpm: 108,
    bars: 2,
    key: { tonic: "A", mode: "minor" },
    band: [
      'kick: s("bd*4").bank("RolandTR808").decay(.22).sustain(0).gain(.39)',
      'perc: s("~ cp ~ cp").gain(.22)',
      'bass: note("<[a1 ~ c2 e2] [f1 ~ c2 g1]>").s("fingerbass").gain(.55)',
      'keys: note("<[a3,c4,e4] [a3,c4,f4]>").s("rhodes").gain(.25)',
    ],
    part: "guitar",
    line: 'gtr: note("[e4 a4] [b4 ~] [c5 e4] {{}}").s("cleangtr").swingBy({{}},4).gain(.75)',
    slots: [
      {
        label: "Beat 4",
        choices: ["[a4 ~]", "[~ a4]", "[a4 a4]"],
        answer: "[~ a4]",
        hint: "Tap the fourth kick. Does the guitar play on your tap, between taps or both?",
      },
      {
        label: "Swing amount",
        choices: ["0", "1/3"],
        answer: "1/3",
        hint: "Tap beats one and two. Does the second guitar note fall halfway between your taps or closer to the second tap?",
      },
    ],
    cue: "Keep a steady foot with the kick. Clap the guitar rhythm, especially the last beat before it repeats.",
    quietCue:
      "Keep a steady foot with the kick. Tap the guitar rhythm, especially the last beat before it repeats.",
    why: "The ~ leaves beat four to the drums. The last A comes on the offbeat. With .swingBy(1/3,4), that offbeat falls two thirds of the way through the beat.",
    tryIt:
      "Move the rest after a4. Leave the swing in place. Does the last note still pull you into the next bar?",
  },
  {
    unit: "U14",
    read: "The scale starts on E at 0. Both scales give you G at 2, A at 3 and B at 4. Listen for the sixth at 5 in bar two.",
    name: "Above the fifth",
    recall:
      "Recall the top of the marimba tune. How wide was the step over the bar line? Use it to choose the scale.",
    bpm: 112,
    bars: 2,
    key: { tonic: "E", mode: "dorian" },
    band: [
      'drums: s("bd ~ ~ bd ~ ~ bd ~, ~ sd ~ sd, hh*8").bank("RolandTR808").decay(.25).sustain(0).gain(.24)',
      'bass: note("<[e2 ~ b1 ~ e2 d2 ~ b1] [e2 ~ g2 ~ b1 ~ d2 ~]>").s("fingerbass").gain(.58)',
      'keys: note("[g3,b3,d4]").struct("~ x ~ ~ ~ x ~ ~").s("rhodes").gain(.43)',
    ],
    part: "marimba",
    line: 'mel: n("<[0 ~ 2 {{}}] [5 [4 2] 1 0]>").scale("E4:{{}}").s("marimba").gain(.79)',
    slots: [
      {
        label: "Bar 1, beat 4",
        choices: ["3", "4", "2"],
        answer: "4",
        hint: "Sing the note just before the peak and the one just after. Do they match or is one lower?",
        quietHint:
          "Compare the note just before the peak with the one just after. Do they match or is one lower?",
      },
      {
        label: "Scale",
        choices: ["dorian", "minor"],
        answer: "dorian",
        hint: "Slow the loop. Hear the highest note fall to B. Is that a half step or a whole step?",
      },
    ],
    cue: "Follow the marimba to its highest note at the start of bar two. Sing the three notes around that turn.",
    quietCue:
      "Follow the marimba to its highest note at the start of bar two. Trace the three notes around that turn.",
    why: "In E Dorian, 4 5 4 plays B, C♯, B. The gap at the top is a whole step. Switch to E natural minor and 5 becomes C, just a half step above B.",
    tryIt:
      "Repeat the turn with [4 5 4] on the last beat. Play both scales again. Which note changes each time?",
  },
  {
    unit: "U15",
    read: "Commas stack the horns into a chord. For each gap, follow the highest horn. struct() gives all three players the same rhythm.",
    name: "The horns call twice",
    recall:
      "Picture the top horn above the others. Trace its path from the opening chord through the next two calls.",
    bpm: 100,
    bars: 4,
    key: { tonic: "F", mode: "major" },
    band: [
      'drums: s("bd ~ sd ~ ~ bd sd ~, hh*8").gain(.25)',
      'bass: note("<[f2 ~ c2 f2] [d2 ~ a1 d2] [g1 ~ d2 g2] [c2 ~ g1 c2]>").s("ebass").gain(.64)',
      'keys: note("<[a3,c4] [a3,c4] [bb3,d4] [bb3,e4]>").struct("~ x ~ x").s("piano").gain(.36)',
    ],
    part: "horns",
    line: 'horns: note("<[a3,c4,f4] [a3,c4,{{}}] [bb3,d4,{{}}] [g3,bb3,e4]>").struct("x ~ ~ x ~ ~ ~ ~").s("horns").gain(.82)',
    slots: [
      {
        label: "Bar 2, top note",
        choices: ["f4", "g4", "f#4"],
        answer: "f#4",
        hint: "Keep singing F from the first two horn hits. Does the next pair match it, rise a half step or rise a whole step?",
        quietHint:
          "Keep F from the first two horn hits in mind. Does the next pair match it, rise a half step or rise a whole step?",
      },
      {
        label: "Bar 3, top note",
        choices: ["g4", "a4", "d5"],
        answer: "g4",
        hint: "Hum the bass note on the first beat of bar three. Sing it higher. Does it match the top horn?",
        quietHint:
          "Find the bass note on the first beat of bar three. Imagine that note higher. Does it match the top horn?",
      },
    ],
    cue: "Sing the highest horn. Each pair of short hits gives you a second chance to catch the pitch.",
    quietCue:
      "Follow the highest horn. Each pair of short hits gives you a second chance to catch the pitch.",
    why: "The horns climb F, F♯, G. Over D in the bass, F♯ turns Dm7 into D7. That chord is the dominant of G minor, so Gm sounds like a brief arrival in the middle of F major.",
    tryIt:
      "Keep f4 in the first two chords. Sing the top note again. How much pull toward Gm do you still hear?",
    quietTryIt:
      "Keep f4 in the first two chords. Return your attention to the top note. How much pull toward Gm do you still hear?",
  },
  {
    unit: "U16",
    read: "@3 gives that note three slots. Count three beats before the next note or rest. Read bb4 as B flat.",
    name: "A saxophone sigh",
    recall:
      "Follow the long sax notes across bars two and three in your head. How did the last phrase begin?",
    bpm: 76,
    bars: 4,
    key: { tonic: "D", mode: "major" },
    band: [
      'bass: note("<[d2 ~ a1 ~] [g1 ~ d2 ~] [g1 ~ d2 ~] [d2 ~ a1 c#2]>").s("upright").gain(.68)',
      'keys: note("<[d3,f#3,a3] [g3,d4] [g3,d4] [d3,f#3,a3]>").s("rhodes").gain(.42).room(.22)',
      'perc: s("~ rim ~ rim, hh ~ [~ hh] ~").gain(.23)',
    ],
    part: "tenor sax",
    line: 'mel: note("<[f#4 a4 ~ d5] [{{}}@3 d5] [{{}}@3 ~] [{{}} f#4 e4 d4]>").s("tenor").gain(.62).room(.2)',
    slots: [
      {
        label: "Bar 2",
        choices: ["bb4", "b4", "d5"],
        answer: "b4",
        hint: "Sing high D into the next bar. Does the sax stay there or drop to the major or minor third of G?",
        quietHint:
          "Follow high D into the next bar. Does the sax stay there or drop to the major or minor third of G?",
      },
      {
        label: "Bar 3",
        choices: ["bb4", "a4", "b4"],
        answer: "bb4",
        hint: "Hum the long note from bar two through the short D. Compare your pitch with the next long note.",
        quietHint:
          "Keep the long note from bar two in mind through the short D. Compare your pitch with the next long note.",
      },
      {
        label: "Bar 4",
        choices: ["g4", "d5", "a4"],
        answer: "a4",
        hint: "Catch the first note after the rest. Compare it with the second note of the opening phrase.",
      },
    ],
    cue: "The keys play G and D in both middle bars. Listen for the long sax notes that give each chord its colour.",
    why: "The sax supplies the third. B makes G major, then B♭ makes G minor, the iv chord borrowed from D minor. B–B♭–A leads down by half steps as D major returns.",
    tryIt:
      "Replace the final bar with [bb4 a4 e4 d4]. How does delaying the move to A by one beat change the ending?",
  },
  {
    unit: "U17",
    read: "Each bracket holds four beats. Follow the first low note inside each bracket, even if a higher instrument plays across the bar line.",
    name: "Same keys, new bass",
    recall:
      "Imagine the low note that began each bar. Where did the piano stay the same while the bass changed?",
    bpm: 104,
    bars: 4,
    key: { tonic: "F", mode: "major" },
    band: [
      'drums: s("bd ~ ~ bd bd ~ ~ ~, ~ sd ~ sd, [hh hh] hh [hh hh] hh").gain(.24)',
      'keys: note("<[a3,c4,f4] [a3,c4,f4] [b3,d4,f4] [g3,c4,e4]>").struct("x ~ ~ x ~ x ~ ~").s("rhodes").gain(.41)',
      'gtr: note("<[~ a4 g4 f4] [~ a4 g4 f4] [~ g4 f4 b3] [c4 ~ e4 ~]>").s("cleangtr").gain(.4)',
    ],
    part: "bass",
    line: 'bass: note("<[f2 ~ c2 a1] [{{}} ~ a1 d2] [{{}} ~ d2 b1] [{{}} g1 c2 e2]>").s("fingerbass").gain(.88)',
    slots: [
      {
        label: "Bar 2, beat 1",
        choices: ["f2", "d2", "a1"],
        answer: "d2",
        hint: "Solo the bass. Does bar two start on the same pitch as bar one, the A just before it or the D at the end of bar two?",
      },
      {
        label: "Bar 3, beat 1",
        choices: ["d2", "b1", "g1"],
        answer: "g1",
        hint: "Pick out the low G on beat two of the final bar. Listen for that same low note as bar three starts.",
      },
      {
        label: "Bar 4, beat 1",
        choices: ["c2", "g1", "e2"],
        answer: "c2",
        hint: "Hum the B on the last beat of bar three. Does the bass rise just a half step, climb farther or drop?",
        quietHint:
          "Remember the B on the last beat of bar three. Does the bass rise just a half step, climb farther or drop?",
      },
    ],
    cue: "The keys and guitar repeat their first bar. Follow what changes underneath. Sing the first bass note of each bar.",
    quietCue:
      "The keys and guitar repeat their first bar. Follow what changes underneath. Trace the first bass note of each bar.",
    why: "With F in the bass the opening chord is F major. D under the same notes makes Dm7, a chord shared by F and C major. Then G7 leads to C. Listen for B rising to C in the bass.",
    tryIt:
      "Repeat the last three bars in every part before returning to F. Does the extra Dm7–G7–C make C feel more like home?",
  },
];
