import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AUTO_STORM_COST,
  HEAVY_RIG_COST,
  TYCOON_MILESTONE_EARNED,
  activatePowerUp,
  advanceCombo,
  calculatePassiveIncomePerSec,
  calculateTilePayout,
  canCallNextStorm,
  canPurchaseUpgrade,
  chargeNova,
  checkTycoonMilestone,
  claimTycoonGoal,
  completeVipMission,
  consumeNova,
  countAffordableUpgrades,
  createInitialTycoonState,
  createVillageMap,
  createVipMission,
  decayCombo,
  evaluateTycoonGoals,
  getCompanyRank,
  getDerivedTruckStats,
  getEffectiveTruckStats,
  getPropertyCost,
  getUpgradeCost,
  pointHitsBuilding,
  purchaseAutoStorm,
  purchaseFleetSpeed,
  purchaseHeavyRig,
  purchaseProperty,
  purchaseUpgrade,
  resolveTruckBuildingCollision,
  tickPowerUp,
  tickVipMission,
  unlockOrEquipPaint,
  updateContracts,
} from './tycoonLogic';

test('village map generates open snow network and clear spawn point', () => {
  const map = createVillageMap(1);
  assert.ok(map.cells.length > 250, 'should generate a dense playable snow network');
  assert.ok(map.buildings.length >= 6, 'should include alpine chalets, depot, and clocktower');

  // Spawn must not collide with any building
  assert.equal(
    pointHitsBuilding(map.spawn.x, map.spawn.z, map.buildings, 1.2),
    false,
    'truck spawn must sit on an open road clear of buildings',
  );

  // Every zone contract should have snow cells
  for (const zone of ['plaza', 'bakery', 'lodge', 'depot'] as const) {
    const count = map.cells.filter((c) => c.zone === zone).length;
    assert.ok(count >= 15, `zone ${zone} should have enough playable snow cells`);
  }
});

test('upgrade cost scaling, purchasing, and max level enforcement', () => {
  const map = createVillageMap(1);
  const state = createInitialTycoonState(map);

  const firstBladeCost = getUpgradeCost('blade', 1);
  assert.equal(canPurchaseUpgrade(firstBladeCost - 1, state.upgrades, 'blade'), false);
  assert.equal(canPurchaseUpgrade(firstBladeCost, state.upgrades, 'blade'), true);

  state.coins = firstBladeCost;
  const res = purchaseUpgrade(state, 'blade');
  assert.equal(res.ok, true);
  assert.equal(res.newLevel, 2);
  assert.equal(state.coins, 0);
  assert.equal(state.upgrades.blade, 2);

  // Derived blade width increases on upgrade
  const baseStats = getDerivedTruckStats({ ...state.upgrades, blade: 1 });
  const upgradedStats = getDerivedTruckStats(state.upgrades);
  assert.ok(upgradedStats.bladeWidth > baseStats.bladeWidth);
  assert.ok(upgradedStats.clearRadius > baseStats.clearRadius);

  // Cannot buy past max level
  state.coins = 99999;
  state.upgrades.helpers = 3;
  assert.equal(canPurchaseUpgrade(state.coins, state.upgrades, 'helpers'), false);
  assert.equal(purchaseUpgrade(state, 'helpers').ok, false);
});

test('combo multiplier climbs with streak, respects cap, and decays cleanly', () => {
  const map = createVillageMap(1);
  const state = createInitialTycoonState(map);

  for (let i = 0; i < 18; i++) {
    advanceCombo(state.combo, 1, 1);
  }
  assert.equal(state.combo.multiplier, 4); // Level 1 cap is 4x
  assert.equal(state.combo.bestMultiplier, 4);

  // Higher combo upgrade raises multiplier cap
  advanceCombo(state.combo, 5, 40);
  assert.equal(state.combo.multiplier, 10);

  // Decay resets combo cleanly once timer hits zero
  const expired = decayCombo(state.combo, 99);
  assert.equal(expired, true);
  assert.equal(state.combo.multiplier, 1);
  assert.equal(state.combo.streak, 0);
});

test('tile payout scales with drift depth, golden flag, combo, salt, storm day, and fever', () => {
  const normal = calculateTilePayout({ maxDepth: 1, isGolden: false }, 1, 1, 1);
  const deep = calculateTilePayout({ maxDepth: 2, isGolden: false }, 1, 1, 1);
  const golden = calculateTilePayout({ maxDepth: 2, isGolden: true }, 1, 1, 1);
  const feverNormal = calculateTilePayout({ maxDepth: 1, isGolden: false }, 1, 1, 1, true);
  assert.ok(deep > normal);
  assert.ok(golden > deep);
  assert.equal(feverNormal, normal * 2);

  const boosted = calculateTilePayout({ maxDepth: 1, isGolden: false }, 4, 3, 2);
  assert.ok(boosted > normal * 4);
});

test('contracts award bonuses at 85% zone clear and next storm unlocks at 72% village clear', () => {
  const map = createVillageMap(1);
  const state = createInitialTycoonState(map);

  const plazaCells = map.cells.filter((c) => c.zone === 'plaza');
  for (const c of plazaCells) {
    c.cleared = true;
    c.depth = 0;
  }

  const completed = updateContracts(state, map);
  assert.equal(completed.length, 1);
  assert.equal(completed[0].zone, 'plaza');
  assert.equal(state.coins, completed[0].reward);
  assert.equal(canCallNextStorm(map), false);

  // Clear 75% of all cells -> next storm unlocks
  const target = Math.ceil(map.cells.length * 0.75);
  for (let i = 0; i < target; i++) {
    map.cells[i].cleared = true;
    map.cells[i].depth = 0;
  }
  assert.equal(canCallNextStorm(map), true);
  assert.ok(countAffordableUpgrades(state.coins, state.upgrades) >= 1);
});

test('tycoon milestone triggers once and respects endless mode', () => {
  const map = createVillageMap(1);
  const state = createInitialTycoonState(map);
  state.totalEarned = TYCOON_MILESTONE_EARNED - 10;
  assert.equal(checkTycoonMilestone(state), false);

  state.totalEarned = TYCOON_MILESTONE_EARNED;
  assert.equal(checkTycoonMilestone(state), true);
  assert.equal(checkTycoonMilestone(state), false); // does not double trigger
});

test('truck building collision pushes cleanly outside footprints', () => {
  const map = createVillageMap(1);
  const clocktower = map.buildings[0];
  const res = resolveTruckBuildingCollision(
    clocktower.x + 0.5,
    clocktower.z + 0.2,
    1.0,
    map.buildings,
    21,
  );
  assert.equal(res.hit, true);
  assert.equal(
    pointHitsBuilding(res.x, res.z, [clocktower], 0.9),
    false,
    'resolved position must lie outside the building footprint',
  );
});

test('power-ups amplify truck stats and expire cleanly', () => {
  const map = createVillageMap(1);
  const state = createInitialTycoonState(map);
  const base = getDerivedTruckStats(state.upgrades);

  activatePowerUp(state, 'mega');
  const megaStats = getEffectiveTruckStats(state.upgrades, state.activePowerUp);
  assert.ok(megaStats.bladeWidth > base.bladeWidth * 1.5);
  assert.ok(megaStats.clearRadius > base.clearRadius * 1.4);

  activatePowerUp(state, 'nitro');
  const nitroStats = getEffectiveTruckStats(state.upgrades, state.activePowerUp);
  assert.ok(nitroStats.maxSpeed > base.maxSpeed * 1.25);

  assert.equal(tickPowerUp(state, 50), true);
  assert.equal(state.activePowerUp, null);
});

test('thermal snow-blower nova charges to 100% and consumes cleanly', () => {
  const map = createVillageMap(1);
  const state = createInitialTycoonState(map);
  assert.equal(consumeNova(state), false);

  const becameReady = chargeNova(state, 70);
  assert.equal(becameReady, true);
  assert.equal(state.novaCharge, 100);
  assert.equal(consumeNova(state), true);
  assert.equal(state.novaCharge, 0);
});

test('VIP rescue orders reward coins, boost combo & nova, and expire when timed out', () => {
  const map = createVillageMap(1);
  const state = createInitialTycoonState(map);
  state.vipMission = createVipMission(1, map.cells[0], 1);
  const expectedReward = state.vipMission.reward;

  const earned = completeVipMission(state);
  assert.equal(earned, expectedReward);
  assert.equal(state.coins, expectedReward);
  assert.equal(state.vipRescuesCompleted, 1);
  assert.equal(state.vipMission, null);
  assert.ok(state.combo.streak >= 5);

  state.vipMission = createVipMission(2, map.cells[1], 1);
  assert.equal(tickVipMission(state, 60), true);
  assert.equal(state.vipMission, null);
});

test('truck paint unlock checks funds and equips cleanly', () => {
  const map = createVillageMap(1);
  const state = createInitialTycoonState(map);

  // Cannot unlock sapphire with $0
  assert.equal(unlockOrEquipPaint(state, 'sapphire').ok, false);

  state.coins = 150;
  const buy = unlockOrEquipPaint(state, 'sapphire');
  assert.equal(buy.ok, true);
  assert.equal(buy.purchased, true);
  assert.equal(state.equippedPaint, 'sapphire');
  assert.equal(state.coins, 30);

  // Re-equipping unlocked paint is free
  const freeEquip = unlockOrEquipPaint(state, 'crimson');
  assert.equal(freeEquip.ok, true);
  assert.equal(freeEquip.purchased, false);
  assert.equal(state.equippedPaint, 'crimson');
});

test('village properties generate passive $/s income and gain +50% zone-cleared bonus', () => {
  const map = createVillageMap(1);
  const state = createInitialTycoonState(map);
  assert.equal(calculatePassiveIncomePerSec(state), 0);

  const cost = getPropertyCost('bakery', 0);
  state.coins = cost;
  const bought = purchaseProperty(state, 'bakery');
  assert.equal(bought.ok, true);
  assert.equal(bought.newLevel, 1);
  assert.equal(state.coins, 0);

  const baseRate = calculatePassiveIncomePerSec(state);
  assert.equal(baseRate, 4);

  // Completing Bakery Lane contract boosts bakery passive revenue by +50%
  const bakeryContract = state.contracts.find((c) => c.zone === 'bakery');
  assert.ok(bakeryContract);
  bakeryContract.completed = true;
  assert.equal(calculatePassiveIncomePerSec(state), 6);
});

test('deep fleet upgrades unlock heavy rig, fleet speed, and auto-storm dispatcher', () => {
  const map = createVillageMap(1);
  const state = createInitialTycoonState(map);
  assert.equal(purchaseHeavyRig(state).ok, false);

  state.coins = HEAVY_RIG_COST + AUTO_STORM_COST + 500;
  assert.equal(purchaseHeavyRig(state).ok, true);
  assert.equal(state.fleet.heavyRig, 1);
  assert.equal(purchaseHeavyRig(state).ok, false); // unique flagship rig

  const spd = purchaseFleetSpeed(state);
  assert.equal(spd.ok, true);
  assert.equal(spd.newLevel, 2);

  assert.equal(purchaseAutoStorm(state).ok, true);
  assert.equal(state.fleet.autoStorm, true);
});

test('company rank ladder and claimable tycoon goals reward progression once', () => {
  const map = createVillageMap(1);
  const state = createInitialTycoonState(map);

  assert.equal(getCompanyRank(0).level, 1);
  assert.equal(getCompanyRank(1500).level, 3);
  assert.ok(getCompanyRank(1500).prestigeMultiplier > 1.2);

  state.totalTilesCleared = 90;
  const goals = evaluateTycoonGoals(state);
  const tilesGoal = goals.find((g) => g.id === 'tiles_80');
  assert.ok(tilesGoal?.completed);
  assert.equal(tilesGoal?.claimed, false);

  const claim = claimTycoonGoal(state, 'tiles_80');
  assert.equal(claim.ok, true);
  assert.equal(state.coins, claim.reward);
  assert.equal(claimTycoonGoal(state, 'tiles_80').ok, false); // cannot double claim
});


