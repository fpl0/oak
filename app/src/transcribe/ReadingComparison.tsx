import type { TranscriptionDetail } from "@oak/api";
import { useEffect, useRef, useState } from "react";
import { isDesktopApp } from "../lib/app-update.ts";
import { Button } from "../ui/kit/Button.tsx";
import { type BarGrid, type Loop, loopLabel } from "./grid.ts";
import {
  NOTE_LIMIT,
  type Reading,
  readingVersion,
  readReadings,
  saveReadings,
  withContext,
} from "./readings.ts";
import { sameLoop } from "./recording.ts";
import type { TranscribeTransport, TransportState } from "./transport.ts";

type Props = {
  project: TranscriptionDetail;
  transport: TranscribeTransport;
  state: TransportState;
  grid: BarGrid | null;
  current: string;
  read(): string;
  save(): Promise<number | null>;
  busy: boolean;
  write(code: string): boolean;
};

/** One question per loop. Opening a bookmark never auditions a pattern or replaces a draft. */
export function ReadingComparison(props: Props) {
  const { project, transport, state, grid } = props;
  const [rows, setRows] = useState(() => readReadings(project, state.durationS));
  const [privateSave, setPrivateSave] = useState(true);
  const summary = useRef<HTMLElement>(null);
  useEffect(() => () => transport.finishReading?.(), [transport]);
  const loop = state.loop;
  const row = rows.find((r) => sameLoop(r.loop, loop));
  const update = (next: Reading | null) => {
    const rest = rows.filter((r) => r !== row);
    const updated = next ? [next, ...rest] : rest;
    setRows(updated);
    setPrivateSave(saveReadings(project, updated));
    if (!next) summary.current?.focus();
  };
  if (project.player !== "audio" || !transport.hearReading) return null;
  return (
    <details
      className="rounded-card border border-border bg-surface px-4 py-3 text-sm"
      data-testid="reading-comparison"
      onToggle={(e) => {
        if (!e.currentTarget.open && !transport.state.beatPreview) transport.finishReading?.();
      }}
    >
      <summary ref={summary} className="cursor-pointer font-medium">
        Try another reading{row ? " · Revisit this loop" : rows.length ? " · Revisit a loop" : ""}
      </summary>
      <div className="mt-3 flex flex-col gap-2">
        {state.beatPreview && (
          <p>
            Choose “Keep these beats” to compare the part you’re hearing, or stop to return to your earlier
            position.
          </p>
        )}
        <div hidden={!!state.beatPreview} className={state.beatPreview ? undefined : "flex flex-col gap-2"}>
          {rows.length > (row ? 1 : 0) && (
            <label className="flex flex-wrap items-center gap-2 text-text-2">
              Earlier comparisons
              <select
                className="rounded-control border border-control-border bg-control px-2 py-1 text-text"
                value=""
                onChange={(e) => {
                  if (!e.target.value) return;
                  const next = rows[Number(e.target.value)]?.loop;
                  if (!next) return;
                  transport.pause();
                  transport.setLoop(next);
                  transport.seek(next.startS);
                  summary.current?.focus();
                }}
              >
                <option value="">Choose a loop</option>
                {rows.map(
                  (r, i) =>
                    r !== row && (
                      <option key={`${r.loop.startS}-${r.loop.endS}`} value={i}>
                        {loopLabel(r.loop, null)} · v{r.original}
                      </option>
                    ),
                )}
              </select>
            </label>
          )}
          {!grid ? (
            <p>Mark the first beat and set a tempo to compare your line with the recording.</p>
          ) : !loop ? (
            <p>Loop a short phrase. Choose one part and listen for one detail you’re unsure of.</p>
          ) : state.draftShift ? (
            <p>Apply or reset the pitch preview before comparing.</p>
          ) : (
            <ReadingLoop
              key={`${loop.startS}-${loop.endS}`}
              {...props}
              grid={grid}
              loop={loop}
              row={row ?? null}
              update={update}
            />
          )}
        </div>
        {!privateSave && (
          <p role="alert">
            {isDesktopApp()
              ? "Local storage is unavailable or full. Changes to this comparison last only for this visit."
              : "Browser storage is unavailable or full. Changes to this comparison last only for this visit."}
          </p>
        )}
      </div>
    </details>
  );
}

function ReadingLoop({
  project,
  transport,
  state,
  grid,
  loop,
  row,
  update,
  current,
  read,
  save,
  busy,
  write,
}: Props & { grid: BarGrid; loop: Loop; row: Reading | null; update(r: Reading | null): void }) {
  const [show, setShow] = useState(!row);
  const [context, setContext] = useState(false);
  const [message, setMessage] = useState("");
  const [temporary, setTemporary] = useState<{ code: string; choice: Reading["choice"] } | null>(null);
  const first = useRef<HTMLButtonElement>(null);
  const mounted = useRef(false);
  const heardDraft = useRef<string | null>(null);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  useEffect(() => {
    if (state.reading === "current draft" && heardDraft.current !== read()) transport.finishReading?.();
  }, [current, transport, state.reading, read]);
  const original = row && readingVersion(project, row.original);
  const edit = row && readingVersion(project, row.alternative);
  const last = project.versions.findLast((v) => !v.reviewBeforeRun && v.transcriptionId === project.id);
  const saved = project.versions.findLast(
    (v) => v.code === current && !v.reviewBeforeRun && v.transcriptionId === project.id,
  );
  const changed = current !== original?.code && !!current.trim();
  const span = context ? withContext(loop, grid, project.meter, state.durationS) : loop;
  const hear = async (label: string, code: string | null) => {
    setMessage("");
    if (state.reading === label) return transport.finishReading?.();
    if (label === "current draft") heardDraft.current = code;
    const error = await transport.hearReading?.({ label, code, loop: span });
    if (error) setMessage(error);
  };
  const play = (label: string, code: string | null, draft = false) => (
    <Button
      size="sm"
      ref={code === null ? first : null}
      aria-pressed={state.reading === label}
      variant={state.reading === label ? "primary" : "secondary"}
      onClick={() => void hear(label, draft ? read() : code)}
    >
      {state.reading === label ? (code === null ? "Stop playback" : `Stop ${label}`) : `Hear ${label}`}
    </Button>
  );
  const pin = async (existing?: number) => {
    if (busy) return;
    // The editor updates before the debounced chart and labels. Save what is in the
    // editor now, or point at the exact numbered version the button promised.
    const code = existing === undefined ? read() : readingVersion(project, existing)?.code;
    if (!code?.trim() || code === original?.code) {
      setMessage("Write a different line in the editor first.");
      return;
    }
    const version = existing ?? (await save());
    if (!mounted.current || version == null || !sameLoop(loop, transport.state.loop)) return;
    transport.finishReading?.();
    update(
      row
        ? { ...row, alternative: version, choice: temporary?.code === code ? temporary.choice : null }
        : { loop, original: version, alternative: null, choice: null, note: "" },
    );
    setMessage(
      row ? "Both versions are ready to compare." : "Original kept. Change one detail in the editor.",
    );
    first.current?.focus();
  };
  const openVersion = (code: string, version: number) => {
    if (read() === code) return;
    if (
      !window.confirm(
        `Replace the text in the editor with v${version}? You can undo this edit. Saved versions stay as they are.`,
      )
    )
      return;
    transport.finishReading?.();
    setMessage(
      write(code) ? `Opened v${version} as an undoable edit.` : "Wait for the editor to open and try again.",
    );
    first.current?.focus();
  };
  const choice = edit ? row?.choice : temporary?.code === current ? temporary.choice : null;
  return (
    <>
      <p className="text-text-2">
        {row && !show
          ? "Listen before looking. Where do you hear the first change in the part you followed?"
          : !original
            ? "Focus on one part. Stop the recording and tap or trace its shape. Write your first idea in the editor."
            : !edit
              ? "Try one change in the editor. Move a note earlier, or try a nearby pitch. Which version blends with the recording?"
              : "Compare each version with the recording. Try a beat on either side, then listen at full speed."}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        {play("recording", null)}
        {row && !show && (
          <Button
            size="sm"
            onClick={() => {
              setShow(true);
              first.current?.focus();
            }}
          >
            Show my readings
          </Button>
        )}
        {show && original && play(`original v${original.version}`, original.code)}
        {show && edit && play(`edit v${edit.version}`, edit.code)}
        {show && changed && !edit && play("current draft", current, true)}
        <label className="inline-flex items-center gap-1.5">
          <input
            type="checkbox"
            checked={context}
            onChange={(e) => {
              transport.finishReading?.();
              setContext(e.target.checked);
            }}
          />
          Add up to one beat either side
        </label>
        <span className="text-text-3 tabular-nums">
          {loopLabel(span, null)} · {Math.round(state.rate * 100)}%
        </span>
      </div>
      {show && (
        <div className="flex flex-wrap items-center gap-2">
          {!edit && changed && (
            <Button size="sm" variant="primary" disabled={busy} onClick={() => void pin(saved?.version)}>
              {saved ? `Use v${saved.version} as` : "Save version as"} {original ? "edit" : "original"}
            </Button>
          )}
          {!row && last && last.code !== current && (
            <Button size="sm" disabled={busy} onClick={() => void pin(last.version)}>
              Use saved v{last.version} as original
            </Button>
          )}
          {original && current !== original.code && (
            <Button size="sm" disabled={busy} onClick={() => openVersion(original.code, original.version)}>
              Restore original
            </Button>
          )}
          {edit && current !== edit.code && (
            <Button size="sm" disabled={busy} onClick={() => openVersion(edit.code, edit.version)}>
              Open edit
            </Button>
          )}
          {row && (
            <Button
              size="sm"
              variant="ghost"
              disabled={busy}
              onClick={() => {
                if (
                  !window.confirm(
                    "Forget this comparison and its private note? Your saved versions and editor stay as they are.",
                  )
                )
                  return;
                transport.finishReading?.();
                setMessage("");
                setTemporary(null);
                update(null);
              }}
            >
              Forget comparison
            </Button>
          )}
        </div>
      )}
      {show && row && original && (
        <>
          {(changed || edit) && (
            <fieldset className="flex flex-wrap items-center gap-1.5">
              <legend className="mb-1">Which sounds closer?</legend>
              {(["original", "alternative", "unsure"] as const).map((value) => (
                <Button
                  key={value}
                  size="sm"
                  disabled={busy}
                  variant={choice === value ? "primary" : "secondary"}
                  aria-pressed={choice === value}
                  onClick={() =>
                    edit ? update({ ...row, choice: value }) : setTemporary({ code: read(), choice: value })
                  }
                >
                  {value === "original" ? "Original" : value === "alternative" ? "Edit" : "Still unsure"}
                </Button>
              ))}
              {!edit && <span className="text-text-3">Save the edit to keep your choice.</span>}
            </fieldset>
          )}
          <label className="flex flex-wrap items-center gap-2">
            What did you hear?
            <input
              type="text"
              maxLength={NOTE_LIMIT}
              disabled={busy}
              value={row.note}
              className="min-w-0 flex-auto rounded-control border border-control-border bg-control px-2 py-1"
              placeholder="The bass starts just before the next beat…"
              onChange={(e) => update({ ...row, note: e.target.value })}
            />
            <span className="text-text-3">
              Optional · {row.note.length}/{NOTE_LIMIT}
            </span>
          </label>
          <p className="text-text-3">
            {isDesktopApp()
              ? "The comparison and note stay in Oak on this device, outside backups. Saved versions stay in the project."
              : "The comparison and note stay in this browser, outside backups. Saved versions stay in the project."}
          </p>
        </>
      )}
      <p role="status" className="text-text-2 empty:hidden">
        {message}
      </p>
    </>
  );
}
