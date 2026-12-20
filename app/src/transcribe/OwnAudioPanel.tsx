// The learner's own recording beside the Workbench (contracts §6.12 L7; ux §9 "BeatGrid", "Your songs"): the
// bar grid (tempo by tapping, the first downbeat, the meter), named sections, the learner's notes, and the
// self-assessed checklist. Own-audio work is graded by the learner (`grading.mode: 'self'`): nothing here is a
// pass or a fail.
import type { TranscriptionDetail } from "@oak/api";
import { OakApiError } from "@oak/api";
import { type KeySpec, METER_IDS, type MeterId, SCALE_MODES, type SwingSpec } from "@oak/content-kit";
import { clsx } from "clsx";
import { Bookmark, ChevronsLeft, ChevronsRight, Hand, Trash2 } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { countedMeter } from "../lib/meter.ts";
import { useTranscriptionPatch, useTranscriptionSettings } from "../lib/queries.ts";
import { Button } from "../ui/kit/Button.tsx";
import { Card, Kbd } from "../ui/kit/basics.tsx";
import { SegmentedControl } from "../ui/kit/Controls.tsx";
import { toast } from "../ui/kit/Toast.tsx";
import { deferredSave } from "./deferred-save.ts";
import { type FormMap, formLettersOf, formSummary, sectionsOf, setLabel } from "./form-map.ts";
import { GroupingSelect } from "./GroupingSelect.tsx";
import {
  type BarGrid,
  BPM_MAX,
  BPM_MIN,
  beatSecOfGrid,
  formatTime,
  type GridFeel,
  gridOf,
  groupingText,
  isCompound,
  isOddEighths,
  type Loop,
  loopLabel,
  nudgeDownbeat,
  scaleTempo,
  tapProgress,
} from "./grid.ts";
import { CHECK_LEVELS, checklistProgress, checklistRows, selfScoreOf } from "./import.ts";
import { canonicalTonic, selectableTonics, tonicPitchClass, tonicsForMode } from "./pitch.ts";
import { type DownbeatCheck, openingPhrase, sameLoop, tappedGrid, tempoAtMark } from "./recording.ts";
import { countLabel, tapCue } from "./recording-count.ts";
import type { Section } from "./SourceView.tsx";
import type { TransportState } from "./transport.ts";

const show = (t: string) => t.replace("#", "♯").replace(/(?<=[A-G])b/, "♭");

/** Listening and correction stay beside the waveform, where the learner places both marks. */
export function RecordingCues({
  project,
  grid,
  state,
  busy,
  check,
  checking,
  onMark,
  onTempo,
  onListen,
  onPause,
  onSeek,
  onStop,
  onRate,
}: {
  project: TranscriptionDetail;
  grid: BarGrid | null;
  state: TransportState;
  busy: boolean;
  check: DownbeatCheck | null;
  checking: { restore: Loop | null } | null;
  onMark(): void;
  onTempo(bpm: number): void;
  onListen(loop: Loop, checking: boolean): void;
  onPause(): void;
  onSeek(timeS: number): void;
  onStop(restore: Loop | null): void;
  onRate(rate: number): void;
}) {
  const phrase = grid && openingPhrase(grid, state.durationS);
  const fit =
    checking && !state.playing && grid && check ? tempoAtMark(grid, project.meter, check, state.time) : null;
  const maxMs = grid ? Math.floor(grid.barSec * 50 - 1) * 10 : 0;
  const offset = fit?.offsetMs ?? 0;
  const delta = offset === 0 ? "On the line" : `${Math.abs(offset)} ms ${offset < 0 ? "early" : "late"}`;
  const finish = (bpm?: number) => {
    const previous = checking?.restore ?? null;
    const next = bpm ? gridOf(bpm, project.meter, project.downbeatS) : null;
    onStop(next && sameLoop(previous, phrase) ? openingPhrase(next, state.durationS) : previous);
    if (bpm) onTempo(bpm);
  };
  return (
    <div
      className="flex flex-wrap items-center gap-2 border-t border-border pt-2 text-sm"
      data-testid="recording-cues"
    >
      {checking && check ? (
        <>
          <p className="min-w-[14rem] flex-1 text-text-2">
            Count into bar {check.bar} at {formatTime(check.expectedS)}. Pause and mark its first beat on the
            waveform or with the slider. Start from the predicted beat. Moving it sets one tempo for the whole
            recording and keeps bar 1 fixed.
          </p>
          {!state.playing ? (
            <label className="flex items-center gap-2">
              <input
                type="range"
                min={-maxMs}
                max={maxMs}
                step={10}
                value={Math.round(offset / 10) * 10}
                aria-label={`Bar ${check.bar} downbeat offset`}
                aria-valuetext={fit ? delta : "Choose the downbeat"}
                className="w-28 accent-accent"
                onChange={(e) => onSeek(check.expectedS + e.target.valueAsNumber / 1000)}
              />
              <span className="min-w-[6rem] tabular-nums" data-testid="drift-offset">
                {fit ? delta : "Set offset"}
              </span>
            </label>
          ) : null}
          <Button
            size="sm"
            disabled={
              busy || (!state.playing && (!fit || fit.bpm === Math.round((project.bpm ?? 0) * 10) / 10))
            }
            onClick={() => {
              if (state.playing) {
                onPause();
                onSeek(check.expectedS);
              } else if (fit) finish(fit.bpm);
            }}
            data-testid="fit-tempo"
          >
            {fit ? `Use ${fit.bpm} BPM` : state.playing ? "Pause to adjust" : `Mark bar ${check.bar}`}
          </Button>
          <Button size="sm" variant="ghost" onClick={() => finish()}>
            Keep tempo
          </Button>
        </>
      ) : (
        <>
          <Button size="sm" disabled={busy || state.time >= state.durationS} onClick={onMark}>
            Bar 1 starts here
          </Button>
          {check ? (
            <Button
              size="sm"
              disabled={busy}
              data-testid="check-drift"
              onClick={() => onListen(check.loop, true)}
            >
              Check bar {check.bar}
            </Button>
          ) : null}
          {phrase ? (
            <Button
              size="sm"
              variant="primary"
              data-testid="loop-opening"
              disabled={busy}
              onClick={() => onListen(phrase, false)}
            >
              Loop {loopLabel(phrase, grid)}
            </Button>
          ) : null}
          <p className="min-w-[14rem] flex-1 text-text-2">
            {project.downbeatS === null
              ? "Listen past any pickup. Pause and click the waveform on the first beat of the first full bar."
              : !grid
                ? "Bar 1 is marked. Play and tap T on eight steady beats, or enter the tempo below."
                : !phrase
                  ? "There’s less than a bar left. Check the first beat or drag across a shorter phrase."
                  : state.loop
                    ? "Follow one part. Compare with Both at full speed. Unsure about a note or its timing? Try another reading below."
                    : check
                      ? "Check that a later bar still lands on the beat. Then loop the opening and trace its shape."
                      : "Loop the first bar. Trace the tune and find its last note."}
          </p>
        </>
      )}
      <Button
        size="sm"
        variant="ghost"
        onClick={() => onRate(state.rate === 1 ? 0.75 : 1)}
        data-testid="recording-speed"
      >
        {state.rate === 1 ? "Slow to 75%" : "Full speed"}
      </Button>
    </div>
  );
}

/** The recording's grid. The first tap can supply bar 1 if it hasn't been marked on the waveform. */
export function TempoCard({
  project,
  grid,
  taps,
  onClearTaps,
  onApply,
  durationS,
  onTap,
  playing,
  swing,
  onSwing,
  feel,
  onFeel,
  busy = false,
}: {
  project: TranscriptionDetail;
  grid: BarGrid | null;
  taps: readonly number[];
  onClearTaps(): void;
  onApply(p: {
    bpm?: number;
    downbeatS?: number;
    meter?: MeterId;
    countGrouping?: number[] | null;
    key?: KeySpec | null;
  }): void;
  durationS: number;
  /** One tap (also the key T); starts the recording when it is stopped. */
  onTap(): void;
  /**
   * A tempo or bar-1 change is being saved: the steps that start from the saved value (double, halve) wait for
   * it, so a quick second click never starts from the old tempo.
   */
  busy?: boolean;
  playing: boolean;
  swing: boolean;
  onSwing(on: boolean): void;
  /**
   * Wave 6: the feel of the grid, with triplets as a third choice (the grid then divides each beat in three). When
   * given, the feel switch offers all three and reports through `onFeel`; a compound meter needs no feel.
   */
  feel?: GridFeel;
  onFeel?(feel: GridFeel): void;
}) {
  const counted = countedMeter(project.meter ?? "4/4", project.settings?.countGrouping);
  const compound = isCompound(project.meter);
  // An odd meter in eighths (7/8, 9/8i) is drawn by its groups; it is never swung here.
  const odd = isOddEighths(project.meter);
  const estimate = tappedGrid(taps, project.downbeatS);
  const [typedBpm, setTypedBpm] = useState<string | null>(null);
  const [tempoEdit] = useState(() => deferredSave(300));
  useEffect(() => tempoEdit.flush, [tempoEdit]);
  const bpmId = useId();
  const firstRun = !grid || project.downbeatS === null;
  const prog = tapProgress(taps);
  const beat = grid ? beatSecOfGrid(grid, (project.meter ?? "4/4") as MeterId) : null;
  const earlier =
    beat !== null && project.downbeatS !== null ? nudgeDownbeat(project.downbeatS, beat, -1) : null;
  const later =
    beat !== null && project.downbeatS !== null ? nudgeDownbeat(project.downbeatS, beat, 1) : null;
  const keyTonics = selectableTonics(project.key?.mode ?? "major", project.key?.tonic);
  return (
    <Card
      className={clsx("flex flex-col gap-2.5 p-4", firstRun && "border-accent")}
      data-testid="tempo-card"
      data-first-run={firstRun || undefined}
    >
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-h3">{firstRun ? "Set the bars" : "Bars"}</h2>
        {grid ? (
          <span className="text-sm text-text-3 tabular-nums" data-testid="grid-summary">
            {Math.round((project.bpm ?? 0) * 10) / 10} BPM · bar 1 at {formatTime(project.downbeatS ?? 0)}
          </span>
        ) : null}
      </div>

      <section aria-labelledby={`${bpmId}-tap`} className="flex flex-col gap-1.5" data-testid="tap-step">
        <h3 id={`${bpmId}-tap`} className="font-sans text-sm font-semibold text-text-2">
          Tap along
        </h3>
        <p className="text-sm text-text-2">
          {project.downbeatS === null
            ? "Mark bar 1 on the waveform or let your first tap set it. Tap eight steady beats."
            : "Tap eight beats anywhere in the recording to set the tempo. Bar 1 stays fixed."}{" "}
          {tapCue(counted.id, counted.grouping)}
        </p>
        <SegmentedControl
          label="Meter"
          size="sm"
          className="max-w-full flex-wrap"
          value={project.meter ?? "4/4"}
          options={METER_IDS.map((m) => ({
            value: m,
            label: countLabel(m, m === counted.id ? counted.grouping : undefined),
          }))}
          onChange={(meter) => {
            onClearTaps();
            onApply({ meter });
          }}
        />
        <GroupingSelect
          meter={counted}
          busy={busy}
          change={(m) => onApply({ countGrouping: m === countedMeter(m.id) ? null : [...m.grouping] })}
        />
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant={firstRun ? "primary" : "secondary"}
            icon={<Hand aria-hidden className="size-4" />}
            onClick={onTap}
            data-testid="tap-button"
          >
            {playing ? "Tap" : "Play and tap"} <Kbd tone={firstRun ? "inverse" : "default"}>T</Kbd>
          </Button>
          <span className="flex items-center gap-1" aria-hidden>
            {Array.from({ length: prog.of }, (_, i) => (
              <span
                key={i}
                className={clsx("size-2 rounded-full", i < prog.count ? "bg-accent" : "bg-border")}
              />
            ))}
          </span>
          <span className="text-sm text-text-2 tabular-nums" aria-live="polite" data-testid="taps">
            {taps.length === 0
              ? "No taps yet"
              : `${prog.count} of ${prog.of}${estimate ? ` · about ${estimate.bpm} BPM · bar 1 at ${formatTime(estimate.downbeatS)}` : ""}`}
          </span>
          {estimate && taps.length < prog.of ? (
            <Button
              size="sm"
              disabled={busy}
              onClick={() => {
                onApply(estimate);
                onClearTaps();
              }}
              data-testid="use-taps"
            >
              Use this
            </Button>
          ) : null}
          {taps.length > 0 ? (
            <Button size="sm" variant="ghost" onClick={onClearTaps}>
              Clear taps
            </Button>
          ) : null}
        </div>
      </section>

      <section aria-labelledby={`${bpmId}-check`} className="flex flex-col gap-1.5" data-testid="check-step">
        <h3 id={`${bpmId}-check`} className="font-sans text-sm font-semibold text-text-2">
          Check bar 1
        </h3>
        <p className="text-sm text-text-2">
          {grid
            ? "If every line misses by the same amount, move bar 1. If the gap grows, check the tempo against a later bar."
            : "You can fine-tune the first beat here after marking it."}
        </p>
        <p className="text-sm">
          <span className="text-text-2">Bar 1 at </span>
          <span className="tabular-nums" data-testid="downbeat">
            {project.downbeatS !== null ? formatTime(project.downbeatS) : "not set"}
          </span>
        </p>
        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            size="sm"
            icon={<ChevronsLeft aria-hidden className="size-4" />}
            disabled={busy || earlier === null}
            onClick={() => earlier !== null && onApply({ downbeatS: earlier })}
            aria-label="Move bar 1 a beat earlier (Shift+Left)"
            data-testid="beat-earlier"
          >
            A beat earlier
          </Button>
          <Button
            size="sm"
            icon={<ChevronsRight aria-hidden className="size-4" />}
            disabled={busy || later === null || later >= durationS}
            onClick={() => later !== null && onApply({ downbeatS: later })}
            aria-label="Move bar 1 a beat later (Shift+Right)"
            data-testid="beat-later"
          >
            A beat later
          </Button>
          <Button
            size="sm"
            variant="ghost"
            disabled={busy || project.downbeatS === null || project.downbeatS <= 0}
            aria-label="Move bar 1 earlier by 10 milliseconds"
            onClick={() => onApply({ downbeatS: Math.max(0, (project.downbeatS ?? 0) - 0.01) })}
          >
            −10 ms
          </Button>
          <Button
            size="sm"
            variant="ghost"
            disabled={busy || project.downbeatS === null || project.downbeatS + 0.01 >= durationS}
            aria-label="Move bar 1 later by 10 milliseconds"
            onClick={() => onApply({ downbeatS: (project.downbeatS ?? 0) + 0.01 })}
          >
            +10 ms
          </Button>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-sm text-text-2">Tapped every other beat, or every half beat?</span>
          <Button
            size="sm"
            variant="ghost"
            disabled={busy || project.bpm === null || scaleTempo(project.bpm, 2) === null}
            onClick={() =>
              project.bpm !== null && onApply({ bpm: scaleTempo(project.bpm, 2) ?? project.bpm })
            }
            data-testid="tempo-double"
          >
            Double it
          </Button>
          <Button
            size="sm"
            variant="ghost"
            disabled={busy || project.bpm === null || scaleTempo(project.bpm, 0.5) === null}
            onClick={() =>
              project.bpm !== null && onApply({ bpm: scaleTempo(project.bpm, 0.5) ?? project.bpm })
            }
            data-testid="tempo-half"
          >
            Halve it
          </Button>
        </div>
      </section>

      <div className="flex flex-wrap items-center gap-2 border-t border-border pt-2.5">
        <div className="flex min-w-0 flex-col gap-1">
          <label className="flex items-center gap-1.5 text-sm" htmlFor={bpmId}>
            <span className="text-text-2">Tempo</span>
            <input
              id={bpmId}
              aria-describedby={`${bpmId}-unit`}
              type="number"
              min={BPM_MIN}
              max={BPM_MAX}
              step={0.1}
              value={typedBpm ?? (project.bpm === null ? "" : Math.round(project.bpm * 10) / 10)}
              placeholder="BPM"
              onChange={(e) => {
                setTypedBpm(e.target.value);
                const bpm = e.target.valueAsNumber;
                if (bpm >= BPM_MIN && bpm <= BPM_MAX)
                  tempoEdit.schedule(() => onApply({ bpm: Math.round(bpm * 10) / 10 }));
                else tempoEdit.cancel();
              }}
              onBlur={() => {
                tempoEdit.flush();
                setTypedBpm(null);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") e.currentTarget.blur();
              }}
              className="h-8 w-20 rounded-control border border-border bg-surface px-2 tabular-nums text-text"
              data-testid="bpm-input"
            />
            <span className="text-text-2">BPM</span>
          </label>
          <p id={`${bpmId}-unit`} className="text-xs text-text-2">
            {counted.tempoUnit === "dottedQuarter"
              ? `Count ${counted.unitsPerBar} beats per bar. Each beat is 3 ticks (a dotted quarter).`
              : counted.tempoUnit === "eighth"
                ? `Count every tick. There are ${counted.unitsPerBar} eighth notes per bar.`
                : `Count ${counted.unitsPerBar} beats per bar, one per quarter note.`}
          </p>
        </div>
        <span className="flex max-w-full flex-wrap items-center gap-1.5 text-sm">
          <span className="text-text-2">Key</span>
          <select
            aria-label="Key: tonic"
            value={project.key?.tonic ?? ""}
            onChange={(e) =>
              onApply({
                key: e.target.value ? { tonic: e.target.value, mode: project.key?.mode ?? "major" } : null,
              })
            }
            className="h-8 rounded-control border border-border bg-surface px-1.5 text-text"
            data-testid="key-tonic"
          >
            <option value="">not set</option>
            {keyTonics.map((t) => (
              <option key={t} value={t}>
                {show(t)}
              </option>
            ))}
          </select>
          <select
            aria-label="Key: mode"
            value={project.key?.mode ?? ""}
            disabled={!project.key}
            onChange={(e) => {
              if (!project.key) return;
              const nextMode = e.target.value as KeySpec["mode"];
              const prevList = tonicsForMode(project.key.mode);
              const pc = tonicPitchClass(project.key.tonic);
              const nextTonic =
                pc !== null && prevList.includes(project.key.tonic)
                  ? canonicalTonic(pc, nextMode)
                  : project.key.tonic;
              onApply({ key: { tonic: nextTonic, mode: nextMode } });
            }}
            className="h-8 min-w-0 flex-1 rounded-control border border-border bg-surface px-1.5 text-text disabled:opacity-50"
          >
            {!project.key ? <option value="">mode</option> : null}
            {SCALE_MODES.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </span>
        {/* The panel is a 20rem column: four feels wrap inside the control rather than run out of it. */}
        <span className="flex min-w-0 flex-wrap items-center gap-1.5" data-testid="swing-switch">
          {feel !== undefined && onFeel ? (
            <SegmentedControl
              label="Feel (W swings 8ths, G swings 16ths)"
              size="sm"
              className="max-w-full flex-wrap"
              value={compound || odd ? "straight" : feel}
              options={[
                { value: "straight" as GridFeel, label: compound ? "In three" : "Straight" },
                {
                  value: "swing" as GridFeel,
                  label: "Swing 8ths",
                  disabled: !swingMeter(project.meter),
                },
                {
                  value: "swing16" as GridFeel,
                  label: "Swing 16ths",
                  disabled: !swingMeter(project.meter),
                },
                { value: "triplet" as GridFeel, label: "Triplets", disabled: compound || odd },
              ]}
              onChange={(v) => onFeel(v)}
            />
          ) : (
            <SegmentedControl
              label="Feel (W)"
              size="sm"
              value={swing ? "swing" : "straight"}
              options={[
                { value: "straight", label: "Straight" },
                { value: "swing", label: "Swing 8ths", disabled: !swingMeter(project.meter) },
              ]}
              onChange={(v) => onSwing(v === "swing")}
            />
          )}
          <Kbd>W</Kbd>
          {feel !== undefined && onFeel ? <Kbd>G</Kbd> : null}
        </span>
      </div>
      {grid ? (
        <p className="text-sm text-text-3">
          A bar is {grid.barSec.toFixed(2)} s.{" "}
          {compound
            ? `BPM counts the dotted quarter; the grid marks each beat's three eighths. `
            : odd
              ? `The grid marks the eighths in their groups (${groupingText(project.meter, counted.grouping)}); BPM counts the eighth. `
              : feel === "triplet"
                ? "The grid marks three to each beat. "
                : feel === "swing16"
                  ? "The grid marks the swung 16ths: the second of each pair two thirds of the way through its eighth. "
                  : swing
                    ? "The grid marks the swung off-beats at two thirds of each beat. "
                    : ""}
          Compare Source and Mine on the same loop. Both lets you hear where your notes fall against the
          recording.
        </p>
      ) : null}
    </Card>
  );
}

/** Swing is for simple meters only (contracts §6.10: never in compound meters). */
export const swingMeter = (meter: string | null): boolean => !isCompound(meter) && !isOddEighths(meter);

const SWING_KEY = (id: string) => `oak.transcribe.swing.${id}`;
/** The feel of an own-audio project (kept in this browser until the server keeps it: apiNotes). */
export function readSwing(id: string): boolean {
  try {
    return localStorage.getItem(SWING_KEY(id)) === "1";
  } catch {
    return false;
  }
}
/**
 * The own-audio feel: the server's `settings.swing` (Wave 5, `null` straight), else what this browser remembered
 * before the server kept it (projects switched before the field existed).
 */
export function projectSwing(p: {
  id: string;
  settings?: { swing?: SwingSpec | null | undefined } | undefined;
}): boolean {
  const kept = p.settings?.swing;
  return kept === undefined ? readSwing(p.id) : kept !== null;
}
const FEEL_KEY = (id: string) => `oak.transcribe.feel.${id}`;
/**
 * Triplets on the grid of an own-audio project. The server keeps the swing (`settings.swing`); it has no field for
 * a triplet grid yet (apiNotes), so this browser remembers it.
 */
export function readTriplets(id: string): boolean {
  try {
    return localStorage.getItem(FEEL_KEY(id)) === "triplet";
  } catch {
    return false;
  }
}
export function writeTriplets(id: string, on: boolean): void {
  try {
    if (on) localStorage.setItem(FEEL_KEY(id), "triplet");
    else localStorage.removeItem(FEEL_KEY(id));
  } catch {
    // storage blocked: the choice lasts for this visit
  }
}
/** The feel the swing switch stores: triplet swing on the eighths, or straight. */
export const SWUNG_EIGHTHS: SwingSpec = { subdivision: 8, amount: 1 / 3 };
/** Wave 7: swung 16ths (R1.L02, `swingBy(1/3, 8)` in 4/4), the second swing the feel switch stores. */
export const SWUNG_SIXTEENTHS: SwingSpec = { subdivision: 16, amount: 1 / 3 };
/** Whether the own-audio feel kept on the server is swung 16ths. */
export function projectSwing16(p: {
  settings?: { swing?: SwingSpec | null | undefined } | undefined;
}): boolean {
  return p.settings?.swing?.subdivision === 16;
}
export function writeSwing(id: string, on: boolean): void {
  try {
    if (on) localStorage.setItem(SWING_KEY(id), "1");
    else localStorage.removeItem(SWING_KEY(id));
  } catch {
    // storage blocked: the switch lasts for this visit
  }
}

export function SectionsCard({
  sections,
  loop,
  onAdd,
  onRemove,
  onLoop,
}: {
  sections: readonly Section[];
  loop: Loop | null;
  onAdd(label: string): void;
  onRemove(id: string): void;
  onLoop(s: Section): void;
}) {
  const [name, setName] = useState("");
  const inputId = useId();
  return (
    <Card className="flex flex-col gap-2 p-4" data-testid="sections">
      <h2 className="text-h3">Sections</h2>
      <form
        className="flex items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!loop || !name.trim()) return;
          onAdd(name.trim());
          setName("");
        }}
      >
        <label htmlFor={inputId} className="sr-only">
          Section name
        </label>
        <input
          id={inputId}
          value={name}
          maxLength={40}
          onChange={(e) => setName(e.target.value)}
          placeholder={loop ? "Name this loop: Verse, Chorus…" : "Set a loop first"}
          disabled={!loop}
          className="h-8 min-w-0 flex-1 rounded-control border border-border bg-surface px-2 text-sm text-text disabled:opacity-60"
        />
        <Button
          size="sm"
          type="submit"
          icon={<Bookmark aria-hidden className="size-4" />}
          disabled={!loop || !name.trim()}
        >
          Add
        </Button>
      </form>
      {sections.length === 0 ? (
        <p className="text-sm text-text-3">Named sections appear on the waveform; click one to loop it.</p>
      ) : (
        <ul className="flex flex-col gap-1">
          {sections.map((s) => (
            <li key={s.id} className="flex items-center gap-2 text-sm">
              <button
                type="button"
                onClick={() => onLoop(s)}
                className="flex-1 rounded-control px-1 py-0.5 text-left hover:bg-surface-2"
              >
                <span className="font-medium">{s.label}</span>{" "}
                <span className="tabular-nums text-text-3">
                  {formatTime(s.startS)}–{formatTime(s.endS)}
                </span>
              </button>
              <button
                type="button"
                aria-label={`Remove the section ${s.label}`}
                onClick={() => onRemove(s.id)}
                className="inline-flex size-7 items-center justify-center rounded-control text-text-3 hover:bg-surface-2 hover:text-text"
              >
                <Trash2 aria-hidden className="size-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

export function NotesCard({ project }: { project: TranscriptionDetail }) {
  const put = useTranscriptionSettings();
  const [text, setText] = useState(project.settings?.notes ?? "");
  const [state, setState] = useState<"saved" | "saving" | "unsaved" | "unavailable" | "failed">("saved");
  const [edits] = useState(() => deferredSave(800));
  const id = useId();
  useEffect(() => edits.flush, [edits]);
  const save = (value: string) => {
    setState("saving");
    put.mutate(
      { params: { id: project.id }, body: { notes: value } },
      {
        onSuccess: () => {
          if (!edits.pending) setState("saved");
        },
        onError: (e) => {
          if (!edits.pending)
            setState(e instanceof OakApiError && e.code === "not_implemented" ? "unavailable" : "failed");
        },
      },
    );
  };
  return (
    <Card className="flex flex-col gap-1.5 p-4">
      <label htmlFor={id} className="text-h3">
        Notes
      </label>
      <p className="text-sm text-text-2">
        Where did you hear a difference? Note the bar, what you changed and what you heard at full speed.
      </p>
      <textarea
        id={id}
        value={text}
        maxLength={4000}
        rows={3}
        onChange={(e) => {
          const v = e.target.value;
          setText(v);
          setState("unsaved");
          edits.schedule(() => save(v));
        }}
        onBlur={edits.flush}
        placeholder="I heard the bass just before bar 2. I moved it to the last eighth of bar 1…"
        className="w-full resize-y rounded-control border border-border bg-surface p-2 text-sm text-text"
        data-testid="notes"
      />
      <p className="text-sm text-text-3" aria-live="polite" data-testid="notes-state">
        {state === "saving"
          ? "Saving…"
          : state === "unsaved"
            ? "Not saved yet"
            : state === "unavailable"
              ? "Notes can't be kept on this server yet."
              : state === "failed"
                ? "Your notes couldn’t be saved."
                : "Your notes stay private unless you paste them into the tutor."}
      </p>
      {state === "failed" ? (
        <Button size="sm" onClick={() => save(text)}>
          Retry saving notes
        </Button>
      ) : null}
    </Card>
  );
}

export function ChecklistCard({
  project,
  withForm = false,
  saveBeforeDone,
  saving,
}: {
  project: TranscriptionDetail;
  saveBeforeDone: (() => Promise<boolean>) | null;
  saving: boolean;
  /** The recording's sections are mapped (a full arrangement): the checklist asks about the form too. */
  withForm?: boolean;
}) {
  const patch = useTranscriptionPatch(project.id);
  const [list, setList] = useState<Record<string, number>>(project.checklist);
  const rows = checklistRows(withForm || typeof list.form === "number");
  const prog = checklistProgress(list, rows);
  const set = (id: string, v: number) => {
    const next = { ...list, [id]: v };
    setList(next);
    patch.mutate(
      { params: { id: project.id }, body: { checklist: next, selfScore: selfScoreOf(next, rows) } },
      {
        onError: (e) => {
          setList(list);
          toast.error("Couldn't save the checklist", e.message);
        },
      },
    );
  };
  return (
    <Card className="flex flex-col gap-2 p-4" data-testid="checklist">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-h3">How close is it?</h2>
        <span className="text-sm text-text-3">
          {prog.answered} of {prog.total}
        </span>
      </div>
      <p className="text-sm text-text-2">
        Play the same phrase on Source and Mine. Try Both at full speed. Judge only the parts you compared.
      </p>
      <ul className="flex flex-col gap-2.5">
        {rows.map((row) => {
          const v = list[row.id];
          return (
            <li key={row.id} className="flex flex-col gap-1">
              <span className={clsx("text-sm", v === undefined ? "text-text-2" : "text-text")}>
                {row.label}
              </span>
              <fieldset className="m-0 flex gap-1 border-0 p-0">
                <legend className="sr-only">{row.label}</legend>
                {CHECK_LEVELS.map((c) => (
                  <button
                    key={c.value}
                    type="button"
                    aria-pressed={v === c.value}
                    disabled={patch.isPending}
                    onClick={() => set(row.id, c.value)}
                    className="h-7 rounded-control border border-border px-2.5 text-sm text-text-2 hover:bg-surface-2 aria-pressed:border-accent aria-pressed:bg-lane-in aria-pressed:font-medium aria-pressed:text-text"
                    data-testid={`check-${row.id}-${c.value}`}
                  >
                    {c.label}
                  </button>
                ))}
              </fieldset>
            </li>
          );
        })}
      </ul>
      <div className="flex items-center gap-2 pt-1">
        <Button
          size="sm"
          variant={project.status === "done" ? "ghost" : "secondary"}
          disabled={saving || patch.isPending}
          onClick={async () => {
            if (project.status !== "done" && saveBeforeDone && !(await saveBeforeDone())) return;
            patch.mutate(
              {
                params: { id: project.id },
                body: { status: project.status === "done" ? "in_progress" : "done" },
              },
              { onError: (e) => toast.error("Couldn't save the project status", e.message) },
            );
          }}
          data-testid="mark-done"
        >
          {project.status === "done"
            ? "Mark as in progress"
            : saveBeforeDone
              ? "Save version and mark done"
              : "Mark as done"}
        </Button>
      </div>
    </Card>
  );
}

/**
 * The form of the learner's own recording (L7, full arrangement; CF.md "Own audio"): the sections they cut on the
 * strip under the waveform, each named here, looped with a click. Nothing is graded. The map is kept as the
 * project's sections, so a backup exports it with the project; "Write it into my code" puts it at the top of the
 * code as a comment, so every saved version carries it too.
 */
export function FormCard({
  map,
  onChange,
  onLoop,
  onWrite,
}: {
  map: FormMap;
  onChange(m: FormMap): void;
  onLoop(from: number, to: number): void;
  /** Put the form at the top of the code as a comment. */
  onWrite(): void;
}) {
  const sections = sectionsOf(map);
  const mapped = sections.length > 1 || Boolean(sections[0]?.label);
  return (
    <Card className="flex flex-col gap-2 p-4" data-testid="form-card">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-h3">Form</h2>
        {mapped ? (
          <span className="text-sm text-text-3" data-testid="form-summary">
            {formLettersOf(map).split("").join(" ")}
          </span>
        ) : null}
      </div>
      {mapped ? (
        <>
          <ol className="flex flex-col gap-1.5">
            {sections.map((s) => (
              <li key={s.from} className="flex items-center gap-2 text-sm">
                <span className="w-24 shrink-0 tabular-nums text-text-2">
                  bars {s.from}–{s.to}
                </span>
                <input
                  aria-label={`Name of section ${s.index + 1}, bars ${s.from} to ${s.to}`}
                  defaultValue={s.label}
                  key={`${s.from}-${s.label}`}
                  maxLength={24}
                  placeholder="verse, chorus, A…"
                  onBlur={(e) => {
                    if (e.target.value.trim() !== s.label) onChange(setLabel(map, s.index, e.target.value));
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") e.currentTarget.blur();
                  }}
                  className="h-8 min-w-0 flex-1 rounded-control border border-border bg-surface px-2 text-text"
                  data-testid="form-name"
                />
                <Button size="sm" variant="ghost" onClick={() => onLoop(s.from, s.to)}>
                  Loop
                </Button>
              </li>
            ))}
          </ol>
          <p className="text-sm text-text-3">{formSummary(map)}</p>
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" onClick={onWrite} data-testid="form-to-code">
              Write it into my code
            </Button>
            <span className="text-sm text-text-3">Kept with the project and in its backup.</span>
          </div>
        </>
      ) : (
        <p className="text-sm text-text-2">
          Map the recording's sections on the strip under the waveform: press <Kbd>X</Kbd> while it plays
          where a new section starts, or click a bar line. Then name them here.
        </p>
      )}
    </Card>
  );
}
