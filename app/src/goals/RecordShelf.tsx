import { clsx } from "clsx";
import { ArrowUpRight, Loader2, Play, Square } from "lucide-react";
import { usePreview } from "../lib/use-preview.ts";
import { Callout } from "../ui/kit/Controls.tsx";
import canopy from "./art/canopy.webp";
import nightfall from "./art/nightfall.webp";
import tideline from "./art/tideline.webp";
import { type ProjectRecord, type RecordId, records } from "./records.ts";

export const covers = { canopy, tideline, nightfall };

export function ProjectCover({ id, wide }: { id: RecordId; wide: boolean }) {
  const { playing, loading, toggle, error } = usePreview();
  const record = records.find((r) => r.id === id);
  if (!record) return null;
  const Icon = loading ? Loader2 : playing ? Square : Play;
  return (
    <button
      type="button"
      className={`group relative min-w-0 focus-visible:-outline-offset-4 ${wide ? "h-32 @[48rem]:h-full" : "h-28"}`}
      onClick={() => void toggle(record)}
      aria-label={`${playing ? "Stop" : "Play"} ${record.name} original`}
    >
      <img alt="" src={covers[id]} className="absolute inset-0 size-full object-cover" />
      <span className="absolute bottom-4 left-4 inline-flex items-center gap-2 rounded-full bg-surface px-4 py-2 text-sm font-medium group-hover:bg-accent group-hover:text-on-accent">
        <Icon
          aria-hidden
          className={loading ? "size-4 animate-spin reduced:animate-none" : "size-4"}
          fill={loading ? "none" : "currentColor"}
        />
        {playing ? "Stop" : "Play original"}
      </span>
      {error && (
        <span role="alert" className="absolute inset-x-0 top-0 bg-surface p-2 text-sm text-danger">
          {error}
        </span>
      )}
    </button>
  );
}

export function RecordShelf({
  choose,
  exclude = [],
}: {
  choose?: (record: ProjectRecord) => void;
  exclude?: (string | null)[];
}) {
  const { playing, loading, toggle, stop, error, bar } = usePreview();
  const available = records.filter((r) => !exclude.includes(r.id));
  if (!available.length) return null;
  return (
    <section aria-label="Music projects" className="@container">
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-h2">{choose ? "Start with a track" : "Music you can make"}</h2>
        <p className="text-sm text-text-2">
          {choose ? "Each track comes with an editable sketch and four steps." : "Play an eight-bar preview."}
        </p>
      </div>
      <div
        className={
          available.length === 3
            ? "grid gap-4 @[44rem]:grid-cols-3"
            : available.length === 2
              ? "grid gap-4 @[34rem]:grid-cols-2"
              : "grid"
        }
      >
        {available.map((record) => {
          const active = playing === record.id;
          const Icon = active ? (loading ? Loader2 : Square) : Play;
          return (
            <article
              key={record.id}
              className={clsx(
                "flex min-w-0 flex-col overflow-hidden rounded-card border bg-surface",
                active ? "border-accent" : "border-border",
              )}
            >
              <button
                type="button"
                className="group text-left focus-visible:-outline-offset-4"
                onClick={() => void toggle(record)}
                aria-label={`${active ? "Stop" : "Play"} ${record.name}`}
                data-testid={`preview-${record.id}`}
                data-state={active ? (loading ? "loading" : "playing") : "idle"}
              >
                <span className="relative block">
                  <img alt="" className="aspect-[2.4] max-h-40 w-full object-cover" src={covers[record.id]} />
                  <span className="absolute right-3 bottom-3 flex h-10 items-center gap-2 rounded-full bg-surface px-3 text-sm font-medium text-text tabular-nums transition-colors group-hover:bg-accent group-hover:text-on-accent group-data-[state=playing]:bg-accent group-data-[state=playing]:text-on-accent">
                    {active && <span>{loading ? "Loading…" : `Bar ${bar + 1} of ${record.bars}`}</span>}
                    <Icon
                      aria-hidden
                      className={loading && active ? "size-4 animate-spin reduced:animate-none" : "size-4"}
                      fill={loading && active ? "none" : "currentColor"}
                    />
                  </span>
                </span>
                <span className="flex flex-wrap items-baseline justify-between gap-1 px-4 pt-3">
                  <span className="font-display text-h2 font-medium">{record.name}</span>
                  <span className="text-sm text-text-2">
                    {record.style} · {record.bpm} BPM
                  </span>
                </span>
              </button>
              <p className="grow px-4 pt-1 pb-4 text-sm text-text-2">{choose ? record.about : record.hint}</p>
              {choose && (
                <button
                  type="button"
                  className="flex items-center justify-between border-t border-border px-4 py-3 text-sm font-medium text-link hover:bg-lane-in focus-visible:-outline-offset-4"
                  aria-label={`Use ${record.name} as a goal`}
                  onClick={() => {
                    stop();
                    choose(record);
                  }}
                >
                  Use as a goal <ArrowUpRight aria-hidden className="size-4" />
                </button>
              )}
            </article>
          );
        })}
      </div>
      {error && (
        <Callout title="The preview didn't play" tone="issue">
          {error}
        </Callout>
      )}
    </section>
  );
}
