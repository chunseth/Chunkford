// Liar's Dice badges. Each check runs only on a Liar's Dice result; s is your stats from the server.
export default {
  id: 'liars-dice',
  name: 'Liar’s Dice',
  badges: [
    { id: 'ld-exact', tier: 'medium', name: 'On the nose', text: 'Win a challenge in Liar’s Dice where the bid was exactly right.', check: ({ s }) => s.exactCall },
    { id: 'ld-clean', tier: 'hard', name: 'Not a scratch', text: 'Win Liar’s Dice with all 5 dice.', check: ({ me, s }) => me.won && s.diceLeft >= 5 },
    { id: 'ld-thread', tier: 'medium', name: 'Hanging by a thread', text: 'Win Liar’s Dice with 1 die left.', check: ({ me, s }) => me.won && s.diceLeft === 1 }
  ]
};
