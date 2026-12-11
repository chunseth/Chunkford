// Farkle badges. Each check runs only on a Farkle result; s is your stats from the server.
export default {
  id: 'farkle',
  name: 'Farkle',
  badges: [
    { id: 'fa-hot', tier: 'easy', name: 'Hot dice', text: 'Score with all six dice in Farkle.', check: ({ s }) => s.hotDice >= 1 },
    { id: 'fa-hot-3', tier: 'hard', name: 'Still hot', text: 'Get hot dice 3 times in one game of Farkle.', check: ({ s }) => s.hotDice >= 3 },
    { id: 'fa-six', tier: 'epic', name: 'Six of ’em', text: 'Roll six of a kind in Farkle.', check: ({ s }) => s.sixKind },
    { id: 'fa-comeback', tier: 'hard', name: 'Not dead yet', text: 'Win Farkle after being in last place past 7,500.', check: ({ s }) => s.comeback }
  ]
};
