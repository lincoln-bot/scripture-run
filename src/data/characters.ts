export const runners = [
  { name: "David", cost: 0, chaser: "Goliath", asset: "Goliath" },
  {
    name: "Samson",
    cost: 1500,
    chaser: "Philistine War Chariot & Lion",
    asset: "Chariot",
  },
  { name: "Daniel", cost: 3000, chaser: "Two Lions", asset: "Lions" },
  {
    name: "Jonah",
    cost: 5000,
    chaser: "Surging Leviathan Sea Wave",
    asset: "Wave",
  },
  {
    name: "Moses",
    cost: 8000,
    chaser: "Pharaoh’s Egyptian Chariots",
    asset: "Pharaoh",
  },
  {
    name: "Elijah",
    cost: 12000,
    chaser: "Ahab’s Royal Guards",
    asset: "Royal",
  },
  {
    name: "Esther",
    cost: 16000,
    chaser: "Haman’s Palace Guards",
    asset: "Palace",
  },
  { name: "Paul", cost: 22000, chaser: "Roman Centurions", asset: "Centurion" },
  { name: "Joshua", cost: 30000, chaser: "Jericho Guards", asset: "Royal" },
  { name: "Deborah", cost: 0, chaser: "Sisera’s Chariots", asset: "Pharaoh" },
  { name: "Peter", cost: 0, chaser: "Storm Wave", asset: "Wave" },
  { name: "Gideon", cost: 0, chaser: "Midianite Guards", asset: "Palace" },
  {
    name: "Solomon",
    cost: 45000,
    chaser: "Palace Rebel Guards",
    asset: "Rebel",
  },
  { name: "Ruth", cost: 0, chaser: "Harvester Overseers", asset: "Harvester" },
  { name: "Joseph", cost: 0, chaser: "Potiphar’s Guards", asset: "Potiphar" },
  { name: "Nehemiah", cost: 0, chaser: "Sanballat’s Raiders", asset: "Raider" },
] as const;
export const prestige = {
  Solomon: "Royal Treasury · +25% pickup gold",
  Ruth: "Gleaner’s Grace · 40% wider magnet",
  Joseph: "Coat of Many Colors · +1 starting shield",
  Nehemiah: "Wall Builder · +3s shield time",
} as const;
export type Runner = (typeof runners)[number];

export type Hero = Runner["name"];
export const signatures: Record<Hero, readonly [string, string]> = {
  Solomon: ["Golden Temple Wave", "Turn obstacles into gold for 5s"],
  Ruth: ["Abundant Harvest", "Shower all three lanes with gold for 5s"],
  Joseph: [
    "Interpreter’s Foresight",
    "Dodge automatically at boosted speed for 5s",
  ],
  Nehemiah: [
    "Fortress Rampart",
    "Break through hazards behind a stone wall for 6s",
  ],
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
  Ruth: ["missions", 25, "Complete 25 daily missions"],
  Joseph: ["longest", 2000, "Reach 2,000 m in a single run"],
  Nehemiah: ["bestStreak", 10, "Revive 10 times in a row without a miss"],
  Deborah: ["answers", 40, "Answer 40 quiz questions correctly"],
  Peter: ["sea", 2500, "Run 2,500 m in the Red Sea across runs"],
  Gideon: ["torches", 10, "Collect 10 glowing Gideon Torches"],
} as const;
export function questFor(hero: Hero) {
  return hero in quests ? quests[hero as keyof typeof quests] : null;
}
