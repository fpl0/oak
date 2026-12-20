import { Check, CircleDashed, Lightbulb } from "lucide-react";
import { InlineMd } from "./frame.tsx";
import { type MakeChecklistModel, type MakeRow, makeStatus } from "./make-checklist.ts";

function Rows({ required, rows }: { required: boolean; rows: MakeRow[] }) {
  if (!rows.length) return null;
  return (
    <ul
      className="mt-1.5 flex flex-col gap-1.5"
      aria-label={required ? "Required for the brief" : "Optional ideas"}
    >
      {rows.map((row) => {
        const Icon = row.ok ? Check : required ? CircleDashed : Lightbulb;
        return (
          <li
            key={row.id}
            className="flex items-start gap-2 text-sm"
            data-rule={row.id}
            data-required={required}
            data-ok={row.ok === undefined ? undefined : row.ok ? "1" : "0"}
          >
            <Icon
              aria-hidden
              className={`mt-0.5 size-4 shrink-0 ${row.ok ? "text-accent" : "text-text-3"}`}
            />
            <span className="wrap-anywhere">
              <InlineMd text={row.label} />
              {row.ok && <span className="sr-only">, done</span>}
              {required && row.ok === false && <span className="sr-only">, still open</span>}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

export function MakeChecklist({
  list,
  tried,
  unavailable,
  lesson,
}: {
  list: MakeChecklistModel;
  tried: boolean;
  unavailable: boolean;
  lesson: boolean;
}) {
  const status = unavailable
    ? "Oak couldn’t check this version. Press Play to retry or save your work."
    : makeStatus(list, tried);
  return (
    <section aria-label="What the Make asks for" data-testid="make-checklist" data-state={list.state}>
      <h3 className="flex items-baseline justify-between gap-2 font-sans text-sm font-medium">
        {list.required.length > 0 ? "Required for the brief" : "Your brief"}
        {list.length && <span className="font-normal text-text-2">{list.length}</span>}
      </h3>
      <Rows required rows={list.required} />
      {lesson && (
        <p
          role="status"
          aria-atomic="true"
          className={`mt-1.5 min-h-5 text-sm ${list.state === "met" ? "font-medium text-accent" : "text-text-2"}`}
          data-testid="make-status"
        >
          {status && <InlineMd text={status} />}
        </p>
      )}
      {list.optional.length > 0 && (
        <div className="mt-3 border-t border-border pt-2.5">
          <h3 className="font-sans text-sm font-medium">Optional ideas</h3>
          <Rows required={false} rows={list.optional} />
        </div>
      )}
    </section>
  );
}
