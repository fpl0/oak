// Handles Coda links and bookmarks, including those for features that have
// their own screen. Validate the unlock before creating a sketch or routing.
import { useNavigate } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import { useContent } from "../lib/content.ts";
import { errorWords } from "../lib/error-words.ts";
import { useSketches } from "../lib/queries.ts";
import { shownToolLabel as toolLabel } from "../toolbox/label.ts";
import { featureDestination, startFromTool } from "../toolbox/material.ts";
import { Page } from "../ui/kit/basics.tsx";
import { LoadingState } from "../ui/kit/QueryState.tsx";
import { toast } from "../ui/kit/Toast.tsx";
import { useUnlockedSet } from "./queries.ts";
import { starterSong } from "./templates.ts";
import { useStartSketch } from "./use-start-sketch.ts";

export function TryTool({ toolId, onHandled }: { toolId: string; onHandled(): void }) {
  const navigate = useNavigate();
  const content = useContent();
  const create = useStartSketch();
  const sketches = useSketches();
  const { unlocked, ready, error } = useUnlockedSet();
  const started = useRef(false);
  const live = useRef(false);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);
  useEffect(() => {
    if (started.current) return;
    if (content.error || error) {
      started.current = true;
      toast.error("Couldn't check your toolbox", errorWords(content.error ?? error));
      onHandled();
      return;
    }
    if (!content.data || !ready || (starterSong(toolId) && sketches.isPending)) return;
    started.current = true;
    const tool = content.data.toolbox.find((t) => t.id === toolId);
    if (!tool || !unlocked.has(tool.id)) {
      toast.info(tool ? `${toolLabel(tool).text} isn't unlocked yet` : "That tool isn't in the toolbox");
      onHandled();
      return;
    }
    const open = async () => {
      const destination = featureDestination(tool.id);
      if (destination) return navigate({ ...destination.link, replace: true });
      const saved = await create.mutateAsync(startFromTool(tool, sketches.data?.items ?? [], null));
      if (live.current)
        return navigate({ to: "/studio/$sketchId", params: { sketchId: saved.sketch.id }, replace: true });
    };
    void open().catch((e: unknown) => {
      if (!live.current) return;
      toast.error("Couldn't open this tool", errorWords(e));
      onHandled();
    });
  }, [
    content.data,
    content.error,
    error,
    ready,
    unlocked,
    toolId,
    sketches.isPending,
    sketches.data,
    create,
    navigate,
    onHandled,
  ]);
  return (
    <Page>
      <LoadingState rows={3} label="Opening your tool" />
    </Page>
  );
}
