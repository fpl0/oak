// Independent practice material. Only these authored patterns can play here. The exercise,
// the learner's editor and the grading key never supply notes or answers to these examples.
import type { MeterId } from "@oak/content-kit";
import { tempoLine } from "@oak/theory";
export type Version = 0 | 1 | 2;
export type Contrast = {
  title: string;
  /** Three Strudel patterns, ordered as foil, answer and a third sound to predict. */
  patterns: [string, string, string];
  sound?: "drums" | "vibes" | "cleangtr" | "piano" | "sawtooth";
  question: string;
  quietCue?: string;
  cue: string;
  explain: string;
  quietPredict?: string;
  predict: string;
  quietTransfer?: string;
  transfer: string;
  bars?: number;
  bpm?: number;
  meter?: MeterId;
  /** For comparing tone or dynamics with identical note lists. */
  settings?: [string, string, string];
};

export const contrasts = {
  U01: {
    title: "Keep counting through a rest",
    patterns: ["bd hh ~ hh", "bd ~ hh hh", "bd hh hh ~"],
    sound: "drums",
    question: "Which loop leaves a gap right after the low drum?",
    cue: "Count 1, 2, 3, 4. Is there a tick on 2? You can keep tapping even when the drum stops.",
    explain:
      "Four slots split this bar into four beats. The ~ holds one beat open. With a gap on beat 2, the last two ticks sound one after the other.",
    predict: "Where will you hear the gap if ~ comes last?",
    transfer: "Move the rest to a different beat in your loop. Keep tapping while the beat goes quiet.",
  },
  "U01.L08": {
    title: "Two steps in a bar",
    meter: "2/4",
    bpm: 92,
    bars: 2,
    sound: "drums",
    patterns: ["bd hh sd ~", "bd ~ sd hh", "bd sd ~ hh"],
    question: "Which loop puts the little tick immediately after the sharp snare?",
    cue: "Tap twice per bar with the kick and snare. Does the tick follow your first step or your second?",
    explain:
      "Each step has two spaces. A hat in the fourth space gives an extra sound just before the loop starts again.",
    predict: "Keep tapping twice per bar. How would it feel to put the snare between taps?",
    transfer:
      "In loop 3 the snare lands early. Keep the two taps going through the rest where the snare used to be.",
  },
  U02: {
    title: "Up or down",
    patterns: ["e4 c4 e4 ~", "e4 g4 e4 ~", "e4 e4 e4 ~"],
    question: "Which middle note is higher than the first?",
    cue: "Trace the three sounds with one finger. If your hand rises, does the last note bring it back down?",
    explain: "Both start and end on E. G is above that E and C is below it. The 4 names the octave.",
    predict: "How will it feel to sing all three on E?",
    quietPredict: "How do you expect all three to feel on E?",
    transfer: "Find the first two notes of your tune. Trace the movement before you try keys.",
  },
  U03: {
    title: "Come home to C",
    patterns: ["c4 g4 b4 a4", "c4 g4 b4 c5", "c4 g4 b4 g4"],
    sound: "vibes",
    question: "Which last note sounds like the first, an octave higher?",
    cue: "Keep humming the first sound. Notice where the next-to-last note, B, seems to pull you.",
    quietCue: "Keep the first sound in mind. Notice where the next-to-last note, B, seems to pull you.",
    explain:
      "The small step up from B to C brings the melody back to its home note. The other ending goes down to A.",
    predict: "Sing the last two notes. What if the note B drops to G instead of rising to C?",
    quietPredict: "Trace the last two notes. What if the note B drops to G instead of rising to C?",
    transfer: "Try a line that stops one step below home. Leave a rest, then give it the last step.",
  },
  U04: {
    title: "Measure a jump",
    patterns: ["d4 f4 d4 ~", "d4 a4 d4 ~", "d4 g4 d4 ~"],
    sound: "cleangtr",
    question: "Which guitar line has the wider jump?",
    cue: "Match the first pitch and then the highest one. Both lines return to the same starting note.",
    explain: "D up to A spans a fifth, seven half steps. D up to F spans a minor third, three half steps.",
    predict: "Will a jump to G be wider or narrower than the jump to A?",
    transfer: "Copy the rhythm of a phrase and change just its widest leap.",
  },
  U05: {
    title: "Hear the third of a chord",
    patterns: ["d4 a4 f4 [d4,f4,a4]", "d4 a4 f#4 [d4,f#4,a4]", "d4 a4 g4 [d4,g4,a4]"],
    question: "Which version plays the higher third note before the chord?",
    cue: "Sing the first three single notes. Ignore the final chord on your first listen.",
    quietCue: "Trace the first three single notes. Ignore the final chord on your first listen.",
    explain:
      "D and A stay put. F makes D minor. Lifting F one half step to F♯ makes D major. Commas make the three keys sound together.",
    predict: "How does replacing the third with G change the chord?",
    transfer: "Find the third by playing a chord one note at a time, then put it back in the chord.",
  },
  "U05.L02": {
    title: "A finger in the middle",
    patterns: ["[d4,f#4,a4] [d4,f#4,a4]", "[d4,f#4,a4] [d4,f4,a4]", "[d4,f4,a4] [d4,f#4,a4]"],
    question: "Which second chord turns minor?",
    cue: "Hold the lowest and highest sounds in mind. Does the note between them sink a little?",
    explain:
      "A change from F♯ to F makes D major into D minor. Listen to the middle note again while you keep the outside pair still.",
    predict: "What happens if the middle note climbs from F to F♯?",
    transfer: "Keep one chord shape under your fingers. Change one note and listen for a new quality.",
  },
  U06: {
    title: "Where does G lead?",
    patterns: [
      "[c4,e4,g4] [f3,a3,c4] [g3,b3,d4] [a3,c4,e4]",
      "[c4,e4,g4] [f3,a3,c4] [g3,b3,d4] [c4,e4,g4]",
      "[c4,e4,g4] [f3,a3,c4] [g3,b3,d4] [f3,a3,c4]",
    ],
    bpm: 76,
    question: "Which progression returns to its first chord?",
    cue: "Follow only the lowest sound through the last two chords. Compare the last bass note with the very first one.",
    explain:
      "The G chord leads straight home to C in one ending. Going to A minor keeps the same C and E above a new bass.",
    predict: "What do you expect if the last chord repeats the second one?",
    transfer:
      "Write just the bass notes of a progression. Check their timing before adding the other voices.",
  },
  U07: {
    title: "Answer a melody",
    patterns: ["<[e4 f4 g4 ~] [e4 f4 g4 ~]>", "<[e4 f4 g4 ~] [e4 d4 c4 ~]>", "<[e4 f4 g4 ~] [g4 f4 e4 ~]>"],
    sound: "vibes",
    bars: 2,
    question: "Which reply reverses the direction of the opening phrase?",
    cue: "Conduct the two groups of three. Keep moving through the rest between them.",
    explain:
      "Both versions begin E, F, G. The answering phrase E, D, C turns down and keeps exactly the first rhythm.",
    predict: "Sing a reply that starts where the question ends and traces its steps backwards.",
    quietPredict: "Imagine a reply that starts where the question ends and traces its steps backwards.",
    transfer: "In your own reply keep one feature, like the rhythm, and change another, like the last note.",
  },
  "U07.L09": {
    title: "Where does the waltz rest?",
    meter: "3/4",
    bpm: 94,
    bars: 2,
    patterns: ["<[c4 e4 g4] [f4 e4 ~]>", "<[c4 e4 ~] [f4 e4 c4]>", "<[c4 ~ g4] [f4 e4 c4]>"],
    sound: "vibes",
    question: "Which loop leaves beat three empty before the second bar starts?",
    cue: "Trace two triangles. Touch the first corner a little more firmly on each trip. Where does a corner get no note?",
    explain:
      "A rest on three still gets a full beat. A breath halfway through leaves the second bar free to answer. A breath at the end leads back to the start.",
    predict: "How will it feel if the gap comes one beat earlier, between the first two notes?",
    transfer: "Keep one beat silent in two bars of three. Move it and listen for a new place to breathe.",
  },
  U08: {
    title: "Hear the bass under the melody",
    patterns: ["[c3,e4] g4 [g2,e4] g4", "[c3,e4] g4 [f3,e4] g4", "[c3,e4] g4 [c3,e4] g4"],
    question: "Which low line moves up on beat 3?",
    cue: "Let the high E and G go by. Sing only twice, on 1 and 3, in a comfortable octave.",
    quietCue: "Let the high E and G go by. Tap just twice, on 1 and 3.",
    explain:
      "The high notes never change. The bass moves up from C3 to F3 in one loop and down to G2 in the other.",
    predict: "What happens to the top line when the bass stays on C?",
    transfer: "Tap the low attacks of your recording before you look for notes on the keys.",
  },
  U09: {
    title: "Recognise a return",
    patterns: [
      "<[a4 e5 a4 ~] [c5 b4 a4 ~] [c5 b4 a4 ~]>",
      "<[a4 e5 a4 ~] [c5 b4 a4 ~] [a4 e5 a4 ~]>",
      "<[a4 e5 a4 ~] [c5 b4 a4 ~] [a4 e5 b4 ~]>",
    ],
    sound: "cleangtr",
    bars: 3,
    bpm: 112,
    question: "Which version brings the first idea back exactly in bar 3?",
    cue: "Give the opening leap a name. Say it every time that shape comes round.",
    quietCue: "Give the opening leap a name. Recall the name each time that shape comes round.",
    explain:
      "The first bar leaps up and back. When you hear that shape again after the three descending notes, the opening has returned. In the other loop the descent repeats.",
    predict: "Could you recognise the opening if its last note changed?",
    transfer: "Give each distinct part of a recording a letter before transcribing each part.",
  },
  U10: {
    title: "A higher leading note",
    patterns: ["a3 e4 g4 a4", "a3 e4 g#4 a4", "a3 e4 f4 a4"],
    question: "Which line ends with the smaller upward step?",
    cue: "Listen for the last A. Sing just the sound before it and slide to that A.",
    quietCue: "Listen for the last A. Trace the sound before it and slide a finger to that A.",
    explain: "Raising G to G♯ in A minor brings it a half step away from A. G to A is a whole step.",
    predict: "Sing a wider jump into A, starting from F.",
    quietPredict: "Trace a wider jump into A, starting from F.",
    transfer:
      "In your own minor phrase try both forms of the seventh. Which ending pulls you back more strongly?",
  },
  U11: {
    title: "A blues inflection",
    patterns: ["c4 eb4 [f4 g4] c5", "c4 eb4 [gb4 g4] c5", "c4 eb4 [f4 gb4 g4] c5"],
    sound: "cleangtr",
    bpm: 80,
    question: "Which guitar line squeezes the two quick notes closer together in pitch?",
    cue: "Slow the third beat down in your head. Can you hear the first short note rubbing against the next one?",
    explain:
      "The two short notes last the same time in both versions. G♭ to G is the half step from the blue fifth up to the fifth in C.",
    predict: "What happens when F, G♭ and G all fit into the third beat?",
    transfer: "Find a held note in your riff and approach it from a half step below.",
  },
  U12: {
    title: "Sevenths against a held shape",
    patterns: ["[c4,e4,g4] [c4,e4,g4,bb4]", "[c4,e4,g4] [c4,e4,g4,b4]", "[c4,e4,g4] [c4,e4,g4,a4]"],
    question: "Which added note sits closer to the C above it?",
    cue: "Sing the top G of the first chord. Match the note that appears above it.",
    quietCue: "Pick out the top G of the first chord. Match the note that appears above it.",
    explain:
      "Adding B to C major gives Cmaj7. Lower it a half step to B♭ for C7. All three lower notes stay put.",
    predict: "How does the sound change if you add A instead?",
    transfer: "Compare the highest voice first when two chords share the same bass.",
  },
  "U12.L02": {
    title: "One seventh, two places",
    patterns: ["[g3,b3,f#4] [g3,b3,f#4]", "[g3,b3,f#4] [g3,b3,f4]", "[g3,b3,f4] [g3,b3,f#4]"],
    sound: "vibes",
    cue: "Keep G in mind. Listen for the top note moving farther below the next G.",
    question: "Which pair ends with a dominant seventh chord?",
    explain:
      "The seventh falls from F♯ to F over G and B. Gmaj7 becomes G7. Try following that F down to E over C.",
    predict: "Does the upward move from F to F♯ give the same pull toward C?",
    transfer: "Put the seventh below the third. Listen for the same change in its new register.",
  },
  U13: {
    title: "An early entry",
    patterns: ["bd hh sd hh", "bd [hh sd] ~ hh", "bd hh [~ sd] hh"],
    sound: "drums",
    bpm: 78,
    question: "Which snare lands just before beat 3?",
    cue: "Say “one and two and three and four and”. Hear the little crack of the snare against those syllables.",
    quietCue:
      "Count “one and two and three and four and” in your head. Hear the little crack of the snare against those syllables.",
    explain:
      "The brackets split beat 2 in half. The snare in [hh sd] comes on “and”, with a rest where beat 3 would sound.",
    predict: "Where will a snare in the second half of beat 3 land?",
    transfer: "Before moving a syncopated note, mark the beat it leans towards.",
  },
  "U13.L04": {
    title: "A step into the downbeat",
    meter: "6/8",
    bpm: 64,
    bars: 2,
    patterns: [
      "<[a4@3 ~ ~ ~] [b4 c5 ~ a4@3]>",
      "<[a4@3 ~ ~ b4] [~ c5 ~ a4@3]>",
      "<[a4@3 ~ b4 ~] [~ c5 ~ a4@3]>",
    ],
    sound: "piano",
    question: "Which loop brings the second note in one tick before bar two?",
    cue: "Feel two beats in a bar, three ticks in each beat. Count 1-la-li, 2-la-li. Is the next note on the last li or on the next 1?",
    explain:
      "On the last tick, B leads into bar two as a pickup. In the other loop it falls exactly on the first beat of bar two.",
    predict: "Where will the pickup land if it moves another tick earlier?",
    transfer:
      "Write two bars of six ticks each. Slide one short note across the bar line by swapping it with a rest.",
  },
  "U13.L06": {
    title: "A rolling backbeat",
    meter: "12/8",
    bpm: 72,
    sound: "drums",
    patterns: [
      "bd ~ ~ sd ~ ~ bd hh ~ sd ~ ~",
      "bd ~ ~ sd ~ ~ bd ~ hh sd ~ ~",
      "bd ~ hh sd ~ ~ bd ~ hh sd ~ ~",
    ],
    question: "In which loop does the tick lead straight into the last snare?",
    cue: "Feel four beats. Divide beat three into 3-la-li, then land on 4.",
    explain: "On la the tick stays close to the kick. On li it sits right beside the next snare.",
    predict: "Where would you put a second tick to lead into both snares?",
    transfer:
      "In loop 3, a hat leads into each snare. Tap the four big beats and add the two light ticks with your other hand.",
  },
  U14: {
    title: "Dorian or natural minor",
    patterns: [
      "[d3,d4] [d3,f4] [d3,bb4] [d3,a4]",
      "[d3,d4] [d3,f4] [d3,b4] [d3,a4]",
      "[d3,d4] [d3,f4] [d3,c5] [d3,a4]",
    ],
    question: "Which third beat has the higher melody note above the repeated D?",
    cue: "Match the last high note A and hear the distance down to it from the note before.",
    explain:
      "Over D, B is the natural sixth in Dorian. B♭ is the lower sixth in natural minor. Both melodies pass through F.",
    predict: "Hear the effect of replacing the sixth with the seventh, C.",
    transfer:
      "Loop just the home note and a short phrase. Change one scale degree and listen for a colour you want to keep.",
  },
  U15: {
    title: "Pull towards a new chord",
    patterns: [
      "[c4,e4,g4] [d4,f4,a4] [g3,b3,d4,g4] [c4,e4,g4]",
      "[c4,e4,g4] [d4,f#4,a4] [g3,b3,d4,g4] [c4,e4,g4]",
      "[c4,e4,g4] [d4,f#4,a4,c5] [g3,b3,d4,g4] [c4,e4,g4]",
    ],
    bpm: 76,
    question: "Which second chord contains a note a half step below G?",
    cue: "Sing G over the first three chords. In one version a note in chord two almost meets it.",
    quietCue:
      "Keep G in mind over the first three chords. In one version a note in chord two almost meets it.",
    explain:
      "F♯ makes D major point to G. In C major this is a secondary dominant, V of V. F natural makes D minor.",
    predict: "What extra pull will you hear with a seventh added to D major?",
    transfer: "Take a chord you want to emphasise and try its own dominant just before it.",
  },
  U16: {
    title: "Borrow a minor chord",
    patterns: [
      "[c4,e4,g4] [f3,a3,c4] [c4,e4,g4] ~",
      "[c4,e4,g4] [f3,ab3,c4] [c4,e4,g4] ~",
      "[c4,e4,g4] [f3,ab3,c4,d4] [c4,e4,g4] ~",
    ],
    bpm: 78,
    question: "Which middle chord lowers its middle note?",
    cue: "Sing A in the middle chord. Listen for the version where the piano slips half a step below your voice.",
    quietCue:
      "Imagine A in the middle chord. Listen for the version where the piano slips half a step below that A.",
    explain:
      "The bass still goes C, F, C. Taking A down to A♭ turns F major into F minor, borrowed from C minor.",
    predict: "Listen for the extra note D on the borrowed chord.",
    transfer: "Keep the bass and melody in your loop. Try changing one inner voice by half a step.",
  },
  "U16.L03": {
    title: "One step before home",
    patterns: ["[d4,f#4] [d4,f#4] [c#4,e4] ~", "[d4,f#4] [d4,f4] [c#4,e4] ~", "[d4,f4] [d4,f#4] [c#4,e4] ~"],
    sound: "cleangtr",
    bpm: 76,
    cue: "Imagine A under every pair. Follow the top string over the first three beats.",
    question: "Where does the upper string fall twice by a half step?",
    explain:
      "F♯, F, E. The lower string waits on D until the final move to C♯. With A as home you hear D major, D minor, A major.",
    predict: "If you hear D minor first, where does the upper string turn around?",
    transfer: "Try both approaches over an A bass. Leave a space to hear where the line settles.",
  },
  U17: {
    title: "A new home",
    patterns: [
      "<[[c4,e4,g4] [f3,a3,c4]] [[g3,b3,d4,f4] [c4,e4,g4]]>",
      "<[[c4,e4,g4] [f3,a3,c4]] [[d3,f#3,a3,c4] [g3,b3,d4]]>",
      "<[[c4,e4,g4] [f3,a3,c4]] [[e3,g#3,b3,d4] [a3,c4,e4]]>",
    ],
    bars: 2,
    question: "Which ending lands on a different chord from the opening?",
    cue: "Hold C through both bars. Does the final chord make it sound settled, or can you hear G as a new resting point?",
    explain:
      "G7 to C confirms the opening key. D7 to G briefly points to G as home. You need to hear what follows to tell whether the key has changed for good.",
    predict: "Sing the bass note you expect after E7.",
    quietPredict: "Predict the bass note after E7.",
    transfer:
      "Mark each arrival in the music. Look for more evidence in the next phrase before naming a key change.",
  },
  J1: {
    title: "Hear the ii–V–I",
    patterns: [
      "[d3,f3,c4] [g2,f3,b3] [a2,g3,c4] ~",
      "[d3,f3,c4] [g2,f3,b3] [c3,e3,b3] ~",
      "[d3,f3,c4] [g2,f3,b3] [c3,e3,a3] ~",
    ],
    question: "Which ending lets the middle voice slip down from F to E?",
    cue: "Match the F on the first two chords. In one ending it drops a half step while the high B stays put.",
    explain:
      "F stays through Dm7 and G7, then resolves down to E over C. These three-note shapes omit the fifth of each chord.",
    predict: "What if the top voice ends on A instead of B over C?",
    transfer:
      "Write just roots, thirds and sevenths for a progression. Sing one inner voice all the way through.",
    quietTransfer:
      "Write just roots, thirds and sevenths for a progression. Follow one inner voice all the way through.",
  },
  J2: {
    title: "Turn a cadence minor",
    patterns: [
      "[b2,d3,f3,a3] [e3,g#3,d4] [a2,c#3,g3] ~",
      "[b2,d3,f3,a3] [e3,g#3,d4] [a2,c3,g3] ~",
      "[b2,d3,f3,a3] [e3,g#3,d4] [a2,c3,f#3] ~",
    ],
    question: "Which final chord is minor?",
    cue: "Follow the low A at the end and listen just above it for C or C♯.",
    explain:
      "After B half-diminished and E7, the bass lands on A. C natural gives the minor third of Am7. C♯ gives the major third of A7.",
    predict: "How does a sixth sound in place of the minor seventh in the final chord?",
    transfer: "Check the third of the arrival chord by itself before naming its colour.",
  },
  J3: {
    title: "Walking into a chord",
    patterns: ["c3 e3 g3 g2", "c3 e3 g3 b2", "c3 e3 g3 db3"],
    question: "Which last bass note sits just below the first note?",
    cue: "Hum the opening C through the final beat. Imagine the bass coming back to C on the next beat.",
    quietCue:
      "Keep the opening C in mind through the final beat. Imagine the bass coming back to C on the next beat.",
    explain: "B2 leads into C3 by a rising half step. G2 comes back by a fourth.",
    predict: "Can you approach the same C from a half step above?",
    transfer: "Write the next downbeat first. Choose a step into it and fill the space that comes before.",
  },
  J4: {
    title: "Follow a turnaround",
    patterns: ["c3 a2 d3 c3", "c3 a2 d3 g2", "c3 a2 d3 db3"],
    question: "Which bass line traces the roots of I–vi–ii–V in C?",
    cue: "Name the first three roots, then listen for a drop from the third root down to G.",
    explain: "C, A, D, G form the turnaround. Returning to C on beat 4 closes the loop one beat earlier.",
    predict: "How will D♭ on the last beat change the return to C?",
    transfer: "Mark just the last four roots of a phrase, then play into the next first beat.",
  },
  J5: {
    title: "A tritone substitution",
    patterns: [
      "[d3,f3,c4] [g2,f3,b3] [c3,e3,b3] ~",
      "[d3,f3,c4] [db3,f3,b3] [c3,e3,b3] ~",
      "[d3,f3,c4] [db3,f3,b3] [c3,e3,a3] ~",
    ],
    question: "Which bass walks down in half steps?",
    cue: "Trace the bottom notes D to C. Ignore the high F and B that both middle chords share.",
    explain:
      "G7 and D♭7 share two sounding pitches, F and B. B is written C♭ in D♭7. The substitute puts D♭ between D and C.",
    predict: "Keep the substituted bass. Can you hear the top voice move down at the end?",
    transfer:
      "Try two bass lines under the same guide tones. Check whether the altered bass fits the melody.",
  },
  R1: {
    title: "Straight and swung pairs",
    patterns: [
      "[bd hh] [sd hh] [bd hh] [sd hh]",
      "[bd ~ hh] [sd ~ hh] [bd ~ hh] [sd ~ hh]",
      "[bd ~ ~ hh] [sd ~ ~ hh] [bd ~ ~ hh] [sd ~ ~ hh]",
    ],
    sound: "drums",
    bpm: 80,
    question: "Which hi-hat waits longer after each drum before it enters?",
    cue: "Tap along with the kick and snare. Notice which tick comes closer to the next tap.",
    explain:
      "With three slots to a beat, the last slot starts two thirds of the way through. With two slots it enters halfway through.",
    predict: "If you wait for the last of four slots, where will that place the tick?",
    transfer: "Choose one offbeat and try it straight and swung against the same pulse.",
  },
  R2: {
    title: "Nine ticks, three beats",
    meter: "9/8",
    patterns: ["bd hh bd hh bd hh hh hh hh", "bd hh hh bd hh hh bd hh hh", "bd hh hh hh bd hh hh bd hh"],
    sound: "drums",
    bpm: 90,
    bars: 2,
    question: "Which loop puts a low drum on each of three evenly spaced beats?",
    cue: "Keep three steady taps against the nine sounds. Can you fit two ticks after each low drum?",
    explain:
      "In 9/8 you can hear three large beats, each made of three eighth notes. The low drum marks those beats on counts 1, 4 and 7.",
    predict: "How will it feel if the last two low drums both move one tick later?",
    transfer: "Write a bass note on each large beat, then move one note to the last tick before its beat.",
  },
  "R2.L01": {
    title: "Five beats in two groups",
    meter: "5/4",
    bpm: 128,
    bars: 2,
    patterns: ["d3 a3 d3 a3 a3", "d3 a3 a3 d3 a3", "d3 a3 a3 a3 d3"],
    sound: "cleangtr",
    question: "Which riff puts the group of three first?",
    cue: "Tap five equal beats. Start a new group when the guitar drops to the lower D.",
    explain: "D on beats 1 and 4 groups five beats as 3 + 2. Playing D on beats 1 and 3 turns it into 2 + 3.",
    predict: "If the second low D waits until beat 5, how soon will the next low note follow it?",
    transfer: "Sing a three-beat idea followed by a two-beat reply. Reverse the order in Strudel.",
    quietTransfer: "Tap a three-beat idea followed by a two-beat reply. Reverse the order in Strudel.",
  },
  "R2.58": {
    title: "Five ticks, two notes",
    meter: "5/8",
    bpm: 180,
    bars: 2,
    sound: "cleangtr",
    patterns: ["d4 ~ ~ a4 ~", "d4 ~ a4 ~ ~", "d4 ~ a4 ~ f4"],
    question: "Which loop starts with the shorter gap?",
    cue: "Trace five ticks twice. Count from the lower note up to the higher one, then back down to the next low note.",
    explain: "Two ticks followed by three puts A on tick 3. Three followed by two puts it on tick 4.",
    predict: "What would a third note just before the next downbeat do?",
    transfer: "The last F leads back to D. Can you keep tapping the two groups across that extra note?",
  },
  "R2.L02": {
    title: "Group seven pulses",
    meter: "7/8",
    patterns: ["bd hh hh bd hh bd hh", "bd hh bd hh bd hh hh", "bd hh bd hh hh bd hh"],
    sound: "drums",
    bpm: 184,
    question: "Which group of seven ends with the longest gap between low hits?",
    cue: "Count each low drum as the start of a group. Keep counting the ticks after the last low drum right up to the next one.",
    explain:
      "Two short groups then a long one make 2 + 2 + 3. Starting with the longer group gives 3 + 2 + 2. Seven pulses fit in either loop.",
    predict: "Can you tap a long group in the middle?",
    transfer: "Write accents on the starts of the groups you hear before filling in the subdivisions.",
    bars: 2,
  },
  "R2.L03": {
    title: "Two big beats in six",
    meter: "6/8",
    bpm: 76,
    bars: 2,
    patterns: ["hh hh hh hh hh hh", "hh hh hh hh hh hh", "hh hh hh hh hh hh"],
    settings: [
      '.gain(".8 .18 .8 .18 .8 .18")',
      '.gain(".8 .18 .18 .8 .18 .18")',
      '.gain(".8 .18 .18 .18 .18 .8")',
    ],
    sound: "drums",
    question: "Which loop feels like two steady sways, with three ticks in each?",
    cue: "Tap only the loud ticks. Count how many quiet ones come between them.",
    explain:
      "The loud ticks on 1 and 4 give two groups of three in 6/8. Accenting every other tick gives three groups of two over the same six ticks.",
    predict: "Keep swaying twice. How will it feel if the second accent moves all the way to tick 6?",
    transfer: "Keep two low notes steady in a bar. Write a higher part in three groups of two over them.",
  },
  "R2.98": {
    title: "Nine in threes",
    meter: "9/8",
    bpm: 60,
    bars: 2,
    sound: "vibes",
    patterns: ["g4 ~ ~ e4 ~ c4 ~ ~ ~", "g4 ~ ~ e4 ~ ~ c4 ~ ~", "g4 ~ ~ e4 ~ ~ ~ c4 ~"],
    question: "Which line spaces the three notes evenly?",
    cue: "Think 1-la-li, 2-la-li, 3-la-li. Tap three beats through both bars. Does the last note line up with your third tap?",
    explain: "The last note falls on 2 li or on 3. Only 1, 2, 3 gives three equal gaps around the loop.",
    predict: "What if the last note came one tick after 3?",
    transfer: "The final note lands on 3 la. Try keeping all three beats even under it.",
  },
  "R2.98i": {
    title: "Nine in uneven groups",
    meter: "9/8i",
    bpm: 180,
    bars: 2,
    sound: "drums",
    patterns: ["bd ~ ~ hh ~ hh ~ sd ~", "bd ~ hh ~ hh ~ sd ~ ~", "bd ~ hh ~ ~ hh ~ sd ~"],
    question: "Which loop leaves the longest gap after the snare?",
    cue: "Count nine ticks in each bar. How many ticks pass from the sharp snare to the next low kick?",
    explain: "The long group comes last in 2+2+2+3. The snare on tick 7 is followed by two silent ticks.",
    predict: "How would 2+3+2+2 change the two hats?",
    transfer:
      "Loop 3 puts three ticks between the two hats. Move that long gap back to the end of the bar and tap both versions.",
  },
  R3: {
    title: "Space out three hits",
    patterns: ["bd ~ bd ~ bd ~ ~ ~", "bd ~ ~ bd ~ ~ bd ~", "bd ~ ~ bd ~ bd ~ ~"],
    sound: "drums",
    bars: 2,
    bpm: 86,
    question: "Which pattern has its shortest gap just before it repeats?",
    cue: "Count eight even pulses from the first low hit. Start again at one on each new hit. Where do you only get to two?",
    explain:
      "The last drum in 3 + 3 + 2 lands on the seventh pulse. There are only two pulses left before the loop comes round.",
    predict: "Move the short gap to the middle. Which drum needs to come earlier?",
    transfer: "Keep the total pulse count steady and rotate the same groups under a melody.",
  },
  A1: {
    title: "Filter a sound",
    patterns: ["c3 g3 eb3 ~", "c3 g3 eb3 ~", "c3 g3 eb3 ~"],
    sound: "sawtooth",
    settings: [".lpf(350)", ".lpf(4200)", ".lpf(1100)"],
    question: "Which loop has a brighter, buzzier edge?",
    cue: "Follow the high buzz around the pitch of each note. Sing the low line to check it stays the same.",
    quietCue:
      "Follow the high buzz around the pitch of each note. Trace the low line to check it stays the same.",
    explain:
      "A low-pass filter lets more high frequencies through at 4200 Hz than at 350 Hz. The three written pitches stay the same.",
    predict: "How bright will the same phrase sound with the cutoff between those values?",
    transfer: "Choose one line and darken it. Listen for space that opens up for another part.",
  },
  A2: {
    title: "Move the accent",
    patterns: ["hh hh hh hh", "hh hh hh hh", "hh hh hh hh"],
    sound: "drums",
    settings: ['.gain("0.8 0.22 0.22 0.22")', '.gain("0.22 0.22 0.8 0.22")', '.gain("0.22 0.8 0.22 0.8")'],
    question: "Which pattern puts the loudest tick on beat 3?",
    cue: "Tap a steady four twice. Say the number of the beat that jumps out at you.",
    quietCue: "Tap a steady four twice. Hold up the number of the beat that jumps out at you.",
    explain:
      "The hi-hat plays on every beat. Only the gain moves. The higher value brings a single tick to the front.",
    predict: "What does it feel like if both 2 and 4 jump out?",
    transfer: "Try quietening the sounds around your melody instead of turning the melody up.",
    bars: 2,
  },
} satisfies Record<string, Contrast>;

export type Topic = keyof typeof contrasts;
export const topics = Object.keys(contrasts) as Topic[];

export function earTempo(entry: Contrast, slow = false): number {
  return Math.round((entry.bpm ?? 92) * (slow ? 0.75 : 1));
}

export function earCode(entry: Contrast, version: Version, slow = false): string {
  const pattern = entry.patterns[version];
  const voice =
    entry.sound === "drums" ? `s("${pattern}")` : `note("${pattern}").s("${entry.sound ?? "piano"}")`;
  const level =
    entry.sound === "sawtooth" ? ".gain(.23)" : entry.sound === "drums" ? ".gain(.72)" : ".gain(.53)";
  return (
    `${tempoLine(earTempo(entry, slow), entry.meter ?? "4/4")}\n${entry.sound === "drums" ? "drums" : "keys"}: ` +
    voice +
    (entry.settings?.[version] ?? "") +
    (entry.settings?.[version].startsWith(".gain") ? "" : level)
  );
}
