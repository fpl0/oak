import type { TranscriptionDetail } from "@oak/api";
import type { NEvent } from "@oak/content-kit";
import { ChevronRight } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Button } from "../../ui/kit/Button.tsx";
import type { readingVersion } from "../readings.ts";
import type { Recording, Voice } from "./catalog.ts";
import { partOf } from "./check.ts";
import type { ReadingGrid } from "./grouping.ts";
import { changedMatches, nextListen, type PartProgress, partProgress } from "./progress.ts";
import { readTake } from "./read.ts";
import { changedReading, type Take } from "./takes.ts";

type Props = {
  project: TranscriptionDetail;
  before: ReturnType<typeof readingVersion>;
  basis: ReadingGrid;
  kind: Take["kind"] | undefined;
  recording: Recording;
  code: string;
  source: NEvent[];
  mine: NEvent[];
  voice: Voice;
  onCompare(bar: number): void;
  busy: boolean;
};

export function PartReview({
  open,
  setOpen,
  ...props
}: Props & { open: boolean; setOpen(value: boolean): void }) {
  return (
    <div className="text-text-2" data-testid="part-review">
      <button
        type="button"
        className="flex items-center gap-1 py-1 font-medium text-text-1"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <ChevronRight className={open ? "size-4 rotate-90" : "size-4"} aria-hidden />
        What matches so far?
      </button>
      {open && <Readings {...props} />}
    </div>
  );
}

function Readings({
  project,
  before,
  basis: first,
  kind,
  recording: r,
  code,
  source,
  mine,
  voice,
  onCompare,
  busy,
}: Props) {
  const current = useMemo(() => partProgress(source, mine, r.meter, voice), [source, mine, r.meter, voice]);
  const old = before && changedReading(code, project, before.code, first) ? before.code : null;
  const [past, setPast] = useState<PartProgress | "empty" | "unavailable" | null>(null);
  useEffect(() => {
    if (!first || !old) return;
    const ctrl = new AbortController();
    void readTake(r, ctrl.signal, old, first)
      .then((events) => {
        if (ctrl.signal.aborted) return;
        const previous = partOf(events, voice);
        setPast(previous.length ? partProgress(source, previous, r.meter, voice) : "empty");
      })
      .catch(() => {
        if (!ctrl.signal.aborted) setPast("unavailable");
      });
    return () => ctrl.abort();
  }, [r, old, source, voice, first]);
  const previous = old && typeof past === "object" ? past : null;
  const changes = previous
    ? (
        [
          ["Starts", "startsFound"],
          [voice === "drums" ? "Drum sounds" : "Exact pitches", "found"],
          ["Lengths", "lengthsFound"],
        ] as const
      )
        .map(([label, field]) => ({ label, ...changedMatches(previous, current, field) }))
        .filter((x) => x.recovered.length + x.lost.length > 0)
    : [];
  const bars = [
    ...new Set(
      changes.flatMap((x) => [x.lost[0], x.recovered[0]]).filter((n): n is number => n !== undefined),
    ),
  ].sort((a, b) => a - b);
  const rows: [string, (p: PartProgress) => string | number][] = [
    ["Starts found", (p) => `${p.attacks}/${p.total}`],
  ];
  if (current.extra || previous?.extra) rows.push(["Extra starts", (p) => p.extra]);
  if (voice !== "drums") {
    if (current.moves) rows.push(["Up, down, same", (p) => `${p.directions}/${p.moves}`]);
    rows.push(
      ["Note names", (p) => `${p.names}/${p.count}`],
      ["Exact pitches", (p) => `${p.exact}/${p.count}`],
      ["Lengths", (p) => `${p.holds}/${p.count}`],
    );
  } else rows.push(["Sounds", (p) => `${p.exact}/${p.count}`]);
  if (current.surplus || previous?.surplus) rows.push(["Extra notes", (p) => p.surplus]);
  return (
    <div className="mt-2 flex flex-col gap-2">
      <table className="w-full text-right tabular-nums">
        <thead>
          <tr>
            <th className="text-left font-medium capitalize">{voice}</th>
            {previous && <th>v{before?.version}</th>}
            <th>Now</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([name, value]) => (
            <tr key={name}>
              <th scope="row" className="text-left font-normal">
                {name}
              </th>
              {previous && <td>{value(previous)}</td>}
              <td className="text-text-1">{value(current)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {before && !old && (
        <p>
          This is the same draft as v{before.version}. Change a note or hold, then check again to compare.
        </p>
      )}
      {old && (
        <p role="status">
          {!past
            ? "Reading the saved take…"
            : past === "unavailable"
              ? "Couldn’t compare the saved take."
              : past === "empty"
                ? `No ${voice} line found in v${before?.version}.`
                : kind === "saved"
                  ? `v${before?.version} compared using the current key and count.`
                  : kind === "part"
                    ? `v${before?.version} was the first saved draft checked for ${voice}.`
                    : `v${before?.version} was saved before self-check.`}
        </p>
      )}
      {bars.length > 0 && (
        <div className="space-y-1">
          {changes.map((change) => (
            <p key={change.label}>
              {change.label} · {change.recovered.length} newly matched · {change.lost.length} no longer match
              {change.lost.length === 1 ? "es" : ""}.
            </p>
          ))}
          <div className="flex flex-wrap gap-1">
            {bars.map((bar) => (
              <Button key={bar} size="sm" disabled={busy} onClick={() => onCompare(bar)}>
                v{before?.version} then now · bar {bar}
              </Button>
            ))}
          </div>
        </div>
      )}
      <p>
        {r.bars} bars in Oak’s count. Only sounds at matching starts count.
        {voice !== "drums" && " Note names can match in any octave. Lengths count separately."}
      </p>
      {(current.surplus > 0 || (previous?.surplus ?? 0) > 0) && (
        <p>
          Extra notes are counted across all matching starts. A chord with five notes where two sound adds
          three.
        </p>
      )}
      <p className="text-text-1">{nextListen(current, voice)}</p>
    </div>
  );
}
