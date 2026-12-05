import * as THREE from 'three';
import { ISLAND_RADIUS, WATER_LEVEL } from './catalog';
import { createRebootVanMesh } from './models';
import {
  attachWindSway,
  createOceanShaderMaterial,
  type OceanShaderRig,
  type WindUniforms,
} from './shaders';
import { getBiomeAt, getBiomeColorRgb, groundHeightAt, LOBBY_PLATFORM_POS } from './terrain';
import type { TexturePack } from './textures';
import type { BuildMaterialType, SeasonBiomeTheme } from './types';

export type StaticBoxCollider = {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  isRoofOrFloor?: boolean;
};

export type HarvestNode = {
  id: string;
  x: number;
  y: number;
  z: number;
  radius: number;
  height: number;
  material: BuildMaterialType;
  hp: number;
  maxHp: number;
  yieldPerHit: number;
  instanceMesh?: THREE.InstancedMesh;
  instanceMeshSecondary?: THREE.InstancedMesh;
  instanceIndex?: number;
  alive: boolean;
};

export type IslandBuildResult = {
  group: THREE.Group;
  oceanMesh: THREE.Mesh;
  oceanRig: OceanShaderRig;
  windUniforms: WindUniforms;
  terrainMat: THREE.MeshStandardMaterial;
  glassMat: THREE.MeshStandardMaterial;
  padRingMat: THREE.MeshStandardMaterial;
  beaconLightMat: THREE.MeshBasicMaterial;
  clouds: THREE.Group[];
  colliders: StaticBoxCollider[];
  raycastMeshes: THREE.Object3D[];
  harvestNodes: HarvestNode[];
  chestSpots: Array<{ x: number; y: number; z: number; highTier?: boolean }>;
  lootSpots: Array<{ x: number; y: number; z: number }>;
  rebootVans: Array<{ x: number; y: number; z: number }>;
  recolorSeason: (season: SeasonBiomeTheme) => void;
};

// Seeded PRNG for deterministic scenic island layout
function makeRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
}

/**
 * Lightweight zero-dependency geometry merger (converts to non-indexed pos+normal+uv)
 * so multi-tier trees, palms, grass tufts, and canopies render in a single InstancedMesh draw call.
 */
function mergeSimpleGeos(inputs: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const nonIdx = inputs.map((g) => (g.index ? g.toNonIndexed() : g.clone()));
  let totalVerts = 0;
  for (const g of nonIdx) {
    if (!g.attributes.normal) g.computeVertexNormals();
    totalVerts += g.attributes.position.count;
  }
  const posArr = new Float32Array(totalVerts * 3);
  const normArr = new Float32Array(totalVerts * 3);
  const uvArr = new Float32Array(totalVerts * 2);

  let vOffset = 0;
  for (const g of nonIdx) {
    const p = g.attributes.position;
    const n = g.attributes.normal;
    const u = g.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      const i3 = (vOffset + i) * 3;
      const i2 = (vOffset + i) * 2;
      posArr[i3] = p.getX(i);
      posArr[i3 + 1] = p.getY(i);
      posArr[i3 + 2] = p.getZ(i);
      normArr[i3] = n ? n.getX(i) : 0;
      normArr[i3 + 1] = n ? n.getY(i) : 1;
      normArr[i3 + 2] = n ? n.getZ(i) : 0;
      uvArr[i2] = u ? u.getX(i) : 0;
      uvArr[i2 + 1] = u ? u.getY(i) : 0;
    }
    vOffset += p.count;
    g.dispose();
  }
  for (const g of inputs) g.dispose();

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normArr, 3));
  merged.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
  return merged;
}

/** Builds a lush 3-tier jagged stylized pine crown geometry (replaces flat single cones!). */
function createMultiTierPineCrown(): THREE.BufferGeometry {
  const tiers: Array<{ r: number; h: number; y: number; rot: number; segs: number }> = [
    { r: 2.65, h: 2.65, y: 3.15, rot: 0.0, segs: 8 },
    { r: 2.12, h: 2.55, y: 4.75, rot: 0.42, segs: 8 },
    { r: 1.48, h: 2.35, y: 6.25, rot: 0.85, segs: 7 },
  ];
  const parts = tiers.map((t, ti) => {
    const g = new THREE.ConeGeometry(t.r, t.h, t.segs, 1);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i);
      // Slight fluted branch droop along bottom rim of each tier
      if (y < -t.h * 0.25) {
        const ang = Math.atan2(p.getZ(i), p.getX(i));
        const wave = 1.0 + Math.sin(ang * 4.0 + ti * 1.3) * 0.12;
        p.setX(i, p.getX(i) * wave);
        p.setZ(i, p.getZ(i) * wave);
        p.setY(i, y + Math.cos(ang * 4.0 + ti) * 0.18);
      }
    }
    g.rotateY(t.rot);
    g.translate(0, t.y, 0);
    g.computeVertexNormals();
    return g;
  });
  return mergeSimpleGeos(parts);
}

/** Builds a sculpted pine trunk with subtle flared roots. */
function createSculptedTrunk(): THREE.BufferGeometry {
  const main = new THREE.CylinderGeometry(0.24, 0.44, 3.6, 8);
  main.translate(0, 1.8, 0);
  const flare = new THREE.CylinderGeometry(0.42, 0.68, 0.72, 7);
  flare.translate(0, 0.36, 0);
  return mergeSimpleGeos([main, flare]);
}

/** Builds a stylized multi-lobe broadleaf oak canopy cluster. */
function createOakCanopy(): THREE.BufferGeometry {
  const blobs: Array<[number, number, number, number, number, number]> = [
    [0, 5.1, 0, 2.35, 1.85, 2.25],
    [-1.45, 4.45, 0.65, 1.55, 1.25, 1.5],
    [1.4, 4.55, -0.55, 1.6, 1.28, 1.48],
    [0.25, 4.5, 1.35, 1.45, 1.18, 1.4],
    [-0.35, 4.65, -1.28, 1.4, 1.18, 1.38],
    [0.1, 6.25, 0.1, 1.35, 1.1, 1.3],
  ];
  const parts = blobs.map(([x, y, z, sx, sy, sz], i) => {
    const g = new THREE.IcosahedronGeometry(1, 1);
    g.scale(sx, sy, sz);
    g.rotateY(i * 0.9);
    g.translate(x, y, z);
    return g;
  });
  return mergeSimpleGeos(parts);
}

/** Builds a stylized branching oak trunk. */
function createOakTrunk(): THREE.BufferGeometry {
  const stem = new THREE.CylinderGeometry(0.32, 0.56, 3.7, 7);
  stem.translate(0, 1.85, 0);
  const b1 = new THREE.CylinderGeometry(0.14, 0.24, 1.9, 5);
  b1.rotateZ(0.55);
  b1.translate(-0.65, 3.45, 0.2);
  const b2 = new THREE.CylinderGeometry(0.14, 0.22, 1.8, 5);
  b2.rotateZ(-0.52);
  b2.rotateY(0.6);
  b2.translate(0.62, 3.55, -0.2);
  return mergeSimpleGeos([stem, b1, b2]);
}

/** Builds an arched coastal palm trunk with segmented rings. */
function createCurvedPalmTrunk(): THREE.BufferGeometry {
  const segs: THREE.BufferGeometry[] = [];
  const count = 6;
  for (let i = 0; i < count; i++) {
    const t = i / count;
    const rBot = 0.36 - t * 0.16;
    const rTop = 0.32 - t * 0.15;
    const seg = new THREE.CylinderGeometry(rTop, rBot, 1.02, 7);
    const lean = t * t * 0.95;
    seg.rotateZ(-t * 0.28);
    seg.translate(lean, 0.5 + i * 0.9, 0);
    segs.push(seg);
  }
  return mergeSimpleGeos(segs);
}

/** Builds a fanning radial crown of 7 arched coastal palm fronds + coconuts. */
function createPalmFrondCrown(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const num = 7;
  for (let i = 0; i < num; i++) {
    const a = (i / num) * Math.PI * 2;
    const inner = new THREE.BoxGeometry(0.58, 0.09, 1.85);
    inner.rotateX(0.24);
    inner.translate(0, 0.16, 0.92);
    const outer = new THREE.ConeGeometry(0.34, 1.85, 4);
    outer.rotateX(Math.PI * 0.64);
    outer.scale(1.15, 0.36, 1.0);
    outer.translate(0, -0.14, 2.32);
    const frond = mergeSimpleGeos([inner, outer]);
    frond.rotateY(a);
    frond.translate(0.88, 5.45 + (i % 2) * 0.16, 0);
    parts.push(frond);
  }
  return mergeSimpleGeos(parts);
}

/** Builds a craggy, sharp-faceted cliff boulder geometry. */
function createCraggyRockGeo(): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(1.12, 1);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const n =
      Math.sin(x * 3.1 + z * 2.3) * 0.16 +
      Math.cos(y * 4.2 - x * 2.7) * 0.12;
    const scale = 1.0 + n;
    // Slightly flatten bottom so rocks sit firmly anchored in terrain
    const ny = y < -0.25 ? y * 0.55 : y * scale;
    p.setXYZ(i, x * scale, ny + 0.52, z * scale);
  }
  const flat = g.index ? g.toNonIndexed() : g.clone();
  g.dispose();
  flat.computeVertexNormals();
  return flat;
}

/** Builds a cross-blade swaying grass tuft cluster (3 angled blades). */
function createGrassTuftGeo(): THREE.BufferGeometry {
  const blades: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.25;
    const b = new THREE.ConeGeometry(0.18, 0.78 + (i % 2) * 0.22, 3);
    b.translate(0, 0.39, 0);
    b.rotateZ(0.18 * (i % 2 === 0 ? 1 : -1));
    b.rotateY(a);
    b.translate(Math.cos(a) * 0.18, 0, Math.sin(a) * 0.18);
    blades.push(b);
  }
  return mergeSimpleGeos(blades);
}

export function buildIslandWorld(textures: TexturePack, lowFoliage = false): IslandBuildResult {
  const group = new THREE.Group();
  const colliders: StaticBoxCollider[] = [];
  const raycastMeshes: THREE.Object3D[] = [];
  const harvestNodes: HarvestNode[] = [];
  const chestSpots: Array<{ x: number; y: number; z: number; highTier?: boolean }> = [];
  const lootSpots: Array<{ x: number; y: number; z: number }> = [];
  const rebootVans: Array<{ x: number; y: number; z: number }> = [];
  const rng = makeRng(20261205);

  const windUniforms: WindUniforms = {
    uTime: { value: 0 },
    uWindStrength: { value: 1.0 },
  };

  // --- 1. High-Detail Displaced Vertex-Colored PBR Terrain Mesh ---
  const terrainSize = 460;
  const segs = 148;
  const tGeo = new THREE.PlaneGeometry(terrainSize, terrainSize, segs, segs);
  tGeo.rotateX(-Math.PI / 2);
  const pos = tGeo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const vCol = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const h = groundHeightAt(x, z);
    pos.setY(i, h);
    const biome = getBiomeAt(x, z, h);
    const [r, g, b] = getBiomeColorRgb(biome, x, z, h);
    vCol.setRGB(r, g, b, THREE.SRGBColorSpace);
    colors[i * 3] = vCol.r;
    colors[i * 3 + 1] = vCol.g;
    colors[i * 3 + 2] = vCol.b;
  }
  tGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  tGeo.computeVertexNormals();

  const terrainMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.terrainDetailMap,
    vertexColors: true,
    bumpMap: textures.grassBump,
    bumpScale: 0.24,
    roughness: 0.88,
    metalness: 0.02,
  });
  const terrainMesh = new THREE.Mesh(tGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  group.add(terrainMesh);
  raycastMeshes.push(terrainMesh);

  // --- 2. Next-Gen Animated Ocean & River Water Surface (GLSL Gerstner + Fresnel + Foam) ---
  const oceanGeo = new THREE.PlaneGeometry(1500, 1500, 64, 64);
  oceanGeo.rotateX(-Math.PI / 2);
  const oceanRig = createOceanShaderMaterial();
  const oceanMesh = new THREE.Mesh(oceanGeo, oceanRig.material);
  oceanMesh.position.y = WATER_LEVEL;
  group.add(oceanMesh);

  // Subtle soft 3D foreground volumetric cloud clusters complementing the GLSL sky dome
  const clouds: THREE.Group[] = [];
  const cloudMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.96,
    metalness: 0,
    emissive: 0xe0f2fe,
    emissiveIntensity: 0.28,
    transparent: true,
    opacity: 0.72,
  });
  const puffGeo = new THREE.IcosahedronGeometry(1, 1);
  for (let i = 0; i < 14; i++) {
    const cg = new THREE.Group();
    const parts = 4 + (i % 3);
    for (let p = 0; p < parts; p++) {
      const m = new THREE.Mesh(puffGeo, cloudMat);
      const sx = 9 + rng() * 11;
      m.scale.set(sx, 2.4 + rng() * 2.2, 6.5 + rng() * 6.5);
      m.position.set((p - parts / 2) * 7.2, (p === Math.floor(parts / 2) ? 1.4 : 0) + rng() * 1.1, (rng() - 0.5) * 4.5);
      cg.add(m);
    }
    const ang = (i / 14) * Math.PI * 2;
    const rad = 145 + rng() * 195;
    cg.position.set(Math.cos(ang) * rad, 86 + rng() * 28, Math.sin(ang) * rad);
    group.add(cg);
    clouds.push(cg);
  }

  // --- Shared High-Res PBR Building Materials (with Bump Maps!) ---
  const concMat = new THREE.MeshStandardMaterial({
    map: textures.concreteMap,
    bumpMap: textures.concreteBump,
    bumpScale: 0.08,
    color: 0xe8edf2,
    roughness: 0.8,
    metalness: 0.04,
  });
  const warmWallMat = new THREE.MeshStandardMaterial({
    bumpMap: textures.concreteBump,
    bumpScale: 0.05,
    color: 0xedd6b2,
    roughness: 0.82,
  });
  const coralWallMat = new THREE.MeshStandardMaterial({
    bumpMap: textures.concreteBump,
    bumpScale: 0.05,
    color: 0xe38f68,
    roughness: 0.8,
  });
  const navyWallMat = new THREE.MeshStandardMaterial({
    map: textures.concreteMap,
    bumpMap: textures.concreteBump,
    bumpScale: 0.06,
    color: 0x3b5f87,
    roughness: 0.56,
    metalness: 0.24,
  });
  const slateRoofMat = new THREE.MeshStandardMaterial({
    color: 0x263548,
    roughness: 0.52,
    metalness: 0.38,
  });
  const terraRoofMat = new THREE.MeshStandardMaterial({
    bumpMap: textures.stoneBump,
    bumpScale: 0.09,
    color: 0xd05630,
    roughness: 0.72,
  });
  const woodMat = new THREE.MeshStandardMaterial({
    map: textures.woodMap,
    bumpMap: textures.woodBump,
    bumpScale: 0.12,
    color: 0xf7ecd9,
    roughness: 0.78,
  });
  const metalMat = new THREE.MeshStandardMaterial({
    map: textures.metalMap,
    bumpMap: textures.metalBump,
    bumpScale: 0.1,
    color: 0xe1e9f2,
    roughness: 0.34,
    metalness: 0.72,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x8be0ff,
    emissive: 0x0e4d72,
    emissiveIntensity: 0.28,
    roughness: 0.08,
    metalness: 0.82,
  });
  const yellowSteel = new THREE.MeshStandardMaterial({ color: 0xf5b800, roughness: 0.28, metalness: 0.62 });
  const redSteel = new THREE.MeshStandardMaterial({ color: 0xe0483a, roughness: 0.36, metalness: 0.52 });
  const tealSteel = new THREE.MeshStandardMaterial({ color: 0x0ea5a0, roughness: 0.34, metalness: 0.55 });
  const copperMat = new THREE.MeshStandardMaterial({ color: 0xc9703b, roughness: 0.24, metalness: 0.82 });
  const darkBunker = new THREE.MeshStandardMaterial({
    map: textures.stoneMap,
    bumpMap: textures.stoneBump,
    bumpScale: 0.1,
    color: 0x5c6673,
    roughness: 0.76,
    metalness: 0.28,
  });

  // Helper to place solid box with AABB collider
  const addSolidBox = (
    w: number,
    h: number,
    d: number,
    cx: number,
    by: number,
    cz: number,
    mat: THREE.Material,
    options: { castShadow?: boolean; isFloor?: boolean; collider?: boolean } = {},
  ): THREE.Mesh => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(cx, by + h / 2, cz);
    m.castShadow = options.castShadow !== false;
    m.receiveShadow = true;
    group.add(m);
    if (options.collider !== false) {
      colliders.push({
        minX: cx - w / 2,
        maxX: cx + w / 2,
        minY: by,
        maxY: by + h,
        minZ: cz - d / 2,
        maxZ: cz + d / 2,
        isRoofOrFloor: options.isFloor,
      });
      raycastMeshes.push(m);
    }
    return m;
  };

  const addExplorableHouse = (opts: {
    x: number;
    z: number;
    w: number;
    d: number;
    h: number;
    stories?: number;
    wallMat: THREE.Material;
    roofMat: THREE.Material;
    pitched?: boolean;
    doorSide?: 'south' | 'north' | 'east' | 'west';
    highTier?: boolean;
    addGlassBand?: boolean;
  }) => {
    const baseY = groundHeightAt(opts.x, opts.z);
    const stories = opts.stories ?? 1;
    const totalH = opts.h * stories;
    const t = 0.42;
    const doorW = 2.6;
    const doorH = 2.75;
    const doorSide = opts.doorSide ?? 'south';

    // Foundation slab
    addSolidBox(opts.w + 0.5, 0.85, opts.d + 0.5, opts.x, baseY - 0.65, opts.z, concMat, {
      castShadow: false,
      isFloor: true,
    });
    const floorTop = baseY + 0.2;

    const buildWallWithDoor = (isZWall: boolean, sideSign: 1 | -1, hasDoor: boolean) => {
      const span = isZWall ? opts.w : opts.d;
      const wallPos = sideSign * ((isZWall ? opts.d : opts.w) / 2 - t / 2);
      if (!hasDoor) {
        if (isZWall) addSolidBox(span, totalH, t, opts.x, floorTop, opts.z + wallPos, opts.wallMat);
        else addSolidBox(t, totalH, span, opts.x + wallPos, floorTop, opts.z, opts.wallMat);
      } else {
        const sideW = (span - doorW) / 2;
        if (sideW > 0.2) {
          const offset = doorW / 2 + sideW / 2;
          if (isZWall) {
            addSolidBox(sideW, totalH, t, opts.x - offset, floorTop, opts.z + wallPos, opts.wallMat);
            addSolidBox(sideW, totalH, t, opts.x + offset, floorTop, opts.z + wallPos, opts.wallMat);
          } else {
            addSolidBox(t, totalH, sideW, opts.x + wallPos, floorTop, opts.z - offset, opts.wallMat);
            addSolidBox(t, totalH, sideW, opts.x + wallPos, floorTop, opts.z + offset, opts.wallMat);
          }
        }
        const topH = totalH - doorH;
        if (topH > 0.1) {
          if (isZWall) addSolidBox(doorW, topH, t, opts.x, floorTop + doorH, opts.z + wallPos, opts.wallMat);
          else addSolidBox(t, topH, doorW, opts.x + wallPos, floorTop + doorH, opts.z, opts.wallMat);
        }
        // Sculpted doorway lintel + awning overhang
        if (isZWall) {
          addSolidBox(doorW + 0.55, 0.24, t + 0.55, opts.x, floorTop + doorH - 0.06, opts.z + wallPos + sideSign * 0.22, slateRoofMat, { collider: false });
          addSolidBox(0.22, doorH, t + 0.14, opts.x - doorW / 2 - 0.06, floorTop, opts.z + wallPos, slateRoofMat, { collider: false });
          addSolidBox(0.22, doorH, t + 0.14, opts.x + doorW / 2 + 0.06, floorTop, opts.z + wallPos, slateRoofMat, { collider: false });
        } else {
          addSolidBox(t + 0.55, 0.24, doorW + 0.55, opts.x + wallPos + sideSign * 0.22, floorTop + doorH - 0.06, opts.z, slateRoofMat, { collider: false });
          addSolidBox(t + 0.14, doorH, 0.22, opts.x + wallPos, floorTop, opts.z - doorW / 2 - 0.06, slateRoofMat, { collider: false });
          addSolidBox(t + 0.14, doorH, 0.22, opts.x + wallPos, floorTop, opts.z + doorW / 2 + 0.06, slateRoofMat, { collider: false });
        }
      }
    };

    buildWallWithDoor(true, 1, doorSide === 'south');
    buildWallWithDoor(true, -1, doorSide === 'north');
    buildWallWithDoor(false, 1, doorSide === 'east');
    buildWallWithDoor(false, -1, doorSide === 'west');

    // Architectural corner pilasters for rich next-gen silhouette depth
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        addSolidBox(0.42, totalH, 0.42, opts.x + sx * (opts.w / 2 + 0.02), floorTop, opts.z + sz * (opts.d / 2 + 0.02), slateRoofMat, {
          collider: false,
          castShadow: false,
        });
      }
    }

    // Window strips & cornice trim per story
    for (let s = 0; s < stories; s++) {
      const sy = floorTop + s * opts.h;
      if (s > 0) {
        addSolidBox(opts.w + 0.52, 0.26, opts.d + 0.52, opts.x, sy - 0.13, opts.z, slateRoofMat, { collider: false });
      }
      if (opts.addGlassBand) {
        const winH = opts.h * 0.44;
        const wy = sy + opts.h * 0.34;
        if (s > 0 || doorSide !== 'south') addSolidBox(opts.w * 0.72, winH, 0.12, opts.x, wy, opts.z + opts.d / 2 + 0.02, glassMat, { collider: false, castShadow: false });
        if (s > 0 || doorSide !== 'north') addSolidBox(opts.w * 0.72, winH, 0.12, opts.x, wy, opts.z - opts.d / 2 - 0.02, glassMat, { collider: false, castShadow: false });
        if (s > 0 || doorSide !== 'east') addSolidBox(0.12, winH, opts.d * 0.72, opts.x + opts.w / 2 + 0.02, wy, opts.z, glassMat, { collider: false, castShadow: false });
        if (s > 0 || doorSide !== 'west') addSolidBox(0.12, winH, opts.d * 0.72, opts.x - opts.w / 2 - 0.02, wy, opts.z, glassMat, { collider: false, castShadow: false });
      }
    }

    // Roof + parapet / pitched cap
    const roofY = floorTop + totalH;
    addSolidBox(opts.w + 0.85, 0.38, opts.d + 0.85, opts.x, roofY, opts.z, opts.roofMat, { isFloor: true });
    if (opts.pitched) {
      const ridgeH = Math.min(opts.w, opts.d) * 0.42;
      const pyramid = new THREE.Mesh(
        new THREE.ConeGeometry(Math.hypot(opts.w, opts.d) * 0.56, ridgeH, 4),
        opts.roofMat,
      );
      pyramid.rotation.y = Math.PI / 4;
      pyramid.position.set(opts.x, roofY + 0.36 + ridgeH / 2, opts.z);
      pyramid.castShadow = true;
      pyramid.receiveShadow = true;
      group.add(pyramid);
    } else {
      addSolidBox(opts.w + 0.7, 0.62, 0.34, opts.x, roofY + 0.38, opts.z - opts.d / 2 - 0.14, slateRoofMat, { collider: false });
      addSolidBox(opts.w + 0.7, 0.62, 0.34, opts.x, roofY + 0.38, opts.z + opts.d / 2 + 0.14, slateRoofMat, { collider: false });
      addSolidBox(1.9, 0.95, 1.5, opts.x + opts.w * 0.18, roofY + 0.38, opts.z - opts.d * 0.15, metalMat, { collider: false });
      if (stories >= 3) {
        // Rooftop luminous accent band for skyline readability
        addSolidBox(opts.w + 0.78, 0.16, opts.d + 0.78, opts.x, roofY + 0.95, opts.z, yellowSteel, { collider: false, castShadow: false });
      }
    }

    chestSpots.push({
      x: opts.x + (doorSide === 'east' ? -opts.w * 0.22 : opts.w * 0.22),
      y: floorTop,
      z: opts.z + (doorSide === 'south' ? -opts.d * 0.22 : opts.d * 0.22),
      highTier: opts.highTier,
    });
    lootSpots.push({ x: opts.x, y: floorTop, z: opts.z });
    if (!opts.pitched && stories >= 2) {
      chestSpots.push({ x: opts.x - opts.w * 0.2, y: roofY + 0.38, z: opts.z + opts.d * 0.18, highTier: true });
    }
  };

  // --- 4. BUILD ALL 12 ORIGINAL POIs (exact locations preserved!) ---

  // POI 1: Metrópole Aurora
  addExplorableHouse({ x: -13, z: -18, w: 10, d: 10, h: 4.0, stories: 4, wallMat: navyWallMat, roofMat: slateRoofMat, doorSide: 'south', addGlassBand: true, highTier: true });
  addExplorableHouse({ x: 13, z: -20, w: 11, d: 9, h: 4.0, stories: 3, wallMat: concMat, roofMat: slateRoofMat, doorSide: 'south', addGlassBand: true });
  addExplorableHouse({ x: -14, z: 4, w: 9, d: 8, h: 3.8, stories: 2, wallMat: warmWallMat, roofMat: slateRoofMat, doorSide: 'east', addGlassBand: true });
  addExplorableHouse({ x: 14, z: 3, w: 9, d: 9, h: 3.8, stories: 2, wallMat: coralWallMat, roofMat: slateRoofMat, doorSide: 'west', addGlassBand: true });
  const auroraY = groundHeightAt(0, -8);
  addSolidBox(5.8, 0.7, 5.8, 0, auroraY - 0.1, -8, concMat, { isFloor: true });
  const spire = new THREE.Mesh(new THREE.OctahedronGeometry(1.85, 0), yellowSteel);
  spire.position.set(0, auroraY + 6.0, -8);
  spire.castShadow = true;
  const spireRing = new THREE.Mesh(new THREE.TorusGeometry(2.5, 0.14, 10, 28), glassMat);
  spireRing.position.set(0, auroraY + 6.0, -8);
  spireRing.rotation.x = Math.PI * 0.38;
  const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 1.2, 4.3, 10), navyWallMat);
  pedestal.position.set(0, auroraY + 2.55, -8);
  group.add(pedestal, spire, spireRing);
  lootSpots.push({ x: 0, y: auroraY + 0.6, z: -5.2 });
  rebootVans.push({ x: 0, y: groundHeightAt(0, 10), z: 10 });

  // POI 2: Vila Brisa
  addExplorableHouse({ x: -74, z: 17, w: 8, d: 7, h: 3.6, wallMat: warmWallMat, roofMat: terraRoofMat, pitched: true, doorSide: 'south', addGlassBand: true });
  addExplorableHouse({ x: -57, z: 18, w: 7.5, d: 7, h: 3.6, wallMat: coralWallMat, roofMat: terraRoofMat, pitched: true, doorSide: 'west', addGlassBand: true });
  addExplorableHouse({ x: -72, z: 32, w: 8, d: 6.5, h: 3.6, wallMat: warmWallMat, roofMat: terraRoofMat, pitched: true, doorSide: 'north' });
  addExplorableHouse({ x: -57, z: 33, w: 7, d: 7, h: 3.6, wallMat: warmWallMat, roofMat: terraRoofMat, pitched: true, doorSide: 'north' });
  const vilaY = groundHeightAt(-65, 25);
  const fountainRim = new THREE.Mesh(new THREE.CylinderGeometry(2.9, 3.3, 0.85, 16), concMat);
  fountainRim.position.set(-65, vilaY + 0.42, 25);
  const fountainWater = new THREE.Mesh(
    new THREE.CylinderGeometry(2.35, 2.35, 0.88, 16),
    new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.08, metalness: 0.45 }),
  );
  fountainWater.position.set(-65, vilaY + 0.44, 25);
  const fountainSpout = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.42, 1.5, 10), concMat);
  fountainSpout.position.set(-65, vilaY + 1.1, 25);
  group.add(fountainRim, fountainWater, fountainSpout);
  rebootVans.push({ x: -65, y: groundHeightAt(-65, 8), z: 8 });

  // POI 3: Bosque Esmeralda
  addExplorableHouse({ x: -62, z: -54, w: 9, d: 7.5, h: 3.5, wallMat: woodMat, roofMat: slateRoofMat, pitched: true, doorSide: 'south' });
  const wtY = groundHeightAt(-48, -62);
  for (const [lx, lz] of [[-1.5, -1.5], [1.5, -1.5], [-1.5, 1.5], [1.5, 1.5]]) {
    addSolidBox(0.45, 9.5, 0.45, -48 + lx, wtY, -62 + lz, woodMat);
  }
  addSolidBox(4.6, 0.42, 4.6, -48, wtY + 9.4, -62, woodMat, { isFloor: true });
  const wtRoof = new THREE.Mesh(new THREE.ConeGeometry(3.8, 2.3, 4), terraRoofMat);
  wtRoof.rotation.y = Math.PI / 4;
  wtRoof.position.set(-48, wtY + 13.0, -62);
  wtRoof.castShadow = true;
  group.add(wtRoof);
  chestSpots.push({ x: -48, y: wtY + 9.8, z: -62, highTier: true });

  // POI 4: Pico Alvorada (Iconic Snow Peak + Radar Observatory Landmark!)
  const peakY = groundHeightAt(4, -102);
  addExplorableHouse({ x: 4, z: -102, w: 8.5, d: 8.5, h: 3.8, wallMat: darkBunker, roofMat: yellowSteel, doorSide: 'south', highTier: true });
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 1.35, 16.5, 12), metalMat);
  mast.position.set(4, peakY + 12.2, -102);
  const mastCollar = new THREE.Mesh(new THREE.TorusGeometry(2.1, 0.24, 8, 24), yellowSteel);
  mastCollar.rotation.x = Math.PI / 2;
  mastCollar.position.set(4, peakY + 15.8, -102);
  const dish = new THREE.Mesh(
    new THREE.SphereGeometry(3.35, 20, 14),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.25, metalness: 0.25 }),
  );
  dish.position.set(4, peakY + 20.8, -102);
  const beaconLightMat = new THREE.MeshBasicMaterial({ color: 0xf5b800 });
  const beaconTip = new THREE.Mesh(new THREE.SphereGeometry(0.78, 12, 10), beaconLightMat);
  beaconTip.position.set(4, peakY + 24.9, -102);
  group.add(mast, mastCollar, dish, beaconTip);

  // POI 5: Praia Dourada
  addExplorableHouse({ x: -58, z: 103, w: 8, d: 6.5, h: 3.3, wallMat: woodMat, roofMat: tealSteel, pitched: true, doorSide: 'south' });
  const beachY = groundHeightAt(-52, 114);
  addSolidBox(22, 0.35, 4.2, -52, Math.max(WATER_LEVEL + 0.45, beachY + 0.1), 114, woodMat, { isFloor: true });
  const umbrellaColors = [0xf59e0b, 0x0ea5e9, 0xef4444, 0x10b981];
  for (let i = 0; i < 4; i++) {
    const ux = -64 + i * 8;
    const uz = 121 + (i % 2) * 3;
    const uy = groundHeightAt(ux, uz);
    if (uy > WATER_LEVEL + 0.1) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.8, 8), concMat);
      pole.position.set(ux, uy + 1.4, uz);
      const top = new THREE.Mesh(
        new THREE.ConeGeometry(2.15, 0.85, 10),
        new THREE.MeshStandardMaterial({ color: umbrellaColors[i], roughness: 0.58 }),
      );
      top.position.set(ux, uy + 2.8, uz);
      top.castShadow = true;
      group.add(pole, top);
      lootSpots.push({ x: ux + 1.2, y: uy, z: uz });
    }
  }

  // POI 6: Porto Atlântico
  const portY = groundHeightAt(68, 102);
  addSolidBox(18, 0.7, 22, 68, portY - 0.1, 108, concMat, { isFloor: true });
  const containerMats = [redSteel, tealSteel, yellowSteel, navyWallMat];
  const containerDefs: Array<[number, number, number, number]> = [
    [60, 96, 0, 0], [60, 104, 0, 1], [60, 104, 2.7, 2],
    [76, 98, 0, 3], [76, 108, 0, 0], [68, 115, 0, 1],
  ];
  for (const [cx, cz, dy, mi] of containerDefs) {
    addSolidBox(3.1, 2.7, 6.8, cx, portY + 0.6 + dy, cz, containerMats[mi]);
  }
  chestSpots.push({ x: 60, y: portY + 0.6 + 5.4, z: 104, highTier: true });
  lootSpots.push({ x: 68, y: portY + 0.6, z: 104 });
  addSolidBox(1.4, 17, 1.4, 76, portY + 0.6, 114, yellowSteel);
  addSolidBox(16, 1.3, 1.5, 70, portY + 16.5, 114, yellowSteel, { collider: false });
  addSolidBox(1.2, 6, 1.2, 63, portY + 11, 114, slateRoofMat, { collider: false });

  // POI 7: Aeródromo Zéfiro
  const airY = groundHeightAt(-112, -6);
  const runway = new THREE.Mesh(
    new THREE.PlaneGeometry(18, 72),
    new THREE.MeshStandardMaterial({ map: textures.runwayMap, color: 0xffffff, roughness: 0.82 }),
  );
  runway.rotation.x = -Math.PI / 2;
  runway.position.set(-112, airY + 0.08, -6);
  runway.receiveShadow = true;
  group.add(runway);
  addSolidBox(0.6, 6.8, 16, -98, airY, -12, metalMat);
  addSolidBox(0.6, 6.8, 16, -84, airY, -12, metalMat);
  addSolidBox(14.6, 0.6, 16, -91, airY + 6.8, -12, slateRoofMat, { isFloor: true });
  chestSpots.push({ x: -91, y: airY, z: -15, highTier: true });
  lootSpots.push({ x: -91, y: airY, z: -8 });
  addExplorableHouse({ x: -92, z: 10, w: 6.5, d: 6.5, h: 4.0, stories: 3, wallMat: concMat, roofMat: redSteel, doorSide: 'west', addGlassBand: true });
  const plane = new THREE.Group();
  const pFuselage = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 0.62, 8.6, 14), redSteel);
  pFuselage.rotation.x = Math.PI / 2;
  pFuselage.position.y = 1.65;
  const pNose = new THREE.Mesh(new THREE.ConeGeometry(0.92, 1.6, 12), yellowSteel);
  pNose.rotation.x = -Math.PI / 2;
  pNose.position.set(0, 1.65, -5.0);
  const pProp = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.16, 0.08), slateRoofMat);
  pProp.position.set(0, 1.65, -5.85);
  const pWing = new THREE.Mesh(new THREE.BoxGeometry(10.8, 0.24, 2.0), warmWallMat);
  pWing.position.set(0, 1.85, -0.4);
  const pTail = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.1, 1.6), yellowSteel);
  pTail.position.set(0, 2.65, 3.6);
  const pCockpit = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.82, 2.1), glassMat);
  pCockpit.position.set(0, 2.38, -1.0);
  plane.add(pFuselage, pNose, pProp, pWing, pTail, pCockpit);
  plane.position.set(-112, airY + 0.1, -22);
  group.add(plane);
  lootSpots.push({ x: -107, y: airY, z: -22 });

  // POI 8: Refinaria Cobre
  const refY = groundHeightAt(96, -24);
  addExplorableHouse({ x: 96, z: -18, w: 12, d: 9, h: 4.4, wallMat: metalMat, roofMat: slateRoofMat, doorSide: 'west' });
  for (let i = 0; i < 3; i++) {
    const sx = 88 + i * 7.5;
    const silo = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.6, 9.5, 18), copperMat);
    silo.position.set(sx, refY + 4.75, -33);
    silo.castShadow = true;
    const cap = new THREE.Mesh(new THREE.SphereGeometry(2.6, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), slateRoofMat);
    cap.position.set(sx, refY + 9.5, -33);
    group.add(silo, cap);
    colliders.push({ minX: sx - 2.6, maxX: sx + 2.6, minY: refY, maxY: refY + 10, minZ: -35.6, maxZ: -30.4 });
  }
  for (const sx of [106, 111]) {
    const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.45, 20, 12), darkBunker);
    stack.position.set(sx, refY + 10, -28);
    stack.castShadow = true;
    const band = new THREE.Mesh(new THREE.CylinderGeometry(1.08, 1.14, 2.2, 12), redSteel);
    band.position.set(sx, refY + 17.5, -28);
    group.add(stack, band);
  }
  rebootVans.push({ x: 84, y: groundHeightAt(84, -18), z: -18 });

  // POI 9: Docas de Carga
  addExplorableHouse({ x: 70, z: 34, w: 12, d: 8.5, h: 4.6, wallMat: redSteel, roofMat: slateRoofMat, pitched: true, doorSide: 'south' });
  addExplorableHouse({ x: 86, z: 34, w: 12, d: 8.5, h: 4.6, wallMat: tealSteel, roofMat: slateRoofMat, pitched: true, doorSide: 'south' });
  addExplorableHouse({ x: 78, z: 50, w: 14, d: 9, h: 4.6, wallMat: navyWallMat, roofMat: slateRoofMat, pitched: true, doorSide: 'north', highTier: true });

  // POI 10: Abrigo Ômega
  const bnkY = groundHeightAt(56, -86);
  addExplorableHouse({ x: 56, z: -86, w: 12, d: 10, h: 4.0, wallMat: darkBunker, roofMat: darkBunker, doorSide: 'south', highTier: true });
  addSolidBox(5.2, 0.8, 1.8, 56, bnkY + 3.0, -80.4, yellowSteel, { collider: false });
  chestSpots.push({ x: 52.5, y: bnkY + 0.18, z: -89, highTier: true });

  // POI 11: Lab Nébula
  const labY = groundHeightAt(112, -74);
  addExplorableHouse({ x: 112, z: -68, w: 11, d: 8, h: 4.0, wallMat: concMat, roofMat: tealSteel, doorSide: 'south', addGlassBand: true, highTier: true });
  const domeBase = new THREE.Mesh(new THREE.CylinderGeometry(6.8, 7.2, 1.2, 24), concMat);
  domeBase.position.set(112, labY + 0.6, -82);
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(6.6, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshStandardMaterial({
      color: 0x2dd4bf,
      emissive: 0x0f766e,
      emissiveIntensity: 0.35,
      roughness: 0.1,
      metalness: 0.72,
      transparent: true,
      opacity: 0.72,
    }),
  );
  dome.position.set(112, labY + 1.1, -82);
  group.add(domeBase, dome);
  chestSpots.push({ x: 112, y: labY + 1.2, z: -82, highTier: true });

  // POI 12: Lagoa Cristal
  addSolidBox(4.8, 0.45, 22, 12, WATER_LEVEL + 1.2, 66, woodMat, { isFloor: true });
  for (let bz = 56; bz <= 76; bz += 5) {
    addSolidBox(0.32, 1.25, 0.32, 9.8, WATER_LEVEL + 1.6, bz, woodMat, { collider: false });
    addSolidBox(0.32, 1.25, 0.32, 14.2, WATER_LEVEL + 1.6, bz, woodMat, { collider: false });
  }
  chestSpots.push({ x: 12, y: WATER_LEVEL + 1.65, z: 66 });

  // Starter loot overlook right beside INSTANT_SPAWN_POS (-16, 32)
  const spChestY = groundHeightAt(-11, 22);
  chestSpots.push({ x: -11, y: spChestY, z: 22 });
  lootSpots.push({ x: -14, y: groundHeightAt(-14, 26), z: 26 });

  for (const rv of rebootVans) {
    const vanMesh = createRebootVanMesh();
    vanMesh.position.set(rv.x, rv.y, rv.z);
    group.add(vanMesh);
    colliders.push({
      minX: rv.x - 1.25,
      maxX: rv.x + 1.25,
      minY: rv.y,
      maxY: rv.y + 2.2,
      minZ: rv.z - 2.4,
      maxZ: rv.z + 2.4,
    });
  }

  // --- 5. AAA Beveled Lobby Hero Command Stage ---
  const lpy = groundHeightAt(LOBBY_PLATFORM_POS.x, LOBBY_PLATFORM_POS.z);
  const lx = LOBBY_PLATFORM_POS.x;
  const lz = LOBBY_PLATFORM_POS.z;

  const padBase = new THREE.Mesh(
    new THREE.CylinderGeometry(4.65, 5.65, 0.58, 36),
    new THREE.MeshStandardMaterial({ color: 0x162234, roughness: 0.44, metalness: 0.68 }),
  );
  padBase.position.set(lx, lpy + 0.24, lz);
  padBase.receiveShadow = true;

  const padDeck = new THREE.Mesh(
    new THREE.CylinderGeometry(3.65, 3.9, 0.16, 36),
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.pedestalMap,
      roughness: 0.28,
      metalness: 0.64,
    }),
  );
  padDeck.position.set(lx, lpy + 0.57, lz);
  padDeck.receiveShadow = true;

  const padRingMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0ea5e9,
    emissiveIntensity: 1.15,
    roughness: 0.16,
    metalness: 0.35,
  });
  const padOuterRing = new THREE.Mesh(new THREE.TorusGeometry(3.72, 0.065, 10, 48), padRingMat);
  padOuterRing.rotation.x = Math.PI / 2;
  padOuterRing.position.set(lx, lpy + 0.63, lz);

  const padGoldRing = new THREE.Mesh(
    new THREE.TorusGeometry(1.75, 0.032, 8, 40),
    new THREE.MeshStandardMaterial({
      color: 0xf5b800,
      emissive: 0xd97706,
      emissiveIntensity: 0.65,
      roughness: 0.2,
      metalness: 0.78,
    }),
  );
  padGoldRing.rotation.x = Math.PI / 2;
  padGoldRing.position.set(lx, lpy + 0.655, lz);

  // Subtle rim emitter pylons around outer stage edge (keeps hero 100% clear)
  const pylonMat = new THREE.MeshStandardMaterial({ color: 0x0f1a2b, roughness: 0.35, metalness: 0.72 });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
    const py = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.26, 0.22), pylonMat);
    py.position.set(lx + Math.cos(a) * 3.95, lpy + 0.64, lz + Math.sin(a) * 3.95);
    py.rotation.y = -a + Math.PI / 2;
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.06, 0.08), padRingMat);
    strip.position.set(0, 0.09, -0.09);
    py.add(strip);
    group.add(py);
  }

  // Far-left subtle tactical vignette prop beside stage (supply crate + mini beacon)
  const propCrate = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.68, 0.65), metalMat);
  propCrate.position.set(lx - 3.35, lpy + 0.34, lz - 1.55);
  propCrate.rotation.y = 0.42;
  propCrate.castShadow = true;
  const propLid = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.12, 0.7), yellowSteel);
  propLid.position.set(0, 0.34, 0);
  propCrate.add(propLid);

  group.add(padBase, padDeck, padOuterRing, padGoldRing, propCrate);

  // --- 6. Lush Next-Gen Instanced Foliage with GPU Wind Sway! ---
  const isNearBuildingOrClear = (x: number, z: number, minPad = 2.5): boolean => {
    if (Math.hypot(x - lx, z - lz) < 11.5) return true;
    if (Math.hypot(x + 16, z - 32) < 9) return true;
    if (Math.hypot(x + 11, z - 22) < 5) return true;
    if (x > -24 && x < 2 && z > 90 && z < 130) return true;
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      if (x > c.minX - minPad && x < c.maxX + minPad && z > c.minZ - minPad && z < c.maxZ + minPad) {
        return true;
      }
    }
    return false;
  };

  // 6a. Multi-Tier Stylized Pine Trees (replaces single flat cones!)
  const targetPines = lowFoliage ? 95 : 165;
  const pinePositions: Array<{ x: number; y: number; z: number; scale: number; rot: number; tint: number }> = [];
  for (let attempts = 0; attempts < 1400 && pinePositions.length < targetPines; attempts++) {
    const ang = rng() * Math.PI * 2;
    const rad = Math.sqrt(rng()) * (ISLAND_RADIUS - 14);
    const x = Math.cos(ang) * rad;
    const z = Math.sin(ang) * rad;
    const h = groundHeightAt(x, z);
    const biome = getBiomeAt(x, z, h);
    if (biome !== 'grass' && biome !== 'forest') continue;
    if (biome === 'grass' && rng() > 0.36) continue;
    if (isNearBuildingOrClear(x, z, 3.6)) continue;
    pinePositions.push({
      x,
      y: h,
      z,
      scale: 0.85 + rng() * 0.52,
      rot: rng() * Math.PI * 2,
      tint: rng(),
    });
  }

  const trunkGeo = createSculptedTrunk();
  const trunkMat = new THREE.MeshStandardMaterial({
    map: textures.barkMap,
    color: 0xffffff,
    roughness: 0.92,
  });
  const pineTrunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, pinePositions.length);
  pineTrunkInst.castShadow = true;
  pineTrunkInst.receiveShadow = true;

  const crownGeo = createMultiTierPineCrown();
  const crownMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.74,
    metalness: 0.02,
    flatShading: true,
  });
  attachWindSway(crownMat, windUniforms, 0.24, 1.9, 'pine');
  const pineCrownInst = new THREE.InstancedMesh(crownGeo, crownMat, pinePositions.length);
  pineCrownInst.castShadow = true;
  pineCrownInst.receiveShadow = true;

  const dummy = new THREE.Object3D();
  const colorTmp = new THREE.Color();
  pinePositions.forEach((p, idx) => {
    dummy.position.set(p.x, p.y - 0.18, p.z);
    dummy.rotation.set(0, p.rot, 0);
    dummy.scale.setScalar(p.scale);
    dummy.updateMatrix();
    pineTrunkInst.setMatrixAt(idx, dummy.matrix);
    pineCrownInst.setMatrixAt(idx, dummy.matrix);
    colorTmp.setHSL(0.35 + (p.tint - 0.5) * 0.05, 0.52 + p.tint * 0.16, 0.27 + p.tint * 0.12, THREE.SRGBColorSpace);
    pineCrownInst.setColorAt(idx, colorTmp);

    harvestNodes.push({
      id: `pine_${idx}`,
      x: p.x,
      y: p.y,
      z: p.z,
      radius: 0.9 * p.scale,
      height: 6.5 * p.scale,
      material: 'wood',
      hp: 100,
      maxHp: 100,
      yieldPerHit: 18,
      instanceMesh: pineTrunkInst,
      instanceMeshSecondary: pineCrownInst,
      instanceIndex: idx,
      alive: true,
    });
  });
  pineTrunkInst.instanceMatrix.needsUpdate = true;
  pineCrownInst.instanceMatrix.needsUpdate = true;
  if (pineCrownInst.instanceColor) pineCrownInst.instanceColor.needsUpdate = true;
  pineTrunkInst.computeBoundingSphere();
  pineCrownInst.computeBoundingSphere();
  group.add(pineTrunkInst, pineCrownInst);

  // 6b. Lush Broadleaf Aurora Oak Trees (adds rich organic silhouette contrast!)
  const targetOaks = lowFoliage ? 34 : 58;
  const oakPositions: Array<{ x: number; y: number; z: number; scale: number; rot: number; tint: number }> = [];
  for (let attempts = 0; attempts < 700 && oakPositions.length < targetOaks; attempts++) {
    const ang = rng() * Math.PI * 2;
    const rad = Math.sqrt(rng()) * (ISLAND_RADIUS - 18);
    const x = Math.cos(ang) * rad;
    const z = Math.sin(ang) * rad;
    const h = groundHeightAt(x, z);
    const biome = getBiomeAt(x, z, h);
    if (biome !== 'grass' && biome !== 'forest') continue;
    if (isNearBuildingOrClear(x, z, 4.2)) continue;
    oakPositions.push({
      x,
      y: h,
      z,
      scale: 0.8 + rng() * 0.45,
      rot: rng() * Math.PI * 2,
      tint: rng(),
    });
  }
  const oakTrunkInst = new THREE.InstancedMesh(createOakTrunk(), trunkMat, oakPositions.length);
  oakTrunkInst.castShadow = true;
  oakTrunkInst.receiveShadow = true;
  const oakCanopyMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.72,
    metalness: 0.02,
    flatShading: true,
  });
  attachWindSway(oakCanopyMat, windUniforms, 0.20, 2.8, 'oak');
  const oakCanopyInst = new THREE.InstancedMesh(createOakCanopy(), oakCanopyMat, oakPositions.length);
  oakCanopyInst.castShadow = true;
  oakCanopyInst.receiveShadow = true;

  oakPositions.forEach((p, idx) => {
    dummy.position.set(p.x, p.y - 0.16, p.z);
    dummy.rotation.set(0, p.rot, 0);
    dummy.scale.setScalar(p.scale);
    dummy.updateMatrix();
    oakTrunkInst.setMatrixAt(idx, dummy.matrix);
    oakCanopyInst.setMatrixAt(idx, dummy.matrix);
    // Warm sunlit chartreuse-emerald variation (with occasional golden blossom tree!)
    const hue = p.tint > 0.86 ? 0.11 : 0.27 + (p.tint - 0.4) * 0.07;
    const sat = p.tint > 0.86 ? 0.76 : 0.56 + p.tint * 0.12;
    const lit = p.tint > 0.86 ? 0.52 : 0.36 + p.tint * 0.11;
    colorTmp.setHSL(hue, sat, lit, THREE.SRGBColorSpace);
    oakCanopyInst.setColorAt(idx, colorTmp);

    harvestNodes.push({
      id: `oak_${idx}`,
      x: p.x,
      y: p.y,
      z: p.z,
      radius: 0.95 * p.scale,
      height: 5.8 * p.scale,
      material: 'wood',
      hp: 120,
      maxHp: 120,
      yieldPerHit: 22,
      instanceMesh: oakTrunkInst,
      instanceMeshSecondary: oakCanopyInst,
      instanceIndex: idx,
      alive: true,
    });
  });
  oakTrunkInst.instanceMatrix.needsUpdate = true;
  oakCanopyInst.instanceMatrix.needsUpdate = true;
  if (oakCanopyInst.instanceColor) oakCanopyInst.instanceColor.needsUpdate = true;
  oakTrunkInst.computeBoundingSphere();
  oakCanopyInst.computeBoundingSphere();
  group.add(oakTrunkInst, oakCanopyInst);

  // 6c. Arched Coastal Palm Trees with Fanning Fronds
  const palmPositions: Array<{ x: number; y: number; z: number; scale: number; rot: number; tint: number }> = [];
  for (let attempts = 0; attempts < 550 && palmPositions.length < 42; attempts++) {
    const ang = rng() * Math.PI * 2;
    const rad = ISLAND_RADIUS * (0.64 + rng() * 0.34);
    const x = Math.cos(ang) * rad;
    const z = Math.sin(ang) * rad;
    const h = groundHeightAt(x, z);
    if (getBiomeAt(x, z, h) !== 'beach' || h < 0.55) continue;
    if (isNearBuildingOrClear(x, z, 3.0)) continue;
    palmPositions.push({ x, y: h, z, scale: 0.88 + rng() * 0.4, rot: rng() * Math.PI * 2, tint: rng() });
  }
  const palmTrunkMat = new THREE.MeshStandardMaterial({ map: textures.barkMap, color: 0xc9a87c, roughness: 0.88 });
  const palmCrownMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.66, flatShading: true });
  attachWindSway(palmCrownMat, windUniforms, 0.32, 3.8, 'palm');
  const palmTrunkInst = new THREE.InstancedMesh(createCurvedPalmTrunk(), palmTrunkMat, palmPositions.length);
  const palmCrownInst = new THREE.InstancedMesh(createPalmFrondCrown(), palmCrownMat, palmPositions.length);
  palmTrunkInst.castShadow = true;
  palmCrownInst.castShadow = true;
  palmPositions.forEach((p, idx) => {
    dummy.position.set(p.x, p.y - 0.12, p.z);
    dummy.rotation.set(0, p.rot, 0);
    dummy.scale.setScalar(p.scale);
    dummy.updateMatrix();
    palmTrunkInst.setMatrixAt(idx, dummy.matrix);
    palmCrownInst.setMatrixAt(idx, dummy.matrix);
    colorTmp.setHSL(0.28 + (p.tint - 0.5) * 0.05, 0.6, 0.38 + p.tint * 0.1, THREE.SRGBColorSpace);
    palmCrownInst.setColorAt(idx, colorTmp);
    harvestNodes.push({
      id: `palm_${idx}`,
      x: p.x,
      y: p.y,
      z: p.z,
      radius: 0.78 * p.scale,
      height: 5.8 * p.scale,
      material: 'wood',
      hp: 80,
      maxHp: 80,
      yieldPerHit: 16,
      instanceMesh: palmTrunkInst,
      instanceMeshSecondary: palmCrownInst,
      instanceIndex: idx,
      alive: true,
    });
  });
  palmTrunkInst.instanceMatrix.needsUpdate = true;
  palmCrownInst.instanceMatrix.needsUpdate = true;
  if (palmCrownInst.instanceColor) palmCrownInst.instanceColor.needsUpdate = true;
  palmTrunkInst.computeBoundingSphere();
  palmCrownInst.computeBoundingSphere();
  group.add(palmTrunkInst, palmCrownInst);

  // 6d. Swaying Stylized Meadow Grass Tufts & Low Bushes (1 draw call!)
  const grassTarget = lowFoliage ? 140 : 280;
  const grassPositions: Array<{ x: number; y: number; z: number; s: number; rot: number; tint: number }> = [];
  for (let attempts = 0; attempts < 1400 && grassPositions.length < grassTarget; attempts++) {
    const ang = rng() * Math.PI * 2;
    const rad = Math.sqrt(rng()) * (ISLAND_RADIUS - 16);
    const x = Math.cos(ang) * rad;
    const z = Math.sin(ang) * rad;
    const h = groundHeightAt(x, z);
    const biome = getBiomeAt(x, z, h);
    if (biome !== 'grass' && biome !== 'forest') continue;
    if (Math.hypot(x - lx, z - lz) < 5.6) continue;
    grassPositions.push({ x, y: h, z, s: 0.65 + rng() * 0.85, rot: rng() * Math.PI * 2, tint: rng() });
  }
  const grassMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.84, flatShading: true });
  attachWindSway(grassMat, windUniforms, 0.28, 0.08, 'grass');
  const grassInst = new THREE.InstancedMesh(createGrassTuftGeo(), grassMat, grassPositions.length);
  grassPositions.forEach((g, idx) => {
    dummy.position.set(g.x, g.y - 0.04, g.z);
    dummy.rotation.set(0, g.rot, 0);
    dummy.scale.set(g.s, g.s * (0.8 + g.tint * 0.4), g.s);
    dummy.updateMatrix();
    grassInst.setMatrixAt(idx, dummy.matrix);
    colorTmp.setHSL(0.28 + (g.tint - 0.5) * 0.07, 0.58, 0.36 + g.tint * 0.14, THREE.SRGBColorSpace);
    grassInst.setColorAt(idx, colorTmp);
  });
  grassInst.instanceMatrix.needsUpdate = true;
  if (grassInst.instanceColor) grassInst.instanceColor.needsUpdate = true;
  grassInst.computeBoundingSphere();
  group.add(grassInst);

  // 6e. Craggy Sculpted Harvestable Rocks & Cliff Boulders
  const targetRocks = lowFoliage ? 64 : 108;
  const rockPositions: Array<{ x: number; y: number; z: number; sx: number; sy: number; sz: number; rot: number; tint: number }> = [];
  for (let attempts = 0; attempts < 900 && rockPositions.length < targetRocks; attempts++) {
    const ang = rng() * Math.PI * 2;
    const rad = Math.sqrt(rng()) * (ISLAND_RADIUS - 8);
    const x = Math.cos(ang) * rad;
    const z = Math.sin(ang) * rad;
    const h = groundHeightAt(x, z);
    const biome = getBiomeAt(x, z, h);
    if (biome === 'ocean' || biome === 'river' || biome === 'road' || biome === 'runway' || biome === 'concrete') continue;
    if (isNearBuildingOrClear(x, z, 2.8)) continue;
    const s = 0.9 + rng() * 1.65;
    rockPositions.push({
      x,
      y: h,
      z,
      sx: s * (0.85 + rng() * 0.38),
      sy: s * (0.62 + rng() * 0.52),
      sz: s * (0.85 + rng() * 0.38),
      rot: rng() * Math.PI * 2,
      tint: rng(),
    });
  }
  const rockGeo = createCraggyRockGeo();
  const rockInst = new THREE.InstancedMesh(
    rockGeo,
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      bumpMap: textures.stoneBump,
      bumpScale: 0.14,
      roughness: 0.86,
      metalness: 0.08,
      flatShading: true,
    }),
    rockPositions.length,
  );
  rockInst.castShadow = true;
  rockInst.receiveShadow = true;
  rockPositions.forEach((r, idx) => {
    dummy.position.set(r.x, r.y - 0.22, r.z);
    dummy.rotation.set(r.tint * 0.26, r.rot, (0.5 - r.tint) * 0.2);
    dummy.scale.set(r.sx, r.sy, r.sz);
    dummy.updateMatrix();
    rockInst.setMatrixAt(idx, dummy.matrix);
    const l = 0.42 + r.tint * 0.18;
    colorTmp.setRGB(l, l + 0.025, l + 0.055, THREE.SRGBColorSpace);
    rockInst.setColorAt(idx, colorTmp);
    harvestNodes.push({
      id: `rock_${idx}`,
      x: r.x,
      y: r.y,
      z: r.z,
      radius: 1.15 * Math.max(r.sx, r.sz),
      height: 1.45 * r.sy,
      material: 'stone',
      hp: 120,
      maxHp: 120,
      yieldPerHit: 20,
      instanceMesh: rockInst,
      instanceIndex: idx,
      alive: true,
    });
  });
  rockInst.instanceMatrix.needsUpdate = true;
  if (rockInst.instanceColor) rockInst.instanceColor.needsUpdate = true;
  rockInst.computeBoundingSphere();
  group.add(rockInst);

  // 6f. Harvestable Scrap Metal Crates
  const metalCoords: Array<[number, number]> = [
    [90, -14], [103, -21], [94, -29], [100, -34], [83, -24],
    [64, 98], [72, 102], [74, 111], [63, 113],
    [70, 42], [86, 42], [78, 41], [66, 48], [89, 48],
    [-95, -20], [-88, -3], [-97, 3], [-102, 14],
    [-6, -24], [8, -24], [-6, 8], [8, 8],
    [50, -82], [62, -82], [106, -64], [118, -64],
  ];
  const crateGeo = new THREE.BoxGeometry(1.5, 1.2, 1.5);
  crateGeo.translate(0, 0.6, 0);
  const crateInst = new THREE.InstancedMesh(crateGeo, metalMat, metalCoords.length);
  crateInst.castShadow = true;
  crateInst.receiveShadow = true;
  metalCoords.forEach(([mx, mz], idx) => {
    const my = groundHeightAt(mx, mz);
    dummy.position.set(mx, my, mz);
    dummy.rotation.set(0, idx * 0.4, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    crateInst.setMatrixAt(idx, dummy.matrix);
    harvestNodes.push({
      id: `metal_${idx}`,
      x: mx,
      y: my,
      z: mz,
      radius: 1.1,
      height: 1.25,
      material: 'metal',
      hp: 110,
      maxHp: 110,
      yieldPerHit: 18,
      instanceMesh: crateInst,
      instanceIndex: idx,
      alive: true,
    });
  });
  crateInst.instanceMatrix.needsUpdate = true;
  crateInst.computeBoundingSphere();
  group.add(crateInst);

  // Scatter extra outdoor floor loot anchors near POIs
  for (let i = 0; i < 36; i++) {
    const ang = rng() * Math.PI * 2;
    const rad = 16 + rng() * 118;
    const fx = Math.cos(ang) * rad;
    const fz = Math.sin(ang) * rad;
    const ly = groundHeightAt(fx, fz);
    if (ly > WATER_LEVEL + 0.6 && !isNearBuildingOrClear(fx, fz, 1.2)) {
      lootSpots.push({ x: fx, y: ly, z: fz });
    }
  }

  const recolorSeason = (season: SeasonBiomeTheme) => {
    const colAttr = tGeo.attributes.color as THREE.BufferAttribute;
    const tmp = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const h = pos.getY(i);
      const biome = getBiomeAt(x, z, h);
      const [r, g, b] = getBiomeColorRgb(biome, x, z, h, season);
      tmp.setRGB(r, g, b, THREE.SRGBColorSpace);
      colAttr.setXYZ(i, tmp.r, tmp.g, tmp.b);
    }
    colAttr.needsUpdate = true;

    const baseHue =
      season === 'amber_autumn' ? 0.08 : season === 'frost_winter' ? 0.55 : season === 'solar_summer' ? 0.30 : 0.35;
    const baseSat = season === 'frost_winter' ? 0.20 : 0.55;
    const baseLit = season === 'frost_winter' ? 0.66 : season === 'amber_autumn' ? 0.40 : 0.29;
    pinePositions.forEach((p, idx) => {
      tmp.setHSL(baseHue + (p.tint - 0.5) * 0.05, baseSat + p.tint * 0.14, baseLit + p.tint * 0.12, THREE.SRGBColorSpace);
      pineCrownInst.setColorAt(idx, tmp);
    });
    if (pineCrownInst.instanceColor) pineCrownInst.instanceColor.needsUpdate = true;

    oakPositions.forEach((p, idx) => {
      if (season === 'amber_autumn') {
        tmp.setHSL(0.05 + p.tint * 0.09, 0.78, 0.45 + p.tint * 0.1, THREE.SRGBColorSpace);
      } else if (season === 'frost_winter') {
        tmp.setHSL(0.56, 0.18, 0.72 + p.tint * 0.12, THREE.SRGBColorSpace);
      } else {
        const hue = p.tint > 0.86 ? 0.11 : (season === 'solar_summer' ? 0.25 : 0.28) + (p.tint - 0.4) * 0.07;
        tmp.setHSL(hue, p.tint > 0.86 ? 0.76 : 0.58, 0.38 + p.tint * 0.11, THREE.SRGBColorSpace);
      }
      oakCanopyInst.setColorAt(idx, tmp);
    });
    if (oakCanopyInst.instanceColor) oakCanopyInst.instanceColor.needsUpdate = true;

    grassPositions.forEach((g, idx) => {
      if (season === 'amber_autumn') tmp.setHSL(0.11 + g.tint * 0.05, 0.55, 0.38, THREE.SRGBColorSpace);
      else if (season === 'frost_winter') tmp.setHSL(0.56, 0.16, 0.74, THREE.SRGBColorSpace);
      else tmp.setHSL(0.28 + (g.tint - 0.5) * 0.06, 0.58, 0.36 + g.tint * 0.14, THREE.SRGBColorSpace);
      grassInst.setColorAt(idx, tmp);
    });
    if (grassInst.instanceColor) grassInst.instanceColor.needsUpdate = true;
  };

  return {
    group,
    oceanMesh,
    oceanRig,
    windUniforms,
    terrainMat,
    glassMat,
    padRingMat,
    beaconLightMat,
    clouds,
    colliders,
    raycastMeshes,
    harvestNodes,
    chestSpots,
    lootSpots,
    rebootVans,
    recolorSeason,
  };
}
