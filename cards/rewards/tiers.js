// How much a badge pays when you claim it, by how hard it is to earn.
export const TIERS = {
  easy: { name: 'Easy', chips: 10, xp: 25 },
  medium: { name: 'Medium', chips: 25, xp: 50 },
  hard: { name: 'Hard', chips: 50, xp: 100 },
  epic: { name: 'Epic', chips: 100, xp: 200 }
};
export const tierOf = badge => TIERS[badge.tier] || TIERS.easy;
