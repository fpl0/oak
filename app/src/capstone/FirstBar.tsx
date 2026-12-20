import type { CapstoneDef } from "@oak/api";
import { tempoOfCode } from "@oak/theory";
import { Play, Square } from "lucide-react";
import { useEffect, useState } from "react";
import { practiceTempo } from "../lib/meter.ts";
import { usePreview } from "../lib/use-preview.ts";
import { Button } from "../ui/kit/Button.tsx";
import { InlineCodeText } from "../ui/kit/InlineCodeText.tsx";
import type { ChecklistRow } from "./checklist.ts";
import { firstBar, firstPart, ownStart, pulse, silentChanges, startLabel } from "./first-bar.ts";
import { nextFirstBar } from "./first-bar-coaching.ts";
import { capstoneBpm } from "./sessions.ts";

export function FirstBar({
  def,
  reference,
  code,
  startedBare,
  bpm,
  rows,
  change,
}: {
  def: CapstoneDef;
  reference: string;
  code: string;
  startedBare: boolean;
  bpm: number | null;
  rows: readonly ChecklistRow[];
  change: (next: string, range?: { from: number; to: number }) => void;
}) {
  const cue = firstBar(def.id);
  const empty = ownStart(def, reference);
  const part = empty ? firstPart(empty, def.id) : null;
  const [practising, setPractising] = useState(
    startedBare || code.trim() === empty?.trim() || code.trim() === part?.text.trim(),
  );
  const [showCode, setShowCode] = useState(false);
  const player = usePreview();
  useEffect(() => {
    player.stop();
  }, [code]);
  if (!cue || !empty || !part) return null;
  const bare = code.trim() === empty.trim();
  const outline = code.trim() === part.text.trim();
  const worked = code.trim() === reference.trim();
  const silent = silentChanges(def.id, code, empty);
  const editable = bare || outline || silent;
  const playing = player.playing;
  if (!practising && !editable && !worked)
    return (
      <Button variant="link" size="sm" className="self-start" onClick={() => setPractising(true)}>
        Show first bar guide
      </Button>
    );
  const tempo = pulse(code, def.meter, capstoneBpm(def), bpm);
  function swap(text: string, range?: { from: number; to: number }) {
    player.stop();
    setShowCode(false);
    setPractising(text !== reference);
    change(text, range);
  }
  if (worked && !practising)
    return (
      <Button variant="link" size="sm" className="self-start" onClick={() => swap(empty)}>
        {startLabel(def.id) === "From scratch"
          ? "Start from scratch"
          : `Start with ${startLabel(def.id).toLowerCase()}`}
      </Button>
    );
  const audition = (id: "pulse" | "example", label: string) => {
    const active = playing === id;
    return (
      <Button
        size="sm"
        icon={active ? <Square aria-hidden className="size-3" /> : <Play aria-hidden className="size-3" />}
        onClick={() => {
          void player.toggle(
            id === "pulse"
              ? tempo
              : {
                  id,
                  code: reference,
                  bpm: tempoOfCode(reference, def.meter) ?? capstoneBpm(def),
                  meter: def.meter,
                  bars: 4,
                  name: "Oak’s first four bars",
                },
          );
        }}
      >
        {active ? (player.loading ? "Cancel" : "Stop") : label}
      </Button>
    );
  };
  return (
    <section
      aria-label="Your first bar"
      className="space-y-2 rounded-card border border-border bg-bg p-3 text-sm text-text-2"
    >
      <h2 className="font-semibold text-text">Your first bar</h2>
      <p data-testid="first-bar-cue">
        <InlineCodeText
          text={
            silent
              ? "Your chord names are here. Add a Rhodes part to hear them."
              : bare
                ? cue.listen
                : outline
                  ? cue.advice
                  : nextFirstBar(def.id, rows, cue.next)
          }
        />
      </p>
      <div className="flex flex-wrap gap-1">
        {audition("pulse", `Pulse · ${practiceTempo(Math.round(tempo.bpm * 10) / 10, def.meter)}`)}
        {silent && (
          <Button size="sm" onClick={() => swap(empty)}>
            Add the chord part
          </Button>
        )}
        {bare && (
          <Button size="sm" onClick={() => swap(part.text, { from: part.from, to: part.to })}>
            Add an empty part
          </Button>
        )}
      </div>
      {editable && (
        <p className="text-xs">Four bars with a louder beat 1. The pulse stays out of your score.</p>
      )}
      <div className="border-t border-border pt-2">
        <div className="flex flex-wrap gap-1.5">
          {audition("example", "Hear Oak’s start")}
          <Button size="sm" variant="link" aria-expanded={showCode} onClick={() => setShowCode(!showCode)}>
            {showCode ? "Hide code" : "See code"}
          </Button>
        </div>
        {showCode && (
          <>
            <pre className="my-2 max-h-56 overflow-auto whitespace-pre-wrap break-all rounded-control bg-surface-2 p-2 text-xs text-text">
              <code>{reference}</code>
            </pre>
            {editable && (
              <Button size="sm" onClick={() => swap(reference)}>
                Use Oak’s starter
              </Button>
            )}
          </>
        )}
      </div>
      {player.error && (
        <p role="alert" className="text-danger">
          {player.error}
        </p>
      )}
      {!editable && (
        <Button
          size="sm"
          variant="link"
          onClick={() => {
            player.stop();
            setPractising(false);
          }}
        >
          Hide first bar guide
        </Button>
      )}
    </section>
  );
}
