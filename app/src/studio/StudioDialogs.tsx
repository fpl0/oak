// The Studio's two small dialogs: "Name this version" (Mod+S) and "Export" (the code as a .js file or to the
// clipboard, with the liner notes as a comment header).
import type { Sketch, SketchVersion } from "@oak/api";
import { Copy, Download } from "lucide-react";
import { useState } from "react";
import { Button } from "../ui/kit/Button.tsx";
import { Dialog } from "../ui/kit/Dialog.tsx";
import { toast } from "../ui/kit/Toast.tsx";
import { focusOnOpen } from "./focus.ts";
import { exportContents, exportFileName, exportText } from "./model.ts";

export function NameVersionDialog({
  answer,
  open,
  next,
  saving,
  failed,
  onClose,
  onSave,
}: {
  answer?: boolean;
  open: boolean;
  /** The number the new version will get. */
  next: number;
  saving: boolean;
  failed: boolean;
  onClose(): void;
  onSave(name: string): void;
}) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Name this version"
      description={
        answer
          ? `Save this answer as v${next}. Name the change and what you hear. For example, “A longer rest gives the return more weight”.`
          : `Saves what is in the editor now as v${next}, with a name you can find again.`
      }
    >
      {failed && (
        <p role="alert" className="mb-3 text-sm text-issue">
          Could not save this version. Your edits and name are still here. Check that Oak is running and try
          saving again.
        </p>
      )}
      {open ? <NameForm next={next} saving={saving} onClose={onClose} onSave={onSave} /> : null}
    </Dialog>
  );
}

function NameForm({
  next,
  saving,
  onClose,
  onSave,
}: {
  next: number;
  saving: boolean;
  onClose(): void;
  onSave(name: string): void;
}) {
  const [name, setName] = useState("");
  const [reason, setReason] = useState("");
  const ok = !saving && name.trim().length > 0;
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (ok) onSave([name.trim(), reason.trim()].filter(Boolean).join("\n"));
      }}
      className="flex flex-col gap-4"
    >
      <label className="flex flex-col gap-1 text-sm">
        <span className="font-medium text-text-2">Name</span>
        <input
          ref={focusOnOpen}
          value={name}
          disabled={saving}
          maxLength={80}
          placeholder={`For example: chorus idea (v${next})`}
          onChange={(e) => setName(e.target.value)}
          className="h-9 rounded-control border border-border bg-surface px-2 text-base text-text"
          data-testid="version-name"
        />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        <span className="font-medium text-text-2">What changed, and why? (optional)</span>
        <textarea
          value={reason}
          disabled={saving}
          maxLength={600}
          rows={3}
          placeholder="I left a beat of silence so the last note sounds like an answer."
          onChange={(e) => setReason(e.target.value)}
          className="min-h-20 rounded-control border border-border bg-surface px-2 py-1.5 text-base text-text"
          data-testid="version-reason"
        />
        <span className="text-xs text-text-2">Find this note under Versions when you listen back.</span>
      </label>
      <div className="flex justify-end gap-2">
        <Button variant="ghost" disabled={saving} onClick={onClose}>
          Cancel
        </Button>
        <Button variant="primary" type="submit" disabled={!ok} loading={saving}>
          Save v{next}
        </Button>
      </div>
    </form>
  );
}

export function ExportDialog({
  open,
  onClose,
  sketch,
  version,
  liner,
  dirty = false,
}: {
  open: boolean;
  onClose(): void;
  sketch: Pick<Sketch, "title">;
  version: SketchVersion | null;
  liner: readonly string[];
  dirty?: boolean;
}) {
  const text = open && version ? exportText(sketch, version, liner) : "";
  const file = version ? exportFileName(sketch.title, version.version) : "";
  const download = () => {
    const url = URL.createObjectURL(new Blob([text], { type: "text/javascript" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = file;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success("Code copied");
    } catch {
      toast.error("The clipboard is not available here", "Select the code and copy it instead.");
    }
  };
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Export code"
      description={
        version
          ? `v${version.version}, the newest saved version. ${exportContents(version.band)} If a part sounds different or is silent elsewhere, choose a sound or kit available there.`
          : "Save a version first."
      }
      className="w-[min(94vw,40rem)]"
    >
      {version ? (
        <div className="flex flex-col gap-3">
          {dirty ? (
            <p
              role="status"
              className="rounded-control border border-border bg-surface-2 px-3 py-2 text-sm text-text-2"
              data-testid="export-dirty-note"
            >
              Unrun edits in the editor are not in this export yet. Press Play or Name version first to
              include them.
            </p>
          ) : null}
          <pre
            className="max-h-72 overflow-auto whitespace-pre-wrap break-words rounded-control border border-border bg-surface-2 p-3 font-mono text-sm"
            data-testid="export-preview"
          >
            {text}
          </pre>
          <div className="flex flex-wrap justify-end gap-2">
            <Button icon={<Copy aria-hidden className="size-4" />} onClick={() => void copy()}>
              Copy
            </Button>
            <Button
              variant="primary"
              icon={<Download aria-hidden className="size-4" />}
              onClick={download}
              data-testid="export-download"
            >
              Download {file}
            </Button>
          </div>
        </div>
      ) : null}
    </Dialog>
  );
}
