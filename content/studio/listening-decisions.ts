import type { CapstoneId } from "@oak/content-kit";

// A musician's question for the last listen. Each names an audible alternative that
// the checklist cannot choose between. These are never release or mastery conditions.
export const listeningDecisions: Partial<Record<CapstoneId, string>> = {
  C0: "Tap the next downbeat after the fill. Did you know exactly where it would land? Try leaving the last part of the fill empty. Which version draws you in?",
  C1: "Follow the two-bar riff over the second pair of bars. Try one bass note in the space after the riff instead of under it. Where does the groove feel more settled?",
  C2: "Stop before bar seven. Imagine the ending, then play it. Try both routes to the final C under the same tune. Which chord makes your opening idea sound finished?",
  C3: "Listen from the end of verse two into the last chorus. Which sound tells you where you are first? Delay that entrance a beat and decide if the lift survives.",
  C4: "Find the moment the chorus turns home. Let a voice lean on G♯ before A, then try a shorter G♯. Which makes you want to hear the singer breathe?",
  C5: "Follow the riff into chorus two. Does it sound like someone repeating a point or making a new one? Try answering in the gap after the riff, then let that space stand empty.",
  C6: "Hear the colour note against the bass. Try leaving it out of the opening and bringing it in later. At what instant could you tell which mode the tune was in?",
  C7: "Sing or imagine the next note before the lift. Take out a layer just before it, then bring that layer back. Can the melody alone make the higher key feel inevitable?",
  "CF-A":
    "Where does the bridge change what the hook means? Compare the last return with the first. Try losing your biggest layer for a moment. Does the song still reach its peak where you intended?",
  JC1: "Follow your guide-tone line into the most distant key. Can you sing the arrival before you hear the root? Move one inner note to clear space for that line.",
  JC2: "Where does the second chorus answer the first? Hold back a comping attack under the head. Which version lets you follow the walking line without losing the swing?",
  JC3: "Try a new last two bars of the final A. Keep the rhythm of the opening and aim for a different chord tone. Does the head come back as a surprise or a reassurance?",
  JC4: "Find a held melody note whose meaning changed. Hear it over the old chord, then your chord. Move one inner voice. Does the tension support the melody or obscure it?",
  RC1: "Find the quietest hit that changes how you move. Take it out for one pass, then restore it. Does the next bass entrance feel early, late or just right?",
  RC2: "Keep tapping the two sides of the clave through the densest passage. Lose one layer, then restore it more quietly. What can you follow now that you missed before?",
  AC1: "Play the opening phrase of each version. Which detail beyond tempo and instrument names changes the style? Try exchanging the bass rhythms and see whether your answer holds.",
  AC2: "Listen quietly for the tune over the Rhodes. Try thinning one chord instead of turning up the lead. Which version keeps both the colour and the words you imagine?",
  X1: "Before another listen, imagine the end of a phrase. Compare your last step with the recording. Did the pitch, the length or the silence give you the most trouble? Later, answer it with a phrase of your own.",
  X2: "Find a moment where the bass moves and you are unsure whether the chord moves too. Listen first to the low line, then to a note above it that might stay still. Which finding changed your chart?",
  "CF-T":
    "Mark a return by ear before looking at the form. What changes inside that return? Keep one uncertain bar to retry tomorrow. For your arrangement, decide which detail of the recording must survive.",
};
