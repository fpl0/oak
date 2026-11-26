import { FELT_NOTE_STATUSES, type FeltNote } from "@oak/api";
import { useState } from "react";
import { useFeltNotes, useFeltNoteUpdate } from "../../../lib/queries.ts";
import { Select } from "../../../ui/kit/Field.tsx";
import { QueryView } from "../../../ui/kit/QueryState.tsx";
import { toast } from "../../../ui/kit/Toast.tsx";

const LABELS = { open: "Open", fixed: "Fixed", wontfix: "Won't fix" };

export function visibleNotes(notes: readonly FeltNote[], openOnly = true): FeltNote[] {
  return notes
    .filter((n) => !openOnly || n.status === "open")
    .sort((a, b) => b.at.localeCompare(a.at) || b.id - a.id);
}

function NoteRow({ note }: { note: FeltNote }) {
  const update = useFeltNoteUpdate();
  return (
    <article className="min-w-0 rounded-card border border-border bg-surface p-4">
      <time dateTime={note.at} className="text-sm text-text-2">
        {new Date(note.at).toLocaleString()}
      </time>
      <p className="mt-2 whitespace-pre-wrap break-words">{note.note}</p>
      <p className="mt-1 break-words text-sm text-text-2">
        {[note.route, note.subjectTitle].filter(Boolean).join(" · ")}
      </p>
      <div className="mt-3 flex items-center gap-2 text-sm">
        <label htmlFor={`felt-note-${note.id}`}>Status</label>
        <Select<FeltNote["status"]>
          id={`felt-note-${note.id}`}
          value={note.status}
          options={FELT_NOTE_STATUSES.map((value) => ({ value, label: LABELS[value] }))}
          disabled={update.isPending}
          onChange={(status) =>
            update.mutate(
              { params: { id: String(note.id) }, body: { status } },
              { onError: (error) => toast.error("Status not saved", error.message) },
            )
          }
        />
      </div>
      <details className="mt-3 text-sm">
        <summary className="cursor-pointer text-text-2">Details</summary>
        <div className="mt-2 flex flex-col gap-3">
          {note.code !== null && (
            <div>
              <h4>Your code</h4>
              <pre className="overflow-auto whitespace-pre-wrap break-words">{note.code}</pre>
            </div>
          )}
          {note.lastResult !== null && (
            <div>
              <h4>The last check</h4>
              <pre className="overflow-auto whitespace-pre-wrap break-words">
                {JSON.stringify(note.lastResult, null, 2)}
              </pre>
            </div>
          )}
          {note.context !== null && (
            <div>
              <h4>Context</h4>
              <pre className="overflow-auto whitespace-pre-wrap break-words">
                {JSON.stringify(note.context, null, 2)}
              </pre>
            </div>
          )}
          {note.errors.length > 0 && (
            <div>
              <h4>Errors</h4>
              <ul className="list-inside list-disc whitespace-pre-wrap break-words">
                {note.errors.map((error, index) => (
                  <li key={`${index}:${error}`}>{error}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </details>
    </article>
  );
}

export function NotesList() {
  const query = useFeltNotes();
  const [openOnly, setOpenOnly] = useState(true);
  return (
    <section aria-label="Felt off notes" className="flex min-w-0 flex-col gap-3">
      <h3 className="text-h3">Felt off notes</h3>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={openOnly} onChange={(event) => setOpenOnly(event.target.checked)} />
        Open only
      </label>
      <QueryView query={query}>
        {({ items }) => {
          const notes = visibleNotes(items, openOnly);
          return notes.length ? (
            notes.map((note) => <NoteRow key={note.id} note={note} />)
          ) : (
            <p className="text-sm text-text-2">
              {items.length ? "No open notes." : "No notes yet. Press ⌘⇧O whenever something feels off."}
            </p>
          );
        }}
      </QueryView>
    </section>
  );
}
