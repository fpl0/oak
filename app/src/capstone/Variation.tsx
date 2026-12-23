// A listening experiment. B is a temporary bar or pitch, never a competing
// editor or a second saved project. Only choosing it changes the draft.
import type { MeterId, NEvent } from "@oak/content-kit";
import { normalize } from "@oak/grader";
import type { EditorHandle } from "@oak/strudel";
import { Headphones, Play, Square, Undo2 } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { keyName } from "../answers/normalize.ts";
import { isDesktopApp } from "../lib/app-update.ts";
import { analyzeCode } from "../lib/grader-client.ts";
import { practiceTempo } from "../lib/meter.ts";
import { stopAllAudio } from "../lib/oak.ts";
import { usePreview } from "../lib/use-preview.ts";
import { Button } from "../ui/kit/Button.tsx";
import { SegmentedControl } from "../ui/kit/Controls.tsx";
import { Dialog } from "../ui/kit/Dialog.tsx";
import { Select } from "../ui/kit/Field.tsx";
import { toast } from "../ui/kit/Toast.tsx";
import { useWorkbenchServices } from "../workbench/services.tsx";
import { NOTE_LIMIT, readNotes, writeNotes } from "./final-listen.ts";
import { MAX_CAPSTONE_BARS, pieceBars, truncate } from "./piece.ts";
import {
  checkVariation,
  type Mix,
  type Spot,
  tryVariation,
  type VariationProject,
  variationClip,
  variationMix,
  variationSpots,
  variations,
} from "./variation.ts";

interface Props {
  project: VariationProject;
  sketchId: string | null;
  code: string;
  notes: readonly NEvent[] | null;
  meter: MeterId;
  bpm: number;
  bars: number;
  editor(): EditorHandle | null;
  saveOriginal(): Promise<unknown>;
  apply(next: string): void;
}

const field = "w-full rounded-control border border-control-border bg-control px-2 py-1.5 text-text";
const name = (track: string) => (track === "mel" ? "Melody" : track === "bass" ? "Bass" : track);

export function Variation(p: Props) {
  const { oak } = useWorkbenchServices();
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [undo, setUndo] = useState<{ a: string; b: string } | null>(null);
  const pending = useRef(false);
  useEffect(
    () => () => {
      pending.current = false;
    },
    [],
  );
  const spots = useMemo(
    () => (p.notes ? variationSpots(p.project, p.code, p.notes) : []),
    [p.notes, p.project, p.code],
  );
  const first = spots[0];
  const title = first?.ending ? "Try a second ending" : "Change one pitch";
  const canUndo = undo && p.code === undo.b;
  useEffect(() => {
    if (!first) setOpen(false);
  }, [first]);

  async function change(next: string, restoring: boolean) {
    if (pending.current) return;
    const h = p.editor();
    const active = () =>
      h &&
      h === p.editor() &&
      !h.disposed &&
      !h.view.state.readOnly &&
      h.getCode() === p.code &&
      !oak.recorder.recording;
    if (!active()) {
      toast.info("The draft is changing", "Play the draft again before trying the change.");
      return;
    }
    setSaving(true);
    pending.current = true;
    try {
      // Protect even an edit made less than one autosave interval ago.
      await p.saveOriginal();
      if (!pending.current) return;
      if (!active()) throw new Error("The draft changed. Listen to the new version first.");
      p.apply(next);
      setUndo(restoring ? null : { a: p.code, b: next });
      setOpen(false);
    } catch (e) {
      toast.error("The draft stayed as it was", e instanceof Error ? e.message : undefined);
    } finally {
      pending.current = false;
      setSaving(false);
    }
  }

  if (!first && !canUndo) return null;
  return (
    <div className="flex flex-wrap gap-1">
      {first && (
        <Button
          size="sm"
          variant="link"
          disabled={saving}
          icon={<Headphones aria-hidden className="size-4" />}
          onClick={() => {
            stopAllAudio();
            setOpen(true);
          }}
        >
          {title}
        </Button>
      )}
      {canUndo && (
        <Button
          size="sm"
          variant="ghost"
          disabled={saving}
          icon={<Undo2 aria-hidden className="size-4" />}
          onClick={() => void change(undo.a, true)}
        >
          Undo variation
        </Button>
      )}
      <Dialog
        open={open && !!first}
        title={title}
        className="backdrop:bg-bg!"
        onClose={() => {
          if (!pending.current) setOpen(false);
        }}
      >
        {first && (
          <Compare
            {...p}
            spots={spots}
            first={first}
            saving={saving}
            keepA={() => setOpen(false)}
            keepB={(next) => void change(next, false)}
          />
        )}
      </Dialog>
    </div>
  );
}

function Compare(
  p: Props & {
    first: Spot;
    spots: Spot[];
    saving: boolean;
    keepA(): void;
    keepB(next: string): void;
  },
) {
  const { oak } = useWorkbenchServices();
  const player = usePreview();
  const id = useId();
  const [slot, setSlot] = useState(p.first);
  const spot = p.spots.find((s) => s.from === slot.from && s.bar === slot.bar) ?? p.first;
  const [mix, setMix] = useState<Mix>("all");
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const text = answers[spot.from] ?? "";
  const candidate = text.trim() ? tryVariation(p.code, spot, text) : null;
  const next = candidate && "code" in candidate ? candidate.code : null;
  const [checked, setChecked] = useState<{ code: string; error: string | null } | null>(null);
  const [issue, setIssue] = useState("");
  const draft = useRef(p.editor);
  draft.current = p.editor;
  const notes = p.notes;
  // Ask the same evaluator that read A to read the proposed change. Ignore a
  // stale result rather than abort the shared worker under the live checklist.
  useEffect(() => {
    if (!next || !notes) return;
    let stale = false;
    const timer = setTimeout(async () => {
      let error: string | null = "That part couldn’t play. Check the notes and rests.";
      try {
        const source = draft.current()?.recordingSource();
        if (!source || source.code !== p.code || source.lessonCtx.meter !== p.meter) return;
        const ev = await analyzeCode(next, {
          mode: "capstone",
          bars: MAX_CAPSTONE_BARS,
          meter: p.meter,
          lint: source.lint,
        });
        if (stale) return;
        if (ev.ok) {
          const n = normalize(ev, { meter: p.meter });
          error =
            pieceBars(next, n.all, ev.bars) === p.bars
              ? checkVariation(spot, notes, truncate(n, p.bars).all)
              : "This edit changes the length of the piece. Try a different note.";
        }
      } catch {
        // Keep a failed experiment out of the editor.
      } finally {
        if (!stale) setChecked({ code: next, error });
      }
    }, 350);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [next, notes, p.code, p.bars, p.meter, spot]);
  const valid = next && next === checked?.code && !checked.error;
  const checking = next && next !== checked?.code;
  const error =
    candidate && "error" in candidate ? candidate.error : next === checked?.code ? checked?.error : null;
  const { fromBar, bars } = variationClip(spot, p.bars);
  const linked = spot.bars.filter((n) => n !== spot.bar);
  const parts = [...new Set(p.spots.map((s) => s.track))];
  const line = p.spots.filter((s) => s.track === spot.track);
  const barChoices = [...new Set(line.map((s) => s.bar))];
  const pitches = line.filter((s) => s.bar === spot.bar);
  const backing =
    !!notes?.some((e) => {
      const at = e.onset[0] / e.onset[1];
      return e.track !== spot.track && e.gain > 0 && at >= fromBar && at < fromBar + bars;
    }) || !!p.editor()?.recordingSource().band;
  const sound = backing ? mix : "solo";
  function reset() {
    player.stop();
    player.clearError();
    setIssue("");
  }
  function choose(s: Spot | undefined) {
    if (s) {
      reset();
      setSlot(s);
    }
  }
  function listen(side: "A" | "B") {
    const source = p.editor()?.recordingSource();
    if (!source || source.code !== p.code || source.lessonCtx.meter !== p.meter || oak.recorder.recording) {
      setIssue("Return to the editor and play this draft first.");
      return;
    }
    setIssue("");
    void player.toggle({
      id: side,
      name: sound === "backing" ? "Backing" : `Variation ${side}`,
      draft: { ...source, code: side === "B" && next ? next : source.code },
      fromBar,
      bars,
      mutes: variationMix(sound, spot.track),
    });
  }
  const play = (side: "A" | "B", label: string) => {
    const active = player.playing === side;
    return (
      <Button
        size="sm"
        onClick={() => listen(side)}
        disabled={p.saving || (side === "B" && !valid)}
        icon={active ? <Square aria-hidden className="size-3" /> : <Play aria-hidden className="size-3" />}
      >
        {active ? (player.loading ? "Cancel" : sound === "backing" ? "Stop backing" : `Stop ${side}`) : label}
      </Button>
    );
  };
  return (
    <div className="space-y-3 text-sm">
      <p>{variations[p.project]}</p>
      <div className="flex flex-wrap gap-2">
        <label className="flex flex-col gap-1" htmlFor={`${id}-part`}>
          Part
          <Select
            id={`${id}-part`}
            value={spot.track}
            options={parts.map((v) => ({ value: v, label: name(v) }))}
            onChange={(v) => choose(p.spots.find((s) => s.track === v))}
          />
        </label>
        <label className="flex flex-col gap-1" htmlFor={`${id}-bar`}>
          {spot.ending ? "Ending bar" : "Bar"}
          <Select
            id={`${id}-bar`}
            value={spot.bar}
            options={barChoices.map((v) => ({ value: v, label: `Bar ${v}` }))}
            onChange={(v) => choose(line.find((s) => s.bar === v))}
          />
        </label>
        {!spot.ending && (
          <label className="flex flex-col gap-1" htmlFor={`${id}-pitch`}>
            Pitch to change
            <Select
              id={`${id}-pitch`}
              value={spot.from}
              options={pitches.map((s) => ({
                value: s.from,
                label:
                  `${s.ordinal}. ${keyName(s.pitch)}` +
                  (s.kind === "n" ? ` (step ${p.code.slice(s.from, s.to)})` : ""),
              }))}
              onChange={(v) => choose(pitches.find((s) => s.from === v))}
            />
          </label>
        )}
      </div>
      {linked.length > 8 ? (
        <details className="text-text-2">
          <summary className="cursor-pointer">This edit also changes {linked.length} other bars.</summary>
          {linked.join(", ")}
        </details>
      ) : (
        linked.length > 0 && (
          <p className="text-text-2">
            This part repeats. The edit also changes {linked.length === 1 ? "bar" : "bars"}{" "}
            {linked.join(", ")}.
          </p>
        )
      )}
      <div className="space-y-2 rounded-card bg-surface-2 p-3">
        <p className="text-text-2">
          {bars > 1 ? `Bars ${fromBar + 1}–${fromBar + bars}` : `Bar ${spot.bar}`} ·{" "}
          {p.meter === "4/4" && "4/4 · "}
          {practiceTempo(p.bpm, p.meter)}
        </p>
        {backing && (
          <SegmentedControl<Mix>
            label="Listen to"
            size="sm"
            value={mix}
            onChange={(v) => {
              reset();
              setMix(v);
            }}
            options={[
              { value: "all", label: "Full mix" },
              { value: "solo", label: "Part alone" },
              { value: "backing", label: "Backing only" },
            ]}
          />
        )}
        <div className="flex flex-wrap gap-2">
          {sound === "backing" ? (
            play("A", "Hear the backing")
          ) : (
            <>
              {play("A", "A · Current draft")}
              {play("B", "B · Your variation")}
            </>
          )}
        </div>
        {(issue || player.error) && (
          <p role="alert" className="text-issue">
            {issue || player.error}
          </p>
        )}
      </div>
      <label className="block font-medium" htmlFor={id}>
        {spot.ending ? "B · Write one bar from memory" : "B · Try one new pitch"}
      </label>
      <input
        id={id}
        type="text"
        className={`${field} font-mono`}
        value={text}
        autoComplete="off"
        spellCheck={false}
        maxLength={spot.ending ? 120 : 5}
        disabled={p.saving}
        aria-describedby={`${id}-help`}
        onChange={(e) => {
          if (player.playing === "B") player.stop();
          player.clearError();
          setAnswers({ ...answers, [spot.from]: e.target.value });
        }}
      />
      <p id={`${id}-help`} className="text-text-2">
        {spot.kind === "note"
          ? "Use note names with octaves, like d4."
          : "Use scale steps as in n(). Home is 0."}
        {spot.ending && " Separate notes with spaces. Use ~ for a rest."}
      </p>
      <div role="status">
        {checking ? "Reading the change…" : error && <p className="text-issue">{error}</p>}
      </div>
      {p.sketchId && <ChoiceNote key={p.sketchId} sketch={p.sketchId} />}
      <p className="text-text-2">Optional. Choosing B keeps A in your draft history. Closing discards B.</p>
      <div className="flex flex-wrap justify-end gap-2">
        <Button disabled={p.saving} onClick={p.keepA}>
          Keep A
        </Button>
        <Button
          variant="primary"
          loading={p.saving}
          disabled={!valid || p.saving}
          onClick={() => {
            if (next && valid) {
              player.stop();
              p.keepB(next);
            }
          }}
        >
          Use B in draft
        </Button>
      </div>
    </div>
  );
}

function ChoiceNote({ sketch }: { sketch: string }) {
  const [note, setNote] = useState(() => readNotes(sketch).revision);
  const [saved, setSaved] = useState(true);
  return (
    <details>
      <summary className="cursor-pointer">Why keep this one?</summary>
      <label className="mt-1 block">
        {isDesktopApp()
          ? "Optional note · private to Oak on this device"
          : "Optional note · private to this browser"}
        <input
          type="text"
          maxLength={NOTE_LIMIT}
          value={note}
          className={field}
          onChange={(e) => {
            const revision = e.target.value;
            setNote(revision);
            setSaved(writeNotes(sketch, { ...readNotes(sketch), revision }));
          }}
        />
      </label>
      {!saved && (
        <p role="status">
          {isDesktopApp() ? "Oak couldn’t save the note." : "This browser couldn’t save the note."}
        </p>
      )}
    </details>
  );
}
