// Chunk badges. Each check runs only on a Chunk result; s is your stats from the server.
export default {
  id: 'chunk',
  name: 'Chunk',
  length: 'medium',
  badges: [
    { id: 'ch-wild', tier: 'easy', name: 'Born to be wild', text: 'Go out on a wild card in Chunk.', check: ({ s }) => s.wildFinish },
    { id: 'ch-big', tier: 'hard', name: 'Chunky', text: 'Win Chunk with 100 or more points.', check: ({ s }) => s.bigWin },
    { id: 'ch-called', tier: 'medium', name: 'Called it', text: 'Call Chunk! and win the game.', check: ({ s }) => s.called },
    { id: 'ch-catch', tier: 'easy', name: 'Gotcha', text: 'Catch someone who forgot to call Chunk!.', check: ({ s }) => s.caught > 0 }
  ]
};
