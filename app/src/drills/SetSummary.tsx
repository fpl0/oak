// The set summary (ux §4.1): accuracy in words and numbers, what moved (level, categories, the confusion worth
// a listen), and when the family comes back — never a count of cards. The tutor opens again here.

import type { FamilyDef, FamilyId, FamilyState } from "@oak/api";
import type { SetPlan } from "@oak/drills";
import { MessageCircle } from "lucide-react";
import type { ReactNode } from "react";
import { useTutorContext, useTutorName } from "../tutor/context.ts";
import { prepareQuestion } from "../tutor/drafts.ts";
import { Button } from "../ui/kit/Button.tsx";
import { Card } from "../ui/kit/basics.tsx";
import { ProgressRing } from "../ui/kit/Meters.tsx";
import { resolutionSummary, voiceAbsenceSummary } from "./copy.ts";
import { degreeComparison } from "./degree-summary.ts";
import type { DrillContext, DrillPurpose } from "./machine.ts";
import { gridDifference, optionLabel, summarize, summaryView, topConfusionOf } from "./model.ts";
import type { DrillData } from "./use-drill-data.ts";
import { usePlanPlayer } from "./use-plan-player.ts";

export function SetSummary({
  data,
  before,
  def,
  title,
  familyIds,
  context,
  purpose,
  primary,
  extra,
}: {
  data: Pick<DrillData, "defs" | "profile" | "reviewTimeZone">;
  before: FamilyState | null;
  def: FamilyDef;
  title: string;
  familyIds: readonly FamilyId[];
  context: DrillContext;
  purpose: DrillPurpose;
  primary: ReactNode;
  extra?: ReactNode;
}) {
  const tutor = useTutorName();
  const tutorReady = useTutorContext((s) => s.availability === "ready");
  const level = context.session?.levels[def.id] ?? 1;
  const plan: SetPlan = {
    setId: context.session?.setId ?? "",
    family: def.id,
    level,
    trials: [],
    estSec: 0,
    preload: [],
    blockedIntro: false,
  };
  const outcomes = context.outcomes.filter(Boolean);
  const summary = summarize(plan, context.trials, context.outcomes);
  const review = context.finish?.reviews.find((r) => r.cardId === def.id);
  const compositeId = review?.familyState?.compositeId ?? (def.mix ? `fam.mix.${def.mix}` : null);
  const compositeTitle = compositeId ? data.defs.get(compositeId)?.title : undefined;
  const view = summaryView({
    def: { ...def, title },
    defs: data.defs,
    summary,
    outcomes,
    records: context.records,
    finish: context.finish,
    purpose,
    cardLevel: level,
    before,
    profile: data.profile,
    reviewTimeZone: data.reviewTimeZone,
    ...(compositeTitle ? { compositeTitle } : {}),
  });
  const answered = outcomes.filter((o) => o.result.skipped !== true);
  const hits = answered.filter((o) => o.result.correct).length;
  const aural = familyIds.some((id) => (data.defs.get(id) ?? def).kind !== "concept");
  const word = !aural && view.word === "worth another listen" ? "worth another look" : view.word;
  const top = topConfusionOf(def, summary, outcomes, data.defs, context.records);
  const question =
    view.countQuestion ??
    (top
      ? (() => {
          const topDef = top.def;
          const grid = gridDifference(topDef.generator, top.pair);
          if (grid) return grid.question;
          const [expected, got] = top.pair.split("|");
          const ids = [expected ?? "", got ?? ""];
          // A concept set (spelling a scale, a key signature) is not heard: its question is about the rule.
          return topDef.kind !== "concept"
            ? `How do I hear ${optionLabel(expected ?? "", topDef.generator, ids)} apart from ${optionLabel(got ?? "", topDef.generator, ids)}?`
            : `Why ${optionLabel(expected ?? "", topDef.generator, ids)} here, not ${optionLabel(got ?? "", topDef.generator, ids)}?`;
        })()
      : null);
  const composite = familyIds.length > 1;
  const pair =
    !composite && def.id === "fam.deg.fet-major" && top && top.count >= 2
      ? comparisonFor(context, top.pair)
      : null;
  const singing = resolutionSummary(outcomes);
  const absence = voiceAbsenceSummary(context.records);

  return (
    <Card className="flex flex-col gap-5 p-6" data-testid="set-summary">
      <div className="flex flex-wrap items-center gap-5">
        <ProgressRing
          value={hits}
          max={Math.max(1, answered.length)}
          size={88}
          label={`${hits} of ${answered.length} right`}
        >
          <span className="text-lg font-semibold tabular-nums">
            {answered.length ? `${hits}/${answered.length}` : "–"}
          </span>
        </ProgressRing>
        <div className="min-w-0 flex-1">
          <p className="text-sm text-text-2">Set complete</p>
          <h2 className="text-h2" data-testid="summary-title">
            {title} · {word}
          </h2>
          <p className="text-text-2">
            {view.accuracy} {answered.length ? "right on the first try" : ""}
            {outcomes.length > answered.length
              ? ` · ${outcomes.length - answered.length} skipped, no penalty`
              : ""}
          </p>
          {view.credit && <p className="text-sm text-text-2">{view.credit}</p>}
          {absence.firstTries && <p className="text-sm text-text-2">{absence.firstTries}</p>}
        </div>
      </div>
      {(view.moved.length > 0 || singing || absence.followUps || composite) && (
        <section aria-labelledby="moved-h">
          <h3 id="moved-h" className="mb-1.5 font-sans text-sm font-semibold text-text-2">
            What moved
          </h3>
          <ul className="flex list-disc flex-col gap-1 pl-5">
            {view.moved.map((m) => (
              <li key={m}>{m}</li>
            ))}
            {singing && <li>{singing}</li>}
            {absence.followUps && <li>{absence.followUps}</li>}
            {composite && <li>A mixed review: each family keeps its own level.</li>}
          </ul>
        </section>
      )}
      {pair && <DegreeComparison pair={pair} />}
      {view.next && (
        <p className="text-text-2" data-testid="summary-next">
          {view.next}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        {primary}
        {extra}
        {question && tutorReady && (
          <Button
            variant="ghost"
            icon={<MessageCircle aria-hidden className="size-4" />}
            title="Edit this question before sending"
            onClick={() => prepareQuestion(question)}
          >
            Ask {tutor}: {question}
          </Button>
        )}
      </div>
    </Card>
  );
}

function comparisonFor(context: DrillContext, confusion: string) {
  for (const [i, t] of context.trials.entries()) {
    const result = context.outcomes[i]?.result;
    if (!result || result.skipped || result.confusion?.join("|") !== confusion) continue;
    const pair = degreeComparison(t, result.confusion[0], result.confusion[1]);
    if (pair) return pair;
  }
  return null;
}

function DegreeComparison({ pair }: { pair: NonNullable<ReturnType<typeof degreeComparison>> }) {
  const player = usePlanPlayer();
  return (
    <section aria-labelledby="degree-compare-h" data-testid="degree-comparison">
      <h3 id="degree-compare-h" className="font-sans text-sm font-semibold">
        Compare with home · Unscored
      </h3>
      <p className="my-1.5 text-sm text-text-2">
        Listen again in {pair.key}. The lowest note of the {pair.cuePosition} chord is home. Hear it alone,
        then compare the two pairs. Both start on 1.
      </p>
      <div className="flex flex-wrap gap-2">
        {(
          [
            ["chords", "Chords, then home"],
            ["chosen", `Your choice · ${pair.chosenLabel}`],
            ["target", `Target · ${pair.targetLabel}`],
          ] as const
        ).map(([id, label]) => {
          const playing = player.playing === id;
          return (
            <Button key={id} size="sm" onClick={() => (playing ? player.stop() : player.play(id, pair[id]))}>
              {playing ? `Stop · ${label}` : label}
            </Button>
          );
        })}
      </div>
    </section>
  );
}
