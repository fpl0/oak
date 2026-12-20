// `onb.prefs` (ux §8): the style of the backing band (all five styles with previews), the
// daily length (15 / 20 / 25 minutes) and the weekly goal (3–7 days, default 5). Saved to the profile.
import type { Profile } from "@oak/api";

import { clsx } from "clsx";
import { ArrowRight, Pause, Play } from "lucide-react";
import { useState } from "react";
import { useProfileUpdate } from "../../lib/queries.ts";
import { usePreview } from "../../lib/use-preview.ts";
import { SONG_STYLES } from "../../song/surfaces-model.ts";
import { Button } from "../../ui/kit/Button.tsx";
import { Callout, SegmentedControl, type SegmentOption, Stepper } from "../../ui/kit/Controls.tsx";
import { toast } from "../../ui/kit/Toast.tsx";
import { PartActions, type PartBack } from "../../voice/parts/common.tsx";
import type { PrefFlavour } from "../prefs.ts";
import { PREVIEW_BPM, previewCode, withInstalledBanks } from "../prefs.ts";

const MINUTES: readonly SegmentOption<"15" | "20" | "25">[] = [
  { value: "15", label: "15 min" },
  { value: "20", label: "20 min" },
  { value: "25", label: "25 min" },
];
export function PrefsScreen({
  profile,
  onDone,
  listenNow,
  back,
}: {
  profile: Profile;
  onDone(): void;
  listenNow: (() => void) | null;
  back?: PartBack | null;
}) {
  const [flavour, setFlavour] = useState<PrefFlavour>(profile.flavour);
  const [minutes, setMinutes] = useState<"15" | "20" | "25">(
    String(profile.targetMinutes) as "15" | "20" | "25",
  );
  const [weekly, setWeekly] = useState(profile.weeklyGoal);
  const { playing, loading, error, toggle, stop } = usePreview();
  const save = useProfileUpdate();
  const preview = (id: PrefFlavour) => {
    const code = previewCode(id);
    if (code)
      return toggle({
        id,
        name: SONG_STYLES.find((f) => f.id === id)?.name ?? "Style",
        bars: 4,
        bpm: PREVIEW_BPM,
        code: (sounds) => withInstalledBanks(code, sounds),
      });
  };

  const finish = async (quick = false) => {
    stop();
    try {
      await save.mutateAsync({
        body: {
          flavour,
          targetMinutes: Number(minutes) as Profile["targetMinutes"],
          weeklyGoal: weekly,
          ...(quick ? { quiet: true, inputKind: "none" as const } : {}),
        },
      });
      if (quick && listenNow) listenNow();
      else onDone();
    } catch (e) {
      toast.error("Your choices weren't saved", e instanceof Error ? e.message : undefined);
    }
  };

  return (
    <section className="flex flex-col gap-6" data-testid="screen-prefs" aria-labelledby="prefs-title">
      <header className="flex flex-col gap-1.5">
        <h1 id="prefs-title" className="text-h1 outline-none" tabIndex={-1}>
          Your sound and your week
        </h1>
        <p className="max-w-[60ch] font-medium text-text" data-testid="step-instruction">
          Preview four bars in five styles. Choose a band to play with, then plan your practice week.
        </p>
        <p className="max-w-[60ch] text-text-2">
          The style changes your backing band. You can change these choices later in Settings.
        </p>
      </header>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 font-medium">Style</legend>
        <div className="grid gap-1.5" role="radiogroup" aria-label="Style">
          {SONG_STYLES.map((f) => {
            const on = flavour === f.id;
            return (
              <div
                key={f.id}
                className={clsx(
                  "flex items-center justify-between gap-3 rounded-control border px-3 py-2",
                  on ? "border-accent bg-lane-in" : "border-border bg-surface",
                )}
              >
                {/* biome-ignore lint/a11y/useSemanticElements: a card-sized radio with its own preview button beside it. */}
                <button
                  type="button"
                  role="radio"
                  aria-checked={on}
                  tabIndex={on ? 0 : -1}
                  onKeyDown={(e) => {
                    const options = e.currentTarget
                      .closest('[role="radiogroup"]')
                      ?.querySelectorAll<HTMLButtonElement>('[role="radio"]');
                    if (!options) return;
                    const i = Array.from(options).indexOf(e.currentTarget);
                    const next = {
                      ArrowRight: i + 1,
                      ArrowDown: i + 1,
                      ArrowLeft: i - 1,
                      ArrowUp: i - 1,
                      Home: 0,
                      End: options.length - 1,
                    }[e.key];
                    if (next === undefined) return;
                    e.preventDefault();
                    const target = options[(next + options.length) % options.length];
                    target?.click();
                    target?.focus();
                  }}
                  onClick={() => setFlavour(f.id)}
                  data-testid={`flavour-${f.name.toLowerCase()}`}
                  className="grid min-w-0 flex-1 items-center gap-1 rounded-control text-left sm:grid-cols-[8rem_1fr]"
                >
                  <span className="flex items-center gap-2 font-medium">
                    <span
                      aria-hidden
                      className={clsx(
                        "inline-block size-3.5 rounded-full border-2",
                        on ? "border-accent bg-accent" : "border-text-3",
                      )}
                    />
                    {f.name}
                  </span>
                  <span className="text-sm text-text-2">{f.blurb}</span>
                </button>
                <Button
                  size="sm"
                  className="min-w-24"
                  onClick={() => void preview(f.id)}
                  icon={
                    playing === f.id ? (
                      <Pause aria-hidden className="size-4" />
                    ) : (
                      <Play aria-hidden className="size-4" />
                    )
                  }
                  aria-label={`${playing === f.id ? "Stop" : "Hear"} the ${f.name} style`}
                  data-testid={`preview-${f.name.toLowerCase()}`}
                >
                  {playing === f.id ? (loading ? "Cancel" : "Stop") : "Hear it"}
                </Button>
              </div>
            );
          })}
        </div>
        {error && (
          <Callout tone="issue" title="The preview didn't play">
            {error}
          </Callout>
        )}
      </fieldset>

      <div className="grid gap-6 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <span className="font-medium" id="minutes-label">
            Session length
          </span>
          <div>
            <SegmentedControl<"15" | "20" | "25">
              label="Session length"
              value={minutes}
              options={MINUTES}
              onChange={setMinutes}
            />
          </div>
          <p className="text-sm text-text-3">
            Allow time to warm up, learn one new idea and try it in a sketch.
          </p>
        </div>
        <div className="flex flex-col gap-2">
          <label htmlFor="weekly-goal" className="font-medium">
            Days a week
          </label>
          <Stepper
            id="weekly-goal"
            label="Days a week"
            value={weekly}
            min={3}
            max={7}
            onChange={setWeekly}
            format={(v) => `${v} days`}
          />
          <p className="text-sm text-text-3">Choose how often to practise. Any days count.</p>
        </div>
      </div>

      {listenNow && (
        <p id="quiet-intro" className="text-sm text-text-2">
          Want to keep playing? Quiet mode takes you straight to your first note. Listen instead of singing.
          Set up the tutor, headphones, microphone and timing later in Settings.
        </p>
      )}
      <PartActions
        context="onboarding"
        back={save.isPending ? null : back}
        extra={
          listenNow && (
            <Button
              data-testid="prefs-listen"
              aria-describedby="quiet-intro"
              disabled={save.isPending}
              onClick={() => void finish(true)}
            >
              Play in Quiet mode
            </Button>
          )
        }
        resultKey={null}
        onRetry={null}
        onContinue={null}
        testId="prefs-actions"
        action={
          <Button
            variant="primary"
            onClick={() => void finish()}
            loading={save.isPending}
            icon={<ArrowRight aria-hidden className="size-4" />}
            data-testid="prefs-continue"
            // The defaults are fine: Enter goes on, as on every other step (Shift+Tab reaches the choices).
            autoFocus
          >
            {listenNow ? "Continue with setup" : "Continue"}
          </Button>
        }
      />
    </section>
  );
}
