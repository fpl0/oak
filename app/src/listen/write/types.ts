/** A new line to work out from a blank pattern, over the corresponding rebuild puzzle's band. */
export interface WritingStudy {
  unit: string;
  name: string;
  part: string;
  /** A playable rest in the right instrument, with no pitches, rhythm or sound settings that give the answer. */
  starter: string;
  /** Each take is one complete, labelled Strudel line without tempo or backing. */
  lines: string[];
  /** A concrete first listening task. May name the starting note, key or rhythm grid. */
  quietCue?: string;
  cue: string;
  /** Optional extra listening or Strudel advice. */
  quietHint?: string;
  hint: string;
  /** Write a contrasting answer or a variation after matching. */
  quietReply?: string;
  reply: string;
  /** Match onsets and pitches/drum sounds. Also check one other quality where the study needs it. */
  detail?: "length" | "gain" | "cutoff" | "room";
}
