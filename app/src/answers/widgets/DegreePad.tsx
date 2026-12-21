// Degree buttons (contracts §5.4 `degree-pad`, ux §4.2, §4.5 DegreeSlots): the pad shows only the set in play, in
// the degree colours with the number always printed (♭/♯ add a hatch); movable-do syllables when asked. `1`–`7`
// pick (a minor pad shows 1 2 ♭3 4 5 ♭6 ♭7 on the same keys), `-` or `+` before a digit picks the altered
// degree (also `b` or `#`), `Backspace` clears the last slot, `←`/`→` choose a slot to overwrite. One slot is a radio
// group. Syllables show when the content asks, the learner's singing labels say so (`solfege`), or the solfège
// lens is on (wave3.md §4.3, `AnswerEnv.lenses`).
// Wave 6 (U15.L01): a chromatic pad (the key's degrees with raised and lowered ones: 4 ♯4 5 6 ♭7 7 1) is drawn in
// two rows, the altered degrees above and between their neighbours as black keys are, with the chromatic syllables
// (fi, si, di, ri, li rising; te, le, se, me, ra falling) under the same lens. Arrows and digits work as before.
import type { Degree } from "@oak/api";
import { clsx } from "clsx";
import { useEffect, useRef, useState } from "react";
import { degreeBackgroundCss, degreeStyle } from "../../ui/theme/palette.ts";
import { useAnswerEnv } from "../env.tsx";
import { degreeForDigit, digitRange, padOrder, padPrefixNeeds, padRows, popSlot, putSlot } from "../keys.ts";
import { degreeDisplay, degreeSpoken, SYLLABLES } from "../normalize.ts";
import type { AnswerWidgetProps } from "../types.ts";
import {
  AnswerFrame,
  digitOf,
  focusFirst,
  KeyHint,
  MarkBadge,
  markOf,
  markRing,
  revealedOf,
  SubmitHint,
  useThemeName,
} from "../ui.tsx";

export function DegreeChip({
  degree,
  syllable,
  size = "md",
  ghost = false,
}: {
  degree: Degree | null;
  syllable?: boolean;
  size?: "sm" | "md";
  ghost?: boolean;
}) {
  const theme = useThemeName();
  if (!degree)
    return (
      <span
        className={clsx(
          "inline-flex items-center justify-center rounded-control border-2 border-dashed border-border text-text-3",
          size === "sm" ? "h-8 min-w-8 px-1 text-sm" : "h-11 min-w-11 px-2",
        )}
      >
        <span aria-hidden>·</span>
      </span>
    );
  const st = degreeStyle(degree, theme);
  return (
    <span
      className={clsx(
        "inline-flex flex-col items-center justify-center rounded-control border-2 font-semibold leading-none tabular-nums",
        size === "sm" ? "h-8 min-w-8 px-1 text-sm" : "h-11 min-w-11 px-2 text-base",
        ghost && "border-dashed opacity-90",
      )}
      style={{
        background: degreeBackgroundCss(st),
        color: st.label,
        borderColor: ghost ? "var(--oak-accent-2)" : (st.outline ?? "transparent"),
      }}
    >
      <span>{degreeDisplay(degree)}</span>
      {syllable ? (
        <span className="mt-0.5 text-[0.7rem] font-medium opacity-90">{SYLLABLES[degree]}</span>
      ) : null}
    </span>
  );
}

export function DegreePadAnswer(p: AnswerWidgetProps<"degree-pad">) {
  const { spec, value, onChange, disabled, feedback } = p;
  const theme = useThemeName();
  const root = useRef<HTMLDivElement>(null);
  const len = spec.sequenceLen ?? 1;
  const [prefix, setPrefix] = useState<"flat" | "sharp" | null>(null);
  const full = len > 1 && value.length === len;
  const [slot, setSlot] = useState<number | null>(full ? 0 : null);
  const { lenses, autoSubmit } = useAnswerEnv();
  const oneShot = autoSubmit === true && len === 1;
  const [browsing, setBrowsing] = useState<Degree | null>(null);
  const syllables = spec.syllables || p.solfege === "syllables" || lenses?.solfege === true;
  const set = padOrder(spec.set);
  // Two rows when the pad is chromatic; the buttons stay in number order in the DOM, so arrows walk 4 ♯4 5.
  const rows = padRows(spec.set);
  const cellOf = new Map((rows ?? []).map((c) => [c.degree, c]));
  const lowerCount = (rows ?? []).filter((c) => c.row === "lower").length;
  const correct = revealedOf<Degree[]>(feedback);

  useEffect(() => {
    if (p.autoFocus) focusFirst(root.current?.querySelector("[data-pad-layout]") ?? root.current);
  }, [p.autoFocus]);

  // A retry can reopen a completed line. Keep the notes for comparison, but
  // let the next sequence of digits replace them from the start.
  useEffect(() => {
    if (disabled) setSlot(full ? 0 : null);
  }, [disabled, full]);

  const pick = (d: Degree) => {
    if (disabled) return;
    const at = slot !== null && slot < value.length ? slot : undefined;
    onChange(putSlot(value, len, d, at));
    setSlot(at !== undefined && at + 1 < value.length ? at + 1 : null);
    setPrefix(null);
  };

  const onKey = (e: React.KeyboardEvent<HTMLElement>): boolean => {
    if (e.metaKey || e.ctrlKey || e.altKey) return false;
    if (disabled) return false;
    if (e.key === "-" || (e.key === "b" && set.some((d) => d.startsWith("b")))) {
      setPrefix("flat");
      return true;
    }
    if (e.key === "+" || e.key === "#") {
      setPrefix("sharp");
      return true;
    }
    const n = digitOf(e);
    if (n !== null) {
      if (oneShot && e.repeat) return true;
      const d = degreeForDigit(n, set, prefix);
      setPrefix(null);
      if (d) {
        pick(d);
        root.current?.querySelector<HTMLButtonElement>(`[data-degree="${d}"]`)?.focus();
      }
      return d !== null || n <= 7;
    }
    if (e.key === "Backspace" || e.key === "Delete") {
      onChange(popSlot(value));
      setSlot(null);
      // Clearing a slot can unmount the focused slot button; keep keyboard focus on the pad.
      if (!root.current?.querySelector("[data-pad-layout]")?.contains(document.activeElement)) {
        root.current?.querySelector<HTMLButtonElement>("[data-degree]")?.focus();
      }
      return true;
    }
    if (len > 1 && (e.key === "ArrowLeft" || e.key === "ArrowRight") && !e.shiftKey) {
      const cur = slot ?? value.length;
      const next = Math.max(0, Math.min(len - 1, cur + (e.key === "ArrowLeft" ? -1 : 1)));
      setSlot(next);
      return true;
    }
    if (len === 1 && ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)) {
      const list = [...(root.current?.querySelectorAll<HTMLButtonElement>("[data-degree]") ?? [])];
      const at = list.indexOf(document.activeElement as HTMLButtonElement);
      if (at < 0) return false;
      const next = (at + (e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 1) + list.length) % list.length;
      list[next]?.focus();
      // In an instant-answer drill a pick is final. Browse first, then activate the focused button.
      if (!oneShot) pick(set[next] as Degree);
      return true;
    }
    return false;
  };

  const single = len === 1;
  const prefixNeeds = padPrefixNeeds(set);
  return (
    <AnswerFrame
      kind="degree-pad"
      idBase={p.idBase}
      label={p.label}
      feedback={feedback}
      disabled={disabled}
      onSubmit={p.onSubmit}
      onKey={onKey}
      keys={
        p.locked || (autoSubmit && disabled) ? null : (
          <>
            <KeyHint keys={[digitRange(set)]}>{oneShot ? "answer" : "degree"}</KeyHint>
            {oneShot && <KeyHint keys={["←", "→"]}>browse</KeyHint>}
            {prefixNeeds.flat && prefixNeeds.sharp ? (
              <KeyHint keys={["-", "+"]}>♭ / ♯ first</KeyHint>
            ) : prefixNeeds.flat ? (
              <KeyHint keys={["-"]}>♭ first</KeyHint>
            ) : prefixNeeds.sharp ? (
              <KeyHint keys={["+"]}>♯ first</KeyHint>
            ) : null}
            {!single ? <KeyHint keys={["⌫"]}>clear last</KeyHint> : null}
            {!single ? <KeyHint keys={["←", "→"]}>pick a slot</KeyHint> : null}
            {oneShot ? (
              <KeyHint keys={["Enter", "Space"]}>answer</KeyHint>
            ) : autoSubmit ? (
              <span>The last degree submits your answer.</span>
            ) : (
              <SubmitHint />
            )}
          </>
        )
      }
    >
      <div ref={root} className="flex flex-col gap-3">
        {!single ? (
          <ol aria-label="Your degrees" className="flex flex-wrap items-center gap-2">
            {Array.from({ length: len }, (_, i) => {
              const d = (value[i] as Degree | undefined) ?? null;
              const mark = markOf(feedback, i);
              const active = !disabled && (slot === i || (slot === null && i === value.length));
              const want = correct?.[i] ?? null;
              return (
                <li
                  key={i}
                  className="flex flex-col items-center gap-1"
                  aria-label={`Slot ${i + 1}: ${d ? degreeSpoken(d) : "empty"}${mark ? (mark.ok ? ", right" : ", not this one") : ""}${want && !mark?.ok ? `, answer: ${degreeSpoken(want)}` : ""}`}
                >
                  <span
                    className={clsx(
                      "relative rounded-[8px] border-2 p-0.5",
                      active ? "border-text-3" : "border-transparent",
                      markRing(mark ? (mark.ok ? "ok" : "bad") : null),
                    )}
                  >
                    {d && !disabled ? (
                      <button
                        type="button"
                        data-enter="native"
                        aria-label={`Change note ${i + 1}, degree ${degreeSpoken(d)}`}
                        aria-pressed={active}
                        onClick={() => {
                          setSlot(i);
                          setPrefix(null);
                          root.current?.querySelector<HTMLButtonElement>("[data-degree]")?.focus();
                        }}
                      >
                        <DegreeChip degree={d} syllable={syllables} />
                      </button>
                    ) : (
                      <DegreeChip degree={d} syllable={syllables} />
                    )}
                    <MarkBadge mark={mark ? (mark.ok ? "ok" : "bad") : null} note={mark?.note} />
                  </span>
                  {/* Reserved height, so a reveal never moves the pad. */}
                  {correct ? (
                    <span className="flex h-8 flex-col items-center">
                      <span className="sr-only">Answer: </span>
                      <DegreeChip degree={want} size="sm" ghost syllable={false} />
                    </span>
                  ) : (
                    <span aria-hidden className="h-8" />
                  )}
                </li>
              );
            })}
          </ol>
        ) : null}
        {/* biome-ignore lint/a11y/useAriaPropsSupportedByRole: the role is chosen at runtime (radio for one answer, checkbox or group for several) */}
        <div
          role={single ? "radiogroup" : "group"}
          aria-label={single ? p.label : "Degree pad"}
          aria-description={
            oneShot && !disabled ? "Arrows browse. Enter, Space or a number answers." : undefined
          }
          data-pad-layout={rows ? "chromatic" : "row"}
          className={rows ? "grid w-full gap-y-1.5" : "flex flex-wrap gap-2"}
          style={
            rows
              ? {
                  // The columns shrink with the host (a narrow drill column), never past a readable button.
                  gridTemplateColumns: `minmax(0, 1rem) repeat(${lowerCount * 2}, minmax(1.125rem, 1.875rem)) minmax(0, 1rem)`,
                  maxWidth: `${lowerCount * 3.75 + 2}rem`,
                }
              : undefined
          }
        >
          {set.map((d) => {
            const on = single && value[0] === d;
            const st = degreeStyle(d, theme);
            const mark =
              oneShot && on && feedback.state === "correct"
                ? { ok: true, note: undefined }
                : single
                  ? markOf(feedback, 0)
                  : null;
            const isAnswer = single && correct?.[0] === d;
            return (
              // biome-ignore lint/a11y/useAriaPropsSupportedByRole: the role is chosen at runtime (radio for one answer, checkbox or group for several)
              <button
                key={d}
                type="button"
                data-degree={d}
                data-enter={oneShot ? "native" : undefined}
                role={single ? "radio" : undefined}
                aria-checked={single ? on : undefined}
                aria-description={oneShot && on && mark ? (mark.ok ? "Correct" : "Incorrect") : undefined}
                aria-disabled={disabled || undefined}
                aria-label={`${degreeSpoken(d)}${syllables ? `, ${SYLLABLES[d]}` : ""}${isAnswer ? " (the answer)" : ""}`}
                tabIndex={single ? ((value[0] ?? browsing ?? set[0]) === d ? 0 : -1) : 0}
                onFocus={oneShot && !disabled ? () => setBrowsing(d) : undefined}
                onClick={() => pick(d)}
                className={clsx(
                  "relative flex flex-col items-center justify-center rounded-card border-2 font-semibold tabular-nums transition-[filter,border-color]",
                  rows ? "mx-0.5 h-12 min-w-0 px-0.5" : "h-14 min-w-14 px-2",
                  on ? "border-text" : "border-transparent hover:brightness-105",
                  on && mark ? markRing(mark.ok ? "ok" : "bad") : "",
                  isAnswer && "outline-2 outline-dashed outline-offset-2 outline-accent-2",
                  disabled && "cursor-default",
                )}
                style={{
                  background: degreeBackgroundCss(st),
                  color: st.label,
                  ...(st.outline && !on ? { borderColor: st.outline } : {}),
                  ...(cellOf.get(d)
                    ? {
                        // Column 1 is a margin (a ♭ before the first degree stands there); a degree spans two.
                        gridColumn: `${(cellOf.get(d)?.col ?? 0) + 2} / span 2`,
                        gridRow: cellOf.get(d)?.row === "upper" ? 1 : 2,
                      }
                    : {}),
                }}
              >
                <span className="text-lg leading-none">{degreeDisplay(d)}</span>
                {syllables ? (
                  <span className="mt-1 text-[0.75rem] leading-none font-medium">{SYLLABLES[d]}</span>
                ) : null}
                {on && mark ? <MarkBadge mark={mark.ok ? "ok" : "bad"} note={mark.note} /> : null}
                {oneShot && isAnswer && !rows && (
                  <span className="absolute -top-2 rounded bg-surface px-1 text-[0.65rem] leading-4 font-medium text-text">
                    answer
                  </span>
                )}
              </button>
            );
          })}
        </div>
        {!single && !disabled && value.length > 0 && (
          <div className="flex flex-wrap items-center gap-x-3 text-sm text-text-2">
            <span aria-live="polite">
              {slot !== null && slot < value.length
                ? `Pick a degree to replace note ${slot + 1}.`
                : full
                  ? "Line full. Select a note to change it."
                  : "Select a note to change it."}
            </span>
            <button
              type="button"
              className="min-h-9 underline"
              data-enter="native"
              onClick={() => {
                setSlot(null);
                setPrefix(null);
                onChange([]);
                root.current?.querySelector<HTMLButtonElement>("[data-degree]")?.focus();
              }}
            >
              Clear line
            </button>
          </div>
        )}
        <p className="sr-only" aria-live="polite">
          {prefix ? `${prefix} — now a digit` : ""}
        </p>
      </div>
    </AnswerFrame>
  );
}
