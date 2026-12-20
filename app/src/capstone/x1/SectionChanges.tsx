import type { GradeResult, SongDef } from "@oak/api";
import { ChangesChart } from "../../transcribe/ChangesChart.tsx";
import { sectionsOf } from "../../transcribe/form-map.ts";
import { barMarks } from "../../transcribe/song.ts";
import { Button } from "../../ui/kit/Button.tsx";
import { songFormMap } from "./cft.ts";
import { sectionChart, sectionPattern } from "./section-chart.ts";

export function SectionChanges({
  song,
  layer = "chords",
  index,
  select,
  code,
  write,
  busy,
  onCheck,
  feedback,
}: {
  song: SongDef;
  layer?: "bass" | "melody" | "chords";
  index: number;
  select(index: number): void;
  code: string;
  write(code: string): void;
  busy: boolean;
  onCheck(): void;
  feedback: GradeResult | null;
}) {
  const form = songFormMap(song);
  if (!form) return null;
  const sections = sectionsOf(form);
  const here = sections[index];
  if (!here) return null;
  const pickup = song.pickup !== undefined;
  const choices = (
    <div className="flex flex-wrap items-center gap-1.5">
      <h3 className="mr-1 font-sans text-sm font-medium">
        {layer === "chords" ? "Changes" : layer === "bass" ? "Bass" : "Melody"}
      </h3>
      {sections.map((s) => (
        <Button
          key={s.index}
          size="sm"
          variant={s.index === index ? "secondary" : "ghost"}
          disabled={busy}
          aria-pressed={s.index === index}
          onClick={() => select(s.index)}
          data-testid="changes-section"
        >
          {s.label} · {s.from}–{s.to}
        </Button>
      ))}
    </div>
  );
  if (layer !== "chords") {
    const source = sectionPattern(code, sections, index, pickup, layer === "bass" ? "bass" : "mel");
    if (!source?.name) return null;
    const separate = source.separate;
    return (
      <section className="flex flex-col gap-1" aria-label="Section patterns" data-testid="section-pattern">
        {choices}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-text-2">
          <span>
            Edit <code>{source.name}</code> for bars {here.from}–{here.to}.
            {separate &&
              " This also changes " +
                source.linked.map((i) => `bars ${sections[i]?.from}–${sections[i]?.to}`).join(" and ") +
                "."}
          </span>
          {separate && (
            <Button size="sm" variant="link" disabled={busy} onClick={() => write(separate())}>
              Separate bars {here.from}–{here.to}
            </Button>
          )}
        </div>
      </section>
    );
  }
  const chart = sectionChart(code, sections, index, pickup);
  const marks = feedback ? barMarks(feedback, [here.from, here.to], pickup) : null;
  const separate = chart?.separate;
  return (
    <>
      {choices}
      {chart ? (
        <>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-text-2">
            {chart.name ? (
              <span>
                Each box edits <code>{chart.name}</code>
                {chart.linked.length > 0
                  ? " in sections " +
                    [index, ...chart.linked]
                      .sort((a, b) => a - b)
                      .map((i) => i + 1)
                      .join(", ")
                  : ""}
                .
              </span>
            ) : (
              <span>
                Each box edits one bar on your <code>chords:</code> line.
              </span>
            )}
            {separate && (
              <Button size="sm" variant="link" disabled={busy} onClick={() => write(separate())}>
                Separate bars {here.from}–{here.to}
              </Button>
            )}
          </div>
          <ChangesChart
            key={index}
            chart={chart.chart}
            onChart={(next) => write(chart.write(next))}
            bars={here.bars}
            firstBar={here.from}
            meter={song.meter}
            keySpec={song.key}
            bpm={song.bpm}
            swing={song.swing !== undefined}
            marks={marks}
            firstCycle={here.from - 1 + Number(pickup)}
            disabled={busy}
            onSubmit={onCheck}
            qualities={["maj", "min", "7", "m7", "dim7"]}
            idBase={`cf-changes-${index}`}
          />
          <p className="text-sm text-text-2">
            Listen for chord changes. Save the accompaniment rhythm for your arrangement. For two chords in a
            bar, write <code>[Dm7 G7]</code> in Strudel.
          </p>
        </>
      ) : (
        <p className="text-sm text-text-2">
          Keep editing in Strudel. The chart can read a <code>chord("&lt;…&gt;")</code> pattern for all{" "}
          {form.bars} bars or a named pattern for each section of <code>arrange()</code>. Use <code>~</code>{" "}
          for an empty bar.
        </p>
      )}
    </>
  );
}
