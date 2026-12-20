import type { TranscriptionDetail } from "@oak/api";
import type { NEvent } from "@oak/content-kit";
import { useEffect, useMemo, useRef, useState } from "react";
import { editableEditor } from "../../lib/editors.ts";
import { Button } from "../../ui/kit/Button.tsx";
import { handChords, samePlayedNotes } from "../../workbench/hand-chords.ts";
import type { Recording } from "./catalog.ts";
import { partOf } from "./check.ts";
import { readTake } from "./read.ts";

/** This action only receives the learner's chord events. No letter or pitch
 * from the reference can be copied into an editable line this way. */
export function WriteVoicing({
  code,
  mine,
  editorId,
  recording,
  project,
  onEdit,
}: {
  code: string;
  mine: NEvent[];
  editorId: string;
  recording: Recording;
  project: TranscriptionDetail;
  onEdit(): void;
}) {
  const change = useMemo(() => handChords(code, mine, project.key), [code, mine, project.key]);
  const pending = useRef<AbortController | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState(false);
  useEffect(
    () => () => {
      pending.current?.abort();
    },
    [],
  );
  const expand = async () => {
    if (!change || pending.current) return;
    const ctrl = new AbortController();
    pending.current = ctrl;
    setBusy(true);
    setProblem(false);
    try {
      const after = await readTake(recording, ctrl.signal, change.code, project);
      if (ctrl.signal.aborted) return;
      if (!samePlayedNotes(mine, partOf(after, "chords"))) throw Error();
      const editor = editableEditor(editorId);
      if (!editor || editor.disposed || editor.getCode() !== code) throw Error();
      onEdit();
      editor.setCode(change.code, { undoable: true });
      editor.view.focus();
    } catch {
      if (!ctrl.signal.aborted) setProblem(true);
    } finally {
      if (!ctrl.signal.aborted) setBusy(false);
      pending.current = null;
    }
  };
  return (
    <div className="space-y-2 rounded-control border border-border p-2 text-text-2">
      <p>
        <code>.voicing()</code> chooses the notes for each chord. A chord name can fit even when the number of
        notes or the octaves differ.
      </p>
      {change && !problem ? (
        <>
          <Button size="sm" disabled={busy} onClick={() => void expand()}>
            {busy ? "Checking the sound…" : "Write out my voicings"}
          </Button>
          <p>
            Keep your pitches as editable notes, lowest first. Try taking one out, listen, then undo to
            compare.
          </p>
        </>
      ) : (
        <p role="status">
          {problem ? "Couldn’t keep exactly the same sound. Your code is unchanged. " : ""}Try two notes
          inside brackets, separated by a comma. Keep just the pitches you hear.
        </p>
      )}
    </div>
  );
}
