import type {
  ActivePowerUp,
  BuildingFootprint,
  ComboState,
  CompanyRankInfo,
  ContractStatus,
  DerivedTruckStats,
  FleetUpgrades,
  LampProp,
  PowerUpType,
  PropertyDef,
  PropertyId,
  PropertyLevels,
  SnowCell,
  TruckPaintDef,
  TruckPaintId,
  TycoonGoalStatus,
  TycoonState,
  UpgradeDef,
  UpgradeId,
  UpgradeLevels,
  VillageMap,
  VipMission,
  ZoneId,
} from './types';

export const GRID_SIZE = 28;
export const CELL_SIZE = 1.6;
export const WORLD_HALF_SIZE = (GRID_SIZE * CELL_SIZE) / 2;
export const NEXT_STORM_CLEAR_THRESHOLD = 0.72;
export const TYCOON_MILESTONE_EARNED = 7500;

export const UPGRADE_DEFS: Record<UpgradeId, UpgradeDef> = {
  blade: {
    id: 'blade',
    name: 'Wide Blade',
    shortDesc: 'Clears a wider swath of snow per pass',
    keyHint: '1',
    baseCost: 45,
    costMultiplier: 1.85,
    minLevel: 1,
    maxLevel: 5,
  },
  engine: {
    id: 'engine',
    name: 'Turbo Engine',
    shortDesc: 'Higher drive speed & faster turbo recharge',
    keyHint: '2',
    baseCost: 60,
    costMultiplier: 1.8,
    minLevel: 1,
    maxLevel: 5,
  },
  salt: {
    id: 'salt',
    name: 'Heated Salt',
    shortDesc: '+35% coin payout per cleared tile',
    keyHint: '3',
    baseCost: 75,
    costMultiplier: 1.9,
    minLevel: 1,
    maxLevel: 5,
  },
  combo: {
    id: 'combo',
    name: 'Combo Heat',
    shortDesc: 'Higher max multiplier & longer combo window',
    keyHint: '4',
    baseCost: 85,
    costMultiplier: 1.85,
    minLevel: 1,
    maxLevel: 5,
  },
  helpers: {
    id: 'helpers',
    name: 'Helper Plow',
    shortDesc: 'Deploys an autonomous mini-plow to your fleet',
    keyHint: '5',
    baseCost: 150,
    costMultiplier: 2.1,
    minLevel: 0,
    maxLevel: 3,
  },
};

export const UPGRADE_ORDER: UpgradeId[] = [
  'blade',
  'engine',
  'salt',
  'combo',
  'helpers',
];

export function createInitialUpgrades(): UpgradeLevels {
  return {
    blade: 1,
    engine: 1,
    salt: 1,
    combo: 1,
    helpers: 0,
  };
}

export function getUpgradeCost(id: UpgradeId, currentLevel: number): number {
  const def = UPGRADE_DEFS[id];
  const steps = Math.max(0, currentLevel - def.minLevel);
  return Math.round((def.baseCost * Math.pow(def.costMultiplier, steps)) / 5) * 5;
}

export function isUpgradeMaxed(id: UpgradeId, currentLevel: number): boolean {
  return currentLevel >= UPGRADE_DEFS[id].maxLevel;
}

export function canPurchaseUpgrade(
  coins: number,
  upgrades: UpgradeLevels,
  id: UpgradeId,
): boolean {
  const level = upgrades[id];
  if (isUpgradeMaxed(id, level)) return false;
  return coins >= getUpgradeCost(id, level);
}

export function purchaseUpgrade(
  state: TycoonState,
  id: UpgradeId,
): { ok: boolean; cost: number; newLevel: number } {
  const level = state.upgrades[id];
  if (!canPurchaseUpgrade(state.coins, state.upgrades, id)) {
    return { ok: false, cost: 0, newLevel: level };
  }
  const cost = getUpgradeCost(id, level);
  state.coins -= cost;
  state.upgrades[id] = level + 1;
  if (id === 'helpers') {
    state.fleet.miniPlows = state.upgrades.helpers;
  }
  return { ok: true, cost, newLevel: level + 1 };
}

export function countAffordableUpgrades(
  coins: number,
  upgrades: UpgradeLevels,
): number {
  let count = 0;
  for (const id of UPGRADE_ORDER) {
    if (canPurchaseUpgrade(coins, upgrades, id)) count++;
  }
  return count;
}

export function getDerivedTruckStats(upgrades: UpgradeLevels): DerivedTruckStats {
  return {
    bladeWidth: 2.3 + (upgrades.blade - 1) * 0.58,
    clearRadius: 1.45 + (upgrades.blade - 1) * 0.34,
    maxSpeed: 8.6 + (upgrades.engine - 1) * 1.45,
    turboSpeed: 13.8 + (upgrades.engine - 1) * 2.0,
    acceleration: 20 + (upgrades.engine - 1) * 3.5,
    payoutMultiplier: 1 + (upgrades.salt - 1) * 0.35,
    maxCombo: 4 + (upgrades.combo - 1) * 1.5, // 4, 5.5 -> floor 5, 7, 8, 10 handled via Math.round
    comboDuration: 2.8 + (upgrades.combo - 1) * 0.72,
    helperCount: upgrades.helpers,
  };
}

export function getMaxComboInteger(comboLevel: number): number {
  const caps = [4, 5, 7, 8, 10];
  return caps[Math.max(0, Math.min(caps.length - 1, comboLevel - 1))];
}

export function getDayPayoutMultiplier(stormDay: number): number {
  return 1 + (Math.max(1, stormDay) - 1) * 0.45;
}

export function advanceCombo(
  combo: ComboState,
  comboLevel: number,
  streakGain = 1,
): { leveledUp: boolean; multiplier: number } {
  const stats = getDerivedTruckStats({
    blade: 1,
    engine: 1,
    salt: 1,
    combo: comboLevel,
    helpers: 0,
  });
  const maxMult = getMaxComboInteger(comboLevel);
  const prevMult = combo.multiplier;
  combo.streak += streakGain;
  const computed = Math.min(maxMult, 1 + Math.floor(combo.streak / 6));
  combo.multiplier = computed;
  combo.maxTimer = stats.comboDuration;
  combo.timer = stats.comboDuration;
  if (computed > combo.bestMultiplier) {
    combo.bestMultiplier = computed;
  }
  return { leveledUp: computed > prevMult, multiplier: computed };
}

export function decayCombo(combo: ComboState, dt: number): boolean {
  if (combo.timer <= 0) return false;
  combo.timer = Math.max(0, combo.timer - dt);
  if (combo.timer === 0) {
    combo.streak = 0;
    combo.multiplier = 1;
    return true;
  }
  return false;
}

export function calculateTilePayout(
  cell: Pick<SnowCell, 'maxDepth' | 'isGolden'>,
  comboMultiplier: number,
  saltLevel: number,
  stormDay: number,
  feverActive = false,
  depotLevel = 0,
  prestigeMultiplier = 1,
): number {
  const base = cell.isGolden ? 14 : cell.maxDepth >= 2 ? 6 : 3;
  const saltMult = 1 + (saltLevel - 1) * 0.35;
  const dayMult = getDayPayoutMultiplier(stormDay);
  const feverMult = feverActive ? 2 : 1;
  const depotMult = 1 + depotLevel * 0.2;
  return Math.max(
    1,
    Math.round(
      base *
        comboMultiplier *
        saltMult *
        dayMult *
        feverMult *
        depotMult *
        prestigeMultiplier,
    ),
  );
}

// ---- Village Properties & Passive Tycoon Income ----

export const PROPERTY_DEFS: Record<PropertyId, PropertyDef> = {
  bakery: {
    id: 'bakery',
    name: 'Hearth Bakery',
    zone: 'bakery',
    perkDesc: '+$4/s passive (+50% when Bakery Lane cleared)',
    baseCost: 80,
    costMultiplier: 2.0,
    baseIncomePerSec: 4,
    maxLevel: 3,
  },
  depot: {
    id: 'depot',
    name: 'Pine Salt Depot',
    zone: 'depot',
    perkDesc: '+$6/s passive & +20% coin value on all plowed tiles',
    baseCost: 135,
    costMultiplier: 2.05,
    baseIncomePerSec: 6,
    maxLevel: 3,
  },
  lodge: {
    id: 'lodge',
    name: 'Timber Ski Lodge',
    zone: 'lodge',
    perkDesc: '+$10/s passive & +35% VIP rescue payouts',
    baseCost: 220,
    costMultiplier: 2.1,
    baseIncomePerSec: 10,
    maxLevel: 3,
  },
  clocktower: {
    id: 'clocktower',
    name: 'Civic Clock Hall',
    zone: 'plaza',
    perkDesc: '+$16/s passive & +20% contract bonus payouts',
    baseCost: 340,
    costMultiplier: 2.15,
    baseIncomePerSec: 16,
    maxLevel: 3,
  },
};

export const PROPERTY_ORDER: PropertyId[] = [
  'bakery',
  'depot',
  'lodge',
  'clocktower',
];

export function createInitialProperties(): PropertyLevels {
  return {
    bakery: 0,
    depot: 0,
    lodge: 0,
    clocktower: 0,
  };
}

export function createInitialFleet(): FleetUpgrades {
  return {
    miniPlows: 0,
    heavyRig: 0,
    fleetSpeed: 1,
    autoStorm: false,
  };
}

export function getPropertyCost(id: PropertyId, currentLevel: number): number {
  const def = PROPERTY_DEFS[id];
  return Math.round((def.baseCost * Math.pow(def.costMultiplier, currentLevel)) / 5) * 5;
}

export function canPurchaseProperty(
  coins: number,
  properties: PropertyLevels,
  id: PropertyId,
): boolean {
  const lvl = properties[id];
  if (lvl >= PROPERTY_DEFS[id].maxLevel) return false;
  return coins >= getPropertyCost(id, lvl);
}

export function purchaseProperty(
  state: TycoonState,
  id: PropertyId,
): { ok: boolean; cost: number; newLevel: number } {
  if (!canPurchaseProperty(state.coins, state.properties, id)) {
    return { ok: false, cost: 0, newLevel: state.properties[id] };
  }
  const cost = getPropertyCost(id, state.properties[id]);
  state.coins -= cost;
  state.properties[id] += 1;
  return { ok: true, cost, newLevel: state.properties[id] };
}

export function calculatePassiveIncomePerSec(
  state: Pick<TycoonState, 'properties' | 'contracts' | 'stormDay' | 'totalEarned'>,
): number {
  const rank = getCompanyRank(state.totalEarned);
  const dayMult = 1 + (Math.max(1, state.stormDay) - 1) * 0.25;
  let total = 0;

  for (const id of PROPERTY_ORDER) {
    const lvl = state.properties[id];
    if (lvl <= 0) continue;
    const def = PROPERTY_DEFS[id];
    const zoneContract = state.contracts.find((c) => c.zone === def.zone);
    const zoneBonus = zoneContract?.completed ? 1.5 : 1.0;
    total += def.baseIncomePerSec * lvl * zoneBonus;
  }

  return Math.round(total * dayMult * rank.prestigeMultiplier * 10) / 10;
}

// ---- Deep Fleet Upgrades ----

export const HEAVY_RIG_COST = 360;
export const AUTO_STORM_COST = 240;

export function getFleetSpeedCost(currentLevel: number): number {
  return Math.round((125 * Math.pow(1.9, Math.max(0, currentLevel - 1))) / 5) * 5;
}

export function purchaseHeavyRig(state: TycoonState): { ok: boolean; cost: number } {
  if (state.fleet.heavyRig >= 1 || state.coins < HEAVY_RIG_COST) {
    return { ok: false, cost: 0 };
  }
  state.coins -= HEAVY_RIG_COST;
  state.fleet.heavyRig = 1;
  return { ok: true, cost: HEAVY_RIG_COST };
}

export function purchaseFleetSpeed(
  state: TycoonState,
): { ok: boolean; cost: number; newLevel: number } {
  if (state.fleet.fleetSpeed >= 4) {
    return { ok: false, cost: 0, newLevel: state.fleet.fleetSpeed };
  }
  const cost = getFleetSpeedCost(state.fleet.fleetSpeed);
  if (state.coins < cost) {
    return { ok: false, cost: 0, newLevel: state.fleet.fleetSpeed };
  }
  state.coins -= cost;
  state.fleet.fleetSpeed += 1;
  return { ok: true, cost, newLevel: state.fleet.fleetSpeed };
}

export function purchaseAutoStorm(state: TycoonState): { ok: boolean; cost: number } {
  if (state.fleet.autoStorm || state.coins < AUTO_STORM_COST) {
    return { ok: false, cost: 0 };
  }
  state.coins -= AUTO_STORM_COST;
  state.fleet.autoStorm = true;
  return { ok: true, cost: AUTO_STORM_COST };
}

// ---- Company Rank Ladder & Prestige ----

const COMPANY_RANKS: Array<{ level: number; title: string; minEarned: number }> = [
  { level: 1, title: 'Solo Shoveler', minEarned: 0 },
  { level: 2, title: 'Village Contractor', minEarned: 350 },
  { level: 3, title: 'Alpine Fleet Owner', minEarned: 1200 },
  { level: 4, title: 'Winter Resort Mogul', minEarned: 3200 },
  { level: 5, title: 'Grand Frost Tycoon', minEarned: 7500 },
];

export function getCompanyRank(totalEarned: number): CompanyRankInfo {
  let idx = 0;
  for (let i = COMPANY_RANKS.length - 1; i >= 0; i--) {
    if (totalEarned >= COMPANY_RANKS[i].minEarned) {
      idx = i;
      break;
    }
  }
  const cur = COMPANY_RANKS[idx];
  const next = idx < COMPANY_RANKS.length - 1 ? COMPANY_RANKS[idx + 1] : null;
  return {
    level: cur.level,
    title: cur.title,
    minEarned: cur.minEarned,
    nextThreshold: next ? next.minEarned : null,
    prestigeMultiplier: 1 + (cur.level - 1) * 0.15,
  };
}

// ---- Claimable Tycoon Business Goals ----

export function evaluateTycoonGoals(state: TycoonState): TycoonGoalStatus[] {
  const ownedProps = PROPERTY_ORDER.filter((id) => state.properties[id] > 0).length;
  const totalFleet = state.fleet.miniPlows + state.fleet.heavyRig;

  const raw: Array<{
    id: string;
    title: string;
    current: number;
    target: number;
    reward: number;
  }> = [
    {
      id: 'tiles_80',
      title: 'Clear 80 Snow Drifts',
      current: state.totalTilesCleared,
      target: 80,
      reward: 95,
    },
    {
      id: 'combo_4',
      title: 'Hit a 4x Snow Combo',
      current: state.combo.bestMultiplier,
      target: 4,
      reward: 110,
    },
    {
      id: 'props_2',
      title: 'Acquire 2 Village Businesses',
      current: ownedProps,
      target: 2,
      reward: 190,
    },
    {
      id: 'fleet_2',
      title: 'Deploy 2 Autonomous Plows',
      current: totalFleet,
      target: 2,
      reward: 240,
    },
    {
      id: 'vip_2',
      title: 'Complete 2 VIP Rescues',
      current: state.vipRescuesCompleted,
      target: 2,
      reward: 260,
    },
    {
      id: 'day_3',
      title: 'Reach Storm Day 3',
      current: state.stormDay,
      target: 3,
      reward: 420,
    },
  ];

  return raw.map((g) => ({
    ...g,
    current: Math.min(g.current, g.target),
    completed: g.current >= g.target,
    claimed: state.claimedGoals.includes(g.id),
  }));
}

export function claimTycoonGoal(
  state: TycoonState,
  goalId: string,
): { ok: boolean; reward: number; title: string } {
  const goals = evaluateTycoonGoals(state);
  const goal = goals.find((g) => g.id === goalId);
  if (!goal || !goal.completed || goal.claimed) {
    return { ok: false, reward: 0, title: '' };
  }
  state.claimedGoals = [...state.claimedGoals, goalId];
  state.coins += goal.reward;
  state.totalEarned += goal.reward;
  return { ok: true, reward: goal.reward, title: goal.title };
}

export function countAffordableTycoonActions(state: TycoonState): number {
  let count = countAffordableUpgrades(state.coins, state.upgrades);
  for (const id of PROPERTY_ORDER) {
    if (canPurchaseProperty(state.coins, state.properties, id)) count++;
  }
  if (state.fleet.heavyRig < 1 && state.coins >= HEAVY_RIG_COST) count++;
  if (
    state.fleet.fleetSpeed < 4 &&
    state.coins >= getFleetSpeedCost(state.fleet.fleetSpeed)
  ) {
    count++;
  }
  if (!state.fleet.autoStorm && state.coins >= AUTO_STORM_COST) count++;
  const claimable = evaluateTycoonGoals(state).filter(
    (g) => g.completed && !g.claimed,
  ).length;
  return count + claimable;
}

export const TRUCK_PAINTS: Record<TruckPaintId, TruckPaintDef> = {
  crimson: {
    id: 'crimson',
    name: 'Alpine Crimson',
    hex: 0xc83e31,
    swatch: '#c83e31',
    cost: 0,
  },
  sapphire: {
    id: 'sapphire',
    name: 'Nordic Sapphire',
    hex: 0x2c68a8,
    swatch: '#2c68a8',
    cost: 120,
  },
  mint: {
    id: 'mint',
    name: 'Glacier Mint',
    hex: 0x2d8f7e,
    swatch: '#2d8f7e',
    cost: 220,
  },
  gold: {
    id: 'gold',
    name: 'Tycoon Gold',
    hex: 0xd99b26,
    swatch: '#d99b26',
    cost: 420,
  },
};

export const TRUCK_PAINT_ORDER: TruckPaintId[] = [
  'crimson',
  'sapphire',
  'mint',
  'gold',
];

export const POWERUP_META: Record<
  PowerUpType,
  { label: string; duration: number; colorHex: number }
> = {
  mega: { label: 'Mega Blade 2x', duration: 10, colorHex: 0xf5c258 },
  fever: { label: 'Coin Fever 2x', duration: 12, colorHex: 0xff7b42 },
  nitro: { label: 'Cocoa Nitro', duration: 10, colorHex: 0x56ccf2 },
};

export function activatePowerUp(state: TycoonState, type: PowerUpType): ActivePowerUp {
  const meta = POWERUP_META[type];
  const next: ActivePowerUp = {
    type,
    remaining: meta.duration,
    duration: meta.duration,
  };
  state.activePowerUp = next;
  return next;
}

export function tickPowerUp(state: TycoonState, dt: number): boolean {
  if (!state.activePowerUp || dt <= 0) return false;
  state.activePowerUp.remaining = Math.max(0, state.activePowerUp.remaining - dt);
  if (state.activePowerUp.remaining === 0) {
    state.activePowerUp = null;
    return true;
  }
  return false;
}

export function getEffectiveTruckStats(
  upgrades: UpgradeLevels,
  activePowerUp: ActivePowerUp | null,
): DerivedTruckStats {
  const base = getDerivedTruckStats(upgrades);
  if (!activePowerUp) return base;
  if (activePowerUp.type === 'mega') {
    return {
      ...base,
      bladeWidth: base.bladeWidth * 1.65,
      clearRadius: base.clearRadius * 1.55,
    };
  }
  if (activePowerUp.type === 'nitro') {
    return {
      ...base,
      maxSpeed: base.maxSpeed * 1.38,
      turboSpeed: base.turboSpeed * 1.32,
      acceleration: base.acceleration * 1.35,
    };
  }
  return base;
}

export const NOVA_CHARGE_PER_TILE = 5.5;
export const NOVA_BLAST_RADIUS = 5.8;

export function chargeNova(state: TycoonState, amount: number): boolean {
  const wasReady = state.novaCharge >= 100;
  state.novaCharge = Math.min(100, state.novaCharge + amount);
  return !wasReady && state.novaCharge >= 100;
}

export function consumeNova(state: TycoonState): boolean {
  if (state.novaCharge < 100) return false;
  state.novaCharge = 0;
  return true;
}

const VIP_TITLES = [
  'Stranded Cocoa Van',
  'Alpine Mail Sleigh',
  'Mountain Ski Shuttle',
  'Bakery Delivery Truck',
];

export function createVipMission(
  id: number,
  cell: Pick<SnowCell, 'x' | 'z'>,
  stormDay: number,
): VipMission {
  const title = VIP_TITLES[id % VIP_TITLES.length];
  const dayMult = getDayPayoutMultiplier(stormDay);
  const reward = Math.round((165 * dayMult) / 5) * 5;
  return {
    id,
    title,
    x: cell.x,
    z: cell.z,
    remaining: 28,
    duration: 28,
    reward,
  };
}

export function tickVipMission(state: TycoonState, dt: number): boolean {
  if (!state.vipMission || dt <= 0) return false;
  state.vipMission.remaining = Math.max(0, state.vipMission.remaining - dt);
  if (state.vipMission.remaining === 0) {
    state.vipMission = null;
    return true;
  }
  return false;
}

export function completeVipMission(state: TycoonState): number {
  if (!state.vipMission) return 0;
  const lodgeBonus = 1 + state.properties.lodge * 0.35;
  const prestige = getCompanyRank(state.totalEarned).prestigeMultiplier;
  const reward = Math.round(state.vipMission.reward * lodgeBonus * prestige);
  state.coins += reward;
  state.totalEarned += reward;
  state.vipRescuesCompleted += 1;
  state.vipMission = null;
  advanceCombo(state.combo, state.upgrades.combo, 5);
  chargeNova(state, 35);
  return reward;
}

export function unlockOrEquipPaint(
  state: TycoonState,
  paintId: TruckPaintId,
): { ok: boolean; purchased: boolean; cost: number } {
  const def = TRUCK_PAINTS[paintId];
  if (state.unlockedPaints.includes(paintId)) {
    state.equippedPaint = paintId;
    return { ok: true, purchased: false, cost: 0 };
  }
  if (state.coins < def.cost) {
    return { ok: false, purchased: false, cost: def.cost };
  }
  state.coins -= def.cost;
  state.unlockedPaints = [...state.unlockedPaints, paintId];
  state.equippedPaint = paintId;
  return { ok: true, purchased: true, cost: def.cost };
}

// Deterministic hash for repeatable cozy drift layout per storm day
function hash2D(gx: number, gz: number, seed: number): number {
  let n = gx * 374761393 + gz * 668265263 + seed * 1442695041;
  n = (n ^ (n >> 13)) * 1274126177;
  return ((n ^ (n >> 16)) >>> 0) / 4294967295;
}

export function gridToWorld(g: number): number {
  return (g + 0.5) * CELL_SIZE - WORLD_HALF_SIZE;
}

export function worldToGrid(w: number): number {
  return Math.floor((w + WORLD_HALF_SIZE) / CELL_SIZE);
}

const VILLAGE_BUILDINGS: BuildingFootprint[] = [
  // Central tall landmark: Alpine Clock Tower Gazebo right in the plaza heart
  {
    id: 'clocktower',
    name: 'Alpine Clock Tower',
    zone: 'plaza',
    x: 0,
    z: 0,
    width: 3.4,
    depth: 3.4,
    height: 8.2,
    roofColor: 0x3b4e63,
    wallColor: 0xe6dcc8,
    kind: 'clocktower',
    rotationY: 0,
  },
  // Northwest: Cozy Hearth Bakery
  {
    id: 'bakery',
    name: 'Hearth Bakery',
    zone: 'bakery',
    x: -12.8,
    z: -11.2,
    width: 6.0,
    depth: 4.8,
    height: 4.0,
    roofColor: 0x9b3d35,
    wallColor: 0xf1e6d2,
    kind: 'bakery',
    rotationY: 0,
  },
  // Northeast: Cedar Timber Lodge
  {
    id: 'lodge',
    name: 'Timber Lodge',
    zone: 'lodge',
    x: 12.8,
    z: -11.2,
    width: 6.4,
    depth: 5.0,
    height: 4.6,
    roofColor: 0x2f5a4f,
    wallColor: 0x8b5a3c,
    kind: 'lodge',
    rotationY: 0,
  },
  // Southwest: Pine Snowplow Depot
  {
    id: 'depot',
    name: 'Pine Plow Depot',
    zone: 'depot',
    x: -12.8,
    z: 11.4,
    width: 6.2,
    depth: 4.8,
    height: 3.8,
    roofColor: 0xc27c2e,
    wallColor: 0x5c6670,
    kind: 'depot',
    rotationY: 0,
  },
  // Southeast: Lantern Chalet
  {
    id: 'chalet_se',
    name: 'Lantern Chalet',
    zone: 'avenue',
    x: 12.8,
    z: 11.2,
    width: 5.6,
    depth: 4.6,
    height: 3.8,
    roofColor: 0x7a4236,
    wallColor: 0xede2cc,
    kind: 'chalet',
    rotationY: 0,
  },
  // North edge cottage
  {
    id: 'chalet_n',
    name: 'North Ridge Cottage',
    zone: 'lodge',
    x: 0,
    z: -19.2,
    width: 5.8,
    depth: 4.2,
    height: 3.6,
    roofColor: 0x455c73,
    wallColor: 0xf2e9d8,
    kind: 'chalet',
    rotationY: 0,
  },
  // East edge cottage
  {
    id: 'chalet_e',
    name: 'Spruce Cottage',
    zone: 'avenue',
    x: 19.4,
    z: 0,
    width: 4.4,
    depth: 5.6,
    height: 3.5,
    roofColor: 0x8c4a32,
    wallColor: 0xe9dec8,
    kind: 'chalet',
    rotationY: Math.PI / 2,
  },
];

function classifyRoadZone(gx: number, gz: number): ZoneId | null {
  // Perimeter margin (kept as forest/meadow)
  if (gx < 2 || gx > GRID_SIZE - 3 || gz < 2 || gz > GRID_SIZE - 3) {
    return null;
  }

  // Central Clock Tower Plaza (cells around center, excluding the clocktower base itself)
  const inPlaza = gx >= 10 && gx <= 17 && gz >= 10 && gz <= 17;
  if (inPlaza) return 'plaza';

  // Wide Main Cross Avenues (4 tiles wide -> 6.4m wide!)
  const onNS = gx >= 12 && gx <= 15 && gz >= 4 && gz <= 23;
  const onEW = gz >= 12 && gz <= 15 && gx >= 4 && gx <= 23;

  // Outer Village Ring Road (3 tiles wide -> 4.8m wide!)
  const onWestRing = gx >= 3 && gx <= 5 && gz >= 3 && gz <= 24;
  const onEastRing = gx >= 22 && gx <= 24 && gz >= 3 && gz <= 24;
  const onNorthRing = gz >= 3 && gz <= 5 && gx >= 3 && gx <= 24;
  const onSouthRing = gz >= 22 && gz <= 24 && gx >= 3 && gx <= 24;

  // Cozy Neighborhood Driveways / Aprons
  const inBakeryApron = gx >= 6 && gx <= 11 && gz >= 6 && gz <= 11;
  const inLodgeApron = gx >= 16 && gx <= 21 && gz >= 6 && gz <= 11;
  const inDepotApron = gx >= 6 && gx <= 11 && gz >= 16 && gz <= 21;
  const inChaletApron = gx >= 16 && gx <= 21 && gz >= 16 && gz <= 21;

  if (inBakeryApron) return 'bakery';
  if (inLodgeApron) return 'lodge';
  if (inDepotApron) return 'depot';
  if (inChaletApron) return 'avenue';

  if (onNS || onEW || onWestRing || onEastRing || onNorthRing || onSouthRing) {
    if (gx < 12 && gz < 12) return 'bakery';
    if (gx > 15 && gz < 12) return 'lodge';
    if (gx < 12 && gz > 15) return 'depot';
    return 'avenue';
  }

  return null;
}

export function pointHitsBuilding(
  x: number,
  z: number,
  buildings: BuildingFootprint[],
  padding = 0.75,
): boolean {
  for (const b of buildings) {
    const hw = b.width * 0.5 + padding;
    const hd = b.depth * 0.5 + padding;
    if (Math.abs(x - b.x) < hw && Math.abs(z - b.z) < hd) {
      return true;
    }
  }
  return false;
}

export function createVillageMap(stormDay = 1): VillageMap {
  const buildings = VILLAGE_BUILDINGS.map((b) => ({ ...b }));
  const cells: SnowCell[] = [];
  let idx = 0;

  for (let gz = 0; gz < GRID_SIZE; gz++) {
    for (let gx = 0; gx < GRID_SIZE; gx++) {
      const zone = classifyRoadZone(gx, gz);
      if (!zone) continue;

      const x = gridToWorld(gx);
      const z = gridToWorld(gz);

      // Exclude tiles underneath buildings (with slight apron clearance)
      if (pointHitsBuilding(x, z, buildings, 0.35)) continue;

      const r = hash2D(gx, gz, stormDay);
      const goldenChance = Math.min(0.11, 0.045 + (stormDay - 1) * 0.02);
      const deepChance = Math.min(0.45, 0.18 + (stormDay - 1) * 0.08);

      let maxDepth = 1;
      let isGolden = false;
      if (r < goldenChance) {
        maxDepth = 2;
        isGolden = true;
      } else if (r < goldenChance + deepChance) {
        maxDepth = 2;
      }

      cells.push({
        index: idx++,
        gx,
        gz,
        x,
        z,
        zone,
        maxDepth,
        depth: maxDepth,
        isGolden,
        cleared: false,
      });
    }
  }

  // Vintage alpine streetlamps placed cleanly on sidewalks/corners outside road centerlines
  const lamps: LampProp[] = [
    { x: -6.8, z: -6.8 },
    { x: 6.8, z: -6.8 },
    { x: -6.8, z: 6.8 },
    { x: 6.8, z: 6.8 },
    { x: -17.4, z: -6.2 },
    { x: 17.4, z: -6.2 },
    { x: -17.4, z: 6.2 },
    { x: 17.4, z: 6.2 },
    { x: -6.2, z: -17.4 },
    { x: 6.2, z: -17.4 },
    { x: -6.2, z: 17.4 },
    { x: 6.2, z: 17.4 },
  ];

  // Spawn on the wide south main avenue, facing North-West toward the Clock Tower & snowy plaza
  // Guaranteed open path >= 4 tiles wide, clear sightline to landmark
  return {
    gridSize: GRID_SIZE,
    cellSize: CELL_SIZE,
    worldHalfSize: WORLD_HALF_SIZE,
    cells,
    buildings,
    lamps,
    spawn: {
      x: 0.4,
      z: 9.6,
      heading: Math.PI, // facing -Z toward plaza & clocktower
    },
  };
}

const CONTRACT_TITLES: Record<Exclude<ZoneId, 'avenue'>, string> = {
  plaza: 'Clock Tower Plaza',
  bakery: 'Hearth Bakery Lane',
  lodge: 'Timber Lodge Drive',
  depot: 'Pine Depot Yard',
};

const CONTRACT_BASE_REWARDS: Record<Exclude<ZoneId, 'avenue'>, number> = {
  plaza: 110,
  bakery: 140,
  lodge: 155,
  depot: 145,
};

export function buildContractsForMap(
  map: VillageMap,
  stormDay: number,
): ContractStatus[] {
  const zones: Array<Exclude<ZoneId, 'avenue'>> = [
    'plaza',
    'bakery',
    'lodge',
    'depot',
  ];
  const dayMult = getDayPayoutMultiplier(stormDay);

  return zones.map((zone) => {
    const totalCount = map.cells.filter((c) => c.zone === zone).length;
    return {
      zone,
      title: CONTRACT_TITLES[zone],
      clearedCount: 0,
      totalCount,
      reward: Math.round((CONTRACT_BASE_REWARDS[zone] * dayMult) / 5) * 5,
      completed: false,
    };
  });
}

export function createInitialTycoonState(map: VillageMap): TycoonState {
  return {
    coins: 0,
    totalEarned: 0,
    totalTilesCleared: 0,
    stormDay: 1,
    upgrades: createInitialUpgrades(),
    properties: createInitialProperties(),
    fleet: createInitialFleet(),
    claimedGoals: [],
    combo: {
      streak: 0,
      multiplier: 1,
      timer: 0,
      maxTimer: 2.8,
      bestMultiplier: 1,
    },
    contracts: buildContractsForMap(map, 1),
    novaCharge: 35,
    activePowerUp: null,
    vipMission: null,
    vipRescuesCompleted: 0,
    blizzardRemaining: 0,
    unlockedPaints: ['crimson'],
    equippedPaint: 'crimson',
    milestoneReached: false,
    endlessMode: false,
    elapsedSeconds: 0,
  };
}

export function updateContracts(
  state: TycoonState,
  map: VillageMap,
): ContractStatus[] {
  const newlyCompleted: ContractStatus[] = [];
  const civicBonus = 1 + state.properties.clocktower * 0.2;

  for (const contract of state.contracts) {
    let cleared = 0;
    for (const c of map.cells) {
      if (c.zone === contract.zone && c.cleared) cleared++;
    }
    contract.clearedCount = cleared;

    // Complete when >= 85% of the zone's tiles are cleared so tiny corner misses never frustrate
    const threshold = Math.max(1, Math.ceil(contract.totalCount * 0.85));
    if (!contract.completed && cleared >= threshold) {
      contract.completed = true;
      const finalReward = Math.round(contract.reward * civicBonus);
      contract.reward = finalReward;
      state.coins += finalReward;
      state.totalEarned += finalReward;
      newlyCompleted.push(contract);
    }
  }

  return newlyCompleted;
}

export function getVillageClearPercent(map: VillageMap): number {
  if (map.cells.length === 0) return 0;
  let cleared = 0;
  for (const c of map.cells) {
    if (c.cleared) cleared++;
  }
  return cleared / map.cells.length;
}

export function canCallNextStorm(map: VillageMap): boolean {
  return getVillageClearPercent(map) >= NEXT_STORM_CLEAR_THRESHOLD;
}

export function checkTycoonMilestone(state: TycoonState): boolean {
  if (state.milestoneReached || state.endlessMode) return false;
  if (state.totalEarned >= TYCOON_MILESTONE_EARNED) {
    state.milestoneReached = true;
    return true;
  }
  return false;
}

export function resolveTruckBuildingCollision(
  x: number,
  z: number,
  radius: number,
  buildings: BuildingFootprint[],
  worldLimit: number,
): { x: number; z: number; hit: boolean } {
  let nx = Math.max(-worldLimit, Math.min(worldLimit, x));
  let nz = Math.max(-worldLimit, Math.min(worldLimit, z));
  let hit = nx !== x || nz !== z;

  for (const b of buildings) {
    const hw = b.width * 0.5;
    const hd = b.depth * 0.5;
    const closestX = Math.max(b.x - hw, Math.min(nx, b.x + hw));
    const closestZ = Math.max(b.z - hd, Math.min(nz, b.z + hd));
    const dx = nx - closestX;
    const dz = nz - closestZ;
    const distSq = dx * dx + dz * dz;

    if (distSq < radius * radius) {
      hit = true;
      if (distSq > 1e-6) {
        const dist = Math.sqrt(distSq);
        const push = radius - dist;
        nx += (dx / dist) * push;
        nz += (dz / dist) * push;
      } else {
        // Inside AABB fallback: push out along shallowest axis
        const penX = hw + radius - Math.abs(nx - b.x);
        const penZ = hd + radius - Math.abs(nz - b.z);
        if (penX < penZ) {
          nx += nx >= b.x ? penX : -penX;
        } else {
          nz += nz >= b.z ? penZ : -penZ;
        }
      }
    }
  }

  return { x: nx, z: nz, hit };
}
