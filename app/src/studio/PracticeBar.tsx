import type { MeterId } from "@oak/content-kit";
import { createContext, useContext } from "react";
import { Button } from "../ui/kit/Button.tsx";
import { practiceNotes } from "./two-bars.ts";

export interface PracticeTarget {
  title: string;
  meter: MeterId;
  append(line: string): boolean;
}

// Only the drawer opened from an eligible Studio sketch provides a target.
export const PracticeBarContext = createContext<(PracticeTarget & { close(): void }) | null>(null);

export function PracticeBar({
  line,
  meter,
  reply,
  stop,
}: {
  line: string;
  meter: MeterId;
  reply: boolean;
  stop(): void;
}) {
  const target = useContext(PracticeBarContext);
  if (!target || target.meter !== meter) return null;
  const notes = practiceNotes(line, meter);
  if (!notes) return null;
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-control border border-border p-2">
      <Button
        size="sm"
        onClick={() => {
          if (!target.append(line)) return;
          stop();
          target.close();
        }}
      >
        {reply ? "Add my reply as bar 2" : "Add my line as bar 2"}
      </Button>
      <p className="min-w-[min(100%,14rem)] flex-1 break-words text-xs">
        Keep bar 1 and your instrument in <strong>{target.title}</strong>. Add <code>{notes}</code> and press
        Play to hear and save both bars.
      </p>
    </div>
  );
}
