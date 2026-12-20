import type { ListeningRecall, ListeningTake } from "@oak/api";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { apiQuery } from "../lib/queries.ts";
import { Button } from "../ui/kit/Button.tsx";
import { Card } from "../ui/kit/basics.tsx";
import { WritingRoom } from "./StudyRoom.tsx";
import { writingStudies } from "./write/pieces.ts";
import { nextListen, supportSummary } from "./write/support.ts";
import { firstMatches, visibleExercises, writingProgress } from "./writing-progress.ts";

function recallDate(day: string) {
  return new Date(day).toLocaleDateString(undefined, { month: "short", day: "numeric", timeZone: "UTC" });
}

function FirstTakes({ records, unit, count }: { records: ListeningTake[]; unit: string; count: number }) {
  const { rows, complete, byEar, blank } = firstMatches(records, unit, count);
  if (!rows.length) return null;
  return (
    <details className="space-y-2" data-testid="first-matches">
      <summary className="cursor-pointer font-medium text-link">
        First matches · {complete} of {count} takes{byEar ? ` · ${byEar} by ear` : ""}
      </summary>
      <p>
        These include extra practice between reviews. A later replay leaves the first recorded match intact.
      </p>
      {blank > 0 && <p>From blank with no listening aids recorded · {blank}</p>}
      <ol className="space-y-2 border-l-2 border-border pl-3">
        {rows.map((entry) => {
          const start =
            entry.setup === "blank"
              ? "Blank editor"
              : entry.setup === "starter"
                ? "Starting line provided"
                : null;
          const help = supportSummary(entry.supports);
          return (
            <li key={entry.take}>
              <p className="text-text">
                Take {entry.take + 1} ·{" "}
                {entry.result === "retry"
                  ? "Still working"
                  : entry.result === "guided"
                    ? "Matched with help"
                    : "Matched by ear"}{" "}
                · {recallDate(entry.matchedDay ?? entry.firstDay)}
              </p>
              <p>{[start, help].filter(Boolean).join(" · ") || "Listening aids unknown"}</p>
            </li>
          );
        })}
      </ol>
    </details>
  );
}

function LastTake({
  row,
  today,
  open,
  records,
}: {
  row: ListeningRecall;
  today: string;
  open: () => void;
  records: ListeningTake[];
}) {
  const study = writingStudies.get(row.unit);
  if (!study || row.take === undefined) return null;
  const due = row.nextDay <= today;
  const listening = supportSummary(row.supports);
  const setup =
    row.setup === "blank" ? "Blank editor" : row.setup === "starter" ? "Starting line provided" : null;
  return (
    <div className="space-y-1 border-t border-border pt-3 text-sm text-text-2">
      <h3 className="font-medium text-text">{study.name}</h3>
      <p>
        {recallDate(row.lastDay)} · Take {row.take + 1} ·{" "}
        {row.result === "independent"
          ? "Matched by ear"
          : row.result === "guided"
            ? "Matched with help"
            : "Still working"}
      </p>
      {(setup || listening) && <p>{[setup, listening].filter(Boolean).join(" · ")}</p>}
      {row.result === "retry" ? (
        <p>Listen through the phrase and try the first sound again.</p>
      ) : row.supports?.length ? (
        <p>{nextListen(row.supports)}</p>
      ) : null}
      <FirstTakes records={records} unit={row.unit} count={study.lines.length} />
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <Button
          variant="link"
          size="sm"
          onClick={open}
          aria-label={`Open ${study.name} in the Listening room`}
        >
          Open exercise
        </Button>
        <span className="text-sm">{due ? "Due now" : `Next review ${recallDate(row.nextDay)}`}</span>
      </div>
    </div>
  );
}

/** Keep the schedule separate from matches on extra material. */
export function WritingProgress({ today }: { today: string }) {
  const { data } = useQuery({ ...apiQuery("listening.history"), staleTime: 0 });
  const takes = useQuery({ ...apiQuery("listening.takes"), staleTime: 0 });
  const [unit, setUnit] = useState<string | null>(null);
  const { rows, blank, independent, guided, retry } = writingProgress(
    (data?.items ?? []).filter((row) => writingStudies.has(row.unit)),
    today,
  );
  if (!rows.length) return null;
  const { visible, other } = visibleExercises(rows, today);
  const take = (row: ListeningRecall) => (
    <LastTake
      key={row.unit}
      row={row}
      records={takes.data?.items ?? []}
      today={today}
      open={() => setUnit(row.unit)}
    />
  );
  return (
    <Card className="space-y-3 p-4" data-testid="writing-progress">
      <h2 className="text-h3">Writing by ear</h2>
      <p className="text-sm">
        {[
          independent ? `${independent} by ear` : null,
          guided ? `${guided} with help` : null,
          retry ? `${retry} in progress` : null,
        ]
          .filter(Boolean)
          .join(" · ")}
      </p>
      {!!blank && (
        <p className="text-sm text-text-2">
          You matched {blank === 1 ? "one part" : `${blank} parts`} from a blank editor at full speed, with no
          listening aids recorded.
        </p>
      )}
      <p className="text-sm text-text-2">
        Latest scheduled take for each exercise. By ear can include slower playback, solo or reference keys. A
        tip, example or correction counts as help.
      </p>
      {visible.map(take)}
      {other.length > 0 && (
        <details className="space-y-3">
          <summary className="cursor-pointer text-sm font-medium text-link">
            Other exercises ({other.length})
          </summary>
          {other.map(take)}
        </details>
      )}
      {unit && <WritingRoom unit={unit} close={() => setUnit(null)} />}
    </Card>
  );
}
