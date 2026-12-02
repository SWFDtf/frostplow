export type GamePhase = 'title' | 'playing' | 'paused' | 'gameover';

export type UpgradeId = 'blade' | 'engine' | 'salt' | 'combo' | 'helpers';

export interface UpgradeDef {
  id: UpgradeId;
  name: string;
  shortDesc: string;
  keyHint: string;
  baseCost: number;
  costMultiplier: number;
  minLevel: number;
  maxLevel: number;
}

export interface UpgradeLevels {
  blade: number;
  engine: number;
  salt: number;
  combo: number;
  helpers: number;
}

export interface DerivedTruckStats {
  bladeWidth: number;
  clearRadius: number;
  maxSpeed: number;
  turboSpeed: number;
  acceleration: number;
  payoutMultiplier: number;
  maxCombo: number;
  comboDuration: number;
  helperCount: number;
}

export type ZoneId = 'plaza' | 'bakery' | 'lodge' | 'depot' | 'avenue';

export interface SnowCell {
  index: number;
  gx: number;
  gz: number;
  x: number;
  z: number;
  zone: ZoneId;
  maxDepth: number; // 1 = normal, 2 = deep drift, 3 = golden frost drift
  depth: number; // current remaining depth (0..maxDepth)
  isGolden: boolean;
  cleared: boolean;
}

export interface BuildingFootprint {
  id: string;
  name: string;
  zone: ZoneId;
  x: number;
  z: number;
  width: number;
  depth: number;
  height: number;
  roofColor: number;
  wallColor: number;
  kind: 'chalet' | 'bakery' | 'lodge' | 'depot' | 'clocktower';
  rotationY: number;
}

export interface LampProp {
  x: number;
  z: number;
}

export interface VillageMap {
  gridSize: number;
  cellSize: number;
  worldHalfSize: number;
  cells: SnowCell[];
  buildings: BuildingFootprint[];
  lamps: LampProp[];
  spawn: { x: number; z: number; heading: number };
}

export interface ContractStatus {
  zone: ZoneId;
  title: string;
  clearedCount: number;
  totalCount: number;
  reward: number;
  completed: boolean;
}

export interface ComboState {
  streak: number;
  multiplier: number;
  timer: number;
  maxTimer: number;
  bestMultiplier: number;
}

export type PowerUpType = 'mega' | 'fever' | 'nitro';

export interface WorldPickup {
  id: number;
  type: PowerUpType;
  x: number;
  z: number;
  ttl: number;
}

export interface ActivePowerUp {
  type: PowerUpType;
  remaining: number;
  duration: number;
}

export interface VipMission {
  id: number;
  title: string;
  x: number;
  z: number;
  remaining: number;
  duration: number;
  reward: number;
}

export type TruckPaintId = 'crimson' | 'sapphire' | 'gold' | 'mint';

export interface TruckPaintDef {
  id: TruckPaintId;
  name: string;
  hex: number;
  swatch: string;
  cost: number;
}

export type PropertyId = 'bakery' | 'lodge' | 'depot' | 'clocktower';

export interface PropertyDef {
  id: PropertyId;
  name: string;
  zone: ZoneId;
  perkDesc: string;
  baseCost: number;
  costMultiplier: number;
  baseIncomePerSec: number;
  maxLevel: number;
}

export type PropertyLevels = Record<PropertyId, number>;

export interface FleetUpgrades {
  miniPlows: number; // 0..3 (synced with upgrades.helpers)
  heavyRig: number; // 0..1 flagship AI snow-blower truck
  fleetSpeed: number; // 1..4 speed & AI efficiency
  autoStorm: boolean; // auto-calls next storm when >=85% cleared
}

export interface CompanyRankInfo {
  level: number;
  title: string;
  minEarned: number;
  nextThreshold: number | null;
  prestigeMultiplier: number;
}

export interface TycoonGoalStatus {
  id: string;
  title: string;
  current: number;
  target: number;
  reward: number;
  completed: boolean;
  claimed: boolean;
}

export interface WorldPopupEvent {
  id: number;
  text: string;
  x: number; // screen % 0..100
  y: number; // screen % 0..100
  tone: 'coin' | 'gold' | 'nova' | 'vip';
}

export interface TycoonState {
  coins: number;
  totalEarned: number;
  totalTilesCleared: number;
  stormDay: number;
  upgrades: UpgradeLevels;
  properties: PropertyLevels;
  fleet: FleetUpgrades;
  claimedGoals: string[];
  combo: ComboState;
  contracts: ContractStatus[];
  novaCharge: number; // 0..100
  activePowerUp: ActivePowerUp | null;
  vipMission: VipMission | null;
  vipRescuesCompleted: number;
  blizzardRemaining: number; // >0 during exciting snow flurry
  unlockedPaints: TruckPaintId[];
  equippedPaint: TruckPaintId;
  milestoneReached: boolean;
  endlessMode: boolean;
  elapsedSeconds: number;
}

export interface FloatingToast {
  id: number;
  text: string;
  tone: 'gold' | 'contract' | 'upgrade';
}

export interface HudSnapshot {
  phase: GamePhase;
  coins: number;
  totalEarned: number;
  passiveIncomePerSec: number;
  companyRank: CompanyRankInfo;
  clearPercent: number;
  stormDay: number;
  dayMultiplier: number;
  comboMultiplier: number;
  comboStreak: number;
  comboRatio: number; // 0..1
  turboRatio: number; // 0..1
  novaCharge: number; // 0..100
  novaReady: boolean;
  activePowerUp: ActivePowerUp | null;
  vipMission: {
    title: string;
    remaining: number;
    reward: number;
    screenX: number;
    screenY: number;
    onScreen: boolean;
  } | null;
  vipRescuesCompleted: number;
  blizzardActive: boolean;
  unlockedPaints: TruckPaintId[];
  equippedPaint: TruckPaintId;
  upgrades: UpgradeLevels;
  properties: PropertyLevels;
  fleet: FleetUpgrades;
  goals: TycoonGoalStatus[];
  claimableGoalCount: number;
  affordableActionCount: number;
  affordableUpgradeCount: number;
  canCallNextStorm: boolean;
  contracts: ContractStatus[];
  activeContract: ContractStatus | null;
  completedContracts: number;
  totalContracts: number;
  helperCount: number;
  bestCombo: number;
  totalTilesCleared: number;
  elapsedSeconds: number;
  endlessMode: boolean;
  milestoneTarget: number;
}
