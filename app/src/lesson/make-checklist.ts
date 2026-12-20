import type { Exercise, GradeResult } from "@oak/api";

export type MakeExercise = Extract<Exercise, { kind: "code-make" | "compose-brief" }>;

export interface MakeRow {
  id: string;
  label: string;
  required: boolean;
  /** No result for this code yet, or a checklist on a blind checkpoint. */
  ok: boolean | undefined;
  detail: string | null;
}

type State = "pending" | "met" | "open" | "silent" | "unchanged" | "error";
export interface MakeChecklistModel {
  required: MakeRow[];
  optional: MakeRow[];
  state: State;
  length: string | null;
}

/**
 * The grade of the learner's own code decides the brief, not the number of
 * ticks or a rounded score. A starter may meet every row and still need
 * changing. An optional row can add evidence, but missing it never costs a pass.
 * See gradeRubricPiece, evaluateRubric and CourseService.#rubricEvidence.
 */
export function makeChecklist(ex: MakeExercise, result: GradeResult | null): MakeChecklistModel {
  const rules: Pick<MakeRow, "id" | "label" | "required">[] = [...ex.rubric];
  if (ex.kind === "compose-brief" && ex.minDurationSec !== undefined)
    rules.push({ id: "min-duration", label: `At least ${ex.minDurationSec} s long`, required: true });
  const rows = rules.flatMap(({ id, label, required }, i): MakeRow[] => {
    const row = result?.rubric?.find((r) => r.ruleId === id);
    const detail = row?.diag?.params?.detail;
    const rule = ex.rubric[i];
    // Both conditions are needed for the same skill. Show progress on each
    // separately without awarding two pieces of evidence for the same work.
    if (rule?.rule === "custom" && rule.fn === "control-set" && rule.params?.waveParts === true) {
      const met = String(row?.diag?.params?.matches ?? "").split(",");
      return [
        { key: "waves", label: "Give the bass and the riff at least two audible harmonics each" },
        {
          key: "partials",
          label: "Use a `.partials()` list with at least two audible harmonics on the bass or riff",
        },
      ].map(({ key, label }) => {
        const ok = row === undefined ? undefined : row.ok || met.includes(key);
        return {
          id: `${id}-${key}`,
          label,
          required,
          ok,
          detail: ok === false && typeof detail === "string" ? detail.trim() || null : null,
        };
      });
    }
    return [
      {
        id,
        label,
        required,
        ok: row?.ok,
        detail: required && row?.ok === false && typeof detail === "string" ? detail.trim() || null : null,
      },
    ];
  });
  const required = rows.filter((r) => r.required);
  const optional = rows.filter((r) => !r.required);
  let length: string | null = null;
  if (ex.kind === "code-make") {
    const [min, max] = ex.bars;
    length = min === max ? `${min} ${min === 1 ? "bar" : "bars"}` : `${min}–${max} bars`;
  }
  let state: State = "pending";
  if (result?.status === "error") state = "error";
  else if (result?.diagnostics.some((d) => d.id === "make.silent")) state = "silent";
  else if (result?.diagnostics.some((d) => d.id === "make.unchanged")) state = "unchanged";
  else if (result?.status === "pass" && required.every((r) => r.ok === true)) state = "met";
  else if (result) state = "open";
  return { required, optional, state, length };
}

/** A lesson Make is a non-blocking brief. Checkpoints grade at hand-in instead. */
export function makeStatus(list: MakeChecklistModel, tried: boolean): string | null {
  switch (list.state) {
    case "pending":
    case "error":
      return null;
    case "met":
      return "Brief met. Listen back and keep the version you like.";
    case "unchanged":
      return "This matches the starter. Change something you can hear to make it yours.";
    case "silent":
      return "Your part is silent. Add a sound and press Play.";
    case "open": {
      const detail = tried && list.required.find((r) => r.detail)?.detail;
      return detail ? detail.replace(/([^.!?])$/, "$1.") : "You can save a work in progress.";
    }
  }
}
