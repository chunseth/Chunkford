// Imposter badges. Each check runs only on an Imposter result; s is your stats from the server.
export default {
  id: 'imposter',
  name: 'Imposter',
  badges: [
    { id: 'im-fooled', tier: 'medium', name: 'Nobody suspected a thing', text: 'Win as an imposter.', check: ({ me, s }) => me.won && s.imposter },
    { id: 'im-knew', tier: 'easy', name: 'I knew it', text: 'Vote for an imposter when the table catches them.', check: ({ s }) => s.votedRight },
    { id: 'im-not-me', tier: 'easy', name: 'Wasn’t me', text: 'Get voted out when you weren’t an imposter.', check: ({ s }) => s.wronglyAccused }
  ]
};
