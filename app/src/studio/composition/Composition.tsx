import { type Composition, compositions, liveStudies } from "@content/studio/composition.ts";
import type { Sketch } from "@oak/api";
import { Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { errorWords } from "../../lib/error-words.ts";
import { idempotencyKey } from "../../lib/idempotency.ts";
import { practiceTempo } from "../../lib/meter.ts";
import { useSketchCreate } from "../../lib/queries.ts";
import { usePreview } from "../../lib/use-preview.ts";
import { previewRange } from "../../session/sketch-preview.ts";
import { useSketchSource } from "../../session/use-sketch-source.ts";
import { Button } from "../../ui/kit/Button.tsx";
import { InlineCodeText } from "../../ui/kit/InlineCodeText.tsx";
import { chipName } from "../../workbench/chip-words.ts";
import { useSketchListing } from "../queries.ts";
import { useEarlierClip } from "./earlier-clip.ts";
import { blankComposition, callParts, compositionFor, earlierMusic } from "./model.ts";

const field =
  "max-w-full rounded-control border border-control-border bg-control px-2 py-1 text-sm text-text";
const frame = "rounded-card border border-border bg-surface px-4 py-3 text-sm";
const link = "cursor-pointer font-medium text-link hover:underline";

function Call({ piece, disabled = false }: { piece: Composition; disabled?: boolean }) {
  const { toggle, stop, playing, error } = usePreview();
  const parts = callParts(piece);
  const [solo, choose] = useState("");
  const part = parts.find((p) => p.label === solo);
  useEffect(() => stop, [piece]);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        size="sm"
        disabled={disabled && !playing}
        onClick={() =>
          void toggle({ ...piece, code: part?.code ?? piece.code, id: piece.after, name: piece.title })
        }
      >
        {playing ? "Stop example" : "Hear example"}
      </Button>
      {parts.length > 1 && (
        <select
          aria-label="Example part"
          className={field}
          value={solo}
          onChange={(e) => {
            stop();
            choose(e.currentTarget.value);
          }}
        >
          <option value="">All parts</option>
          {parts.map((p) => (
            <option key={p.label} value={p.label}>
              {(
                {
                  mel: "Melody",
                  vox: "Electric piano",
                  perc: "Sticks",
                  hats: piece.after === "J3.L05" ? "Ride cymbal" : "Hi-hat",
                } as Record<string, string>
              )[p.label] ?? chipName(p.label)}{" "}
              alone
            </option>
          ))}
        </select>
      )}
      <span className="text-text-2">
        {piece.bars} bars · {practiceTempo(piece.bpm, piece.meter)}
      </span>
      {part && part.firstBar > 1 && (
        <span role="status">Count through the silence. This part enters in bar {part.firstBar}.</span>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}

function Start({ piece }: { piece: Composition }) {
  const navigate = useNavigate();
  const sketches = useSketchListing("covers");
  const create = useSketchCreate();
  const items = sketches.data?.items ?? [];
  const previous = items.filter((s) => !s.archived && compositionFor(s) === piece);
  return (
    <div className="space-y-2 pt-3">
      <p>{piece.hear}</p>
      <Call piece={piece} />
      <p>{piece.write}</p>
      <div className="flex flex-wrap items-center gap-3">
        <Button
          size="sm"
          variant="primary"
          loading={create.isPending || sketches.isPending}
          onClick={() => {
            // If the server saved this take but its reply never arrived,
            // retry the same request. A deliberate new take gets a fresh key.
            create.mutate(
              create.isError
                ? create.variables
                : { body: { ...blankComposition(piece, items), idempotencyKey: idempotencyKey() } },
              {
                onSuccess: ({ sketch }) => {
                  void navigate({ to: "/studio/$sketchId", params: { sketchId: sketch.id } });
                },
              },
            );
          }}
        >
          {previous.length ? "Begin another take" : "Start with just the tempo"}
        </Button>
        {previous.map((s) => (
          <Link className={link} key={s.id} to="/studio/$sketchId" params={{ sketchId: s.id }}>
            Continue {s.title}
          </Link>
        ))}
      </div>
      {create.error && <p role="alert">{errorWords(create.error)}</p>}
      <p className="text-text-2">
        Your brief follows you into Studio. Play saves a version. This is free practice with no grade.
      </p>
    </div>
  );
}

/** A lesson opens a writing opportunity. No new gate, score or deadline. */
export function CompositionPractice({
  completed,
  requested,
  onSelect,
}: {
  completed: ReadonlySet<string>;
  requested?: string | undefined;
  onSelect(id: string | null): void;
}) {
  const available = compositions.filter((c) => completed.has(c.after));
  // The URL restores the open brief after a trip to Studio. Remember the
  // selection locally while the learner folds it away to practise drills.
  const [folded, remember] = useState<string>();
  const piece = available.find((c) => c.after === (requested ?? folded)) ?? available.at(-1);
  const open = !!requested;
  if (!piece) return null;
  return (
    <details
      className={`${frame} mb-5`}
      open={open}
      onToggle={(e) => {
        if (open === e.currentTarget.open) return;
        if (open) remember(piece.after);
        onSelect(open ? null : piece.after);
      }}
    >
      <summary className="cursor-pointer font-medium">Write from silence · {piece.title}</summary>
      {open && (
        <>
          {available.length > 1 && (
            <label className="mt-3 flex flex-wrap items-center gap-2">
              Choose a composition
              <select className={field} value={piece.after} onChange={(e) => onSelect(e.currentTarget.value)}>
                {available.map((c) => (
                  <option key={c.after} value={c.after}>
                    {c.title} · {c.meter}
                  </option>
                ))}
              </select>
            </label>
          )}
          <Start key={piece.after} piece={piece} />
        </>
      )}
    </details>
  );
}

function Earlier({ piece, sketch, playing }: { piece: Composition; sketch: Sketch; playing: boolean }) {
  const list = useSketchListing("covers");
  const options = earlierMusic(piece, list.data?.items ?? [], sketch.id);
  const [selected, select] = useState("");
  const ref = options.find((s) => s.id === selected) ?? options[0];
  const { source, version, pending, failed, retry } = useSketchSource(ref?.id ?? null, true);
  const { clip, reading } = useEarlierClip(source, version);
  const preview = usePreview();
  useEffect(() => preview.stop, [ref?.id, ref?.currentVersion]);
  if (list.isError)
    return (
      <Button
        size="sm"
        onClick={() => {
          void list.refetch();
        }}
      >
        Retry earlier music
      </Button>
    );
  if (!ref) return null;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <label className="flex min-w-0 flex-wrap items-center gap-2">
        An earlier idea
        <select
          className={`${field} w-52`}
          value={ref.id}
          onChange={(e) => {
            preview.clearError();
            select(e.currentTarget.value);
          }}
        >
          {options.map((s) => (
            <option key={s.id} value={s.id}>
              {s.title}
            </option>
          ))}
        </select>
      </label>
      {failed ? (
        <Button size="sm" onClick={retry}>
          Retry earlier music
        </Button>
      ) : clip ? (
        <>
          <Button
            size="sm"
            disabled={playing && !preview.playing}
            onClick={() => void preview.toggle({ id: ref.id, name: ref.title, ...clip })}
          >
            {preview.playing ? "Stop earlier piece" : "Hear earlier piece"}
          </Button>
          {clip.fromBar > 0 && (
            <span className="text-text-2">
              {previewRange(
                clip.fromBar - Number(!!clip.draft.lessonCtx.pickupStart),
                clip.bars,
                clip.draft.lessonCtx.loopBars,
              )}
            </span>
          )}
        </>
      ) : (
        <span role="status">
          {pending || reading
            ? "Loading the sketch…"
            : source?.kind === "review"
              ? "Review the imported sketch before playing it."
              : "Choose a different sketch to hear."}
        </span>
      )}
      {preview.error && <p role="alert">{preview.error}</p>}
    </div>
  );
}

export function CompositionGuide({
  piece,
  sketch,
  playing,
  name,
}: {
  piece: Composition;
  sketch: Sketch;
  playing: boolean;
  name: (() => void) | null;
}) {
  const [expanded, expand] = useState(false);
  return (
    <section aria-label="Write from silence" className={frame}>
      <p>
        <strong>{piece.title}</strong> · {piece.write}
      </p>
      <details className="mt-1" open={expanded} onToggle={(e) => expand(e.currentTarget.open)}>
        <summary className={link}>Listen, compare and revisit</summary>
        {expanded && (
          <div className="mt-2 space-y-2">
            <p>{piece.hear}</p>
            <Call piece={piece} disabled={playing} />
            <Earlier piece={piece} sketch={sketch} playing={playing} />
            <details>
              <summary className={link}>What to listen for</summary>
              <p>{piece.listenBack}</p>
            </details>
            {piece.technique && (
              <details>
                <summary className={link}>Try a Strudel technique</summary>
                <InlineCodeText text={piece.technique} />
              </details>
            )}
            {liveStudies[piece.after] && (
              <details>
                <summary className={link}>Play it live</summary>
                <p>{liveStudies[piece.after]}</p>
                <p className="text-text-2">
                  With the whole sketch playing, Next bar brings in your edits on the next downbeat. Turn off
                  a loop selection first. For a pickup, rehearse from the start.
                </p>
              </details>
            )}
            <p>
              Play to save a first idea. Try a second version. Which change can you hear, and why keep it?
            </p>
            {name && (
              <Button size="sm" onClick={name}>
                Name this version and say why
              </Button>
            )}
            <p className="text-text-2">{piece.returnTo}</p>
          </div>
        )}
      </details>
    </section>
  );
}
