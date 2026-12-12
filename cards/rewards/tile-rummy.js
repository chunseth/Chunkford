// Tile Rummy badges. Each check runs only on a Tile Rummy result; s is your stats from the server.
export default {
  id: 'tile-rummy',
  name: 'Tile Rummy',
  badges: [
    { id: 'tr-out', tier: 'easy', name: 'Rack’s empty', text: 'Go out first in Tile Rummy.', check: ({ s }) => s.wentOut },
    { id: 'tr-squeak', tier: 'medium', name: 'Squeaked by', text: 'Win Tile Rummy on the lowest tiles when the pool runs out.', check: ({ me, s }) => me.won && !s.wentOut },
    { id: 'tr-stuck', tier: 'easy', name: 'Stuck with ’em', text: 'Finish Tile Rummy with 10 or more tiles left.', check: ({ s }) => s.tilesLeft >= 10 }
  ]
};
