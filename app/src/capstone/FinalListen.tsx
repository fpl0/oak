import { listeningDecisions } from "@content/studio/listening-decisions.ts";
import type { CapstoneId } from "@oak/content-kit";
import type { EditorHandle } from "@oak/strudel";
import { Bookmark, ChevronDown, Headphones, Square } from "lucide-react";
import { type ReactNode, useEffect, useId, useMemo, useRef, useState } from "react";
import { isDesktopApp } from "../lib/app-update.ts";
import { usePreview } from "../lib/use-preview.ts";
import { Button } from "../ui/kit/Button.tsx";
import { Dialog } from "../ui/kit/Dialog.tsx";
import {
  type Boundary,
  draftStamp,
  type ListeningDecision,
  type ListenNotes,
  markerPrompt,
  NOTE_LIMIT,
  readNotes,
  type Transition,
  transitions,
  writeNotes,
} from "./final-listen.ts";

export interface PassageProps {
  bar: number;
  decisions: readonly ListeningDecision[];
  choose(earlier: number, decision: Pick<ListeningDecision, "choice" | "reason"> | undefined): void;
}

type Props = {
  sketchId: string;
  code: string;
  /** Only a live reading of this exact draft, including pieces over 64 bars. */
  bars: number | null;
  sections?: readonly Boundary[];
} & (
  | { project: CapstoneId; editor(): EditorHandle | null; performance?: never }
  | {
      project: "Studio" | "B-side";
      editor?: never;
      performance: {
        stamp: string;
        pickupStart: number;
        source(): ReturnType<EditorHandle["recordingSource"]> | null;
        compare(props: PassageProps): ReactNode;
      };
    }
);

const field = "rounded-control border border-control-border bg-control px-2 py-1 text-text";

export function FinalListen({ project, sketchId, code, bars, sections = [], editor, performance }: Props) {
  const id = useId();
  const question = project === "Studio" || project === "B-side" ? null : listeningDecisions[project];
  const stamp = useMemo(() => performance?.stamp ?? draftStamp(code), [code, performance?.stamp]);
  const pad = performance?.pickupStart ?? 0;
  const fullBars = bars === null ? null : bars - Number(pad > 0);
  const position = useRef(0);
  const [open, setOpen] = useState(false);
  const [notes, setNotes] = useState(() => readNotes(sketchId));
  const [saved, setSaved] = useState(true);
  const [issue, setIssue] = useState("");
  const [marked, setMarked] = useState(false);
  const [at, setAt] = useState<number | null>(null);
  const changes = bars ? transitions(sections, bars) : [];
  const selected =
    changes.find((x) => x.at === at) ?? changes.find((x) => x.label === "bridge") ?? changes[0];
  const [heard, setHeard] = useState<string | null>(null);
  const excerpt = (s: Transition) => `${stamp}/${s.from}/${s.bars}`;
  // A marker can change while the callback for the full play-through is in flight.
  const latest = useRef(notes);
  function update(patch: Partial<ListenNotes>) {
    const next = { ...latest.current, ...patch };
    latest.current = next;
    setNotes(next);
    setSaved(writeNotes(sketchId, next));
  }
  const player = usePreview(
    (played) => {
      if (played === stamp) update({ played });
      else setHeard(played);
      setOpen(true);
    },
    (at) => {
      position.current = at;
    },
  );
  const playing = player.playing !== null;
  const clip = selected && excerpt(selected);
  useEffect(() => {
    if (player.playing && player.playing !== stamp && player.playing !== clip) player.stop();
  }, [player.playing, stamp, clip]);

  const start = (seam?: Transition) => {
    if (!bars) return;
    const source = performance ? performance.source() : editor()?.recordingSource();
    if (!source || source.code !== code) {
      setIssue("Wait for the editor to catch up, then play again.");
      return;
    }
    setMarked(false);
    setIssue("");
    position.current = 0;
    void player.toggle({
      id: seam ? excerpt(seam) : stamp,
      name: "Final listen",
      bars: seam?.bars ?? bars,
      ...(seam ? { fromBar: seam.from } : {}),
      draft: source,
    });
  };
  const hint = markerPrompt(notes, stamp, fullBars, pad > 0);
  const decisions = (notes.decisions ?? []).filter((d) => d.draft === stamp);
  const otherBars = [...new Set(decisions.map((d) => d.bar))].filter(
    (bar) => !notes.bar || bar !== Number(notes.bar),
  );
  const listen =
    notes.played === stamp
      ? "Played to the end. What stood out to you?"
      : notes.played
        ? "You edited the draft since the last full listen."
        : null;
  return (
    <section
      aria-label="Final listen"
      className="space-y-2 rounded-card border border-border bg-surface px-3 py-2 text-sm"
      data-testid="final-listen"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          className="flex items-center gap-2 font-semibold"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => setOpen(!open)}
        >
          <ChevronDown aria-hidden className={open ? "size-4" : "size-4 -rotate-90"} />
          Final listen
          <span className="font-normal text-text-2">
            {performance ? "Blind comparison by bar" : "Your intention and one change"}
          </span>
        </button>
        {(!performance || open) && (
          <Button
            size="sm"
            disabled={!bars}
            icon={<Headphones aria-hidden className="size-4" />}
            onClick={() => start()}
          >
            Listen without guides
          </Button>
        )}
      </div>
      {listen && (!performance || open) && (
        <p role="status" className="text-text-2">
          {listen}
        </p>
      )}
      <div id={id} hidden={!open} className="space-y-2">
        <p className="text-text-2">
          {project === "B-side"
            ? "Listen to the Strudel score for this version. Any recorded take stays separate."
            : "Play the whole song. Mark one moment by ear, try an edit there, then play it again."}
          {pad > 0 && " Bar 0 is the pickup."}
        </p>
        {question && <p>{question}</p>}
        {selected && (
          <div className="space-y-2 rounded-control border border-border p-2">
            <div className="flex flex-wrap items-end gap-2">
              <label className="flex min-w-0 flex-col gap-1">
                Hear the transition
                <select className={field} value={selected.at} onChange={(e) => setAt(Number(e.target.value))}>
                  {changes.map((s) => (
                    <option value={s.at} key={s.at}>
                      {s.text}
                    </option>
                  ))}
                </select>
              </label>
              <Button size="sm" onClick={() => start(selected)}>
                Play without guides
              </Button>
            </div>
            <p className="text-text-2">{selected.cue}</p>
            {heard === clip && (
              <p role="status">The new section starts at bar {selected.at}. Where did you hear the change?</p>
            )}
          </div>
        )}
        <label className="flex flex-col gap-1">
          What do you want a listener to notice?
          <textarea
            maxLength={NOTE_LIMIT}
            rows={2}
            className={field}
            placeholder={
              performance
                ? "I want the bass to leave space for my answer."
                : project === "C7"
                  ? "I want the last chorus to feel like a fresh start."
                  : project === "CF-A"
                    ? "I want to hear the hook coming back before the band returns."
                    : "I want a listener to notice…"
            }
            value={notes.intention}
            onChange={(e) => update({ intention: e.target.value })}
          />
        </label>
        {performance && !notes.bar && (
          <p className="text-text-2" id={`${id}-choose`}>
            Enter a bar number to hear that passage against an earlier version at matched volume. Choose by
            ear before you see which version played.
          </p>
        )}
        <div className="flex gap-2">
          <label className="flex w-16 shrink-0 flex-col gap-1">
            Bar
            <input
              className={field}
              inputMode="numeric"
              aria-describedby={performance && !notes.bar ? `${id}-choose` : undefined}
              maxLength={3}
              value={notes.bar}
              onChange={(e) => {
                const bar = e.target.value;
                if (/^\d{0,3}$/.test(bar)) update({ bar, marked: bar ? stamp : null });
              }}
            />
          </label>
          <label className="flex min-w-0 flex-1 flex-col gap-1">
            What did you change there?
            <textarea
              maxLength={NOTE_LIMIT}
              rows={2}
              className={field}
              placeholder={
                performance
                  ? "I left a rest before the tune comes back."
                  : project === "C7"
                    ? "I took the drums out for two beats before the lift."
                    : project === "CF-A"
                      ? "I let the bass play the first three notes of the hook."
                      : "I tried… and kept… because…"
              }
              value={notes.revision}
              onChange={(e) => update({ revision: e.target.value })}
            />
          </label>
        </div>
        {hint && (
          <div className="flex flex-wrap items-center gap-2">
            <p>{hint}</p>
            {notes.bar &&
              fullBars !== null &&
              Number(notes.bar) >= (pad ? 0 : 1) &&
              Number(notes.bar) <= fullBars && (
                <Button size="sm" onClick={() => update({ marked: stamp })}>
                  Keep this bar
                </Button>
              )}
          </div>
        )}
        {performance && otherBars.length > 0 && (
          <div className="flex flex-wrap items-center gap-1">
            <span className="text-text-2">Your other choices</span>
            {otherBars.map((bar) => (
              <Button
                key={bar}
                variant="link"
                size="sm"
                onClick={() => update({ bar: String(bar), marked: stamp })}
              >
                {bar ? `Bar ${bar}` : "Pickup"}
              </Button>
            ))}
          </div>
        )}
        {open &&
          performance &&
          bars &&
          notes.bar &&
          !hint &&
          performance.compare({
            bar: Number(notes.bar),
            decisions: decisions.filter((d) => d.bar === Number(notes.bar)),
            choose: (earlier, decision) => {
              const bar = Number(notes.bar);
              const rest = (latest.current.decisions ?? []).filter(
                (d) => d.draft !== stamp || d.bar !== bar || d.earlier !== earlier,
              );
              update({ decisions: decision ? [{ ...decision, draft: stamp, bar, earlier }, ...rest] : rest });
            },
          })}
        <p className="text-text-3">
          {isDesktopApp()
            ? "Optional. Your private notes stay in Oak on this device, off the album."
            : "Optional. Your private notes stay in this browser, off the album."}
        </p>
      </div>
      {!saved && (
        <p role="alert">
          {isDesktopApp()
            ? "Oak couldn’t save your listening notes. Copy them before leaving."
            : "This browser couldn’t save your listening notes. Copy them before leaving."}
        </p>
      )}
      {(player.error || issue) && <p role="alert">{issue || player.error}</p>}
      <Dialog open={playing} onClose={player.stop} title="Final listen" className="backdrop:bg-bg!">
        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            disabled={player.loading}
            icon={<Bookmark aria-hidden className="size-4" />}
            onClick={() => {
              const offset = player.playing === clip ? (selected?.from ?? 0) : 0;
              // The pickup uses only the last part of code cycle zero. The first
              // downbeat occurs before a full bar has elapsed on the audio clock.
              const bar = pad ? Math.floor(position.current + pad) : offset + player.bar + 1;
              update({ bar: String(bar), marked: stamp });
              setMarked(true);
              setOpen(true);
            }}
          >
            {notes.bar ? "Move marker here" : "Mark this moment"}
          </Button>
          <Button size="sm" icon={<Square aria-hidden className="size-4" />} onClick={player.stop}>
            {player.loading ? "Cancel" : "Stop"}
          </Button>
          <span role="status">
            {player.loading ? "Preparing the music…" : marked ? "Moment marked." : ""}
          </span>
        </div>
      </Dialog>
    </section>
  );
}
