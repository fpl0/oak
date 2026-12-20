// `onb.tutor` (ux §8, contracts §2.3 U00.L01, §10.A): meet the tutor. Oak looks for a Claude login (or a key the
// server already has) through `/api/tutor/status`, says exactly what a question sends, and offers one first
// question about the learner's edit (as often as they like). Skippable ("Set up later"); an API key is asked for
// only if the learner opens the advanced option. Nothing streams from here: the docked panel runs the ask, and the
// conversation stays there for the rest of onboarding (the flow clears it when onboarding ends).
import type { TutorStatus } from "@oak/api";
import { ArrowRight, MessageCircle, RefreshCw } from "lucide-react";
import { useEffect, useState } from "react";
import { useAnthropicKeySet, useTutorStatus } from "../../lib/queries.ts";
import { BackendField, useInvalidateTutor, useRecheckTutor } from "../../tutor/BackendField.tsx";
import { setSubject } from "../../tutor/context.ts";
import { prepareQuestion } from "../../tutor/drafts.ts";
import { PROVIDERS } from "../../tutor/providers.ts";
import { Button } from "../../ui/kit/Button.tsx";
import { Chip, Skeleton } from "../../ui/kit/basics.tsx";
import { Callout } from "../../ui/kit/Controls.tsx";
import { toast } from "../../ui/kit/Toast.tsx";
import { PartActions, type PartBack, SKIP_LABEL } from "../../voice/parts/common.tsx";
import { STARTER_VALUE } from "../loop.ts";
import { ONBOARDING_THREAD } from "../thread.ts";

export function firstQuestion(firstEdit: number | null): string {
  return firstEdit === null || firstEdit === STARTER_VALUE
    ? "What can I listen for when the piano comes in?"
    : `I changed the last piano note from ${STARTER_VALUE} to ${firstEdit}. What can I listen for as the loop repeats?`;
}

function via(s: TutorStatus): string {
  if (s.active === "claude-cli") return "through your Claude login";
  if (s.active === "anthropic-api") return "with the API key on this computer";
  return s.active ? `through ${PROVIDERS[s.active].label}` : "";
}

function KeyOption() {
  const [key, setKey] = useState("");
  const set = useAnthropicKeySet();
  const invalidate = useInvalidateTutor();
  return (
    <details className="rounded-card border border-border bg-surface p-3" data-testid="tutor-advanced">
      <summary className="cursor-pointer font-medium">Use an Anthropic API key instead (advanced)</summary>
      <form
        className="mt-3 flex flex-col gap-2"
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            const r = await set.mutateAsync({ body: { key: key.trim() } });
            setKey("");
            await invalidate();
            if (r.status === "ready") toast.success("Key saved", "The tutor is ready.");
            else toast.error("Key saved, but not usable", "Anthropic refused it or could not be reached.");
          } catch (err) {
            toast.error("The key was not saved", err instanceof Error ? err.message : undefined);
          }
        }}
      >
        <label htmlFor="onb-api-key" className="text-sm text-text-2">
          Paste a key from console.anthropic.com. It is stored on this computer only, with owner-only
          permissions, and never comes back to this page. Usage is billed to that key.
        </label>
        <div className="flex flex-wrap gap-2">
          <input
            id="onb-api-key"
            type="password"
            autoComplete="off"
            spellCheck={false}
            value={key}
            onChange={(e) => setKey(e.target.value)}
            className="h-8 w-80 max-w-full rounded-control border border-border bg-surface px-2 font-mono text-sm"
          />
          <Button type="submit" disabled={key.trim().length < 20} loading={set.isPending}>
            Save key
          </Button>
        </div>
      </form>
    </details>
  );
}

export function TutorScreen({
  firstEdit,
  code,
  onDone,
  onSkip,
  back,
}: {
  firstEdit: number | null;
  code: string;
  onDone(): void;
  onSkip(): void;
  back?: PartBack | null;
}) {
  const { checking, recheck } = useRecheckTutor();
  const status = useTutorStatus();
  const [asked, setAsked] = useState(0);

  // The tutor sees the onboarding loop as it is now (with the learner's number). The subject stays after this
  // screen, so the conversation stays in the panel; the flow clears it when onboarding ends.
  useEffect(() => {
    setSubject({ thread: ONBOARDING_THREAD, title: "Hello, Loop", tutorOpen: true, code });
  }, [code]);

  const s = status.data;
  const ready = s?.tutor === "ready" && s.active !== null;
  const off = s?.setting === "off";

  return (
    <section className="flex flex-col gap-5" data-testid="screen-tutor" aria-labelledby="tutor-title">
      <header className="flex flex-col gap-1.5">
        <h1 id="tutor-title" className="text-h1 outline-none" tabIndex={-1}>
          Your tutor
        </h1>
        <p className="max-w-[60ch] font-medium text-text" data-testid="step-instruction">
          Ask about the ending you just made, or continue without a tutor.
        </p>
        <p className="max-w-[60ch] text-text-2">
          The tutor can explain a line of code, suggest what to listen for or help you understand a check.
          Every lesson works without it.
        </p>
      </header>

      <div className="rounded-card border border-border bg-surface p-4" data-testid="tutor-sends">
        <BackendField />
        <h2 className="mt-3 text-h3">What Oak shares with the tutor</h2>
        <ul className="mt-2 flex list-disc flex-col gap-1 pl-5 text-sm text-text-2">
          <li>Your current step, your code and any feedback from Oak.</li>
          <li>Your progress and recent notes.</li>
        </ul>
        <p className="mt-2 text-sm text-text-2">Oak never sends your voice or audio files to the tutor.</p>
      </div>

      {status.isPending ? (
        <div className="flex flex-col gap-2" role="status" aria-label="Looking for your tutor">
          <Skeleton className="h-5 w-64" />
          <Skeleton className="h-16 w-full" />
        </div>
      ) : status.isError ? (
        <Callout
          tone="attention"
          title="Oak couldn't ask the server about the tutor"
          actions={
            <Button
              size="sm"
              onClick={() => void status.refetch()}
              icon={<RefreshCw aria-hidden className="size-4" />}
            >
              Check again
            </Button>
          }
        >
          {status.error.message}
        </Callout>
      ) : ready && s ? (
        <div className="flex flex-col gap-3" data-testid="tutor-ready">
          <Callout tone="success" title={`Your tutor is connected ${via(s)}.`}>
            {s.active && PROVIDERS[s.active].billing}.
          </Callout>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              onClick={() => {
                if (prepareQuestion(firstQuestion(firstEdit))) setAsked((n) => n + 1);
              }}
              icon={<MessageCircle aria-hidden className="size-4" />}
              data-testid="tutor-ask"
            >
              Draft a question
            </Button>
            <Chip>"{firstQuestion(firstEdit)}"</Chip>
          </div>
          {asked > 0 && (
            <p className="text-sm text-text-2" aria-live="polite" data-testid="tutor-asked">
              Edit the question in the tutor panel. Check what’s included, then press Send when you’re ready.
            </p>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-3" data-testid="tutor-off">
          <Callout
            tone="info"
            title={off ? "The tutor is switched off" : "Connect your tutor (optional)"}
            actions={
              <Button
                size="sm"
                onClick={recheck}
                loading={checking || status.isFetching}
                icon={<RefreshCw aria-hidden className="size-4" />}
                data-testid="tutor-check"
              >
                Check again
              </Button>
            }
          >
            {off
              ? "Choose a tutor provider above to turn it on."
              : s?.guidance || "Choose a provider above, sign in and check again."}
          </Callout>
          {(s?.setting === "anthropic-api" || s?.setting === "auto") && <KeyOption />}
        </div>
      )}

      <PartActions
        context="onboarding"
        back={back}
        resultKey={null}
        onRetry={null}
        onContinue={null}
        testId="tutor-actions"
        action={
          ready ? (
            <Button
              variant="primary"
              onClick={onDone}
              icon={<ArrowRight aria-hidden className="size-4" />}
              data-testid="tutor-continue"
              autoFocus
            >
              Continue
            </Button>
          ) : (
            // Without a tutor the way on is to set it up later (Settings › Tutor); Oak works fully without it.
            <Button variant="primary" onClick={onSkip} data-testid="part-skip">
              {SKIP_LABEL}
            </Button>
          )
        }
      />
    </section>
  );
}
