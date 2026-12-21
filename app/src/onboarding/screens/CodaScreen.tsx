// `onb.coda` (ux §8, ux §1.5 Coda-lite): what the learner did and set up, Sketch 001, the Toolbox ceremony for
// what U00 unlocked, and what comes next. "Done for today" finishes onboarding and lands on Today.
import type { OnboardingState, Profile } from "@oak/api";
import { Check, Circle } from "lucide-react";
import { toolLabel } from "../../lib/tool-label.ts";
import { styleName } from "../../song/surfaces-model.ts";
import { Button } from "../../ui/kit/Button.tsx";
import { Card } from "../../ui/kit/basics.tsx";
import { noiseVerdict, rangeWords } from "../../voice/logic.ts";
import { PartActions, type PartBack } from "../../voice/parts/common.tsx";
import { STEP_META } from "../flow.ts";
import { ONBOARDING_UNLOCKS } from "../services.ts";

interface Row {
  label: string;
  value: string;
  done: boolean;
}

/** The summary rows (pure; tested): what was done, what was set up, what waits in Settings. */
export function codaRows(
  st: OnboardingState,
  p: Profile,
  tutorReady: boolean,
  quiet: boolean = p.quiet || p.inputKind === "none",
): Row[] {
  const later = "Set up later in Settings";
  const skipped = (s: Parameters<typeof st.skipped.includes>[0]) => st.skipped.includes(s);
  const rows: Row[] = [
    {
      label: "Your loop",
      value: st.firstEdit === null ? "Heard it build up" : `You changed the last note to ${st.firstEdit}`,
      done: true,
    },
    {
      label: "Style",
      value: `${styleName(p.flavour)} · ${p.targetMinutes} minutes a day · ${p.weeklyGoal} days a week`,
      done: true,
    },
    { label: STEP_META.tutor.label, value: tutorReady ? "Connected" : later, done: tutorReady },
    {
      label: STEP_META.headphones.label,
      value: skipped("headphones")
        ? later
        : p.outputKind === "bluetooth"
          ? "Bluetooth · Oak adjusts for the delay"
          : p.outputKind === "speakers"
            ? "Speakers"
            : "Wired headphones",
      done: !skipped("headphones"),
    },
    {
      label: STEP_META.mic.label,
      value: quiet
        ? "Set up later in Settings › Voice. Quiet mode: singing steps become listening steps"
        : p.noiseFloorDb === null
          ? "On"
          : noiseVerdict(p.noiseFloorDb).ok
            ? "On · your room is quiet enough"
            : "On · your room is a little noisy",
      done: !quiet,
    },
    {
      label: STEP_META.range.label,
      value:
        p.comfortLowMidi !== null &&
        p.comfortHighMidi !== null &&
        p.vocalLowMidi !== null &&
        p.vocalHighMidi !== null &&
        !skipped("range")
          ? rangeWords({
              lowMidi: p.vocalLowMidi,
              highMidi: p.vocalHighMidi,
              comfortLowMidi: p.comfortLowMidi,
              comfortHighMidi: p.comfortHighMidi,
            })
              .title.replace(/^Your comfortable range is /, "Comfortable: ")
              .replace(/\.$/, "")
          : later,
      done: !skipped("range") && p.comfortLowMidi !== null,
    },
    {
      label: STEP_META.latency.label,
      value:
        p.tapLatencyMs !== null && !skipped("latency") ? "Oak adjusts for the delay in your taps" : later,
      done: !skipped("latency") && p.tapLatencyMs !== null,
    },
    {
      label: STEP_META["first-sing"].label,
      value: st.completed.includes("first-sing")
        ? quiet
          ? "Heard: that note is home"
          : "Sung: that note is home"
        : later,
      done: st.completed.includes("first-sing"),
    },
  ];
  return rows;
}

export function CodaScreen({
  state,
  profile,
  quiet,
  tutorReady,
  finishing,
  onFinish,
  back,
}: {
  back?: PartBack | null;
  state: OnboardingState;
  profile: Profile;
  quiet?: boolean;
  tutorReady: boolean;
  finishing: boolean;
  onFinish(sketchId?: string): void;
}) {
  const isQuiet = quiet ?? (profile.quiet || profile.inputKind === "none");
  const rows = codaRows(state, profile, tutorReady, isQuiet);
  return (
    <section className="flex flex-col gap-6" data-testid="screen-coda" aria-labelledby="coda-title">
      <header className="flex flex-col gap-1.5">
        <div className="flex flex-col gap-1.5">
          <h1 id="coda-title" className="text-h1 outline-none" tabIndex={-1}>
            Done for today
          </h1>
          <p className="max-w-[60ch] font-medium text-text" data-testid="step-instruction">
            {state.sketchId ? "Your first sketch is saved." : "You’ve finished your first session."}
          </p>
          <p className="max-w-[60ch] text-text-2">
            Can you hear the last piano note in your head? What comes next?
          </p>
        </div>
      </header>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Card className="p-4">
          <h2 className="text-h3">Today</h2>
          <ul className="mt-2 flex flex-col" data-testid="coda-rows">
            {rows.map((r) => (
              <li
                key={r.label}
                className="flex items-start gap-3 border-b border-border py-2 last:border-b-0"
              >
                {r.done ? (
                  <Check aria-label="done" className="mt-0.5 size-4 shrink-0 text-accent" />
                ) : (
                  <Circle aria-label="later" className="mt-0.5 size-4 shrink-0 text-text-3" />
                )}
                <span className="w-36 shrink-0 text-sm text-text-2">{r.label}</span>
                <span className="min-w-0 text-sm">{r.value}</span>
              </li>
            ))}
          </ul>
          {state.sketchId && (
            <p className="mt-3 text-sm">
              <button
                type="button"
                disabled={finishing}
                onClick={() => onFinish(state.sketchId ?? undefined)}
                className="text-link underline"
              >
                Finish and open Sketch 001 in Studio
              </button>
            </p>
          )}
        </Card>

        <Card className="p-4" data-testid="coda-toolbox">
          <h2 className="text-h3">New in your toolbox</h2>
          <ul className="mt-2 flex flex-col gap-1.5 text-sm">
            {ONBOARDING_UNLOCKS.map((t) => (
              <li key={t.id} className="flex flex-col">
                <span className={toolLabel(t).mono ? "font-mono text-[0.95em]" : "font-medium"}>
                  {toolLabel(t).text}
                </span>
                <span className="text-text-3">{t.concept}</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <div className="flex flex-col gap-3 rounded-card border border-border bg-lane-in p-4">
        <p>
          {/* The next lesson in the default order is U00.L02 (contracts §2.5), as Today says too. */}
          <span className="font-medium">Next time · Find the Home Note</span>{" "}
          <span className="text-text-2">
            {isQuiet
              ? "Listen for the note that sounds like home, then make the tune end on it."
              : "Sing the note that sounds like home, then make the tune end on it."}
          </span>
        </p>
      </div>
      <PartActions
        context="onboarding"
        back={back}
        resultKey={null}
        onRetry={null}
        onContinue={null}
        testId="coda-actions"
        action={
          <Button
            variant="primary"
            onClick={() => onFinish()}
            loading={finishing}
            data-testid="coda-done"
            autoFocus
          >
            Done for today
          </Button>
        }
      />
    </section>
  );
}
