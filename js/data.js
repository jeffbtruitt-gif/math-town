// Game data: cars, upgrades, houses, add-ons, payouts.
// Prices are starting points to tune during playtesting.

export const CARS = {
  compact: {
    name: 'Old Rusty Car', brand: 'Rusty', price: 0, unlockLevel: 1,
    strength: 'Free starter. A little rusty!',
    stats: { speed: 3, accel: 4, handling: 6, offroad: 2 },
    color: '#4fa3ff',
  },
  pickup: {
    name: 'Ridgeback Pickup', brand: 'Ridgeback', price: 500, unlockLevel: 1,
    strength: 'Off-road',
    stats: { speed: 4, accel: 3, handling: 4, offroad: 7 },
    color: '#e0533d',
  },
  muscle: {
    name: 'Thunder V8', brand: 'Thunder', price: 1500, unlockLevel: 3,
    strength: 'Acceleration',
    stats: { speed: 6, accel: 8, handling: 4, offroad: 3 },
    color: '#ffb020',
  },
  monster: {
    name: 'Crusher Monster Truck', brand: 'Crusher', price: 3500, unlockLevel: 5,
    strength: 'Drives over small objects',
    stats: { speed: 5, accel: 5, handling: 3, offroad: 10 },
    color: '#38c172',
  },
  yukon: {
    name: 'Glacier Yukon', brand: 'Glacier', price: 2500, unlockLevel: 3, shape: 'pickup',
    strength: 'Big family SUV: tough off-road',
    stats: { speed: 5, accel: 4, handling: 4, offroad: 8 },
    color: '#2b2f36',
  },
  humvee: {
    name: 'Sarge Trailblazer', brand: 'Sarge', price: 4500, unlockLevel: 4, shape: 'pickup',
    strength: 'Army truck: the best off-road car',
    stats: { speed: 5, accel: 5, handling: 5, offroad: 10 },
    color: '#6b7a4f',
  },
  velar: {
    name: 'Highland Velar', brand: 'Highland', price: 5000, unlockLevel: 4, shape: 'pickup',
    strength: 'Fast SUV that can go anywhere',
    stats: { speed: 7, accel: 6, handling: 6, offroad: 7 },
    color: '#8a9096',
  },
  supercar: {
    name: 'Falcon 4S', brand: 'Falcon', price: 8000, unlockLevel: 6,
    strength: 'Top speed',
    stats: { speed: 10, accel: 8, handling: 8, offroad: 1 },
    color: '#9b5de5',
  },
  stradale: {
    name: 'Classico Stradale \'67', brand: 'Classico', price: 11000, unlockLevel: 6,
    strength: 'A classic racer: best handling in town',
    stats: { speed: 9, accel: 8, handling: 10, offroad: 1 },
    color: '#c8102e',
  },
  vision: {
    name: 'Regal Vision 6', brand: 'Regal', price: 13000, unlockLevel: 6,
    strength: 'A fancy concept car: super smooth and fast',
    stats: { speed: 9, accel: 9, handling: 8, offroad: 1 },
    color: '#5b1e4a',
  },
  diablo: {
    name: 'Toro SV', brand: 'Toro', price: 15000, unlockLevel: 6,
    strength: 'The fastest car in town',
    stats: { speed: 10, accel: 10, handling: 9, offroad: 1 },
    color: '#ffd400', topBonus: 3,
  },
  countach: {
    name: 'Toro 800-4', brand: 'Toro', price: 18000, unlockLevel: 6, shape: 'supercar',
    strength: 'The newest Toro: a sharp, wedge-shaped rocket',
    stats: { speed: 10, accel: 10, handling: 10, offroad: 1 },
    color: '#e8e8e8', topBonus: 4,
  },
  chiron: {
    name: 'Bolt Hyper', brand: 'Bolt', price: 22000, unlockLevel: 6, shape: 'supercar',
    strength: 'A two-tone hypercar: the top speed king',
    stats: { speed: 10, accel: 10, handling: 9, offroad: 1 },
    color: '#1f6fd1', topBonus: 5,
  },
  wrangler: {
    name: 'Canyon Rubicon 4x4', brand: 'Canyon', price: 4000, unlockLevel: 4, shape: 'pickup',
    strength: 'A rugged trail rig: climbs anything, splashes through mud',
    stats: { speed: 5, accel: 5, handling: 5, offroad: 10 },
    color: '#c62828',
  },
  corvette: {
    name: 'Sting C8 Convertible', brand: 'Sting', price: 9500, unlockLevel: 6, shape: 'supercar',
    strength: 'A mid-engine convertible: top down and fast',
    stats: { speed: 9, accel: 9, handling: 9, offroad: 1 },
    color: '#c9a227', topBonus: 1,
  },
  r8: {
    name: 'Ringmaster V10', brand: 'Ringmaster', price: 12000, unlockLevel: 6, shape: 'supercar',
    strength: 'All-wheel-drive grip: corners like it is on rails',
    stats: { speed: 9, accel: 9, handling: 10, offroad: 2 },
    color: '#e8e8e8', topBonus: 2,
  },
  db12: {
    name: 'Royal GT12', brand: 'Royal', price: 14000, unlockLevel: 6, shape: 'supercar',
    strength: 'A grand tourer: fast, smooth and very fancy',
    stats: { speed: 10, accel: 9, handling: 9, offroad: 1 },
    color: '#1d5c4a', topBonus: 2,
  },
  caspita: {
    name: "Caspita F1 '89", brand: 'Caspita', price: 16500, unlockLevel: 6, shape: 'supercar',
    strength: 'A race car for the road: only a couple were ever built',
    stats: { speed: 10, accel: 10, handling: 10, offroad: 1 },
    color: '#d32f2f', topBonus: 3,
  },
};
export const CAR_ORDER = ['compact', 'pickup', 'muscle', 'yukon', 'monster', 'wrangler', 'humvee', 'velar', 'supercar', 'corvette', 'stradale', 'r8', 'vision', 'db12', 'diablo', 'caspita', 'countach', 'chiron'];

// Each upgrade has 3 stages: cost and minimum equation level for each stage.
export const UPGRADES = {
  engine: { name: 'Engine', desc: 'More speed and power, and a deeper sound', costs: [200, 450, 800, 1400, 2400], levels: [1, 2, 3, 4, 6],
    tiers: ['Tuned', 'Sport', 'Performance', 'Race', 'Champion'] },
  turbo:  { name: 'Turbo', desc: 'A little faster, a lot louder (listen for the whistle!)', costs: [400, 900, 1700], levels: [2, 4, 5],
    tiers: ['Single turbo', 'Twin turbo', 'Race turbo'] },
  tires:  { name: 'Tires', desc: 'Grip and handling', costs: [150, 400, 800], levels: [1, 2, 4], tiers: ['Street', 'Sport', 'Racing slicks'] },
  neon: { name: 'Neon Lights', desc: 'Color-changing lights that glow under your car (best at night!)', costs: [150], levels: [1], tiers: ['Neon glow'] },
  springs: { name: 'Jump Springs', desc: 'Press J to jump: springs make you jump higher', costs: [200, 500, 1000], levels: [1, 3, 5], tiers: ['Bouncy', 'Super bouncy', 'Moon springs'] },
  armor:  { name: 'Armor', desc: 'Crashes hurt your car less: 25% less damage, then 50%, then 70%', costs: [200, 500, 1000], levels: [1, 3, 5], tiers: ['Bumpers', 'Steel plates', 'Tank armor'] },
  nitro:  { name: 'Nitro', desc: 'Hold Shift for a boost', costs: [250, 600, 1200], levels: [2, 4, 6], tiers: ['Small tank', 'Big tank', 'Double bottle'] },
};
export const UPGRADE_ORDER = ['engine', 'turbo', 'tires', 'armor', 'springs', 'nitro', 'neon'];
// how much of each crash's damage gets through, by armor stage (none, Bumpers, Steel plates, Tank armor)
export const ARMOR_DAMAGE = [1, 0.75, 0.5, 0.3];

export const PAINTS = ['#4fa3ff', '#e0533d', '#ffb020', '#38c172', '#9b5de5', '#f5f5f5', '#222831', '#ff6fb5', '#00c2c7', '#8d6e63'];

export const HOUSES = [
  { key: 'tent',     name: 'Tent',      price: 0,    level: 1, stalls: 1 },
  { key: 'cabin',    name: 'Cabin',     price: 400,  level: 1, stalls: 2 },
  { key: 'house',    name: 'House',     price: 1200, level: 2, stalls: 2 },
  { key: 'twostory', name: 'Two-Story', price: 3000, level: 4, stalls: 3 },
  { key: 'mansion',  name: 'Mansion',   price: 7000, level: 5, stalls: 4 },
];

export const ADDONS = {
  treehouse: { name: 'Treehouse', desc: 'A hangout in the yard', price: 300, max: 1, minTier: 1 },
  pool:      { name: 'Pool', desc: 'Splash!', price: 800, max: 1, minTier: 2 },
};

export const HOUSE_COLORS = ['#f4e1c1', '#cfe8ff', '#ffd6d6', '#d9f2d0', '#fff3b0', '#e2d4f7', '#ffffff', '#c9c9c9'];

export const PAYOUT = {
  equationBase: 10,      // + 4 per equation level
  equationPerLevel: 4,
  otherSkill: 8,
  streakEvery: 5,
  streakBonus: 15,
  hintPenalty: 0.5,       // multiplier on base when the hint was used
  pickup: 2,
};

export const SELL_BACK = 0.5;

// Repairs: coins per 1% of damage, and real seconds in the shop per 1% of damage.
export const REPAIR = {
  coinsPerPct: { compact: 0.05, pickup: 0.1, muscle: 0.15, yukon: 0.165, monster: 0.2, humvee: 0.235, velar: 0.265, supercar: 0.3, stradale: 0.365, vision: 0.385, diablo: 0.4, countach: 0.415, chiron: 0.45, wrangler: 0.22, corvette: 0.33, r8: 0.37, db12: 0.39, caspita: 0.41 }, // Dec 11: halved again (a full repair is now 5-45 coins)
  secondsPerPct: 0.6,   // 100% damage = 1 minute in the shop
  tow: 10,
};
export const LOANER = { name: 'Loaner Car', paint: '#9e9e9e' };

// One-time stunt challenges: each pays its reward once
export const STUNTS = [
  { id: 'hop', icon: '🦘', name: 'First hop', desc: 'Press J to jump', reward: 10 },
  { id: 'bigair', icon: '🛫', name: 'Big air', desc: 'Stay in the air for 1.5 seconds', reward: 15 },
  { id: 'spin', icon: '🌀', name: 'Spinner', desc: 'Land a 360 spin (steer in the air)', reward: 20 },
  { id: 'flip', icon: '🤸', name: 'Flipper', desc: 'Land a front flip (J again in the air)', reward: 25 },
  { id: 'combo', icon: '🎪', name: 'Show-off', desc: 'Land a flip and a 360 in one jump', reward: 40 },
  { id: 'river', icon: '🌊', name: 'River jumper', desc: 'Jump all the way over the river', reward: 30 },
  { id: 'mega', icon: '🚀', name: 'Mega jump', desc: 'Fly off the MEGA ramp on the east beach', reward: 30 },
  { id: 'sky', icon: '☁️', name: 'Sky high', desc: '3 seconds in the air in one jump', reward: 50 },
  { id: 'catcher', icon: '🪙', name: 'Coin catcher', desc: 'Grab 20 coins up in the air', reward: 25 },
  { id: 'loop', icon: '🎢', name: 'Loop-the-loop', desc: 'Drive all the way round the loop on the south beach', reward: 30 },
  { id: 'sailor', icon: '⛵', name: 'Sailor', desc: 'Take the boat from a dock (end of the pier or south beach)', reward: 15 },
  { id: 'islander', icon: '🏝️', name: 'Island hopper', desc: 'Visit an island bank (they pay double!)', reward: 30 },
  { id: 'treasure', icon: '🏴‍☠️', name: 'Pirate', desc: 'Find the treasure chest on the beach', reward: 20 },
];
