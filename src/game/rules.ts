import {
  BUILD_COST,
  BUILD_GRID_SIZE,
  BUILD_HEIGHT_SIZE,
  GAME_MODE_BY_ID,
  INVENTORY_SLOTS,
  ISLAND_RADIUS,
  QUESTS,
  RANK_DIVISIONS,
  RARITY_META,
  RARITY_ORDER,
  VICTORY_ROYALE_FC_REWARD,
  WEAPON_BY_ID,
} from './catalog';
import type {
  AmmoReserve,
  BuildEditVariant,
  BuildMaterialType,
  BuildPieceType,
  GameModeId,
  InventoryItem,
  Materials,
  QuestProgress,
  RankDivision,
  Rarity,
  StormSnapshot,
  TeamMode,
  WeaponAttachments,
} from './types';

export type HealthState = {
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  overshield: number;
  maxOvershield: number;
  knocked: boolean;
  eliminated: boolean;
};

export type DamageResult = {
  next: HealthState;
  shieldDealt: number;
  overshieldDealt: number;
  hpDealt: number;
  shieldBroke: boolean;
  wasKnocked: boolean;
  wasEliminated: boolean;
};

export function applyDamage(
  state: HealthState,
  rawAmount: number,
  options: { ignoreShield?: boolean; teamMode?: TeamMode; hasLivingAlly?: boolean } = {},
): DamageResult {
  const amount = Math.max(0, Math.round(rawAmount));
  const next: HealthState = { ...state };
  if (next.eliminated || amount === 0) {
    return {
      next,
      shieldDealt: 0,
      overshieldDealt: 0,
      hpDealt: 0,
      shieldBroke: false,
      wasKnocked: false,
      wasEliminated: false,
    };
  }

  let rem = amount;
  let overshieldDealt = 0;
  let shieldDealt = 0;
  let shieldBroke = false;

  if (!options.ignoreShield && !next.knocked) {
    if (next.overshield > 0) {
      overshieldDealt = Math.min(next.overshield, rem);
      next.overshield -= overshieldDealt;
      rem -= overshieldDealt;
    }
    if (rem > 0 && next.shield > 0) {
      const hadShield = next.shield;
      shieldDealt = Math.min(next.shield, rem);
      next.shield -= shieldDealt;
      rem -= shieldDealt;
      if (hadShield > 0 && next.shield === 0) {
        shieldBroke = true;
      }
    }
  }

  const hpDealt = Math.min(next.hp, rem);
  next.hp = Math.max(0, next.hp - hpDealt);

  let wasKnocked = false;
  let wasEliminated = false;

  if (next.hp === 0) {
    const canKnock =
      !next.knocked &&
      options.teamMode !== 'solo' &&
      options.teamMode !== undefined &&
      Boolean(options.hasLivingAlly);

    if (canKnock) {
      next.knocked = true;
      next.hp = 100;
      next.shield = 0;
      next.overshield = 0;
      wasKnocked = true;
    } else {
      next.eliminated = true;
      next.knocked = false;
      wasEliminated = true;
    }
  }

  return {
    next,
    shieldDealt,
    overshieldDealt,
    hpDealt,
    shieldBroke,
    wasKnocked,
    wasEliminated,
  };
}

export function tickOvershield(
  overshield: number,
  maxOvershield: number,
  secondsSinceDamage: number,
  dt: number,
): number {
  if (maxOvershield <= 0 || overshield >= maxOvershield) return overshield;
  if (secondsSinceDamage < 6.0) return overshield;
  return Math.min(maxOvershield, overshield + 14 * dt);
}

export type StormPhaseDef = {
  waitSec: number;
  shrinkSec: number;
  endRadius: number;
  dps: number;
};

export const STORM_PHASES: StormPhaseDef[] = [
  { waitSec: 34, shrinkSec: 38, endRadius: 122, dps: 1 },
  { waitSec: 26, shrinkSec: 32, endRadius: 78, dps: 2 },
  { waitSec: 22, shrinkSec: 28, endRadius: 46, dps: 4 },
  { waitSec: 18, shrinkSec: 24, endRadius: 22, dps: 6 },
  { waitSec: 14, shrinkSec: 20, endRadius: 8, dps: 9 },
  { waitSec: 10, shrinkSec: 16, endRadius: 0, dps: 14 },
];

export const ZONE_WARS_PHASES: StormPhaseDef[] = [
  { waitSec: 8, shrinkSec: 18, endRadius: 34, dps: 4 },
  { waitSec: 6, shrinkSec: 16, endRadius: 18, dps: 7 },
  { waitSec: 5, shrinkSec: 14, endRadius: 6, dps: 10 },
  { waitSec: 4, shrinkSec: 12, endRadius: 0, dps: 15 },
];

export type StormCenters = Array<{ x: number; z: number }>;

export function generateStormCenters(seed: number): StormCenters {
  let s = seed >>> 0;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
  const centers: StormCenters = [{ x: 0, z: 0 }];
  let prevR = ISLAND_RADIUS + 20;
  for (let i = 0; i < STORM_PHASES.length; i++) {
    const endR = STORM_PHASES[i].endRadius;
    const maxShift = Math.max(0, (prevR - endR) * 0.42);
    const angle = rand() * Math.PI * 2;
    const dist = rand() * maxShift * 0.72;
    const prev = centers[i];
    const nx = Math.max(-75, Math.min(75, prev.x + Math.cos(angle) * dist));
    const nz = Math.max(-75, Math.min(75, prev.z + Math.sin(angle) * dist));
    centers.push({ x: nx, z: nz });
    prevR = endR;
  }
  return centers;
}

export function getStormState(
  elapsedSec: number,
  centers: StormCenters,
  playerX: number,
  playerZ: number,
  customPhases?: StormPhaseDef[],
  startRadius = ISLAND_RADIUS + 26,
): StormSnapshot {
  const phases = customPhases ?? STORM_PHASES;
  let t = Math.max(0, elapsedSec);
  let curR = startRadius;
  let curX = centers[0]?.x ?? 0;
  let curZ = centers[0]?.z ?? 0;

  for (let i = 0; i < phases.length; i++) {
    const p = phases[i];
    const nextC = centers[Math.min(i + 1, centers.length - 1)] ?? { x: curX, z: curZ };
    const nextR = p.endRadius;

    if (t < p.waitSec) {
      const dist = Math.hypot(playerX - curX, playerZ - curZ);
      return {
        phase: i + 1,
        totalPhases: phases.length,
        state: 'waiting',
        timeLeft: Math.max(0, p.waitSec - t),
        currentX: curX,
        currentZ: curZ,
        currentRadius: curR,
        nextX: nextC.x,
        nextZ: nextC.z,
        nextRadius: nextR,
        dps: p.dps,
        playerOutside: dist > curR,
      };
    }
    t -= p.waitSec;

    if (t < p.shrinkSec) {
      const ratio = t / p.shrinkSec;
      const rx = curX + (nextC.x - curX) * ratio;
      const rz = curZ + (nextC.z - curZ) * ratio;
      const rr = curR + (nextR - curR) * ratio;
      const dist = Math.hypot(playerX - rx, playerZ - rz);
      return {
        phase: i + 1,
        totalPhases: phases.length,
        state: 'shrinking',
        timeLeft: Math.max(0, p.shrinkSec - t),
        currentX: rx,
        currentZ: rz,
        currentRadius: rr,
        nextX: nextC.x,
        nextZ: nextC.z,
        nextRadius: nextR,
        dps: p.dps,
        playerOutside: dist > rr,
      };
    }
    t -= p.shrinkSec;

    curX = nextC.x;
    curZ = nextC.z;
    curR = nextR;
  }

  const dist = Math.hypot(playerX - curX, playerZ - curZ);
  return {
    phase: phases.length,
    totalPhases: phases.length,
    state: 'final',
    timeLeft: 0,
    currentX: curX,
    currentZ: curZ,
    currentRadius: 0,
    nextX: curX,
    nextZ: curZ,
    nextRadius: 0,
    dps: phases[phases.length - 1].dps,
    playerOutside: dist > 0.1,
  };
}

export function snapToBuildGrid(
  playerX: number,
  playerY: number,
  playerZ: number,
  yaw: number,
  pitch: number,
  piece: BuildPieceType,
): { gx: number; gy: number; gz: number; rotY: number; wx: number; wy: number; wz: number } {
  const reach = piece === 'wall' ? 3.8 : 4.2;
  const fx = -Math.sin(yaw);
  const fz = -Math.cos(yaw);
  const fy = Math.sin(pitch) * 2.1;

  const targetX = playerX + fx * reach;
  const targetZ = playerZ + fz * reach;
  const targetY = playerY + (piece === 'floor' && pitch < -0.45 ? -0.2 : fy);

  const gx = Math.round(targetX / BUILD_GRID_SIZE);
  const gz = Math.round(targetZ / BUILD_GRID_SIZE);
  const gy = Math.max(-2, Math.min(22, Math.floor((targetY + 0.9) / BUILD_HEIGHT_SIZE)));

  const normYaw = ((yaw % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  const quarter = Math.round(normYaw / (Math.PI / 2)) % 4;
  const rotY = quarter * (Math.PI / 2);

  return {
    gx,
    gy,
    gz,
    rotY,
    wx: gx * BUILD_GRID_SIZE,
    wy: gy * BUILD_HEIGHT_SIZE,
    wz: gz * BUILD_GRID_SIZE,
  };
}

export function buildSlotKey(
  type: BuildPieceType,
  gx: number,
  gy: number,
  gz: number,
  rotY: number,
): string {
  if (type === 'wall') {
    const q = Math.round((((rotY % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) / (Math.PI / 2)) % 4;
    return `w:${gx}:${gy}:${gz}:${q}`;
  }
  return `${type[0]}:${gx}:${gy}:${gz}`;
}

export function canPlaceBuild(
  materials: Materials,
  matType: BuildMaterialType,
  occupiedKeys: Set<string>,
  key: string,
  zeroBuild: boolean,
  infiniteMaterials = false,
): boolean {
  if (zeroBuild) return false;
  if (!infiniteMaterials && materials[matType] < BUILD_COST) return false;
  if (occupiedKeys.has(key)) return false;
  return true;
}

export function deductBuildMaterial(
  materials: Materials,
  matType: BuildMaterialType,
  infiniteMaterials = false,
): Materials {
  if (infiniteMaterials) return { ...materials };
  return {
    ...materials,
    [matType]: Math.max(0, materials[matType] - BUILD_COST),
  };
}

export function cycleBuildEdit(type: BuildPieceType, current: BuildEditVariant): BuildEditVariant {
  const sequences: Record<BuildPieceType, BuildEditVariant[]> = {
    wall: ['solid', 'door', 'window', 'arch', 'half'],
    floor: ['solid', 'half', 'corner'],
    ramp: ['solid', 'rot90', 'rot180', 'rot270', 'half'],
    roof: ['solid', 'half', 'corner'],
  };
  const seq = sequences[type];
  const idx = seq.indexOf(current);
  return seq[(idx + 1) % seq.length];
}

export function getWeaponDamage(weaponId: string, rarity: Rarity, headshot = false): number {
  const def = WEAPON_BY_ID[weaponId];
  if (!def) return 0;
  const mult = RARITY_META[rarity]?.dmgMult ?? 1;
  const raw = def.baseDamage * mult * (headshot ? def.headshotMult : 1);
  return Math.round(raw);
}

export function getEffectiveMagSize(weaponId: string, attachments?: WeaponAttachments): number {
  const def = WEAPON_BY_ID[weaponId];
  if (!def) return 1;
  if (attachments?.mag === 'extended') return Math.max(def.magSize + 1, Math.round(def.magSize * 1.3));
  return def.magSize;
}

export function getEffectiveReloadTime(weaponId: string, attachments?: WeaponAttachments): number {
  const def = WEAPON_BY_ID[weaponId];
  if (!def) return 1.5;
  if (attachments?.mag === 'fast') return Math.max(0.5, Number((def.reloadTime * 0.75).toFixed(2)));
  return def.reloadTime;
}

export function getNextUpgradeRarity(current: Rarity): { next: Rarity; cost: number } | null {
  const idx = RARITY_ORDER.indexOf(current);
  // Upgradable up to legendary (mythic & exotic are found in vaults/drops/NPCs)
  if (idx < 0 || idx >= 4) return null;
  const next = RARITY_ORDER[idx + 1];
  const cost = RARITY_META[current].upgradeCost;
  return { next, cost };
}

export function upgradeWeaponItem(
  item: InventoryItem | null,
  materials: Materials,
): { nextItem: InventoryItem | null; nextMaterials: Materials; upgraded: boolean; nextRarity?: Rarity } {
  if (!item || item.kind !== 'weapon') return { nextItem: item, nextMaterials: materials, upgraded: false };
  const info = getNextUpgradeRarity(item.rarity);
  if (!info) return { nextItem: item, nextMaterials: materials, upgraded: false };
  const totalMat = materials.wood + materials.stone + materials.metal;
  if (totalMat < info.cost) return { nextItem: item, nextMaterials: materials, upgraded: false };

  let rem = info.cost;
  const nm = { ...materials };
  const takeWood = Math.min(nm.wood, rem); nm.wood -= takeWood; rem -= takeWood;
  const takeStone = Math.min(nm.stone, rem); nm.stone -= takeStone; rem -= takeStone;
  const takeMetal = Math.min(nm.metal, rem); nm.metal -= takeMetal; rem -= takeMetal;

  // Also add/upgrade a random useful attachment on higher tiers
  const att: WeaponAttachments = { ...(item.attachments ?? {}) };
  if (info.next === 'rare' && !att.optic) att.optic = 'holo';
  if (info.next === 'epic' && !att.grip) att.grip = 'vertical';
  if (info.next === 'legendary' && !att.mag) att.mag = 'extended';

  return {
    nextItem: { ...item, rarity: info.next, attachments: att },
    nextMaterials: nm,
    upgraded: true,
    nextRarity: info.next,
  };
}

export function pickupItemToInventory(
  inventory: Array<InventoryItem | null>,
  activeSlot: number,
  incoming: InventoryItem,
): {
  nextInventory: Array<InventoryItem | null>;
  nextActiveSlot: number;
  dropped: InventoryItem | null;
} {
  const next = inventory.slice(0, INVENTORY_SLOTS);
  while (next.length < INVENTORY_SLOTS) next.push(null);

  let remaining: InventoryItem = incoming;
  if (remaining.kind === 'consumable') {
    let remCount: number = remaining.count;
    for (let i = 0; i < INVENTORY_SLOTS; i++) {
      const slot = next[i];
      if (
        slot &&
        slot.kind === 'consumable' &&
        slot.consumableType === remaining.consumableType &&
        slot.count < slot.maxStack
      ) {
        const space: number = slot.maxStack - slot.count;
        const add: number = Math.min(space, remCount);
        next[i] = { ...slot, count: slot.count + add };
        remCount -= add;
        if (remCount <= 0) {
          return { nextInventory: next, nextActiveSlot: activeSlot < 0 ? i : activeSlot, dropped: null };
        }
      }
    }
    remaining = { ...remaining, count: remCount };
  }

  const emptyIdx = next.findIndex((s) => s === null);
  if (emptyIdx !== -1) {
    next[emptyIdx] = remaining;
    return {
      nextInventory: next,
      nextActiveSlot: activeSlot < 0 ? emptyIdx : activeSlot,
      dropped: null,
    };
  }

  const swapIdx = activeSlot >= 0 && activeSlot < INVENTORY_SLOTS ? activeSlot : 0;
  const dropped = next[swapIdx];
  next[swapIdx] = remaining;
  return { nextInventory: next, nextActiveSlot: swapIdx, dropped };
}

export function reloadWeaponSlot(
  item: InventoryItem | null,
  ammo: AmmoReserve,
): { nextItem: InventoryItem | null; nextAmmo: AmmoReserve; reloaded: number } {
  if (!item || item.kind !== 'weapon') {
    return { nextItem: item, nextAmmo: ammo, reloaded: 0 };
  }
  const def = WEAPON_BY_ID[item.weaponId];
  if (!def) return { nextItem: item, nextAmmo: ammo, reloaded: 0 };
  const maxMag = getEffectiveMagSize(item.weaponId, item.attachments);
  const needed = maxMag - item.mag;
  const avail = ammo[def.ammoType] ?? 0;
  if (needed <= 0 || avail <= 0) {
    return { nextItem: item, nextAmmo: ammo, reloaded: 0 };
  }
  const transfer = Math.min(needed, avail);
  return {
    nextItem: { ...item, mag: item.mag + transfer },
    nextAmmo: { ...ammo, [def.ammoType]: avail - transfer },
    reloaded: transfer,
  };
}

export function dropInventorySlot(
  inventory: Array<InventoryItem | null>,
  slotIndex: number,
): { nextInventory: Array<InventoryItem | null>; dropped: InventoryItem | null } {
  if (slotIndex < 0 || slotIndex >= inventory.length) {
    return { nextInventory: inventory, dropped: null };
  }
  const dropped = inventory[slotIndex];
  if (!dropped) return { nextInventory: inventory, dropped: null };
  const next = [...inventory];
  next[slotIndex] = null;
  return { nextInventory: next, dropped };
}

export function xpForLevel(level: number): number {
  const safeLvl = Math.max(1, Math.floor(level));
  return (safeLvl - 1) * 450;
}

export function computeLevelFromXp(xp: number): {
  level: number;
  currentLevelXp: number;
  nextLevelXp: number;
  progress: number;
} {
  const safeXp = Math.max(0, Math.floor(xp));
  const level = Math.min(100, Math.floor(safeXp / 450) + 1);
  const floor = xpForLevel(level);
  const ceil = xpForLevel(level + 1);
  const span = Math.max(1, ceil - floor);
  return {
    level,
    currentLevelXp: safeXp - floor,
    nextLevelXp: span,
    progress: level >= 100 ? 1 : Math.min(1, (safeXp - floor) / span),
  };
}

export function computeRankDivision(rp: number): RankDivision {
  const safe = Math.max(0, Math.floor(rp));
  let div: RankDivision = 'Bronze';
  for (const d of RANK_DIVISIONS) {
    if (safe >= d.minRp) div = d.name;
  }
  return div;
}

export function calculateMatchXp(params: {
  modeId?: GameModeId;
  victory: boolean;
  placement: number;
  eliminations: number;
  survivalSec: number;
  chestsOpened: number;
  buildsPlaced: number;
  damageDealt: number;
}): { xp: number; credits: number; fc: number; rpDelta: number } {
  const modeDef = params.modeId ? GAME_MODE_BY_ID[params.modeId] : undefined;
  const fcEligible = modeDef ? modeDef.fcEligible : true;

  const winBonus = params.victory ? 420 : params.placement <= 3 ? 210 : params.placement <= 5 ? 130 : 50;
  const xp = Math.round(
    winBonus +
      params.eliminations * 110 +
      Math.min(600, params.survivalSec) * 0.8 +
      params.chestsOpened * 30 +
      Math.min(50, params.buildsPlaced) * 6 +
      params.damageDealt * 0.2,
  );

  // Strict Prompt 2 Economy Rule: EXACTLY 5 FORT COINS (FC) per verified Victory Royale!
  const fc = params.victory && fcEligible ? VICTORY_ROYALE_FC_REWARD : 0;

  // Ranked Points delta (Arena / Zone Wars / 1v1 or lighter points in standard BR)
  let rpDelta = 0;
  if (modeDef?.isRanked) {
    const busFare = params.placement > 10 && !params.victory ? -22 : -10;
    const placePts = params.victory ? 120 : params.placement <= 3 ? 65 : params.placement <= 6 ? 35 : 0;
    rpDelta = Math.max(-35, Math.min(220, busFare + placePts + params.eliminations * 22));
  } else if (fcEligible) {
    rpDelta = (params.victory ? 40 : params.placement <= 5 ? 15 : 0) + params.eliminations * 5;
  }

  return { xp, credits: fc, fc, rpDelta };
}

export function computeMatchMedals(params: {
  victory: boolean;
  eliminations: number;
  headshots: number;
  damageDealt: number;
  buildsPlaced: number;
  chestsOpened: number;
  survivalSec: number;
}): string[] {
  const medals: string[] = [];
  if (params.victory) medals.push('Coroa Royale');
  if (params.eliminations >= 10) medals.push('Dominador (10+ Elims)');
  else if (params.eliminations >= 5) medals.push('Caçador de Elite (5+ Elims)');
  if (params.headshots >= 3) medals.push('Mira Cirúrgica');
  if (params.damageDealt >= 1000) medals.push('Tempestade de Fogo');
  if (params.buildsPlaced >= 15) medals.push('Arquiteto Tático');
  if (params.chestsOpened >= 5) medals.push('Explorador de Tesouros');
  if (params.survivalSec >= 180) medals.push('Sobrevivente Nato');
  return medals;
}

export function generateAiCoachAdvice(params: {
  victory: boolean;
  eliminations: number;
  accuracyPct: number;
  buildsPlaced: number;
  damageDealt: number;
  survivalSec: number;
  zeroBuild: boolean;
}): string[] {
  const tips: string[] = [];
  if (params.accuracyPct < 24 && params.damageDealt < 250) {
    tips.push('Mira: Experimenta o Training Ground (alvos móveis) e baixa a sensibilidade ADS em 10%.');
  } else if (params.accuracyPct >= 45) {
    tips.push('Mira excelente: A tua precisão está acima da média competitiva.');
  }
  if (!params.zeroBuild && params.buildsPlaced < 4) {
    tips.push('Construção: Usa [Q] + Parede [Z] e Escada [C] imediatamente ao receberes dano.');
  } else if (!params.zeroBuild && params.buildsPlaced >= 12) {
    tips.push('Bom controlo de peça: Tenta combinar edições rápidas [G] com tiros de caçadeira.');
  }
  if (params.survivalSec < 60 && !params.victory) {
    tips.push('Posicionamento: Aterra em zonas secundárias (Vila Brisa ou Docas) para garantir escudo antes do combate.');
  } else if (params.eliminations >= 4 && !params.victory) {
    tips.push('Rotação final: Guarda materiais ou um Drone Recon [H] para localizar o último adversário na zona segura.');
  }
  if (params.victory) {
    tips.push('Vitória sólida! Testa o modo Arena Ranked ou Zone Wars para subir de divisão.');
  }
  return tips.slice(0, 3);
}

export function computeDirectorDifficulty(
  playerElims: number,
  elapsedSec: number,
  playerHpRatio: number,
): { intensity: 'calmo' | 'equilibrado' | 'intenso'; botAccuracyMult: number; botAggroMult: number } {
  const pace = playerElims / Math.max(0.6, elapsedSec / 60);
  if (playerHpRatio < 0.35 && pace < 1.2) {
    return { intensity: 'calmo', botAccuracyMult: 0.78, botAggroMult: 0.8 };
  }
  if (pace >= 3.0 || playerElims >= 6) {
    return { intensity: 'intenso', botAccuracyMult: 1.22, botAggroMult: 1.25 };
  }
  return { intensity: 'equilibrado', botAccuracyMult: 1.0, botAggroMult: 1.0 };
}

export function updateQuestProgress(
  existing: QuestProgress[],
  matchDelta: {
    eliminations: number;
    chests: number;
    builds: number;
    damage: number;
    survivalSec: number;
    placement: number;
    victory?: boolean;
  },
): QuestProgress[] {
  const map = new Map(existing.map((q) => [q.id, { ...q }]));
  return QUESTS.map((def) => {
    const prev = map.get(def.id) ?? { id: def.id, current: 0, claimed: false };
    if (prev.claimed) return prev;
    let inc = 0;
    if (def.metric === 'eliminations') inc = matchDelta.eliminations;
    else if (def.metric === 'chests') inc = matchDelta.chests;
    else if (def.metric === 'builds') inc = matchDelta.builds;
    else if (def.metric === 'damage') inc = Math.round(matchDelta.damage);
    else if (def.metric === 'survivalSec') inc = Math.round(matchDelta.survivalSec);
    else if (def.metric === 'top5') inc = matchDelta.placement <= 5 ? 1 : 0;
    else if (def.metric === 'wins') inc = matchDelta.victory || matchDelta.placement === 1 ? 1 : 0;
    else if (def.metric === 'matches') inc = 1;
    return {
      id: def.id,
      current: Math.min(def.target, prev.current + inc),
      claimed: prev.claimed,
    };
  });
}

export function rollWeightedRarity(
  minRarity: Rarity = 'common',
  randFn = Math.random,
  allowMythic = false,
): Rarity {
  const order: Rarity[] = allowMythic
    ? ['common', 'uncommon', 'rare', 'epic', 'legendary', 'mythic']
    : ['common', 'uncommon', 'rare', 'epic', 'legendary'];
  const start = Math.max(0, order.indexOf(minRarity));
  const pool = order.slice(start);
  const total = pool.reduce((sum, r) => sum + RARITY_META[r].weight, 0);
  let pick = randFn() * total;
  for (const r of pool) {
    pick -= RARITY_META[r].weight;
    if (pick <= 0) return r;
  }
  return pool[pool.length - 1];
}

// Deterministic daily rotating item shop seed based on UTC calendar date
export function getDailyShopIndices(count: number, pickCount: number, dateIso?: string): number[] {
  if (count <= 0) return [];
  const d = (dateIso ?? new Date().toISOString()).slice(0, 10);
  let hash = 2166136261;
  for (let i = 0; i < d.length; i++) {
    hash ^= d.charCodeAt(i);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  const indices = Array.from({ length: count }, (_, i) => i);
  for (let i = indices.length - 1; i > 0; i--) {
    hash = (hash * 1664525 + 1013904223) >>> 0;
    const j = hash % (i + 1);
    [indices[i], indices[j]] = [indices[j], indices[i]];
  }
  return indices.slice(0, Math.min(pickCount, count));
}

// Content moderation filter for Skin Creator, Studio Maps, Clans, and Chat
const BLOCKED_TERMS = [
  'nazi', 'hitler', 'porn', 'xxx', 'fuck', 'shit', 'bitch', 'asshole', 'nigger',
  'faggot', 'caralho', 'puta', 'foder', 'merda', 'viado', 'cabrao', 'fdp', 'hack', 'cheat', 'scam',
];

export function moderateText(raw: string): { ok: boolean; sanitized: string; reason?: string } {
  const trimmed = raw.replace(/[<>]/g, '').replace(/\s+/g, ' ').trim();
  const normalized = trimmed
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '');
  for (const term of BLOCKED_TERMS) {
    if (normalized.includes(term)) {
      return { ok: false, sanitized: '', reason: 'O texto contém termos bloqueados pela moderação.' };
    }
  }
  return { ok: true, sanitized: trimmed };
}

export function isValidHexColor(hex: string): boolean {
  return /^#[0-9a-fA-F]{6}$/.test(hex);
}
