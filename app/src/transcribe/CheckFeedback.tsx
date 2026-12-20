import { firstListen, type GradeResult } from "@oak/content-kit";
import { createContext, useContext, useEffect, useState } from "react";
import { Button } from "../ui/kit/Button.tsx";
import { InlineCodeText } from "../ui/kit/InlineCodeText.tsx";
import type { BarPractice } from "./bar-practice.ts";
import { HearBoth, type PairSource } from "./HearBoth.tsx";
import { checkLines, lineText } from "./ladder.ts";
import type { Side } from "./transport.ts";

export const BarListening = createContext<{
  practice: BarPractice | null;
  activeBar: number | null;
  side: Side;
  playing: boolean;
  getCode(): string;
  byEar: boolean;
  melody?: PairSource | null;
  meter?: string;
} | null>(null);

const setting = "oak.transcribe.listenFirst";
export function useListenFirst() {
  const [byEar, setByEar] = useState(() => {
    try {
      return localStorage.getItem(setting) === "true";
    } catch {
      return false;
    }
  });
  const choose = (next: boolean) => {
    setByEar(next);
    try {
      localStorage.setItem(setting, String(next));
    } catch {
      /* Keep it for this visit. */
    }
  };
  return { byEar, choose };
}

/** Loop the source, then the learner's current draft, from the exact same
 * downbeat. Details are always available, without spending a reveal. */
export function CheckFeedback({
  result,
  stage,
  edited = false,
  passed = false,
  revisit,
}: {
  result?: GradeResult;
  revisit?: NonNullable<ReturnType<typeof firstListen>>;
  stage?: "changes" | "melody" | "bass" | null;
  edited?: boolean;
  passed?: boolean;
}) {
  const listening = useContext(BarListening);
  const practice = listening?.practice;
  const [details, setDetails] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => () => practice?.finish("bar"), [practice]);
  const point = revisit ?? (result ? firstListen(result) : null);
  const lines = result ? checkLines(result) : [];
  if (passed && (edited || !point)) return null;
  if (edited && result)
    return (
      <details className="mt-2 text-sm text-text-2" data-testid="earlier-check">
        <summary className="cursor-pointer">Draft changed. Check again to update the marks.</summary>
        <p className="mt-2">
          These pointers belong to the previous draft. Listen against your new one before checking.
        </p>
        <CheckFeedback result={result} stage={stage ?? null} />
      </details>
    );
  if (!lines.length && !point) return null;
  // A pickup can cause many later differences and be crowded out
  // of the few messages we show. Hear it before studying those symptoms.
  const first = result?.diagnostics?.find((d) => d.id === "melody.first-difference")?.where?.bar;
  const alignment = result?.diagnostics?.find((d) => d.id === "melody.alignment");
  const lead = alignment?.where?.bar;
  const bars = [
    ...new Set([
      ...(point ? [point.bar] : []),
      ...(first == null ? [] : [first]),
      ...lines.flatMap((l) => (l.bar === null ? [] : [l.bar])),
      ...(lead == null ? [] : [lead]),
    ]),
  ];
  // On a pass, invite another listen to just the earliest place that
  // differs. Never expose the expected notes without a second choice.
  const available = bars.filter((b) => practice?.available(b));
  const short = passed || !!revisit;
  const playable = short ? available.slice(0, 1) : available;
  if (short && !playable.length) return null;
  const active = listening?.activeBar ?? null;
  const activeFirst = active ?? playable[0];
  const joinAt =
    lead != null &&
    (activeFirst === lead || activeFirst === lead - 1) &&
    practice?.available(lead - 1) &&
    practice.available(lead)
      ? lead
      : null;
  const masked = short || (listening?.byEar && result?.status === "fail" && bars.length > 0);
  const hear = async (bar: number, side: "source" | "mine") => {
    if (!listening || !practice) return;
    setError(null);
    const problem = await practice.hear(bar, side, listening.getCode());
    if (problem) setError(problem);
  };
  return (
    <div className="mt-2 flex flex-col gap-2 text-sm text-text-2">
      {playable.length > 0 && listening && practice && (
        <>
          {short && (
            <p className="font-medium text-text" data-testid="hear-difference">
              {revisit ? "Last check" : "First difference"} ·{" "}
              {playable[0] === 0 ? "pickup" : `bar ${playable[0]}`}
              {stage ? ` · ${stage === "changes" ? "chords" : stage}` : ""}
            </p>
          )}
          {active !== null && (
            <div
              className="flex flex-wrap items-center gap-2 rounded-control bg-surface-2 p-2"
              data-testid="practice-bar-control"
            >
              <span className="font-medium" role="status">
                {listening.playing
                  ? listening.side === "source"
                    ? "Source"
                    : listening.side === "mine"
                      ? "Mine"
                      : "Both"
                  : "Paused"}{" "}
                · {active === 0 ? "pickup" : `bar ${active}`}
              </span>
              <Button
                size="sm"
                onClick={() => void hear(active, listening.side === "source" ? "mine" : "source")}
              >
                {listening.side === "source" ? "Hear my draft" : "Hear source"}
              </Button>
              <Button size="sm" variant="ghost" onClick={() => practice.finish()}>
                Stop and return
              </Button>
            </div>
          )}
          {(stage === "melody" || stage === "bass") && listening.melody && activeFirst != null && (
            <HearBoth
              layer={stage}
              source={listening.melody}
              first={joinAt != null ? joinAt - 1 : activeFirst}
              last={joinAt ?? activeFirst}
              getCode={listening.getCode}
              finish={() => practice.finish()}
            />
          )}
          <div className="flex flex-wrap gap-1" data-testid="practice-bars">
            {playable.map((b) => (
              <Button
                key={b}
                size="sm"
                aria-pressed={active === b}
                variant={active === b ? "primary" : "secondary"}
                onClick={() => void hear(b, "source")}
              >
                {b === 0 ? "Loop pickup" : `Loop bar ${b}`}
              </Button>
            ))}
          </div>
          <p>
            {point?.focus === "hold" && activeFirst === point.bar
              ? "Tap when the note starts. Lift your finger when it stops. Does the silence last as long in your version?"
              : stage === "changes"
                ? "Find the bass first. If the root matches, listen above it. Is the chord major or minor? Can you hear a seventh above the root?"
                : stage === "bass"
                  ? "Follow the lowest line. Remember the downbeat pitch, then listen for where the bass moves next."
                  : stage === "melody"
                    ? alignment
                      ? "Trace the melody across the bar line. " +
                        (listening.meter === "6/8" ? "Count 1-la-li, 2-la-li. " : "") +
                        "Does the next note arrive before the first beat? Check the rest or held note just before it."
                      : "Follow the pitch from the first sound. Does your line start on the same note and move the same way?"
                    : "Tap the starts of the sounds. Which one moved, changed pitch or went missing?"}
          </p>
          {error && <p role="alert">{error}</p>}
        </>
      )}
      {masked && lines.length > 0 && (
        <Button
          className="self-start"
          size="sm"
          variant="link"
          aria-expanded={details}
          onClick={() => setDetails(!details)}
        >
          {details ? "Hide corrections" : "Show corrections"}
        </Button>
      )}
      {!masked || details ? (
        <ul className="flex flex-col gap-1" data-testid="check-lines">
          {lines.map((l) => (
            <li key={lineText(l)}>
              <InlineCodeText text={lineText(l)} />
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
