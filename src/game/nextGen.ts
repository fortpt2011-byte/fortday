import { BUILD_GRID_SIZE, BUILD_HEIGHT_SIZE } from './catalog';
import type { BuildMaterialType, PlacedBuild, SeasonBiomeTheme, WeatherType } from './types';

export type NextGenProfileId = 'low' | 'medium' | 'high' | 'ultra';

export type GraphicsProfileSpec = {
  id: NextGenProfileId;
  label: string;
  subtitle: string;
  resolutionScale: number;
  maxDpr: number;
  shadows: boolean;
  shadowMapSize: 512 | 1024 | 2048;
  textures: 'low' | 'medium' | 'high';
  anisotropyCap: number;
  antialiasing: boolean;
  effects: 'low' | 'medium' | 'high';
  renderDistance: 'near' | 'medium' | 'far';
  fogNear: number;
  fogFar: number;
  cameraFar: number;
  waterQuality: 'low' | 'medium' | 'high';
  foliageSway: boolean;
  ambientParticles: boolean;
  particleBudgetScale: number;
  cloudOctaves: number;
  recommendedFpsLabel: string;
};

export const GRAPHICS_PROFILES: Record<NextGenProfileId, GraphicsProfileSpec> = {
  low: {
    id: 'low',
    label: 'Performance',
    subtitle: 'Máxima fluidez para portáteis e telemóveis',
    resolutionScale: 0.72,
    maxDpr: 1.0,
    shadows: false,
    shadowMapSize: 512,
    textures: 'low',
    anisotropyCap: 1,
    antialiasing: false,
    effects: 'low',
    renderDistance: 'near',
    fogNear: 120,
    fogFar: 320,
    cameraFar: 560,
    waterQuality: 'low',
    foliageSway: false,
    ambientParticles: false,
    particleBudgetScale: 0.45,
    cloudOctaves: 2,
    recommendedFpsLabel: 'Foco em estabilidade',
  },
  medium: {
    id: 'medium',
    label: 'Balanced',
    subtitle: 'Equilíbrio ideal entre visual e FPS estável',
    resolutionScale: 0.86,
    maxDpr: 1.5,
    shadows: true,
    shadowMapSize: 1024,
    textures: 'medium',
    anisotropyCap: 4,
    antialiasing: true,
    effects: 'medium',
    renderDistance: 'medium',
    fogNear: 155,
    fogFar: 410,
    cameraFar: 720,
    waterQuality: 'medium',
    foliageSway: true,
    ambientParticles: true,
    particleBudgetScale: 0.75,
    cloudOctaves: 3,
    recommendedFpsLabel: 'Equilibrado',
  },
  high: {
    id: 'high',
    label: 'Quality',
    subtitle: 'Alta definição com água refletiva e vento',
    resolutionScale: 1.0,
    maxDpr: 1.75,
    shadows: true,
    shadowMapSize: 1024,
    textures: 'high',
    anisotropyCap: 8,
    antialiasing: true,
    effects: 'high',
    renderDistance: 'far',
    fogNear: 185,
    fogFar: 495,
    cameraFar: 860,
    waterQuality: 'high',
    foliageSway: true,
    ambientParticles: true,
    particleBudgetScale: 1.0,
    cloudOctaves: 4,
    recommendedFpsLabel: 'Alta fidelidade',
  },
  ultra: {
    id: 'ultra',
    label: 'Ultra',
    subtitle: 'Sombras 2K, nuvens densas e reflexos máximos (requer GPU dedicada)',
    resolutionScale: 1.0,
    maxDpr: 2.0,
    shadows: true,
    shadowMapSize: 2048,
    textures: 'high',
    anisotropyCap: 16,
    antialiasing: true,
    effects: 'high',
    renderDistance: 'far',
    fogNear: 210,
    fogFar: 560,
    cameraFar: 940,
    waterQuality: 'high',
    foliageSway: true,
    ambientParticles: true,
    particleBudgetScale: 1.0,
    cloudOctaves: 4,
    recommendedFpsLabel: 'Exige GPU potente',
  },
};

export function getGraphicsProfileSpec(
  quality: 'low' | 'medium' | 'high' | 'ultra' | 'custom',
): GraphicsProfileSpec {
  if (quality === 'custom') return GRAPHICS_PROFILES.high;
  return GRAPHICS_PROFILES[quality] ?? GRAPHICS_PROFILES.high;
}

export function detectRecommendedProfile(opts: {
  isSoftwareGl: boolean;
  isMobile: boolean;
  cores: number;
  deviceMemoryGb?: number;
}): { profile: NextGenProfileId; note: string } {
  if (opts.isSoftwareGl) {
    return {
      profile: 'low',
      note: 'Renderização por software detetada — Performance recomendado (Ultra não é realista sem GPU).',
    };
  }
  if (opts.isMobile) {
    if (opts.cores >= 8 && (opts.deviceMemoryGb ?? 4) >= 6) {
      return {
        profile: 'medium',
        note: 'Dispositivo móvel capaz — Balanced recomendado para estabilidade térmica e bateria.',
      };
    }
    return {
      profile: 'low',
      note: 'Dispositivo móvel — Performance recomendado para manter resposta tátil estável.',
    };
  }
  if (opts.cores >= 8 && (opts.deviceMemoryGb ?? 8) >= 8) {
    return {
      profile: 'high',
      note: 'Hardware desktop sólido — Quality recomendado (podes testar Ultra se tiveres GPU dedicada).',
    };
  }
  return {
    profile: 'medium',
    note: 'Hardware standard — Balanced recomendado para boa fluidez.',
  };
}

/**
 * Adaptive resolution scale nudge toward target FPS band (bounded strictly to [0.6, 1.0]).
 */
export function resolveAdaptiveScale(
  currentScale: number,
  avgFps: number,
  targetFps = 55,
): number {
  const clamped = Math.max(0.6, Math.min(1.0, currentScale));
  if (!Number.isFinite(avgFps) || avgFps <= 0) return clamped;
  if (avgFps < targetFps - 14) {
    return Math.max(0.6, Number((clamped - 0.06).toFixed(2)));
  }
  if (avgFps < targetFps - 6) {
    return Math.max(0.6, Number((clamped - 0.03).toFixed(2)));
  }
  if (avgFps > targetFps + 4 && clamped < 1.0) {
    return Math.min(1.0, Number((clamped + 0.02).toFixed(2)));
  }
  return clamped;
}

export type DayNightPhaseLabel = 'Amanhecer' | 'Dia' | 'Pôr do Sol' | 'Noite Aurora';

export type DayNightSample = {
  /** Normalized 0..1 cycle: 0.0 = midnight, 0.25 = dawn, 0.5 = noon, 0.78 = golden sunset */
  timeOfDay: number;
  phaseLabel: DayNightPhaseLabel;
  sunDir: [number, number, number];
  sunElevation: number; // -1..1
  skyTop: [number, number, number]; // linear-ish 0..1 sRGB triples
  skyMid: [number, number, number];
  skyHorizon: [number, number, number];
  fogColor: [number, number, number];
  sunColor: [number, number, number];
  sunIntensity: number;
  hemiSky: [number, number, number];
  hemiGround: [number, number, number];
  hemiIntensity: number;
  rimColor: [number, number, number];
  rimIntensity: number;
  cloudTint: [number, number, number];
  starAlpha: number;
  auroraAlpha: number;
  nightLightFactor: number; // 0 in bright day, 1 at night (drives window & headlight glow)
  exposure: number;
};

type Keyframe = {
  t: number;
  skyTop: [number, number, number];
  skyMid: [number, number, number];
  skyHorizon: [number, number, number];
  fogColor: [number, number, number];
  sunColor: [number, number, number];
  sunIntensity: number;
  hemiSky: [number, number, number];
  hemiGround: [number, number, number];
  hemiIntensity: number;
  rimColor: [number, number, number];
  rimIntensity: number;
  cloudTint: [number, number, number];
  starAlpha: number;
  auroraAlpha: number;
  nightLightFactor: number;
  exposure: number;
};

const DAY_KEYFRAMES: Keyframe[] = [
  // 0.00 Midnight (Aurora Night — competitive readable moonlight!)
  {
    t: 0.0,
    skyTop: [0.04, 0.08, 0.18],
    skyMid: [0.08, 0.16, 0.30],
    skyHorizon: [0.16, 0.27, 0.42],
    fogColor: [0.14, 0.23, 0.37],
    sunColor: [0.68, 0.82, 1.0],
    sunIntensity: 0.72,
    hemiSky: [0.26, 0.42, 0.68],
    hemiGround: [0.09, 0.14, 0.20],
    hemiIntensity: 0.62,
    rimColor: [0.22, 0.90, 0.78],
    rimIntensity: 0.72,
    cloudTint: [0.34, 0.48, 0.66],
    starAlpha: 0.95,
    auroraAlpha: 0.85,
    nightLightFactor: 1.0,
    exposure: 1.02,
  },
  // 0.24 Dawn (Rose & warm apricot morning)
  {
    t: 0.24,
    skyTop: [0.16, 0.34, 0.68],
    skyMid: [0.46, 0.56, 0.84],
    skyHorizon: [0.99, 0.69, 0.48],
    fogColor: [0.94, 0.74, 0.60],
    sunColor: [1.0, 0.80, 0.56],
    sunIntensity: 1.38,
    hemiSky: [0.65, 0.74, 0.96],
    hemiGround: [0.28, 0.27, 0.24],
    hemiIntensity: 0.64,
    rimColor: [1.0, 0.66, 0.44],
    rimIntensity: 0.58,
    cloudTint: [1.0, 0.84, 0.74],
    starAlpha: 0.12,
    auroraAlpha: 0.08,
    nightLightFactor: 0.35,
    exposure: 1.03,
  },
  // 0.44 Vibrant Crisp Day (Default AAA competitive Battle Royale daylight!)
  {
    t: 0.44,
    skyTop: [0.09, 0.39, 0.82],
    skyMid: [0.28, 0.64, 0.95],
    skyHorizon: [0.72, 0.89, 1.0],
    fogColor: [0.63, 0.84, 0.98],
    sunColor: [1.0, 0.95, 0.83],
    sunIntensity: 1.78,
    hemiSky: [0.58, 0.82, 1.0],
    hemiGround: [0.21, 0.36, 0.20],
    hemiIntensity: 0.68,
    rimColor: [0.48, 0.85, 1.0],
    rimIntensity: 0.56,
    cloudTint: [1.0, 0.99, 0.97],
    starAlpha: 0.0,
    auroraAlpha: 0.0,
    nightLightFactor: 0.0,
    exposure: 1.04,
  },
  // 0.76 Golden Hour Sunset (Warm amber cinematic twilight)
  {
    t: 0.76,
    skyTop: [0.14, 0.22, 0.52],
    skyMid: [0.56, 0.35, 0.56],
    skyHorizon: [1.0, 0.55, 0.27],
    fogColor: [0.92, 0.59, 0.42],
    sunColor: [1.0, 0.68, 0.34],
    sunIntensity: 1.56,
    hemiSky: [0.72, 0.52, 0.68],
    hemiGround: [0.24, 0.19, 0.16],
    hemiIntensity: 0.60,
    rimColor: [1.0, 0.58, 0.26],
    rimIntensity: 0.72,
    cloudTint: [1.0, 0.72, 0.50],
    starAlpha: 0.26,
    auroraAlpha: 0.22,
    nightLightFactor: 0.62,
    exposure: 1.06,
  },
  // 1.00 Wrap to Midnight
  {
    t: 1.0,
    skyTop: [0.04, 0.08, 0.18],
    skyMid: [0.08, 0.16, 0.30],
    skyHorizon: [0.16, 0.27, 0.42],
    fogColor: [0.14, 0.23, 0.37],
    sunColor: [0.68, 0.82, 1.0],
    sunIntensity: 0.72,
    hemiSky: [0.26, 0.42, 0.68],
    hemiGround: [0.09, 0.14, 0.20],
    hemiIntensity: 0.62,
    rimColor: [0.22, 0.90, 0.78],
    rimIntensity: 0.72,
    cloudTint: [0.34, 0.48, 0.66],
    starAlpha: 0.95,
    auroraAlpha: 0.85,
    nightLightFactor: 1.0,
    exposure: 1.02,
  },
];

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerp3(
  a: [number, number, number],
  b: [number, number, number],
  t: number,
): [number, number, number] {
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
}

export function sampleDayNightCycle(
  rawTime: number,
  weather: WeatherType = 'clear',
  season: SeasonBiomeTheme = 'aurora_spring',
): DayNightSample {
  const timeOfDay = ((rawTime % 1) + 1) % 1;
  let k0 = DAY_KEYFRAMES[0];
  let k1 = DAY_KEYFRAMES[1];
  for (let i = 0; i < DAY_KEYFRAMES.length - 1; i++) {
    if (timeOfDay >= DAY_KEYFRAMES[i].t && timeOfDay <= DAY_KEYFRAMES[i + 1].t) {
      k0 = DAY_KEYFRAMES[i];
      k1 = DAY_KEYFRAMES[i + 1];
      break;
    }
  }
  const span = Math.max(0.0001, k1.t - k0.t);
  const smooth = (timeOfDay - k0.t) / span;
  const f = smooth * smooth * (3 - 2 * smooth);

  // Sun orbital direction (rises east, arcs south/north-east for crisp lobby backlighting)
  const angle = (timeOfDay - 0.22) * Math.PI * 2;
  const sinEl = Math.sin(angle);
  const cosEl = Math.cos(angle);
  const rawY = Math.max(0.22, Math.abs(sinEl) * 0.85 + 0.16);
  const rawX = cosEl * 0.72;
  const rawZ = -0.58 + Math.sin(angle * 0.5) * 0.2;
  const len = Math.hypot(rawX, rawY, rawZ) || 1;

  let skyTop = lerp3(k0.skyTop, k1.skyTop, f);
  let skyMid = lerp3(k0.skyMid, k1.skyMid, f);
  let skyHorizon = lerp3(k0.skyHorizon, k1.skyHorizon, f);
  let fogColor = lerp3(k0.fogColor, k1.fogColor, f);
  let sunColor = lerp3(k0.sunColor, k1.sunColor, f);
  let sunIntensity = lerp(k0.sunIntensity, k1.sunIntensity, f);
  let cloudTint = lerp3(k0.cloudTint, k1.cloudTint, f);

  // Subtle seasonal tint
  if (season === 'amber_autumn') {
    skyHorizon = lerp3(skyHorizon, [0.96, 0.78, 0.62], 0.16);
    fogColor = lerp3(fogColor, [0.90, 0.74, 0.60], 0.14);
  } else if (season === 'frost_winter') {
    skyHorizon = lerp3(skyHorizon, [0.80, 0.92, 1.0], 0.22);
    fogColor = lerp3(fogColor, [0.76, 0.88, 0.98], 0.22);
  } else if (season === 'solar_summer') {
    sunColor = lerp3(sunColor, [1.0, 0.94, 0.76], 0.22);
  }

  // Weather atmospheric damping (fair visibility for all players)
  if (weather === 'rain') {
    skyTop = lerp3(skyTop, [0.19, 0.27, 0.38], 0.58);
    skyMid = lerp3(skyMid, [0.30, 0.39, 0.50], 0.58);
    skyHorizon = lerp3(skyHorizon, [0.46, 0.55, 0.65], 0.56);
    fogColor = lerp3(fogColor, [0.42, 0.52, 0.62], 0.6);
    cloudTint = lerp3(cloudTint, [0.54, 0.60, 0.69], 0.68);
    sunIntensity *= 0.68;
  } else if (weather === 'storm') {
    skyTop = lerp3(skyTop, [0.11, 0.11, 0.24], 0.74);
    skyMid = lerp3(skyMid, [0.22, 0.18, 0.38], 0.72);
    skyHorizon = lerp3(skyHorizon, [0.34, 0.28, 0.48], 0.7);
    fogColor = lerp3(fogColor, [0.28, 0.25, 0.42], 0.72);
    cloudTint = lerp3(cloudTint, [0.36, 0.32, 0.48], 0.78);
    sunIntensity *= 0.56;
  } else if (weather === 'fog') {
    skyHorizon = lerp3(skyHorizon, [0.72, 0.80, 0.86], 0.65);
    fogColor = lerp3(fogColor, [0.70, 0.79, 0.86], 0.72);
    sunIntensity *= 0.78;
  } else if (weather === 'snow') {
    skyTop = lerp3(skyTop, [0.38, 0.54, 0.72], 0.45);
    skyHorizon = lerp3(skyHorizon, [0.84, 0.91, 0.98], 0.55);
    fogColor = lerp3(fogColor, [0.80, 0.88, 0.96], 0.6);
    sunIntensity *= 0.84;
  }

  let phaseLabel: DayNightPhaseLabel = 'Dia';
  if (timeOfDay < 0.18 || timeOfDay >= 0.88) phaseLabel = 'Noite Aurora';
  else if (timeOfDay < 0.32) phaseLabel = 'Amanhecer';
  else if (timeOfDay >= 0.68) phaseLabel = 'Pôr do Sol';

  return {
    timeOfDay,
    phaseLabel,
    sunDir: [rawX / len, rawY / len, rawZ / len],
    sunElevation: sinEl,
    skyTop,
    skyMid,
    skyHorizon,
    fogColor,
    sunColor,
    sunIntensity,
    hemiSky: lerp3(k0.hemiSky, k1.hemiSky, f),
    hemiGround: lerp3(k0.hemiGround, k1.hemiGround, f),
    hemiIntensity: lerp(k0.hemiIntensity, k1.hemiIntensity, f),
    rimColor: lerp3(k0.rimColor, k1.rimColor, f),
    rimIntensity: lerp(k0.rimIntensity, k1.rimIntensity, f),
    cloudTint,
    starAlpha: weather === 'storm' || weather === 'rain' ? lerp(k0.starAlpha, k1.starAlpha, f) * 0.25 : lerp(k0.starAlpha, k1.starAlpha, f),
    auroraAlpha: lerp(k0.auroraAlpha, k1.auroraAlpha, f),
    nightLightFactor: lerp(k0.nightLightFactor, k1.nightLightFactor, f),
    exposure: lerp(k0.exposure, k1.exposure, f),
  };
}

/**
 * Pure BFS structural support check for Fortnite-style building physics!
 * Returns IDs of all PlacedBuilds that are no longer anchored (directly or via neighbors)
 * to terrain/floor ground within `groundTolerance` meters.
 */
export function findUnsupportedBuilds(
  builds: ReadonlyArray<PlacedBuild & { wx?: number; wy?: number; wz?: number }>,
  getGroundY: (x: number, z: number) => number,
  groundTolerance = 1.65,
): string[] {
  if (builds.length === 0) return [];
  const supported = new Set<string>();
  const queue: PlacedBuild[] = [];

  for (const b of builds) {
    const wx = b.wx ?? b.gx * BUILD_GRID_SIZE;
    const wy = b.wy ?? b.gy * BUILD_HEIGHT_SIZE;
    const wz = b.wz ?? b.gz * BUILD_GRID_SIZE;
    const gy = getGroundY(wx, wz);
    if (wy <= gy + groundTolerance) {
      supported.add(b.id);
      queue.push(b);
    }
  }

  // Two build grid cells connect if they are adjacent in Manhattan/Chebyshev grid coordinates
  const cellDistSq = (a: PlacedBuild, b: PlacedBuild): boolean => {
    const dx = Math.abs(a.gx - b.gx);
    const dy = Math.abs(a.gy - b.gy);
    const dz = Math.abs(a.gz - b.gz);
    if (dx + dy + dz === 0) return true; // same cell (e.g., wall + floor + ramp)
    if (dy === 0 && dx + dz <= 1) return true; // horizontal edge neighbor
    if (dy === 1 && dx <= 1 && dz <= 1 && dx + dz <= 1) return true; // vertical/ramp step
    return false;
  };

  let head = 0;
  while (head < queue.length) {
    const cur = queue[head++];
    for (const candidate of builds) {
      if (supported.has(candidate.id)) continue;
      if (cellDistSq(cur, candidate)) {
        supported.add(candidate.id);
        queue.push(candidate);
      }
    }
  }

  const collapsed: string[] = [];
  for (const b of builds) {
    if (!supported.has(b.id)) collapsed.push(b.id);
  }
  return collapsed;
}

/**
 * Computes stereo pan (-1 left .. +1 right) and distance attenuation (0..1)
 * given listener position/yaw (Three.js: forward is (-sin(yaw), -cos(yaw)), right is (cos(yaw), -sin(yaw))).
 */
export function computeStereoPanAndAtten(
  listenerX: number,
  listenerZ: number,
  listenerYaw: number,
  sourceX: number,
  sourceZ: number,
  maxDist = 110,
): { pan: number; atten: number } {
  const dx = sourceX - listenerX;
  const dz = sourceZ - listenerZ;
  const dist = Math.hypot(dx, dz);
  if (dist < 0.5) return { pan: 0, atten: 1 };
  if (dist >= maxDist) return { pan: 0, atten: 0 };

  const rx = Math.cos(listenerYaw);
  const rz = -Math.sin(listenerYaw);
  const rawPan = (dx * rx + dz * rz) / dist;
  const pan = Math.max(-0.92, Math.min(0.92, rawPan));

  // Smooth inverse-distance style falloff
  const norm = dist / maxDist;
  const atten = Math.max(0.04, (1 - norm) * (1 - norm * 0.45));
  return { pan, atten };
}

export type FootstepSurface = 'grass' | 'sand' | 'stone' | 'metal' | 'snow' | 'water' | 'wood';

export function resolveFootstepSurface(
  biome: string,
  playerY: number,
  waterLevel: number,
  standingBuildMat?: BuildMaterialType | null,
): FootstepSurface {
  if (standingBuildMat) return standingBuildMat;
  if (playerY <= waterLevel + 0.35) return 'water';
  if (biome === 'snow') return 'snow';
  if (biome === 'beach') return 'sand';
  if (biome === 'rock' || biome === 'road' || biome === 'runway' || biome === 'concrete') return 'stone';
  if (biome === 'river' || biome === 'ocean') return 'water';
  return 'grass';
}

export const LOADING_TIPS_PT: string[] = [
  'Dica: Destrói a base das torres inimigas para derrubar toda a estrutura com física de colapso!',
  'Dica: Usa a roda do rato ou Definições para ajustar a distância da câmara em terceira pessoa.',
  'Dica: Prime [C] enquanto corres para fazer um deslize tático ladeira abaixo com impulso extra.',
  'Dica: Cada Victory Royale verificada no servidor atribui exatamente +5 FORT COINS (FC).',
  'Dica: No modo espectador, prime [F] para ativar a Câmara Livre e explorar a batalha.',
  'Dica: O ciclo dinâmico de dia e noite acende automaticamente luzes de edifícios e veículos.',
  'Dica: Em Definições → Gráficos escolhe entre Performance, Balanced, Quality ou Ultra.',
  'Dica: Visita uma Bancada de Melhoria [E] com materiais para evoluir a raridade da tua arma.',
  'Dica: O som direcional ajuda a localizar disparos e passos conforme o tipo de terreno.',
  'Dica: Apanha o Cartão de Acesso para abrir o Cofre Secreto de loot Épico e Mítico!',
];
