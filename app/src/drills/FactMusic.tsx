import type { FactCardDef } from "@oak/api";
import { type RenderedStaff, renderStaff } from "@oak/notation/render";
import { useEffect, useMemo, useRef, useState } from "react";
import { usePreview } from "../lib/use-preview.ts";
import { Button } from "../ui/kit/Button.tsx";
import { factMusic } from "./fact-music.ts";

export function FactMusic({ card, showAnswer }: { card: FactCardDef; showAnswer: boolean }) {
  const host = useRef<HTMLDivElement>(null);
  const staff = useRef<RenderedStaff | null>(null);
  const music = useMemo(() => factMusic(card), [card]);
  const [unavailable, setUnavailable] = useState(false);
  useEffect(() => {
    const el = host.current;
    if (!el || !music) return;
    let live = true;
    void renderStaff(el, music.abc, { params: { staffwidth: music.rhythm ? 410 : 190 } })
      .then((value) => {
        if (live) staff.current = value;
      })
      .catch(() => {
        if (live) setUnavailable(true);
      });
    return () => {
      live = false;
      staff.current = null;
      el.replaceChildren();
    };
  }, [music]);

  return (
    <>
      {music && (
        <div
          role="img"
          aria-label={music.description}
          data-testid="fact-staff"
          className={music.rhythm ? "w-full max-w-md" : "w-full max-w-56"}
        >
          <div
            ref={host}
            aria-hidden="true"
            className="text-text [&_.oak-active]:text-link [&_.oak-active]:fill-current"
          />
          {unavailable && <p>{music.description}</p>}
        </div>
      )}
      {showAnswer && card.example && (
        <HearFact
          label={
            card.example.score
              ? "Hear this bar"
              : card.skill === "D02"
                ? "Hear the example"
                : "Hear both chords"
          }
          example={card.example}
          highlight={(time) => staff.current?.setActive(music?.sounding(time) ?? [])}
        />
      )}
    </>
  );
}

function HearFact({
  example,
  highlight,
  label,
}: {
  example: NonNullable<FactCardDef["example"]>;
  highlight: (t: number) => void;
  label: string;
}) {
  const { playing, loading, toggle, error } = usePreview(undefined, highlight);
  useEffect(() => {
    if (!playing) highlight(-1);
    return () => highlight(-1);
  }, [playing, highlight]);
  return (
    <div data-testid="fact-example" className="flex w-full max-w-xl flex-col gap-2 text-left text-sm">
      <p>{example.why}</p>
      <div className="flex flex-wrap items-center gap-2">
        {([1, 0.7] as const).map((rate) => {
          const active = playing === String(rate);
          const name = rate === 1 ? label : "Play at 70%";
          return (
            <Button
              key={rate}
              size="sm"
              variant="secondary"
              aria-pressed={active}
              onClick={() =>
                void toggle({
                  id: String(rate),
                  name,
                  bpm: example.bpm * rate,
                  code: example.code,
                  meter: example.meter,
                  lint: {
                    profile: "content",
                    meter: example.meter,
                    key: null,
                    allowPreview: true,
                    unlocked: new Set(),
                  },
                  bars: example.bars,
                })
              }
            >
              {active ? (loading ? "Cancel" : "Stop") : name}
            </Button>
          );
        })}
        <details>
          <summary className="cursor-pointer text-link">Show Strudel</summary>
          <pre className="mt-1 whitespace-pre-wrap break-all rounded-control bg-surface-2 p-2 text-sm">
            <code>{example.code}</code>
          </pre>
        </details>
      </div>
      {error && (
        <p role="status" className="text-issue">
          {error}
        </p>
      )}
    </div>
  );
}
