// A listen-only block (contracts §7.4: 15–20 s after every second perceptual set; the opening of a blocked
// introduction): labelled examples of a family's categories, played one after another. Nothing is graded.
import type { FamilyId } from "@oak/api";
import { listenBlock } from "@oak/drills";
import { useEffect, useRef, useState } from "react";
import { useHotkeys } from "../ui/keys/KeymapProvider.tsx";
import { Button } from "../ui/kit/Button.tsx";
import { Card, Kbd } from "../ui/kit/basics.tsx";
import { listenExampleLines, listenFor, readingPreviewCounts } from "./listen-for.ts";
import { categoryLabel, reviewCategories } from "./model.ts";
import { TrialStaff } from "./TrialVisual.tsx";
import type { DrillData } from "./use-drill-data.ts";
import { useListenSequence } from "./use-listen-sequence.ts";

export function ListenBlock({
  data,
  familyId,
  level,
  seed,
  onDone,
  doneLabel,
  purpose,
}: {
  data: DrillData;
  familyId: FamilyId;
  level: number;
  seed: number;
  purpose?: "preview" | "break";
  /** Empty listening blocks finish automatically, before the learner has pressed Start. */
  onDone(explicit: boolean, sightLines: readonly string[]): void;
  doneLabel: string;
}) {
  const def = data.defs.get(familyId);
  // The audio and score stay paired for this block, including replays and background data refreshes.
  const [preview] = useState(() => {
    try {
      const family = data.registry.family(familyId);
      const state = data.states.get(familyId);
      const categories = state ? reviewCategories(family.def, level, state) : [];
      return {
        examples: listenBlock(family, level, seed, categories, 18, data.profile),
        firstPair:
          familyId === "fam.deg.fet-major" &&
          categories.length === 2 &&
          categories.includes("deg.1") &&
          categories.includes("deg.5"),
      };
    } catch {
      return { examples: [], firstPair: false };
    }
  });
  const { examples, firstPair } = preview;
  const lines = listenExampleLines(
    examples.map((e) => e.caption),
    familyId,
    def?.generator,
  );
  const { at, phase, playing, stop, playAll } = useListenSequence(
    examples.map((e) => ({
      example: e.plan,
      targetSounds: e.targetSounds,
      countInSec: e.countIn?.durationSec ?? 0,
      gapSec: 0.45,
    })),
  );
  const current = examples[Math.max(0, at)];
  const staff = current?.staff;
  const reading = staff && readingPreviewCounts(staff.trial);
  const contrast = current && examples.some((e) => e.caption !== current.caption);
  const heard = phase === "done";
  const finish = () => {
    stop();
    onDone(
      true,
      examples.flatMap((e) => (e.sightLine ? [e.sightLine] : [])),
    );
  };
  // A level with nothing to hear (the function family's first level reads chords, it plays none) has no
  // examples: the block steps aside at once rather than showing an empty "Just listen" with nothing in it.
  const skipped = useRef(false);
  useEffect(() => {
    if (examples.length > 0 || skipped.current) return;
    skipped.current = true;
    onDone(false, []);
  }, []);
  // Once every example has played, focus moves to the next action (`autoFocus` acts only on the first render).
  const done = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (heard) done.current?.focus();
  }, [heard]);

  useHotkeys([
    {
      id: "listen-again",
      keys: "R",
      scope: "global",
      group: "Drills",
      description: "Play the examples again",
      run: () => void playAll(),
    },
    {
      // The button shows Enter: it works wherever focus is (it used to need focus on the button, which only
      // `autoFocus` gave on first render — a keyboard learner pressed Enter and nothing happened).
      id: "listen-done",
      keys: "Enter",
      scope: "global",
      group: "Drills",
      description: doneLabel,
      when: (k) => !k.onControl,
      run: finish,
    },
  ]);

  if (examples.length === 0) return null;
  const status = () => {
    switch (phase) {
      case "loading":
        return "Getting ready…";
      case "counting":
        return `Count-in · ${current?.countIn?.beats} clicks`;
      case "example":
        if (staff) return "Follow the notes";
        return (
          current?.soundChange ?? (contrast ? categoryLabel(current.caption, def?.generator) : "Listening")
        );
      case "gap":
        return "Example complete";
      case "error":
        return "Sound did not play. Check your audio and try again.";
      case "stopped":
        return "Stopped. Play again to hear the examples from the start.";
      case "done":
        return "Listening complete";
    }
  };
  return (
    <Card className="flex flex-col gap-4 p-6" data-testid="listen-block">
      <div>
        <p className="text-sm text-text-2">
          {purpose === "break" ? "Listening break" : purpose === "preview" ? "Set preview" : "Just listen"} ·{" "}
          {def?.title ?? familyId}
        </p>
        <h2 className="text-h3">
          {purpose === "break"
            ? "Listen or move on. No answers needed."
            : "Hear each one, nothing to answer."}
        </h2>
        <p className="mt-2 max-w-[60ch] text-text-2" data-testid="listen-for">
          <span className="block font-medium text-text">What to listen for</span>
          {firstPair
            ? "Listen for home in the chords. Hum it softly. Does the last note match home (1) or sound like the fifth note of the scale (5)?"
            : listenFor(def, level)}
        </p>
      </div>
      <div className="flex flex-col items-center gap-1" data-testid={staff ? "listen-score" : undefined}>
        {staff && <TrialStaff trial={staff.trial} />}
        {reading && <p className="sr-only">{reading}</p>}
        <p className="text-sm text-text-2" role="status" aria-atomic="true">
          {playing && at >= 0 && (
            <span>
              Example {at + 1} of {examples.length} ·{" "}
            </span>
          )}
          {status()}
        </p>
      </div>
      <ol className="flex flex-col gap-1.5">
        {lines.map((line, i) => (
          <li
            key={i}
            aria-current={playing && at === i ? "true" : undefined}
            className={playing && at === i ? "font-medium text-text" : "text-text-2"}
          >
            {examples[i]?.soundChange ? `${i + 1}. ${examples[i]?.soundChange}` : line}
            {phase === "example" && at === i && <span className="ml-2 text-sm text-accent">playing</span>}
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap gap-2">
        <Button variant="primary" onClick={finish} ref={done} autoFocus>
          {doneLabel} <Kbd tone="inverse">Enter</Kbd>
        </Button>
        <Button onClick={playing ? stop : () => void playAll()}>
          {playing ? (
            "Stop"
          ) : (
            <>
              {phase === "error" ? "Retry sound" : "Play again"} <Kbd>R</Kbd>
            </>
          )}
        </Button>
      </div>
    </Card>
  );
}
