import { diffDimensions, type PieceView } from "@oak/grader";

export function describeCompare(mine: PieceView | null, oak: PieceView): string {
  if (mine === null) return "Oak can't read your version yet: run it first.";
  const dimensions = diffDimensions(mine, oak);
  return dimensions.length === 0
    ? "Your version and Oak's sound alike in sound, rhythm, notes, harmony and form."
    : `Yours differs from Oak's in ${dimensions.join(" and ")}.`;
}

/** All page-owned copy is exercised by the descriptive-word test. */
export const WORDS = {
  back: "Back to the tree",
  loading: "Opening the walkthrough…",
  unavailable: "This walkthrough is not available here.",
  loadError: "The walkthrough did not open. Try again.",
  retry: "Try again",
  start: "Start",
  readying: "Loading the walkthrough's sounds…",
  scopeError: "The walkthrough's sounds did not load. Try again.",
  steps: "Steps",
  video: "Step video",
  replay: "Replay",
  compare: "Compare",
  comparing: "Reading both versions…",
  oakUnread: "Oak can't read this step's code yet.",
  playOak: "Play Oak's",
  playMine: "Play mine",
  ab: "A–B",
  abNote: "A–B plays Oak's version, then yours. Listen for the dimensions described here.",
  stop: "Stop comparison",
  playingOak: "Playing Oak's version.",
  playingMine: "Playing your version.",
  playbackError: "The sound did not start. Try running the code again.",
  apply: "Use Oak's code for this step",
  editorWaiting: "The editor is still opening. Try again in a moment.",
  previous: "Previous",
  next: "Next",
  finish: "Finish",
  finished: "You've reached the end of this walkthrough.",
  release: "Put it on the album",
  released: "On the album",
  changeError: "The step was not saved. Try again.",
  finishError: "The walkthrough did not finish. Try again.",
  releaseError: "The album entry was not saved. Try again.",
} as const;
export const fileWords = (path: string, changed: boolean): string =>
  `${changed ? "Changed since it was downloaded" : "Not on this computer yet"}: ${path}`;
export const fetchWords = (id: string): string =>
  `Run \`bun run walkthrough:fetch ${id}\` to get them again.`;
export const videoWords = (path: string): string => `This video won't play here: ${path}.`;
export const creditWords = (creator: string): string => `By ${creator}, watch it on YouTube`;
