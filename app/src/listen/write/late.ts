import { notes } from "./lines.ts";
import type { WritingStudy } from "./types.ts";

export const late: WritingStudy[] = [
  {
    unit: "U10",
    name: "One step into D",
    part: "acoustic guitar",
    ...notes("gtr", "acgtr", ".gain(.75).room(.15)", [
      "<[d5 ~ f5 c5] [a4 ~ e5 c#5]>",
      "<[f5 d5 c5 ~] [e5 g4 ~ c#5]>",
      "<[a4 [c5 d5] ~ f4] [e4 ~ a4 c#5]>",
      "<[~ d5 c5 a4] [g4 [a4 e5] ~ c#5]>",
      "<[c5 [a4 f4] d5 ~] [e5 ~ g4 c#5]>",
      "<[d5@2 [f5 e5] c5] [a4 g4 a4 c#5]>",
    ]),
    cue: "Find D in the first bar. When the guitar stops, sing that D again. How far is it from the last note?",
    quietCue:
      "Find D in the first bar. When the guitar stops, recall that D. How far is it from the last note?",
    hint: "Find the two different Cs, one in each bar. Test each one against the bass before you write the sharp sign.",
    reply:
      "Try C (c5) in both bars, then C♯ (c#5) in both. Sing D after each version. Which ending pulls you back to D more strongly?",
    quietReply:
      "Try C (c5) in both bars, then C♯ (c#5) in both. Imagine D after each version. Which ending pulls you back to D more strongly?",
  },
  {
    unit: "U11",
    name: "A passing blue",
    part: "electric guitar",
    ...notes("gtr", "crunch", ".swingBy(1/3,4).gain(.68)", [
      "<[a4 ~ [d5 eb5] e5] [g5 e5 ~ c5]>",
      "<[e5 [c5 d5] ~ e5] [[eb5 d5] c5 ~ a4]>",
      "<[g4 ~ [c5 a4] d5] [[e5 eb5] d5 ~ c5]>",
      "<[d5 [eb5 e5] ~ g5] [e5 c5 a4 ~]>",
      "<[c5 e5 [g5 e5] ~] [[e5 eb5] d5 ~ a4]>",
      "<[~ [a4 c5] d5 [eb5 e5]] [g5 ~ a4 g4]>",
    ]),
    cue: "Sing the line. Find the short note between D and E. Does the guitar squeeze past it on the way up or on the way down?",
    quietCue:
      "Trace the line. Find the short note between D and E. Does the guitar squeeze past it on the way up or on the way down?",
    hint: "Use eb5 for the blue note. Put two quick notes inside one pair of brackets. The swing setting delays the second one for you.",
    reply: "Answer in the opposite direction. Keep the blue note short and land on A.",
  },
  {
    unit: "U12",
    name: "Two colours of seven",
    part: "vibraphone",
    ...notes("mel", "vibes", ".gain(.72).room(.15)", [
      "<[bb4 g4 ~ e4] [a4 f4 ~ e4]>",
      "<[g4 ~ e5 bb4] [a4 ~ c5 e5]>",
      "<[e4 bb4 g4 ~] [a4 c5 e5 ~]>",
      "<[c5 e5 ~ bb4] [c5 e5 ~ a4]>",
      "<[e5 ~ bb4 g4] [f4 ~ a4 e5]>",
      "<[g4 [bb4 e5] ~ ~] [f5 [e5 c5] ~ ~]>",
    ]),
    cue: "Sing the first note of each bar. Hum the E you hear over each chord. Does it have the same job both times?",
    quietCue:
      "Mark the first note of each bar. Listen for E over each chord. Does it have the same job both times?",
    hint: "The bass moves from C to F. Hear C7 as C, E, G, B♭ and F major seven as F, A, C, E. The vibes leave out a note of each.",
    reply: "Replace the E over F in bar 2 with F. Sing the ending with and without that change.",
    quietReply: "Replace the E over F in bar 2 with F. Trace the ending with and without that change.",
  },
  {
    unit: "U13",
    name: "The other half of the beat",
    part: "guitar",
    ...notes("gtr", "cleangtr", ".swingBy(1/3,4).gain(.73)", [
      "<[[~ a4] c5 [~ e5] ~] [[~ a4] c5 [~ f5] ~]>",
      "<[c5 [~ a4] ~ [e5 c5]] [c5 [~ a4] ~ [f5 c5]]>",
      "<[[c5 a4] ~ [e5 ~] [~ c5]] [[c5 a4] ~ [f5 ~] [~ c5]]>",
      "<[[~ e5] c5 ~ [~ a4]] [[~ f5] c5 ~ [~ a4]]>",
      "<[a4 ~ [~ c5] e5] [a4 ~ [~ c5] f5]>",
      "<[[~ c5] [e5 a4] ~ c5] [[~ c5] [f5 a4] ~ c5]>",
    ]),
    cue: "Say “one and two and three and four and” with the kick. Catch the late syllables that get a guitar note.",
    quietCue:
      "Think “one and two and three and four and” with the kick. Catch the late syllables that get a guitar note.",
    hint: "A pair like [~ a4] places A on the swung “and”. Write the rhythm with just a4. Then listen for the one pitch that changes between bars.",
    reply:
      "Choose one late strike and move it onto an empty beat. Keep the band running and compare the two grooves.",
  },
  {
    unit: "U14",
    name: "A light over E",
    part: "marimba",
    ...notes("mel", "marimba", ".gain(.76)", [
      "<[e4 ~ g4 b4] [c#5 ~ b4 g4]>",
      "<[b4 [g4 a4] e4 ~] [d5 [c#5 b4] a4 ~]>",
      "<[g4 b4 ~ d5] [c#5 g4 ~ e4]>",
      "<[d5 b4 ~ g4] [a4 b4 c#5 ~]>",
      "<[a4 ~ e4 [g4 b4]] [d5 c#5 b4 ~]>",
      "<[g4 e4 [g4 a4] b4] [~ [b4 c#5] d5 b4]>",
    ]),
    cue: "The bass keeps returning to E. Sing the highest two pitches of the marimba slowly and test which C belongs.",
    quietCue:
      "The bass keeps returning to E. Compare the highest two pitches of the marimba slowly and test which C belongs.",
    hint: 'Try e4 as home. Compare C and C♯ above B. If you use n with .scale("E4:dorian"), the sixth degree is 5.',
    reply: "Lower every C♯ by a semitone. Solo the marimba and compare the two versions of that bar.",
  },
  {
    unit: "U15",
    name: "Brass in pairs",
    part: "horns",
    ...notes("horns", "horns", ".gain(.63)", [
      "<[a3,f4] [c4,f#4] [bb3,g4] [bb3,e4]>",
      "<[c4,f4] [a3,f#4] [bb3,g4] [g3,e4]>",
      "<[f4,a4] [f#4,a4] [g4,bb4] [e4,bb4]>",
      "<[f4,c5] [f#4,c5] [g4,bb4] [g4,e5]>",
      "<[c4,f4] [d4,f#4] [d4,g4] [c4,e4]>",
      "<[f4,a4] [f#4,c5] [g4,d5] [g4,bb4]>",
    ]),
    cue: "Two horns strike together once per bar. Sing the part that climbs in half steps through the first three chords. Is it on top?",
    quietCue:
      "Two horns strike together once per bar. Track the part that climbs in half steps through the first three chords. Is it on top?",
    hint: "Find F, F♯ and G. Follow that voice into the fourth bar before you hunt for its partner. Put each pair in brackets with a comma.",
    reply:
      "In bar two, hold the F from bar one instead of raising it. Try singing G over both versions of the approach.",
    quietReply:
      "In bar two, hold the F from bar one instead of raising it. Imagine G over both versions of the approach.",
  },
  {
    unit: "U16",
    name: "Borrowed breath",
    part: "tenor sax",
    ...notes("mel", "tenor", ".gain(.58).room(.17)", [
      "<[a4 ~ f#4 ~] [b4@3 ~] [bb4@2 ~ g4] [f#4@2 e4 d4]>",
      "<[f#4@2 ~ d4] [g4 b4@2 ~] [g4 bb4@2 ~] [a4@3 ~]>",
      "<[d5 a4@2 ~] [b4@2 ~ d5] [bb4@3 ~] [a4 f#4 d4@2]>",
      "<[a4 d5 ~ a4] [g4 b4@2 ~] [g4 bb4@2 ~] [a4@2 ~ f#4]>",
      "<[d4 f#4 a4@2] [b4@3 ~] [bb4@3 ~] [a4 d5@2 ~]>",
      "<[f#4 ~ e4 d4] [d4 g4 b4@2] [d4 g4 bb4@2] [a4@3 ~]>",
    ]),
    detail: "length",
    cue: "Tap where each sax note starts and lift your hand where it stops. Compare the long notes over G in bars two and three. How does their pitch change?",
    hint: "Place the first sax note on beat one. Write four beats in each bar. Use @2 to hold a note for two places, and ~ when the player takes a breath.",
    reply:
      "Switch the length of one long note and its neighbouring rest. Sing both versions without moving the next bar.",
    quietReply:
      "Switch the length of one long note and its neighbouring rest. Tap both versions without moving the next bar.",
  },
  {
    unit: "U17",
    name: "Room beneath the chord",
    part: "bass",
    ...notes("bass", "fingerbass", ".gain(.83)", [
      "<[f2 ~ c2 ~] [d2 ~ a1 ~] [g1 ~ b1 ~] [c2 ~ e2 ~]>",
      "<[d2 ~ a1 ~] [f2 ~ c2 ~] [g1 ~ d2 ~] [c2 ~ g1 ~]>",
      "<[f2 c2 ~ ~] [a1 f2 ~ ~] [g1 d2 ~ ~] [c2 e2 ~ ~]>",
      "<[a1 ~ c2 ~] [d2 ~ [~ a1] ~] [g1 ~ b1 ~] [c2 ~ [~ g1] ~]>",
      "<[d2 ~ ~ f2] [a1 ~ ~ c2] [g1 ~ ~ d2] [c2 ~ ~ g1]>",
      "<[a1 ~ f2 ~] [f2 ~ a1 ~] [g1 d2 ~ ~] [c2 ~ ~ e2]>",
    ]),
    cue: "Hum the two bass notes in each bar. The guitar and keys repeat in the first two bars. Does the bass give that chord a new root or a different inversion?",
    quietCue:
      "Follow the two bass notes in each bar. The guitar and keys repeat in the first two bars. Does the bass give that chord a new root or a different inversion?",
    hint: "Listen for F, D or A under the same three keys in the first two bars. The last two bars move from G to C. Find the octave of each change.",
    reply: "Trade the first two bass bars. Describe how that changes the repeated guitar line.",
  },
];
