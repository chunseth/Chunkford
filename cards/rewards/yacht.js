// Yacht badges. Each check runs only on a Yacht result; s is your stats from the server.
export default {
  id: 'yacht',
  name: 'Yacht',
  badges: [
    { id: 'ya-one', tier: 'easy', name: 'Boat day', text: 'Score a Yacht.', check: ({ s }) => s.yachts >= 1 },
    { id: 'ya-two', tier: 'hard', name: 'Two boats', text: 'Score 2 Yachts in one game.', check: ({ s }) => s.yachts >= 2 },
    { id: 'ya-300', tier: 'hard', name: '300 club', text: 'Finish a game of Yacht with 300 or more.', check: ({ s }) => s.score >= 300 },
    { id: 'ya-wreck', tier: 'easy', name: 'Shipwreck', text: 'Finish a game of Yacht under 100.', check: ({ s }) => typeof s.score === 'number' && s.score < 100 }
  ]
};
