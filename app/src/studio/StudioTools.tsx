import type { ToolEntry } from "@oak/content-kit";
import { useEffect, useId, useState } from "react";
import { useCommandSource } from "../lib/commands.ts";
import { SegmentedControl } from "../ui/kit/Controls.tsx";
import { STUDIO_VIEW_KEY } from "./studio-tools.ts";

const viewEvent = "oak:studio-tools";
function readAll() {
  try {
    return localStorage.getItem(STUDIO_VIEW_KEY) === "all";
  } catch {
    return false;
  }
}

/** A local workspace preference only. The course and the earned toolbox do not change. */
export function useStudioTools() {
  const [all, setAll] = useState(readAll);
  useEffect(() => {
    const update = (e: Event) => setAll((e as CustomEvent<boolean>).detail);
    const fromTab = (e: StorageEvent) => {
      if (!e.key || e.key === STUDIO_VIEW_KEY) setAll(readAll());
    };
    window.addEventListener(viewEvent, update);
    window.addEventListener("storage", fromTab);
    return () => {
      window.removeEventListener(viewEvent, update);
      window.removeEventListener("storage", fromTab);
    };
  }, []);
  return {
    all,
    choose: (show: boolean) => {
      setAll(show);
      try {
        if (show) localStorage.setItem(STUDIO_VIEW_KEY, "all");
        else localStorage.removeItem(STUDIO_VIEW_KEY);
      } catch {
        /* Still switch this workspace when storage is disabled. */
      }
      window.dispatchEvent(new CustomEvent(viewEvent, { detail: show }));
    },
  };
}

export function visibleTools(
  all: boolean,
  earned: ReadonlySet<string>,
  toolbox: readonly Pick<ToolEntry, "id">[],
): ReadonlySet<string> {
  return all ? new Set([...earned, ...toolbox.map((t) => t.id)]) : earned;
}

export function StudioTools({ all, choose }: ReturnType<typeof useStudioTools>) {
  // The dialog also renders this control over the sketchbook. Closing it must
  // leave the sketchbook's palette command registered.
  const source = useId();
  useCommandSource(`studio-tools-${source}`, [
    {
      id: "act:studio-tools",
      group: "Actions",
      title: all ? "Studio tools · Follow course" : "Show all Studio tools",
      hint: all ? "Return to the course view" : "Analysis, arrangement, Jam and recording",
      keywords: [
        "studio",
        "performance",
        "analysis",
        "record",
        "play",
        "advanced",
        "all tools",
        "panels",
        "jam",
        "follow course",
      ],
      run: () => choose(!all),
    },
  ]);
  return (
    <div title="Follow the course as you learn, or see every Studio tool now." data-testid="studio-tools">
      <SegmentedControl
        label="Studio tools"
        value={all ? "all" : "course"}
        options={[
          { value: "course", label: "Follow course" },
          { value: "all", label: "All tools" },
        ]}
        onChange={(v) => choose(v === "all")}
      />
    </div>
  );
}
