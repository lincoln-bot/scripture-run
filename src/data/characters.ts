export const runners = [
  { name: "David", cost: 0, chaser: "Goliath", asset: "Goliath" },
  {
    name: "Samson",
    cost: 500,
    chaser: "Philistine War Chariot & Lion",
    asset: "Chariot",
  },
  { name: "Daniel", cost: 1000, chaser: "Two Lions", asset: "Lions" },
  {
    name: "Jonah",
    cost: 1500,
    chaser: "Surging Leviathan Sea Wave",
    asset: "Wave",
  },
  {
    name: "Moses",
    cost: 2000,
    chaser: "Pharaoh’s Egyptian Chariots",
    asset: "Pharaoh",
  },
  { name: "Elijah", cost: 2500, chaser: "Ahab’s Royal Guards", asset: "Royal" },
  {
    name: "Esther",
    cost: 3000,
    chaser: "Haman’s Palace Guards",
    asset: "Palace",
  },
  { name: "Paul", cost: 4000, chaser: "Roman Centurions", asset: "Centurion" },
] as const;
export type Runner = (typeof runners)[number];
