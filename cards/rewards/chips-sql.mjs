// Prints the SQL that loads store prices and badge payouts into Supabase, which checks every
// chip change against them. Run it after changing a price or a badge tier, and apply its output:
//   node cards/rewards/chips-sql.mjs
import { KINDS, priceOf } from './catalog.js';
import { BADGES } from './index.js';
import { tierOf } from './tiers.js';

const q = text => `'${String(text).replace(/'/g, "''")}'`;
const prices = Object.keys(KINDS).flatMap(kind => KINDS[kind].map(id => [kind, id, priceOf(kind, id)])).filter(([, , price]) => price);
const badges = BADGES.map(b => [b.id, tierOf(b).chips]);
console.log(`begin;
insert into public.card_prices (kind, id, price) values
${prices.map(([kind, id, price]) => `  (${q(kind)}, ${q(id)}, ${price})`).join(',\n')}
on conflict (kind, id) do update set price = excluded.price;
insert into public.card_badge_chips (id, chips) values
${badges.map(([id, chips]) => `  (${q(id)}, ${chips})`).join(',\n')}
on conflict (id) do update set chips = excluded.chips;
commit;`);
