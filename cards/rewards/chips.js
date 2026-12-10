// Chips: the daily allowance, payouts for finishing near the top, and the store.
import { PRICES, KINDS } from './catalog.js';

export const ALLOWANCE = 50;
export const PLACE_CHIPS = [25, 15, 10, 6, 3]; // 1st to 5th.

// Chips for finishing in place (1 is best) at a table of size players.
// Last place never earns chips, and bot-only games pay half.
export function placeChips(place, players, humans) {
  if (!place || place >= players || place > PLACE_CHIPS.length) return 0;
  const chips = PLACE_CHIPS[place - 1];
  return humans >= 2 ? chips : Math.floor(chips / 2);
}

// Gives the day's allowance once per local day. Returns the chips given (0 if already claimed).
export function claimAllowance(profile, day) {
  if (profile.allowanceDay === day) return 0;
  profile.allowanceDay = day;
  profile.chips += ALLOWANCE;
  return ALLOWANCE;
}

// Buys one cosmetic or waiting game. Throws with a message the page can show.
export function buy(profile, kind, id) {
  const price = PRICES[kind];
  if (!price || !KINDS[kind]?.includes(id)) throw new Error('That isn’t for sale.');
  if (profile.owned[kind].includes(id)) throw new Error('You already have that.');
  if (profile.chips < price) throw new Error(`You need ${price - profile.chips} more chips.`);
  profile.chips -= price;
  profile.owned[kind].push(id);
  return price;
}
