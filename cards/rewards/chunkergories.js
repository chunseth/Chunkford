// Chunkergories badges. Each check runs only on a Chunkergories result; s is your stats from the server.
export default {
  id: 'chunkergories',
  name: 'Chunkergories',
  badges: [
    { id: 'cg-ten', tier: 'hard', name: 'Ten for ten', text: 'Score on every category in a round of Chunkergories.', check: ({ s }) => s.perfectRounds >= 1 },
    { id: 'cg-minds', tier: 'easy', name: 'Great minds', text: 'Match someone’s answer 3 times in one game.', check: ({ s }) => s.matched >= 3 },
    { id: 'cg-nice-try', tier: 'easy', name: 'Nice try', text: 'Get voted out 3 times in one game.', check: ({ s }) => s.votedOut >= 3 }
  ]
};
