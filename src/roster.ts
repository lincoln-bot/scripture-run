export const runners = [
  { name: "David", cost: 0, chaser: "Goliath", asset: "Goliath" },
  { name: "Samson", cost: 500, chaser: "Philistine chariot", asset: "Chariot" },
  { name: "Daniel", cost: 1000, chaser: "Lions", asset: "Lions" },
  { name: "Jonah", cost: 1500, chaser: "Giant wave", asset: "Wave" },
] as const;
export type Runner = (typeof runners)[number];
