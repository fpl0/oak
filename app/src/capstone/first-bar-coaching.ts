import type { ChecklistRow } from "./checklist.ts";

// The first session's checklist determines the next listening experiment. Each part belongs
// to the learner. We can suggest one thing to try without writing over a bar or naming a solution.
const pulse =
  "Tap four beats and count out loud. Adjust the number before `/4` in `setcpm` until the pulse fits the brief.";
const backbeat =
  "Answer the low hits with a snare. Count four slots and clap on 2 and 4. Which slots need `sd`?";
const keep =
  "Listen with the code hidden. Which moment would you want someone else to remember? Play it again and see if you still agree.";

export const firstSessionCues: Record<string, Record<string, string>> = {
  C0: {
    "snare-backbeat": backbeat,
    "hats-grid":
      "Whisper “one and two and three and four and”. Give each syllable a closed hat. Use `hh` with `*` and the number of hits.",
    "drum-lines":
      "Give two drums separate lines so you can change one while the other keeps time. Try a low kick under the snare.",
    fill: "Choose one drum line. For a four-bar fill, copy its pattern into four `[ ]` groups inside `< >`. Change a hit in the last group. Can you hear the return to beat 1?",
    meter:
      "Count how many bars pass before all the parts repeat together. A line with four different bars can carry a one-bar groove.",
    tempo: pulse,
  },
  C1: {
    "bass-range":
      "Try a low note like `c2` on the bass line. Count the octave number as part of the name. Does the riff sit clearly above it?",
    "bass-pitches":
      "Sing three low notes you can tell apart. Try one per bar inside `< >`. Which one would you bring back for bar 4?",
    "snare-backbeat": backbeat,
    "riff-phrase":
      "Hum a short shape, then sing it with one change. Give your piano two `[ ]` groups inside `< >`, one for each bar.",
    "riff-range":
      "Sing the jump from the lowest note of the riff to the highest. Bring one of them an octave closer and listen again.",
    roles:
      "Listen from the bottom up. Can you hear a pulse, a low bass line and a higher tune? Give each a line of its own.",
    bars: "Let the bass take four bars to come round. The two bars of riff can repeat while the notes underneath change.",
    tempo: pulse,
  },
  C2: {
    schema:
      "Play the four roots in order. Count six bars, one chord per bar. After the fourth chord, go back to the first.",
    cadence:
      "Pause after bar 6. Sing where you want the bass to land in bar 8. Try two routes into that note and keep the clearer one.",
    bars: "Count six bars for the loop, then two bars for the landing. Does the harmony wait until bar 8 to settle?",
  },
  C3: {
    "groove-lock":
      "Select S on both kick and bass to hear them together. Tap the kick while humming the bass. Which bass notes could start under your hand?",
  },
  C4: {
    aeolian:
      "Start from A and sing down the minor scale. Pick out the four roots of the verse before adding the other chord tones.",
    "minor-colour":
      "Hold A low. Sing the third and sixth above it in A minor. Let the tune rest on each of them once.",
    tempo: pulse,
  },
  C5: {
    sevenths:
      "Play the top of the first chord with and without its flat seventh. Listen for that same pull in the next two chords.",
    turnaround:
      "Loop the last two bars into the first. Let the final chord lean towards home and leave the arrival for bar 1.",
    swing:
      "Count a triplet on each beat. Tap the first and last syllables on the hats, then listen for the longer first gap.",
    riff: "Sing the opening rhythm on a single note. Bring it back over the next chord and listen for a note you want to move.",
  },
  C6: {
    mode: "Hold the home chord. Land on the Dorian sixth or Mixolydian flat seventh on a strong beat, then bring it back. Does home still feel steady?",
  },
  C7: {
    secondary:
      "Pick a chord away from home. Hum its root and play a dominant seventh a fifth above it just before you arrive.",
    mixture:
      "Sing the roots of the borrowed chords into home. In C, listen for two whole steps up to C. Try them first in the bass.",
  },
  "CF-A": {
    "groove-lock":
      "Play just the kick and bass. Find a shared landing you can keep when the other instruments enter.",
    bridge:
      "Hum a section that breaks away from both verse and chorus. Bring one familiar sound back as you leave the bridge.",
    duration:
      "Time one verse and chorus. Decide where a second hearing will change what the listener notices.",
  },
  JC1: {
    "ii-v":
      "Pick three landing chords. For each one, sing the roots of ii, V and I in that local key before joining the phrases.",
    bars: "Count four groups of four bars. Let one destination ring longer and listen for the next departure.",
  },
  JC2: {
    form: "Count two rounds of twelve. Play only the roots in F and sing where each round turns back to the start.",
    "one-pattern":
      "Use the same named chord pattern for bass and comping. Change one chord and listen for both players to follow it.",
    walking:
      "Play the roots on beat 1. Sing an approach on the preceding beat 4 that lands one step away. Fill beats 2 and 3 last.",
    swing:
      "Leave the bass steady. Compare straight and swung eighths on the ride and listen for the changing gap after each beat.",
  },
  JC3: {
    "a-changes":
      "Play the given A changes under the first eight bars. Sing one note you can hold through the first chord change.",
    "chord-tones":
      "Slow down. Pause on beats 1 and 3 and sing one note from the chord underneath before adding passing tones.",
  },
  JC4: {
    melody:
      "Listen to the given tune alone. Leave its rhythm and pitches in place while you change what happens underneath.",
    devices:
      "Listen to one arrival. Try changing the bass, the quality above it or the way you lead into it. Keep the tune in your ear.",
  },
  RC1: {
    "one-kick": "Count the sixteenths through the final beat. Keep a kick at the start of the next bar.",
    "one-bass": "Mute the hats. Play the bass against the kick and hear them meet on beat 1 of every bar.",
    ghosts:
      "Tap the eighths loudly, then fill the gaps with softer taps. Apply the same difference in gain to the hats.",
    "syncopated-bass":
      "Keep the downbeat. Move a later bass attack one sixteenth earlier. Compare the push against the kick.",
    tempo: pulse,
  },
  RC2: {
    clave:
      "Tap the three side, then the two side. Write both bars on `perc` and keep counting across the gap between them.",
    tresillo:
      "Count eight equal spaces in groups of three, three and two. Place a low note on the start of each group.",
    parts: "Play bass and percussion alone. Sing a chord rhythm into one of the gaps and try it on the keys.",
    montuno:
      "Clap the keys against two bars of clave. Listen for the figure to answer each side differently.",
    bars: "Count four pairs of bars. Keep the clave steady while one other part changes at the end of the phrase.",
  },
  AC1: {
    melody:
      "Sing along with the given line. Move the whole tune by an octave if you need more space for the band.",
    sound:
      "Focus on one part. Compare a dry attack with a longer room tail, or open a filter on its first note. Which fits the rhythm?",
    bars: "Follow the tune from its opening to the turn back home. Let the accompaniment run under the whole phrase.",
    tempo: pulse,
  },
  AC2: {
    rhodes: "Listen to the chord attack on `rhodes`. Hum the top voice over the decay.",
    extensions:
      "Sing a ninth or eleventh against one chord. Can you keep that pitch when the next chord arrives?",
    "voice-leading":
      "Play just the top notes of two chords. Move the second to a nearby chord tone before filling in the lower voices.",
  },
};

type Mark = Pick<ChecklistRow, "id" | "state" | "later">;

export function nextFirstBar(id: string, rows: readonly Mark[], initial: string): string {
  const cues = firstSessionCues[id];
  if (!cues || !rows.some((row) => row.state !== "unchecked")) return initial;
  for (const [rule, cue] of Object.entries(cues)) {
    if (rows.some((r) => r.id === rule && r.state === "open" && !r.later)) return cue;
  }
  return keep;
}
