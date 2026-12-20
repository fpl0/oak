import type { CheckpointPlacement } from "@oak/api";

/** Snapshot at hand-in, so re-opening a Coda after later practice still
 * describes what changed then. Older checkpoints have no placement record. */
export function PracticePlacements({
  placements,
  content,
}: {
  placements: CheckpointPlacement[] | undefined;
  content: {
    families: readonly { id: string; title: string }[];
    skills: { nodes: readonly { id: string; name: string }[] };
  } | null;
}) {
  if (!placements?.length || !content) return null;
  const rows = placements.flatMap((p) => {
    const family = content.families.find((f) => f.id === p.familyId);
    if (!family) return [];
    const questions = p.items === 1 ? "question" : "questions";
    return [
      <li key={p.familyId}>
        {family.title} moved from level {p.from} to {p.to} after {p.items} checkpoint{" "}
        {p.retest ? "retest " : ""}
        {questions}.
      </li>,
    ];
  });
  if (!rows.length) return null;
  const skills = new Set<string>(placements.flatMap((p) => p.provisional));
  const names = content.skills.nodes.filter((s) => skills.has(s.id)).map((s) => s.name);
  return (
    <section aria-label="Practice levels" className="text-sm text-text-2" data-testid="practice-placements">
      <h2 className="font-semibold text-text">Practice levels</h2>
      <ul className="mt-1 flex flex-col gap-1">{rows}</ul>
      {names.length > 0 && (
        <p className="mt-1">
          <strong>Provisional</strong> · {names.join(" · ")}. Confirm{" "}
          {names.length === 1 ? "this skill" : "each skill"} with at least 85% on first tries in a set on a
          later day.
        </p>
      )}
    </section>
  );
}
