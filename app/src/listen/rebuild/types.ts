import type { KeySpec, MeterId } from "@oak/content-kit";

/** Complete bars, same player and rules as studies.ts. All choices must be valid, audible
 * alternatives in any combination. Only the marked line is missing from the learner's score. */
export interface Rebuild {
  unit: string;
  name: string;
  bpm: number;
  meter?: MeterId;
  bars: number;
  key?: KeySpec; // defaults to C major
  band: string[]; // complete labelled lines, like Study.band
  part: string; // e.g. "hi-hat" for "Solo the hi-hat"
  line: string; // one labelled line with one {{}} per slot, in order
  slots: { label: string; choices: string[]; answer: string; hint: string; quietHint?: string }[];
  // label is a short location, e.g. "Beat 2" or "Bar 2, bass". answer is one of choices,
  // hint is a specific listening cue for that slot if wrong (don't give the answer).
  quietRead?: string;
  read: string; // how to read this line without giving away the answer
  recall: string; // what to imagine over the backing before hearing a reminder
  quietCue?: string;
  cue: string; // first instruction to hear the new phrase before building it
  why: string; // short insight linking code to sound after matching the phrase
  quietTryIt?: string;
  tryIt: string; // a concrete transformation for the learner to make in Studio
}
