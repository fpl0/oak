import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Check, Headphones, Loader2, Play, Square } from "lucide-react";
import { useId, useMemo, useRef, useState } from "react";
import { countedMeter, meterWithCount, practiceTempo, pulseAt } from "../lib/meter.ts";
import { apiQuery } from "../lib/queries.ts";
import { usePreview } from "../lib/use-preview.ts";
import { Button } from "../ui/kit/Button.tsx";
import { Callout, SegmentedControl } from "../ui/kit/Controls.tsx";
import { UnitPrint } from "../ui/prints/UnitPrint.tsx";
import { useVoice } from "../voice/use-voice.ts";
import { PulseStrip } from "./PulseStrip.tsx";
import { quietRebuild, quietStudy, quietWriting } from "./quiet.ts";
import { puzzles } from "./rebuild/puzzles.ts";
import { RebuildPhrase } from "./rebuild/RebuildPhrase.tsx";
import { StudioCopy } from "./StudioCopy.tsx";
import { type Study, studies, take } from "./studies.ts";
import { type StudyMode, studyCatalog } from "./study-catalog.ts";
import { writingStudies } from "./write/pieces.ts";
import { WritePhrase } from "./write/WritePhrase.tsx";

const unitName = (study: Study) =>
  study.unit.startsWith("U") ? `Unit ${Number(study.unit.slice(1, 3))}` : study.unit.split(".")[0];
const title = (study: Study) =>
  `${unitName(study)}${study.meter ? ` · ${study.meter === "9/8i" || study.meter === "9/8" ? meterWithCount(countedMeter(study.meter)) : study.meter}` : ""}`;
const letters = ["A", "B"] as const;
type Letter = (typeof letters)[number];

function Challenge({
  study,
  inLesson,
  advance,
  rebuild,
}: {
  study: Study;
  inLesson: boolean;
  advance: () => void;
  rebuild: () => void;
}) {
  const [correct] = useState<Letter>(() => (Math.random() < 0.5 ? "A" : "B"));
  const [guess, setGuess] = useState<Letter | "reveal" | null>(null);
  const [solo, setSolo] = useState(false);
  const [heard, setHeard] = useState<string[]>([]);
  const [pulse, setPulse] = useState(0);
  const { toggle, stop, playing, loading, error } = usePreview(
    (id) => setHeard((prev) => [...new Set([...prev, id])]),
    (pos) => setPulse(pulseAt(pos, study.meter)),
  );
  const score = (letter: Letter) => take(study, letter === correct, solo);
  const listened = (letter: Letter) =>
    heard.some((id) => id === score(letter).id || id === take(study, letter === correct, !solo).id);
  const ready = letters.every(listened);
  return (
    <div className="space-y-5">
      <div className="flex items-center gap-4">
        <div className="flex-1">
          <div className="mb-1.5 flex flex-wrap items-center gap-2 text-sm text-accent">
            <Headphones aria-hidden className="size-4" />
            {unitName(study)} · {study.bars} bars · {practiceTempo(study.bpm, study.meter)}
          </div>
          <h3 className="text-h1 leading-tight">{study.name}</h3>
          <p className="mt-2 text-text-2">{study.cue}</p>
        </div>
        <UnitPrint
          unit={study.unit.split(".")[0] ?? study.unit}
          className="hidden w-[28%] overflow-hidden rounded-card sm:block"
        />
      </div>
      <div className="grid grid-cols-2 gap-3">
        {letters.map((letter) => {
          const song = score(letter);
          const active = playing === song.id;
          const Icon = active ? (loading ? Loader2 : Square) : Play;
          return (
            <button
              type="button"
              className="group min-w-0 space-y-3 rounded-card border border-border p-4 text-left transition-colors hover:border-accent aria-pressed:border-accent aria-pressed:bg-accent/5"
              aria-pressed={active}
              key={letter}
              onClick={() => {
                setPulse(0);
                void toggle(song);
              }}
              aria-label={`${active ? "Stop" : "Play"} take ${letter}`}
            >
              <span className="flex items-center gap-3 font-medium">
                <span className="grid size-9 shrink-0 place-items-center rounded-full bg-accent text-on-accent">
                  <Icon
                    aria-hidden
                    className={
                      loading && active ? "size-4 animate-spin motion-reduce:animate-none" : "size-4"
                    }
                    fill={loading && active ? "none" : "currentColor"}
                  />
                </span>
                Take {letter}
                {listened(letter) && <Check className="ml-auto size-4 text-accent" aria-label="Heard" />}
              </span>
              <PulseStrip
                blind
                bars={study.bars}
                meter={study.meter}
                pulse={active && !loading ? pulse : null}
              />
            </button>
          );
        })}
      </div>
      <label className="flex cursor-pointer items-center gap-2 text-sm">
        <input
          type="checkbox"
          className="size-4 accent-accent"
          checked={solo}
          onChange={() => {
            stop();
            setSolo(!solo);
          }}
        />{" "}
        Solo the {study.part}
      </label>
      {error && (
        <Callout title="Playback stopped" tone="issue">
          {error}
        </Callout>
      )}
      <div className="space-y-3 border-t border-border pt-5">
        <h4 className="text-base font-medium">{study.question}</h4>
        {!guess ? (
          <>
            <div className="flex flex-wrap gap-2">
              {letters.map((letter) => (
                <Button key={letter} variant="primary" disabled={!ready} onClick={() => setGuess(letter)}>
                  Take {letter}
                </Button>
              ))}
              <Button className="ml-auto" variant="link" onClick={() => setGuess("reveal")}>
                Show the code
              </Button>
            </div>
            <p role="status" className="text-sm text-text-2">
              {ready
                ? "Pick A or B. You can listen again as often as you like."
                : "Play both takes to the end, then choose A or B."}
            </p>
          </>
        ) : (
          <div aria-live="polite" className="space-y-3">
            <p className="font-medium text-accent">
              {guess === "reveal"
                ? `Take ${correct}`
                : guess === correct
                  ? `Yes, take ${correct}.`
                  : `Listen for it in take ${correct}. Try the part on its own.`}
            </p>
            <p className="leading-relaxed text-text-2">{study.why}</p>
            {letters.map((letter) => (
              <div
                key={letter}
                className={
                  "flex items-baseline gap-3 rounded-control p-3 " +
                  (letter === correct ? "bg-accent/10" : "bg-surface-2")
                }
              >
                <span className="font-display font-semibold">{letter}</span>
                <code className="wrap-anywhere font-mono text-sm">
                  {study.lines[letter === correct ? 1 : 0]}
                </code>
              </div>
            ))}
            <p className="leading-relaxed">
              <span className="font-medium">Your turn. </span>
              {study.tryIt}
            </p>
            <div className="flex flex-wrap gap-3">
              <Button
                variant="primary"
                onClick={() => {
                  stop();
                  rebuild();
                }}
              >
                Rebuild a new phrase <ArrowRight className="size-4" aria-hidden />
              </Button>
            </div>
            <StudioCopy
              cue={study.cue}
              song={take(study, true)}
              inLesson={inLesson}
              stop={stop}
              advance={advance}
            />
          </div>
        )}
      </div>
    </div>
  );
}

export default function Studies({
  projectGoal,
  unit,
  inLesson,
  dueWrite = false,
  start,
}: {
  unit: string | undefined;
  projectGoal?: import("@oak/api").Goal | undefined;
  inLesson: boolean;
  dueWrite?: boolean;
  start: StudyMode;
}) {
  const top = useRef<HTMLDivElement>(null);
  const guidance = useId();
  const status = useId();
  const history = useQuery(apiQuery("listening.history"));
  const [mode, setMode] = useState(start);
  const takes = useQuery({ ...apiQuery("listening.takes"), enabled: mode === "write" });
  const [idx, select] = useState(() =>
    Math.max(
      0,
      studies.findIndex((s) => s.unit === unit),
    ),
  );
  const quiet = useVoice().quiet.quiet;
  const { study, puzzle, writing } = useMemo(() => {
    const study = studies[idx];
    const puzzle = study && puzzles.get(study.unit);
    const writing = study && writingStudies.get(study.unit);
    return {
      study: quiet && study ? quietStudy(study) : study,
      puzzle: quiet && puzzle ? quietRebuild(puzzle) : puzzle,
      writing: quiet && writing ? quietWriting(writing) : writing,
    };
  }, [idx, quiet]);
  if (!study || !puzzle || !writing) return null;
  const unavailable = history.isError || (mode === "write" && takes.isError);
  const catalog = studyCatalog(
    studies.map(({ unit }) => ({ unit, takeCount: writingStudies.get(unit)?.lines.length ?? 0 })),
    mode,
    idx,
    unavailable ? undefined : history.data?.items,
    takes.data?.items,
  );
  const { selected, next, saved } = catalog;
  const showTop = () => {
    top.current?.scrollIntoView({ block: "start" });
    top.current?.querySelector("select")?.focus({ preventScroll: true });
  };
  const advance = () => {
    select((idx + 1) % studies.length);
    showTop();
  };
  return (
    <div className="space-y-5 p-5 sm:p-6">
      <div ref={top} className="flex flex-wrap items-center justify-between gap-3 scroll-mt-5">
        <SegmentedControl<StudyMode>
          size="sm"
          className="max-w-full max-sm:w-full max-sm:[&>button]:h-auto max-sm:[&>button]:min-h-11 max-sm:[&>button]:flex-1 max-sm:[&>button]:whitespace-normal"
          label="Listening exercise"
          options={[
            { value: "compare", label: "Compare takes" },
            { value: "rebuild", label: "Rebuild by ear" },
            { value: "write", label: "Write by ear" },
          ]}
          value={mode}
          onChange={setMode}
        />
        <div className="w-full min-w-0 space-y-1.5 text-sm text-text-2">
          <p id={guidance}>
            All {studies.length} studies are optional. Start near your current unit or explore ahead.
          </p>
          <select
            aria-label="Choose a challenge"
            aria-describedby={`${guidance} ${status}`}
            value={idx}
            onChange={(e) => select(Number(e.target.value))}
            className="min-w-0 w-full rounded-control border border-control-border bg-control px-3 py-2 text-sm text-text"
          >
            {[...catalog.groups].map(([label, indices]) => (
              <optgroup key={label} label={label}>
                {indices.map((i) => {
                  const s = studies[i];
                  if (!s) return null;
                  const labelText =
                    mode === "compare"
                      ? s.name
                      : mode === "write"
                        ? (writingStudies.get(s.unit)?.name ?? s.name)
                        : (puzzles.get(s.unit)?.name ?? s.name);
                  return (
                    <option key={s.unit} value={i}>
                      {`${title(s)} · ${labelText}`}
                    </option>
                  );
                })}
              </optgroup>
            ))}
          </select>
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <p className="min-w-0" id={status} role="status" aria-atomic="true">
              {selected && (
                <>
                  <span className="font-medium text-text">
                    {selected.source}
                    {selected.detail ? "" : "."}
                  </span>
                  {selected.detail ? ` · ${selected.detail}.` : ""}{" "}
                </>
              )}
              {unavailable
                ? "Saved results are unavailable."
                : mode === "compare"
                  ? "Comparison answers aren’t saved."
                  : saved === null
                    ? ""
                    : `${saved} of ${studies.length} studies have a saved result.`}
            </p>
            {mode !== "compare" && next !== undefined && (
              <Button
                size="sm"
                variant="link"
                onClick={() => {
                  select(next);
                  showTop();
                }}
              >
                Next without a saved result <ArrowRight className="size-4" aria-hidden />
              </Button>
            )}
          </div>
        </div>
      </div>
      {mode === "compare" ? (
        <Challenge
          key={idx}
          study={study}
          inLesson={inLesson}
          advance={advance}
          rebuild={() => {
            setMode("rebuild");
            showTop();
          }}
        />
      ) : history.isPending || (mode === "write" && takes.isPending) ? (
        <p>Loading your listening history…</p>
      ) : mode === "write" ? (
        <WritePhrase
          projectGoal={projectGoal}
          key={idx}
          study={writing}
          band={puzzle}
          dueReview={dueWrite && unit === puzzle.unit}
          takes={takes.data?.items.filter((t) => t.unit === puzzle.unit) ?? []}
          history={history.data?.items.find((i) => i.unit === puzzle.unit && i.take !== undefined)}
          inLesson={inLesson}
          advance={advance}
        />
      ) : (
        <RebuildPhrase
          key={idx}
          review={history.data?.items.find((item) => item.unit === puzzle.unit && item.take === undefined)}
          write={() => {
            setMode("write");
            showTop();
          }}
          puzzle={puzzle}
          inLesson={inLesson}
          advance={advance}
        />
      )}
    </div>
  );
}
