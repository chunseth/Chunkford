// Everything a player can own: games, name titles, emote packs, card backs and dice skins.
// Games and cosmetics can be bought in the store or rolled on level-up. Titles only come from level-ups.

// Free for everyone (Imposter and Chunkergories are family party games, so they're free too). Every other game starts locked, and only the host needs it.
export const FREE_GAMES = ['chunk', 'spades', 'imposter', 'chunkergories'];
export const LOCKED_GAMES = ['president', 'oh-hell', 'bs', 'liars-dice', 'bunco', 'pass-the-chunk', 'farkle', 'yacht', 'dutch', 'chuggle',
  'chunknames', 'nertz', 'speed', 'tile-rummy'];

export const TITLES = [
  'Comeback King', 'Chud Life', 'Big Dog', 'Degen', 'On Tilt', 'Boss', 'Sore Winner',
  'Chunk Lord', 'Bozo', 'Built Different', 'Lil Bro', 'The Closer',
  'GOAT', 'Unc', 'Down Bad', 'Fish', 'Sweaty', 'Unemployed', 'Him',
  'Her', 'Unnie', 'Senpai', 'The Dodo', 'Squid Girl'
];

export const STARTER_EMOTE_PACK = { id: 'set-1', name: 'Emoji set 1', emotes: ["😭", "🥹", "✅", "🔥", "👀", "✨"] };

export const EMOTE_PACKS = [
  STARTER_EMOTE_PACK,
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
export const STORE_EMOTE_PACKS = EMOTE_PACKS.filter(pack => pack.price > 0);

// Red and Blue are free for everyone (STARTER_BACKS). Every other back is bought in the store or rolled on level-up.
// Each id needs a .back-<id> rule in app.css and an image in cards/backs/.
export const STARTER_BACKS = [{ id: 'red', name: 'Red' }, { id: 'blue', name: 'Blue' }];
export const CARD_BACKS = [
  { id: 'green', name: 'Felt', price: 30 },
  { id: 'plaid', name: 'Plaid', price: 30 },
  { id: 'camo', name: 'Camo', price: 30 },
  { id: 'denim', name: 'Denim', price: 30 },
  { id: 'wreath', name: 'Midwinter Wreath', price: 30 },
  { id: 'stained', name: 'Stained Glass', price: 50 },
  { id: 'botanical', name: 'Botanical Engraving', price: 50 },
  { id: 'circuit', name: 'Circuit Board', price: 50 },
  { id: 'mosaic', name: 'Moorish Mosaic', price: 50 },
  { id: 'checker', name: 'Checkerboard', price: 65 },
  { id: 'marble', name: 'Black Marble', price: 65 },
  { id: 'orange', name: 'Chunkford', price: 65 },
  { id: 'night', name: 'Midnight', price: 65 },
  { id: 'knit', name: 'Fair Isle', price: 65 },
  { id: 'koi', name: 'Koi Pond', price: 65 },
  { id: 'gold', name: 'Gold', price: 80 },
  { id: 'sakura', name: 'Cherry Blossom', price: 80 },
  { id: 'meadow', name: 'Wildflower Meadow', price: 80 },
  { id: 'iris', name: 'Art Nouveau Iris', price: 80 },
  { id: 'garden', name: 'Night Garden', price: 80 },
  { id: 'holo', name: 'Holo', price: 100 }
];

// Ivory is everyone's default. The rest are bought in the store or rolled on level-up.
// Each id needs a .die-<id> rule in app.css.
export const STARTER_DICE = [{ id: 'ivory', name: 'Ivory' }];
export const DICE_SKINS = [
  { id: 'felt', name: 'Felt', price: 30 },
  { id: 'wood', name: 'Walnut', price: 30 },
  { id: 'ruby', name: 'Ruby', price: 50 },
  { id: 'jade', name: 'Jade', price: 50 },
  { id: 'marble', name: 'Marble', price: 50 },
  { id: 'fuzzy', name: 'Fuzzy', price: 65 },
  { id: 'gold', name: 'Gold', price: 80 },
  { id: 'glow', name: 'Glow in the dark', price: 80 },
  { id: 'galaxy', name: 'Galaxy', price: 100 }
];

// Every locked game is in the store: 100 chips, or 150 for the big ones. Buying one unlocks it just like a level-up.
// A new locked game shows up here by itself once it's in LOCKED_GAMES and GAME_NAMES (further down).
const BIG_GAMES = { nertz: 150, 'tile-rummy': 150 };
export const STORE_GAMES = LOCKED_GAMES.map(id => ({ id, get name() { return GAME_NAMES[id] || id; }, price: BIG_GAMES[id] }));

export const WAITING_GAMES = [
  { id: 'minesweeper', name: 'Minesweeper' }, { id: 'nonogram', name: 'Picture puzzles' }, { id: 'sudoku', name: 'Sudoku' }
];

// Store prices in chips. An item's own price, like Holo's, wins over its kind's.
export const PRICES = { games: 100, emotes: 40, backs: 75, dice: 75, waiting: 25 };

// Each kind's ids, used by the store, the pool and the owned lists on the profile.
export const KINDS = {
  games: LOCKED_GAMES,
  titles: TITLES,
  emotes: STORE_EMOTE_PACKS.map(p => p.id),
  backs: CARD_BACKS.map(b => b.id),
  dice: DICE_SKINS.map(d => d.id),
  waiting: WAITING_GAMES.map(w => w.id)
};

const ITEMS = { games: STORE_GAMES, emotes: STORE_EMOTE_PACKS, backs: CARD_BACKS, dice: DICE_SKINS, waiting: WAITING_GAMES };

// What one item costs in the store, or undefined if it isn't sold.
export const priceOf = (kind, id) => {
  const item = ITEMS[kind]?.find(i => i.id === id);
  return item ? item.price ?? PRICES[kind] : undefined;
};

const GAME_NAMES = { president: 'President', 'oh-hell': 'Oh Hell', bs: 'BS', 'liars-dice': 'Liar’s Dice', bunco: 'Bunco', 'pass-the-chunk': 'Pass the Chunk', farkle: 'Farkle', yacht: 'Yacht', dutch: 'Dutch', chuggle: 'Chuggle',
  chunknames: 'Chunknames', nertz: 'Nertz', speed: 'Speed', 'tile-rummy': 'Tile Rummy' };
const KIND_NAMES = { games: 'New game', titles: 'Name title', emotes: 'Emote pack', backs: 'Card back', dice: 'Dice skin', waiting: 'Waiting game' };

// The rarest things in the app get the legendary reveal: every game, and the 100-chip card back and dice skin.
export const isLegendary = ({ kind, id }) => kind === 'games' || (['backs', 'dice'].includes(kind) && priceOf(kind, id) >= 100);

// What a level-up reward is called, for the card pack reveal.
export function describeReward({ kind, id }) {
  const item = kind === 'games' ? { id, name: GAME_NAMES[id] || id }
    : kind === 'titles' ? { name: id }
    : (ITEMS[kind]?.find(i => i.id === id) || { name: id });
  return { kind, id, label: KIND_NAMES[kind] || kind, ...item };
}
