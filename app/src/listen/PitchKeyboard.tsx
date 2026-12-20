import { type Ref, useState } from "react";
import { keyRects } from "../workbench/keyboard-layout.ts";

/** One tab stop, a half step per arrow. The only marks are a public
 * reference pitch and the key the learner selected. */
export function PitchKeyboard({
  keyboard,
  label,
  low,
  span = 12,
  anchor,
  anchorLabel,
  selectedNote,
  name,
  play,
  initial = 0,
}: {
  keyboard?: Ref<HTMLFieldSetElement>;
  label: string;
  low: number;
  span?: number;
  initial?: number;
  anchor: number | null;
  anchorLabel: string;
  selectedNote: number | null;
  name(midi: number): string;
  play(midi: number): void;
}) {
  const [step, setStep] = useState(initial);
  const rects = keyRects(low, low + span, 100).sort((a, b) => a.midi - b.midi);
  return (
    <fieldset ref={keyboard} aria-label={label} className="@container min-w-0">
      <div className="relative h-24">
        {rects.map(({ midi, x, w, black }) => {
          const selected = midi === selectedNote;
          const isHome = midi === anchor;
          return (
            <button
              key={midi - low}
              type="button"
              aria-label={`Play ${name(midi)}`}
              aria-pressed={selected}
              aria-description={isHome ? anchorLabel : undefined}
              title={isHome ? `${name(midi)} · ${anchorLabel}` : name(midi)}
              tabIndex={midi === low + step ? 0 : -1}
              data-key={midi}
              onFocus={() => setStep(midi - low)}
              onClick={() => {
                setStep(midi - low);
                void play(midi);
              }}
              onKeyDown={(e) => {
                const next =
                  e.key === "ArrowLeft"
                    ? midi - 1
                    : e.key === "ArrowRight"
                      ? midi + 1
                      : e.key === "Home"
                        ? low
                        : e.key === "End"
                          ? low + span
                          : null;
                if (next === null) return;
                e.preventDefault();
                e.stopPropagation();
                e.currentTarget.parentElement
                  ?.querySelector<HTMLButtonElement>(`[data-key="${next}"]`)
                  ?.focus();
              }}
              className={`absolute top-0 flex items-end justify-center rounded-b-control border pb-1 font-mono text-xs focus-visible:outline-2 focus-visible:-outline-offset-3 focus-visible:outline-accent active:brightness-90 ${black ? "z-10 h-[55%] border-[#14110e] bg-[#1f1a14] text-[#e8e0d2]" : "h-full border-[#c9bfae] bg-[#fffdf8] text-[#5c5247] dark:bg-[#e6dfd2]"} ${selected ? "ring-2 ring-accent ring-inset" : ""}`}
              style={{ left: `${x}%`, width: `${w}%` }}
            >
              {isHome && (
                <span
                  aria-hidden
                  className={`absolute bottom-6 size-1.5 rounded-full ${black ? "bg-[#fffdf8]" : "bg-[#2f6b45]"}`}
                />
              )}
              <span
                className={
                  black
                    ? span > 12
                      ? "hidden @[28rem]:inline text-[9px]"
                      : "text-[10px]"
                    : span > 12
                      ? "text-[10px]"
                      : undefined
                }
              >
                {name(midi)}
              </span>
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}
