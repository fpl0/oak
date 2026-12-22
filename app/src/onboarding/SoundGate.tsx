// The workbench screens need the adapter and the grader host. After the welcome screen they already exist; after a
// reload mid-way they need one gesture first (browsers start audio only from one), so this asks for it calmly.
import { Volume2 } from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import { peekOak } from "../lib/oak.ts";
import { Button } from "../ui/kit/Button.tsx";
import { Callout } from "../ui/kit/Controls.tsx";
import firstTurn from "../ui/prints/first-turn.webp";
import { type WorkbenchServices, WorkbenchServicesProvider } from "../workbench/services.tsx";
import { STEP_META } from "./flow.ts";
import { onboardingServices } from "./services.ts";

type SoundStep = "loop" | "edit" | "react" | "sketch";
const resume: Record<SoundStep, string> = {
  loop: "Listen for the drums, bass and chords. The piano joins when the loop comes round again.",
  edit: "Change the last piano note and listen for it in bar 4.",
  react: "Your edit is saved. Compare your last piano note with the original, alone or with the band.",
  sketch: "Pick up your sketch where you left off. Play the tune, then try changing a few notes.",
};

export function SoundGate({ children, step }: { children: ReactNode; step: SoundStep }) {
  const [services, setServices] = useState<WorkbenchServices | null>(null);
  const [state, setState] = useState<"idle" | "loading" | "error">(peekOak() ? "loading" : "idle");
  const [error, setError] = useState<string | null>(null);

  const start = () => {
    setState("loading");
    setError(null);
    onboardingServices().then(
      (s) => setServices(s),
      (e: unknown) => {
        setState("error");
        setError(e instanceof Error ? e.message : String(e));
      },
    );
  };
  // The adapter exists already (the learner came from the welcome screen): no gesture needed.
  // Deliberately once, on mount
  useEffect(() => {
    if (peekOak()) start();
  }, []);

  if (services) return <WorkbenchServicesProvider value={services}>{children}</WorkbenchServicesProvider>;
  return (
    <div className="@container" data-testid="sound-gate">
      <div className="grid items-center overflow-hidden rounded-sheet border border-border bg-surface @[40rem]:grid-cols-[.9fr_1.1fr]">
        <img src={firstTurn} alt="" width={960} height={640} className="w-full" />
        <div className="flex flex-col items-start gap-3 p-6 @[50rem]:p-9">
          <p className="text-sm font-medium text-accent">Hello, Loop · Welcome back</p>
          <h1 className="text-h1">{STEP_META[step].label}</h1>
          <p className="max-w-[40ch] text-text-2">{resume[step]}</p>
          <Button
            variant="primary"
            size="lg"
            className="mt-2"
            onClick={start}
            loading={state === "loading"}
            icon={<Volume2 aria-hidden className="size-4" />}
            data-testid="gate-start"
            autoFocus
          >
            Start sound
          </Button>
          {state === "error" && error && (
            <Callout tone="issue" title="Sound didn't start">
              {error}
            </Callout>
          )}
        </div>
      </div>
    </div>
  );
}
