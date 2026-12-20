import { type FactDeck, factSkill } from "@oak/api";

/** Whether any card in `deck` belongs to `leaf` (ignoring foreign or missing leaf query params). */
export function deckHasLeaf(deck: FactDeck, leaf: string | undefined): boolean {
  return !!leaf && deck.cards.some((card) => factSkill(deck, card) === leaf);
}

/** Free practice uses the same lesson boundaries as the deck and each later card. */
export function practiceCards(
  deck: FactDeck,
  completed: (lesson: string) => boolean,
  leaf?: string,
): string[] {
  if (!completed(deck.unlock.lesson)) return [];
  return deck.cards
    .filter((card) => (!leaf || factSkill(deck, card) === leaf) && (!card.gate || completed(card.gate)))
    .map((card) => card.id);
}

/** A different starting point each visit, then short sets without repeats. */
export function cardSets(cards: readonly string[], random = Math.random): string[][] {
  const shuffled = [...cards];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j] as string, shuffled[i] as string];
  }
  const sets: string[][] = [];
  while (shuffled.length) sets.push(shuffled.splice(0, 5));
  return sets;
}
