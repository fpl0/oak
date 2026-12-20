import { keyPlanBars } from "./colour.ts";
import { MAX_PIECE_BARS, pieceBarsOf } from "./lines.ts";

/** Include any longer written arrangement or key plan in the visible phrase. */
export function pieceSpan(code: string, bars: number) {
  return Math.max(pieceBarsOf(code, bars), Math.min(MAX_PIECE_BARS, keyPlanBars(code)));
}
