// Everything a player can own: games, name titles, emote packs, card backs and dice skins.
// Cosmetics can be bought in the store or rolled on level-up. Games and titles only come from level-ups.

// Free for everyone. Every other game starts locked, and only the host needs it.
export const FREE_GAMES = ['chunk', 'spades'];
export const LOCKED_GAMES = ['president', 'oh-hell', 'bs', 'liars-dice', 'bunco', 'pass-the-chunk', 'farkle', 'yacht'];

export const TITLES = [
  'Comeback King', 'Chud Life', 'Big Dog', 'Degen', 'On Tilt', 'Boss', 'Sore Winner',
  'Chunk Lord', 'Bozo', 'Built Different', 'Lil Bro', 'The Closer',
  'GOAT', 'Unc', 'Down Bad', 'Fish', 'Sweaty', 'Unemployed', 'Him',
  'Her', 'Unnie', 'Senpai', 'The Dodo', 'Squid Girl'
];

export const EMOTE_PACKS = [
  { id: 'set-1', name: 'Emoji set 1', price: 40, emotes: ["😭", "🥹", "✅", "🔥", "👀", "✨"] },
  { id: 'faces', name: 'Faces', price: 40, emotes: ["😝", "😮‍💨", "🤫", "🤡", "🫩", "🥶"] },
  { id: 'ghost', name: 'Ghost', price: 30, emotes: ["👻", "👹", "💩", "👾", "💀", "👽"] },
  { id: 'cat-monkey', name: 'Cat Monkey', price: 50, emotes: ["🙈", "🙉", "🙊", "😸", "😹", "😻"] },
  { id: 'hands', name: 'Hand', price: 30, emotes: ["👍", "👎", "🤌", "👌", "🙌", "🤙"] },
  { id: 'girl', name: 'Girl', price: 30, emotes: ["💅🏼", "🫦", "🙅🏽‍♀️", "💁🏽‍♀️", "🙇🏽‍♀️", "🤷🏽‍♀️"] },
  { id: 'animals', name: 'Animal', price: 40, emotes: ["🦧", "🫎", "🦔", "🦟", "🦤", "🦭"] },
  { id: 'yummy', name: 'Yummy', price: 40, emotes: ["🍧", "🌰", "🧄", "🥚", "🍳", "🍙"] },
  { id: 'celebration', name: 'Celebration', price: 30, emotes: ["🎃", "🎄", "🎏", "🎋", "🎊", "🎉"] },
  { id: 'gaming', name: 'Gaming', price: 20, emotes: ["🎲", "♠️", "♥️", "♦️", "♣️", "🀄"] },
  { id: 'idk', name: 'Idk', price: 30, emotes: ["📸", "🔕", "💸", "💹", "📌", "💣"] },
  { id: 'love', name: 'Love', price: 20, emotes: ["💯", "❤️‍🔥", "💝", "💜", "💋", "🫯"] },
  { id: 'back-on-top', name: 'Back on top', price: 20, emotes: ["🔙", "🔛", "🔝", "⁉️", "✅", "❌"] },
  { id: 'fleur', name: 'Fleur de lis', price: 20, emotes: ["💠", "⚜️", "🫟", "♻️", "♾️", "⚧️"] },
  { id: 'square', name: 'Square', price: 20, emotes: ["🆘", "🆗", "🆓", "🈁", "🆖", "🔟"] }
];

// The six Phase 1 backs stay in progress.js; these are new ones for the store and the pool.
// Each id needs a .back-<id> rule in app.css; holo, knit, wreath and the four florals have one.
export const CARD_BACKS = [
  { id: 'plaid', name: 'Plaid' }, { id: 'camo', name: 'Camo' }, { id: 'holo', name: 'Holo', price: 125 },
  { id: 'checker', name: 'Checkerboard' }, { id: 'marble', name: 'Black Marble' }, { id: 'denim', name: 'Denim' },
  { id: 'knit', name: 'Fair Isle' }, { id: 'wreath', name: 'Midwinter Wreath' },
  { id: 'sakura', name: 'Cherry Blossom' }, { id: 'meadow', name: 'Wildflower Meadow' },
  { id: 'iris', name: 'Art Nouveau Iris' }, { id: 'garden', name: 'Night Garden' }
];

export const DICE_SKINS = [
  { id: 'ivory', name: 'Ivory' }, { id: 'felt', name: 'Felt' }, { id: 'gold', name: 'Gold' },
  { id: 'glow', name: 'Glow in the dark' }, { id: 'fuzzy', name: 'Fuzzy' }, { id: 'marble', name: 'Marble' }
];

export const WAITING_GAMES = [
  { id: 'minesweeper', name: 'Minesweeper' }, { id: 'nonogram', name: 'Picture puzzles' }, { id: 'sudoku', name: 'Sudoku' }
];

// Store prices in chips. An item's own price, like Holo's, wins over its kind's.
export const PRICES = { emotes: 40, backs: 75, dice: 75, waiting: 25 };

// Each kind's ids, used by the store, the pool and the owned lists on the profile.
export const KINDS = {
  games: LOCKED_GAMES,
  titles: TITLES,
  emotes: EMOTE_PACKS.map(p => p.id),
  backs: CARD_BACKS.map(b => b.id),
  dice: DICE_SKINS.map(d => d.id),
  waiting: WAITING_GAMES.map(w => w.id)
};

const ITEMS = { emotes: EMOTE_PACKS, backs: CARD_BACKS, dice: DICE_SKINS, waiting: WAITING_GAMES };

// What one item costs in the store, or undefined if it isn't sold.
export const priceOf = (kind, id) => {
  const item = ITEMS[kind]?.find(i => i.id === id);
  return item ? item.price ?? PRICES[kind] : undefined;
};
