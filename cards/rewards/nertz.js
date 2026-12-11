// Nertz badges. Each check runs only on a Nertz result; s is your stats from the server.
export default {
  id: 'nertz',
  name: 'Nertz',
  badges: [
    { id: 'ne-call', tier: 'easy', name: 'Nertz!', text: 'Empty your Nertz pile to end a round.', check: ({ s }) => s.nertzCalls >= 1 },
    { id: 'ne-again', tier: 'hard', name: 'Again?!', text: 'End 3 rounds of Nertz in one game.', check: ({ s }) => s.nertzCalls >= 3 },
    { id: 'ne-beat', tier: 'medium', name: 'Beat you to it', text: 'Win 5 races to a pile in one game of Nertz.', check: ({ s }) => s.beats >= 5 },
    { id: 'ne-slow', tier: 'easy', name: 'Too slow', text: 'Lose 5 races to a pile in one game of Nertz.', check: ({ s }) => s.beaten >= 5 }
  ]
};
