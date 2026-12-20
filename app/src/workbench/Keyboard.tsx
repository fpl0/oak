// The optional keyboard (ux §3.4 "Keyboard", 80 px): two octaves centred on the key, dots on scale tones,
// degree labels on in-key keys, sounding notes lit in their degree colour (from the HighlightBus's playing
// set, i.e. the adapter's clock), click to audition.
import type { KeySpec } from "@oak/content-kit";
import { useEffect, useMemo, useRef, useState } from "react";
import type { HighlightBus } from "./highlight-bus.ts";
import { isBlack, keyboardRange, keyRects, typedMidi } from "./keyboard-layout.ts";
import type { WorkbenchModel } from "./model.ts";
import { type PitchLabel, pitchLabel } from "./music.ts";
import { degreeStyle, type ThemeName, themeOf } from "./palette.ts";

export interface KeyboardProps {
  model: WorkbenchModel | null;
  keySpec: KeySpec | null;
  bus: HighlightBus;
  onAudition: (midi: number) => void;
  /** Typing-keyboard play is on (K): shown as a badge. */
  typing?: boolean;
  octave?: number;
  /** Keys pressed with the computer keyboard right now. */
  pressed?: ReadonlySet<number>;
  width?: number;
  /** Degree numbers on the in-key keys (the degrees lens; default on). */
  degrees?: boolean;
  explore?: boolean;
}

export function Keyboard({
  model,
  keySpec,
  bus,
  onAudition,
  typing,
  octave = 4,
  pressed,
  degrees = true,
  explore = false,
}: KeyboardProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(560);
  const [focused, setFocused] = useState(60);
  const [sounding, setSounding] = useState<ReadonlySet<number>>(new Set());

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const w = Math.floor(entries[0]?.contentRect.width ?? 560);
      if (w > 0) setWidth(w);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(
    () =>
      bus.subscribe((s) => {
        const next = new Set<number>();
        for (const id of s.playing) {
          const e = model?.byId.get(id);
          if (e?.midi !== null && e?.midi !== undefined) next.add(Math.round(e.midi));
        }
        setSounding((prev) => (prev.size === next.size && [...next].every((m) => prev.has(m)) ? prev : next));
      }),
    [bus, model],
  );

  // Use the staff's spelling when all occurrences agree. A key shared by different spellings
  // or readings falls back to the project's key signature.
  const labels = useMemo(() => {
    const notes = new Map<number, PitchLabel | null>();
    for (const e of model?.events ?? []) {
      if (e.midi === null || e.band) continue;
      const midi = Math.round(e.midi);
      const previous = notes.get(midi);
      if (previous === undefined) notes.set(midi, e.label);
      else if (previous?.name !== e.label?.name || previous?.degree?.raw !== e.label?.degree?.raw)
        notes.set(midi, null);
    }
    return notes;
  }, [model]);
  const typingRoot = typing ? typedMidi("a", keySpec, octave) : null;
  const { lo, hi } = useMemo(() => {
    // Include C3–C6 for writing a new part. A low bass can otherwise pin
    // the right edge to the highest note the student has already written.
    const base = keyboardRange(keySpec, explore ? [48, 84, ...labels.keys()] : [...labels.keys()]);
    return typingRoot === null
      ? base
      : keyboardRange(keySpec, [base.lo, base.hi, typingRoot, typingRoot + 12]);
  }, [keySpec, labels, typingRoot, explore]);
  const whiteCount = useMemo(() => {
    let count = 0;
    for (let m = lo; m <= hi; m++) if (!isBlack(m)) count++;
    return count;
  }, [lo, hi]);
  const scrollable = explore || whiteCount > 15;
  const span = scrollable
    ? Math.max(width, explore ? (hi - lo + 1) * 16 : 0, whiteCount > 15 ? whiteCount * 26 : 0)
    : width;
  const rects = useMemo(() => keyRects(lo, hi, span), [lo, hi, span]);
  const [theme, setTheme] = useState<ThemeName>(() =>
    themeOf(typeof document === "undefined" ? null : document.documentElement),
  );
  useEffect(() => {
    if (typeof document === "undefined" || typeof MutationObserver === "undefined") return;
    const mo = new MutationObserver(() => setTheme(themeOf(document.documentElement)));
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => mo.disconnect();
  }, []);
  const tabStop = Math.max(lo, Math.min(hi, focused));
  function onKey(e: React.KeyboardEvent<SVGGElement>, midi: number) {
    if (e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) return;
    const move: Record<string, number> = {
      ArrowLeft: Math.max(lo, midi - 1),
      ArrowRight: Math.min(hi, midi + 1),
      ArrowUp: Math.min(hi, midi + 12),
      ArrowDown: Math.max(lo, midi - 12),
      Home: lo,
      End: hi,
    };
    const next = move[e.key];
    if (next === undefined && e.key !== " " && e.key !== "Enter") return;
    e.preventDefault();
    e.stopPropagation();
    if (next === undefined) {
      if (!e.repeat) onAudition(midi);
    } else wrapRef.current?.querySelector<SVGGElement>(`[data-midi="${next}"]`)?.focus();
  }
  const H = 80;

  return (
    <div className="oak-keyboard" ref={wrapRef} data-testid="keyboard">
      {typingRoot !== null && (
        <span className="oak-badge">
          A plays {pitchLabel(typingRoot, keySpec).display} · K plays{" "}
          {pitchLabel(typingRoot + 12, keySpec).display} · Z/X change octave · Esc stops typing
        </span>
      )}
      {explore && (
        <div className="flex flex-wrap items-baseline gap-x-3 px-1 pb-1 text-xs">
          <strong>{(labels.get(tabStop) ?? pitchLabel(tabStop, keySpec)).display}</strong>
          <span>← → half steps · ↑ ↓ octaves · Space to play</span>
        </div>
      )}
      <div className={scrollable ? "overflow-x-auto" : undefined}>
        <svg width={span} height={H}>
          <title>Keyboard</title>
          <desc>
            Move by half steps with left and right or by octaves with up and down. Press Space to play.
          </desc>
          {[false, true].map((black) =>
            rects
              .filter((r) => r.black === black)
              .map((r) => {
                const p = labels.get(r.midi) ?? pitchLabel(r.midi, keySpec);
                const lit = sounding.has(r.midi) || (pressed?.has(r.midi) ?? false);
                const degree = degrees && p.degree ? degreeStyle(p.degree.raw, theme) : null;
                const numbered = degrees && p.degree?.inKey;
                const fill = lit
                  ? (degree?.fill ?? "var(--wb-accent)")
                  : black
                    ? "#1f1a14"
                    : theme === "bark"
                      ? "#e6dfd2"
                      : "#fffdf8";
                const h = black ? H * 0.6 : H - 1;
                const isOctaveC = !black && ((r.midi % 12) + 12) % 12 === 0;
                return (
                  // biome-ignore lint/a11y/useSemanticElements: an SVG key cannot be a <button>; it is focusable and labelled
                  <g
                    key={r.midi}
                    className="oak-key"
                    data-midi={r.midi}
                    data-lit={lit ? "1" : undefined}
                    onClick={(e) => {
                      e.currentTarget.focus();
                      onAudition(r.midi);
                    }}
                    onKeyDown={(e) => onKey(e, r.midi)}
                    onFocus={() => setFocused(r.midi)}
                    role="button"
                    tabIndex={tabStop === r.midi ? 0 : -1}
                    aria-label={`${p.display}${degrees && p.degree ? `, degree ${p.degree.label}` : ""}`}
                  >
                    {explore && <title>{p.display}</title>}
                    <rect
                      x={r.x + 0.5}
                      y={0.5}
                      width={r.w - 1}
                      height={h}
                      rx={black ? 2 : 3}
                      fill={fill}
                      stroke={black ? "#14110e" : "#c9bfae"}
                    />
                    {isOctaveC ? (
                      <text
                        x={r.x + r.w / 2}
                        y={numbered ? 57 : 59}
                        textAnchor="middle"
                        fontSize={9}
                        fontWeight={600}
                        fill={lit ? (degree?.label ?? "#fffdf8") : "#72695e"}
                        data-octave-label={`C${Math.floor(r.midi / 12) - 1}`}
                      >
                        C{Math.floor(r.midi / 12) - 1}
                      </text>
                    ) : null}
                    {numbered && p.degree ? (
                      <text
                        x={r.x + r.w / 2}
                        y={isOctaveC ? h - 4 : h - 6}
                        textAnchor="middle"
                        fontSize={12}
                        fontWeight={600}
                        fill={lit ? (degree?.label ?? "#fffdf8") : black ? "#fffdf8" : "#5c5247"}
                      >
                        {p.degree.label}
                      </text>
                    ) : null}
                    {p.degree?.inKey && !lit ? (
                      <circle
                        cx={r.x + r.w / 2}
                        cy={numbered ? (isOctaveC ? h - 18 : h - 23) : h - 7}
                        r={isOctaveC && numbered ? 2 : 2.5}
                        fill={black ? "#fffdf8" : "#72695e"}
                      />
                    ) : null}
                  </g>
                );
              }),
          )}
        </svg>
      </div>
    </div>
  );
}
