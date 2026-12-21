// The Strudel Oak runs on: a pinned commit of uzu/strudel `main` (scripts/strudel/pin.json, moved only by
// `bun run strudel:bump`). Read at build time: the JSON is bundled, never fetched.
import pin from "../../../scripts/strudel/pin.json" with { type: "json" };

export interface StrudelPin {
  /** Full 40-hex commit of codeberg.org/uzu/strudel. */
  commit: string;
  /** The commit's own date, ISO 8601. */
  date: string;
}

export const STRUDEL_PIN: StrudelPin = { commit: pin.commit, date: pin.date };
