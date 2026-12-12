// Chuggle badges. Each check runs only on a Chuggle result; s is your stats from the server.
export default {
  id: 'chuggle',
  name: 'Chuggle',
  badges: [
    { id: 'cu-long', tier: 'hard', name: 'Show-off', text: 'Score a word of 8 or more letters in Chuggle.', check: ({ s }) => (s.longest || '').length >= 8 },
    { id: 'cu-ten', tier: 'medium', name: 'Dictionary', text: 'Score 10 words nobody else found in one game of Chuggle.', check: ({ s }) => s.words >= 10 },
    { id: 'cu-none', tier: 'easy', name: 'Everyone had that one', text: 'Finish a game of Chuggle with no scoring words.', check: ({ s }) => s.words === 0 }
  ]
};
