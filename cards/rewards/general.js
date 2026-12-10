// Badges any game can earn. These run on every result, after the profile is updated.
import { levelOf } from './xp.js';

export default {
  id: 'general',
  name: 'Any game',
  badges: [
    { id: 'first-game', name: 'Pull up a chair', text: 'Finish your first game.', check: () => true },
    { id: 'first-win', name: 'Winner', text: 'Win any game.', check: ({ me }) => me.won },
    { id: 'streak-3', name: 'Hot streak', text: 'Win 3 games in a row.', check: ({ profile }) => profile.streak >= 3 },
    { id: 'full-table', name: 'Full house', text: 'Play a game with 4 or more people.', check: ({ result }) => result.humans >= 4 },
    { id: 'packed', name: 'Packed house', text: 'Play at a table of 8 or more.', check: ({ result }) => result.players.length >= 8 },
    { id: 'tourist', name: 'Tourist', text: 'Play 5 different games.', check: ({ profile }) => Object.keys(profile.byGame).length >= 5 },
    { id: 'night-owl', name: 'Night owl', text: 'Finish a game between midnight and 4 AM.', check: ({ now }) => new Date(now).getHours() < 4 },
    { id: 'regular', name: 'Regular', text: 'Play 25 games.', check: ({ profile }) => profile.games >= 25 },
    { id: 'regular-100', name: 'Furniture', text: 'Play 100 games.', check: ({ profile }) => profile.games >= 100 },
    { id: 'level-5', name: 'Card shark', text: 'Reach level 5.', check: ({ profile }) => levelOf(profile.xp) >= 5 },
    { id: 'level-10', name: 'House legend', text: 'Reach level 10.', check: ({ profile }) => levelOf(profile.xp) >= 10 }
  ]
};
