// The same accompaniment and the same playback path in both takes. Only the marked line changes.
// Angled brackets advance once per bar. Each study is short enough to sing back without the player.
import type { KeySpec, MeterId } from "@oak/content-kit";
import { tempoLine } from "@oak/theory";
import type { StarterSong } from "../studio/templates.ts";
import { insideComparisons } from "./inside-chords.ts";
import { moreComparisons } from "./meter-pieces.ts";
import { meterStudies } from "./meter-studies.ts";

export interface Study {
  unit: string;
  name: string;
  bpm: number;
  meter?: MeterId;
  bars: number;
  key?: KeySpec;
  band: string[];
  part: string;
  lines: [string, string];
  quietCue?: string;
  cue: string;
  question: string;
  quietWhy?: string;
  why: string;
  quietTryIt?: string;
  tryIt: string;
}

const pocket =
  'drums: s("bd ~ ~ bd ~ ~ bd ~, ~ sd ~ sd, hh*8").bank("RolandTR808").decay(.31).sustain(0).gain(.24)';
const pop = 'drums: s("bd ~ sd ~ bd bd sd ~, hh*8").gain(.25)';
const swing = 'perc: s("rd [rd rd] rd [rd rd], ~ hh ~ hh").bank("jazzkit").swingBy(1/3,4).gain(.54)';
const four = 'kick: s("bd*4").bank("RolandTR808").decay(.2).sustain(0).gain(.43)';
const bass = (p: string) => `bass: note("${p}").s("ebass").gain(.62)`;
const piano = (p: string) => `mel: note("${p}").s("piano").gain(.72)`;
const keys = (p: string) =>
  `chords: chord("${p}").anchor("b4").mode("below").voicing().s("rhodes").gain(.37).room(.22)`;
// The early pitch comparisons need a clear downbeat. Let the piano or
// vibes speak first and leave a beat for the chord to die away.
const middleBeats = (p: string) =>
  `chords: chord("${p}").anchor("b4").mode("below").voicing().struct("~ x@2 ~").s("rhodes").gain(.12).room(.22)`;
const pad = (p: string) => `keys: note("${p}").s("rhodes").gain(.44).room(.22)`;
const rhythm = (p: string) => `hats: s("${p}").bank("RolandTR808").gain(.71)`;
const walk = (p: string) => `bass: note("${p}").s("upright").gain(.78)`;
const riff = (p: string) => `mel: n("${p}").scale("C4:major").s("vibes").gain(.62)`;
const aMinor = { tonic: "A", mode: "minor" } as const;

export const studies: Study[] = [
  {
    unit: "U01",
    name: "In the gaps",
    bpm: 104,
    bars: 2,
    band: [four, bass("c2 ~ g1 ~")],
    part: "hi-hat",
    lines: [rhythm("hh ~ hh ~ hh ~ hh ~"), rhythm("~ hh ~ hh ~ hh ~ hh")],
    cue: "Tap with the low drum. Whisper “and” halfway between taps.",
    question: "Which take puts every hi-hat on an “and”?",
    why: "Each beat has two slots. In ~ hh the ~ leaves the first slot silent and the hat plays in the second. The kick keeps marking the beat.",
    tryIt: "In the hats line, replace the first ~ with hh. Tap again. Which beat now has two hats?",
  },

  ...moreComparisons.filter((s) => s.unit.startsWith("U01.")),
  {
    unit: "U02",
    name: "A second floor",
    bpm: 90,
    bars: 2,
    band: ['drums: s("bd ~ sd ~ bd bd sd ~, hh*8").gain(.14)', middleBeats("<C F>")],
    part: "piano",
    lines: [piano("<[c4 e4 g4 ~] [c4 a4 g4 ~]>"), piano("<[c4 e4 g4 ~] [c5 a4 g4 ~]>")],
    cue: "Hum the first piano note. Hold it through the short rest at the end of bar one.",
    quietCue:
      "Remember the pitch of the first piano note. Hold it through the short rest at the end of bar one.",
    question: "Which take starts the second bar an octave higher than the first?",
    why: "The first note of bar two changes from C4 to C5. The letter tells you the note name and the number tells you the octave. Listen for the drop from C5 to A4.",
    tryIt:
      "Replace c5 with c3. The jump up to A4 spans more than an octave. Sing it if comfortable, or trace it with your hand before you play.",
    quietTryIt: "Replace c5 with c3. Trace the jump to A4 with a finger before you play your edit.",
  },

  {
    unit: "U03",
    name: "Almost home",
    bpm: 92,
    bars: 2,
    band: ['bass: note("<g1 c2>").s("ebass").gain(.39)', middleBeats("<G C>")],
    part: "vibes",
    lines: [riff("<[1 4 5 6] [4 ~ ~ ~]>"), riff("<[1 4 5 6] [7 ~ ~ ~]>")],
    cue: "Count four notes on the vibes. Hum the note you expect when the bass changes.",
    quietCue: "Count four notes on the vibes. Imagine the note you expect when the bass changes.",
    question: "Which take steps up a half step to land on C?",
    why: "In C major, Strudel counts from 0 on C. The fourth note is 6, or B. From there, 7 takes you up to C. In the other take, 4 takes you down to G.",
    tryIt:
      "Solo the vibes. Keep the numbers and change the scale to G4:major. Sing the last two notes. Where is the half step now?",
    quietTryIt:
      "Solo the vibes. Keep the numbers and change the scale to G4:major. Trace the last two notes with a finger. Where is the half step now?",
  },

  {
    unit: "U04",
    name: "Call across the water",
    bpm: 86,
    bars: 2,
    band: [pocket, bass("c2 ~ ~ g1")],
    part: "piano",
    lines: [piano("<[c4 f4 ~ f4] [d4 g4 ~ g4]>"), piano("<[c4 g4 ~ g4] [d4 a4 ~ a4]>")],
    cue: "Sing the first two piano notes of each bar. Trace the jump with your hand. Musicians call the distance between notes an interval.",
    quietCue:
      "Trace the jump between the first two piano notes of each bar with your hand. Musicians call the distance between notes an interval.",
    question: "Which take starts each bar with the wider jump, a perfect fifth?",
    why: "C to G and D to A are both seven semitones, a perfect fifth. C to F and D to G are both five semitones, a perfect fourth. Moving both notes up a whole step keeps the interval intact.",
    tryIt:
      "Start the second bar on E4. In Studio, open Piano keyboard and find a fifth above E4. Use that pitch for both upper notes.",
  },

  {
    unit: "U05",
    name: "One key to the left",
    bpm: 84,
    bars: 2,
    band: [pop, bass("c2 ~ g1 c2")],
    part: "keys",
    lines: [
      pad("<[c4,e4,g4] [[c4,e4,g4] ~ [c4,e4,g4] ~]>"),
      pad("<[c4,e4,g4] [[c4,eb4,g4] ~ [c4,eb4,g4] ~]>"),
    ],
    cue: "Hum the lowest note of the chord. Keep it steady as you listen to the note in the middle.",
    quietCue:
      "Pick out the lowest note of the chord. Keep it steady as you listen to the note in the middle.",
    question: "Which take turns minor in bar two?",
    why: "Commas stack the three pitches. C and G stay fixed while E moves down one semitone to E♭. That changes the third above C from major to minor.",
    tryIt:
      "Use [f3,a3,c4] for all three chords. In bar two, lower the middle note of both chords by a semitone. Which two pitches stay the same?",
  },

  ...insideComparisons.filter((s) => s.unit.startsWith("U05.")),
  {
    unit: "U06",
    name: "The unexpected landing",
    bpm: 94,
    bars: 4,
    band: [pop, piano("<[g4 e4 ~ c4] [a4 ~ c5 ~] [b4 ~ d5 b4] c5>")],
    part: "keys",
    lines: [keys("<C F G C>"), keys("<C F G Am>")],
    cue: "Hum the final piano note through both endings. Listen to the chord underneath it.",
    quietCue: "Keep the final piano note in mind through both endings. Listen to the chord underneath it.",
    question: "Which take avoids the home chord after G?",
    why: "In C major, G often leads home to C. Going to Am instead gives a deceptive cadence. The piano reaches C either way. That note is the root of C major and the third of A minor.",
    tryIt: "Put F in the last slot of the chords line. Where does the piano’s C fit in the new chord?",
  },

  {
    unit: "U07",
    name: "An answer in the same rhythm",
    bpm: 96,
    bars: 2,
    band: [pocket, keys("<C^7 Dm7>"), bass("<[c2 ~ g1 ~] [d2 ~ a1 ~]>")],
    part: "vibes",
    lines: [riff("<[0 ~ 2 4] [0 ~ 2 4]>"), riff("<[0 ~ 2 4] [1 ~ 3 5]>")],
    cue: "Clap the first bar, including the rest. Sing the first note of each bar.",
    quietCue:
      "Tap the first bar, lifting a finger for the rest. Mark the height of the first note of each bar with your hand.",
    question: "Which take answers in the same rhythm one scale step higher?",
    why: "Adding one to each number turns C E G into D F A. The tune keeps its shape. The first jump shrinks by a semitone because the steps in a major scale have different sizes.",
    tryIt: "Keep the rest in place. Write a descending answer that lands on 0, then sing both bars back.",
    quietTryIt:
      "Keep the rest in place. Write a descending answer that lands on 0, then trace both bars from memory.",
  },

  ...meterStudies.filter((s) => s.unit.startsWith("U07.")),
  {
    unit: "U08",
    name: "The last step into G",
    bpm: 92,
    bars: 2,
    band: [pocket, `${keys("<F G>")}.struct("x@3 ~")`, riff("<[5 4 2 ~] [1 ~ 4 ~]>")],
    part: "bass",
    lines: [bass("<[f2 ~ c2 f2] [g2 ~ d2 g2]>"), bass("<[f2 ~ c2 f#2] [g2 ~ d2 g2]>")],
    cue: "Count “three, four, ONE” with the bass. Sing the two notes on “four, ONE”.",
    quietCue: "Count “three, four, ONE” with the bass. Tap the two notes on “four, ONE”.",
    question: "Which bass approaches G from a half step below?",
    why: "F to G is a whole step. F♯ sits just a semitone below G. Listen to that short F♯ on beat four, then notice how strongly you expect G on the next beat.",
    tryIt: "Hear the loop come back to F. Change the last note of bar two so it rises by a half step into F.",
  },

  {
    unit: "U09",
    name: "A window in the chorus",
    bpm: 110,
    bars: 4,
    band: [pop, bass("<c2 a1 f1 g1>"), keys("<C Am F G>")],
    part: "vibes",
    lines: [riff("<[0 2 ~ 4] [0 2 ~ 5] [0 2 ~ 4] [1 ~ 4 6]>"), riff("<[0 2 ~ 4] [0 2 ~ 5] ~ [1 ~ 4 6]>")],
    cue: "Count four downbeats with the bass. Keep humming the short opening phrase as each chord changes.",
    quietCue:
      "Count four downbeats with the bass. Replay the short opening phrase in your head as each chord changes.",
    question: "Which take drops the vibes for all of bar three?",
    why: "Here each item inside < > lasts one bar. A ~ in place of the third group gives the vibes a full bar of silence. The band keeps time until the tune comes back.",
    tryIt:
      "Move the silent bar to the end. Does the space introduce the returning hook or interrupt its answer?",
  },

  {
    unit: "U10",
    name: "Two roads to A",
    bpm: 82,
    bars: 2,
    key: aMinor,
    band: [bass("<e2 a1>"), pop],
    part: "piano",
    lines: [piano("<[e4 b4 ~ g4] [a4 ~ e4 ~]>"), piano("<[e4 b4 ~ g#4] [a4 ~ e4 ~]>")],
    cue: "Sing the last piano note of bar one and the first note of bar two. How far apart are they?",
    quietCue:
      "Compare the last piano note of bar one with the first note of bar two. How far apart are they?",
    question: "Which take uses the raised seventh of A minor?",
    why: "G is a whole step below A. G♯ is only a semitone below it. That makes G♯ the leading tone in A harmonic minor. Together E, B and G♯ spell the dominant chord, E major.",
    tryIt: "Put G and G♯ on beats three and four of the first bar. Sing the climb into A.",
    quietTryIt: "Put G and G♯ on beats three and four of the first bar. Trace the climb into A.",
  },

  {
    unit: "U11",
    name: "Between the cracks",
    bpm: 98,
    bars: 2,
    key: { tonic: "C", mode: "blues" },
    band: [pop, keys("C7"), bass("c2 g1 bb1 c2")],
    part: "piano",
    lines: [piano("<[c4 eb4 f4 f4] [g4 ~ bb4 g4]>"), piano("<[c4 eb4 f4 gb4] [g4 ~ bb4 g4]>")],
    cue: "Follow the last two piano notes of bar one. Sing them into the G that starts bar two.",
    quietCue: "Follow the last two piano notes of bar one. Follow the pair into the G that starts bar two.",
    question: "Which take passes through the flattened fifth on its way to G?",
    why: "G♭ splits the whole step from F to G into two half steps. Against C7, that flattened fifth clashes with the G in the chord. The clash clears when the piano reaches G.",
    tryIt: "Come back down through G, G♭ and F. Leave a rest before F. How long can you hear the tension?",
  },

  {
    unit: "U12",
    name: "A thread of B",
    bpm: 88,
    bars: 2,
    band: [bass("<g1 c2>"), swing],
    part: "keys",
    lines: [pad("<[g3,b3,d4,f4] [c4,e4,g4]>"), pad("<[g3,b3,d4,f4] [c4,e4,g4,b4]>")],
    cue: "Pick out B in the first chord. Listen for it an octave higher when the bass goes to C.",
    question: "Which take lands on a major seventh chord?",
    why: "C, E and G make the triad. B adds a major seventh above C, one semitone short of the next C. Listen for that small gap by singing C just above the top note.",
    quietWhy:
      "C, E and G make the triad. B adds a major seventh above C, one semitone short of the next C. Imagine a C just above the top note and listen for that small gap.",
    tryIt:
      "Lower b4 to bb4 to make C7. Add a bar of F major with F in the bass. Sing B♭ down to A over the change.",
    quietTryIt:
      "Lower b4 to bb4 to make C7. Add a bar of F major with F in the bass. Trace B♭ down to A over the change.",
  },

  ...insideComparisons.filter((s) => s.unit.startsWith("U12.")),
  {
    unit: "U13",
    name: "Lean on the offbeat",
    bpm: 106,
    bars: 2,
    band: [four, keys("<Dm7 G7>")],
    part: "hi-hat",
    lines: [rhythm("hh*8"), `${rhythm("hh*8")}.swingBy(1/3,4)`],
    cue: "Tap with the kick. Say “da-da” with the two hats in each beat.",
    quietCue: "Tap with the kick. Tap twice with the two hats in each beat.",
    question: "Which take has long–short pairs?",
    why: "Both takes have eight hits. .swingBy(1/3,4) delays the second hat of each pair. It lands two thirds of the way through the beat, leaving only a third of a beat before the next hat.",
    tryIt:
      "Try 1/6 and then 1/2 for the first number. Predict which pair will sound closer to straight eighths.",
  },

  ...meterStudies.filter((s) => s.unit.startsWith("U13.")),
  ...moreComparisons.filter((s) => s.unit.startsWith("U13.")),
  {
    unit: "U14",
    name: "The colour over D",
    bpm: 102,
    bars: 2,
    key: { tonic: "D", mode: "dorian" },
    band: [pocket, bass("d2 ~ a1 d2"), keys("Dm7")],
    part: "piano",
    lines: [
      'mel: n("<[0 ~ 2 4] [5 4 2 0]>").scale("D4:minor").s("piano").gain(.7)',
      'mel: n("<[0 ~ 2 4] [5 4 2 0]>").scale("D4:dorian").s("piano").gain(.7)',
    ],
    cue: "Sing the highest piano note, right at the start of bar two.",
    quietCue: "Catch the highest piano note right at the start of bar two.",
    question: "Which melody has the higher sixth, the sound of D Dorian?",
    why: "Strudel counts from 0, so 5 means the sixth note of the scale. Over the same Dm7 chord, Dorian gives B natural where natural minor gives B♭.",
    tryIt:
      "Repeat 5 before falling to 4. Switch between D4:minor and D4:dorian while keeping the numbers fixed.",
  },

  {
    unit: "U15",
    name: "Borrow a leading tone",
    bpm: 94,
    bars: 4,
    band: [pop, bass("<c2 e2 a1 g1>")],
    part: "keys",
    lines: [
      pad("<[c4,e4,g4] [b3,d4,e4,g4] [a3,c4,e4,a4] [b3,d4,g4]>"),
      pad("<[c4,e4,g4] [b3,d4,e4,g#4] [a3,c4,e4,a4] [b3,d4,g4]>"),
    ],
    cue: "Follow the top note of the second chord into the third. Hum A as the bass reaches it.",
    quietCue: "Follow the top note of the second chord into the third. Listen for A as the bass reaches it.",
    question: "Which take uses a secondary dominant to lead into Am?",
    why: "Em7 has G natural. E7 has G♯, a semitone below A. Raising that one pitch makes the move to Am sound like a brief arrival home.",
    tryIt:
      "Try A7 and Dm in bars two and three, with A then D in the bass. Name the new leading tone, then sing its resolution.",
    quietTryIt:
      "Try A7 and Dm in bars two and three, with A then D in the bass. Name the new leading tone, then predict where it will land.",
  },

  {
    unit: "U16",
    name: "The shadow of four",
    bpm: 82,
    bars: 4,
    band: [bass("<c2 f1 f1 c2>"), pop],
    part: "keys",
    lines: [
      pad("<[g3,c4,e4] [a3,c4,f4] [a3,c4,f4] [g3,c4,e4]>"),
      pad("<[g3,c4,e4] [a3,c4,f4] [ab3,c4,f4] [g3,c4,e4]>"),
    ],
    cue: "Solo the keys. Sing their lowest note in bars two, three and four.",
    quietCue: "Solo the keys. Track their lowest note in bars two, three and four.",
    question: "Which take borrows the minor iv chord from C minor?",
    why: "Lowering A to A♭ turns F major into F minor. F and C stay put. As the music comes home, the lowest note of the keys traces two half steps from A through A♭ to G.",
    tryIt:
      "Move that three-note line up an octave so it sits above the other notes. Can you still hear F major turn to F minor?",
  },

  ...insideComparisons.filter((s) => s.unit.startsWith("U16.")),
  {
    unit: "U17",
    name: "A new place to land",
    bpm: 96,
    bars: 4,
    band: [pop, bass("<c2 a1 d2 g1>")],
    part: "keys",
    lines: [keys("<C Am Dm7 G>"), keys("<C Am D7 G>")],
    cue: "Hum G when the fourth chord lands. Sing it again one bar early.",
    quietCue: "Listen for G when the fourth chord lands. Imagine that pitch arriving one bar early.",
    question: "Which take uses the dominant of G in bar three?",
    why: "Am belongs to both C major and G major. D7 introduces F♯ and resolves to G. That V–I can establish G as home. Hear how returning straight to C makes that arrival feel temporary.",
    tryIt:
      "Add four bars of G, Am, D7 and G, with matching bass roots. Where does G start to feel like home?",
  },
  {
    unit: "J1",
    name: "Catch the comp",
    bpm: 132,
    bars: 2,
    band: [swing, walk("<[d2 f2 g2 b1] [c2 e2 g2 b1]>")],
    part: "keys",
    lines: [
      `${keys("<[Dm7 G7] C^7>")}.struct("x ~ ~ ~ x ~ ~ ~").swingBy(1/3,4)`,
      `${keys("<[Dm7 G7] C^7>")}.struct("~ x ~ ~ ~ x ~ ~").swingBy(1/3,4)`,
    ],
    cue: "Tap the walking bass. Listen for the Rhodes around beats one and three.",
    question: "Which take puts both Rhodes entrances on swung offbeats?",
    why: "In .struct(), each x marks an attack. Moving both marks one eighth later puts them on the “ands” of one and three. Then .swingBy() delays each entrance until the last third of its beat.",
    tryIt: "Move only the first x back to beat one. Clap both entrances while the ride cymbal keeps time.",
    quietTryIt:
      "Move only the first x back to beat one. Mark both entrances with a finger while the ride cymbal keeps time.",
  },

  {
    unit: "J2",
    name: "A darker ii",
    bpm: 118,
    bars: 4,
    key: aMinor,
    band: [swing, walk("<[b1 d2 f2 a2] [e2 b1 d2 g#1] [a1 c2 e2 g2] [a2 e2 c2 a1]>")],
    part: "keys",
    lines: [
      pad("<[b3,d4,f#4,a4] [b3,d4,e4,g#4] [a3,c4,e4,g4]!2>"),
      pad("<[b3,d4,f4,a4] [b3,d4,e4,g#4] [a3,c4,e4,g4]!2>"),
    ],
    cue: "Hum the third bass note in bar one. Solo the keys. Which chord contains that note two octaves higher?",
    quietCue:
      "Remember the third bass note in bar one. Solo the keys. Which chord contains that note two octaves higher?",
    question: "Which take opens with B half-diminished, the usual ii chord in A minor?",
    why: "B to F is a diminished fifth. B to A is a minor seventh. Together with D, those notes make B half-diminished. F natural matches the bass. F♯ gives Bm7 and a brief clash with the bass.",
    tryIt:
      "Trace F to E and A to G♯ over the first chord change. Sing one line, then the other. Try holding A over E7 before it falls to G♯.",
    quietTryIt:
      "Trace F to E and A to G♯ over the first chord change. Use one hand per line, following one at a time. Try holding A over E7 before it falls to G♯.",
  },

  {
    unit: "J3",
    name: "Open the middle",
    bpm: 116,
    bars: 2,
    band: [swing, walk("<[c2 e2 g2 a2] [d2 f2 a2 c3]>")],
    part: "keys",
    lines: [pad("<[c4,e4,g4,b4] [d4,f4,a4,c5]>"), pad("<[g3,c4,e4,b4] [a3,d4,f4,c5]>")],
    cue: "Sing the top notes B and C. Then follow the lowest notes of the keyboard chords.",
    quietCue: "Pick out the top notes B and C. Then follow the lowest notes of the keyboard chords.",
    question: "Which take uses drop-2 voicings?",
    why: "Find the second note from the top of each close chord. G4 drops to G3 and A4 to A3. Each moves down an octave while the tune stays on top.",
    tryIt:
      "Move G3 back up to G4 in the first chord. Keep the second chord open. How much does the sound spread as the tune rises a semitone?",
  },

  {
    unit: "J4",
    name: "Turn back to the top",
    bpm: 142,
    bars: 4,
    band: [swing, walk("<[c2 e2 g2 b1] [a1 e2 g2 e2] [d2 f2 a2 c3] [g2 d2 b1 g1]>")],
    part: "keys",
    lines: [
      pad("<[g3,c4,e4,b4] [g3,a3,c4,e4] [f3,a3,d4,c5] [f3,b3,d4,g4]>"),
      pad("<[g3,c4,e4,b4] [g3,a3,c#4,e4] [f3,a3,d4,c5] [f3,b3,d4,g4]>"),
    ],
    cue: "Listen for the change in bar two, then sing D at the start of bar three.",
    quietCue: "Listen for the change in bar two, then anticipate D at the start of bar three.",
    question: "Which turnaround uses VI7 to pull into ii?",
    why: "Am7 becomes A7 when C rises to C♯. That pitch leads up to D. Now A7 leads into Dm7 inside the turnaround, just as G7 leads back to C.",
    tryIt:
      "In bar three, raise F to F♯ in the keys and bass to make D7. Sing each leading tone just before its target.",
    quietTryIt:
      "In bar three, raise F to F♯ in the keys and bass to make D7. Trace each leading tone to its target.",
  },

  {
    unit: "J5",
    name: "A bass line in half steps",
    bpm: 112,
    bars: 4,
    band: [swing, piano("<[f4 ~ a4 c5] [b4 ~ f4 ~] [e4 ~ g4 ~] [b4 ~ g4 ~]>")],
    part: "keys",
    lines: [
      pad("<[d3,a3,c4,f4] [g2,d3,b3,f4] [c3,g3,b3,e4]!2>"),
      pad("<[d3,a3,c4,f4] [db3,ab3,b3,f4] [c3,g3,b3,e4]!2>"),
    ],
    cue: "Hum the lowest note of each of the first three chords. Follow the line from D to C.",
    quietCue: "Track the lowest note of each of the first three chords. Follow the line from D to C.",
    question: "Which take substitutes D♭7 for G7?",
    why: "The bass notes D, D♭, C form a chromatic line. G7 and D♭7 share a tritone. F and B in G7 become F and C♭ in D♭7. The code uses B for the same piano key as C♭.",
    tryIt:
      "Double D, D♭ and C an octave lower in a bass part. Keep C for the last bar. Listen to F in the melody resolve to E.",
  },

  {
    unit: "R1",
    name: "The quiet hand",
    bpm: 97,
    bars: 2,
    key: { tonic: "C", mode: "mixolydian" },
    band: [pocket, bass("c2 ~ c3 ~ ~ bb2 g2 ~")],
    part: "rim",
    lines: ['perc: s("rim*8").gain(.39)', 'perc: s("rim*8").gain("[.17 .52]*4")'],
    cue: "Tap along with the snare. Notice which rim hits stand out between taps.",
    question: "Which take accents every second rim hit?",
    why: "The hits land at the same times. Repeating the pair of gains four times makes the offbeats louder. Say “one AND two AND” along with them.",
    quietWhy:
      "The hits land at the same times. Repeating the pair of gains four times makes the offbeats louder. Count “one AND two AND” silently along with them.",
    tryIt: "Swap .17 and .52. Then write out all eight gains and soften just the last hit.",
  },

  ...meterStudies.filter((s) => !s.unit.startsWith("U")),
  ...moreComparisons.filter((s) => s.unit.startsWith("R2.")),
  {
    unit: "R2",
    name: "Three against four",
    bpm: 92,
    bars: 2,
    band: [four, bass("c2 ~ g1 ~")],
    part: "rim",
    lines: ['perc: s("rim*4").gain(.4)', 'perc: s("rim*3").gain(.4)'],
    cue: "Tap the kick with one hand and the rim with the other. Listen for the moments they meet.",
    question: "Which take fits three rim hits evenly across four kicks?",
    why: "Both parts last one bar. *3 divides it into thirds and *4 divides it into quarters. The hands meet at the start of the bar and stay apart until the next downbeat.",
    tryIt: "Set the rim to *5. Predict how many hits will coincide before the pattern repeats.",
  },

  {
    unit: "R3",
    name: "Five bells",
    bpm: 103,
    bars: 2,
    key: { tonic: "C", mode: "mixolydian" },
    band: [four, rhythm("hh*8"), bass("c2 ~ ~ g1 ~ ~ bb1 ~")],
    part: "bell",
    lines: ['perc: s("cb(3,8)").gain(.48)', 'perc: s("cb(5,8)").gain(.48)'],
    cue: "Tap eight even steps. Say “bell” on the steps that have a cowbell.",
    quietCue: "Tap eight even steps. Lift a finger on the steps that have a cowbell.",
    question: "Which pattern leaves three of the eight steps silent?",
    why: "In cb(5,8), Strudel spreads five hits as evenly as possible across eight steps. Some hits have a silent step between them. Others come one after another.",
    tryIt: "Write out all eight steps with cb and ~. Compare the spacing with cb(5,8).",
  },

  {
    unit: "A1",
    name: "Open the filter",
    bpm: 108,
    bars: 2,
    key: { tonic: "C", mode: "dorian" },
    band: [pocket, keys("<Cm7 F7>")],
    part: "synth bass",
    lines: [
      'bass: note("c2 ~ c3 g2 ~ eb2 ~ g2").s("sawtooth").lpf(320).decay(.18).sustain(0).gain(.8)',
      'bass: note("c2 ~ c3 g2 ~ eb2 ~ g2").s("sawtooth").lpf(2100).decay(.18).sustain(0).gain(.8)',
    ],
    cue: "Hum the bass line. Replay it and listen for the buzz at the start of each note.",
    quietCue: "Draw the bass line in the air. Replay it and listen for the buzz at the start of each note.",
    question: "Which bass has the more open low-pass filter?",
    why: "The number in .lpf() sets the cutoff in hertz. At 2100 Hz more of the sawtooth’s upper harmonics get through than at 320 Hz. You hear a brighter sound at the same pitch.",
    tryIt:
      'Try .lpf("<320 2100>") to open the filter every other bar. Turn down the brighter bars a little and compare at similar loudness.',
  },

  {
    unit: "A2",
    name: "A room around the piano",
    bpm: 92,
    bars: 2,
    band: [pocket, bass("<c2 g1>")],
    part: "piano",
    lines: [piano("<[c5 g4 ~ ~] [b4 d5 ~ ~]>"), `${piano("<[c5 g4 ~ ~] [b4 d5 ~ ~]>")}.room(.7)`],
    cue: "Listen through beats three and four of each bar. What can you still hear from the piano?",
    question: "Which piano sounds farther away?",
    why: "The rests are the same length. With .room(.7), the sound of each piano note lingers into the rest. The reflections make the piano seem farther back.",
    tryIt:
      "Fill the rests with more notes. Reduce .room() until you can hear each new note clearly. Can you still follow the bass?",
  },
];

export function take(study: Study, changed: boolean, solo = false): StarterSong {
  const line = study.lines[changed ? 1 : 0];
  return {
    id: study.unit + (changed ? "-changed" : "-reference") + (solo ? "-solo" : ""),
    name: study.name,
    bpm: study.bpm,
    bars: study.bars,
    meter: study.meter ?? "4/4",
    key: study.key ?? { tonic: "C", mode: "major" },
    about: study.question,
    hint: study.tryIt,
    code: [tempoLine(study.bpm, study.meter ?? "4/4"), "", ...(solo ? [] : study.band), "", line].join("\n"),
  };
}
