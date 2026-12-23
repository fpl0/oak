// TransportBar (ux §3.4, 44 px): play/stop, the bar.beat counter from the adapter's clock, the tempo the
// code's own setcpm set, meter and key, the practice tempo, and one mute/solo chip per track label (the
// adapter's live mute: the code is never rewritten).
import { type KeySpec, METER_GROUPINGS, type MeterSpec } from "@oak/content-kit";
import type { MuteMap } from "@oak/strudel";
import { AudioLines, Gauge, Play, Repeat2, Square, Timer } from "lucide-react";
import { type CSSProperties, Fragment, type ReactNode, useEffect, useId, useRef, useState } from "react";
import { meterWithCount, pulseName, pulseWeight, timeSignature } from "../lib/meter.ts";
import { defaultTrackLabel } from "./chip-words.ts";
import type { WorkbenchClock } from "./clock.ts";
import { keyName } from "./key-tools.ts";
import type { LoopRegion, RegionStep } from "./loop-math.ts";
import { beatOf } from "./metronome.ts";
import { studioPartInk } from "./palette.ts";
import { barBeat, bpmText, chipState, type PracticeTempo } from "./transport-math.ts";

/** The loop region control (`L`, `[`/`]`, `Shift+[`/`Shift+]`). */
export interface TransportLoop {
  on: boolean;
  /** "bars 1–2". */
  label: string;
  onToggle(): void;
  onStep(step: RegionStep): void;
  ruler?: { region: LoopRegion; select(region: LoopRegion): void };
  can: Record<RegionStep, boolean>;
}

/** One switch of the lens bar: a note-label lens (`D`, `S`, `Shift+N`) or a panel (`Shift+K`, `Shift+C`). */
export interface TransportSwitch {
  id: string;
  label: string;
  on: boolean;
  /** The shortcut, in the keymap's syntax ("D", "Shift+N"). */
  keys: string;
  /** What the switch does, for its tooltip. */
  title: string;
  /** Why the current music or settings leave the switch without a visible mark. */
  hint?: string;
}

/** The lens bar (Wave 3): label lenses and the key panels, each only once unlocked. */
export interface TransportLenses {
  labels: TransportSwitch[];
  panels: TransportSwitch[];
  /** Wave 7: the advanced tracks' lenses (tensions, voicings, chord-scales, clave, pulse lanes, …), each once open. */
  track?: TransportSwitch[];
  onToggle(id: string): void;
  notice?: string;
}

/** The metronome control (`M`) and its visual twin (a beat dot per tempo unit). */
export interface TransportMetronome {
  on: boolean;
  onToggle(): void;
}

/** Optional visual metadata for a track chip: concise label, short role tag, and primary vs song-backing group. */
export interface TransportChipMeta {
  shortLabel?: string;
  role?: string;
  group?: "today" | "song";
}

export interface TransportBarProps {
  playing: boolean;
  busy?: boolean;
  /** True before the editor handle is mounted; unlike `busy`, cannot be clicked to cancel. */
  disabled?: boolean;
  onToggle(): void;
  clock: WorkbenchClock;
  meter: MeterSpec;
  /** cps of the analysed or playing code; null before the first analysis. */
  cps: number | null;
  /** True when the editor supplies the tempo. */
  cpsDefault?: boolean;
  loopBars: number;
  pickup?: boolean;
  keySpec: KeySpec | null;
  lessonKey?: boolean;
  estimatedKey?: boolean;
  tracks: readonly string[];
  /** The words on a track's chip (a unit song: "Kick (Oak)", "Drums (yours, from …)"). Default: `defaultTrackLabel`. */
  trackLabel?(track: string): string;
  /** Optional concise display metadata and grouping for track chips (unit song Make). */
  chipMeta?: ReadonlyMap<string, TransportChipMeta>;
  /** Wave 5: a badge per track label ("Swing 8ths" on a swung track, contracts §6.10). */
  badges?: ReadonlyMap<string, string>;
  mutes: MuteMap;
  onMute(label: string): void;
  playText?: boolean;
  studio?: boolean;
  showPartColors?: boolean;
  transportAction?: ReactNode;
  onSolo(label: string): void;
  onClearSolo?(): void;
  practiceTempo: PracticeTempo;
  onPracticeTempo(): void;
  readOnly?: boolean;
  /**
   * Play/stop, the bar counter and the mute chips only: no tempo, metre, key, practice speed, solo or read-only
   * badge (onboarding's first loop, Workbench `transport="minimal"`).
   */
  minimal?: boolean;
  /** Loop region (absent: no loop control). */
  loop?: TransportLoop;
  /** Metronome (absent: no metronome control). */
  metronome?: TransportMetronome;
  onGrouping?(grouping: number[]): void;
  /** Lens switches and panel toggles (absent: none, e.g. inside a lesson step or before U03.L02). */
  lenses?: TransportLenses;
}

function SwitchGroup({
  label,
  items,
  onToggle,
  testId,
}: {
  label: string;
  items: TransportSwitch[];
  onToggle(id: string): void;
  testId: string;
}) {
  if (items.length === 0) return null;
  return (
    <fieldset className="oak-lens-switch" data-testid={testId}>
      <legend className="oak-lens-switch-label">{label}</legend>
      {items.map((it) => (
        <button
          key={it.id}
          type="button"
          className="oak-toggle oak-toggle--small"
          aria-pressed={it.on}
          aria-keyshortcuts={it.keys || undefined}
          onClick={() => onToggle(it.id)}
          title={`${it.title}${it.keys ? ` (${it.keys})` : ""}${it.hint ? `. ${it.hint}` : ""}`}
          aria-description={it.hint ?? it.title}
          data-pending={it.hint ? "1" : undefined}
          data-testid={`lens-${it.id}`}
        >
          {it.label}
        </button>
      ))}
    </fieldset>
  );
}

/**
 * The panel switches that draw on the roll rather than open a panel: the Toolbox files them as lenses, so the
 * lens bar groups them under "Lenses" with the tracks' lenses, and "Panels" keeps what opens beside the music.
 */
const ROLL_LENS_PANELS: ReadonlySet<string> = new Set(["function", "chord-tones", "range"]);

// A chip's words without a host label ("Bass (Oak)", "Drums"): one rule with the song Make's, in chip-words.ts.
export { defaultTrackLabel };

/** The mute half's tooltip: what a click will do, and why the part is silent when another part is soloed. */
export function chipMuteTitle(
  label: string,
  state: "on" | "muted" | "solo" | "silenced",
  oakBacking = false,
): string {
  if (state === "muted") return `${label} is muted: click to hear it again`;
  if (state === "silenced") return `${label} is silent while another part is soloed`;
  if (oakBacking) return "Oak backing track — plays with your code; click to mute";
  return `Mute ${label}`;
}

/** The muted mark: a struck speaker, so a muted part reads differently from one silenced by another's solo. */
function SpeakerOff() {
  return (
    <svg
      className="oak-chip-muted-mark"
      width="12"
      height="12"
      viewBox="0 0 12 12"
      aria-hidden="true"
      data-testid="chip-muted-mark"
    >
      <path d="M1 4.5h2l3-2.5v8L3 7.5H1z" fill="currentColor" />
      <path d="M8 4l3 4M11 4l-3 4" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  );
}

function keyText(k: KeySpec | null): string | null {
  return k ? keyName(k) : null;
}

function readPosition(p: TransportBarProps, cycle: number) {
  const pos = barBeat(cycle, p.meter, p.loopBars, p.pickup);
  if (!p.minimal || !p.playText || p.pickup) return pos.text;
  const unit =
    p.meter.tempoUnit === "dottedQuarter" ? "Big beat" : p.meter.tempoUnit === "eighth" ? "Eighth" : "Beat";
  const bar = p.loopBars > 1 ? `Bar ${pos.bar} · ` : "";
  return `${bar}${unit} ${pos.beat} of ${p.meter.unitsPerBar}`;
}

/** One cell per written bar. The clock already maps a playing ribbon to score
 * time. Only move the playhead on a frame, never render the editor on a beat. */
function BarRuler({
  clock,
  meter,
  count,
  loop,
}: {
  clock: WorkbenchClock;
  meter: MeterSpec;
  count: number;
  loop: TransportLoop & { ruler: NonNullable<TransportLoop["ruler"]> };
}) {
  const drag = useRef<{ from: number; to: number; left: number; width: number } | null>(null);
  const [preview, setPreview] = useState<LoopRegion | null>(null);
  const dragged = useRef(false);
  const between = (start: number, end: number) => ({
    from: Math.min(start, end),
    bars: Math.abs(start - end) + 1,
  });
  const head = useRef<HTMLSpanElement>(null);
  const anchor = useRef<number | null>(null);
  const { region, select } = loop.ruler;
  useEffect(() => {
    const paint = () => {
      const { playing, audibleCycle } = clock.get();
      const el = head.current;
      if (!el) return;
      el.hidden = !playing;
      if (playing) el.style.transform = `translateX(${((Math.max(0, audibleCycle) % count) * 100) / count}%)`;
    };
    paint();
    return clock.subscribe(paint);
  }, [clock, count]);
  const choose = (index: number, extend: boolean) => {
    // Re-anchor if the loop has since moved via a shortcut or a linked score.
    const previous = anchor.current;
    const start =
      extend && loop.on
        ? previous !== null && previous >= region.from && previous < region.from + region.bars
          ? previous
          : region.from
        : index;
    anchor.current = start;
    select(between(start, index));
  };
  return (
    <fieldset
      style={{ "--bar-min": `${count * 24}px` } as CSSProperties}
      className="studio-ruler"
      data-compound={meter.tempoUnit === "dottedQuarter" || undefined}
      aria-label="Loop bars"
      aria-description="Click a bar to repeat it. Drag, Shift-click or use Shift and the arrow keys to select a range."
      data-testid="bar-ruler"
    >
      {Array.from({ length: count }, (_, index) => (
        <button
          key={index}
          type="button"
          title={`Loop bar ${index + 1} · Drag or Shift-click for a range`}
          aria-label={`Repeat bar ${index + 1}`}
          aria-pressed={loop.on && index >= region.from && index < region.from + region.bars}
          data-preview={
            (preview && index >= preview.from && index < preview.from + preview.bars) || undefined
          }
          onPointerDown={(e) => {
            if (!e.isPrimary || e.button !== 0) return;
            dragged.current = false;
            const rect = e.currentTarget.getBoundingClientRect();
            drag.current = { from: index, to: index, left: rect.left, width: rect.width };
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            const d = drag.current;
            if (!d || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
            const to = Math.max(0, Math.min(count - 1, d.from + Math.floor((e.clientX - d.left) / d.width)));
            if (to === d.to) return;
            d.to = to;
            dragged.current = true;
            setPreview(between(d.from, to));
          }}
          onPointerUp={(e) => {
            const d = drag.current;
            if (!d || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
            // Do not restart a playing loop for every intermediate bar.
            if (dragged.current) {
              anchor.current = d.from;
              select(between(d.from, d.to));
            }
          }}
          onLostPointerCapture={() => {
            drag.current = null;
            setPreview(null);
          }}
          onClick={(e) => {
            if (!dragged.current || e.detail === 0) choose(index, e.shiftKey);
            dragged.current = false;
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape" && drag.current) {
              drag.current = null;
              dragged.current = true;
              setPreview(null);
              e.stopPropagation();
              return;
            }
            if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
            e.preventDefault();
            e.stopPropagation();
            const next = index + (e.key === "ArrowLeft" ? -1 : 1);
            if (next < 0 || next >= count) return;
            e.currentTarget.parentElement?.querySelectorAll("button")[next]?.focus();
            if (e.shiftKey) {
              if (!loop.on) {
                anchor.current = index;
                select({ from: Math.min(index, next), bars: 2 });
              } else choose(next, true);
            }
          }}
        >
          {index + 1}
          <span aria-hidden>
            {Array.from({ length: meter.unitsPerBar }, (_, beat) => (
              <i key={beat} data-group={pulseWeight(meter, beat) === "group" || undefined} />
            ))}
          </span>
        </button>
      ))}
      <span className="studio-needle" aria-hidden ref={head} hidden />
    </fieldset>
  );
}

export function TransportBar(p: TransportBarProps) {
  const Row = p.studio ? "div" : Fragment;
  const counts = METER_GROUPINGS[p.meter.id];
  const counter = useRef<HTMLSpanElement>(null);
  const countAlong = p.minimal && p.playText && !p.pickup && !p.metronome;
  const restingBar = p.loop?.on && p.loop.ruler ? p.loop.ruler.region.from : 0;
  const barLabel = useRef<HTMLSpanElement>(null);
  const [songMixOpen, setSongMixOpen] = useState(false);
  const songMixId = useId();
  useEffect(() => {
    let lastText = "";
    const paint = () => {
      const f = p.clock.get();
      const cycle = f.playing ? f.audibleCycle : restingBar;
      const text = readPosition(p, cycle);
      if (text !== lastText && counter.current) {
        counter.current.textContent = text;
        if (barLabel.current) barLabel.current.textContent = `Bar ${barBeat(cycle, p.meter, p.loopBars).bar}`;
        lastText = text;
      }
    };
    paint();
    return p.clock.subscribe(paint);
  }, [p.clock, p.meter, p.loopBars, p.pickup, p.minimal, p.playText, countAlong, restingBar]);

  // The metronome's visual twin: one dot per tempo unit, the current beat lit while playing.
  const beats = useRef<HTMLSpanElement>(null);
  const showBeats = countAlong || p.metronome?.on;
  useEffect(() => {
    if (!showBeats) return;
    let last = -2;
    const paint = () => {
      const f = p.clock.get();
      const beat = f.playing && f.audibleCycle >= 0 ? beatOf(f.audibleCycle, p.meter.unitsPerBar) : -1;
      if (beat === last || !beats.current) return;
      last = beat;
      beats.current.querySelectorAll("i").forEach((dot, i) => {
        dot.dataset.on = i === beat ? "1" : "0";
      });
    };
    paint();
    return p.clock.subscribe(paint);
  }, [p.clock, p.meter, showBeats, countAlong]);

  const bpm = p.cps ? bpmText(p.cps * p.practiceTempo, p.meter) : null;
  const hasExplicitSongGroup = !p.minimal && p.tracks.some((t) => p.chipMeta?.get(t)?.group === "song");
  const hasDenseBandGroup =
    !hasExplicitSongGroup &&
    !p.minimal &&
    p.tracks.length > 5 &&
    p.tracks.some((t) => t.startsWith("band.")) &&
    p.tracks.some((t) => !t.startsWith("band."));
  const groupedChips = hasExplicitSongGroup || hasDenseBandGroup;
  const primaryTracks = hasExplicitSongGroup
    ? p.tracks.filter((t) => p.chipMeta?.get(t)?.group !== "song")
    : hasDenseBandGroup
      ? p.tracks.filter((t) => !t.startsWith("band."))
      : p.tracks;
  const songTracks = hasExplicitSongGroup
    ? p.tracks.filter((t) => p.chipMeta?.get(t)?.group === "song")
    : hasDenseBandGroup
      ? p.tracks.filter((t) => t.startsWith("band."))
      : [];
  const songMutedCount = songTracks.filter((t) => p.mutes.muted.has(t)).length;
  const songSoloCount = songTracks.filter((t) => chipState(t, p.mutes) === "solo").length;
  const songMixStatus = [
    songSoloCount > 0 ? `${songSoloCount} solo` : null,
    songMutedCount > 0 ? `${songMutedCount} muted` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  useEffect(() => {
    if (songTracks.length === 0) setSongMixOpen(false);
  }, [songTracks.length]);

  const renderChip = (t: string) => {
    const st = chipState(t, p.mutes);
    // One name for the part in the words, the tooltips and what a screen reader says: never the raw track id.
    const label = p.trackLabel ? p.trackLabel(t) : defaultTrackLabel(t);
    const meta = p.chipMeta?.get(t);
    const visibleName = meta?.shortLabel ?? label;
    const isOakBacking = t.startsWith("band.") || label.includes("(Oak)") || meta?.role === "Oak";
    // The learner's own mute stays visible while another part is soloed (it applies again after the solo).
    const userMuted = p.mutes.muted.has(t);
    return (
      <span
        key={t}
        className={`oak-track-chip ${st}${userMuted && st !== "muted" ? " user-muted" : ""}`}
        data-track={t}
        data-state={st}
        data-group={meta?.group}
      >
        <button
          type="button"
          aria-pressed={userMuted}
          aria-label={`Mute ${label}`}
          onClick={() => p.onMute(t)}
          title={chipMuteTitle(label, userMuted ? "muted" : st, isOakBacking)}
          data-testid={`mute-${t}`}
        >
          {userMuted ? (
            <SpeakerOff />
          ) : p.studio ? (
            <i
              aria-hidden
              className="studio-dot"
              style={p.showPartColors ? { backgroundColor: studioPartInk(p.tracks.indexOf(t)) } : undefined}
            />
          ) : null}
          <span>{visibleName}</span>
          {meta?.role ? (
            <span className="oak-chip-role" aria-hidden="true">
              {meta.role}
            </span>
          ) : null}
        </button>
        {p.badges?.get(t) ? (
          <span
            className="oak-swing-badge"
            data-testid={`swing-${t}`}
            title="This line swings: its off-beats land late"
          >
            {p.badges.get(t)}
          </span>
        ) : null}
        {p.minimal ? null : (
          <button
            type="button"
            aria-pressed={st === "solo"}
            aria-label={`Solo ${label}`}
            onClick={() => p.onSolo(t)}
            title={
              st === "solo"
                ? p.mutes.alsoSolo?.length
                  ? `Remove ${label} from the solo group`
                  : "Return to the previous mix"
                : p.mutes.solo === null
                  ? `Solo ${label}. Choose S on another part to hear both.`
                  : `Add ${label} to the solo group`
            }
            data-testid={`solo-${t}`}
          >
            S
          </button>
        )}
      </span>
    );
  };

  const loopHelp = p.loop?.on
    ? "Turn off Loop to play the full piece."
    : p.pickup || p.loopBars === 1
      ? "The full piece plays."
      : `All ${p.loopBars} bars play. Turn on Loop to repeat the selected bars.`;
  return (
    <div className="oak-transport" role="toolbar" aria-label="Transport" data-testid="transport">
      <Row {...(p.studio && { className: "studio-playback" })}>
        <button
          type="button"
          className={p.playText ? "oak-play oak-play-text" : "oak-play"}
          // aria-disabled, not disabled: Chromium moves the focus of a disabled button to <body>, so a keyboard
          // learner pressing Enter on Play would lose their place while the audio starts. While `busy` (preloading
          // samples), clicking the button cancels the in-flight start instead of locking out Stop.
          onClick={p.disabled ? undefined : p.onToggle}
          aria-disabled={p.disabled || undefined}
          aria-busy={p.busy || undefined}
          aria-pressed={p.playing}
          data-testid="play-toggle"
          aria-label={p.playing || p.busy ? "Stop" : "Play"}
        >
          {p.playing || p.busy ? (
            <Square aria-hidden size={13} fill="currentColor" />
          ) : (
            <Play aria-hidden size={14} fill="currentColor" />
          )}
          {p.playText && (p.busy && !p.playing ? "Starting…" : p.playing ? "Stop" : "Play")}
        </button>
        <span
          className={countAlong ? "sr-only" : "oak-counter"}
          ref={counter}
          title="Bar and beat / total bars"
          data-testid="bar-counter"
          aria-live="off"
        >
          {readPosition(p, restingBar)}
        </span>
        {countAlong && (
          <span aria-hidden className="oak-count-along" ref={beats} data-testid="count-along">
            <span ref={barLabel}>Bar 1</span>
            {Array.from({ length: p.meter.unitsPerBar }, (_, i) => (
              <i key={i}>{i + 1}</i>
            ))}
          </span>
        )}
        {p.minimal ? null : (
          <>
            <span className="oak-tempo" data-testid="tempo">
              {/* No tempo until the code has run once: show the meter alone rather than a dash. */}
              {bpm ? `${bpm} BPM · ` : ""}
              {timeSignature(p.meter)}
              {p.meter.tempoUnit !== "quarter" ? ` · ${pulseName(p.meter)}` : ""}
              {p.cpsDefault ? (
                <span
                  className="oak-muted"
                  title="This music uses the editor’s tempo. Add setcpm to choose another."
                >
                  {" "}
                  (default)
                </span>
              ) : null}
            </span>
            {keyText(p.keySpec) ? (
              <span
                className="oak-key-name"
                data-testid="transport-key"
                title={
                  p.lessonKey
                    ? "The lesson uses this key as a reference. Individual chords can change."
                    : undefined
                }
              >
                {p.estimatedKey ? "Likely " : p.lessonKey ? "Lesson key · " : ""}
                {keyText(p.keySpec)}
              </span>
            ) : null}
            <button
              type="button"
              className="oak-link-button"
              onClick={p.onPracticeTempo}
              title="Practice tempo (the code is untouched)"
            >
              {p.studio && <Gauge aria-hidden size={16} />}
              {p.studio ? <span className="sr-only">Practice </span> : "Practice "}
              {Math.round(p.practiceTempo * 100)}%
            </button>
          </>
        )}
        {p.loop?.ruler && (
          <BarRuler
            clock={p.clock}
            meter={p.meter}
            count={p.loopBars}
            loop={{ ...p.loop, ruler: p.loop.ruler }}
          />
        )}
        {p.loop ? (
          <span className="oak-loop-step" data-testid="loop-control">
            <button
              type="button"
              className="oak-toggle"
              aria-pressed={p.loop.on}
              aria-description={loopHelp}
              aria-keyshortcuts="L"
              onClick={p.loop.onToggle}
              title={`${loopHelp} L toggles Loop. [ and ] change its length. Shift+[ and Shift+] move it.`}
              data-testid="loop-toggle"
            >
              {p.studio && <Repeat2 aria-hidden size={16} />}
              Loop {p.loop.label}
              {p.loopBars > 1 && (
                <span className={p.studio ? "sr-only" : undefined} aria-hidden>
                  {" "}
                  · {p.loop.on ? "On" : "Off"}
                </span>
              )}
            </button>
            <span className="oak-loop-buttons">
              <button
                type="button"
                aria-label="Loop one bar shorter"
                title="Shorter ([)"
                disabled={!p.loop.can.shrink}
                onClick={() => p.loop?.onStep("shrink")}
              >
                −
              </button>
              <button
                type="button"
                aria-label="Loop one bar longer"
                title="Longer (])"
                disabled={!p.loop.can.extend}
                onClick={() => p.loop?.onStep("extend")}
              >
                +
              </button>
              <button
                type="button"
                aria-label="Move the loop one bar earlier"
                title="Earlier (Shift+[)"
                disabled={!p.loop.can.earlier}
                onClick={() => p.loop?.onStep("earlier")}
              >
                ‹
              </button>
              <button
                type="button"
                aria-label="Move the loop one bar later"
                title="Later (Shift+])"
                disabled={!p.loop.can.later}
                onClick={() => p.loop?.onStep("later")}
              >
                ›
              </button>
            </span>
          </span>
        ) : null}
        {p.metronome ? (
          <button
            type="button"
            className="oak-toggle"
            aria-pressed={p.metronome.on}
            onClick={p.metronome.onToggle}
            title={`Metronome (M) · ${meterWithCount(p.meter)} · one click per ${pulseName(p.meter)}. The first is strongest.`}
            data-testid="metronome-toggle"
          >
            {p.studio && <Timer size={17} aria-hidden />}
            <span className={p.studio ? "studio-click-label" : undefined}>Metronome</span>
            {p.metronome.on ? (
              <span className="oak-beats" ref={beats} aria-hidden data-testid="metronome-beats">
                {Array.from({ length: Math.max(1, Math.round(p.meter.unitsPerBar)) }, (_, i) => (
                  <i
                    key={i}
                    data-accent={i === 0 ? "1" : "0"}
                    data-group={pulseWeight(p.meter, i) === "group" ? "1" : undefined}
                    data-on="0"
                  />
                ))}
              </span>
            ) : null}
          </button>
        ) : null}
        {p.metronome && p.onGrouping && counts ? (
          <label
            className="flex items-center gap-1"
            title="Move the click accents and the Roll’s group lines. Your notes and tempo stay the same."
          >
            Count
            <select
              className="rounded-control border border-control-border bg-control px-1 py-1 text-text"
              aria-label="Group the count"
              value={p.meter.grouping.join("+")}
              onChange={(e) => {
                const next = counts.find((g) => g.join("+") === e.target.value);
                if (next) p.onGrouping?.([...next]);
              }}
            >
              {counts.map((g) => (
                <option key={g.join("+")} value={g.join("+")}>
                  {g.join("+")}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        {p.transportAction}
      </Row>
      {p.lenses ? (
        <Row {...(p.studio && { className: "studio-display", tabIndex: -1 })}>
          <SwitchGroup
            label="Labels"
            items={p.lenses.labels}
            onToggle={p.lenses.onToggle}
            testId="lens-switch"
          />
          <SwitchGroup
            label="Panels"
            items={p.lenses.panels.filter((it) => !ROLL_LENS_PANELS.has(it.id))}
            onToggle={p.lenses.onToggle}
            testId="panel-switch"
          />
          <SwitchGroup
            label="Lenses"
            items={[
              ...p.lenses.panels.filter((it) => ROLL_LENS_PANELS.has(it.id)),
              ...(p.lenses.track ?? []),
            ]}
            onToggle={p.lenses.onToggle}
            testId="roll-lens-switch"
          />
          {p.lenses.notice ? (
            <span className="oak-lens-notice" data-testid="lens-notice" role="status">
              {p.lenses.notice}
            </span>
          ) : null}
        </Row>
      ) : null}
      <span className={groupedChips ? "oak-chips oak-chips--grouped" : "oak-chips"}>
        {p.studio && (
          <span className="studio-mix-title">
            <AudioLines aria-hidden size={17} /> {p.tracks.length ? "Mix" : "Score"}
          </span>
        )}
        {groupedChips ? (
          <>
            <span className="oak-chips-row">
              <span className="oak-chips-strip" data-testid="primary-chips">
                {primaryTracks.map(renderChip)}
              </span>
              <span className="oak-chips-actions">
                <button
                  type="button"
                  className="oak-toggle oak-song-mix-toggle"
                  aria-expanded={songMixOpen}
                  aria-controls={songMixId}
                  data-testid="song-mix-toggle"
                  onClick={() => setSongMixOpen((open) => !open)}
                >
                  Song mix ({songTracks.length})
                  {songMixStatus ? (
                    <span className="oak-song-mix-badge" data-testid="song-mix-status">
                      · {songMixStatus}
                    </span>
                  ) : null}
                </button>
                {!p.minimal && p.mutes.solo !== null && p.onClearSolo && (
                  <button
                    type="button"
                    className="shrink-0 rounded-control px-2 py-1 text-sm font-medium hover:bg-surface-2"
                    onClick={p.onClearSolo}
                    title="Return to the previous mix, keeping your mutes"
                    data-testid="clear-solo"
                  >
                    Clear solo
                  </button>
                )}
              </span>
            </span>
            {songMixOpen ? (
              <span id={songMixId} className="oak-chips-song" data-testid="song-mix-panel">
                {songTracks.map(renderChip)}
              </span>
            ) : null}
          </>
        ) : (
          <>
            {countAlong && p.tracks.length > 0 && (
              <span className="oak-mute-label" aria-hidden>
                Mute
              </span>
            )}
            {p.tracks.map(renderChip)}
            {!p.minimal && p.mutes.solo !== null && p.onClearSolo && (
              <button
                type="button"
                className="rounded-control px-2 py-1 text-sm font-medium hover:bg-surface-2"
                onClick={p.onClearSolo}
                title="Return to the previous mix, keeping your mutes"
                data-testid="clear-solo"
              >
                Clear solo
              </button>
            )}
          </>
        )}
      </span>
      {p.readOnly && !p.minimal ? <span className="oak-badge">read-only</span> : null}
    </div>
  );
}
