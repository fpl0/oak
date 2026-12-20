// Post-graduation Practice Studio Home (Milestone 4.2):
// Mounted beneath the primary Today card and above OpenToYou when courseAfter !== null.
// Preserves Wave 7 E2E invariants: never renders data-testid="start-session" and emits zero NEVER7 words/!.
import type { RoutineBlock } from "@oak/api";
import { Link, useNavigate } from "@tanstack/react-router";
import { Disc3, Headphones, Music2, Sparkles } from "lucide-react";
import { useState } from "react";
import { LeechStrip } from "../../drills/LeechStrip.tsx";
import { usePracticeRoutines, useRoutineCreate } from "../../lib/queries.ts";
import { useStartSketch } from "../../studio/use-start-sketch.ts";
import { Button, buttonClass } from "../../ui/kit/Button.tsx";
import { Card, Chip } from "../../ui/kit/basics.tsx";
import { toast } from "../../ui/kit/Toast.tsx";
import { RoutineBuilder } from "./RoutineBuilder.tsx";

function blockSummary(block: RoutineBlock): { title: string; detail: string; to: string } {
  switch (block.kind) {
    case "due-srs":
      return {
        title: "Today's review",
        detail: `${block.minutes ?? 5} min spaced warm-up and any open contrast`,
        to: "/practice/review",
      };
    case "focus-families":
      return {
        title: "Focus drills",
        detail: `${block.familyIds.length} pinned ${block.familyIds.length === 1 ? "family" : "families"} · ${block.minutes ?? 8} min`,
        to: `/practice/${block.familyIds[0]}`,
      };
    case "gym-repertoire":
      return {
        title: "Repertoire and transcribing",
        detail: `${block.minutes ?? 7} min ear study or standard transcription`,
        to: "/transcribe",
      };
    case "studio-prompt":
      return {
        title: "Creative sketch",
        detail: block.prompt ?? `${block.minutes ?? 10} min writing session in Studio`,
        to: "/studio",
      };
  }
}

export function TodayGraduate() {
  const routines = usePracticeRoutines();
  const createRoutine = useRoutineCreate();
  const startSketch = useStartSketch();
  const navigate = useNavigate();
  const [editing, setEditing] = useState(false);

  const items = routines.data?.items ?? [];
  const presets = routines.data?.presets ?? [];
  const weeklyPrompt = routines.data?.weeklyPrompt ?? null;
  const active = items.find((r) => r.active) ?? items[0] ?? null;
  const displayedBlocks: RoutineBlock[] = active?.blocks ?? presets[0]?.blocks ?? [];
  const displayedName = active?.name ?? presets[0]?.name ?? "Daily practice";

  const switchPreset = async (presetId: string) => {
    const preset = presets.find((p) => p.id === presetId);
    if (!preset) return;
    try {
      await createRoutine.mutateAsync({
        body: { name: preset.name, active: true, blocks: preset.blocks },
      });
    } catch {
      toast.info("Could not switch routine right now.");
    }
  };

  const openWeeklyPrompt = async () => {
    if (!weeklyPrompt) return;
    try {
      const saved = await startSketch.mutateAsync({
        body: {
          title: weeklyPrompt.title,
          originKind: "free",
          originId: weeklyPrompt.id,
          sessionId: null,
          code: weeklyPrompt.starterCode,
          bpm: weeklyPrompt.bpm,
          meter: weeklyPrompt.meter,
          key: weeklyPrompt.key,
          analysis: null,
          note: weeklyPrompt.brief,
          tutorAssisted: false,
          band: null,
          flags: { lockedTools: [], previewTools: [] },
          ranOk: true,
        },
        bars: 8,
      });
      await navigate({ to: "/studio/$sketchId", params: { sketchId: saved.sketch.id } });
    } catch {
      toast.info("Could not open Studio right now.");
    }
  };

  return (
    <div className="flex flex-col gap-4" data-testid="today-graduate">
      <Card className="flex flex-col gap-4 p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-sm text-text-2">Practice routine</p>
            <h2 className="text-h3">{displayedName}</h2>
          </div>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => setEditing((v) => !v)}
            data-testid="routine-customise"
          >
            {editing ? "Hide editor" : "Customise routine"}
          </Button>
        </div>

        <ol className="flex flex-col gap-2" data-testid="routine-checklist">
          {displayedBlocks.map((block, i) => {
            const info = blockSummary(block);
            return (
              <li
                key={`${block.kind}-${i}`}
                className="flex flex-wrap items-center justify-between gap-3 rounded-control border border-border bg-surface-2 px-3 py-2.5"
              >
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-text">{info.title}</p>
                  <p className="text-sm text-text-2">{info.detail}</p>
                </div>
                <Link to={info.to as never} className={buttonClass("ghost", "sm")}>
                  Open
                </Link>
              </li>
            );
          })}
        </ol>

        {presets.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
            <span className="text-xs text-text-3">Starter routines:</span>
            {presets.map((p) => (
              <Button
                key={p.id}
                size="sm"
                variant={active?.name === p.name ? "primary" : "ghost"}
                disabled={createRoutine.isPending}
                onClick={() => void switchPreset(p.id)}
                data-testid={`routine-preset-${p.id}`}
              >
                {p.name}
              </Button>
            ))}
          </div>
        )}
      </Card>

      {editing && <RoutineBuilder onClose={() => setEditing(false)} />}

      <LeechStrip compact />

      {weeklyPrompt && (
        <Card className="flex flex-col gap-3 p-5" data-testid="weekly-prompt-card">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="flex items-center gap-1.5 text-sm text-text-2">
                <Sparkles className="size-4 text-accent" aria-hidden /> Weekly creative prompt
              </p>
              <h3 className="text-h3">{weeklyPrompt.title}</h3>
            </div>
            <Chip>
              {weeklyPrompt.key.tonic} {weeklyPrompt.key.mode} · {weeklyPrompt.meter} · {weeklyPrompt.bpm} BPM
            </Chip>
          </div>
          <p className="text-text-2">{weeklyPrompt.brief}</p>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="primary"
              size="sm"
              loading={startSketch.isPending}
              onClick={() => void openWeeklyPrompt()}
              data-testid="weekly-prompt-open"
            >
              <Music2 className="mr-1.5 size-4" aria-hidden /> Open in Studio
            </Button>
            <Link to="/album" className={buttonClass("secondary", "sm")}>
              <Disc3 className="mr-1.5 size-4" aria-hidden /> Album
            </Link>
            <Link to="/practice" className={buttonClass("secondary", "sm")}>
              <Headphones className="mr-1.5 size-4" aria-hidden /> Practice
            </Link>
          </div>
        </Card>
      )}
    </div>
  );
}
