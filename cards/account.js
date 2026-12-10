// Card Room accounts in Supabase (project "Unhinged"). The player name is the only id:
// typing the same name on any device loads that player's XP, chips, badges and unlocks.
// The table is closed to the API; these two database functions are the only way in.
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
    if (!res.ok) throw new Error(`${fn} ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

// { name, profile, updated_at } for a name, or null when nobody has used it yet.
export const fetchPlayer = name => rpc('card_player_get', { p_name: name });

// Saves the profile under its name and returns { name, profile, updated_at }.
export const savePlayer = (name, profile, options) => rpc('card_player_save', { p_name: name, p_profile: profile }, options);
