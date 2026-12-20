// `onb.welcome` (ux §8; the onboarding frame, docs/design/retry.md §6.1): one sentence, one button. "Start sound" is the real user gesture that unlocks audio
// (the AudioContext may only start from one); it then warms the loop's sounds so the loop starts at once.
import { Headphones, Volume2 } from "lucide-react";
import { useState } from "react";
import { Button } from "../../ui/kit/Button.tsx";
import { Progress } from "../../ui/kit/basics.tsx";
import { Callout } from "../../ui/kit/Controls.tsx";
import firstListen from "../first-listen.webp";
import { ONBOARDING_LOOP } from "../loop.ts";
import { onboardingServices } from "../services.ts";

/** Oak's mark: growth rings. */
export function Rings({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      aria-hidden
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
    >
      <circle cx="32" cy="32" r="29" />
      <circle cx="31" cy="33" r="21" opacity="0.8" />
      <circle cx="30" cy="33" r="13" opacity="0.6" />
      <circle cx="30" cy="34" r="5" opacity="0.5" />
    </svg>
  );
}

export function WelcomeScreen({ onStarted }: { onStarted(): void }) {
  const [state, setState] = useState<"idle" | "waking" | "loading" | "error">("idle");
  const [progress, setProgress] = useState({ done: 0, total: 1 });
  const [error, setError] = useState<string | null>(null);

  const start = async () => {
    setError(null);
    setState("waking");
    try {
      const { oak } = await onboardingServices();
      if (!(await oak.unlock())) throw new Error("Oak couldn’t connect to your audio output");
      setState("loading");
      await oak.preload(oak.soundsIn(ONBOARDING_LOOP), (done, total) => setProgress({ done, total }));
      onStarted();
    } catch (e) {
      setState("error");
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <section
      aria-labelledby="welcome-title"
      data-testid="screen-welcome"
      className="@container overflow-hidden rounded-sheet border border-border bg-surface"
    >
      <img src={firstListen} alt="" className="block aspect-[3/1] w-full object-cover" />
      <div className="grid items-end gap-6 p-6 @[44rem]:grid-cols-[1fr_auto] @[44rem]:p-9">
        <header className="flex flex-col items-start gap-3">
          <div className="flex items-center gap-2 text-sm font-medium text-accent">
            <Rings className="size-6" />
            Welcome to Oak <span aria-hidden>·</span> About 10 min
          </div>
          <h1
            id="welcome-title"
            tabIndex={-1}
            className="text-[clamp(2rem,4.4cqw,3rem)] leading-[1.1] tracking-tight outline-none"
          >
            Learn music by making it.
          </h1>
          <p className="max-w-[53ch] text-base leading-relaxed text-text-2">
            Hear the band build a loop, one part at a time. Then change the last piano note in Strudel, a
            language for making music with code, and save your first sketch.
          </p>
          <p data-testid="step-instruction" className="flex items-center gap-2 text-sm font-medium">
            <Headphones className="size-4 shrink-0" aria-hidden />
            Headphones help. A microphone is optional.
          </p>
        </header>
        <div data-testid="welcome-actions">
          <Button
            variant="primary"
            size="lg"
            onClick={() => void start()}
            loading={state === "waking" || state === "loading"}
            icon={<Volume2 aria-hidden className="size-5" />}
            data-testid="start-sound"
            autoFocus
          >
            Start sound
          </Button>
        </div>
        {state === "loading" && (
          <div className="col-span-full w-full max-w-sm" aria-live="polite">
            <Progress
              value={progress.done}
              max={Math.max(1, progress.total)}
              label="Loading the loop's sounds"
            />
            <p className="mt-2 text-sm text-text-3">Loading the loop's sounds…</p>
          </div>
        )}
        {state === "error" && error && (
          <div className="col-span-full">
            <Callout tone="issue" title="Sound didn't start">
              {error}. Press Start sound to try again.
            </Callout>
          </div>
        )}
      </div>
    </section>
  );
}
