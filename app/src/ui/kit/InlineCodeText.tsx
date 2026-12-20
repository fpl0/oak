import type { ReactNode } from "react";

/** Punctuation that closes on the word before it: it hugs a code span instead of standing after its padding. */
const CLOSING = /^[.,;:!?)\]”’]+/u;

/**
 * A syllabus line with `code` spans (lesson objectives name tools: "`const` pattern variables"). Punctuation right
 * after a span ("written `bd`.") sits against the chip and never wraps to a line of its own: the chip's right padding
 * is trimmed and the two are kept together, so it does not read as "written bd ." on a card.
 */
export function InlineCodeText({ text }: { text: string }) {
  const parts = text.split("`");
  const out: ReactNode[] = [];
  let carry = "";
  parts.forEach((p, i) => {
    if (i % 2 === 0) {
      const rest = p.slice(carry.length);
      carry = "";
      if (rest) out.push(<span key={i}>{rest}</span>);
      return;
    }
    const punct = CLOSING.exec(parts[i + 1] ?? "")?.[0] ?? "";
    carry = punct;
    if (!punct) {
      out.push(
        <code key={i} className="rounded bg-surface-2 px-1 font-mono text-[0.85em]">
          {p}
        </code>,
      );
      return;
    }
    out.push(
      <span key={i} className="whitespace-nowrap">
        <code className="rounded bg-surface-2 pr-0.5 pl-1 font-mono text-[0.85em]">{p}</code>
        {punct}
      </span>,
    );
  });
  return <>{out}</>;
}
