import { Link } from "@tanstack/react-router";
import { ArrowRight, Clock3, Headphones } from "lucide-react";
import type { ReactNode } from "react";
import oak from "../../goals/art/oak.webp";
import { GoalGlance, useGoals } from "../../goals/GoalGlance.tsx";
import { RecordShelf } from "../../goals/RecordShelf.tsx";
import type { TodayView } from "../today-model.ts";

export function FirstRun({ view, action }: { view: TodayView; action: ReactNode }) {
  const pin = useGoals().data?.items.find((g) => g.pinned);
  const returning = view.primary?.label === "Continue";
  return (
    <div className="@container">
      <section
        className="grid overflow-hidden rounded-sheet border border-border bg-surface @[46rem]:grid-cols-[.96fr_1.04fr]"
        data-testid="today-card"
        data-state="first-run"
      >
        <div className="flex flex-col items-start justify-center gap-5 p-6 @[46rem]:p-9 @[64rem]:p-11">
          <p className="flex items-center gap-2 text-sm font-medium text-accent">
            <Headphones className="size-4" aria-hidden />{" "}
            {returning ? "Setup in progress" : "First session · Hello, Loop"}
          </p>
          <h1 className="text-[clamp(2rem,4.4cqw,3.125rem)] leading-[1.05] tracking-tight">{view.heading}</h1>
          <p className="max-w-[40ch] text-base leading-relaxed text-text-2">
            {returning
              ? view.lead
              : "Learn music theory by writing music in Strudel. Listen as each player joins the band, then change one note and hear what it does."}
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-4">
            {action}
            <span className="flex items-center gap-1.5 text-sm text-text-2">
              <Clock3 className="size-4" aria-hidden />
              {returning ? "Progress saved" : "About 10 min"}
            </span>
          </div>
        </div>
        <img src={oak} alt="" className="h-full max-h-52 w-full object-cover @[46rem]:max-h-none" />
      </section>
      <GoalGlance onlyPinned />
      <div className="mt-8">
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
