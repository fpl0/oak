// A drum pattern in the same units the learner counts. All positions are from the live Strudel
// analysis, with the original event IDs retained for links to the editor. Never quantise a swing.
import { type CSSProperties, useEffect, useMemo, useRef, useState } from "react";
import type { ViewEvent } from "../workbench/model.ts";
import type { WorkbenchMusic } from "../workbench/Workbench.tsx";

type Drum = NonNullable<ViewEvent["drum"]>;
const NAME: Record<Drum, string> = {
  kick: "Kick",
  snare: "Snare",
  hatClosed: "Hi-hat",
  hatOpen: "Open hat",
  clap: "Clap",
  rim: "Rim",
  tom: "Tom",
  crash: "Crash",
  ride: "Ride",
  shaker: "Shaker",
  perc: "Percussion",
};
type Hit = Pick<ViewEvent, "onset" | "id" | "drum" | "band">;
const COLORS = ["var(--oak-accent)", "var(--oak-code-label)", "var(--oak-code-fn)", "var(--oak-accent-2)"];

export function drumGrid(events: readonly Hit[], beats: number) {
  const part = events.filter((e) => !e.band);
  if (!part.length || part.some((e) => !e.drum) || !Number.isInteger(beats) || beats < 2) return null;
  const drums = (Object.keys(NAME) as Drum[]).filter((d) => part.some((e) => e.drum === d));
  if (drums.length > 5) return null;
  const division = [1, 2, 3, 4].find(
    (n) =>
      beats * n <= 16 &&
      part.every((e) => {
        const pos = e.onset * beats * n;
        return Math.abs(Math.round(pos) - pos) < 0.00001;
      }),
  );
  if (!division) return null;
  const size = beats * division;
  const hits = new Map<number, Map<Drum, string[]>>();
  for (const e of part) {
    if (!e.drum) continue;
    const slot = Math.round(e.onset * size);
    const group = hits.get(slot) ?? new Map();
    if (!group.has(e.drum)) group.set(e.drum, []);
    group.get(e.drum)?.push(e.id);
    hits.set(slot, group);
  }
  return { division, size, drums, hits };
}

function subdivision(i: number, division: number) {
  if (i % division === 0) return String(1 + Math.floor(i / division));
  return division === 4 ? ["", "e", "&", "a"][i % division] : division === 2 ? "&" : "·";
}

export function BeatGrid({ model, clock, select, following, silenced, pickedAnswer }: WorkbenchMusic) {
  const answering = pickedAnswer !== undefined;
  const grid = useMemo(() => drumGrid(model.events, model.meter.unitsPerBar), [model]);
  const [bar, setBar] = useState(0);
  const [playing, setPlaying] = useState(false);
  const el = useRef<HTMLDivElement>(null);
  const current = bar % Math.max(1, model.bars);
  useEffect(() => {
    const root = el.current;
    if (!grid || !root) return;
    if (!following) {
      setPlaying(false);
      for (const node of root.querySelectorAll("[data-playing]")) node.removeAttribute("data-playing");
      return;
    }
    let last: number | null = null;
    let wasPlaying: boolean | null = null;
    const paint = () => {
      const { playing, audibleCycle } = clock.get();
      if (playing !== wasPlaying) {
        wasPlaying = playing;
        setPlaying(playing);
      }
      const slot = playing && audibleCycle >= 0 ? Math.floor(audibleCycle * grid.size) : -1;
      const next = slot < 0 ? -1 : Math.floor(slot / grid.size) % Math.max(1, model.bars);
      // A focused hit must not disappear under a keyboard user as the next bar arrives.
      if (next >= 0 && current !== next && !root.contains(document.activeElement)) setBar(next);
      if (slot === last) return;
      last = slot;
      for (const node of root.querySelectorAll<HTMLElement>("[data-slot]")) {
        node.toggleAttribute(
          "data-playing",
          next === current && Number(node.dataset.slot) === slot % grid.size,
        );
      }
      // On narrow layouts follow only within the grid. Never move the lesson or a focused hit.
      const scroller = root.parentElement;
      if (!scroller || scroller.scrollWidth <= scroller.clientWidth || root.contains(document.activeElement))
        return;
      const count = root.querySelector(".oak-count[data-playing]")?.getBoundingClientRect();
      const left = root.firstElementChild?.getBoundingClientRect().right;
      if (
        count &&
        left !== undefined &&
        (count.left < left || count.right > scroller.getBoundingClientRect().right)
      )
        scroller.scrollLeft += count.left - left - 5;
    };
    // The clock may already be partway through a bar when the grid mounts or changes page.
    paint();
    return clock.subscribe(paint);
  }, [grid, clock, model.bars, current, following]);
  if (!grid) return null;
  const steps = Array.from({ length: grid.size }, (_, i) => i);
  return (
    <section
      className="rounded-card border border-border bg-surface px-4 py-3"
      aria-label="Drum pattern"
      data-testid="beat-grid"
    >
      <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <div className="flex items-center gap-2">
          <h3 className="font-sans text-sm font-medium">Beat by beat</h3>
          {model.bars > 1 && (
            <div className="flex items-center gap-1 text-sm text-text-2">
              <button
                type="button"
                className="size-7 rounded-control hover:bg-surface-2 disabled:opacity-40"
                aria-label="Previous drum bar"
                disabled={playing || current === 0}
                onClick={() => setBar(current - 1)}
              >
                ‹
              </button>
              <span aria-live={playing ? "off" : "polite"}>
                Bar {current + 1} of {model.bars}
              </span>
              <button
                type="button"
                className="size-7 rounded-control hover:bg-surface-2 disabled:opacity-40"
                aria-label="Next drum bar"
                disabled={playing || current === model.bars - 1}
                onClick={() => setBar(current + 1)}
              >
                ›
              </button>
            </div>
          )}
        </div>
        <span className="text-xs text-text-2">
          {answering ? "Select a hit as your answer" : "Select a hit to find it in the code"}
        </span>
      </div>
      <div className="overflow-x-auto scroll-ps-24">
        <div
          ref={el}
          className="oak-drum-grid min-w-max"
          data-slots={grid.size}
          style={{ gridTemplateColumns: `auto repeat(${grid.size}, minmax(24px, 1fr))` }}
        >
          <span aria-hidden className="sticky left-0 z-10 self-stretch bg-surface" />
          {steps.map((i) => (
            <span aria-hidden key={i} data-slot={i} className="oak-count">
              {subdivision(i, grid.division)}
            </span>
          ))}
          {grid.drums.map((drum, row) => (
            <div
              className="contents"
              key={drum}
              style={{ "--drum": COLORS[row % COLORS.length] } as CSSProperties}
            >
              <span className="sticky left-0 z-10 flex items-center self-stretch bg-surface pr-2 text-sm text-text-2">
                {NAME[drum]}
              </span>
              {steps.map((i) => {
                const ids = grid.hits.get(current * grid.size + i)?.get(drum);
                const muted = ids?.every((id) => silenced(model.byId.get(id)?.track ?? ""));
                const beat = Math.floor(i / grid.division) + 1;
                const sub = i % grid.division;
                const at = sub ? `beat ${beat}, subdivision ${sub + 1} of ${grid.division}` : `beat ${beat}`;
                return ids ? (
                  <button
                    type="button"
                    className="oak-hit"
                    data-muted={muted ? "1" : undefined}
                    key={i}
                    data-slot={i}
                    aria-label={`${NAME[drum]}, bar ${current + 1}, ${at}${muted ? ", muted" : ""}. ${answering ? "Choose as answer" : "Find in code"}`}
                    aria-pressed={answering ? pickedAnswer !== null && ids.includes(pickedAnswer) : undefined}
                    onClick={() => select(ids)}
                  >
                    <span aria-hidden />
                  </button>
                ) : (
                  <span aria-hidden className="oak-rest" key={i} data-slot={i} />
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
