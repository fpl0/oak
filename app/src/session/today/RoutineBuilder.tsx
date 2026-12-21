// Custom practice routine editor and 4-preset picker (Milestone 4.1).
// Accessible from both TodayGraduate and /practice.
import type { FamilyId, PracticeRoutine, RoutineBlock } from "@oak/api";
import { Trash2 } from "lucide-react";
import { useState } from "react";
import {
  usePracticeRoutines,
  useRoutineCreate,
  useRoutineDelete,
  useRoutineUpdate,
} from "../../lib/queries.ts";
import { Button } from "../../ui/kit/Button.tsx";
import { Card, Chip } from "../../ui/kit/basics.tsx";
import { toast } from "../../ui/kit/Toast.tsx";

const BLOCK_LABEL: Record<RoutineBlock["kind"], string> = {
  "due-srs": "Today's review",
  "focus-families": "Focus drills",
  "gym-repertoire": "Repertoire / Gym",
  "studio-prompt": "Studio sketch",
};

const QUICK_FAMILIES: { id: FamilyId; label: string }[] = [
  { id: "fam.chd.quality-triad" as FamilyId, label: "Triad qualities" },
  { id: "fam.chd.quality-7th" as FamilyId, label: "7th chord qualities" },
  { id: "fam.jzz.ii-v" as FamilyId, label: "ii-V ear training" },
  { id: "fam.jzz.guide" as FamilyId, label: "Guide tones" },
  { id: "fam.rhy.echo" as FamilyId, label: "Rhythm echo" },
  { id: "fam.rhy.read" as FamilyId, label: "Rhythm reading" },
  { id: "fam.rhy.odd-grouping" as FamilyId, label: "Odd groupings" },
  { id: "fam.mel.dictation" as FamilyId, label: "Melodic dictation" },
  { id: "fam.mel.sight" as FamilyId, label: "Sight singing" },
  { id: "fam.not.read" as FamilyId, label: "Note reading" },
  { id: "fam.har.rn" as FamilyId, label: "Roman numerals" },
  { id: "fam.har.cadence" as FamilyId, label: "Cadences" },
];

export function RoutineBuilder({ onClose }: { onClose?: () => void }) {
  const routines = usePracticeRoutines();
  const create = useRoutineCreate();
  const update = useRoutineUpdate();
  const del = useRoutineDelete();

  const [name, setName] = useState("");
  const [includeDue, setIncludeDue] = useState(true);
  const [selectedFamilies, setSelectedFamilies] = useState<FamilyId[]>(["fam.chd.quality-7th" as FamilyId]);
  const [includeGym, setIncludeGym] = useState(false);
  const [includeStudio, setIncludeStudio] = useState(true);
  const [studioNote, setStudioNote] = useState("Sketch 8 bars with one motif that returns in bar 5.");

  const toggleFamily = (id: FamilyId) => {
    setSelectedFamilies((cur) => {
      if (cur.includes(id)) return cur.filter((x) => x !== id);
      if (cur.length >= 3) return cur;
      return [...cur, id];
    });
  };

  const applyPreset = async (preset: { name: string; blocks: RoutineBlock[] }) => {
    try {
      const existing = (routines.data?.items ?? []).find((r) => r.name === preset.name);
      if (existing) {
        await update.mutateAsync({
          params: { id: existing.id },
          body: { active: true, blocks: preset.blocks },
        });
      } else {
        await create.mutateAsync({ body: { name: preset.name, active: true, blocks: preset.blocks } });
      }
      toast.info(`Routine set to ${preset.name}.`);
    } catch {
      toast.info("Could not save that routine right now.");
    }
  };

  const saveCustom = async () => {
    const trimmed = name.trim();
    if (!trimmed) {
      toast.info("Give your routine a short name.");
      return;
    }
    const blocks: RoutineBlock[] = [];
    if (includeDue) blocks.push({ kind: "due-srs", minutes: 5 });
    if (selectedFamilies.length > 0) {
      blocks.push({ kind: "focus-families", familyIds: selectedFamilies, minutes: 8 });
    }
    if (includeGym) blocks.push({ kind: "gym-repertoire", songId: null, minutes: 7 });
    if (includeStudio) {
      blocks.push({ kind: "studio-prompt", prompt: studioNote.trim() || null, minutes: 10 });
    }
    if (blocks.length === 0) {
      toast.info("Pick at least one block for this routine.");
      return;
    }
    try {
      await create.mutateAsync({ body: { name: trimmed, active: true, blocks } });
      setName("");
      toast.info(`Saved ${trimmed}.`);
    } catch {
      toast.info("Could not save that routine right now.");
    }
  };

  const activate = async (r: PracticeRoutine) => {
    try {
      await update.mutateAsync({ params: { id: r.id }, body: { active: true } });
    } catch {
      toast.info("Could not activate that routine right now.");
    }
  };

  const remove = async (r: PracticeRoutine) => {
    try {
      await del.mutateAsync({
        target: r.id,
        question: `Delete routine "${r.name}"?`,
        input: { params: { id: r.id } },
      });
    } catch {
      toast.info("Could not remove that routine right now.");
    }
  };

  const presets = routines.data?.presets ?? [];
  const saved = routines.data?.items ?? [];

  return (
    <Card className="flex flex-col gap-5 p-5" data-testid="routine-builder">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-h3">Practice routines</h2>
          <p className="text-sm text-text-2">
            Pick a starter template or compose a reusable 10 to 25 minute routine.
          </p>
        </div>
        {onClose && (
          <Button size="sm" variant="ghost" onClick={onClose}>
            Close
          </Button>
        )}
      </div>

      {presets.length > 0 && (
        <div className="flex flex-col gap-2">
          <h3 className="text-sm font-medium text-text-2">Starter templates</h3>
          <div className="grid gap-2 sm:grid-cols-2">
            {presets.map((p) => (
              <div
                key={p.id}
                className="flex flex-col justify-between gap-2 rounded-control border border-border bg-surface-2 p-3"
              >
                <div>
                  <p className="font-medium text-text">{p.name}</p>
                  <p className="text-xs text-text-2">{p.description}</p>
                </div>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={create.isPending}
                  onClick={() => void applyPreset(p)}
                  data-testid={`routine-use-${p.id}`}
                >
                  Use template
                </Button>
              </div>
            ))}
          </div>
        </div>
      )}

      {saved.length > 0 && (
        <div className="flex flex-col gap-2">
          <h3 className="text-sm font-medium text-text-2">Your saved routines</h3>
          <div className="flex flex-col gap-2">
            {saved.map((r) => (
              <div
                key={r.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-border bg-surface-2 px-3 py-2"
              >
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-text">
                    {r.name}
                    {r.active && (
                      <Chip tone="accent" className="ml-2">
                        Active
                      </Chip>
                    )}
                  </p>
                  <p className="text-xs text-text-3">
                    {r.blocks.map((b) => BLOCK_LABEL[b.kind]).join(" · ")}
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  {!r.active && (
                    <Button size="sm" variant="secondary" onClick={() => void activate(r)}>
                      Make active
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label={`Delete ${r.name}`}
                    onClick={() => void remove(r)}
                  >
                    <Trash2 className="size-4" aria-hidden />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="flex flex-col gap-3 border-t border-border pt-4">
        <h3 className="text-sm font-medium text-text-2">Create custom routine</h3>
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Routine name (for example, Morning ear warm-up)"
          aria-label="Routine name"
          className="rounded-control border border-control-border bg-control px-3 py-2 text-sm outline-none focus:border-accent"
          data-testid="routine-name-input"
        />
        <div className="flex flex-wrap gap-3 text-sm">
          <label className="flex items-center gap-1.5">
            <input type="checkbox" checked={includeDue} onChange={(e) => setIncludeDue(e.target.checked)} />
            Today’s review
          </label>
          <label className="flex items-center gap-1.5">
            <input type="checkbox" checked={includeGym} onChange={(e) => setIncludeGym(e.target.checked)} />
            Repertoire / Gym
          </label>
          <label className="flex items-center gap-1.5">
            <input
              type="checkbox"
              checked={includeStudio}
              onChange={(e) => setIncludeStudio(e.target.checked)}
            />
            Studio prompt
          </label>
        </div>
        <div className="flex flex-col gap-1.5">
          <span className="text-xs text-text-3">Pin up to 3 focus drills</span>
          <div className="flex flex-wrap gap-1.5">
            {QUICK_FAMILIES.map((f) => {
              const active = selectedFamilies.includes(f.id);
              return (
                <button
                  key={f.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => toggleFamily(f.id)}
                  className={
                    active
                      ? "rounded-control border border-accent bg-accent/15 px-2.5 py-1 text-xs font-medium text-text"
                      : "rounded-control border border-border bg-surface-2 px-2.5 py-1 text-xs text-text-2 hover:border-text-3"
                  }
                >
                  {f.label}
                </button>
              );
            })}
          </div>
        </div>
        {includeStudio && (
          <input
            type="text"
            value={studioNote}
            onChange={(e) => setStudioNote(e.target.value)}
            aria-label="Studio prompt"
            className="rounded-control border border-control-border bg-control px-3 py-2 text-sm outline-none focus:border-accent"
          />
        )}
        <div>
          <Button
            variant="primary"
            size="sm"
            loading={create.isPending}
            onClick={() => void saveCustom()}
            data-testid="routine-save"
          >
            Save routine
          </Button>
        </div>
      </div>
    </Card>
  );
}
