// Dutch badges. Each check runs only on a Dutch result; s is your stats from the server.
export default {
  id: 'dutch',
  name: 'Dutch',
  badges: [
    { id: 'du-call', tier: 'medium', name: 'Knock knock', text: 'Call Dutch and win.', check: ({ s }) => s.dutchWon },
    { id: 'du-early', tier: 'easy', name: 'Jumped the gun', text: 'Call Dutch and lose.', check: ({ me, s }) => s.calledDutch && !me.won },
    { id: 'du-zero', tier: 'hard', name: 'Goose egg', text: 'Finish a game of Dutch on 0.', check: ({ s }) => s.zero }
  ]
};
