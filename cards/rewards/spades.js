// Spades badges. Each check runs only on a Spades result; s is your stats from the server.
export default {
  id: 'spades',
  name: 'Spades',
  length: 'long',
  badges: [
    { id: 'sp-win', name: 'Spadetacular', text: 'Win a game of Spades.', check: ({ me }) => me.won },
    { id: 'sp-nil', name: 'Big fat zero', text: 'Make a nil bid in Spades.', check: ({ s }) => s.nilMade },
    { id: 'sp-set', name: 'Set ’em', text: 'Set the other team in Spades.', check: ({ s }) => s.setOpponents },
    { id: 'sp-boston', name: 'Boston', text: 'Your team takes all 13 tricks in a hand.', check: ({ s }) => s.boston },
    { id: 'sp-clean', name: 'No bags', text: 'Win Spades without a bag penalty.', check: ({ me, s }) => me.won && s.noBagPenalty }
  ]
};
