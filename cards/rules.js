// Quick how-to-play summaries, one per game, for players who haven't played before.
export const RULES = {
  chunk: {
    name: 'Chunk',
    goal: 'Be the first to play every card in your hand.',
    steps: [
      'Play a card that matches the top card’s <b>color</b>, <b>number</b> or <b>symbol</b>. Wild cards go on anything, and you pick the next color.',
      'Can’t play? Draw one card. If it fits you can play it, otherwise pass.',
      '<b>Skip</b> skips the next player. <b>Reverse</b> flips the direction (with two players it acts as a skip).',
      '<b>+2</b> and <b>+4</b> make the next player take that many cards and lose their turn, unless they stack another card of the same kind on top. Stacks go up to +8.',
      'Down to two cards? Press <b>Chunk!</b> before you play. If someone catches you with one card and no call, you draw two.'
    ]
  },
  spades: {
    name: 'Spades',
    goal: 'Your team (you and the player across from you) is first to the target score.',
    steps: [
      'Everyone gets 13 cards and bids how many tricks they’ll win. Your team’s bids add together. Bid <b>Nil</b> to say you’ll win none.',
      'The leader plays any card. Everyone else must follow that suit if they can. The highest card of the suit led wins the trick, unless a spade is played: spades beat every other suit.',
      'You can’t lead spades until a spade has been played on another suit.',
      'Make your team’s bid and score 10 points per trick bid, plus 1 for each extra trick (a “bag”). Miss it and lose 10 per trick bid. Every 10 bags costs 100 points.',
      'A Nil made is worth 100. A Nil missed costs 100.'
    ]
  },
  president: {
    name: 'President',
    goal: 'Get rid of your cards first to become President. Over 4 hands, finishing higher scores more.',
    steps: [
      'All cards are dealt. Cards rank from 3 (low) up to Ace, and <b>2 is the highest</b>.',
      'The leader plays one card, a pair, three or four of a kind. Each player after must play the <b>same number</b> of cards of a <b>higher</b> rank, or pass.',
      'Once you pass, you’re out until that pile is cleared. When everyone else has passed, the last player to play starts a new pile with anything.',
      'Finishing order sets titles: President, Vice President, Citizens, Vice-Scum and Scum. Scum leads the next hand.',
      'Before each new hand the Scum gives their 2 best cards to the President and gets the President’s 2 worst back. Vice-Scum and VP swap 1. This happens automatically.'
    ]
  },
  'oh-hell': {
    name: 'Oh Hell',
    goal: 'Win exactly the number of tricks you bid, no more and no less.',
    steps: [
      'Hands start at 1 card, grow by one each round up to the biggest hand, then shrink back to 1.',
      'After the deal one card is turned face up. Its suit is <b>trump</b> for that hand.',
      'Everyone bids how many tricks they’ll take. The dealer bids last and <b>can’t</b> pick the number that makes all bids add up to the number of cards, so someone always misses.',
      'Follow the suit that was led if you can. The highest card of that suit wins, unless a trump is played: the highest trump wins.',
      'Hit your bid exactly to score 10 plus your bid. Miss by any amount and score 0. Highest total at the end wins.'
    ]
  },
  bs: {
    name: 'BS',
    goal: 'Be the first to get rid of all your cards.',
    steps: [
      'All cards are dealt. Turns go in order and each turn has a rank to claim, starting with Aces, then 2s, 3s and so on up to Kings, then back to Aces.',
      'On your turn, play 1 to 4 cards <b>face down</b> and say they’re that rank. You can tell the truth or lie, and you must play at least one card.',
      'After each play, anyone has 5 seconds to call <b>BS</b>. The cards are flipped over.',
      'If the player lied, they pick up the whole pile. If they told the truth, the player who called picks it up.',
      'Your last card can still be called, so a lie on your final play can cost you the win.'
    ]
  }
};

export function rulesHTML(id) {
  const rules = RULES[id];
  if (!rules) return '';
  return `<p class="rules-goal"><b>Goal:</b> ${rules.goal}</p><ol class="rules-steps">${rules.steps.map(step => `<li>${step}</li>`).join('')}</ol>`;
}
