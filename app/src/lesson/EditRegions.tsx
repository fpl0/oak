import type { WorkbenchEditor } from "../workbench/Workbench.tsx";

/** Select a live outline, or place the caret in an empty one, without changing the learner's code. */
export function editRegions(editor: WorkbenchEditor) {
  if (!editor.boxed || editor.readOnly || !editor.boxCount) return null;
  if (editor.boxCount > 4)
    return (
      <select
        aria-label="Edit outlined code"
        value=""
        className="h-8 rounded-control border border-control-border bg-control px-2"
        onChange={(e) => {
          if (e.target.value) editor.editBox(Number(e.target.value) - 1);
        }}
      >
        <option disabled value="">
          Edit a gap
        </option>
        {Array.from({ length: editor.boxCount }, (_, i) => (
          <option key={i + 1} value={i + 1}>
            Gap {i + 1}
          </option>
        ))}
      </select>
    );
  return Array.from({ length: editor.boxCount }, (_, i) => (
    <button
      key={i + 1}
      type="button"
      className="min-h-7 px-1 text-link hover:underline"
      onClick={() => editor.editBox(i)}
    >
      {editor.boxCount === 1 ? "Edit outlined code" : `Edit gap ${i + 1}`}
    </button>
  ));
}

/** Checkpoint items share only the selection controls. The lesson guide stays closed. */
export function checkpointEditorHeader(editor: WorkbenchEditor) {
  const controls = editRegions(editor);
  return controls ? (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 border-b border-border bg-surface px-4 py-2 text-sm">
      {controls}
    </div>
  ) : null;
}
