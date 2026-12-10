// Profile, XP, levels and badges, kept in this browser.
const KEY = 'chunkford.cards.profile.v1';

export const EMOJIS = ['🙂', '😎', '🦊', '🐸', '🐙', '🦄', '🐻', '👾'];
export const BACKS = [
  { id: 'red', name: 'Red', level: 1 },
  { id: 'blue', name: 'Blue', level: 1 },
  { id: 'green', name: 'Felt', level: 2 },
  { id: 'orange', name: 'Chunkford', level: 3 },
  { id: 'night', name: 'Midnight', level: 5 },
  { id: 'gold', name: 'Gold', level: 8 }
];

export const BADGES = [
  { id: 'first-game', name: 'Pull up a chair', text: 'Finish your first game.' },
  { id: 'first-win', name: 'Winner', text: 'Win any game.' },
  { id: 'ch-wild', name: 'Wild finish', text: 'Go out on a wild card in Chunk.' },
  { id: 'ch-big', name: 'Big haul', text: 'Win Chunk with 100 or more points.' },
  { id: 'ch-called', name: 'Called it', text: 'Call Chunk! and win the game.' },
  { id: 'ch-catch', name: 'Gotcha', text: 'Catch someone who forgot to call Chunk!.' },
  { id: 'sp-win', name: 'Partners', text: 'Win a game of Spades.' },
  { id: 'sp-nil', name: 'Nil and void', text: 'Make a nil bid in Spades.' },
  { id: 'sp-set', name: 'Set ’em', text: 'Set the other team in Spades.' },
  { id: 'sp-boston', name: 'Boston', text: 'Your team takes all 13 tricks in a hand.' },
  { id: 'sp-clean', name: 'No bags', text: 'Win Spades without a bag penalty.' },
  { id: 'streak-3', name: 'Hot streak', text: 'Win 3 games in a row.' },
  { id: 'full-table', name: 'Full house', text: 'Play a game with 4 or more people.' },
  { id: 'regular', name: 'Regular', text: 'Play 25 games.' },
  { id: 'level-5', name: 'Card shark', text: 'Reach level 5.' }
];

// Level L starts at 50·L·(L−1) XP: 100 for level 2, 300 for 3, 600 for 4.
export const levelStart = level => 50 * level * (level - 1);
export function levelOf(xp) {
  let level = 1;
  while (xp >= levelStart(level + 1)) level++;
  return level;
}

const fresh = () => ({ name: '', emoji: EMOJIS[0], back: 'red', xp: 0, games: 0, wins: 0, streak: 0, badges: {}, byGame: {} });

export function load() {
  try { return { ...fresh(), ...JSON.parse(localStorage.getItem(KEY)) }; }
  catch { return fresh(); }
}

export function save(profile) {
  try { localStorage.setItem(KEY, JSON.stringify(profile)); } catch { /* Private mode: progress lasts for this visit. */ }
}

// Applies one finished game to the profile and says what was earned.
export function record(profile, result, myId) {
  const me = result.players.find(p => p.id === myId);
  if (!me) return null;
  const beforeLevel = levelOf(profile.xp);
  const gained = [{ label: 'Played', xp: 20 }];
  if (me.won) gained.push({ label: 'Won', xp: 50 });
  if (result.humans >= 2) gained.push({ label: 'With friends', xp: 10 });
  const xp = gained.reduce((sum, g) => sum + g.xp, 0);
  profile.xp += xp;
  profile.games += 1;
  profile.wins += me.won ? 1 : 0;
  profile.streak = me.won ? profile.streak + 1 : 0;
  const game = profile.byGame[result.gameId] ||= { games: 0, wins: 0 };
  game.games += 1;
  game.wins += me.won ? 1 : 0;

  const s = me.stats || {};
  const earned = {
    'first-game': true,
    'first-win': me.won,
    'ch-wild': s.wildFinish,
    'ch-big': s.bigWin,
    'ch-called': s.called,
    'ch-catch': s.caught > 0,
    'sp-win': result.gameId === 'spades' && me.won,
    'sp-nil': s.nilMade,
    'sp-set': s.setOpponents,
    'sp-boston': s.boston,
    'sp-clean': result.gameId === 'spades' && me.won && s.noBagPenalty,
    'streak-3': profile.streak >= 3,
    'full-table': result.humans >= 4,
    regular: profile.games >= 25,
    'level-5': levelOf(profile.xp) >= 5
  };
  const badges = BADGES.filter(b => earned[b.id] && !profile.badges[b.id]);
  for (const b of badges) profile.badges[b.id] = Date.now();
  save(profile);
  const level = levelOf(profile.xp);
  return { xp, gained, badges, level, levelUp: level > beforeLevel, unlocked: BACKS.filter(b => b.level > beforeLevel && b.level <= level) };
}
