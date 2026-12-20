import { Play, Square } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { usePreview } from "../lib/use-preview.ts";
import { Button } from "../ui/kit/Button.tsx";
import { Select } from "../ui/kit/Field.tsx";
import type { EditorSlotProps } from "./editor-slots.ts";
import { arrangementClips, FINISH_COPY, type SectionGrid } from "./finish-anyway.ts";

/** A short, one-shot comparison either side of the edit, using the editor’s actual sounds and tempo. */
export default function ArrangementListen({
  code,
  grid,
  editor,
}: {
  code: string;
  grid: SectionGrid;
  editor: NonNullable<EditorSlotProps["editor"]>;
}) {
  const { total, sections, changes } = arrangementClips(grid);
  const id = useId();
  const [index, setIndex] = useState(0);
  const safeIndex = Math.min(index, Math.max(0, changes.length - 1));
  const change = changes[safeIndex];
  const [stale, setStale] = useState(false);
  const [cycle, setCycle] = useState(0);
  const span = useRef({ from: 0, pickup: false });
  const player = usePreview(undefined, (position) => setCycle(Math.floor(position + span.current.from)));
  useEffect(() => {
    if (index !== safeIndex) setIndex(safeIndex);
  }, [index, safeIndex]);
  // An edit invalidates the sounding clip. Keep the chosen seam for another listen.
  useEffect(() => {
    player.stop();
    player.clearError();
    setStale(false);
  }, [code]);

  function play(transition: boolean) {
    const draft = editor.disposed ? null : editor.recordingSource();
    if (!draft || draft.code !== code) {
      setStale(true);
      return;
    }
    setStale(false);
    const selected = transition ? change : null;
    const from = selected?.from ?? 0;
    const pad = draft.lessonCtx.pickupStart ?? 0;
    span.current = { from: from || pad, pickup: pad > 0 };
    setCycle(from);
    void player.toggle({
      id: selected ? `transition-${selected.at}` : "arrangement",
      name: selected ? "Hear the transition" : "Play it through",
      bars: selected?.bars ?? total,
      fromBar: from,
      draft,
    });
  }
  const section = sections.find((s) => cycle < s.startBar + s.bars);
  const bar = cycle + (span.current.pickup ? 0 : 1);
  const whole = player.playing === "arrangement";
  const excerpt = !!player.playing && !whole;
  return (
    <div className="flex flex-col gap-2 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          size="sm"
          icon={whole ? <Square aria-hidden className="size-4" /> : <Play aria-hidden className="size-4" />}
          onClick={whole ? player.stop : () => play(false)}
          data-testid="finish-play"
        >
          {whole ? "Stop" : FINISH_COPY.play}
        </Button>
        {change && (
          <>
            <label className="sr-only" htmlFor={id}>
              Transition
            </label>
            <Select<number>
              id={id}
              value={safeIndex}
              options={changes.map((c, i) => ({ value: i, label: `Section ${i + 1} → ${c.label}` }))}
              onChange={(i) => {
                if (excerpt) player.stop();
                setIndex(i);
              }}
            />
            <Button size="sm" onClick={excerpt ? player.stop : () => play(true)}>
              {excerpt ? "Stop" : "Hear the transition"}
            </Button>
          </>
        )}
        {player.playing && (
          <span data-testid="finish-position">
            {player.loading
              ? "Getting the sounds ready…"
              : `${section?.text} · ${bar ? `Bar ${bar}` : "Pickup"}`}
          </span>
        )}
      </div>
      {change && (
        <p className="text-text-2">
          What changes when section {change.label} begins? Listen for a part entering or dropping out.
        </p>
      )}
      {stale && <p role="alert">Wait for the editor to catch up, then play again.</p>}
      {player.error && <p role="alert">{player.error}</p>}
    </div>
  );
}
