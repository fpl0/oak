import type { TermEntry } from "@oak/content-kit";
import { lazy, type ReactNode, Suspense, useId, useRef, useState } from "react";
import { contrastTerms } from "./word-pairs.ts";

const WordAudio = lazy(() => import("./WordAudio.tsx"));

/** Keep definitions available on touch screens and from the keyboard. The
 * inline version also fits inside a paragraph in authored lesson prose. */
export function Words({
  terms,
  lesson,
  children,
}: {
  terms: TermEntry[];
  lesson?: string;
  children?: ReactNode;
}) {
  const [picked, setPicked] = useState<TermEntry | "test" | null>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const region = useId();
  const ids = lesson ? contrastTerms[lesson] : null;
  const pair = ids?.map((id) => terms.find((t) => t.id === `term.${id}`));
  const canTry = !!pair && pair.every(Boolean);
  const control = (pick: TermEntry | "test") => {
    const active = picked === pick;
    const label = pick === "test" ? (active ? "Back to words" : "Name it by ear") : (children ?? pick.term);
    return (
      <button
        type="button"
        className={
          pick === "test"
            ? "font-medium text-link underline underline-offset-2"
            : "font-medium text-text underline decoration-dotted underline-offset-4 aria-expanded:text-accent"
        }
        aria-expanded={active}
        aria-controls={active ? region : undefined}
        onClick={(event) => {
          trigger.current = event.currentTarget;
          setPicked(active ? null : pick);
        }}
      >
        {label}
      </button>
    );
  };
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: Escape closes an inline explanation from any child control.
    <span
      className={lesson ? "block text-text-2" : undefined}
      onKeyDown={(e) => {
        if (e.key === "Escape" && picked) {
          e.preventDefault();
          e.stopPropagation();
          setPicked(null);
          trigger.current?.focus();
        }
      }}
    >
      {picked !== "test" && (
        <>
          {lesson && "Words you met · "}
          {terms.map((term, i) => (
            <span key={term.id}>
              {i ? ", " : ""}
              {control(term)}
            </span>
          ))}
          {canTry && " · "}
        </>
      )}
      {canTry && control("test")}
      {picked && (
        <span
          id={region}
          className="my-1 block rounded-control border border-border bg-control p-2 text-sm text-text"
        >
          {picked !== "test" && (
            <span role="definition">
              <strong>{picked.term}</strong> · {picked.definition}
            </span>
          )}
          <Suspense
            fallback={
              <span className="block text-text-2" role="status">
                Preparing sound…
              </span>
            }
          >
            {picked === "test" && pair && lesson ? (
              <WordAudio key={lesson} lesson={lesson} terms={pair as TermEntry[]} />
            ) : (
              picked !== "test" && <WordAudio key={picked.id} terms={[picked]} />
            )}
          </Suspense>
        </span>
      )}
    </span>
  );
}
