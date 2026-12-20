// Maps every capstone to the unit card it sits under on the Course view (`/oak?view=course`), matching how
// checkpoints sit under the last unit they cover. Pure so it can be tested against the real syllabus.
import type { CapstoneMeta, CheckpointMeta, SyllabusDef } from "@oak/content-kit";

/**
 * Returns a map from unit ID to the capstones that open at or follow that unit, in syllabus order.
 * Track capstones anchor inside their own track (checkpoint's last covered unit, else gated lesson's unit,
 * else the track's last unit); core capstones anchor on their gating checkpoint's last covered unit, else
 * their gating lesson's unit, else the last unit preceding them in `defaultOrder`.
 */
export function capstonesByUnit(
  capstones: readonly CapstoneMeta[],
  checkpoints: readonly CheckpointMeta[],
  syllabus: Pick<SyllabusDef, "tracks" | "defaultOrder"> | null | undefined,
): Map<string, CapstoneMeta[]> {
  const out = new Map<string, CapstoneMeta[]>();
  const cpById = new Map(checkpoints.map((c) => [c.id as string, c]));
  const tracks = syllabus?.tracks ?? [];
  const defaultOrder = (syllabus?.defaultOrder ?? []) as readonly string[];

  const add = (unit: string, cap: CapstoneMeta) => {
    const list = out.get(unit) ?? [];
    list.push(cap);
    out.set(unit, list);
  };

  for (const cap of capstones) {
    const track = tracks.find((t) => (t.capstones as readonly string[]).includes(cap.id));
    let unit: string | undefined;

    if (track) {
      const trackCps = new Set<string>(track.checkpoints as readonly string[]);
      const trackUnits = new Set<string>(track.units as readonly string[]);
      const cpId = (cap.opensAfter.checkpoints ?? []).findLast((id) => trackCps.has(id));
      if (cpId) unit = cpById.get(cpId)?.covers.at(-1);
      if (!unit) {
        const lessonId = (cap.opensAfter.lessonsCompleted ?? []).findLast((id) =>
          trackUnits.has(id.split(".")[0] ?? ""),
        );
        if (lessonId) unit = lessonId.split(".")[0];
      }
      unit ??= track.units.at(-1);
    } else {
      const cpId = cap.opensAfter.checkpoints?.at(-1);
      if (cpId) unit = cpById.get(cpId)?.covers.at(-1);
      if (!unit) {
        const lessonId = cap.opensAfter.lessonsCompleted?.at(-1);
        if (lessonId) unit = lessonId.split(".")[0];
      }
      if (!unit) {
        const firstIdx = defaultOrder.findIndex((id) => id.startsWith(`${cap.id}.`));
        for (let i = firstIdx - 1; i >= 0; i--) {
          const item = defaultOrder[i] ?? "";
          if (cpById.has(item)) {
            unit = cpById.get(item)?.covers.at(-1);
            break;
          }
          if (/^U\d+\.L\d+$/.test(item)) {
            unit = item.split(".")[0];
            break;
          }
        }
      }
    }

    if (unit) add(unit, cap);
  }

  return out;
}
