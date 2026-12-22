import { Link } from "@tanstack/react-router";
import { ArrowRight, CircleCheck, Clock3, Headphones } from "lucide-react";
import type { ReactNode } from "react";
import oak from "../../goals/art/oak.webp";
import { GoalGlance, useGoals } from "../../goals/GoalGlance.tsx";
import { RecordShelf } from "../../goals/RecordShelf.tsx";
import firstTurn from "../../ui/prints/first-turn.webp";
import type { TodayView } from "../today-model.ts";

export function FirstRun({ view, action }: { view: TodayView; action: ReactNode }) {
  const pin = useGoals().data?.items.find((g) => g.pinned);
  const returning = view.primary?.label === "Continue";
  const DetailIcon = returning ? CircleCheck : Clock3;
  return (
    <div className="@container">
      <section
        className="grid overflow-hidden rounded-sheet border border-border bg-surface @[46rem]:grid-cols-[.96fr_1.04fr]"
        data-testid="today-card"
        data-state="first-run"
      >
        <div className="flex flex-col items-start justify-center gap-4 p-6 @[46rem]:px-9 @[64rem]:px-11">
          <p className="flex items-center gap-2 text-sm font-medium text-accent">
            <Headphones className="size-4" aria-hidden /> First session · Hello, Loop
          </p>
          <h1 className="text-[clamp(2rem,4.4cqw,3.125rem)] leading-[1.05] tracking-tight">{view.heading}</h1>
          <p className="max-w-[40ch] text-base leading-relaxed text-text-2">{view.lead}</p>
          <div className="mt-1 flex flex-wrap items-center gap-4">
            {action}
            <span className="flex items-center gap-1.5 text-sm text-text-2">
              <DetailIcon className="size-4" aria-hidden />
              {returning ? "Progress saved" : "About 10 min"}
            </span>
          </div>
        </div>
        <div className="relative aspect-[1.5] @[46rem]:aspect-auto @[46rem]:min-h-[clamp(32cqw,42vh,34.67cqw)]">
          <img
            src={returning ? firstTurn : oak}
            alt=""
            className="absolute inset-0 size-full object-cover object-[50%_14%]"
          />
        </div>
      </section>
      <GoalGlance onlyPinned />
      <div className="mt-6">
        <RecordShelf exclude={[pin?.source ?? null]} />
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm">
        <span className="text-text-2">Pick a track in Goals to open its code in Studio.</span>
        <Link to="/goals" className="inline-flex items-center gap-1.5 py-2 font-medium hover:underline">
          Explore Goals <ArrowRight className="size-4" aria-hidden />
        </Link>
      </div>
    </div>
  );
}
