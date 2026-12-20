// The key ribbon (Wave 6, the key lens, `tb.scale.patterned`; docs/design/wave6.md §4.3): a strip over the roll, on
// the roll's own time axis, naming the key in force along the piece, with a mark at each change saying how far the
// key moved ("+2: up a step"). Drawn only for a piece that changes key; the spans come from the grader's
// `keyPlanView` (colour.ts), the same plan the numerals and the degree labels are read in.
import { type KeyRibbonSpan, signedMove } from "./colour.ts";
import type { RibbonAxis } from "./SectionRibbon.tsx";

export interface KeyRibbonProps {
  spans: readonly KeyRibbonSpan[];
  axis: RibbonAxis;
  /** The bar that plays (0-based), `null` when stopped. */
  currentBar: number | null;
  /** Bar 0 is a pickup: bar numbers count from the first full bar. */
  pickup: boolean;
}

/** Below this width a major key can use its tonic alone to give a two-key comparison more room. */
export const RIBBON_WORDS_MIN_PX = 190;

const MODE_SHORT: readonly [RegExp, readonly [string, string]][] = [
  [/ harmonic minor$/i, [" harm. min", " harm."]],
  [/ melodic minor$/i, [" mel. min", " mel."]],
  [/ natural minor$/i, [" minor", " min"]],
  [/ minor$/i, [" min", "m"]],
  [/ mixolydian$/i, [" Mixolyd.", " Mix."]],
  [/ phrygian$/i, [" Phryg.", " Phr."]],
  [/ dorian$/i, [" Dor.", " Dor."]],
  [/ lydian$/i, [" Lyd.", " Lyd."]],
  [/ aeolian$/i, [" Aeo.", " Aeo."]],
  [/ locrian$/i, [" Loc.", " Loc."]],
];

/** Shortens a key label cleanly to fit inside `availPx` (11px UI font), keeping the full name in `title`. */
export function compactKeyName(text: string, availPx: number, roomy: boolean): string {
  const est = (s: string) => s.length * 6.4;
  if (roomy && est(text) <= availPx) return text;
  const noMajor = text.replace(/ major$/, "");
  if (noMajor !== text) return noMajor;
  if (est(text) <= availPx) return text;
  for (const [re, [med, short]] of MODE_SHORT) {
    if (!re.test(text)) continue;
    const m = text.replace(re, med);
    if (est(m) <= availPx) return m;
    const s = text.replace(re, short);
    if (est(s) <= availPx) return s;
    return text.replace(re, /minor$/i.test(text) ? "m" : short);
  }
  return text;
}

export function KeyRibbon({ spans, axis, currentBar, pickup }: KeyRibbonProps) {
  if (spans.length < 2) return null;
  const visible = spans.filter((s) => s.to > axis.from + 1e-9 && s.from < axis.to - 1e-9);
  const barOf = (cycle: number) => Math.floor(cycle + 1e-9) + (pickup ? 0 : 1);
  const said = spans
    .map((s) => `${s.text} from bar ${barOf(s.from)}${s.change ? ` (${s.change.text})` : ""}`)
    .join(", then ");
  return (
    <ol
      className="oak-keyribbon"
      aria-label={`Key along the piece: ${said}`}
      data-testid="key-ribbon"
      data-keys={spans.map((s) => s.text).join(" → ")}
      style={{ width: axis.width }}
    >
      {visible.map((s) => {
        const left = Math.max(axis.left, axis.xOf(Math.max(axis.from, s.from)));
        const right = Math.min(axis.width, axis.xOf(Math.min(axis.to, s.to)));
        const here = currentBar !== null && currentBar >= s.from - 1e-9 && currentBar < s.to - 1e-9;
        // The change mark belongs to the bar line the key changes on: shown only when that bar is in view.
        const change = s.change && s.from >= axis.from - 1e-9 ? s.change : null;
        // A span of a bar or two has no room for "+2: up a step" and the key's name: the mark keeps its number, a
        // major key is named by its tonic ("B♭", as a chord chart does), and the words stay in the hover and the
        // list's label (five keys in six bars cut every name to "E m…").
        const width = right - left;
        const roomy = width >= RIBBON_WORDS_MIN_PX;
        const baseName = roomy ? s.text : s.text.replace(/ major$/, "");
        // At 10px each monospace character takes 6px. Leave room for the name and the badge padding.
        const wordsFit = change && width >= 6 * change.text.length + 7 * baseName.length + 34;
        const mark = change
          ? roomy || (spans.length === 2 && wordsFit)
            ? change.text
            : signedMove(change.semitones)
          : null;
        const markPx = mark ? mark.length * 6.5 + 16 : 0;
        const name = compactKeyName(s.text, Math.max(0, width - 14 - markPx), roomy);
        return (
          <li
            key={`${s.from}-${s.text}`}
            className={`oak-keyribbon-span${change ? " oak-keyribbon-span--change" : ""}`}
            style={{ left, width: Math.max(4, right - left - 1) }}
            data-key={s.text}
            data-from={s.from}
            data-current={here ? "1" : undefined}
            aria-current={here || undefined}
            title={
              change
                ? `${s.text} from bar ${barOf(s.from)}. ${change.words}`
                : `${s.text} from bar ${barOf(s.from)}`
            }
          >
            {change ? (
              <span className="oak-keyribbon-change" data-testid="key-change" data-words={change.text}>
                {mark}
              </span>
            ) : null}
            <span className="oak-keyribbon-name">{name}</span>
          </li>
        );
      })}
    </ol>
  );
}
