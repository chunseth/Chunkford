// Chips: the daily allowance and payouts for finishing near the top.
// Balances, the allowance and the store are kept by the database: see supabase/migrations/*chips.sql.

export const ALLOWANCE = 50;
export const PLACE_CHIPS = [25, 15, 10, 6, 3]; // 1st to 5th.

// Chips for finishing in place (1 is best) at a table of size players.
// Places 1 to 5 always pay, even in small games. Games with only one person pay half.
export function placeChips(place, players, humans) {
  if (!place || place > PLACE_CHIPS.length) return 0;
  const chips = PLACE_CHIPS[place - 1];
  return humans >= 2 ? chips : Math.floor(chips / 2);
}
