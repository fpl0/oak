import { closeCapture } from "../capture/store.ts";
import { INITIAL_SESSION, useSession } from "../session/store.ts";
import { clearTurns } from "../tutor/turns.ts";
import { closeMic } from "./mic.ts";
import { stopAllAudio } from "./oak.ts";

/** A restored library can assign the same IDs to different music and sessions. */
export function leaveCourse() {
  closeMic();
  closeCapture();
  stopAllAudio();
  useSession.setState(INITIAL_SESSION);
  clearTurns();
}
