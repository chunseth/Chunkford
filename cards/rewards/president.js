// President badges. Each check runs only on a President result; s is your stats from the server.
export default {
  id: 'president',
  name: 'President',
  badges: [
    { id: 'pr-win', tier: 'easy', name: 'Corner office', text: 'Win a game of President.', check: ({ me }) => me.won },
    { id: 'pr-quad', tier: 'medium', name: 'Four on the floor', text: 'Play four of a kind in President.', check: ({ s }) => s.playedQuad },
    { id: 'pr-streak', tier: 'hard', name: 'Term limits', text: 'Finish as President 3 hands in a row.', check: ({ s }) => s.presidentStreak >= 3 },
    { id: 'pr-rise', tier: 'medium', name: 'Scum no more', text: 'Go from Scum one hand to President the next.',
      check: ({ s }) => (s.rankHistory || []).some((rank, i, list) => rank === 'scum' && list[i + 1] === 'president') }
  ]
};
