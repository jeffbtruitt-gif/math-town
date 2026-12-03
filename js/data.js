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
  supercar: {
    name: 'Falcon GT', brand: 'Falcon', price: 8000, unlockLevel: 6,
    strength: 'Top speed',
    stats: { speed: 10, accel: 8, handling: 8, offroad: 1 },
    color: '#9b5de5',
  },
};
export const CAR_ORDER = ['compact', 'pickup', 'muscle', 'monster', 'supercar'];

// Each upgrade has 3 stages: cost and minimum equation level for each stage.
export const UPGRADES = {
  engine: { name: 'Engine', desc: 'Top speed and acceleration', costs: [200, 500, 1000], levels: [1, 3, 5] },
  tires:  { name: 'Tires', desc: 'Grip and handling', costs: [150, 400, 800], levels: [1, 2, 4] },
  nitro:  { name: 'Nitro', desc: 'Hold Shift for a boost', costs: [250, 600, 1200], levels: [2, 4, 6] },
};
export const UPGRADE_ORDER = ['engine', 'tires', 'nitro'];

export const PAINTS = ['#4fa3ff', '#e0533d', '#ffb020', '#38c172', '#9b5de5', '#f5f5f5', '#222831', '#ff6fb5', '#00c2c7', '#8d6e63'];

export const HOUSES = [
  { key: 'tent',     name: 'Tent',      price: 0,    level: 1, stalls: 1 },
  { key: 'cabin',    name: 'Cabin',     price: 400,  level: 1, stalls: 2 },
  { key: 'house',    name: 'House',     price: 1200, level: 2, stalls: 2 },
  { key: 'twostory', name: 'Two-Story', price: 3000, level: 4, stalls: 3 },
  { key: 'mansion',  name: 'Mansion',   price: 7000, level: 5, stalls: 4 },
];

export const ADDONS = {
  stall:     { name: 'Extra garage stall', desc: 'Room for one more car', price: 600, max: 2, minTier: 1 },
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
  coinsPerPct: { compact: 1, pickup: 2, muscle: 3, monster: 4, supercar: 6 },
  secondsPerPct: 1.2,   // 100% damage = 2 minutes in the shop
  tow: 20,
};
export const LOANER = { name: 'Loaner Car', paint: '#9e9e9e' };
