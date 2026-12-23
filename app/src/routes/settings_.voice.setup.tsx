// /settings/voice/setup: the mic and voice wizard (focus mode, ux §4.7; contracts §8.6), the same screens as
// onboarding. `?part=range` (or headphones, mic, latency, first-sing, noise, bleed) runs one of them only:
// Settings › Voice links here to re-run the range or the timing; the `sing.bleed` hint links to the bleed check.
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { z } from "zod";
import { usePageTitle } from "../lib/nav.ts";
import { useProfile } from "../lib/queries.ts";
import { buttonClass } from "../ui/kit/Button.tsx";
import { Page, type RailStep } from "../ui/kit/basics.tsx";
import { Callout } from "../ui/kit/Controls.tsx";
import { ErrorState, LoadingState, QueryView } from "../ui/kit/QueryState.tsx";
import { useFocusHeaderContent } from "../ui/shell/focus-header.ts";
import { renderPart } from "../voice/index.tsx";
import { clearRecheck } from "../voice/recheck.ts";
import { isNotBuilt, quietViewOf } from "../voice/state.ts";
import { useVoiceSync } from "../voice/sync.ts";
import { quietBlocksCheck, SETUP_ROUTE_PARTS, WIZARD, type WizardPart, wizardNext } from "../voice/wizard.ts";

const searchSchema = z.object({
  part: z.enum(SETUP_ROUTE_PARTS).optional().catch(undefined),
  at: z
    .enum([...SETUP_ROUTE_PARTS, "done"])
    .optional()
    .catch(undefined),
});

export const Route = createFileRoute("/settings_/voice/setup")({
  validateSearch: (s) => searchSchema.parse(s),
  component: VoiceSetup,
});

const LABEL: Record<WizardPart, string> = {
  headphones: "Headphones",
  mic: "Microphone",
  range: "Your voice",
  latency: "Timing",
  match: "Match three notes",
  "first-sing": "Your first note",
  noise: "Quiet check",
  bleed: "Speaker check",
};

function VoiceSetup() {
  const { part, at } = Route.useSearch();
  const navigate = useNavigate();
  const profile = useProfile();
  const voice = useVoiceSync();
  const parts: readonly WizardPart[] = part ? [part] : WIZARD;
  const current: WizardPart | "done" = at ?? parts[0] ?? "done";
  usePageTitle(part ? `Re-run · ${LABEL[part]}` : "Set up mic and voice");
  const rail: RailStep[] = parts.map((p) => ({
    id: p,
    label: LABEL[p],
    state:
      current === "done" || parts.indexOf(p) < parts.indexOf(current as WizardPart)
        ? "done"
        : p === current
          ? "current"
          : "todo",
  }));
  useFocusHeaderContent(part ? LABEL[part] : "Mic and voice", rail);

  const go = (next: WizardPart | "done") =>
    void navigate({ to: "/settings/voice/setup", search: { ...(part ? { part } : {}), at: next } });

  return (
    <Page width="narrow">
      <QueryView query={profile}>
        {(p) => {
          if (current === "done")
            return (
              <section className="flex flex-col gap-4 py-6" data-testid="setup-done">
                <h1 className="text-h1 outline-none" tabIndex={-1}>
                  All set
                </h1>
                <Callout tone="success" title="Your results are saved.">
                  Settings › Voice shows them; re-run any part whenever you change headphones or rooms.
                </Callout>
                <div>
                  <Link to="/settings/voice" className={buttonClass("primary")} autoFocus>
                    Back to Settings › Voice
                  </Link>
                </div>
              </section>
            );
          if (current !== "headphones") {
            if (voice.isPending) return <LoadingState label="Checking Quiet mode" />;
            if (voice.isError && !isNotBuilt(voice.error))
              return <ErrorState error={voice.error} onRetry={() => void voice.refetch()} />;
          }
          const quiet = quietViewOf(voice.data ?? null, p);
          // A direct link and an in-progress check must follow today's choice,
          // including a change from another tab. Unmounting stops the take.
          if (quiet.quiet && quietBlocksCheck(current))
            return (
              <section className="flex flex-col items-start gap-4 py-6">
                <h1 className="text-h1">{LABEL[current]}</h1>
                <Callout tone="info" title="Quiet mode is on">
                  This check needs a microphone. {quiet.line}
                </Callout>
                <Link to="/settings/voice" className={buttonClass("primary")} autoFocus>
                  Back to Settings › Voice
                </Link>
              </section>
            );
          const next = wizardNext(parts, current, quiet.quiet);
          const at = parts.indexOf(current);
          const prev = at > 0 ? (parts[at - 1] as WizardPart) : null;
          return renderPart(p, {
            back: prev ? { label: LABEL[prev], onBack: () => go(prev) } : null,
            part: current,
            context: "settings",
            onDone: () => {
              // A fresh quiet check answers the "re-run the quiet check" suggestion.
              if (current === "noise" || current === "mic" || current === "bleed") clearRecheck();
              go(next);
            },
            onSkip: () => go(next),
            onQuiet: () => go("done"),
          });
        }}
      </QueryView>
    </Page>
  );
}
