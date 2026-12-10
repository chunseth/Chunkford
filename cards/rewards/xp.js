// Level curve and XP rules, shared by every game.

// Level L starts at 50·L·(L−1) XP: 100 for level 2, 300 for 3, 600 for 4.
export const levelStart = level => 50 * level * (level - 1);
export function levelOf(xp) {
  let level = 1;
  while (xp >= levelStart(level + 1)) level++;
  return level;
}

// What a game pays, by how long it usually runs. Games declare short, medium or long.
export const PAY = {
  short: { played: 10, won: 25 },
  medium: { played: 20, won: 50 },
  long: { played: 30, won: 75 }
};
export const TOP_HALF = 15; // Placed in the top half but didn't win, at tables of 5 or more.
export const WITH_FRIENDS = 10; // Two or more people at the table.
export const FIRST_OF_DAY = 25; // First game of the calendar day.
export const WATCHED = 5; // Watching a game to the end as a spectator.
export const WATCH_CAP = 10; // Watched games that pay XP per calendar day.
export const WATCH_MIN_MS = 60 * 1000; // You have to be in the room this long first.

// Lines of XP for one finished game. day is the local date as YYYY-MM-DD.
export function xpFor({ length = 'medium', me, result, lastDay, day }) {
  const pay = PAY[length] || PAY.medium;
  const lines = [{ label: 'Played', xp: pay.played }];
  if (me.won) lines.push({ label: 'Won', xp: pay.won });
  const place = me.stats?.place;
  if (!me.won && place && result.players.length >= 5 && place <= result.players.length / 2) lines.push({ label: 'Top half', xp: TOP_HALF });
  if (result.humans >= 2) lines.push({ label: 'With friends', xp: WITH_FRIENDS });
  else lines.forEach(line => { line.xp = Math.ceil(line.xp / 2); }); // Just you and bots: half XP.
  if (lastDay !== day) lines.push({ label: 'First game today', xp: FIRST_OF_DAY });
  return lines;
}
