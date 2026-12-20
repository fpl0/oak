import { useRef, useState } from "react";
import { errorWords } from "../lib/error-words.ts";
import { useFeltNote } from "../lib/queries.ts";
import { useHotkeys } from "../ui/keys/KeymapProvider.tsx";
import { Button } from "../ui/kit/Button.tsx";
import { Dialog } from "../ui/kit/Dialog.tsx";
import { toast } from "../ui/kit/Toast.tsx";
import { buildFeltNote, type CaptureInput, contextSummary } from "./capture.ts";
import { useFeltOff } from "./store.ts";

export function FeltOffDialog() {
  const open = useFeltOff((s) => s.open);
  const context = useFeltOff((s) => s.context);
  return open && context ? <NoteDialog context={context} /> : null;
}

function NoteDialog({ context }: { context: Omit<CaptureInput, "note"> }) {
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const pending = useRef(false);
  const mutation = useFeltNote();
  const close = () => {
    if (!pending.current) useFeltOff.getState().setOpen(false);
  };
  const save = async () => {
    if (!note.trim() || pending.current) return;
    pending.current = true;
    setSaving(true);
    try {
      await mutation.mutateAsync({ body: buildFeltNote({ ...context, note }) });
      setNote("");
      useFeltOff.getState().setOpen(false);
      toast.success("Saved on this device. Find it in Settings → Notes and reports.");
    } catch (error) {
      toast.error("Not saved", error instanceof Error ? error.message : errorWords(error));
    } finally {
      pending.current = false;
      setSaving(false);
    }
  };
  useHotkeys([
    {
      id: "felt-off-save",
      keys: "Mod+Enter",
      scope: "global",
      allowInInput: true,
      allowInModal: true,
      description: "Save note",
      run: () => void save(),
    },
  ]);
  return (
    <Dialog
      open
      onClose={close}
      title="What felt off?"
      footer={
        <>
          <Button variant="ghost" onClick={close} disabled={saving}>
            Cancel
          </Button>
          <Button variant="primary" onClick={() => void save()} disabled={!note.trim()} loading={saving}>
            Save
          </Button>
        </>
      }
    >
      <textarea
        aria-label="What felt off?"
        data-autofocus
        placeholder="One sentence is enough"
        rows={3}
        maxLength={2000}
        value={note}
        onChange={(event) => setNote(event.target.value)}
        className="w-full resize-y rounded-control border border-control-border bg-control p-2 text-text"
      />
      <p className="mt-2 text-sm text-text-2">Attached: {contextSummary(context)}</p>
    </Dialog>
  );
}
