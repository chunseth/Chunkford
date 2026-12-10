import { randomInt } from 'node:crypto';

// A card is a short string: suit letter then rank number, e.g. 'S14' is the ace of spades.
export const SUITS = ['S', 'H', 'D', 'C'];
export const suit = card => card[0];
export const rank = card => Number(card.slice(1));

export function makeDeck() {
  const deck = [];
  for (const s of SUITS) for (let r = 2; r <= 14; r++) deck.push(s + r);
  return deck;
}

export function shuffle(cards) {
  for (let i = cards.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  return cards;
}

export function sortHand(hand, suitOrder = ['S', 'H', 'C', 'D']) {
  return hand.sort((a, b) => suitOrder.indexOf(suit(a)) - suitOrder.indexOf(suit(b)) || rank(a) - rank(b));
}
