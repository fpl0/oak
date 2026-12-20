// What to listen for in a "Just listen" block (the warm-up's ListenBlock, Practice's PassiveListen): one or two
// sentences per family saying where to put the ear and why it matters, so a block of examples is never just
// sounds playing. Written in the words the learner has by the family's unlock lesson (content/families.ts
// `unlock`): no term before the lesson that introduces it (content/terms.ts). Voice rules of AUTHORING §5.
import type { FamilyDef, Trial } from "@oak/api";
import { categoryLabel } from "./model.ts";
import { cellCount } from "./wave6.ts";

const BY_FAMILY: Readonly<Record<string, string>> = {
  // Rhythm
  "fam.rhy.pulse":
    "Find the steady beat under the busier parts. The kick and the snare usually spell it out; the hats are decoration on top. Nod with it before you think about tapping.",
  "fam.rhy.echo":
    "Count the beats under each rhythm and notice where every hit lands: on a count, halfway between two counts, or held across one.",
  "fam.rhy.read":
    "Count along with the first bar of clicks. Then follow the written rhythm and notice where the hits land on or between the beats.",
  "fam.rhy.count":
    "Count out loud with the hats. Start at 1 each time the strongest tick comes back. Notice which word lands with the clap.",
  "fam.rhy.meter":
    "Tap the strongest beat each time it returns. Count the beats in between. If you hear quick ticks underneath, listen for groups of two or three.",
  "fam.rhy.dictation":
    "Keep the beat going in your head and place every hit against it: on a number, on an and, or between the two.",
  "fam.rhy.syncopation":
    "Keep the beat steady in your head. A push arrives just before a beat and takes its place, so the beat itself goes quiet. Feel the groove lean forward.",
  "fam.rhy.subdivision":
    "Keep the beat, then count the even notes inside one beat: two, three or four. Three makes the beat roll; four makes it busy and tight.",
  "fam.rhy.swing":
    "Listen to the notes between the beats. Straight, they split each beat in half. Swung, the first is long and the second short, a lilt. Notice how far the lilt goes.",
  "fam.rhy.clave":
    "The pattern runs over two bars: one busier with three hits, one calmer with two. Which bar comes first is the direction every other part lines up with.",
  "fam.rhy.odd-grouping":
    "Short beats gathered in twos and threes. Follow the accents and say the groups as they pass, 1-2 and 1-2-3: the group of three feels like a small stretch.",
  "fam.rhy.groove-lock":
    "Listen to the kick and the bass only. Locked, they start together and sound like one low hit. Otherwise the bass moves between the kicks, or arrives just before them.",
  "fam.rhy.polyrhythm":
    "Two even pulses at once that meet only on beat 1. Follow one, then switch to the other. The roll you feel is the two of them rubbing against each other.",
  // Pitch, degrees, melody, intervals
  "fam.pit.match":
    "Hold the note in your head after the sound fades. Hum it back softly. If your voice starts above or below the note, slide towards it and hold it steady.",
  "fam.pit.compare":
    "Two notes each time, and one question: did the second go up, down or stay put? Let your voice follow it under your breath.",
  "fam.pit.steps":
    "Hum each pair. A half step goes to the very next key, black or white. A whole step leaves room for one key in between.",
  "fam.key.mode":
    "Find home first, then listen to the 3rd above it: bright for major, darker for minor. Other colours differ from these by one telltale note against home.",
  "fam.deg.tonic":
    "Every phrase leans on one note. Hum along and notice which note would let the music stop. That note is home.",
  "fam.deg.fet-major":
    "The key is set, then one note sounds. Feel what it does: 1, 3 and 5 can rest, the others lean toward a neighbour. Hum it, then hum your way home to 1.",
  "fam.deg.fet-minor":
    "A minor key is set, then one note. ♭3 and ♭6 give minor its shade; a raised 7 leans hard up into 1. Hum the note, then find your way home.",
  "fam.deg.fet-chromatic":
    "After the key is set, some notes come from outside it. They sound borrowed and want to move a half step: ♯4 up to 5, ♭7 down to 6.",
  "fam.deg.sing":
    "The chords set the key. Then you’ll hear the named degree on its own. Hum it back. On a singing turn, supply that note yourself after the chords.",
  "fam.deg.resolve":
    "After the chords, follow the whole line. Notice which way it moves and where it settles. On a singing turn, you hear just the starting note after the chords. Wait one beat and sing the line.",
  "fam.mel.dictation":
    "Follow the shape first: up or down, step or leap. Then fix the first note against home; the rest follow from it.",
  "fam.mel.echo":
    "After the chord, follow the tune up and down. When it stops, hear the first few notes again in your head.",
  "fam.mel.sight":
    "Follow the staff as it plays: a step moves to the next line or space, a leap skips over some. Try to hear each note just before it sounds.",
  "fam.mel.nct":
    "Listen for the notes that are not in the chord and how each one moves: walking between two chord notes, stepping away and back, or landing on the beat and leaning.",
  "fam.int.in-key":
    "Two degrees of the key. Feel the distance: a 2nd is a step, a 3rd skips one note, a 5th sounds open and bare, the octave sounds like the same note higher.",
  "fam.int.sing":
    "Listen to the two notes. Does the second move up or down, and how far? On a singing turn, you hear the first note and sing the second.",
  "fam.int.isolated":
    "No key around them, just the distance. Pin each interval to its colour: a minor 2nd grinds, a perfect 5th sounds open, the tritone hangs unresolved.",
  // Harmony and form
  "fam.chd.quality-triad":
    "Find the root and hum the 3rd above it. A major 3rd sits a half step higher than a minor 3rd. Keep listening for that difference when the notes change places.",
  "fam.chd.quality-7th":
    "Listen for the 3rd and the 7th against the root. A major 7th sits a half step below the next root. A minor 7th leaves a whole step. When the root sounds alone first, keep humming it.",
  "fam.chd.inversion":
    "Listen only to the lowest note. With the root at the bottom a chord sounds solid; with the 3rd, lighter and on the move; with the 5th, unsettled.",
  "fam.har.motion":
    "Follow the top note and the bass from chord to chord. Moving together by the same amount each time, the chords are parallel; the top note staying close while the bass moves, they are voice-led.",
  "fam.har.function":
    "Every chord has a job. Home sounds at rest, away moves off it, and tension wants to come back. Listen to how much each chord wants to move.",
  "fam.har.cadence":
    "Listen to the last two chords of each phrase. Landing on I sounds final; stopping on V sounds like a question; a turn elsewhere sounds like a surprise.",
  "fam.har.bass":
    "Let the top go and hum the lowest notes. Each one is a degree of the key: find 1 first, then measure the others from it.",
  "fam.har.sing-bass":
    "Follow the lowest notes. Notice where the line rises, falls or changes direction. Keep the first note in mind and hum the shape in your own range.",
  "fam.har.schema":
    "Each loop has its own bass shape and its own mood. Hum the bass line under each one: it usually gives the loop away.",
  "fam.har.progression":
    "Take it in layers: the bass first, then whether each chord is bright or dark, and only then the numerals.",
  "fam.har.chromatic":
    "One chord brings in a note from outside the key. Notice where that note pulls, usually a half step into the next chord.",
  "fam.har.modulation":
    "Hum home at the start, then again at the end. Is it still the same note, or has the ground moved under you?",
  "fam.frm.sections":
    "Listen for what comes back. A section that returns keeps its letter; something new gets the next one. Count the bars of each.",
  "fam.frm.blues":
    "Twelve bars in three lines of four. Listen for the move to IV in bar 5, or already in bar 2, and for V in bar 9.",
  // Jazz
  "fam.jzz.ii-v":
    "Listen for two chords that pull and a third that arrives. Where the ii–V–I lands is home, for now.",
  "fam.jzz.guide":
    "Follow only the 3rds and 7ths. From chord to chord they move by a step or not at all: a quiet line inside the harmony.",
  "fam.jzz.extension":
    "The same chord with one colour added on top. Listen above the 7th: a 9th sounds open, a ♭9 tense, a 13th warm.",
  "fam.jzz.subs":
    "Follow the bass into each arrival. Does it fall a fifth, slide down a half step or rise a whole step? Listen through the repeat if the change comes at the end.",
  // Sound and arrangement
  "fam.snd.params":
    "The notes repeat. Listen for changes in brightness, the start of each note and what you hear in the gaps.",
  "fam.snd.roles":
    "Pick out who plays what: the tune, the harmony, the low end. Where two parts sit at the same height, they blur into each other.",
};

const BY_DOMAIN: Readonly<Record<string, string>> = {
  rhythm: "Keep the beat in your head and notice where each sound lands against it.",
  pitch: "Hum along under your breath and notice where each note sits against home.",
  harmony: "Listen to the lowest notes first, then to the colour of the chords above them.",
};

/** What to listen for in a family's examples; never empty. */
export function listenFor(def: Pick<FamilyDef, "id" | "domain"> | undefined, level?: number): string {
  if (!def) return "Hear each one through and notice what changes from one to the next.";
  if (def.id === "fam.mel.dictation" && level === 1)
    return "After the chords, trace the tune with your finger. Does it keep moving in one direction, or turn partway through?";
  if (def.id === "fam.snd.params") {
    if (level === 1)
      return "The notes repeat. Does the buzz get brighter or darker in the second bar? Listen to the high sounds above each note.";
    if (level === 2)
      return "Listen to the buzz above each note. Does the whole sound get brighter or darker, or does one high sound ring out?";
    if (level === 5)
      return "Two things can change together. Listen to the start of each note, its brightness and the sound left in the gaps.";
  }
  return (
    BY_FAMILY[def.id] ??
    BY_DOMAIN[def.domain] ??
    "Hear each one through and notice what changes from one to the next."
  );
}

/** What one example of a family is called when every example is the same kind ("Note 3", not "Example 3"). */
export function exampleNoun(familyId: string): string {
  return familyId === "fam.pit.match" ? "Note" : "Example";
}

/** A text alternative for the ungraded rhythm preview. Each attack is sounded once, even across a tie. */
export function readingPreviewCounts(trial: Trial<unknown>): string | null {
  if (trial.family !== "fam.rhy.read" || trial.params.meter !== "4/4" || !trial.events.length) return null;
  const bars = Array.from({ length: Number(trial.params.bars ?? 1) }, () => [] as string[]);
  for (const { onset } of trial.events) {
    const cell = (16 * onset[0]) / onset[1];
    const bar = bars[Math.floor(cell / 16)];
    if (!bar || !Number.isInteger(cell)) return null;
    bar.push(cellCount(cell).replace("&", "and"));
  }
  return bars
    .map((hits, index) => {
      const start = bars.length > 1 ? `Bar ${index + 1}. ` : "";
      return start + (hits.length ? `Hits on ${hits.join(", ")}.` : "No new hits.");
    })
    .join(" ");
}

/**
 * The lines of a "Just listen" block, one per example. Captions are category ids ("T", "PD", "D"); the family's
 * generator turns them into the learner's words (Tonic, Predominant, Dominant), as the answer buttons do. One
 * category heard several times ("match" × 8) says nothing per line, so those examples are numbered instead.
 */
export function listenExampleLines(
  captions: readonly string[],
  familyId: string,
  generator?: string,
): string[] {
  const same = captions.length > 1 && captions.every((c) => c === captions[0]);
  return captions.map((c, i) =>
    same ? `${exampleNoun(familyId)} ${i + 1}` : `${i + 1}. ${categoryLabel(c, generator)}`,
  );
}
