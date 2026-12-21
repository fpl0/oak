// Calm, non-punitive "Needs a closer look" strip for SRS leeches, repeated confusion pairs,
// and recoverable shelved cards.
import type { DrillSession, LeechItem } from "@oak/api";
import { useNavigate } from "@tanstack/react-router";
import { clsx } from "clsx";
import { useState } from "react";
import { useContent } from "../lib/content.ts";
import { useLeechAction, usePracticeDiagnostics } from "../lib/queries.ts";
import { askChat, askConfusionWhy } from "../tutor/context.ts";
import { Button } from "../ui/kit/Button.tsx";
import { Card, Chip } from "../ui/kit/basics.tsx";
import { toast } from "../ui/kit/Toast.tsx";
import { optionLabel } from "./model.ts";

export interface LeechStripProps {
  compact?: boolean;
  onlyCardIds?: readonly string[];
  className?: string;
  onStartRehab?: (familyId: string, pair: [string, string] | null, session?: DrillSession | null) => void;
}

export function LeechStrip({ compact = false, onlyCardIds, className, onStartRehab }: LeechStripProps) {
  const diag = usePracticeDiagnostics();
  const action = useLeechAction();
  const navigate = useNavigate();
  // Don't re-trigger a failed content load on mount (e.g. degraded Coda), which would bounce Coda back to loading.
  const content = useContent({ retryOnMount: false });
  const [showShelved, setShowShelved] = useState(false);

  const familyMap = new Map((content.data?.families ?? []).map((f) => [f.id as string, f]));
  const labelCat = (familyId: string, cat: string, pair?: [string, string]) => {
    const def = familyMap.get(familyId);
    return def ? optionLabel(cat, def.generator, pair ?? [cat]) : cat;
  };

  const allLeeches = diag.data?.leeches ?? [];
  const leeches = onlyCardIds ? allLeeches.filter((l) => onlyCardIds.includes(l.cardId)) : allLeeches;
  const shelved = compact || onlyCardIds ? [] : (diag.data?.shelvedLeeches ?? []);
  const confusions = onlyCardIds ? [] : (diag.data?.topConfusions ?? []);
  const orphanConfusions = confusions
    .filter((c) => !leeches.some((l) => l.cardId === c.familyId))
    .slice(0, 2);

  if (leeches.length === 0 && orphanConfusions.length === 0 && shelved.length === 0) return null;

  const startRehab = async (item: LeechItem) => {
    const pair: [string, string] | null = item.topPair ? [item.topPair.a, item.topPair.b] : null;
    if (item.kind === "family" || item.kind === "concept") {
      try {
        const res = await action.mutateAsync({
          params: { cardId: item.cardId },
          body: { action: "start-rehab" },
        });
        if (onStartRehab) {
          onStartRehab(item.cardId, pair, res.drillSession);
          return;
        }
        await navigate({
          to: "/practice/$familyId",
          params: { familyId: item.cardId },
          search: {
            rehab: true,
            ...(pair ? { a: pair[0], b: pair[1] } : {}),
            ...(res.drillSession?.id ? { drillId: res.drillSession.id } : {}),
          },
        });
      } catch {
        toast.info("Could not open the focused contrast right now.");
      }
    }
  };

  const stepDown = async (cardId: string) => {
    try {
      await action.mutateAsync({ params: { cardId }, body: { action: "step-down-level" } });
      toast.info("Moved down one level for a calmer reset.");
    } catch {
      toast.info("Could not change the level right now.");
    }
  };

  const shelve = async (cardId: string) => {
    try {
      await action.mutateAsync({ params: { cardId }, body: { action: "shelve" } });
      toast.info("Set aside for now. You can bring it back from Practice.");
    } catch {
      toast.info("Could not pause this card right now.");
    }
  };

  const resume = async (cardId: string) => {
    try {
      await action.mutateAsync({ params: { cardId }, body: { action: "resume" } });
      toast.info("Brought back to your regular review queue.");
    } catch {
      toast.info("Could not bring this card back right now.");
    }
  };

  const askTutor = (cardId: string, title: string, pair: [string, string] | null, count?: number) => {
    if (pair) {
      askConfusionWhy({ familyId: cardId, title, a: pair[0], b: pair[1], ...(count ? { count } : {}) });
      return;
    }
    askChat(`This topic (${title}) has felt sticky lately. What should I listen for first?`, {
      thread: { subjectKind: "general", subjectId: `practice:${cardId}` },
      title,
      tutorOpen: true,
    });
  };

  const openCount = leeches.length + orphanConfusions.length;

  return (
    <Card
      className={clsx("flex flex-col gap-3 border-accent/25 bg-surface", compact ? "p-4" : "p-5", className)}
      data-testid="leech-strip"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 className={compact ? "text-base font-semibold" : "text-h3"}>Needs a closer look</h2>
          <p className="text-sm text-text-2">
            {openCount > 0
              ? "This one has been sticky — try a 90-second focused contrast."
              : "Items you set aside are ready whenever you want them back."}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {openCount > 0 && <Chip tone="amber">{openCount} open</Chip>}
          {shelved.length > 0 && (
            <button
              type="button"
              className="text-xs text-text-2 underline underline-offset-2 hover:text-text"
              onClick={() => setShowShelved((v) => !v)}
              data-testid="leech-shelved-toggle"
            >
              Set aside ({shelved.length})
            </button>
          )}
        </div>
      </div>

      {openCount > 0 && (
        <div className="flex flex-col gap-2.5">
          {leeches.map((item) => {
            const pair: [string, string] | null = item.topPair ? [item.topPair.a, item.topPair.b] : null;
            return (
              <div
                key={item.cardId}
                className="flex flex-wrap items-center justify-between gap-3 rounded-control border border-border bg-surface-2 px-3 py-2.5"
                data-testid={`leech-item-${item.cardId}`}
              >
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-text">
                    {item.title}
                    {item.level ? (
                      <span className="ml-2 text-xs font-normal text-text-3">Level {item.level}</span>
                    ) : null}
                  </p>
                  {pair && (
                    <p className="text-sm text-text-2">
                      Often mixed up:{" "}
                      <span className="font-medium text-text">{labelCat(item.cardId, pair[0], pair)}</span> vs{" "}
                      <span className="font-medium text-text">{labelCat(item.cardId, pair[1], pair)}</span>
                      {item.topPair?.count ? ` · ${item.topPair.count}×` : ""}
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {(item.kind === "family" || item.kind === "concept") && (
                    <Button
                      size="sm"
                      variant="primary"
                      disabled={action.isPending}
                      onClick={() => void startRehab(item)}
                      data-testid="leech-start-rehab"
                    >
                      Start 90s contrast
                    </Button>
                  )}
                  {(item.kind === "family" || item.kind === "concept") && (item.level ?? 1) > 1 && (
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={action.isPending}
                      onClick={() => void stepDown(item.cardId)}
                      data-testid="leech-step-down"
                    >
                      Step down one level
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => askTutor(item.cardId, item.title, pair, item.topPair?.count)}
                    data-testid="leech-ask-tutor"
                  >
                    Ask Tutor why
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={action.isPending}
                    onClick={() => void shelve(item.cardId)}
                    data-testid="leech-shelve"
                  >
                    Set aside for now
                  </Button>
                </div>
              </div>
            );
          })}
          {orphanConfusions.map((c) => {
            const pair: [string, string] = [c.a, c.b];
            const title = c.familyTitle ?? familyMap.get(c.familyId)?.title ?? c.familyId;
            return (
              <div
                key={`${c.familyId}|${c.a}|${c.b}`}
                className="flex flex-wrap items-center justify-between gap-3 rounded-control border border-border bg-surface-2 px-3 py-2.5"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-text">
                    {labelCat(c.familyId, c.a, pair)} vs {labelCat(c.familyId, c.b, pair)}{" "}
                    <span className="font-normal text-text-3">
                      · {title} · {c.count}× in the last 30 days
                    </span>
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() =>
                      void navigate({
                        to: "/practice/$familyId",
                        params: { familyId: c.familyId },
                        search: { rehab: true, a: c.a, b: c.b },
                      })
                    }
                  >
                    Start 90s contrast
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => askTutor(c.familyId, title, pair, c.count)}
                  >
                    Ask Tutor why
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {showShelved && shelved.length > 0 && (
        <div className="flex flex-col gap-2 border-t border-border pt-3" data-testid="leech-shelved-list">
          {shelved.map((item) => (
            <div
              key={item.cardId}
              className="flex flex-wrap items-center justify-between gap-3 rounded-control border border-border bg-surface-2/60 px-3 py-2"
              data-testid={`leech-shelved-${item.cardId}`}
            >
              <span className="text-sm text-text-2">{item.title}</span>
              <Button
                size="sm"
                variant="secondary"
                disabled={action.isPending}
                onClick={() => void resume(item.cardId)}
                data-testid="leech-resume"
              >
                Bring back
              </Button>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}
