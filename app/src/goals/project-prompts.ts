// Read-time alternatives for prompts Oak has already saved with a sketch.
// Keep the original in the editor and backup. A learner's edited step does
// not inherit the prompt it replaced.
const prompts = new Map([
  [
    "Sing the bass line on one syllable. Find the note that leads back to the start.",
    "Trace each move of the bass with a finger. Find the note that leads back to the start.",
  ],
  [
    "Sing each root over your chords. Pick the change that pulls you home.",
    "Play the root under each chord. Pick the change that pulls you home.",
  ],
  [
    "Sing the rhythm of the opening notes, then sing a different ending.",
    "Tap the rhythm of the opening notes. Imagine a different ending and tap its rhythm.",
  ],
  [
    "Sing the opening phrase. Before you hear the answer, sing a different reply.",
    "Trace the opening phrase with a finger. Pause before the answer and imagine a different reply.",
  ],
  [
    "Tap the bass pulse and sing the first line over it. Listen for space before the next line.",
    "Tap the bass pulse and trace the first line over it. Where does the next line have room to enter?",
  ],
  [
    "Hum the first section and listen for its return. Choose a part to vary when it comes back.",
    "Tap the rhythm of the first section. Listen for its return and choose a part to vary.",
  ],
  [
    "Pick two bars you wrote down. Play them, then sing or tap the part that makes them recognisable.",
    "Pick two bars you wrote down. Play them, then tap the part that makes them recognisable.",
  ],
  [
    "Play the sketch and sing back the first three piano notes.",
    "Play the sketch. Trace the first three piano notes with a finger, then play them back in Strudel.",
  ],
  [
    "Hum a different ending. Use numbers from 0 to 7 to find it by ear.",
    "Imagine a different ending. Use numbers from 0 to 7 to find it by ear.",
  ],
  [
    "Count four beats per chord. Sing the highest note of the third chord.",
    "Count four beats per chord. Find the highest note of the third chord and play it on its own.",
  ],
]);

export function quietProjectPrompt(text: string) {
  const cue = prompts.get(text);
  if (cue) return cue;
  if (
    /^For bars \d+–\d+, sing your own reply first\. (Keep the opening phrase and rewrite the reply\. Try its rhythm on new notes, then change the last note to land on home\.|Leave the chords and bass in place\. Turn the first line into a call and write a shorter answer\.)$/.test(
      text,
    )
  )
    return text.replace("sing your own reply first", "tap the rhythm of your own reply first");
  if (
    /^In \w+ \(bars \d+–\d+\), replace one note with a rest\. Sing an answer into the space\. The first .+ stays as you wrote it\.$/.test(
      text,
    )
  )
    return text.replace(
      "Sing an answer into the space.",
      "Imagine an answer in the gap and try it in Strudel.",
    );
  return text;
}
