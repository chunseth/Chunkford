// Card Room accounts in Supabase (project "Unhinged"). The player name is the only id:
// typing the same name on any device loads that player's XP, chips, badges and unlocks.
// The tables are closed to the API; these database functions are the only way in.
// Chips are kept by the database: saving a profile never changes them, only the chip functions do.
const URL = 'https://zxyhfbdmgzcheuwtmjrb.supabase.co/rest/v1/rpc/';
const KEY = 'sb_publishable_8NVg4ZVcrp0YQbcijtofKw_2rCtnIpP';

async function rpc(fn, args, { timeout = 8000, keepalive = false } = {}) {
  if (typeof fetch !== 'function') throw new Error('offline');
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), timeout);
  try {
    const res = await fetch(URL + fn, {
      method: 'POST',
      headers: { apikey: KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify(args),
      signal: abort.signal,
      keepalive
    });
    const body = await res.json().catch(() => null);
    // Database errors carry a message written for players, like "You need 12 more chips."
    if (!res.ok) throw Object.assign(new Error(body?.message || 'Couldn’t reach your account. Try again.'), { status: res.status });
    return body;
  } catch (error) {
    if (error.status) throw error;
    throw new Error('Couldn’t reach your account. Check your connection and try again.');
  } finally {
    clearTimeout(timer);
  }
}

// { name, profile, updated_at } for a name, or null when nobody has used it yet.
export const fetchPlayer = name => rpc('card_player_get', { p_name: name });

// Saves the profile under its name and returns { name, profile, updated_at }.
export const savePlayer = (name, profile, options) => rpc('card_player_save', { p_name: name, p_profile: profile }, options);

// The day's 50 chips. Returns { given, chips, allowanceDay }.
export const chipsDaily = name => rpc('card_chips_daily', { p_name: name });

// Buys a store item at the database's price. Returns { price, chips }.
export const chipsBuy = (name, kind, id) => rpc('card_chips_buy', { p_name: name, p_kind: kind, p_id: id });

// A badge's chips, paid once per account. Returns { paid, chips }.
export const chipsBadge = (name, id) => rpc('card_chips_badge', { p_name: name, p_badge: id });

export const fetchSoloLeaderboard = (game, board) => rpc('card_solo_leaderboard', { p_game: game, p_board: board });

export const submitSoloScore = (name, game, board, score) => rpc('card_solo_submit', {
  p_name: name, p_game: game, p_board: board, p_score: score
}, { keepalive: true });
