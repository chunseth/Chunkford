// Badges any game can earn. These run on every result, after the profile is updated.
import { levelOf } from './xp.js';

export default {
  id: 'general',
  name: 'Any game',
  badges: [
    { id: 'first-game', tier: 'easy', name: 'Rookie', text: 'Finish your first game.', check: () => true },
    { id: 'first-win', tier: 'easy', name: 'Winner winner', text: 'Win any game.', check: ({ me }) => me.won },
    { id: 'streak-3', tier: 'medium', name: 'Three-peat', text: 'Win 3 games in a row.', check: ({ profile }) => profile.streak >= 3 },
    { id: 'full-table', tier: 'easy', name: 'Full house', text: 'Play a game with 4 or more people.', check: ({ result }) => result.humans >= 4 },
    { id: 'packed', tier: 'medium', name: 'Fire marshal’s nightmare', text: 'Play at a table of 8 or more.', check: ({ result }) => result.players.length >= 8 },
    { id: 'tourist', tier: 'medium', name: 'Sampler platter', text: 'Play 5 different games.', check: ({ profile }) => Object.keys(profile.byGame).length >= 5 },
    { id: 'night-owl', tier: 'easy', name: 'Past your bedtime', text: 'Finish a game between midnight and 4 AM.', check: ({ now }) => new Date(now).getHours() < 4 },
    { id: 'regular', tier: 'medium', name: 'Regular', text: 'Play 25 games.', check: ({ profile }) => profile.games >= 25 },
    { id: 'regular-100', tier: 'hard', name: 'Part of the furniture', text: 'Play 100 games.', check: ({ profile }) => profile.games >= 100 },
    { id: 'level-5', tier: 'medium', name: 'Card shark', text: 'Reach level 5.', check: ({ profile }) => levelOf(profile.xp) >= 5 },
    { id: 'level-10', tier: 'hard', name: 'Big cheese', text: 'Reach level 10.', check: ({ profile }) => levelOf(profile.xp) >= 10 }
  ]
};
