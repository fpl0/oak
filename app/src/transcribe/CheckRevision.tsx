import type { SongStage } from "./song.ts";

export type Revision = { stage: SongStage; part: number | null };
function keyOf({ stage, part }: Revision) {
  return `${stage}-${part ?? "all"}`;
}

export function CheckRevision({
  level,
  spans,
  value,
  dirty,
  busy,
  choose,
}: {
  level: 5 | 6 | 8;
  spans: readonly (readonly [number, number])[];
  value: Revision | null;
  dirty: boolean;
  busy: boolean;
  choose(part: Revision | null): void;
}) {
  const options: { target: Revision; label: string }[] = [];
  for (const stage of ["melody", "bass", "changes"] as const) {
    const name = stage === "melody" ? "Melody" : stage === "bass" ? "Bass" : "Changes";
    if (stage !== "melody" && level !== 8) {
      if (level === 6) options.push({ target: { stage, part: null }, label: `${name} · whole tune` });
      continue;
    }
    const partName = level === 5 ? "Phrase" : level === 6 ? "Line" : name;
    spans.forEach(([a, b], i) => {
      options.push({ target: { stage, part: i + 1 }, label: `${partName} ${i + 1} · bars ${a}–${b}` });
    });
  }
  return (
    <div className="flex flex-col gap-1 text-sm">
      <label className="flex flex-col gap-1 font-medium">
        Recheck a part
        <select
          className="min-w-0 rounded-control border border-border bg-control px-2 py-1 text-text"
          disabled={busy}
          value={value ? keyOf(value) : ""}
          onChange={(e) =>
            choose(options.find((o) => keyOf(o.target) === e.currentTarget.value)?.target ?? null)
          }
        >
          <option value="">Choose what to check</option>
          {options.map(({ label, target }) => (
            <option key={keyOf(target)} value={keyOf(target)}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <p className="text-text-2">
        {dirty ? "You have edits. " : ""}Checking saves the full draft as a new version and scores just the
        part you choose. Your earlier results stay in place.
      </p>
    </div>
  );
}
