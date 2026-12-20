// A by-ear transcription step (wave3.md §10, `DictationEx.byEar`): the source plays with its code, roll and staff
// hidden; the learner writes code in the Workbench and switches between the source and their own code at the
// bar (the Workbench's A/B, `A`/`B` and Shift+A), at full speed or slower here, the whole source or one bar on a
// loop. The rule of what counts (exact, any octave, any key) is shown before they start. Wave 4: a step in parts
// (`byEar.parts`, the bass first) plays one part's track alone on request and checks each part on its own before
// the step's Check opens. Once solved or revealed, the source's roll and staff appear.
import { useEffect, useState } from "react";
import { Button } from "../ui/kit/Button.tsx";
import { playPlan, stimulusTracks } from "./audio.ts";
import { bassMotion } from "./bass-motion.ts";
import { useEarAudition } from "./ear-after.tsx";
import { useStepHost } from "./frame.tsx";
import { CodeMusic } from "./music.tsx";
import { acceptsText, type ByEarEx, bassRegister, byEarSource, firstBarToPractice } from "./rules.ts";
import { moveSourceRadio, SourcePlayer } from "./source-player.tsx";
import { hasParts, trackOnly } from "./stages.ts";

/** The rule and the source's own player (rates, the whole loop or one bar); the A/B is on the Workbench. */
export function ByEarPanel({
  ex,
  track = null,
  practiceBar = null,
}: {
  ex: ByEarEx;
  track?: string | null;
  practiceBar?: number | null;
}) {
  const h = useStepHost();
  const register = bassRegister(ex);
  const rule = acceptsText(ex.byEar.accepts, register);
  const src = byEarSource(ex);
  // In parts: the part on now can be heard alone (its own track of the source), or everything together.
  const parts = hasParts(ex) ? ex.byEar.parts : [];
  const focus =
    parts.find((p) => p.track === track)?.track ?? (ex.matcher.m === "melody" ? ex.matcher.track : null);
  const [alone, setAlone] = useState(false);
  const aloneCode = focus ? trackOnly(src.code, focus) : null;
  const code = alone && aloneCode ? aloneCode : src.code;
  return (
    <section
      aria-label="The tune to write down"
      className="flex flex-col gap-3 rounded-card border border-border bg-surface p-3"
      data-testid="by-ear"
      data-accepts={ex.byEar.accepts}
    >
      <div>
        <p className="text-sm font-medium" data-testid="by-ear-rule">
          {ex.byEar.accepts === "exact" ? "Match these exact notes" : `Write in ${rule.title.toLowerCase()}`}
        </p>
        <p className="text-sm text-text-2">
          {register === "degrees" && parts.some((p) => p.track === "chords")
            ? "Match the bass note names, chords and rhythm. Each bass note can be in any octave."
            : rule.body}
        </p>
      </div>
      {focus && aloneCode && aloneCode.trim() !== src.code.trim() ? (
        <div
          role="radiogroup"
          aria-label="What the source plays"
          onKeyDown={moveSourceRadio}
          className="flex flex-wrap gap-1.5"
        >
          <Button
            size="sm"
            role="radio"
            aria-checked={!alone}
            tabIndex={alone ? -1 : 0}
            variant={alone ? "secondary" : "primary"}
            onClick={() => setAlone(false)}
            data-testid="hear-all"
          >
            Everything
          </Button>
          <Button
            size="sm"
            role="radio"
            aria-checked={alone}
            tabIndex={alone ? 0 : -1}
            variant={alone ? "primary" : "secondary"}
            onClick={() => setAlone(true)}
            data-testid="hear-part"
          >
            Only the {focus === "mel" ? "melody" : focus === "vox" ? "reply" : focus}
          </Button>
        </div>
      ) : null}
      <SourcePlayer
        key={ex.id}
        code={code}
        bars={src.bars}
        pickup={Boolean(ex.pickup ?? h.env.pickup)}
        practiceBar={practiceBar ?? firstBarToPractice(h.result)}
        rates={ex.byEar.rates}
        noun="tune"
        testId="by-ear-source"
      />
      {ex.byEar.ab && (
        <p className="text-sm text-text-3">
          On the Workbench, A plays your code and B plays the full recording. They switch at the next bar
          line.
        </p>
      )}
      {h.mode === "lesson" && register === "degrees" && h.result?.status === "pass" && h.code ? (
        <BassComparison key={h.code} ex={ex} draft={h.code} />
      ) : null}
      {h.passed || h.rung >= 4 ? <SourceRevealed ex={ex} /> : null}
    </section>
  );
}

/** An optional listening contrast after credit for pitch classes. The two
 * notes are taken from the submitted line and the original recording. */
function BassComparison({ ex, draft }: { ex: ByEarEx; draft: string }) {
  const h = useStepHost();
  const source = byEarSource(ex);
  const meter = ex.meter ?? h.env.meter;
  const key = ex.key ?? h.env.key;
  const [pair, setPair] = useState<ReturnType<typeof bassMotion>>(null);
  const { phase, playing, start } = useEarAudition();
  useEffect(() => {
    let active = true;
    const read = async (code: string) => {
      const tracks = await stimulusTracks({ code, meter, key, bars: source.bars });
      return tracks?.isolate(["bass"]);
    };
    void Promise.all([read(source.code), read(draft)])
      .then(([target, mine]) => {
        if (active && target && mine) setPair(bassMotion(target, mine, source.bars));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [source.code, source.bars, draft, meter, key]);
  if (!pair) return null;
  return (
    <div className="flex flex-col items-start gap-1.5 text-sm" data-testid="bass-motion">
      <p className="font-medium">Bass note names matched. Listen for the distance.</p>
      <p className="text-text-2">{pair.detail}</p>
      <p className="text-text-2">
        In <code>n()</code>, add or subtract 7 to move one note by an octave.
      </p>
      <Button
        size="sm"
        onClick={() =>
          void start(
            "compare",
            (signal) => playPlan(pair.plan, signal),
            () => {},
            pair.split,
          )
        }
      >
        {playing ? "Stop comparison" : "Hear your bass, then the recording"}
      </Button>
      <span role="status" className="text-text-2">
        {phase}
      </span>
    </div>
  );
}

/** After a pass or the reveal: the source on the roll and the staff, to compare with what you wrote. */
function SourceRevealed({ ex }: { ex: ByEarEx }) {
  const src = byEarSource(ex);
  return (
    <div className="flex flex-col gap-2" data-testid="source-revealed">
      <p className="text-sm font-medium">The tune, as it was written</p>
      <CodeMusic code={src.code} bars={src.bars} view="roll" label="The tune on the roll" />
      <CodeMusic code={src.code} bars={src.bars} view="staff" label="The tune on the staff" />
    </div>
  );
}
