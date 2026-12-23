import type { PreviewTimeline } from "@oak/strudel";
import { Play, Square } from "lucide-react";
import { type ReactNode, useEffect, useRef } from "react";

function tokens(text: string, timeline: PreviewTimeline) {
  const byRange = new Map(timeline.cues.map((cue) => [cue.from, cue.to]));
  const pieces: ReactNode[] = [];
  let cursor = 0;
  for (const [from, to] of [...byRange].sort(([a], [b]) => a - b)) {
    if (from < cursor || to > text.length) continue;
    pieces.push(
      text.slice(cursor, from),
      <span key={from} data-from={from}>
        {text.slice(from, to)}
      </span>,
    );
    cursor = to;
  }
  pieces.push(text.slice(cursor));
  return pieces;
}

// The score remains the draft. These two source excerpts have their own
// playhead, driven by the exact events that were sent to the preview bus.
export function PhraseListen({
  label,
  text,
  timeline,
  onClick,
}: {
  label: string;
  text: string;
  timeline: PreviewTimeline | null;
  onClick(): void;
}) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || !timeline) return;
    const nodes = new Map<number, HTMLElement>();
    for (const span of el.querySelectorAll<HTMLElement>("[data-from]"))
      nodes.set(Number(span.dataset.from), span);
    let id = 0;
    let current = new Set<number>();
    const paint = () => {
      const now = timeline.now();
      const active = new Set<number>();
      for (const cue of timeline.cues) {
        if (cue.at <= now && now < cue.end) active.add(cue.from);
      }
      for (const pos of current) if (!active.has(pos)) nodes.get(pos)?.removeAttribute("data-sounding");
      for (const pos of active) if (!current.has(pos)) nodes.get(pos)?.setAttribute("data-sounding", "");
      current = active;
      id = requestAnimationFrame(paint);
    };
    paint();
    return () => {
      cancelAnimationFrame(id);
      for (const span of nodes.values()) span.removeAttribute("data-sounding");
    };
  }, [text, timeline]);
  return (
    <div className="oak-phrase-line">
      <button
        type="button"
        aria-pressed={!!timeline}
        onClick={onClick}
        title={timeline ? "Stop preview" : `Hear ${label.toLowerCase()}`}
      >
        {timeline ? <Square /> : <Play />}
        {label}
      </button>
      <code ref={ref}>{timeline ? tokens(text, timeline) : text}</code>
    </div>
  );
}
