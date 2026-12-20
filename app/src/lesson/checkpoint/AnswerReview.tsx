import { useEffect, useRef, useState } from "react";
import { plainMd } from "../../answers/widgets/InlineMd.tsx";
import {
  answerPlan,
  comparePlan,
  intervalReview,
  minePlan,
  presentationPlan,
  sequence,
  sourcePlan,
  stagingOf,
} from "../../drills/plans.ts";
import { KeyHighlight, TrialStaff } from "../../drills/TrialVisual.tsx";
import { usePlanPlayer } from "../../drills/use-plan-player.ts";
import { auditionCode } from "../../lib/audition.ts";
import { Button } from "../../ui/kit/Button.tsx";
import { InlineMd } from "../frame.tsx";
import { LeadSheetView } from "../lead-sheet.tsx";
import { CodeMusic, choiceMusic } from "../music.tsx";
import { degreeComparison, type ReviewRow, type ReviewSource } from "./debrief.ts";

function QuestionSource({ source }: { source: ReviewSource }) {
  const [playing, setPlaying] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const cancel = useRef<(() => void) | null>(null);
  useEffect(() => () => cancel.current?.(), []);
  const { music, keySpec, meter, pickup } = source;
  return (
    <>
      {source.shownCode && (
        <pre className="max-w-full overflow-auto whitespace-pre-wrap break-words rounded-control bg-surface p-2 text-xs">
          {source.shownCode}
        </pre>
      )}
      {music &&
        (music.view === "lead" ? (
          <LeadSheetView
            spec={{ code: music.code, bars: music.bars, spec: { melody: "melody", chords: "chords" } }}
            meter={meter}
            keySpec={keySpec}
            {...(pickup ? { pickup } : {})}
          />
        ) : (
          <CodeMusic {...music} label="The music to read" meter={meter} keySpec={keySpec} readingQuestion />
        ))}
      {source.cards && (
        <div className="grid min-w-0 gap-3 [grid-template-columns:repeat(auto-fit,minmax(min(100%,21rem),1fr))]">
          {source.cards.map((o) => {
            const label = plainMd(o.label);
            const active = playing === o.id;
            return (
              <div key={o.id} className="flex min-w-0 flex-col gap-1">
                {o.audio ? (
                  <Button
                    variant="secondary"
                    size="sm"
                    className="self-start"
                    aria-pressed={active}
                    data-audio-bars={o.audioBars ?? 1}
                    onClick={() => {
                      cancel.current?.();
                      if (active || !o.audio) return;
                      setFailed(false);
                      setPlaying(o.id);
                      cancel.current = auditionCode(o.audio, o.audioBars ?? 1, (ok) => {
                        cancel.current = null;
                        setPlaying(null);
                        setFailed(!ok);
                      });
                    }}
                  >
                    {active ? "Stop" : "Play"} {label}
                  </Button>
                ) : (
                  <span>{label}</span>
                )}
                {choiceMusic(o, { meter, keySpec })}
              </div>
            );
          })}
        </div>
      )}
      {failed && <p role="status">This clip couldn’t play. Press Play to try again.</p>}
    </>
  );
}

export function AnswerReview({ rows, skillName }: { rows: ReviewRow[]; skillName: (id: string) => string }) {
  const player = usePlanPlayer();
  const [open, show] = useState(false);
  const [selected, select] = useState<number | null>(null);
  if (!rows.length) return null;
  const n = rows.filter((row) => row.revisit).length;
  return (
    <section
      className="rounded-card border border-border bg-surface"
      aria-label="Review my answers"
      data-testid="checkpoint-answers"
    >
      <button
        type="button"
        className="flex w-full items-center justify-between gap-3 p-3 text-left text-sm font-medium"
        aria-expanded={open}
        onClick={() => {
          if (open) player.stop();
          else {
            select(rows.find((r) => r.revisit)?.number ?? null);
            document.querySelector("main")?.scrollTo(0, 0);
          }
          show(!open);
        }}
      >
        {open ? "Close answer review" : "Review my answers"}
        <span className="text-sm text-text-2">{n ? `${n} to revisit` : `${rows.length} items`}</span>
      </button>
      {open && (
        <ol className="divide-y divide-border border-t border-border">
          {rows.map((row) => {
            const current = selected === row.number;
            const id = `review-${row.number}`;
            const trial = row.trial;
            const interval = current && trial ? intervalReview(trial) : null;
            const plan = current && trial ? (interval?.pair ?? answerPlan(trial)) : null;
            const line =
              current && typeof trial?.params.answerCode === "string" ? trial.params.answerCode : null;
            // Legacy attempts have no verified note trace. Show their code and the target
            // without claiming to reproduce what the earlier grader heard.
            const notes = line && Array.isArray(row.played) ? row.played : null;
            const degrees = current ? degreeComparison(row) : null;
            const tap = trial?.params.mode === "tap";
            const replay = tap
              ? trial?.family === "fam.rhy.pulse"
                ? "Hear the groove"
                : "Hear the pattern"
              : interval
                ? "Hear just the pair"
                : "Hear the music";
            const comparison =
              current && trial && row.taps
                ? comparePlan(trial, { taps: row.taps, answer: null }, null)
                : trial && notes?.length
                  ? sequence([sourcePlan(trial), minePlan(trial, notes)], 0.6)
                  : (degrees?.plan ?? null);
            const compareId = `${id}-compare`;
            return (
              <li key={row.number} data-review-item={row.number} className="min-w-0">
                <button
                  type="button"
                  className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm"
                  aria-expanded={current}
                  onClick={() => {
                    player.stop();
                    select(current ? null : row.number);
                  }}
                >
                  <span className="min-w-0">
                    <span className="font-medium">
                      {row.number}. {row.title}
                    </span>
                    <span className="block text-xs text-text-2">
                      {skillName(row.skillId)} · {row.counted ? "Counted" : "Practice level only"}
                    </span>
                  </span>
                  <span className={row.revisit ? "font-semibold text-text" : "text-text-2"}>{row.mark}</span>
                </button>
                {current && (
                  <div
                    className="flex min-w-0 flex-col gap-2 bg-lane-in p-3 text-sm"
                    data-testid="answer-detail"
                  >
                    <p>
                      <InlineMd text={row.prompt} />
                    </p>
                    {row.source && <QuestionSource source={row.source} />}
                    {trial && typeof trial.params.showKey === "number" && (
                      <KeyHighlight highlight={trial.params.showKey} />
                    )}
                    {trial?.params.showStaff === true && <TrialStaff trial={trial} />}
                    {row.answer && <p className="break-words text-text-2">Your answer · {row.answer}</p>}
                    {row.code && (
                      <figure>
                        <figcaption className="mb-1 text-text-2">Your code</figcaption>
                        <pre className="max-w-full overflow-auto whitespace-pre-wrap break-words rounded-control bg-surface p-2 text-xs">
                          {row.code}
                        </pre>
                      </figure>
                    )}
                    {row.next && (
                      <p className="font-medium">
                        <InlineMd text={row.next} />
                      </p>
                    )}
                    {interval && <p className="text-text-2">{interval.description}</p>}
                    {tap && comparison && (
                      <p className="text-text-2">
                        Listen for the sharp clicks against the same soft beat.
                        {trial?.family === "fam.rhy.pulse" && " In each take, bar 1 gives you the beat."}
                      </p>
                    )}
                    {degrees && (
                      <p className="text-text-2">
                        In the comparison, listen for your note first and the target next. Each leads home.
                      </p>
                    )}
                    {plan && plan.events.length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        <Button
                          variant="secondary"
                          size="sm"
                          className="self-start"
                          onClick={() => (player.playing === id ? player.stop() : player.play(id, plan))}
                        >
                          {player.playing === id ? "Stop" : replay}
                        </Button>
                        {interval && trial && (
                          <>
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() =>
                                player.playing === `${id}-key`
                                  ? player.stop()
                                  : player.play(`${id}-key`, presentationPlan(stagingOf(trial)))
                              }
                            >
                              {player.playing === `${id}-key` ? "Stop" : "Hear the key and pair"}
                            </Button>
                            {interval.walk.lines.map((line, i) => {
                              const lineId = `${id}-walk-${i}`;
                              const name =
                                interval.walk.lines.length === 1
                                  ? interval.walk.label
                                  : line.plan.events.length === 1
                                    ? `${line.label} · already do`
                                    : `${line.label} down to do`;
                              return (
                                <Button
                                  key={lineId}
                                  variant="secondary"
                                  size="sm"
                                  onClick={() =>
                                    player.playing === lineId ? player.stop() : player.play(lineId, line.plan)
                                  }
                                >
                                  {player.playing === lineId ? `Stop · ${line.label}` : name}
                                </Button>
                              );
                            })}
                          </>
                        )}
                        {comparison && (
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() =>
                              player.playing === compareId
                                ? player.stop()
                                : player.play(compareId, comparison)
                            }
                          >
                            {player.playing === compareId
                              ? "Stop"
                              : tap
                                ? "Hear my taps, then the target"
                                : (degrees?.label ?? "Hear the tune, then my notes")}
                          </Button>
                        )}
                      </div>
                    )}
                    {line && (
                      <details>
                        <summary className="cursor-pointer">See one way to write it</summary>
                        <pre className="mt-1 whitespace-pre-wrap break-words rounded-control bg-surface p-2 text-xs">
                          {line}
                        </pre>
                      </details>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
