// The question comes first. The same music can be heard and read in
// Strudel once the learner commits to a reading or flips the card.
import { defineDeck, type FactCardDef, type MeterId } from "@oak/content-kit";

function division(
  id: string,
  meter: MeterId,
  score: string,
  pattern: string,
  question: string,
  answer: number,
  why: string,
): FactCardDef {
  const count = meter === "6/8" ? 2 : 4;
  const word = ["zero", "one", "two", "three", "four", "five", "six"][answer] as string;
  return {
    id: `fact.division.${id}`,
    prompt: { text: `${question} Write one number.` },
    answer: { text: [String(answer)] },
    accept: [{ text: [word] }, { text: [word.charAt(0).toUpperCase() + word.slice(1)] }],
    example: {
      meter,
      score,
      bpm: 80,
      bars: 1,
      code: `setcpm(80/${count})\nmel: note("${pattern}").s("piano")\nhats: s("hh*${count}").gain(.25)`,
      why,
    },
  };
}

export const DIVISIONS = defineDeck({
  id: "deck.rhy.divisions",
  title: "Read the beat",
  unlock: { skill: "N09", lesson: "U13.L05" },
  newPerDay: 1,
  fastRtMs: 8000,
  answer: "text",
  cards: [
    division(
      "first-three",
      "4/4",
      "E4:4 G4:8 A4:8 G4:8t E4:8t D4:8t C4:4",
      "e4 [g4 a4] [g4 e4 d4] c4",
      "On which beat does the piano play a triplet?",
      3,
      "Beat 2 divides in two. Beat 3 fits G, E and D into the same space. Tap with the four quiet hats.",
    ),
    division(
      "two-groups",
      "6/8",
      "G4:8 A4:8 B4:8 C5:4.",
      "[g4 a4 b4] c5",
      "Count in dotted quarters. How many beats are in this bar?",
      2,
      "The first three eighth notes fill one beat. The dotted quarter fills the other. Hear the second hat land on C.",
    ),
    division(
      "held-at-end",
      "12/8",
      "C4:4. E4:4 G4:8 A4:8 G4:8 E4:8 C4:4.",
      "c4 [e4@2 g4] [a4 g4 e4] c4",
      "How many notes begin on the third dotted-quarter beat, including its subdivisions?",
      3,
      "Give each group of three eighths a single tap. A, G and E share the third tap. Hold the final C through the fourth.",
    ),
    division(
      "two-not-three",
      "4/4",
      "C4:8t D4:8t E4:8t G4:4 E4:4 D4:8 C4:8",
      "[c4 d4 e4] g4 e4 [d4 c4]",
      "Which beat divides into two equal parts?",
      4,
      "The little 3 over the first group means three notes in one beat. Only the last beat divides into a pair.",
    ),
    division(
      "long-short",
      "6/8",
      "D4:4 E4:8 F4:8 E4:8 D4:8",
      "[d4@2 e4] [f4 e4 d4]",
      "How many eighth-note lengths does the first D last?",
      2,
      "D takes the first two thirds of the beat. E gets the last third. The second hat lands on F.",
    ),
    division(
      "rest",
      "12/8",
      "G4:4. r:8 E4:8 D4:8 C4:4. G4:8 A4:8 G4:8",
      "g4 [~ e4 d4] c4 [g4 a4 g4]",
      "Which dotted-quarter beat begins with a rest?",
      2,
      "The second hat plays alone for an eighth. E and D fill the two remaining slots before C arrives on beat 3.",
    ),
    division(
      "count-groups",
      "4/4",
      "G4:8 F4:8 E4:8t D4:8t C4:8t D4:4 E4:8t F4:8t G4:8t",
      "[g4 f4] [e4 d4 c4] d4 [e4 f4 g4]",
      "How many beats contain triplets?",
      2,
      "The line falls in three on beat 2 and climbs in three on beat 4. In Strudel each bracket fills one beat of four.",
    ),
    division(
      "last-entry",
      "6/8",
      "C4:4. r:8 G4:4",
      "c4 [~ g4@2]",
      "Count the six eighth-note slots from 1. In which slot does G begin?",
      5,
      "C fills slots 1 to 3. Slot 4 belongs to the rest. Start G just after the second hat and hold it through slot 6.",
    ),
  ],
});

function suspension(
  id: string,
  question: string,
  answer: string,
  alternatives: string[],
  first: string,
  second: string,
  why: string,
): FactCardDef {
  const chord = (s: string) => `[${s.split(" ").join(",")}]`;
  if (answer === "sus" || answer === "add") {
    const more = [answer, ...alternatives].flatMap((a) => [
      a.toUpperCase(),
      a.charAt(0).toUpperCase() + a.slice(1),
    ]);
    alternatives = [...alternatives, ...more];
  }
  return {
    id: `fact.suspension.${id}`,
    prompt: { text: question },
    answer: { text: [answer] },
    ...(alternatives.length ? { accept: alternatives.map((a) => ({ text: [a] })) } : {}),
    example: {
      meter: "4/4",
      bpm: 84,
      bars: 1,
      code: `setcpm(84/4)\nchords: note("${chord(first)} ${chord(second)}").s("piano").gain(.55)`,
      why,
    },
  };
}

export const SUSPENSIONS = defineDeck({
  id: "deck.chd.suspensions",
  title: "Suspended or added?",
  unlock: { skill: "C09", lesson: "J1.L02" },
  newPerDay: 1,
  fastRtMs: 7000,
  answer: "text",
  cards: [
    suspension(
      "c-sus",
      "Over C you play C, F and G. Is the fourth suspended or added? Write sus or add.",
      "sus",
      ["sus4", "suspended"],
      "c4 f4 g4",
      "c4 e4 f4 g4",
      "There’s no third in the first chord. E joins F in the second chord. Listen for the two notes a half step apart.",
    ),
    suspension(
      "g-add",
      "Above G, the piano plays B, C and D. What does the C do? Write sus or add.",
      "add",
      ["add4", "added"],
      "g3 b3 c4 d4",
      "g3 c4 d4",
      "B, the third of G, is there beside C. Then B drops out and the added fourth becomes a suspension.",
    ),
    suspension(
      "f-resolve",
      "You play Fsus4. Move its fourth down to make F major. Which note do you land on? Write a letter name.",
      "A",
      [],
      "f3 bb3 c4",
      "f3 a3 c4",
      "B♭ goes down a half step to A. Keep F and C still and sing just that inner voice.",
    ),
    suspension(
      "d-sus",
      "Your D7 chord is D, F♯, A and C. You add G. Which note must leave to make D7sus4? Write the note name with # if needed.",
      "F#",
      ["F sharp", "F Sharp"],
      "d4 f#4 g4 a4 c5",
      "d4 g4 a4 c5",
      "Take out F♯, the major third. G stays and C still gives the chord its seventh.",
    ),
    suspension(
      "c-added",
      "From C7sus4, add the major third while the fourth stays. Which pitch joins the chord? Write a letter name.",
      "E",
      [],
      "c4 f4 g4 bb4",
      "c4 e4 f4 g4 bb4",
      "E returns below F. B♭ stays in both chords. Listen for the half step inside the second voicing.",
    ),
    suspension(
      "g-seventh",
      "Your G7 voicing changes to G, C, D and F. How would you describe the fourth? Write sus or add.",
      "sus",
      ["sus4", "suspended"],
      "g3 c4 d4 f4",
      "g3 b3 c4 d4 f4",
      "C stands in for B. Restore the third while C rings and the chord has an added fourth.",
    ),
    suspension(
      "f-added",
      "A pianist plays F, A, B♭ and C. How would you describe B♭? Write sus or add.",
      "add",
      ["add4", "added"],
      "f3 a3 bb3 c4",
      "f3 bb3 c4",
      "B♭ sounds alongside A, the third. The second voicing leaves out A to make Fsus4.",
    ),
    suspension(
      "a-sus",
      "Start with A, C♯ and E. Replace the third to play Asus4. Which pitch replaces C♯? Write a letter name.",
      "D",
      [],
      "a3 c#4 e4",
      "a3 d4 e4",
      "C♯ rises to D while A and E stay. Sing D back down a half step to return to A major.",
    ),
  ],
});
