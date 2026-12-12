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
  },
  'liars-dice': {
    name: 'Liar’s Dice',
    goal: 'Be the last player with dice left.',
    steps: [
      'Everyone rolls 5 dice and keeps them hidden. Only you can see yours.',
      'Take turns bidding how many dice of one face are on the <b>whole table</b>, like “four 5s”. <b>1s are wild</b>: they count as every face.',
      'Each bid must go higher: raise the count, or keep the count and pick a higher face.',
      'Instead of bidding, call <b>Liar!</b> on the last bid. All dice are shown. If there are fewer than bid, the bidder loses a die. Otherwise you do.',
      'Or call <b>Spot on</b> if you think the bid is exactly right. Right, and you win back a die. Wrong, and you lose one.'
    ]
  },
  bunco: {
    name: 'Bunco',
    goal: 'Win the most rounds out of six.',
    steps: [
      'Players sit at tables of four. The player across from you is your partner for the round. Bots fill any empty seats.',
      'Each round has a number, 1 through 6. Roll three dice: each die showing that number scores 1 point for your team.',
      'Three of a kind scores 5. Three of the round’s number is a <b>Bunco</b>, worth 21.',
      'Keep rolling while you score. A roll with no points passes the dice to the next player.',
      'The round ends when a team at the <b>head table</b> reaches 21. Winning teams move up a table, and everyone gets a new partner.'
    ]
  },
  'pass-the-chunk': {
    name: 'Pass the Chunk',
    goal: 'Be the last player holding chips. You win the middle.',
    steps: [
      'Everyone starts with 3 chips.',
      'On your turn roll one die per chip you hold, up to 3.',
      'For each die: <b>1 or 2</b> passes a chip to the player on your left, <b>3 or 4</b> to your right, <b>5</b> puts it in the middle, and <b>6</b> keeps it.',
      'Out of chips? You skip your turns but you’re still in, because chips can come back to you.',
      'When only one player has chips, they win and take everything in the middle.'
    ]
  },
  farkle: {
    name: 'Farkle',
    goal: 'Be the first to bank 10,000 points.',
    steps: [
      'Roll six dice. Tap the scoring dice you want to keep: <b>1</b> = 100, <b>5</b> = 50, three of a kind = 100 × the face (three 1s = 1,000), four of a kind = 1,000, five = 2,000, six = 3,000. A 1–6 straight or three pairs = 1,500.',
      'Then <b>roll</b> the rest to add more, or <b>bank</b> your points for the turn.',
      'If a roll has nothing that scores, that’s a <b>farkle</b>: you lose the points from this turn.',
      'Score with all six dice and you get <b>hot dice</b>: roll all six again and keep going.',
      'Your first bank must be at least 500. When someone reaches 10,000, everyone else gets one last turn.'
    ]
  },
  yacht: {
    name: 'Yacht',
    goal: 'Get the highest total on your score card.',
    steps: [
      'Each turn roll five dice up to three times. Tap dice to <b>hold</b> them between rolls.',
      'Then score the dice in one empty box. Every box is used once, so after 12 turns your card is full.',
      '<b>Ones to Sixes</b> score the dice showing that face. Get 63 or more in those six and earn a 35 bonus.',
      '<b>Choice</b> is the total of all dice. <b>Four of a kind</b> scores those four dice. <b>Full house</b> (three plus two) scores all five.',
      '<b>Small straight</b> (4 in a row) is 15, <b>big straight</b> (5 in a row) is 30, and a <b>Yacht</b> (five of a kind) is 50. You can score 0 in a box if nothing fits.'
    ]
  },
  dutch: {
    name: 'Dutch',
    goal: 'End with the lowest total in your four cards.',
    steps: [
      'Everyone gets four cards face down in a 2×2 grid. At the start you get a few seconds to look at your <b>bottom two</b>. Remember them, because they flip back over.',
      'Cards score: <b>King 0</b>, Ace 1, 2–10 face value, Jack and Queen 10.',
      'On your turn draw from the stock or take the top discard. Swap it with any card in your grid (the old card goes on the discard), or throw a card from the stock straight onto the discard.',
      'Throw away a card you just drew to use its power: <b>7 or 8</b> look at one of your cards, <b>9 or 10</b> look at someone else’s, <b>Jack or Queen</b> swap one of yours with someone else’s without looking.',
      'Think you’re lowest? Call <b>Dutch</b> instead of drawing (after the first lap). Everyone else gets one more turn and the caller’s cards are locked. Then all cards flip and the lowest total wins.'
    ]
  },
  imposter: {
    name: 'Imposter',
    goal: 'Everyone shares a secret word except the imposter. Catch the imposter, or, as the imposter, don’t get caught.',
    steps: [
      'Everyone sees the same secret word and its category, except the <b>imposter</b>, who only sees the category. Bigger tables have more: <b>2 imposters</b> for 7–9 players, <b>3</b> for 10–12 and <b>4</b> for 13 or more. Imposters don’t know who the others are.',
      'Take turns giving a <b>one-word clue</b> for the word. Show you know it without making it easy for the imposter to work out.',
      'After the clues, everyone votes for who they think an imposter is. The votes are shown <b>one player at a time</b>, and the most-voted player is <b>out</b>. A <b>tie</b> puts nobody out.',
      'There’s one vote for each imposter, so the table has to catch them all, with no misses. After each vote the players still in give <b>one more clue</b> each, then vote again.',
      'A caught imposter gets <b>one guess</b> at the word. A right guess wins it for the imposters.',
      'With <b>decoy word</b> on, the imposter gets a different word from the same category and doesn’t know they’re the imposter. The host can also type the table’s own custom words.'
    ]
  },
  chunkergories: {
    name: 'Chunkergories',
    goal: 'Score the most points by thinking of answers nobody else does.',
    steps: [
      'Each round everyone gets the same <b>letter</b> and the same list of <b>10 categories</b>. You have two minutes to write one answer per category that starts with that letter.',
      'A leading “the”, “a” or “an” doesn’t count, so “The Rock” works for R.',
      'Press <b>I’m done</b> when you’ve written all you can. Once everyone is done the list closes early.',
      'Then every answer is shown. Tap 👎 on any answer that doesn’t fit its category. If more than half of the other players vote it out, it scores nothing.',
      'Each answer that starts with the letter, isn’t voted out and doesn’t <b>match</b> anyone else’s scores 1 point. Matching answers score nothing for everyone who wrote them.',
      'Play 1, 3 or 5 rounds. Most points wins.'
    ]
  },
  chuggle: {
    name: 'Chuggle',
    goal: 'Score the most points over three rounds of word hunting.',
    steps: [
      'Everyone gets the same grid of letters and three minutes to find words in it. Up to four players get a 4×4 grid; five or more get a bigger 5×5 one.',
      'A word is a chain of <b>touching</b> letters: side to side, up and down, or diagonal. Each letter can be used once per word. <b>Qu</b> is one tile.',
      '<b>Swipe</b> across the letters, or tap them one at a time and tap the last one again. You can also type the word and press Enter.',
      'Words need 3 letters (4 on the 5×5 grid) and have to be in the word list. Your words stay secret until time runs out.',
      'Then a word that <b>more than one player</b> found scores nothing. The rest score by length: 3–4 letters 1, 5 letters 2, 6 letters 3, 7 letters 5, and 8 or more 11.'
    ]
  },
  chunknames: {
    name: 'Chunknames',
    goal: 'Lead your team to all its words on the board before the other team finds theirs.',
    steps: [
      'Players split into <b>Orange</b> and <b>Teal</b> by alternating seats. The first player on each team is the <b>clue giver</b> and sees the key: which of the 25 words are Orange, Teal, blank, and the one <b>trap word</b>.',
      'On your team’s turn, the clue giver types <b>one word and a number</b>, like “Ocean 2”, to point at that many of the team’s words. The clue can’t be a word on the board.',
      'Teammates then tap words one at a time. They can make up to the number <b>plus one</b> guesses, and can stop after the first.',
      'Tap a blank or the other team’s word and your turn ends (and theirs gets closer). Tap the <b>trap word</b> and your team loses on the spot.',
      'The team that starts has 9 words and the other has 8. Find all of yours first to win.'
    ]
  },
  nertz: {
    name: 'Nertz',
    goal: 'Be first to 50 points. There are no turns: everyone plays at once.',
    steps: [
      'You have a <b>Nertz pile</b> of 10 cards (the top one face up), four <b>work piles</b>, and a <b>stock</b>. Tap the stock to flip 3 cards onto your waste.',
      '<b>Drag</b> cards to play them. Work piles go down in alternating colors, like solitaire. Any card can go on an empty work pile, and you can drag a run of cards together.',
      'Drag an <b>ace</b> anywhere in the middle to start a pile. It stays where you drop it. Anyone can add to any pile: same suit, one up or one down. Aces go both ways, so an ace takes a king or a two, and a 7 takes a 6 or an 8.',
      'Nothing lights up to tell you what plays. Watch the middle. If someone drops on a pile a split second before you, your card goes back and the table shows who beat you.',
      'The round ends the moment someone empties their Nertz pile. You score <b>+1</b> for every card you put in the middle and <b>−2</b> for every card left in your Nertz pile.',
      'If nobody at the table can move, a short countdown runs and every stock shifts one card. Playing alone is solo Nertz: same rules, just you against your deck.'
    ]
  },
  speed: {
    name: 'Speed',
    goal: 'Be the first to get rid of every card in your hand and your stock.',
    steps: [
      'Two players, no turns. Both of you play as fast as you can at the same time.',
      'Play any card that is <b>one above or one below</b> either center card. Suits don’t matter. Aces go on Kings and on 2s.',
      'Your hand refills to five from your own stock after every card.',
      'If a card can go on both piles, tap a center pile first to aim at it.',
      'When neither of you can play, the spare piles flip a new card onto each center pile.'
    ]
  },
  'tile-rummy': {
    name: 'Tile Rummy',
    goal: 'Be the first to play every tile on your rack.',
    steps: [
      'Tiles run 1 to 13 in four colors, two of each, plus two <b>★ jokers</b> that stand in for any tile. Everyone starts with 14.',
      'A <b>run</b> is 3 or more numbers in a row in one color. A <b>group</b> is 3 or 4 of one number, each a different color.',
      'Your <b>first play</b> must be new sets from your own rack worth 30 or more (add up the numbers).',
      'After that, add to any set on the table, split runs, or move tiles between sets, as long as every set is valid when you press <b>Done</b> and you used at least one tile from your rack.',
      'Can’t or don’t want to play? Draw a tile. Once the pool is empty and nobody can play, the lowest rack wins.'
    ]
  }
};

export function rulesHTML(id) {
  const rules = RULES[id];
  if (!rules) return '';
  return `<p class="rules-goal"><b>Goal:</b> ${rules.goal}</p><ol class="rules-steps">${rules.steps.map(step => `<li>${step}</li>`).join('')}</ol>`;
}
