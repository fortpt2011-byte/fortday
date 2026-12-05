import * as THREE from 'three';
import {
  BACK_BLINGS,
  BUILD_GRID_SIZE,
  BUILD_HEIGHT_SIZE,
  GLIDERS,
  MATERIAL_META,
  PICKAXES,
  SKINS,
  WRAPS,
} from './catalog';
import { createBackBlingMesh } from './worldExtras';
import type { TexturePack } from './textures';
import type {
  BuildEditVariant,
  BuildMaterialType,
  BuildPieceType,
  GliderDef,
  PickaxeDef,
  SkinDef,
  WeaponCategory,
  WrapDef,
} from './types';

export type FacialExpression = 'neutral' | 'focused' | 'firing' | 'hurt' | 'victory';

export type CharacterRig = {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  headGroup: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftForearm: THREE.Group;
  rightForearm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftShin: THREE.Group;
  rightShin: THREE.Group;
  weaponMount: THREE.Group;
  gliderGroup: THREE.Group;
  buildTablet: THREE.Group;
  consumableProp: THREE.Mesh;
  swingArc: THREE.Mesh;
  scarfPivot: THREE.Group;
  capePivot?: THREE.Group;
  visorMat: THREE.MeshStandardMaterial;
  shadowDisc: THREE.Mesh;
  hitFlashMats: THREE.MeshStandardMaterial[];
  baseEmissive: number[];
  laserLine?: THREE.Line;
  activeWeaponKey: string;
  setWeapon: (kind: WeaponCategory | 'pickaxe', rarityHex: number, pickaxe?: PickaxeDef, wrap?: WrapDef) => void;
  setGliderVisible: (visible: boolean) => void;
  updateFace: (dt: number, time: number, expression: FacialExpression) => void;
  applyCosmetics: (
    skinId: string,
    gliderId: string,
    pickaxeId: string,
    wrapId: string,
    opts?: { backBlingId?: string; skinStyleId?: string; customSkins?: SkinDef[] },
  ) => void;
};

export function createWeaponMesh(
  kind: WeaponCategory | 'pickaxe',
  rarityHex: number,
  pickaxeDef?: PickaxeDef,
  wrapDef?: WrapDef,
): THREE.Group {
  const g = new THREE.Group();
  const baseColor = wrapDef ? wrapDef.baseColor : '#2c3545';
  const accentColor = wrapDef ? wrapDef.accentColor : '#f5b800';

  const bodyMat = new THREE.MeshStandardMaterial({ color: baseColor, roughness: 0.42, metalness: 0.55 });
  const steelMat = new THREE.MeshStandardMaterial({ color: '#1b2230', roughness: 0.3, metalness: 0.82 });
  const accentMat = new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.32, metalness: 0.45 });
  const glowMat = new THREE.MeshStandardMaterial({
    color: rarityHex,
    emissive: rarityHex,
    emissiveIntensity: 0.55,
    roughness: 0.2,
    metalness: 0.3,
  });

  if (kind === 'pickaxe') {
    const pk = pickaxeDef ?? PICKAXES[0];
    const handleMat = new THREE.MeshStandardMaterial({ color: pk.handleColor, roughness: 0.68, metalness: 0.25 });
    const headMat = new THREE.MeshStandardMaterial({ color: pk.headColor, roughness: 0.3, metalness: 0.78 });
    const edgeMat = new THREE.MeshStandardMaterial({
      color: pk.edgeColor,
      emissive: pk.edgeColor,
      emissiveIntensity: 0.35,
      roughness: 0.2,
      metalness: 0.6,
    });
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 1.05, 8), handleMat);
    shaft.rotation.x = Math.PI * 0.48;
    shaft.position.set(0, 0.08, -0.25);
    g.add(shaft);

    const collar = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.14, 0.14), headMat);
    collar.position.set(0, 0.12, -0.72);
    g.add(collar);

    const bladeL = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.42, 4), edgeMat);
    bladeL.rotation.z = Math.PI * 0.52;
    bladeL.position.set(-0.22, 0.12, -0.73);
    g.add(bladeL);

    const bladeR = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.09), headMat);
    bladeR.position.set(0.16, 0.12, -0.72);
    g.add(bladeR);
    return g;
  }

  if (kind === 'ar' || kind === 'burst_ar') {
    const rec = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.15, 0.56), bodyMat);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.028, kind === 'burst_ar' ? 0.5 : 0.42, 8), steelMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.02, -0.46);
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, 0.24), steelMat);
    stock.position.set(0, -0.02, 0.36);
    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.2, 0.09), accentMat);
    mag.position.set(0, -0.15, -0.08);
    mag.rotation.x = 0.2;
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.06, kind === 'burst_ar' ? 0.06 : 0.035, 0.3), glowMat);
    rail.position.set(0, 0.095, -0.04);
    g.add(rec, barrel, stock, mag, rail);
  } else if (kind === 'shotgun') {
    const rec = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.15, 0.52), bodyMat);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.038, 0.44, 8), steelMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.035, -0.42);
    const pump = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.08, 0.24), accentMat);
    pump.position.set(0, -0.03, -0.35);
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.13, 0.26), steelMat);
    stock.position.set(0, -0.04, 0.34);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.03, 0.18), glowMat);
    stripe.position.set(0, 0.04, 0);
    g.add(rec, barrel, pump, stock, stripe);
  } else if (kind === 'smg') {
    const rec = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.14, 0.38), bodyMat);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, 0.2, 8), steelMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.02, -0.28);
    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.24, 0.06), accentMat);
    mag.position.set(0, -0.16, -0.08);
    const sight = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.04, 0.12), glowMat);
    sight.position.set(0, 0.09, -0.02);
    g.add(rec, barrel, mag, sight);
  } else if (kind === 'sniper') {
    const rec = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.14, 0.68), bodyMat);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.03, 0.68, 8), steelMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.02, -0.62);
    const scope = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.038, 0.32, 10), steelMat);
    scope.rotation.x = Math.PI / 2;
    scope.position.set(0, 0.14, -0.06);
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.02, 10), glowMat);
    lens.rotation.x = Math.PI / 2;
    lens.position.set(0, 0.14, -0.23);
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.15, 0.3), accentMat);
    stock.position.set(0, -0.02, 0.44);
    g.add(rec, barrel, scope, lens, stock);
  } else if (kind === 'pistol') {
    const slide = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.09, 0.26), bodyMat);
    slide.position.set(0, 0.03, -0.08);
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.15, 0.08), steelMat);
    grip.position.set(0, -0.06, 0.01);
    grip.rotation.x = -0.22;
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.025, 0.08), glowMat);
    tip.position.set(0, 0.07, -0.14);
    g.add(slide, grip, tip);
  } else if (kind === 'explosive' || kind === 'grenade') {
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, kind === 'grenade' ? 0.66 : 0.96, 12), bodyMat);
    tube.rotation.x = Math.PI / 2;
    tube.position.set(0, 0.08, -0.18);
    if (kind === 'grenade') {
      const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.24, 10), accentMat);
      drum.rotation.x = Math.PI / 2;
      drum.position.set(0, 0.02, -0.08);
      g.add(drum);
    } else {
      const warhead = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.26, 10), accentMat);
      warhead.rotation.x = -Math.PI / 2;
      warhead.position.set(0, 0.08, -0.75);
      g.add(warhead);
    }
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.125, 0.08, 12), glowMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(0, 0.08, -0.45);
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.18, 0.1), steelMat);
    handle.position.set(0, -0.08, -0.06);
    g.add(tube, ring, handle);
  } else if (kind === 'seasonal') {
    // Criolançador / seasonal crystal launcher
    const hull = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.18, 0.58), bodyMat);
    const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.12, 0), glowMat);
    crystal.position.set(0, 0.06, -0.42);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.07, 0.36, 6), accentMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.03, -0.26);
    g.add(hull, barrel, crystal);
  } else {
    // special: Canhão Aether (sci-fi plasma)
    const hull = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.19, 0.62), bodyMat);
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.44, 10), glowMat);
    core.rotation.x = Math.PI / 2;
    core.position.set(0, 0.03, -0.28);
    const finL = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.12, 0.36), accentMat);
    finL.position.set(-0.1, 0.02, -0.24);
    const finR = finL.clone();
    finR.position.x = 0.1;
    g.add(hull, core, finL, finR);
  }

  g.position.set(0, -0.34, -0.18);
  return g;
}

function buildGliderMesh(def: GliderDef): THREE.Group {
  const g = new THREE.Group();
  const wingMat = new THREE.MeshStandardMaterial({ color: def.wingColor, roughness: 0.38, metalness: 0.35 });
  const trimMat = new THREE.MeshStandardMaterial({ color: def.trimColor, roughness: 0.45, metalness: 0.6 });
  const glowMat = new THREE.MeshStandardMaterial({
    color: def.glowColor,
    emissive: def.glowColor,
    emissiveIntensity: 0.9,
    roughness: 0.2,
  });

  const center = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.12, 0.9), trimMat);
  const leftWing = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.07, 0.72), wingMat);
  leftWing.position.set(-1.02, 0.08, 0.08);
  leftWing.rotation.z = -0.12;
  leftWing.rotation.y = 0.22;

  const rightWing = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.07, 0.72), wingMat);
  rightWing.position.set(1.02, 0.08, 0.08);
  rightWing.rotation.z = 0.12;
  rightWing.rotation.y = -0.22;

  const trailL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.05, 0.35), glowMat);
  trailL.position.set(-1.62, 0.16, 0.32);
  const trailR = trailL.clone();
  trailR.position.x = 1.62;

  const strutL = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.75, 6), trimMat);
  strutL.position.set(-0.28, -0.36, 0);
  strutL.rotation.z = -0.18;
  const strutR = strutL.clone();
  strutR.position.x = 0.28;
  strutR.rotation.z = 0.18;

  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.72, 6), trimMat);
  bar.rotation.z = Math.PI / 2;
  bar.position.set(0, -0.7, 0);

  g.add(center, leftWing, rightWing, trailL, trailR, strutL, strutR, bar);
  g.position.set(0, 2.55, 0);
  g.visible = false;
  return g;
}

/**
 * Next-Gen composite stylized athletic Battle Royale character pivoted at bottom center (y=0).
 * Features sculpted V-tapered armor, articulated elbows & knees, expressive blinking face,
 * translucent reflective visor, dynamic cloth scarf, holo build tablet, and melee swing arc.
 */
export function createCharacterModel(
  skinId: string,
  gliderId: string,
  textures: TexturePack,
  options: { isAlly?: boolean; isBot?: boolean; isPeer?: boolean; withLaser?: boolean } = {},
): CharacterRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const primaryMat = new THREE.MeshStandardMaterial({ roughness: 0.56, metalness: 0.16 });
  const secondaryMat = new THREE.MeshStandardMaterial({ roughness: 0.28, metalness: 0.62 });
  const accentMat = new THREE.MeshStandardMaterial({ roughness: 0.22, metalness: 0.72 });
  const visorMat = new THREE.MeshStandardMaterial({
    roughness: 0.08,
    metalness: 0.78,
    emissiveIntensity: 0.55,
    transparent: true,
    opacity: 0.76,
  });
  const coreGlowMat = new THREE.MeshStandardMaterial({
    color: '#38bdf8',
    emissive: '#38bdf8',
    emissiveIntensity: 1.15,
    roughness: 0.14,
    metalness: 0.2,
  });
  const skinMat = new THREE.MeshStandardMaterial({ roughness: 0.72, metalness: 0.0 });
  const hairMat = new THREE.MeshStandardMaterial({ roughness: 0.66, metalness: 0.08 });
  const bootMat = new THREE.MeshStandardMaterial({ color: '#141b27', roughness: 0.52, metalness: 0.34 });
  const strapMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.78, metalness: 0.18 });

  const hitFlashMats = [primaryMat, secondaryMat, accentMat, skinMat];
  const baseEmissive = hitFlashMats.map(() => 0x000000);

  // --- Sculpted Pelvis & Tactical Utility Belt ---
  const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.20, 0.17, 12), bootMat);
  pelvis.scale.set(1.12, 1.0, 0.74);
  pelvis.position.y = 0.89;
  pelvis.castShadow = true;
  bodyGroup.add(pelvis);

  const beltRing = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.225, 0.075, 14), strapMat);
  beltRing.scale.set(1.12, 1.0, 0.78);
  beltRing.position.y = 0.945;
  bodyGroup.add(beltRing);

  const beltBuckle = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.085, 0.06), accentMat);
  beltBuckle.position.set(0, 0.948, -0.17);
  bodyGroup.add(beltBuckle);

  // Side ammo pouches & hip tassets
  for (const side of [-1, 1] as const) {
    const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.11, 0.11), strapMat);
    pouch.position.set(side * 0.245, 0.91, -0.02);
    const flap = new THREE.Mesh(new THREE.BoxGeometry(0.086, 0.032, 0.115), secondaryMat);
    flap.position.set(side * 0.245, 0.955, -0.02);
    bodyGroup.add(pouch, flap);
  }

  // --- Athletic V-Tapered Torso & Beveled Chest Armor ---
  const waist = new THREE.Mesh(new THREE.CylinderGeometry(0.235, 0.195, 0.25, 14), primaryMat);
  waist.scale.set(1.08, 1.0, 0.72);
  waist.position.y = 1.08;
  waist.castShadow = true;
  waist.receiveShadow = true;
  bodyGroup.add(waist);

  const upperTorso = new THREE.Mesh(new THREE.CylinderGeometry(0.275, 0.23, 0.34, 14), primaryMat);
  upperTorso.scale.set(1.12, 1.0, 0.74);
  upperTorso.position.y = 1.34;
  upperTorso.castShadow = true;
  upperTorso.receiveShadow = true;
  bodyGroup.add(upperTorso);

  // Layered beveled tactical cuirass (front + back)
  const chestShape = new THREE.Shape();
  chestShape.moveTo(-0.21, 0.15);
  chestShape.lineTo(0.21, 0.15);
  chestShape.lineTo(0.18, -0.04);
  chestShape.lineTo(0.10, -0.15);
  chestShape.lineTo(-0.10, -0.15);
  chestShape.lineTo(-0.18, -0.04);
  chestShape.closePath();
  const chestGeo = new THREE.ExtrudeGeometry(chestShape, {
    depth: 0.06,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.022,
    bevelSegments: 2,
  });
  chestGeo.center();
  const chestPlate = new THREE.Mesh(chestGeo, secondaryMat);
  chestPlate.position.set(0, 1.33, -0.165);
  chestPlate.rotation.x = 0.06;
  chestPlate.castShadow = true;
  bodyGroup.add(chestPlate);

  // Recessed dark chest trim + glowing Aurora diamond core emblem
  const coreFrame = new THREE.Mesh(new THREE.OctahedronGeometry(0.072, 0), bootMat);
  coreFrame.scale.set(1.15, 1.25, 0.35);
  coreFrame.position.set(0, 1.35, -0.218);
  const coreGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.048, 0), coreGlowMat);
  coreGem.scale.set(1.1, 1.2, 0.38);
  coreGem.position.set(0, 1.35, -0.228);
  bodyGroup.add(coreFrame, coreGem);

  // Diagonal tactical chest harness strap
  const harness = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.44, 0.028), strapMat);
  harness.position.set(-0.02, 1.25, -0.195);
  harness.rotation.z = -0.58;
  bodyGroup.add(harness);

  // Back armor plate
  const backPlate = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.28, 0.07), secondaryMat);
  backPlate.position.set(0, 1.34, 0.165);
  bodyGroup.add(backPlate);

  // Sculpted armored collar + dynamic flowing scarf tail
  const collarRing = new THREE.Mesh(new THREE.TorusGeometry(0.155, 0.044, 10, 18), secondaryMat);
  collarRing.rotation.x = Math.PI / 2;
  collarRing.position.set(0, 1.525, 0.0);
  bodyGroup.add(collarRing);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.084, 0.10, 10), skinMat);
  neck.position.set(0, 1.545, -0.01);
  bodyGroup.add(neck);

  const scarfPivot = new THREE.Group();
  scarfPivot.position.set(0.09, 1.51, 0.14);
  const scarfMain = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.34, 0.028), accentMat);
  scarfMain.position.set(0.03, -0.17, 0.03);
  scarfMain.rotation.x = 0.22;
  scarfMain.rotation.z = 0.1;
  const scarfTip = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.15, 4), accentMat);
  scarfTip.scale.set(1.1, 1.0, 0.28);
  scarfTip.rotation.x = Math.PI + 0.26;
  scarfTip.rotation.y = Math.PI / 4;
  scarfTip.position.set(0.048, -0.37, 0.075);
  scarfPivot.add(scarfMain, scarfTip);
  bodyGroup.add(scarfPivot);

  // Swappable Back Bling mount
  const backBlingMount = new THREE.Group();
  bodyGroup.add(backBlingMount);

  if (options.isAlly || options.isPeer) {
    const markerMat = new THREE.MeshBasicMaterial({
      color: options.isAlly ? 0x22d3ee : 0xfbbf24,
    });
    const diamond = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), markerMat);
    diamond.position.set(0, 2.34, 0);
    bodyGroup.add(diamond);
  }

  // --- Sculpted Head + Expressive Animated Face ---
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.565, -0.01);
  bodyGroup.add(headGroup);

  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.165, 16, 14), skinMat);
  cranium.scale.set(0.95, 1.06, 0.98);
  cranium.position.y = 0.185;
  cranium.castShadow = true;
  headGroup.add(cranium);

  // Sculpted jawline & chin
  const jaw = new THREE.Mesh(new THREE.CylinderGeometry(0.132, 0.088, 0.115, 12), skinMat);
  jaw.scale.set(0.95, 1.0, 0.92);
  jaw.position.set(0, 0.095, -0.01);
  headGroup.add(jaw);

  // Subtle nose bridge & ears
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.055, 5), skinMat);
  nose.rotation.x = -Math.PI * 0.42;
  nose.position.set(0, 0.15, -0.16);
  headGroup.add(nose);
  for (const side of [-1, 1] as const) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 6), skinMat);
    ear.scale.set(0.55, 1.15, 0.85);
    ear.position.set(side * 0.155, 0.165, 0.0);
    headGroup.add(ear);
  }

  // Animated facial features (eyes with catchlight, expressive brows, mouth)
  const scleraMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
  const pupilMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });
  const mouthMat = new THREE.MeshBasicMaterial({ color: 0x5c362c });

  const makeEye = (side: -1 | 1) => {
    const eg = new THREE.Group();
    eg.position.set(side * 0.056, 0.185, -0.145);
    const white = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.032, 0.014), scleraMat);
    const pupil = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.026, 0.018), pupilMat);
    pupil.position.set(0, 0, -0.004);
    const gleam = new THREE.Mesh(new THREE.BoxGeometry(0.009, 0.009, 0.02), scleraMat);
    gleam.position.set(side * -0.006, 0.006, -0.006);
    eg.add(white, pupil, gleam);
    headGroup.add(eg);
    return eg;
  };
  const leftEye = makeEye(-1);
  const rightEye = makeEye(1);

  const leftBrow = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.014, 0.018), hairMat);
  leftBrow.position.set(-0.056, 0.218, -0.149);
  const rightBrow = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.014, 0.018), hairMat);
  rightBrow.position.set(0.056, 0.218, -0.149);
  headGroup.add(leftBrow, rightBrow);

  const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.013, 0.014), mouthMat);
  mouth.position.set(0, 0.095, -0.136);
  headGroup.add(mouth);

  const helmetMount = new THREE.Group();
  headGroup.add(helmetMount);

  // --- Articulated 2-Segment Legs (Thigh -> Knee/Shin -> Boot) ---
  const makeLeg = (side: -1 | 1) => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.135, 0.84, 0);

    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.092, 0.25, 6, 10), primaryMat);
    thigh.position.y = -0.21;
    thigh.castShadow = true;
    hip.add(thigh);

    // Thigh tactical strap
    const tStrap = new THREE.Mesh(new THREE.CylinderGeometry(0.098, 0.094, 0.055, 10), strapMat);
    tStrap.position.y = -0.19;
    hip.add(tStrap);

    const shinGroup = new THREE.Group();
    shinGroup.position.set(0, -0.41, 0);
    hip.add(shinGroup);

    // Sculpted beveled knee pad
    const kneePad = new THREE.Mesh(new THREE.SphereGeometry(0.082, 10, 8), secondaryMat);
    kneePad.scale.set(1.05, 0.88, 0.72);
    kneePad.position.set(0, 0.01, -0.068);
    shinGroup.add(kneePad);

    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.068, 0.30, 10), bootMat);
    shin.position.y = -0.16;
    shin.castShadow = true;
    shinGroup.add(shin);

    const bootCuff = new THREE.Mesh(new THREE.CylinderGeometry(0.092, 0.084, 0.065, 10), accentMat);
    bootCuff.position.y = -0.08;
    shinGroup.add(bootCuff);

    const bootMain = new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.11, 0.27), bootMat);
    bootMain.position.set(0, -0.355, -0.048);
    bootMain.castShadow = true;
    const bootToe = new THREE.Mesh(new THREE.SphereGeometry(0.072, 10, 8), bootMat);
    bootToe.scale.set(1.0, 0.68, 1.05);
    bootToe.position.set(0, -0.365, -0.17);
    const bootSole = new THREE.Mesh(new THREE.BoxGeometry(0.155, 0.036, 0.31), strapMat);
    bootSole.position.set(0, -0.41, -0.06);
    shinGroup.add(bootMain, bootToe, bootSole);

    return { hip, shinGroup };
  };
  const lLeg = makeLeg(-1);
  const rLeg = makeLeg(1);
  const leftLeg = lLeg.hip;
  const rightLeg = rLeg.hip;
  const leftShin = lLeg.shinGroup;
  const rightShin = rLeg.shinGroup;
  bodyGroup.add(leftLeg, rightLeg);

  // --- Articulated 2-Segment Arms (Shoulder/Pauldron/Upper -> Elbow/Forearm/Glove) ---
  const makeArm = (side: -1 | 1) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.345, 1.44, 0);

    // Dual-layer sculpted shoulder pauldron (sleek heroic profile)
    const pauldronMain = new THREE.Mesh(new THREE.SphereGeometry(0.112, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.62), secondaryMat);
    pauldronMain.scale.set(1.08, 0.84, 1.04);
    pauldronMain.position.set(side * 0.012, 0.015, 0);
    pauldronMain.rotation.z = side * -0.34;
    pauldronMain.castShadow = true;
    const pauldronTrim = new THREE.Mesh(new THREE.TorusGeometry(0.096, 0.013, 6, 14), accentMat);
    pauldronTrim.rotation.x = Math.PI / 2;
    pauldronTrim.rotation.y = side * -0.34;
    pauldronTrim.position.set(side * 0.02, -0.02, 0);
    shoulder.add(pauldronMain, pauldronTrim);

    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.17, 6, 10), primaryMat);
    upper.position.y = -0.17;
    upper.castShadow = true;
    shoulder.add(upper);

    const forearmGroup = new THREE.Group();
    forearmGroup.position.set(0, -0.30, 0);
    shoulder.add(forearmGroup);

    const elbow = new THREE.Mesh(new THREE.SphereGeometry(0.064, 8, 8), strapMat);
    forearmGroup.add(elbow);

    const bracer = new THREE.Mesh(new THREE.CylinderGeometry(0.066, 0.056, 0.22, 10), accentMat);
    bracer.position.y = -0.125;
    bracer.castShadow = true;
    forearmGroup.add(bracer);

    const glove = new THREE.Mesh(new THREE.SphereGeometry(0.062, 10, 8), bootMat);
    glove.scale.set(0.92, 1.08, 1.05);
    glove.position.set(0, -0.265, -0.01);
    forearmGroup.add(glove);

    return { shoulder, forearmGroup };
  };
  const lArm = makeArm(-1);
  const rArm = makeArm(1);
  const leftArm = lArm.shoulder;
  const rightArm = rArm.shoulder;
  const leftForearm = lArm.forearmGroup;
  const rightForearm = rArm.forearmGroup;
  bodyGroup.add(leftArm, rightArm);

  // Weapon mount attached to rightArm so all existing aiming poses stay crisp & calibrated
  const weaponMount = new THREE.Group();
  weaponMount.position.set(0, -0.2, -0.06);
  rightArm.add(weaponMount);

  // Holographic Build Blueprint Tablet mounted on left forearm when in Build Mode
  const buildTablet = new THREE.Group();
  const tabBody = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.024, 0.18), bootMat);
  const tabScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.22, 0.14),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.86, side: THREE.DoubleSide }),
  );
  tabScreen.rotation.x = -Math.PI / 2;
  tabScreen.position.y = 0.014;
  buildTablet.add(tabBody, tabScreen);
  buildTablet.position.set(0.04, -0.26, -0.14);
  buildTablet.rotation.x = 0.35;
  buildTablet.visible = false;
  leftForearm.add(buildTablet);

  // Consumable prop (glowing shield/med flask held during use)
  const consumableProp = new THREE.Mesh(
    new THREE.CylinderGeometry(0.058, 0.068, 0.16, 10),
    new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 0.85, roughness: 0.15 }),
  );
  consumableProp.position.set(0, -0.26, -0.1);
  consumableProp.visible = false;
  rightForearm.add(consumableProp);

  // Luminous melee pickaxe swing arc ribbon
  const swingArcGeo = new THREE.RingGeometry(0.68, 1.38, 16, 1, -Math.PI * 0.42, Math.PI * 0.84);
  const swingArcMat = new THREE.MeshBasicMaterial({
    color: 0xfde047,
    transparent: true,
    opacity: 0.0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const swingArc = new THREE.Mesh(swingArcGeo, swingArcMat);
  swingArc.position.set(0, 1.32, -0.25);
  swingArc.rotation.x = Math.PI * 0.46;
  swingArc.rotation.z = Math.PI * 0.5;
  swingArc.visible = false;
  bodyGroup.add(swingArc);

  // Soft radial contact shadow disc grounded flush at y=0.025
  const shadowMat = new THREE.MeshBasicMaterial({
    map: textures.contactShadow,
    transparent: true,
    opacity: 0.62,
    depthWrite: false,
  });
  const shadowDisc = new THREE.Mesh(new THREE.CircleGeometry(0.74, 20), shadowMat);
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.025;
  root.add(shadowDisc);

  // Glider container
  let gliderGroup = buildGliderMesh(GLIDERS.find((g) => g.id === gliderId) ?? GLIDERS[0]);
  root.add(gliderGroup);

  // Optional enemy sniper telegraph laser
  let laserLine: THREE.Line | undefined;
  if (options.withLaser) {
    const lGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 1.4, 0),
      new THREE.Vector3(0, 1.4, -30),
    ]);
    const lMat = new THREE.LineBasicMaterial({ color: 0xff2d55, transparent: true, opacity: 0.85 });
    laserLine = new THREE.Line(lGeo, lMat);
    laserLine.visible = false;
    root.add(laserLine);
  }

  function rebuildHeadgear(skin: SkinDef): void {
    while (helmetMount.children.length > 0) {
      helmetMount.remove(helmetMount.children[0]);
    }

    // Stylized sculpted hair base cap
    const hairBack = new THREE.Mesh(
      new THREE.SphereGeometry(0.175, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58),
      hairMat,
    );
    hairBack.scale.set(0.98, 1.0, 1.04);
    hairBack.position.set(0, 0.21, 0.015);
    helmetMount.add(hairBack);

    if (skin.helmetStyle === 'visor') {
      // Sleek curved tactical helmet + semi-translucent glowing wrap-around visor
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(0.188, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.52),
        secondaryMat,
      );
      dome.scale.set(1.0, 0.96, 1.08);
      dome.position.set(0, 0.225, 0.008);
      const browRim = new THREE.Mesh(
        new THREE.CylinderGeometry(0.186, 0.194, 0.045, 16, 1, true, Math.PI * 0.62, Math.PI * 0.76),
        accentMat,
      );
      browRim.position.set(0, 0.245, -0.01);
      const visor = new THREE.Mesh(
        new THREE.CylinderGeometry(0.178, 0.172, 0.095, 16, 1, false, Math.PI * 0.65, Math.PI * 0.70),
        visorMat,
      );
      visor.position.set(0, 0.185, -0.01);
      const sideEarL = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.04, 10), bootMat);
      sideEarL.rotation.z = Math.PI / 2;
      sideEarL.position.set(-0.182, 0.19, 0.0);
      const sideEarR = sideEarL.clone();
      sideEarR.position.x = 0.182;
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.08, 0.22), accentMat);
      fin.position.set(0, 0.405, 0.02);
      helmetMount.add(dome, browRim, visor, sideEarL, sideEarR, fin);
    } else if (skin.helmetStyle === 'cap') {
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(0.182, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.5),
        primaryMat,
      );
      dome.position.set(0, 0.23, 0.01);
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.19, 0.028, 12, 1, false, Math.PI * 0.68, Math.PI * 0.64), secondaryMat);
      brim.scale.set(1.0, 1.0, 1.55);
      brim.position.set(0, 0.24, -0.06);
      const glasses = new THREE.Mesh(
        new THREE.CylinderGeometry(0.168, 0.165, 0.068, 14, 1, false, Math.PI * 0.68, Math.PI * 0.64),
        visorMat,
      );
      glasses.position.set(0, 0.185, -0.01);
      helmetMount.add(dome, brim, glasses);
    } else if (skin.helmetStyle === 'bandana') {
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.178, 0.174, 0.072, 16), secondaryMat);
      band.position.set(0, 0.255, 0.0);
      const spike1 = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.14, 5), hairMat);
      spike1.position.set(-0.04, 0.37, -0.02);
      spike1.rotation.z = 0.25;
      const spike2 = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.13, 5), hairMat);
      spike2.position.set(0.05, 0.36, 0.01);
      spike2.rotation.z = -0.3;
      const knot = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), accentMat);
      knot.position.set(0, 0.255, 0.185);
      const tailL = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.18, 0.018), accentMat);
      tailL.position.set(-0.035, 0.18, 0.22);
      tailL.rotation.set(0.42, 0, -0.18);
      const tailR = tailL.clone();
      tailR.position.x = 0.035;
      tailR.rotation.z = 0.18;
      helmetMount.add(band, spike1, spike2, knot, tailL, tailR);
    } else if (skin.helmetStyle === 'hood') {
      const hood = new THREE.Mesh(
        new THREE.SphereGeometry(0.22, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.78),
        primaryMat,
      );
      hood.scale.set(1.02, 1.08, 1.06);
      hood.position.set(0, 0.19, 0.035);
      const hoodTrim = new THREE.Mesh(new THREE.TorusGeometry(0.185, 0.025, 8, 16), secondaryMat);
      hoodTrim.position.set(0, 0.19, -0.115);
      const gog = new THREE.Mesh(
        new THREE.CylinderGeometry(0.168, 0.165, 0.078, 14, 1, false, Math.PI * 0.66, Math.PI * 0.68),
        visorMat,
      );
      gog.position.set(0, 0.188, -0.01);
      helmetMount.add(hood, hoodTrim, gog);
    } else if (skin.helmetStyle === 'helm') {
      const helm = new THREE.Mesh(new THREE.SphereGeometry(0.195, 16, 14), primaryMat);
      helm.scale.set(0.98, 1.04, 1.06);
      helm.position.set(0, 0.195, 0.0);
      const chinGuard = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.08, 0.12), secondaryMat);
      chinGuard.position.set(0, 0.085, -0.13);
      const slit = new THREE.Mesh(
        new THREE.CylinderGeometry(0.202, 0.196, 0.092, 16, 1, false, Math.PI * 0.66, Math.PI * 0.68),
        visorMat,
      );
      slit.position.set(0, 0.195, -0.012);
      const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.016, 0.25, 6), accentMat);
      ant.position.set(0.19, 0.36, 0.04);
      const antTip = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 6), coreGlowMat);
      antTip.position.set(0.19, 0.49, 0.04);
      helmetMount.add(helm, chinGuard, slit, ant, antTip);
    } else if (skin.helmetStyle === 'crown') {
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.168, 0.026, 8, 18), accentMat);
      band.rotation.x = Math.PI / 2;
      band.position.y = 0.33;
      const shades = new THREE.Mesh(
        new THREE.CylinderGeometry(0.17, 0.166, 0.068, 14, 1, false, Math.PI * 0.68, Math.PI * 0.64),
        visorMat,
      );
      shades.position.set(0, 0.185, -0.01);
      helmetMount.add(band, shades);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.042, i === 0 ? 0.17 : 0.125, 4), accentMat);
        spike.position.set(Math.cos(a) * 0.155, i === 0 ? 0.415 : 0.39, Math.sin(a) * 0.155);
        helmetMount.add(spike);
      }
    } else {
      // crest
      const helm = new THREE.Mesh(new THREE.SphereGeometry(0.195, 16, 14), primaryMat);
      helm.scale.set(0.98, 1.05, 1.05);
      helm.position.set(0, 0.195, 0.0);
      const slit = new THREE.Mesh(
        new THREE.CylinderGeometry(0.202, 0.196, 0.1, 16, 1, false, Math.PI * 0.64, Math.PI * 0.72),
        visorMat,
      );
      slit.position.set(0, 0.2, -0.01);
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.22, 0.34), secondaryMat);
      fin.position.set(0, 0.39, 0.02);
      helmetMount.add(helm, slit, fin);
    }
  }

  let blinkTimer = 1.8 + Math.random() * 2.4;
  let blinkDur = 0;

  const rig: CharacterRig = {
    root,
    bodyGroup,
    headGroup,
    leftArm,
    rightArm,
    leftForearm,
    rightForearm,
    leftLeg,
    rightLeg,
    leftShin,
    rightShin,
    weaponMount,
    gliderGroup,
    buildTablet,
    consumableProp,
    swingArc,
    scarfPivot,
    capePivot: undefined,
    visorMat,
    shadowDisc,
    hitFlashMats,
    baseEmissive,
    laserLine,
    activeWeaponKey: '',
    setWeapon(kind, rarityHex, pickaxe, wrap) {
      const key = `${kind}:${rarityHex}:${pickaxe?.id ?? ''}:${wrap?.id ?? ''}`;
      if (rig.activeWeaponKey === key) return;
      rig.activeWeaponKey = key;
      while (weaponMount.children.length > 0) {
        weaponMount.remove(weaponMount.children[0]);
      }
      weaponMount.add(createWeaponMesh(kind, rarityHex, pickaxe, wrap));
    },
    setGliderVisible(visible) {
      rig.gliderGroup.visible = visible;
    },
    updateFace(dt, time, expression) {
      // Natural involuntary blinking
      blinkTimer -= dt;
      if (blinkTimer <= 0) {
        blinkDur = 0.13;
        blinkTimer = 2.6 + Math.random() * 2.8;
      }
      if (blinkDur > 0) blinkDur = Math.max(0, blinkDur - dt);
      const blinkScale = blinkDur > 0 ? 0.14 : expression === 'hurt' ? 0.35 : expression === 'focused' || expression === 'firing' ? 0.72 : 1.0;
      leftEye.scale.y = blinkScale;
      rightEye.scale.y = blinkScale;

      if (expression === 'firing' || expression === 'focused') {
        leftBrow.rotation.z = -0.26;
        rightBrow.rotation.z = 0.26;
        leftBrow.position.y = 0.211;
        rightBrow.position.y = 0.211;
        mouth.scale.set(0.85, expression === 'firing' ? 1.55 : 0.85, 1);
      } else if (expression === 'victory') {
        leftBrow.rotation.z = 0.16;
        rightBrow.rotation.z = -0.16;
        leftBrow.position.y = 0.228;
        rightBrow.position.y = 0.228;
        mouth.scale.set(1.38, 1.45, 1);
      } else if (expression === 'hurt') {
        leftBrow.rotation.z = 0.32;
        rightBrow.rotation.z = -0.32;
        leftBrow.position.y = 0.214;
        rightBrow.position.y = 0.214;
        mouth.scale.set(0.75, 2.0, 1);
      } else {
        leftBrow.rotation.z = Math.sin(time * 0.7) * 0.04;
        rightBrow.rotation.z = -Math.sin(time * 0.7) * 0.04;
        leftBrow.position.y = 0.219;
        rightBrow.position.y = 0.219;
        mouth.scale.set(1.0, 0.9, 1);
      }
    },
    applyCosmetics(sId, gId, pId, wId, opts) {
      const pool = opts?.customSkins ? [...SKINS, ...opts.customSkins] : SKINS;
      const skin = pool.find((s) => s.id === sId) ?? SKINS[0];
      const style = opts?.skinStyleId && skin.styles ? skin.styles.find((st) => st.id === opts.skinStyleId) : undefined;
      primaryMat.color.set(style ? style.primary : skin.primary);
      secondaryMat.color.set(style ? style.secondary : skin.secondary);
      accentMat.color.set(style ? style.accent : skin.accent);
      const visorHex = style ? style.visor : skin.visor;
      visorMat.color.set(visorHex);
      visorMat.emissive.set(visorHex);
      visorMat.emissiveIntensity = skin.reactive || skin.evolutive ? 0.88 : 0.52;
      coreGlowMat.color.set(visorHex);
      coreGlowMat.emissive.set(visorHex);
      skinMat.color.set(skin.skinTone);
      hairMat.color.set(skin.hair);
      rebuildHeadgear(skin);

      while (backBlingMount.children.length > 0) {
        backBlingMount.remove(backBlingMount.children[0]);
      }
      const bbDef =
        BACK_BLINGS.find((b) => b.id === opts?.backBlingId) ??
        (skin.hasCape
          ? {
              id: 'skin_cape',
              name: 'Capa',
              collection: skin.collection,
              rarity: skin.rarity,
              price: 0,
              unlockSource: 'starter' as const,
              shape: 'cape' as const,
              color: style ? style.secondary : skin.secondary,
              accent: style ? style.accent : skin.accent,
            }
          : BACK_BLINGS[0]);
      const builtBb = createBackBlingMesh(bbDef);
      backBlingMount.add(builtBb.group);
      rig.capePivot = builtBb.capePivot;

      const wasVis = rig.gliderGroup.visible;
      root.remove(rig.gliderGroup);
      rig.gliderGroup = buildGliderMesh(GLIDERS.find((g) => g.id === gId) ?? GLIDERS[0]);
      rig.gliderGroup.visible = wasVis;
      root.add(rig.gliderGroup);

      const pk = PICKAXES.find((p) => p.id === pId) ?? PICKAXES[0];
      const wr = WRAPS.find((w) => w.id === wId) ?? WRAPS[0];
      rig.activeWeaponKey = '';
      rig.setWeapon('ar', 0x38bdf8, pk, wr);
    },
  };

  rig.applyCosmetics(skinId, gliderId, 'picareta_solar', 'wrap_tatico');
  return rig;
}

/**
 * Original FORTDAY aerial transport: Aero-Arca Sky-Carrier (composite 10-part airship).
 */
export function createSkyCarrier(): THREE.Group {
  const g = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({ color: '#1b365d', roughness: 0.35, metalness: 0.55 });
  const balloonMat = new THREE.MeshStandardMaterial({ color: '#f5b800', roughness: 0.48, metalness: 0.15 });
  const stripeMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.4, metalness: 0.2 });
  const glowMat = new THREE.MeshStandardMaterial({
    color: '#38bdf8',
    emissive: '#38bdf8',
    emissiveIntensity: 1.4,
    roughness: 0.2,
  });

  // Main upper balloon envelope (elongated scaled sphere)
  const balloon = new THREE.Mesh(new THREE.SphereGeometry(5.5, 18, 12), balloonMat);
  balloon.scale.set(0.95, 0.78, 2.35);
  balloon.position.y = 6.2;
  g.add(balloon);

  const band = new THREE.Mesh(new THREE.CylinderGeometry(5.22, 5.22, 2.8, 18, 1, true), stripeMat);
  band.rotation.x = Math.PI / 2;
  band.position.y = 6.2;
  g.add(band);

  // Tail fins
  const finTop = new THREE.Mesh(new THREE.BoxGeometry(0.45, 4.4, 4.2), hullMat);
  finTop.position.set(0, 8.8, 10.2);
  const finL = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.4, 3.8), hullMat);
  finL.position.set(-4.5, 6.2, 10.2);
  const finR = finL.clone();
  finR.position.x = 4.5;
  g.add(finTop, finL, finR);

  // Lower cabin deck (drop bay)
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(4.2, 2.7, 11.5), hullMat);
  cabin.position.y = 0;
  g.add(cabin);

  const windshield = new THREE.Mesh(new THREE.BoxGeometry(3.7, 1.1, 0.35), glowMat);
  windshield.position.set(0, 0.35, -5.7);
  g.add(windshield);

  // Struts
  for (const sx of [-1.7, 1.7]) {
    for (const sz of [-3.2, 3.2]) {
      const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 4.0, 6), stripeMat);
      strut.position.set(sx, 2.8, sz);
      g.add(strut);
    }
  }

  // Twin side jet turbines
  for (const sx of [-3.3, 3.3]) {
    const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.05, 4.2, 12), hullMat);
    pod.rotation.x = Math.PI / 2;
    pod.position.set(sx, 0.2, 1.2);
    const thruster = new THREE.Mesh(new THREE.CircleGeometry(0.82, 12), glowMat);
    thruster.position.set(sx, 0.2, 3.35);
    g.add(pod, thruster);
  }

  return g;
}

export function createChestMesh(): { group: THREE.Group; lid: THREE.Group; glow: THREE.Mesh } {
  const group = new THREE.Group();
  const goldMat = new THREE.MeshStandardMaterial({
    color: '#f5b800',
    emissive: '#b45309',
    emissiveIntensity: 0.32,
    roughness: 0.26,
    metalness: 0.72,
  });
  const woodMat = new THREE.MeshStandardMaterial({ color: '#854d0e', roughness: 0.65, metalness: 0.15 });
  const latchMat = new THREE.MeshStandardMaterial({ color: '#fef08a', roughness: 0.2, metalness: 0.85 });

  const base = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.56, 0.76), woodMat);
  base.position.y = 0.28;
  base.castShadow = true;
  const trim = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.12, 0.8), goldMat);
  trim.position.y = 0.52;
  const trimB = trim.clone();
  trimB.position.y = 0.06;
  const latch = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.22, 0.12), latchMat);
  latch.position.set(0, 0.54, -0.4);
  group.add(base, trim, trimB, latch);

  const lid = new THREE.Group();
  lid.position.set(0, 0.56, 0.38);
  const lidBox = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.28, 0.78), goldMat);
  lidBox.position.set(0, 0.14, -0.38);
  lidBox.castShadow = true;
  lid.add(lidBox);
  group.add(lid);

  const glow = new THREE.Mesh(
    new THREE.CylinderGeometry(0.42, 0.62, 2.2, 10, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0xfde047,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  glow.position.y = 1.1;
  group.add(glow);

  return { group, lid, glow };
}

export function createSupplyDropMesh(): { group: THREE.Group; chute: THREE.Group; beacon: THREE.Mesh } {
  const group = new THREE.Group();
  const crateMat = new THREE.MeshStandardMaterial({ color: '#0284c7', roughness: 0.35, metalness: 0.55 });
  const trimMat = new THREE.MeshStandardMaterial({ color: '#fbbf24', roughness: 0.3, metalness: 0.7 });

  const box = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.5, 1.6), crateMat);
  box.position.y = 0.75;
  box.castShadow = true;
  const band1 = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.24, 1.68), trimMat);
  band1.position.y = 0.75;
  const top = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.2, 1.72), trimMat);
  top.position.y = 1.48;
  group.add(box, band1, top);

  const chute = new THREE.Group();
  const canopy = new THREE.Mesh(
    new THREE.SphereGeometry(2.6, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.52),
    new THREE.MeshStandardMaterial({ color: '#f5b800', roughness: 0.65, side: THREE.DoubleSide }),
  );
  canopy.position.y = 4.2;
  chute.add(canopy);
  for (const [cx, cz] of [[-1.6, -1.6], [1.6, -1.6], [-1.6, 1.6], [1.6, 1.6]]) {
    const cord = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.03, 3.2, 4),
      new THREE.MeshBasicMaterial({ color: 0xe2e8f0 }),
    );
    cord.position.set(cx * 0.45, 2.8, cz * 0.45);
    cord.rotation.z = cx > 0 ? -0.35 : 0.35;
    cord.rotation.x = cz > 0 ? 0.35 : -0.35;
    chute.add(cord);
  }
  group.add(chute);

  const beacon = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.5, 48, 8, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.2,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  beacon.position.y = 24;
  group.add(beacon);

  return { group, chute, beacon };
}

export function createRebootVanMesh(): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.38, metalness: 0.35 });
  const stripeMat = new THREE.MeshStandardMaterial({ color: '#0284c7', roughness: 0.3, metalness: 0.5 });
  const glowMat = new THREE.MeshStandardMaterial({
    color: '#22d3ee',
    emissive: '#22d3ee',
    emissiveIntensity: 1.2,
    roughness: 0.15,
  });
  const wheelMat = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.85 });

  const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.3, 1.8, 4.6), bodyMat);
  chassis.position.y = 1.25;
  chassis.castShadow = true;
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.36, 0.45, 4.64), stripeMat);
  stripe.position.y = 1.1;
  const holoPad = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.05, 0.25, 14), stripeMat);
  holoPad.position.set(0, 2.25, 0.2);
  const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.72, 2.4, 12, 1, true), new THREE.MeshBasicMaterial({
    color: 0x22d3ee,
    transparent: true,
    opacity: 0.26,
    side: THREE.DoubleSide,
    depthWrite: false,
  }));
  beacon.position.set(0, 3.5, 0.2);
  const heart = new THREE.Mesh(new THREE.OctahedronGeometry(0.35, 0), glowMat);
  heart.position.set(0, 3.1, 0.2);
  g.add(chassis, stripe, holoPad, beacon, heart);

  for (const [wx, wz] of [[-1.12, -1.45], [1.12, -1.45], [-1.12, 1.45], [1.12, 1.45]]) {
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.32, 12), wheelMat);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(wx, 0.45, wz);
    g.add(wheel);
  }
  return g;
}

export function createBuildStructureMesh(
  type: BuildPieceType,
  materialType: BuildMaterialType,
  edit: BuildEditVariant,
  textures: TexturePack,
  isPreview = false,
  validPreview = true,
): THREE.Group {
  const g = new THREE.Group();
  const W = BUILD_GRID_SIZE;
  const H = BUILD_HEIGHT_SIZE;
  const T = 0.24;

  let mat: THREE.Material;
  if (isPreview) {
    mat = new THREE.MeshStandardMaterial({
      color: validPreview ? 0x38bdf8 : 0xef4444,
      emissive: validPreview ? 0x0284c7 : 0x991b1b,
      emissiveIntensity: 0.55,
      transparent: true,
      opacity: 0.46,
      depthWrite: false,
      roughness: 0.3,
    });
  } else {
    const tex =
      materialType === 'wood'
        ? textures.woodMap
        : materialType === 'stone'
          ? textures.stoneMap
          : textures.metalMap;
    mat = new THREE.MeshStandardMaterial({
      map: tex,
      color: 0xffffff,
      roughness: materialType === 'wood' ? 0.78 : materialType === 'stone' ? 0.85 : 0.36,
      metalness: materialType === 'metal' ? 0.72 : 0.05,
    });
  }

  const trimMat = isPreview
    ? mat
    : new THREE.MeshStandardMaterial({
        color: MATERIAL_META[materialType].hex,
        roughness: materialType === 'metal' ? 0.32 : 0.72,
        metalness: materialType === 'metal' ? 0.65 : 0.1,
      });

  const addBox = (w: number, h: number, d: number, x: number, y: number, z: number, useTrim = false) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), useTrim ? trimMat : mat);
    m.position.set(x, y, z);
    if (!isPreview) {
      m.castShadow = true;
      m.receiveShadow = true;
    }
    g.add(m);
  };

  if (type === 'wall') {
    if (edit === 'door') {
      // Solid jambs on left & right + lintel over doorway
      addBox(1.3, H, T, -1.35, H / 2, 0);
      addBox(1.3, H, T, 1.35, H / 2, 0);
      addBox(1.4, H - 2.25, T, 0, 2.25 + (H - 2.25) / 2, 0);
      addBox(1.5, 0.14, T + 0.06, 0, 2.25, 0, true);
    } else if (edit === 'window') {
      addBox(1.3, H, T, -1.35, H / 2, 0);
      addBox(1.3, H, T, 1.35, H / 2, 0);
      addBox(1.4, 1.1, T, 0, 0.55, 0);
      addBox(1.4, 0.9, T, 0, H - 0.45, 0);
      addBox(1.46, 0.12, T + 0.08, 0, 1.1, 0, true);
    } else if (edit === 'arch') {
      addBox(0.75, H, T, -1.62, H / 2, 0);
      addBox(0.75, H, T, 1.62, H / 2, 0);
      addBox(2.5, 0.85, T, 0, H - 0.425, 0);
    } else if (edit === 'half') {
      addBox(W, H * 0.48, T, 0, H * 0.24, 0);
      addBox(W + 0.06, 0.14, T + 0.08, 0, H * 0.48, 0, true);
    } else {
      addBox(W, H, T, 0, H / 2, 0);
      addBox(W + 0.04, 0.16, T + 0.06, 0, H - 0.08, 0, true);
      addBox(0.18, H, T + 0.06, -W / 2 + 0.09, H / 2, 0, true);
      addBox(0.18, H, T + 0.06, W / 2 - 0.09, H / 2, 0, true);
    }
  } else if (type === 'floor') {
    if (edit === 'corner') {
      addBox(W, 0.22, W / 2, 0, 0.11, -W / 4);
      addBox(W / 2, 0.22, W / 2, -W / 4, 0.11, W / 4);
    } else {
      addBox(W, 0.22, W, 0, 0.11, 0);
      addBox(W + 0.04, 0.12, 0.22, 0, 0.14, -W / 2 + 0.11, true);
      addBox(W + 0.04, 0.12, 0.22, 0, 0.14, W / 2 - 0.11, true);
    }
  } else if (type === 'ramp') {
    const inner = new THREE.Group();
    const len = Math.hypot(W, H);
    const slope = Math.atan2(H, W);
    const slab = new THREE.Mesh(new THREE.BoxGeometry(W, 0.22, len), mat);
    slab.position.set(0, H / 2, 0);
    slab.rotation.x = slope;
    if (!isPreview) {
      slab.castShadow = true;
      slab.receiveShadow = true;
    }
    inner.add(slab);
    // Side stringer rails for crisp silhouette
    for (const sx of [-W / 2 + 0.12, W / 2 - 0.12]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.34, len), trimMat);
      rail.position.set(sx, H / 2 + 0.06, 0);
      rail.rotation.x = slope;
      inner.add(rail);
    }
    if (edit === 'rot90') inner.rotation.y = Math.PI / 2;
    else if (edit === 'rot180') inner.rotation.y = Math.PI;
    else if (edit === 'rot270') inner.rotation.y = Math.PI * 1.5;
    g.add(inner);
  } else {
    // roof / pyramid cone
    const coneH = edit === 'half' ? H * 0.45 : H * 0.72;
    const cone = new THREE.Mesh(new THREE.ConeGeometry(W * 0.71, coneH, 4), mat);
    cone.position.y = coneH / 2;
    cone.rotation.y = Math.PI / 4;
    if (!isPreview) {
      cone.castShadow = true;
      cone.receiveShadow = true;
    }
    g.add(cone);
  }

  return g;
}
