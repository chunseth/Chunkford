// Speed badges. Each check runs only on a Speed result; s is your stats from the server.
const theirCards = ({ me, result }) => result.players.find(p => p !== me)?.stats?.cardsLeft;

export default {
  id: 'speed',
  name: 'Speed',
  badges: [
    { id: 'sd-blowout', tier: 'hard', name: 'Not even close', text: 'Win Speed while the other player still has 10 or more cards.', check: ctx => ctx.me.won && theirCards(ctx) >= 10 },
    { id: 'sd-hair', tier: 'medium', name: 'By a hair', text: 'Win Speed when the other player is down to 1 card.', check: ctx => ctx.me.won && theirCards(ctx) === 1 },
    { id: 'sd-stuck', tier: 'easy', name: 'Still shuffling', text: 'Lose Speed with 15 or more cards left.', check: ({ me, s }) => !me.won && s.cardsLeft >= 15 }
  ]
};
