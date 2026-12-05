import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BATTLE_PASS_TIERS,
  GAME_MODES,
  POIS,
  SKINS,
  VICTORY_ROYALE_FC_REWARD,
  WEAPONS,
} from './catalog';
import {
  applyDamage,
  buildSlotKey,
  calculateMatchXp,
  canPlaceBuild,
  computeDirectorDifficulty,
  computeLevelFromXp,
  computeMatchMedals,
  computeRankDivision,
  cycleBuildEdit,
  deductBuildMaterial,
  dropInventorySlot,
  generateAiCoachAdvice,
  generateStormCenters,
  getDailyShopIndices,
  getStormState,
  getWeaponDamage,
  isValidHexColor,
  moderateText,
  pickupItemToInventory,
  reloadWeaponSlot,
  snapToBuildGrid,
  tickOvershield,
  updateQuestProgress,
  upgradeWeaponItem,
} from './rules';
import { getBiomeAt, getNearestPoiName, groundHeightAt, INSTANT_SPAWN_POS } from './terrain';
import type { InventoryItem } from './types';

test('damage order drains overshield, then shield, then HP', () => {
  const res = applyDamage(
    { hp: 100, maxHp: 100, shield: 50, maxShield: 100, overshield: 40, maxOvershield: 50, knocked: false, eliminated: false },
    110,
  );
  assert.equal(res.overshieldDealt, 40);
  assert.equal(res.shieldDealt, 50);
  assert.equal(res.hpDealt, 20);
  assert.equal(res.shieldBroke, true);
  assert.equal(res.next.hp, 80);
  assert.equal(res.wasEliminated, false);
});

test('storm damage ignores shield and knocks teammate in Duos when ally alive', () => {
  const res = applyDamage(
    { hp: 15, maxHp: 100, shield: 100, maxShield: 100, overshield: 50, maxOvershield: 50, knocked: false, eliminated: false },
    20,
    { ignoreShield: true, teamMode: 'duos', hasLivingAlly: true },
  );
  assert.equal(res.shieldDealt, 0);
  assert.equal(res.wasKnocked, true);
  assert.equal(res.wasEliminated, false);
  assert.equal(res.next.knocked, true);
});

test('Zero Build overshield regenerates only after combat delay', () => {
  assert.equal(tickOvershield(20, 50, 3.0, 1.0), 20);
  assert.equal(tickOvershield(20, 50, 7.0, 1.0), 34);
  assert.equal(tickOvershield(45, 50, 8.0, 1.0), 50);
});

test('storm shrinks across phases and detects players outside safe zone', () => {
  const centers = generateStormCenters(42);
  const early = getStormState(5, centers, 0, 0);
  assert.equal(early.phase, 1);
  assert.equal(early.state, 'waiting');
  assert.equal(early.playerOutside, false);

  const far = getStormState(5, centers, 300, 0);
  assert.equal(far.playerOutside, true);

  const mid = getStormState(50, centers, 0, 0);
  assert.equal(mid.state, 'shrinking');
  assert.ok(mid.currentRadius < early.currentRadius);
});

test('building grid snapping, cost deduction, collision prevention, and edit cycling', () => {
  const snap = snapToBuildGrid(0, 6, 0, 0, 0, 'wall');
  const key = buildSlotKey('wall', snap.gx, snap.gy, snap.gz, snap.rotY);
  const occupied = new Set<string>();
  const mats = { wood: 10, stone: 0, metal: 0 };

  assert.equal(canPlaceBuild(mats, 'wood', occupied, key, false), true);
  assert.equal(canPlaceBuild(mats, 'wood', occupied, key, true), false);
  assert.equal(canPlaceBuild({ wood: 0, stone: 0, metal: 0 }, 'wood', occupied, key, false, true), true);

  occupied.add(key);
  assert.equal(canPlaceBuild(mats, 'wood', occupied, key, false), false);
  assert.equal(deductBuildMaterial(mats, 'wood').wood, 0);
  assert.equal(cycleBuildEdit('wall', 'solid'), 'door');
  assert.equal(cycleBuildEdit('wall', 'half'), 'solid');
});

test('inventory pickup, stacking, swapping, reloading, dropping, and weapon upgrade', () => {
  const ar: InventoryItem = { kind: 'weapon', uid: 'w1', weaponId: 'solari_ar', rarity: 'common', mag: 10 };
  const mini1: InventoryItem = { kind: 'consumable', uid: 'c1', consumableType: 'shield_mini', rarity: 'uncommon', count: 4, maxStack: 6 };
  const mini2: InventoryItem = { kind: 'consumable', uid: 'c2', consumableType: 'shield_mini', rarity: 'uncommon', count: 4, maxStack: 6 };

  let inv: Array<InventoryItem | null> = [ar, mini1, null, null, null];
  const r1 = pickupItemToInventory(inv, 0, mini2);
  inv = r1.nextInventory;
  assert.equal(inv[1]?.kind === 'consumable' && inv[1].count, 6);
  assert.equal(inv[2]?.kind === 'consumable' && inv[2].count, 2);

  const rel = reloadWeaponSlot(inv[0], { light: 0, medium: 50, heavy: 0, shells: 0, rockets: 0, energy: 0 });
  assert.equal(rel.reloaded, 20);
  assert.equal(rel.nextAmmo.medium, 30);

  const up = upgradeWeaponItem(inv[0], { wood: 100, stone: 0, metal: 0 });
  assert.equal(up.upgraded, true);
  assert.equal(up.nextRarity, 'uncommon');
  assert.equal(up.nextMaterials.wood, 60);
  assert.ok(getWeaponDamage('solari_ar', 'mythic', true) > getWeaponDamage('solari_ar', 'legendary', true));

  const dropped = dropInventorySlot(inv, 2);
  assert.equal(dropped.dropped?.uid, 'c2');
  assert.equal(dropped.nextInventory[2], null);
});

test('FORT COINS economy awards strictly 5 FC for verified Victory Royale and 0 otherwise', () => {
  assert.equal(VICTORY_ROYALE_FC_REWARD, 5);
  const winBr = calculateMatchXp({
    modeId: 'br_solo',
    victory: true,
    placement: 1,
    eliminations: 6,
    survivalSec: 210,
    chestsOpened: 4,
    buildsPlaced: 12,
    damageDealt: 800,
  });
  assert.equal(winBr.fc, 5);
  assert.equal(winBr.credits, 5);
  assert.ok(winBr.xp > 500);

  const lossBr = calculateMatchXp({
    modeId: 'br_solo',
    victory: false,
    placement: 2,
    eliminations: 9,
    survivalSec: 250,
    chestsOpened: 5,
    buildsPlaced: 20,
    damageDealt: 1200,
  });
  assert.equal(lossBr.fc, 0);

  const trainingWin = calculateMatchXp({
    modeId: 'training',
    victory: true,
    placement: 1,
    eliminations: 10,
    survivalSec: 120,
    chestsOpened: 0,
    buildsPlaced: 5,
    damageDealt: 500,
  });
  assert.equal(trainingWin.fc, 0);
});

test('ranked divisions, 100-tier pass, 12 modes, medals, AI coach, director, and moderation', () => {
  assert.equal(GAME_MODES.length, 12);
  assert.equal(BATTLE_PASS_TIERS.length, 100);
  assert.ok(WEAPONS.length >= 14);
  assert.ok(SKINS.length >= 12);

  assert.equal(computeRankDivision(0), 'Bronze');
  assert.equal(computeRankDivision(850), 'Gold');
  assert.equal(computeRankDivision(3900), 'Champion');

  const lvl = computeLevelFromXp(4500);
  assert.equal(lvl.level, 11);

  const medals = computeMatchMedals({
    victory: true,
    eliminations: 10,
    headshots: 4,
    damageDealt: 1200,
    buildsPlaced: 16,
    chestsOpened: 6,
    survivalSec: 200,
  });
  assert.ok(medals.includes('Coroa Royale'));
  assert.ok(medals.includes('Dominador (10+ Elims)'));

  const tips = generateAiCoachAdvice({
    victory: false,
    eliminations: 1,
    accuracyPct: 18,
    buildsPlaced: 1,
    damageDealt: 120,
    survivalSec: 40,
    zeroBuild: false,
  });
  assert.ok(tips.length >= 2);

  assert.equal(computeDirectorDifficulty(8, 120, 0.9).intensity, 'intenso');
  assert.equal(computeDirectorDifficulty(0, 120, 0.2).intensity, 'calmo');

  assert.equal(moderateText('Arena Solar Pro').ok, true);
  assert.equal(moderateText('Super Hack Room').ok, false);
  assert.equal(isValidHexColor('#f5b800'), true);
  assert.equal(isValidHexColor('javascript:alert(1)'), false);

  const dailyA = getDailyShopIndices(10, 4, '2026-12-05');
  const dailyB = getDailyShopIndices(10, 4, '2026-12-05');
  assert.deepEqual(dailyA, dailyB);
  assert.equal(dailyA.length, 4);
});

test('quest progression tracks eliminations, top5, wins, and matches', () => {
  const updated = updateQuestProgress([], {
    eliminations: 4,
    chests: 2,
    builds: 10,
    damage: 450,
    survivalSec: 130,
    placement: 1,
    victory: true,
  });
  assert.equal(updated.find((q) => q.id === 'q_elim_3')?.current, 3);
  assert.equal(updated.find((q) => q.id === 'q_top5')?.current, 1);
  assert.equal(updated.find((q) => q.id === 'q_win_1')?.current, 1);
  assert.equal(updated.find((q) => q.id === 'q_matches_5')?.current, 1);
});

test('island terrain has 12 POIs, dry spawn, mountain peak, and ocean border', () => {
  assert.equal(POIS.length, 12);
  const spawnH = groundHeightAt(INSTANT_SPAWN_POS.x, INSTANT_SPAWN_POS.z);
  assert.ok(spawnH > 1.5, `Expected dry spawn height, got ${spawnH}`);
  const peakH = groundHeightAt(4, -102);
  assert.ok(peakH > 28, `Expected tall Pico Alvorada landmark, got ${peakH}`);
  assert.equal(getBiomeAt(4, -102), 'snow');
  assert.ok(groundHeightAt(240, 0) < -3);
  assert.equal(getNearestPoiName(0, -10), 'Metrópole Aurora');
});

import {
  computeStereoPanAndAtten,
  detectRecommendedProfile,
  findUnsupportedBuilds,
  getGraphicsProfileSpec,
  resolveAdaptiveScale,
  resolveFootstepSurface,
  sampleDayNightCycle,
} from './nextGen';
import type { PlacedBuild } from './types';

test('structural collapse BFS drops unsupported upper tower pieces when base breaks', () => {
  const mk = (id: string, gx: number, gy: number, gz: number, wy: number): PlacedBuild & { wy: number } => ({
    id,
    type: gy === 0 ? 'wall' : 'floor',
    material: 'wood',
    gx,
    gy,
    gz,
    wy,
    rotY: 0,
    hp: 150,
    maxHp: 150,
    edit: 'solid',
    ownerId: 'p1',
  });
  const flatGround = () => 0;
  // Connected 3-story tower: base(0,0,0) -> mid(0,1,0) -> top(0,2,0) + side(1,2,0)
  const intact = [mk('b', 0, 0, 0, 0), mk('m', 0, 1, 0, 3.2), mk('t', 0, 2, 0, 6.4), mk('s', 1, 2, 0, 6.4)];
  assert.deepEqual(findUnsupportedBuilds(intact, flatGround), []);

  // Break the base -> all 3 upper pieces collapse; add an anchored sibling at (5,0,0) that stays!
  const broken = [mk('m', 0, 1, 0, 3.2), mk('t', 0, 2, 0, 6.4), mk('s', 1, 2, 0, 6.4), mk('ok', 5, 0, 0, 0)];
  const collapsed = findUnsupportedBuilds(broken, flatGround).sort();
  assert.deepEqual(collapsed, ['m', 's', 't']);
});

test('day/night atmospheric cycle transitions smoothly across dawn, day, sunset, and aurora night', () => {
  const noon = sampleDayNightCycle(0.44, 'clear', 'aurora_spring');
  assert.equal(noon.phaseLabel, 'Dia');
  assert.equal(noon.starAlpha, 0);
  assert.equal(noon.nightLightFactor, 0);
  assert.ok(noon.sunIntensity > 1.4);

  const sunset = sampleDayNightCycle(0.76, 'clear', 'aurora_spring');
  assert.equal(sunset.phaseLabel, 'Pôr do Sol');
  assert.ok(sunset.skyHorizon[0] > sunset.skyHorizon[2]); // warm orange sky
  assert.ok(sunset.nightLightFactor > 0.4);

  const night = sampleDayNightCycle(0.0, 'clear', 'aurora_spring');
  assert.equal(night.phaseLabel, 'Noite Aurora');
  assert.ok(night.starAlpha > 0.8);
  assert.ok(night.auroraAlpha > 0.7);
  assert.equal(night.nightLightFactor, 1.0);

  const stormNoon = sampleDayNightCycle(0.44, 'storm', 'aurora_spring');
  assert.ok(stormNoon.sunIntensity < noon.sunIntensity);
});

test('graphics profiles, hardware recommendation, and adaptive scaling stay bounded', () => {
  assert.equal(getGraphicsProfileSpec('low').label, 'Performance');
  assert.equal(getGraphicsProfileSpec('medium').label, 'Balanced');
  assert.equal(getGraphicsProfileSpec('high').label, 'Quality');
  assert.equal(getGraphicsProfileSpec('ultra').shadowMapSize, 2048);

  const swRec = detectRecommendedProfile({ isSoftwareGl: true, isMobile: false, cores: 8 });
  assert.equal(swRec.profile, 'low');
  const deskRec = detectRecommendedProfile({ isSoftwareGl: false, isMobile: false, cores: 12, deviceMemoryGb: 16 });
  assert.equal(deskRec.profile, 'high');

  assert.ok(resolveAdaptiveScale(1.0, 28, 55) < 1.0);
  assert.equal(resolveAdaptiveScale(0.6, 15, 55), 0.6); // never drops below floor
  assert.equal(resolveAdaptiveScale(1.0, 90, 55), 1.0); // never exceeds 1.0
});

test('stereo positional audio math and footstep surface resolution work accurately', () => {
  // Listener at origin facing -Z (yaw = 0) -> right vector is (+1, 0)
  const rightSound = computeStereoPanAndAtten(0, 0, 0, 20, 0, 100);
  assert.ok(rightSound.pan > 0.8);
  assert.ok(rightSound.atten > 0.5 && rightSound.atten < 1.0);

  const leftSound = computeStereoPanAndAtten(0, 0, 0, -20, 0, 100);
  assert.ok(leftSound.pan < -0.8);

  const farSound = computeStereoPanAndAtten(0, 0, 0, 150, 0, 100);
  assert.equal(farSound.atten, 0);

  assert.equal(resolveFootstepSurface('beach', 2, 0), 'sand');
  assert.equal(resolveFootstepSurface('snow', 30, 0), 'snow');
  assert.equal(resolveFootstepSurface('grass', 0.1, 0), 'water');
  assert.equal(resolveFootstepSurface('grass', 10, 0, 'metal'), 'metal');
});

