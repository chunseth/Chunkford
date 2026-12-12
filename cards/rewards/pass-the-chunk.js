// Pass the Chunk badges. Each check runs only on a Pass the Chunk result; s is your stats from the server.
export default {
  id: 'pass-the-chunk',
  name: 'Pass the Chunk',
  badges: [
    { id: 'pc-kept', tier: 'easy', name: 'Didn’t budge', text: 'Keep every chip for a whole round of Pass the Chunk.', check: ({ s }) => s.keptAll },
    { id: 'pc-fumes', tier: 'medium', name: 'Running on fumes', text: 'Win Pass the Chunk with 1 chip left.', check: ({ me, s }) => me.won && s.chipsLeft === 1 }
  ]
};
