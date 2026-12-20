import { defineDeck, type FactDeck, type LessonId, type SkillId } from "@oak/content-kit";

/** Some later batches introduce a new topic inside the same deck. Keep the deck and pacing intact. */
export function topicDeck({
  topics,
  ...deck
}: FactDeck & { topics: Partial<Record<LessonId, SkillId>> }): FactDeck {
  return defineDeck({
    ...deck,
    cards: deck.cards.map((card) => {
      const skill = card.skill ?? topics[card.gate ?? deck.unlock.lesson];
      return skill ? { ...card, skill } : card;
    }),
  });
}
