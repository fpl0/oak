import { hashSeed, mulberry32 } from "@oak/content-kit";
import { Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { buttonClass } from "../ui/kit/Button.tsx";
import { EmptyState, PageHeader } from "../ui/kit/basics.tsx";
import { cardSets, deckHasLeaf, practiceCards } from "./card-practice.ts";
import { FactSet } from "./FactSet.tsx";
import { titlesOf } from "./model.ts";
import { FACT_ROUND_KEY } from "./review-storage.ts";
import type { DrillData } from "./use-drill-data.ts";

/** Recheck gates on a direct link as well as a click through the map or Practice. */
export function CardPractice({
  data,
  deckId,
  leaf,
  visit = null,
}: {
  data: DrillData;
  deckId: string;
  leaf: string | undefined;
  visit?: string | null;
}) {
  const deck = data.content.decks.find((d) => d.id === deckId);
  const knownLeaf = !!deck && deckHasLeaf(deck, leaf);
  const cards = deck ? practiceCards(deck, (id) => data.completed.has(id), knownLeaf ? leaf : undefined) : [];
  const sitting = visit ? `practice:${visit}:${deckId}:${hashSeed(...cards)}` : null;
  const fromOak = knownLeaf;
  const back =
    fromOak && leaf
      ? { to: "/oak" as const, search: { view: "tree" as const, leaf } }
      : { to: "/practice" as const, search: {} };
  const label = fromOak ? "Back to the Oak" : "Back to Practice";
  const exit = (
    <Link {...back} className={buttonClass("ghost")}>
      {label}
    </Link>
  );
  const navigate = useNavigate();
  if (!deck || !cards.length) {
    const lessonTitle = deck ? titlesOf(data).lessons.get(deck.unlock.lesson) : undefined;
    return (
      <EmptyState title={deck?.title ?? "Unknown card deck"} action={exit}>
        {deck
          ? knownLeaf
            ? "No cards for this skill are open in this deck yet."
            : `These cards open after ${lessonTitle ? `“${lessonTitle}”` : deck.unlock.lesson}.`
          : "There is no card deck at this address."}
      </EmptyState>
    );
  }
  return (
    <>
      <PageHeader
        title={deck.title}
        sub="Try each card from memory. You can flip it or try again. Your review dates and progress stay the same."
        actions={exit}
      />
      <Rounds
        key={sitting ?? cards.join(",")}
        sitting={sitting}
        data={data}
        cards={cards}
        exitLabel={label}
        onExit={() => void navigate(back)}
      />
    </>
  );
}

function Rounds({
  data,
  sitting,
  cards,
  exitLabel,
  onExit,
}: {
  data: DrillData;
  sitting: string | null;
  cards: string[];
  exitLabel: string;
  onExit: () => void;
}) {
  // The navigation entry survives a refresh, while a new visit shuffles afresh.
  const [sets] = useState(() => cardSets(cards, sitting ? mulberry32(hashSeed(sitting)) : Math.random));
  const [index, setIndex] = useState(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(FACT_ROUND_KEY) ?? "null");
      if (sitting && saved?.sitting === sitting && Number.isInteger(saved.index) && sets[saved.index])
        return Number(saved.index);
    } catch {
      // Private or blocked storage starts a fresh practice round.
    }
    return 0;
  });
  const more = sets[index + 1];
  return (
    <FactSet
      key={index}
      practice
      sittingId={sitting}
      data={data}
      cardIds={sets[index] ?? []}
      doneLabel={more ? "Next set" : exitLabel}
      onDone={() => {
        if (!more) return onExit();
        if (sitting) {
          try {
            sessionStorage.setItem(FACT_ROUND_KEY, JSON.stringify({ sitting, index: index + 1 }));
          } catch {
            // Practice still works without storage.
          }
        }
        setIndex(index + 1);
      }}
    />
  );
}
