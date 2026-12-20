import { describe, expect, mock, test } from "bun:test";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { decks } from "../../../content/families.ts";
import { syllabus } from "../../../content/syllabus.ts";
import type { DrillData } from "./use-drill-data.ts";

mock.module("@tanstack/react-router", () => ({
  Link: ({ children, className }: { children?: ReactNode; className?: string }) => (
    <a href="#mock" className={className}>
      {children}
    </a>
  ),
  useNavigate: () => () => Promise.resolve(),
}));
mock.module("./FactSet.tsx", () => ({ FactSet: () => null }));

const { CardPractice } = await import("./CardPractice.tsx");

describe("CardPractice", () => {
  test("shows the human lesson title instead of the raw lesson ID when a deck is locked", () => {
    const deck = decks.find((d) => d.unlock.lesson === "U03.L02") ?? decks[0];
    if (!deck) throw new Error("expected at least one deck");
    const expectedTitle = syllabus.units
      .flatMap((u) => u.lessons)
      .find((l) => l.id === deck.unlock.lesson)?.title;
    expect(expectedTitle).toBeTruthy();

    const data = {
      content: { decks, syllabus },
      completed: new Set<string>(),
    } as unknown as DrillData;

    const html = renderToStaticMarkup(<CardPractice data={data} deckId={deck.id} leaf={undefined} />);
    expect(html).toContain(`These cards open after “${expectedTitle}”.`);
    expect(html).not.toContain(deck.unlock.lesson);
  });
});
