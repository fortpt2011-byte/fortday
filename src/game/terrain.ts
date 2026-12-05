import { ISLAND_RADIUS, POIS, WATER_LEVEL } from './catalog';
import type { BiomeType } from './types';

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

// Fast deterministic layered trig noise (no allocations, identical everywhere)
function fbm(x: number, z: number): number {
  const n1 = Math.sin(x * 0.023 + 1.1) * Math.cos(z * 0.021 - 0.7);
  const n2 = Math.sin((x * 0.047 - z * 0.039) + 2.4) * 0.5;
  const n3 = Math.cos((x * 0.091 + z * 0.083) - 1.3) * 0.25;
  return (n1 + n2 + n3) / 1.75;
}

export function riverCenterX(z: number): number {
  return 10 + Math.sin(z * 0.024) * 26 + Math.cos(z * 0.011) * 10;
}

export function distanceToRiver(x: number, z: number): number {
  // River runs from North-East valley down through Lagoa Cristal to South Sea
  if (z < -70) return 999;
  const cx = riverCenterX(z);
  return Math.abs(x - cx);
}

export function distanceToLagoon(x: number, z: number): number {
  const dx = (x - 12) / 24;
  const dz = (z - 66) / 18;
  return Math.sqrt(dx * dx + dz * dz) * 20;
}

export function distanceToSegment(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number,
): number {
  const vx = bx - ax;
  const vz = bz - az;
  const wx = px - ax;
  const wz = pz - az;
  const lenSq = vx * vx + vz * vz;
  const t = lenSq > 0 ? Math.max(0, Math.min(1, (wx * vx + wz * vz) / lenSq)) : 0;
  const cx = ax + t * vx;
  const cz = az + t * vz;
  return Math.hypot(px - cx, pz - cz);
}

export const ROAD_SEGMENTS: Array<[number, number, number, number]> = [
  [0, -10, -66, 24],   // Aurora -> Vila Brisa
  [-66, 24, -112, -6], // Vila Brisa -> Aeródromo
  [0, -10, -62, -54],  // Aurora -> Bosque
  [0, -10, 96, -24],   // Aurora -> Refinaria
  [0, -10, 78, 42],    // Aurora -> Docas
  [78, 42, 68, 102],   // Docas -> Porto
  [-66, 24, -54, 108], // Vila -> Praia
  [0, -10, 12, 46],    // Aurora -> Lagoa bridge north
  [12, 86, 68, 102],   // Lagoa south -> Porto
  [96, -24, 112, -74], // Refinaria -> Lab Nébula
  [4, -102, 56, -86],  // Pico -> Abrigo Ômega
];

export function distanceToRoad(x: number, z: number): number {
  let minD = 999;
  for (let i = 0; i < ROAD_SEGMENTS.length; i++) {
    const s = ROAD_SEGMENTS[i];
    const d = distanceToSegment(x, z, s[0], s[1], s[2], s[3]);
    if (d < minD) minD = d;
  }
  return minD;
}

export function isOnRunway(x: number, z: number): boolean {
  return x >= -124 && x <= -100 && z >= -42 && z <= 30;
}

// Flatten specific circular pads for clean grounded POI buildings
const FLAT_PADS: Array<{ x: number; z: number; r: number; h: number; blend: number }> = [
  { x: 0, z: -10, r: 28, h: 6.2, blend: 16 },      // Metrópole Aurora
  { x: -66, z: 24, r: 20, h: 5.4, blend: 14 },     // Vila Brisa
  { x: -112, z: -6, r: 34, h: 4.4, blend: 14 },    // Aeródromo Zéfiro
  { x: 96, z: -24, r: 22, h: 5.8, blend: 14 },     // Refinaria Cobre
  { x: 78, z: 42, r: 22, h: 4.8, blend: 14 },      // Docas de Carga
  { x: 68, z: 102, r: 22, h: 2.2, blend: 14 },     // Porto Atlântico
  { x: -54, z: 108, r: 24, h: 1.5, blend: 16 },    // Praia Dourada
  { x: 112, z: -74, r: 18, h: 8.5, blend: 14 },    // Lab Nébula
  { x: 56, z: -86, r: 14, h: 10.5, blend: 12 },    // Abrigo Ômega pad
  { x: -62, z: -54, r: 14, h: 7.4, blend: 18 },    // Bosque cabana
  { x: -12, z: 126, r: 10, h: 11.5, blend: 10 },   // Lobby scenic overlook ridge!
];

export function groundHeightAt(x: number, z: number): number {
  // Organic irregular coastline radius
  const angle = Math.atan2(z, x);
  const coastWarp =
    1 +
    0.075 * Math.sin(angle * 3 + 0.5) +
    0.045 * Math.cos(angle * 5 - 1.1) +
    0.025 * Math.sin(angle * 7 + 2.0);
  const dist = Math.hypot(x, z) / (ISLAND_RADIUS * coastWarp);

  // Outer ocean floor
  if (dist > 1.28) return -9.5;

  // Base island profile
  const islandMask = 1 - smoothstep(0.68, 1.04, dist);
  let h = -8.5 + islandMask * 14.2;

  // Rolling hills
  h += fbm(x, z) * 4.8 * islandMask;

  // Broad elevated northern highlands
  const northRidge = smoothstep(10, -105, z) * islandMask;
  h += northRidge * 6.5;

  // Signature tall landmark: Pico Alvorada (Mountain summit)
  const dPeak = Math.hypot(x - 4, z + 102);
  if (dPeak < 60) {
    const m = 1 - smoothstep(4, 56, dPeak);
    h += m * m * 29.0;
  }

  // Secondary western hill ridge
  const dWestHill = Math.hypot(x + 88, z + 78);
  if (dWestHill < 42) {
    const m = 1 - smoothstep(4, 40, dWestHill);
    h += m * m * 14.0;
  }

  // Secret bunker rocky backing cliff
  const dBunkerCliff = Math.hypot(x - 62, z + 106);
  if (dBunkerCliff < 30) {
    const m = 1 - smoothstep(3, 28, dBunkerCliff);
    h += m * m * 15.0;
  }

  // Flatten POI building pads cleanly
  for (let i = 0; i < FLAT_PADS.length; i++) {
    const p = FLAT_PADS[i];
    const d = Math.hypot(x - p.x, z - p.z);
    if (d < p.r + p.blend) {
      const w = 1 - smoothstep(p.r, p.r + p.blend, d);
      h = h * (1 - w) + p.h * w;
    }
  }

  // Carve Lagoa Cristal & connecting Rio Norte
  const dLagoon = distanceToLagoon(x, z);
  if (dLagoon < 25) {
    const w = 1 - smoothstep(11, 25, dLagoon);
    h = h * (1 - w) + -2.6 * w;
  }

  if (z > -48 && z < 165) {
    const dRiver = distanceToRiver(x, z);
    // Keep Metrópole Aurora & Lobby Overlook uncarved
    const auroraSafe = smoothstep(26, 40, Math.hypot(x - 0, z + 10));
    const lobbySafe = smoothstep(10, 22, Math.hypot(x + 12, z - 126));
    const width = z > 75 ? 9.5 : 6.2;
    if (dRiver < width + 8) {
      const w = (1 - smoothstep(width * 0.45, width + 8, dRiver)) * auroraSafe * lobbySafe;
      h = h * (1 - w) + -2.0 * w;
    }
  }

  // Gentle runway flattening
  if (x >= -132 && x <= -92 && z >= -50 && z <= 38) {
    const dx = Math.max(0, Math.abs(x + 112) - 13);
    const dz = Math.max(0, Math.abs(z + 6) - 36);
    const d = Math.hypot(dx, dz);
    const w = 1 - smoothstep(0, 10, d);
    h = h * (1 - w) + 4.4 * w;
  }

  return h;
}

export function isInWater(x: number, z: number): boolean {
  return groundHeightAt(x, z) < WATER_LEVEL - 0.15;
}

export function getBiomeAt(x: number, z: number, h?: number): BiomeType {
  const height = h ?? groundHeightAt(x, z);
  if (height < WATER_LEVEL - 0.05) {
    if (distanceToLagoon(x, z) < 22 || (z > -50 && z < 140 && distanceToRiver(x, z) < 12)) {
      return 'river';
    }
    return 'ocean';
  }
  if (isOnRunway(x, z)) return 'runway';
  if (Math.hypot(x - 0, z + 10) < 25) return 'concrete';
  if (Math.hypot(x - 96, z + 24) < 20) return 'concrete';
  if (Math.hypot(x - 78, z - 42) < 20) return 'concrete';
  if (Math.hypot(x - 68, z - 102) < 19) return 'concrete';
  if (height > 27.5) return 'snow';
  if (distanceToRoad(x, z) < 3.1 && height > 0.6 && height <= 21) return 'road';
  if (Math.hypot(x + 54, z - 108) < 38 && height < 4.5) return 'tropical';
  if (height < 2.2) return 'beach';
  if (height > 17.0) return 'mountain';
  if (Math.hypot(x + 112, z + 6) < 48) return 'desert';
  if (Math.hypot(x - 104, z + 48) < 42) return 'volcano';
  if (Math.hypot(x + 66, z - 24) < 32) return 'autumn';
  if (Math.hypot(x + 62, z + 54) < 36) return 'forest';
  return 'grass';
}

export function getNearestPoiName(x: number, z: number): string {
  let best = 'Ilha Aurora';
  let bestDist = Infinity;
  for (let i = 0; i < POIS.length; i++) {
    const p = POIS[i];
    const d = Math.hypot(x - p.x, z - p.z);
    if (d <= p.radius + 14 && d < bestDist) {
      bestDist = d;
      best = p.name;
    }
  }
  return best;
}

export function getBiomeColorRgb(
  biome: BiomeType,
  x: number,
  z: number,
  height: number,
  season: 'aurora_spring' | 'solar_summer' | 'amber_autumn' | 'frost_winter' = 'aurora_spring',
): [number, number, number] {
  const v = 0.96 + 0.06 * Math.sin(x * 0.17) * Math.cos(z * 0.19);
  switch (biome) {
    case 'ocean':
      return [0.11, 0.39, 0.62];
    case 'river':
      return [0.16, 0.64, 0.78];
    case 'beach':
      return [0.91 * v, 0.81 * v, 0.56 * v];
    case 'tropical':
      return [0.95 * v, 0.86 * v, 0.58 * v];
    case 'desert':
      return [0.85 * v, 0.66 * v, 0.38 * v];
    case 'volcano': {
      const ember = Math.max(0, Math.sin(x * 0.25) * Math.cos(z * 0.25)) * 0.16;
      return [0.27 * v + ember, 0.22 * v + ember * 0.3, 0.23 * v];
    }
    case 'autumn':
      return [0.76 * v, 0.49 * v, 0.22 * v];
    case 'grass': {
      if (season === 'frost_winter') return [0.84 * v, 0.90 * v, 0.96 * v];
      if (season === 'amber_autumn') return [0.68 * v, 0.50 * v, 0.24 * v];
      if (season === 'solar_summer') return [0.40 * v, 0.68 * v, 0.24 * v];
      const lush = Math.max(0, Math.min(1, (height - 2) / 14));
      return [(0.30 + lush * 0.06) * v, (0.64 - lush * 0.05) * v, (0.27 + lush * 0.02) * v];
    }
    case 'forest':
      if (season === 'frost_winter') return [0.45 * v, 0.58 * v, 0.56 * v];
      if (season === 'amber_autumn') return [0.48 * v, 0.34 * v, 0.18 * v];
      return [0.18 * v, 0.44 * v, 0.21 * v];
    case 'mountain':
      return [0.44 * v, 0.47 * v, 0.52 * v];
    case 'snow':
      return [0.91, 0.94, 0.98];
    case 'road':
      return [0.33, 0.35, 0.39];
    case 'runway':
      return [0.23, 0.25, 0.29];
    case 'concrete':
      return [0.56 * v, 0.58 * v, 0.61 * v];
  }
}

// Spawn overlook for instant play (?autostart=1) facing Metrópole Aurora & Pico Alvorada
export const INSTANT_SPAWN_POS = { x: -16, z: 32 };
// Scenic ridge overlook used for the 3D Lobby hero turntable
export const LOBBY_PLATFORM_POS = { x: -12, z: 126 };
