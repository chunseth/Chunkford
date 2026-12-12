// BS badges. Each check runs only on a BS result; s is your stats from the server.
export default {
  id: 'bs',
  name: 'BS',
  badges: [
    { id: 'bs-calls', tier: 'medium', name: 'Smelled it', text: 'Make 5 right BS calls in one game.', check: ({ s }) => s.callsWon >= 5 },
    { id: 'bs-lies', tier: 'medium', name: 'Straight face', text: 'Tell 5 lies in a row in BS without getting called.', check: ({ s }) => s.liesInRow >= 5 },
    { id: 'bs-honest', tier: 'hard', name: 'Goody two-shoes', text: 'Win BS without telling a single lie.', check: ({ me, s }) => me.won && s.noLies }
  ]
};
