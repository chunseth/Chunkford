// Bunco badges. Each check runs only on a Bunco result; s is your stats from the server.
export default {
  id: 'bunco',
  name: 'Bunco',
  badges: [
    { id: 'bu-one', tier: 'easy', name: 'BUNCO!', text: 'Roll a Bunco.', check: ({ s }) => s.buncos >= 1 },
    { id: 'bu-three', tier: 'hard', name: 'Hot hands', text: 'Roll 3 Buncos in one game.', check: ({ s }) => s.buncos >= 3 },
    { id: 'bu-head', tier: 'medium', name: 'Head table', text: 'Win a round of Bunco at the head table.', check: ({ s }) => s.headWin }
  ]
};
