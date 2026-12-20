import type { ToolEntry } from "@oak/content-kit";

// A small audible change to try on a first visit. The later demos already have their own cues.
const experiments: Readonly<Record<string, string>> = {
  "tb.label": "Play both parts. Change the kick on beat three to a snare. Can you still tap the hats?",
  "tb.s": "Count four beats. Swap the first and third sounds. Where is the low thump now?",
  "tb.setcpm": "Tap along at 120. Try 80 in its place and keep the four beats together.",
  "tb.mini.seq": "Swap the second and third sounds. Does the snare arrive earlier or later?",
  "tb.mini.repeat": "Change the 8 to 4. Count how many hats you hear from one kick to the next.",
  "tb.mini.rest": "Fill just the first gap with a hat. Keep counting through the other gap.",
  "tb.gain": "Move the loudest hat from beat one to beat three. Can you hear the new accent?",
  "tb.stack": "Double the hats and listen for the two kicks holding their places underneath.",
  "tb.bank": "Play the beat, then remove the bank call. Listen for a change in the snare.",
  "tb.mini.sub": "Add a third hat inside the first pair of brackets. Can you still clap with the snare?",
  "tb.mini.elongate": "Change the 3 to 1. Does the hat arrive earlier or later in the bar?",
  "tb.mini.hold": "Replace the first underscore with a crash. Listen for a second attack.",
  "tb.mini.replicate": "Change the 3 to 1. How much of the bar does the snare get now?",
  "tb.mini.alt": "Listen for the double snare every other bar. Swap the two endings.",
  "tb.label.mute": "Remove the underscore. Which part joins the kick?",
  "tb.meter.3-4": "Count one, two, three. Change the last hat to a snare and feel it lead into one.",
  "tb.meter.2-4": "Count in twos. Put two quick hats in the snare’s place. Keep your tap steady.",
  "tb.slow": "Count two bars, then change the factor to 1. When does the snare arrive?",
  "tb.fast": "Tap a steady four. Change the factor to 1 and count how many kicks fit now.",
  "tb.mini.stack": "Follow the lower notes by ear. Change just the top note of the last pair.",
  "tb.struct": "Move the gap from beat two to beat four. Keep the chords in the same order.",
  "tb.lastOf": "Hum the tune. In bar four it runs backwards. Change 4 to 2 and listen for earlier replies.",
  "tb.firstOf": "Compare the first two bars. Change 4 to 2 so the opening returns every other bar.",
  "tb.off": "Listen for the second voice just behind the first. Try a quarter-bar delay instead.",
  "tb.superimpose": "Follow the higher voice. Change the shift from 2 to 4 and compare the distance.",
  "tb.mini.maybe": "Remove the question mark. Which gaps disappear while the kick stays steady?",
  "tb.degradeBy": "Try .1, then .7. Which version leaves more air above the kick?",
  "tb.sometimesBy": "Compare 0 and 1, then try .5. Listen for a higher version of the same tune.",
  "tb.note": "Play the three Cs. Replace the highest one with the lowest and trace the new shape.",
  "tb.note.names": "Change the final C to F. Which ending sounds more settled?",
  "tb.note.accidentals": "Play the climb, then remove the sharp. Listen for two Fs at the same height.",
  "tb.note.midi": "Raise the last 60 by 12. Does it sound like the same note higher up?",
  "tb.transpose": "Try a shift of 0, then 12. Sing the same shape in both registers.",
  "tb.transpose.interval": "Try a minor third (3m) in place of the major third. Which line starts lower?",
  "tb.s.pitched": "Change the last E to C. Listen for the return to your starting note.",
  "tb.n": "Finish on 0 instead of 2. Hum each ending against the first note.",
  "tb.scale": "Change G4 to C4. Does the tune keep its shape?",
  "tb.n.range": "Change the last 7 to -7. Compare both endings with home.",
  "tb.mini.range": "Stop the climb at 4 instead of 7. Count how many notes now share the bar.",
  "tb.scale.patterned": "Replace the second tonic with F4. Sing the first note of each bar.",
  "tb.legato": "Compare .5 and 1. Listen to the gaps while tapping the same pulse.",
  "tb.arp": "Change the order to 2 1 0 1. Listen for the same chord going down first.",
  "tb.chord": "Change Am to A. Listen for the one note that brightens bar two.",
  "tb.voicing": "Follow the top note through the chords. Swap the middle two chords and listen again.",
  "tb.anchor": "Raise the anchor by an octave. Follow the top voice into the new register.",
  "tb.mode.below": "Lower the anchor to G4. Listen for the highest note of each chord.",
  "tb.dict.triads": "Replace Am with Cm. Which note moves down from the first chord?",
  "tb.add": "Swap 3 and 4 in the moving line. Hum the lowest note of each chord.",
  "tb.mode.root": "Change A3 to A4. Sing the roots while the chords move up an octave.",
  "tb.rev": "Sing what you expect before you remove the reversal. Check the first and last notes.",
  "tb.scaleTranspose": "Change 2 to -2. Which bar now starts lowest?",
  "scale.major": "Change the middle 4 to 7, or replace the second half with 5 6 7 to finish the climb.",
  "chord.triad": "Try A in place of Am. Sing the middle note of each triad.",
  "tb.room": "Compare 0 and .7. Listen to the space after the last note.",
  "tb.clip": "Try 1 in place of .3. Where did the gaps go?",
};

// A listening intention, never a spelling test. The learner may write just one part.
const prompts: Readonly<Record<string, string>> = {
  "tb.label": "Give the kick and the hats separate lines so you can change one part at a time.",
  "tb.s": "Make a four-beat loop with a low thump on one and a snare on three.",
  "tb.setcpm": "Set a four-beat bar to 120 BPM. Add a beat you can tap along with.",
  "tb.mini.seq": "Arrange four drum sounds in equal steps. Change the last one to surprise the ear.",
  "tb.mini.repeat": "Fit eight hats over two kicks using a repeat on each part.",
  "tb.mini.rest": "Write a beat with a gap just before the snare. Keep counting through the gap.",
  "tb.gain": "Keep one sound on every beat. Make just one beat stand out by changing its loudness.",
  "tb.stack": "Combine two rhythms in one named part. Can you tap each one separately?",
  "tb.bank": "Play a beat on another drum machine. Compare its snare with Oak’s usual snare.",
  "tb.mini.sub": "Split one beat into two quick hits without moving the next beat.",
  "tb.mini.elongate": "Give the first of two sounds three times as much space as the second.",
  "tb.mini.hold": "Hold a note for one extra slot. Listen for the next attack.",
  "tb.mini.replicate": "Repeat a hat three times, then give a snare one equally long slot.",
  "tb.mini.alt": "Write a beat that changes only its last hit every other bar.",
  "tb.label.mute": "Write two parts. Silence one in the code and bring it back.",
  "tb.meter.3-4": "Make a three-beat bar at 108 BPM. Let the first beat stand out.",
  "tb.meter.2-4": "Make a two-beat bar at 100 BPM. Give the two beats different sounds.",
  "tb.meter.odd": "Count seven eighths at 240 per minute. Let the accents group them in twos, then three.",
  "tb.meter.compound": "Make two big beats at 60 BPM, each split into three. Mark the second with a snare.",
  "tb.lastOf": "Write a four-bar idea. Make the last bar answer the others by reversing the tune.",
  "tb.firstOf": "Give a repeating tune a different opening once every four bars.",
  "tb.s.pitched": "Give a short tune an instrument. Compare two sounds playing the same notes.",
  "tb.const": "Write one rhythm. Give it a name and use it to play the kick and bass together.",
  "tb.set": "Write one chord progression and let it drive two parts. Check both parts change together.",
  "tb.note.names": "Write a tune with note names and octave numbers. Take it up an octave by ear.",
  "tb.note": "Use the same note name to make a melody that jumps between octaves.",
  "tb.note.midi": "Choose a note by number and return to it an octave higher.",
  "tb.note.accidentals": "Write a short climb with a sharp or flat between two natural notes.",
  "tb.n": "Count from home. Play a line that climbs by skips, then settles on its first note.",
  "tb.scale": "Choose a home note. Write a stepwise tune and move it to a new key.",
  "tb.arp": "Turn one chord into a tune. Start on its highest note.",
  "tb.chord": "Use chord symbols to move from major to minor and back.",
  "tb.voicing": "Let Strudel choose the notes of three chords. Follow one voice by ear.",
};

export function experiment(tool: ToolEntry): string {
  const cue = experiments[tool.id];
  if (cue) return cue;
  if (tool.id.startsWith("snd.drum.")) return "Change the rhythm. Can you pick out this drum on each beat?";
  if (tool.kind === "sound") return "Keep the rhythm and change the sound. Compare how each attack feels.";
  return "Play the example, change one detail and listen for the difference.";
}

export function memoryPrompt(tool: ToolEntry): string | null {
  const prompt = prompts[tool.id];
  if (prompt) return prompt;
  switch (tool.kind) {
    case "scale":
      return "Pick out the note that gives this scale its colour. Make a short tune that brings it out.";
    case "chord":
      return "Use this chord in a short progression. Sing one voice through the changes.";
    case "sound":
      return "Find this sound by ear and use it in a short pattern of your own.";
    case "tool":
      return `Focus on ${tool.concept.split(";")[0]}. Write one short part, compare it by ear and make a change of your own.`;
    default:
      return null;
  }
}

/** Keep only the pulse as scaffolding, except when setting it is the skill. */
export function memoryStart(tool: ToolEntry, code: string): string {
  if (tool.id === "tb.setcpm" || tool.id.startsWith("tb.meter.")) return "";
  const tempo = /^setcpm\([^)]+\)/.exec(code);
  return tempo ? `${tempo[0]}\n\n` : "";
}

export function hasPattern(code: string): boolean {
  return code.replace(/\/\/[^\n]*|^\s*setcpm\([^)]+\)\s*;?/gm, "").trim().length > 0;
}
