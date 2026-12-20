import type { KeySpec } from "@oak/content-kit";
import { toneName } from "./pitch.ts";
import { audibleNotes, type ChordTry, type PitchChoice } from "./pitch-pair.ts";
import { FOCUS_NAMES, type RecordingFocus } from "./recording-focus.ts";

/** Explain how to test the learner’s hypothesis locally. The question uses
 * only the selected cells, listening controls and audible written pitches. Never inspect a file,
 * the project name, the editor, or a stored answer. */
export function pitchPractice(
  choice: PitchChoice,
  key: KeySpec | null,
  focus: RecordingFocus,
  chord: ChordTry | null,
  paired: PitchChoice | null,
  raised = false,
  span?: Pick<ChordTry, "skipAttack" | "beats">,
) {
  const name = (midi: number) => toneName(midi, key).toLowerCase();
  const here = choice.window.label;
  const pitch = name(choice.midi);
  const length = chord ?? span;
  const settings = [
    focus === "full" ? null : FOCUS_NAMES[focus],
    length?.beats === 1 ? "one beat" : length?.beats === 2 ? "two beats" : null,
    length?.skipAttack ? "Skip the attack" : null,
    raised ? "both sounds an octave higher" : null,
  ].filter(Boolean);
  const setup = settings.length ? ` I’m listening with ${settings.join(", ")}.` : "";
  if (chord) {
    const voices = audibleNotes(chord, choice.midi).map(name);
    if (voices.length > 1)
      return {
        tryIt:
          "Mute one note for a listen, then bring it back. Choose Move on a kept note, then try it a half step lower or higher. Compare chord plays the recording, your notes, then both. Which version blends in Full sound?",
        question: `At ${here} I’m trying ${voices.join(", ")} together.${setup} How can I test one voice at a time against my recording? Give me one listening experiment, without guessing the chord for me.`,
      };
    return {
      tryIt:
        "Listen for the lowest note, then the highest. Keep one of them and change the moving note until you can hear the same gap. Mute either note to check it.",
      question: `At ${here} I’m trying ${voices[0]} as one chord tone.${setup} How can I find a second note by ear without seeing a solution?`,
    };
  }
  if (paired)
    return {
      tryIt:
        "Trace the first jump with a finger. Do your notes move in the same direction? If they do, try a wider gap, then a smaller one. Keep the one that sounds closer.",
      question: `I’m comparing ${name(paired.midi)} at ${paired.window.label} with ${pitch} at ${here}.${setup} How can I test the size and direction of that jump by ear?`,
    };
  if (focus === "low")
    return {
      tryIt:
        "Try one or two beats with Skip the attack. Compare the sustained sound with your note, then try the same note an octave away. Check the closer one in Full sound before moving on.",
      question: `I’m testing ${pitch} at ${here}.${setup} How can I tell if I have the bass in the right octave?`,
    };
  return {
    tryIt:
      "Play this step twice. Follow just one sound. Try a key you know is too high, then one that’s too low. Move them closer until you can hear the difference disappear.",
    question: `I’m testing ${pitch} at ${here}.${setup} How can I tell whether my note is higher or lower than the line I’m following?`,
  };
}
