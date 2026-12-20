import type { Goal, SketchCreate } from "@oak/api";
import type { PickupSpec } from "@oak/content-kit";
import { Link, useNavigate } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { useState } from "react";
import {
  canUseStarterTune,
  linkRecording,
  needsStudioCopy,
  recordingOf,
  starterTuneSteps,
} from "../goals/model.ts";
import { errorWords } from "../lib/error-words.ts";
import { useApiMutation, useSketches } from "../lib/queries.ts";
import { Button } from "../ui/kit/Button.tsx";
import { templateTitle } from "./templates.ts";
import { useStartSketch } from "./use-start-sketch.ts";

/** A copy never replaces the exercise. Session and lesson hosts stay put,
 * while independent practice can take the learner straight to the editor. */
export function SketchCopy({
  body,
  bars,
  pickup,
  countGrouping,
  cue,
  hint,
  about,
  inLesson,
  stop,
  advance,
  saveLabel,
  projectGoal,
}: {
  body: SketchCreate;
  bars: number | null;
  pickup?: PickupSpec | null;
  countGrouping?: number[] | undefined;
  cue: string;
  hint: string;
  about: string;
  inLesson: boolean;
  stop(): void;
  advance?(): void;
  saveLabel?: string | undefined;
  projectGoal?: Goal | undefined;
}) {
  const [copy, setCopy] = useState<{ id: string; body: SketchCreate } | null>(null);
  const saved = !!copy && body.code === copy.body.code && body.note === copy.body.note;
  const changed = !!copy && !saved;
  const recording = projectGoal && recordingOf(projectGoal);
  const starter =
    projectGoal &&
    canUseStarterTune(projectGoal) &&
    body.originKind === "free" &&
    body.originId?.startsWith("write-");
  const canLink =
    starter ||
    (!!projectGoal &&
      needsStudioCopy(projectGoal) &&
      body.originKind === "transcription" &&
      !!body.originId &&
      (!recording || recording === body.originId));
  const [withGoal, setWithGoal] = useState(canLink && !!recording);
  const [message, setMessage] = useState("");
  const goal = useApiMutation("goals.create", ["goals.list"]);
  const attach = useApiMutation("goals.update", ["goals.list"]);
  const navigate = useNavigate();
  const sketches = useSketches();
  const create = useStartSketch();
  const busy = create.isPending || goal.isPending || attach.isPending;
  async function make() {
    stop();
    setMessage("");
    // A later edit is a separate copy. An existing goal stays attached to the original.
    const saveGoal = !copy && withGoal;
    try {
      const title = templateTitle(body.title, sketches.data?.items ?? []);
      const saved = await create.mutateAsync({
        body: { ...body, title },
        bars,
        pickup: pickup ?? null,
        countGrouping,
      });
      let goalId: string | undefined;
      if (saveGoal && projectGoal && canLink && body.originId) {
        try {
          await attach.mutateAsync({
            params: { id: projectGoal.id },
            body: {
              revision: projectGoal.revision,
              sketchId: saved.sketch.id,
              steps: starter ? starterTuneSteps() : linkRecording(projectGoal.steps, body.originId),
            },
          });
          goalId = projectGoal.id;
        } catch (e) {
          setCopy({ id: saved.sketch.id, body });
          setMessage(`Your copy is in Studio. Edit the goal to link it. ${errorWords(e)}`);
          return;
        }
      } else if (saveGoal && !projectGoal) {
        try {
          const steps = [
            cue,
            hint,
            "Play your version, then stop. Describe what changed and tap the part from memory.",
          ];
          const created = await goal.mutateAsync({
            body: {
              title: title.slice(0, 100),
              kind: "project",
              note: about,
              pinned: false,
              target: null,
              targetDate: null,
              sketchId: saved.sketch.id,
              steps: steps.map((text) => ({ text, done: false, destination: "studio" as const })),
            },
          });
          goalId = created.id;
        } catch (e) {
          setCopy({ id: saved.sketch.id, body });
          setMessage(`Your sketch is in Studio. The goal didn’t save. ${errorWords(e)}`);
          return;
        }
      }
      if (inLesson) {
        setCopy({ id: saved.sketch.id, body });
        if (saveGoal) setMessage("Sketch and goal saved. Open Goals later to pick up here.");
      } else
        void navigate({
          to: "/studio/$sketchId",
          params: { sketchId: saved.sketch.id },
          state: goalId ? { projectGoal: goalId } : {},
        });
    } catch (e) {
      setMessage(`The sketch didn’t save. ${errorWords(e)}`);
    }
  }
  return (
    <div className="space-y-3 border-t border-border pt-3">
      {!copy && (!projectGoal || canLink) && (
        <label className="flex cursor-pointer items-center gap-2 wrap-anywhere text-sm">
          <input
            type="checkbox"
            className="size-4 accent-accent"
            checked={withGoal}
            disabled={busy}
            onChange={() => setWithGoal(!withGoal)}
          />{" "}
          {starter && projectGoal
            ? `Use this tune for “${projectGoal.title}”. Link the sketch and replace the recording steps with a listening and revision checklist.`
            : projectGoal
              ? `Link this ${recording ? "Studio copy" : "recording and Studio copy"} to “${projectGoal.title}”`
              : "Add a three-step goal for this sketch"}
        </label>
      )}
      {(message || saved) && (
        <p role="status" className="text-sm font-medium">
          {message || "Your copy is in Studio for later."}
        </p>
      )}
      {changed && (
        <p role="status" className="text-sm text-text-2">
          {copy.body.code === body.code ? "Your note has changed." : "Your music has changed."} These edits
          aren’t saved in Studio. Saving again keeps both copies.
        </p>
      )}
      {copy && (
        <Link
          className="inline-flex items-center gap-1 text-sm font-medium text-accent underline underline-offset-2"
          to="/studio/$sketchId"
          params={{ sketchId: copy.id }}
          onClick={stop}
        >
          {changed ? "Open earlier copy in Studio" : "Open in Studio"}{" "}
          <ArrowRight className="size-4" aria-hidden />
        </Link>
      )}
      <div className="flex flex-wrap gap-3">
        <Button
          loading={busy}
          variant="secondary"
          disabled={saved || sketches.isPending}
          onClick={() => void make()}
        >
          {saved
            ? "Saved in Studio"
            : changed
              ? "Save edits as a new sketch"
              : (saveLabel ?? (inLesson ? "Save a copy in Studio" : "Try it in Studio"))}
        </Button>
        {advance && (
          <Button
            disabled={busy}
            onClick={() => {
              stop();
              advance();
            }}
          >
            Next challenge <ArrowRight className="size-4" aria-hidden />
          </Button>
        )}
      </div>
    </div>
  );
}
