// Chunknames badges. Each check runs only on a Chunknames result; s is your stats from the server.
export default {
  id: 'chunknames',
  name: 'Chunknames',
  badges: [
    { id: 'cn-giver', tier: 'medium', name: 'Clicked', text: 'Win Chunknames as your team’s clue giver.', check: ({ me, s }) => me.won && s.clueGiver },
    { id: 'cn-five', tier: 'medium', name: 'Carried', text: 'Find 5 of your team’s words in one game.', check: ({ s }) => s.found >= 5 },
    { id: 'cn-trap', tier: 'easy', name: 'Oops', text: 'Hit the trap word in Chunknames.', check: ({ s }) => s.hitTrap },
    { id: 'cn-gift', tier: 'easy', name: 'Thanks, other team', text: 'Win Chunknames because the other team hit the trap word.',
      check: ({ me, result }) => me.won && result.players.some(p => p.stats?.hitTrap) }
  ]
};
