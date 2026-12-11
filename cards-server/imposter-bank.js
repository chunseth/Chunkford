// Imposter's saved words: what players suggested at the end of a round, kept in Supabase
// (table card_imposter_words) so later games can deal them. Uses the same key and secret as
// the chip bank. Without CHIPS_SECRET (local runs and tests) words are only kept in memory.
const URL = (process.env.SUPABASE_URL || 'https://zxyhfbdmgzcheuwtmjrb.supabase.co') + '/rest/v1/rpc/';
const KEY = process.env.SUPABASE_KEY || 'sb_publishable_8NVg4ZVcrp0YQbcijtofKw_2rCtnIpP';
const SECRET = process.env.CHIPS_SECRET || '';

// [{ word, by }], newest first. Filled from the database when the server starts.
const library = [];
const keyOf = word => word.toLowerCase();

async function rpc(fn, args) {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), 8000);
  try {
    const res = await fetch(URL + fn, { method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_secret: SECRET, ...args }), signal: abort.signal });
    const body = await res.json().catch(() => null);
    if (!res.ok) throw new Error(body?.message || `${fn} failed`);
    return body;
  } finally {
    clearTimeout(timer);
  }
}

export async function load() {
  if (!SECRET) return;
  try {
    const saved = await rpc('card_srv_imposter_words', {});
    const known = new Set(library.map(w => keyOf(w.word)));
    for (const w of saved || []) if (w?.word && !known.has(keyOf(w.word))) library.push({ word: w.word, by: w.by || '' });
    console.log(`Imposter: ${library.length} saved words`);
  } catch (error) {
    console.error('Loading Imposter words failed', error.message);
  }
}

// Keeps a suggestion for future games. Saving to the database happens in the background.
export function add(word, by) {
  if (library.some(w => keyOf(w.word) === keyOf(word))) return;
  library.unshift({ word, by });
  if (SECRET) rpc('card_srv_imposter_add', { p_word: word, p_name: by }).catch(error => console.error('Saving an Imposter word failed', error.message));
}

export const saved = () => library;
