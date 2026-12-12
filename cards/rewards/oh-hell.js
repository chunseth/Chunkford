// Oh Hell badges. Each check runs only on an Oh Hell result; s is your stats from the server.
export default {
  id: 'oh-hell',
  name: 'Oh Hell',
  badges: [
    { id: 'oh-win', tier: 'easy', name: 'Oh heck', text: 'Win a game of Oh Hell.', check: ({ me }) => me.won },
    { id: 'oh-all', tier: 'hard', name: 'Didn’t miss', text: 'Make every bid in a game of Oh Hell.', check: ({ s }) => s.allBidsMade },
    { id: 'oh-zero', tier: 'medium', name: 'None for me', text: 'Bid 0 on the biggest hand and make it.', check: ({ s }) => s.zeroOnMax },
    { id: 'oh-hook', tier: 'medium', name: 'Off the hook', text: 'Make your bid as the dealer who got stuck with what was left.', check: ({ s }) => s.hookMade }
  ]
};
