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
  { name: "Joshua", cost: 3500, chaser: "Jericho Guards", asset: "Royal" },
  { name: "Deborah", cost: 0, chaser: "Sisera’s Chariots", asset: "Pharaoh" },
  { name: "Peter", cost: 0, chaser: "Storm Wave", asset: "Wave" },
  { name: "Gideon", cost: 0, chaser: "Midianite Guards", asset: "Palace" },
] as const;
export type Runner = (typeof runners)[number];

export type Hero = Runner["name"];
export const signatures: Record<Hero, readonly [string, string]> = {
  David: ["Stone Slingshot", "Smash obstacles in your lane · +25 each"],
  Samson: [
    "Pillar Smash",
    "Grow into a golden giant and break through hazards",
  ],
  Moses: ["Part the Waters", "Sweep all three lanes clear"],
  Daniel: ["Lion’s Roar", "Clear nearby threats before the barrels roll"],
  Jonah: ["Great Tide", "Ride a wave through hazards and gather coins"],
  Elijah: ["Fiery Chariot", "Fly above hazards at extra speed"],
  Esther: ["Royal Decree", "Rain down gold and triple coin pickups"],
  Paul: ["Armor of Light", "Block hits and turn each into 25 shekels"],
  Joshua: ["Jericho Trumpet", "Shatter pillars and arches within 60 m"],
  Deborah: [
    "Prophetic Slow-Mo",
    "Reveal safe lanes and slow time by 30% for 6s",
  ],
  Peter: ["Walk on Water", "Glide over low obstacles and pull in coins"],
  Gideon: ["300 Torch Blaze", "Burn through hazards and double your points"],
};
export const quests = {
  Deborah: ["answers", 15, "Answer 15 quiz questions correctly"],
  Peter: ["sea", 1000, "Run 1,000 m in the Red Sea across runs"],
  Gideon: ["torches", 3, "Collect 3 glowing Gideon Torches"],
} as const;
export function questFor(hero: Hero) {
  return hero in quests ? quests[hero as keyof typeof quests] : null;
}
