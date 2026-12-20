// The recap after a break (contracts §7.9): 30 seconds with the last can-do statement and the last sketch
// playing, and, when a lesson was left unfinished, two lines on where you were. Then straight on. The gap
// itself is never shown.
import type { SessionPlan } from "@oak/api";
import { useEffect, useRef } from "react";
import { useContent } from "../../lib/content.ts";
import { lessonTitles, titleOf } from "../../lib/content-model.ts";
import { useHotkeys } from "../../ui/keys/KeymapProvider.tsx";
import { Button } from "../../ui/kit/Button.tsx";
import { Card } from "../../ui/kit/basics.tsx";
import SketchPreview from "../SketchPreview.tsx";

export function RecapCard({ plan, onContinue }: { plan: SessionPlan; onContinue(): void }) {
  const content = useContent();
  const recap = plan.returning?.recap ?? null;
  const preview = useRef<{ stop(): void }>(null);
  const continueRef = useRef<HTMLButtonElement>(null);

  const canDo = recap?.canDoId ? content.data?.candos.find((c) => c.id === recap.canDoId) : undefined;
  const titles = lessonTitles(content.data?.syllabus ?? null);
  const lessonId = plan.main?.light?.lessonId ?? plan.mapItemId;
  const outline = content.data?.lessons.find((l) => l.id === lessonId);
  const resume = plan.main?.resumeStep ?? null;
  const resumeIdx = outline && resume ? outline.steps.findIndex((s) => s.id === resume) : -1;

  useEffect(() => {
    continueRef.current?.focus();
  }, []);
  const next = () => {
    preview.current?.stop();
    onContinue();
  };
  useHotkeys([
    {
      id: "recap-continue",
      keys: "Enter",
      scope: "global",
      group: "Session",
      description: "Continue",
      when: (c) => !c.onControl && !c.inEditable,
      run: next,
    },
  ]);

  return (
    <Card className="mx-auto flex max-w-2xl flex-col gap-4 p-6" data-testid="recap-card">
      <div>
        <p className="text-sm font-semibold text-text-2">Recap</p>
        <h2 className="text-h2">Where the thread is</h2>
      </div>
      {canDo ? (
        <p className="text-lg">{canDo.statement}</p>
      ) : (
        <p className="text-text-2">Your sketches so far are all in Studio.</p>
      )}
      {recap?.sketchId && <SketchPreview key={recap.sketchId} ref={preview} id={recap.sketchId} recap />}
      {resume && outline && resumeIdx >= 0 && (
        <div
          className="rounded-control border border-border bg-surface-2 p-3 text-sm"
          data-testid="where-you-were"
        >
          <p className="font-medium">Where you were</p>
          <p className="text-text-2">
            {titleOf(lessonId, titles)}, step {resumeIdx + 1} of {outline.steps.length}
            {outline.steps[resumeIdx] ? ` (${outline.steps[resumeIdx]?.kind})` : ""}. You pick up there; the
            steps before it are saved.
          </p>
        </div>
      )}
      <div>
        <Button ref={continueRef} variant="primary" size="lg" onClick={next} data-testid="recap-continue">
          {plan.kind === "light"
            ? "On to the light session"
            : plan.kind === "lesson"
              ? "On to the lesson"
              : "Continue"}
        </Button>
      </div>
    </Card>
  );
}
