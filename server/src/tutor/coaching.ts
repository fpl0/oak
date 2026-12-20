// Pick a single teaching move from current, permitted evidence. The learner's code and grade
// are untrusted. Never interpolate either into the app's instructions, or infer a hint rung.
import type { TurnContext } from "./types.ts";

function pulseCue(meter?: string | null) {
  switch (meter) {
    case "2/4":
      return "Try a short march. Mark every second beat as the return. ";
    case "3/4":
      return "If timing is unclear, tap three beats per bar and locate the next one. ";
    case "6/8":
      return "If timing is unclear, tap two big beats and feel three subdivisions in each (1-la-li, 2-la-li). ";
    case "9/8":
      return "Try three big beats, each in three. Confirm where the nine ticks start again. ";
    case "9/8i":
      return "Call this 9/8. Try three short groups and one long one (2+2+2+3). Ask where the long gap actually falls. ";
    case "12/8":
      return "Try four big beats, each with three quiet ticks. ";
    case "5/8":
    case "7/8":
      return "Keep the eighths steady. Tap where each group begins and find the longer group by ear. ";
    case "5/4":
      return "Keep five steady quarter notes. Try 3+2 and 2+3 over them and compare the accents. ";
    default:
      return "";
  }
}

function transcriptionCue({ facts, music, grade }: TurnContext): string {
  const local = facts.transcriptionSource === "own-audio";
  const privacy = local
    ? "The recording is private. Ask what the learner hears. Never claim to hear the recording or verify its notes. "
    : "";
  if (facts.transcriptionDone)
    return (
      privacy +
      "The learner finished this project. Invite them to start a blank Strudel sketch, keep one rhythm and invent an answer. Have them listen, revise one detail and explain its effect."
    );
  const fragment =
    grade?.status === "pass" ? "Only a part may have passed. Stay with the current project. " : "";
  const pulse = pulseCue(music?.meter);
  const prefix = privacy + fragment + pulse;
  if (local)
    return (
      prefix +
      "Offer one experiment. For timing, use Loop two beats to place one attack. For pitch, use Find one note and compare before Keep this note. For bass, try Low end and check again in Full sound. For harmony, try Find one note → Build a chord. Treat named notes as guesses. Have the learner keep one voice, mute another, then test a single half-step change with Move and Compare chord. Middle notes softens the bass and treble. For short or noisy attacks try Recording length of one beat or Skip the attack. Use the settings they mention and check the result in Full sound. Ask what changed."
    );
  switch (facts.ladderLevel) {
    case 1:
      return (
        prefix +
        "Drum transcription. Tap one bar. Follow just one drum, marking hits and gaps before adding a second. Avoid pitched examples."
      );
    case 2:
      return (
        prefix +
        "Bass transcription. Trace the low line alone, tapping each entrance. Compare its direction to home before naming pitches."
      );
    case 4:
    case 5:
      return (
        prefix +
        "Transcribe one phrase. Mark the attacks first, trace the contour and test the ending by ear. Compare that cadence to the next phrase before changing any pitches."
      );
    case 3:
    case 6:
    case 8:
      return (
        prefix +
        "Transcribe in layers. Ask which layer is active if unclear. Hear the bass motion separately from the colour above it, one change at a time."
      );
    default:
      return (
        prefix +
        "Help choose a short region, mark the pulse, then compare one layer against the learner's loop. Ask what they hear."
      );
  }
}

export function coachingCue(ctx: TurnContext): string | null {
  if (ctx.kind !== "chat" && ctx.kind !== "explain" && ctx.kind !== "hint") return null;
  const { step, stepState, grade, conversation, progress } = ctx;
  if (conversation.subjectKind === "checkpoint")
    return "After the hand-in, use only shared results. Focus on one skill and give a fresh listening or writing exercise before the next attempt. Respect the displayed plan. Never reconstruct test items or infer mistakes from a shared score.";
  if (conversation.subjectKind === "drill")
    return "This set is over. If the learner shared their trials, look for one repeatable confusion. Offer a slow listening comparison and ask what to listen for on the next set. Without trials, ask which sound was hardest.";
  if (grade?.status === "error")
    return "Help isolate the first run error. Check the smallest expression before discussing its sound.";
  if (step?.kind === "sing" && progress.quiet)
    return "Quiet practice. Use an imagined note or a keyboard comparison. No mic, pitch measurement or vocal judgement.";

  if (conversation.subjectKind === "transcription") return transcriptionCue(ctx);
  const passed = step?.grading === "graded" ? stepState?.passed : grade?.status === "pass";
  if (passed && grade?.status === "pass" && grade.score < 1)
    return "An accepted take can have a small difference. Offer one optional comparison at the first flagged spot and leave the learner free to continue.";
  if (
    step?.grading === "make" ||
    (conversation.subjectKind === "capstone" && !!ctx.facts.brief) ||
    conversation.subjectKind === "sketch" ||
    conversation.subjectKind === "track"
  ) {
    if (grade?.status === "fail")
      return "Start with one required criterion that is still open. Keep the learner's musical idea intact. Treat suggestions as choices.";
    if (conversation.subjectKind === "sketch" && !passed)
      return (
        pulseCue(ctx.music?.meter) +
        "Coach one reversible comparison. If the editor is blank, help the learner hear one note, stop, change a pitch and play again. For a new answer, let them name what stays, what changes and which beat to listen for before editing. For Try chords, keep the same bass and compare its sound against both chords. For a revision, ask what they heard, then invite a reason for keeping or undoing it. Use only what the learner shares. Never assume a previous version, either chord choice or a recording is available. Leave the actual edit to them."
      );
    return passed
      ? "Move towards independence. Invite a new phrase from memory with one feature of their own idea kept and one changed. Let them choose the notes."
      : "Ask what they want the listener to notice if unclear. Set up one reversible listening comparison on their own idea. Leave the actual edit to them.";
  }
  if (passed && grade?.status !== "fail")
    return "Build independence. Ask the learner to predict, then test one variation in a fresh bar without copying. Offer a way to check it by ear.";
  if (step?.kind === "dictate" || step?.kind === "ear" || step?.kind === "listen" || step?.kind === "compare")
    return "Invite one listening pass with the code hidden. Separate rhythm from pitch or tone colour, then ask for a prediction before the next play.";
  if (step?.kind === "sing")
    return "Ask the learner to match a comfortable reference first. Use only reported pitch evidence. Missing input is not a tuning error.";
  if (step?.kind === "tap")
    return "Separate the steady pulse from the pattern. Practise a short group slowly, counting through the silent spaces.";
  if (step?.kind === "notate")
    return "Locate one landmark on the staff. Ask the learner to trace a single change and check it against the sound.";
  if (step && (stepState?.attempts ?? 0) > 1)
    return "Try another route after repeated attempts. Shrink the task to one event or beat and ask which part of the previous hint the learner could test.";
  if (step && ctx.learnerCode)
    return "Connect one visible token to one audible event. Ask for a prediction before replay. Leave the learner to decide what to change.";
  if (step)
    return "Use the learner's own words. Invite one small listening experiment and a description of what changed.";
  return null;
}
