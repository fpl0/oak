// The "How" line under a step's task (content/AUTHORING.md §22.2 item 6). Prompts say what to do musically; the
// controls are said here, from the exercise's own data, the same way on every step of a kind. The owner, learning
// from the course, found the tap pad "weird and hard to understand": the count-in, the length of the take and the
// key to press were never said where the task is.
import type { Exercise } from "@oak/content-kit";
import { METERS } from "@oak/theory";

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** One or two short sentences, inline Markdown; `null` where the step needs no controls explained. */
export function howTo(
  ex: Exercise | undefined,
  opts: {
    beatsPerBar?: number;
    inSong?: boolean;
    recheckOnEdit?: boolean;
    replayMake?: boolean;
    locked?: boolean;
  } = {},
): string | null {
  if (!ex) return null;
  const beats = opts.beatsPerBar ?? 4;
  switch (ex.kind) {
    case "tap": {
      const countIn = Math.max(1, ex.cue.countInBars);
      const clicks = `${countIn * beats} count-in clicks`;
      const keys =
        ex.lanes && ex.lanes.length > 1 ? "**F** for the first lane and **J** for the second" : "**Space**";
      if (ex.mode === "echo") {
        const listen = ex.cue.click
          ? "The steady clicks keep time. Copy only the sound that joins them."
          : "Listen to the pattern.";
        return `Press **Start tapping**. Wait for ${clicks}. ${listen} When the pad says **Tap now**, echo the pattern with ${keys} or click the pad. Then press **Check**.`;
      }
      if (ex.mode === "read")
        return `Press **Start tapping**. After ${clicks}, tap the written rhythm with ${keys} (or click the pad) for ${plural(ex.bars, "bar")}. When the bars are up, press **Check**.`;
      return `Press **Start tapping**. After ${clicks}, the music plays for ${plural(ex.bars, "bar")}. Tap with ${keys} or click the pad. When the music stops, press **Check**.`;
    }
    case "sing":
      // The sing renderer says how beside its own Sing button (`singHowText`; in sight mode the widget's line
      // "Press Sing, wait for the count-in, then sing the notes on the staff"), and in Quiet mode there is no Sing
      // button at all. A second "Press Sing" line in the task box repeated it, and on U03.L09 S5 pushed Sing below
      // the fold at 1280×720.
      return null;
    case "code-modify":
    case "code-fill":
    case "error-hunt":
      if (opts.recheckOnEdit)
        return "**Play** now checks your changes. Replay the same code to listen again.";
      return "Edit the code. Press **Play** to hear your change, then **Check**.";
    case "code-make":
      if (opts.replayMake)
        return "The checklist follows this practice copy. Press **Play** to listen. Saving again is optional.";
      // A take step's Make (a unit song): Save puts the code into the song, and the button says so.
      if (opts.inSong)
        return "The checklist updates as you edit. Press **Play** to hear your part, then **Save into your song**.";
      return "The checklist updates as you edit. Press **Play** to hear your changes, then **Save sketch**.";
    case "parsons":
      return "Drag the blocks into order, then press **Check**.";
    case "predict":
      if (opts.locked) return "Locked — press **Try again** to make a new guess, or **Play** to compare.";
      return "Press **Lock in my guess**, then **Play** to compare.";
    case "run-investigate":
      return ex.questions.length > 0
        ? "Press **Play**, answer below, then press **Check**."
        : "Press **Play** to hear the code.";
    case "transcribe-step":
      if (ex.stimulus.src === "code") {
        if (opts.recheckOnEdit) return "**Play the recording** to compare. **Play** checks your edits.";
        return "Press **Play the recording** to listen. Write your part in the editor, press **Play** to hear it, then **Check**.";
      }
      return "Write your part in the editor, then press **Check**.";
    case "identify":
    case "fact":
    case "keyboard":
    case "staff-read":
    case "staff-write":
    case "dictation":
      return "Answer below, then press **Check**.";
    default:
      return null;
  }
}

/** Grid cells per beat on a lesson's tap pad, by what the learner has been taught (null: the pad's default). */
export function padStepsFor(lessonId: string, meter: string): number | null {
  if (lessonId === "U13.L05" && meter === "4/4") return 3;
  if (!/^U0[01]\./.test(lessonId) || METERS[meter as keyof typeof METERS]?.tempoUnit !== "quarter")
    return null;
  if (lessonId < "U01.L04") return 1;
  if (lessonId < "U01.L06") return 2;
  return null;
}

/** Bar-wide slot count on a tap pad for 3:2 polyrhythm exercises (6 even slots in 4/4, counted 1–6). */
export function padSlotsFor(lessonId: string, meter: string, hasLanes = false): number | null {
  if (meter !== "4/4") return null;
  if (lessonId === "R2.L04" || hasLanes) return 6;
  return null;
}
