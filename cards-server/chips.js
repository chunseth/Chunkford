// Chip balances live in Supabase (project "Unhinged"). The room server pays game winnings,
// takes and pays spectator bets, and moves tips, through database functions that only
// accept calls carrying CHIPS_SECRET. Without the secret (local runs and tests) chips don't move.
const URL = (process.env.SUPABASE_URL || 'https://zxyhfbdmgzcheuwtmjrb.supabase.co') + '/rest/v1/rpc/';
const KEY = process.env.SUPABASE_KEY || 'sb_publishable_8NVg4ZVcrp0YQbcijtofKw_2rCtnIpP';
const SECRET = process.env.CHIPS_SECRET || '';

export const PLACE_CHIPS = [25, 15, 10, 6, 3]; // 1st to 5th. Same table as cards/rewards/chips.js.

// Chips for finishing in place (1 is best) at a table of size players.
// Last place never earns chips, and games with only one person pay half.
export function placeChips(place, players, humans) {
  if (!place || place >= players || place > PLACE_CHIPS.length) return 0;
  const chips = PLACE_CHIPS[place - 1];
  return humans >= 2 ? chips : Math.floor(chips / 2);
}

export const enabled = () => Boolean(SECRET);

async function rpc(fn, args) {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), 8000);
  try {
    const res = await fetch(URL + fn, {
      method: 'POST',
      headers: { apikey: KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_secret: SECRET, ...args }),
      signal: abort.signal
    });
    const body = await res.json().catch(() => null);
    // Database errors carry a message written for players, like "You can bet up to 6 chips."
    if (!res.ok) throw new Error(body?.message || 'Couldn’t reach the chip bank. Try again.');
    return body;
  } catch (error) {
    if (error.name === 'AbortError' || error instanceof TypeError) throw new Error('Couldn’t reach the chip bank. Try again.');
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

// Takes a bet's stake. Returns the new balance.
export const bet = (name, stake, ref) => rpc('card_srv_bet', { p_name: name, p_stake: stake, p_ref: ref }).then(r => r.chips);

// Pays [{ name, amount, reason, ref }]. Returns { [lower-cased name]: balance } for everyone paid.
export const pay = items => (items.length ? rpc('card_srv_pay', { p_items: items }) : Promise.resolve({}));

// Moves a tip. Returns { from, to } balances.
export const tip = (from, to, amount, ref) => rpc('card_srv_tip', { p_from: from, p_to: to, p_amount: amount, p_ref: ref });

export const nameKey = name => String(name || '').replace(/\s+/g, ' ').trim().toLowerCase();
