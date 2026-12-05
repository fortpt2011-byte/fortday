import * as THREE from 'three';
import type { StaticBoxCollider } from './islandBuilder';
import type {
  BackBlingDef,
  GameModeId,
  StudioMap,
  VehicleKind,
} from './types';

export const ARENA_ELEVATION = 112;

export type BuiltArena = {
  group: THREE.Group;
  colliders: StaticBoxCollider[];
  raycastMeshes: THREE.Object3D[];
  floorY: number;
  boundsHalf: number;
  blueSpawns: Array<{ x: number; y: number; z: number }>;
  redSpawns: Array<{ x: number; y: number; z: number }>;
  chestSpots: Array<{ x: number; y: number; z: number; highTier?: boolean }>;
  lootSpots: Array<{ x: number; y: number; z: number; forceWeaponId?: string; forceMythic?: boolean }>;
  launchPads: Array<{ x: number; y: number; z: number; boostY: number; boostFwd: number }>;
  upgradeBenches: Array<{ x: number; y: number; z: number }>;
  targets: Array<{
    id: string;
    group: THREE.Group;
    baseX: number;
    y: number;
    z: number;
    range: number;
    speed: number;
    phase: number;
    hp: number;
    maxHp: number;
    respawnTimer: number;
  }>;
  flagBluePos?: { x: number; y: number; z: number };
  flagRedPos?: { x: number; y: number; z: number };
};

export function createBackBlingMesh(def: BackBlingDef | undefined): {
  group: THREE.Group;
  capePivot?: THREE.Group;
} {
  const g = new THREE.Group();
  if (!def) return { group: g };
  const mainMat = new THREE.MeshStandardMaterial({
    color: def.color,
    roughness: 0.44,
    metalness: def.shape === 'cape' ? 0.08 : 0.45,
  });
  const accMat = new THREE.MeshStandardMaterial({
    color: def.accent,
    emissive: def.accent,
    emissiveIntensity: def.shape === 'reactor' || def.shape === 'wings' ? 0.72 : 0.28,
    roughness: 0.25,
    metalness: 0.6,
  });

  if (def.shape === 'cape') {
    const clasp = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.09, 0.1), accMat);
    clasp.position.set(0, 1.5, 0.17);
    g.add(clasp);

    const capePivot = new THREE.Group();
    capePivot.position.set(0, 1.48, 0.21);
    const upper = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.48, 0.04), mainMat);
    upper.position.set(0, -0.24, 0.02);
    upper.castShadow = true;
    const lower = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.46, 0.035), mainMat);
    lower.position.set(0, -0.68, 0.06);
    lower.rotation.x = 0.08;
    const hem = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.08, 0.045), accMat);
    hem.position.set(0, -0.9, 0.08);
    capePivot.add(upper, lower, hem);
    g.add(capePivot);
    return { group: g, capePivot };
  }

  if (def.shape === 'wings') {
    const spine = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.36, 0.14), mainMat);
    spine.position.set(0, 1.32, 0.21);
    g.add(spine);
    for (const s of [-1, 1]) {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.28, 0.06), mainMat);
      wing.position.set(s * 0.38, 1.42, 0.27);
      wing.rotation.z = s * 0.36;
      wing.rotation.y = -s * 0.28;
      const tip = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.12, 0.07), accMat);
      tip.position.set(s * 0.48, 1.24, 0.3);
      tip.rotation.z = s * 0.18;
      tip.rotation.y = -s * 0.28;
      g.add(wing, tip);
    }
    return { group: g };
  }

  if (def.shape === 'shield') {
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.24, 0.08, 6), mainMat);
    plate.rotation.x = Math.PI / 2;
    plate.position.set(0, 1.28, 0.23);
    const crest = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), accMat);
    crest.position.set(0, 1.28, 0.28);
    g.add(plate, crest);
    return { group: g };
  }

  if (def.shape === 'reactor') {
    const casing = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.16, 12), mainMat);
    casing.rotation.x = Math.PI / 2;
    casing.position.set(0, 1.28, 0.23);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.032, 8, 16), accMat);
    ring.position.set(0, 1.28, 0.31);
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 10), accMat);
    core.position.set(0, 1.28, 0.3);
    g.add(casing, ring, core);
    return { group: g };
  }

  // Default tactical pack
  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.42, 0.18), mainMat);
  pack.position.set(0, 1.28, 0.22);
  pack.castShadow = true;
  const strap = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.08, 0.2), accMat);
  strap.position.set(0, 1.38, 0.22);
  const core = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.18, 0.2), accMat);
  core.position.set(0, 1.22, 0.23);
  g.add(pack, strap, core);
  return { group: g };
}

export function createVehicleMesh(kind: VehicleKind): { group: THREE.Group; rotor?: THREE.Object3D } {
  const g = new THREE.Group();
  const wheelMat = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.85 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: '#7dd3fc',
    emissive: '#0c4a6e',
    emissiveIntensity: 0.3,
    roughness: 0.15,
    metalness: 0.6,
  });
  const glowMat = new THREE.MeshStandardMaterial({
    color: '#fef08a',
    emissive: '#facc15',
    emissiveIntensity: 0.9,
  });

  if (kind === 'car') {
    const bodyMat = new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.32, metalness: 0.45 });
    const trimMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.48, metalness: 0.5 });
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.72, 4.1), bodyMat);
    chassis.position.y = 0.72;
    chassis.castShadow = true;
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.56, 2.0), trimMat);
    cabin.position.set(0, 1.3, 0.15);
    cabin.castShadow = true;
    const wind = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.46, 2.08), glassMat);
    wind.position.set(0, 1.28, 0.15);
    const spoiler = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.1, 0.38), trimMat);
    spoiler.position.set(0, 1.26, 1.85);
    const hlL = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.16, 0.08), glowMat);
    hlL.position.set(-0.65, 0.78, -2.06);
    const hlR = hlL.clone();
    hlR.position.x = 0.65;
    g.add(chassis, cabin, wind, spoiler, hlL, hlR);
    for (const [wx, wz] of [[-1.02, -1.28], [1.02, -1.28], [-1.02, 1.28], [1.02, 1.28]]) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.28, 12), wheelMat);
      w.rotation.z = Math.PI / 2;
      w.position.set(wx, 0.4, wz);
      g.add(w);
    }
    return { group: g };
  }

  if (kind === 'moto') {
    const bodyMat = new THREE.MeshStandardMaterial({ color: '#06b6d4', roughness: 0.28, metalness: 0.55 });
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.62, 1.9), bodyMat);
    frame.position.set(0, 0.76, 0);
    frame.castShadow = true;
    const cowl = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.45, 0.75), bodyMat);
    cowl.position.set(0, 1.05, -0.58);
    cowl.rotation.x = 0.35;
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.92, 6), wheelMat);
    handle.rotation.z = Math.PI / 2;
    handle.position.set(0, 1.18, -0.58);
    const light = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 0.1), glowMat);
    light.position.set(0, 1.02, -0.96);
    g.add(frame, cowl, handle, light);
    for (const wz of [-0.78, 0.78]) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.22, 12), wheelMat);
      w.rotation.z = Math.PI / 2;
      w.position.set(0, 0.38, wz);
      g.add(w);
    }
    return { group: g };
  }

  if (kind === 'jeep') {
    const bodyMat = new THREE.MeshStandardMaterial({ color: '#4d7c0f', roughness: 0.55, metalness: 0.28 });
    const cageMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.5, metalness: 0.6 });
    const hull = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.9, 4.2), bodyMat);
    hull.position.y = 0.92;
    hull.castShadow = true;
    const roof = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.14, 2.3), cageMat);
    roof.position.set(0, 2.05, 0.3);
    const wind = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.62, 0.12), glassMat);
    wind.position.set(0, 1.66, -0.78);
    for (const [px, pz] of [[-0.92, -0.78], [0.92, -0.78], [-0.92, 1.38], [0.92, 1.38]]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.8, 6), cageMat);
      post.position.set(px, 1.68, pz);
      g.add(post);
    }
    const spare = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.26, 12), wheelMat);
    spare.rotation.x = Math.PI / 2;
    spare.position.set(0, 1.05, 2.2);
    g.add(hull, roof, wind, spare);
    for (const [wx, wz] of [[-1.12, -1.35], [1.12, -1.35], [-1.12, 1.35], [1.12, 1.35]]) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.52, 0.38, 12), wheelMat);
      w.rotation.z = Math.PI / 2;
      w.position.set(wx, 0.52, wz);
      g.add(w);
    }
    return { group: g };
  }

  if (kind === 'boat') {
    const hullMat = new THREE.MeshStandardMaterial({ color: '#0284c7', roughness: 0.3, metalness: 0.4 });
    const deckMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.45 });
    const hull = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.72, 4.4), hullMat);
    hull.position.y = 0.42;
    hull.castShadow = true;
    const bow = new THREE.Mesh(new THREE.ConeGeometry(1.45, 1.7, 4), hullMat);
    bow.rotation.x = -Math.PI / 2;
    bow.rotation.y = Math.PI / 4;
    bow.position.set(0, 0.48, -2.95);
    const deck = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.22, 3.6), deckMat);
    deck.position.set(0, 0.84, 0.15);
    const screen = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.52, 0.14), glassMat);
    screen.position.set(0, 1.18, -0.65);
    screen.rotation.x = -0.35;
    const motor = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.78, 0.52), wheelMat);
    motor.position.set(0, 0.88, 2.32);
    g.add(hull, bow, deck, screen, motor);
    return { group: g };
  }

  // Helicopter (Tactical Battle Royale Sky-Copter)
  const heliMat = new THREE.MeshStandardMaterial({ color: '#f5b800', roughness: 0.34, metalness: 0.48 });
  const darkMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.48, metalness: 0.6 });
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.45, 3.6), heliMat);
  cabin.position.y = 1.35;
  cabin.castShadow = true;
  const nose = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.05, 1.2), glassMat);
  nose.position.set(0, 1.28, -1.95);
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.52, 4.4), darkMat);
  tail.position.set(0, 1.55, 3.6);
  const tailFin = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.4, 0.8), heliMat);
  tailFin.position.set(0, 2.0, 5.5);
  for (const sx of [-1.0, 1.0]) {
    const skid = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 3.8), darkMat);
    skid.position.set(sx, 0.12, -0.1);
    const strutF = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.72, 6), darkMat);
    strutF.position.set(sx * 0.85, 0.48, -0.95);
    const strutB = strutF.clone();
    strutB.position.z = 0.85;
    g.add(skid, strutF, strutB);
  }
  const rotor = new THREE.Group();
  rotor.position.set(0, 2.38, 0);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.4, 8), darkMat);
  mast.position.y = -0.15;
  const bladeA = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.06, 0.28), darkMat);
  const bladeB = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.06, 7.2), darkMat);
  rotor.add(mast, bladeA, bladeB);
  g.add(cabin, nose, tail, tailFin, rotor);
  return { group: g, rotor };
}

export function createTrainMesh(): THREE.Group {
  const g = new THREE.Group();
  const locoMat = new THREE.MeshStandardMaterial({ color: '#1b365d', roughness: 0.35, metalness: 0.55 });
  const goldMat = new THREE.MeshStandardMaterial({ color: '#f5b800', roughness: 0.3, metalness: 0.6 });
  const deckMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.6, metalness: 0.45 });
  const glowMat = new THREE.MeshStandardMaterial({
    color: '#38bdf8',
    emissive: '#38bdf8',
    emissiveIntensity: 1.3,
  });

  // Locomotive engine
  const engine = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.6, 8.2), locoMat);
  engine.position.set(0, 1.5, 0);
  engine.castShadow = true;
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(3.52, 0.45, 8.3), goldMat);
  stripe.position.set(0, 1.55, 0);
  const cab = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.9, 2.4), glowMat);
  cab.position.set(0, 2.35, -2.5);
  const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.2, 10), glowMat);
  lamp.rotation.x = Math.PI / 2;
  lamp.position.set(0, 1.55, -4.15);
  g.add(engine, stripe, cab, lamp);

  // Two open tactical loot flatbed carriages behind engine
  for (let c = 1; c <= 2; c++) {
    const cz = c * 8.6;
    const flat = new THREE.Mesh(new THREE.BoxGeometry(3.3, 1.0, 7.2), deckMat);
    flat.position.set(0, 0.7, cz);
    flat.castShadow = true;
    flat.receiveShadow = true;
    const railL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.85, 7.2), goldMat);
    railL.position.set(-1.55, 1.45, cz);
    const railR = railL.clone();
    railR.position.x = 1.55;
    const lootBox = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.9, 1.0), goldMat);
    lootBox.position.set(0, 1.65, cz);
    const coupler = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.35, 1.8), deckMat);
    coupler.position.set(0, 0.7, cz - 4.3);
    g.add(flat, railL, railR, lootBox, coupler);
  }
  return g;
}

export function createLaunchPadMesh(): THREE.Group {
  const g = new THREE.Group();
  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(1.85, 2.15, 0.28, 12),
    new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.4, metalness: 0.7 }),
  );
  base.position.y = 0.14;
  const pad = new THREE.Mesh(
    new THREE.CylinderGeometry(1.42, 1.42, 0.16, 12),
    new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: '#0284c7',
      emissiveIntensity: 1.1,
      roughness: 0.2,
    }),
  );
  pad.position.y = 0.28;
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(1.56, 0.09, 6, 18),
    new THREE.MeshBasicMaterial({ color: 0xfacc15 }),
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.34;
  g.add(base, pad, ring);
  return g;
}

export function createUpgradeBenchMesh(): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(2.1, 1.0, 1.05),
    new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.45, metalness: 0.65 }),
  );
  body.position.y = 0.5;
  body.castShadow = true;
  const top = new THREE.Mesh(
    new THREE.BoxGeometry(2.2, 0.12, 1.15),
    new THREE.MeshStandardMaterial({ color: '#f5b800', roughness: 0.3, metalness: 0.7 }),
  );
  top.position.y = 1.04;
  const holo = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.32, 0),
    new THREE.MeshStandardMaterial({
      color: '#a855f7',
      emissive: '#9333ea',
      emissiveIntensity: 1.25,
      roughness: 0.15,
    }),
  );
  holo.position.set(0, 1.72, 0);
  const screen = new THREE.Mesh(
    new THREE.BoxGeometry(1.4, 0.65, 0.08),
    new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: '#0284c7',
      emissiveIntensity: 0.9,
    }),
  );
  screen.position.set(0, 1.48, -0.45);
  g.add(body, top, holo, screen);
  return g;
}

export function createVaultDoorMesh(): { group: THREE.Group; door: THREE.Mesh; light: THREE.MeshStandardMaterial } {
  const group = new THREE.Group();
  const frameMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.45, metalness: 0.78 });
  const doorMat = new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.32, metalness: 0.85 });
  const light = new THREE.MeshStandardMaterial({
    color: '#ef4444',
    emissive: '#ef4444',
    emissiveIntensity: 1.4,
  });
  const frame = new THREE.Mesh(new THREE.BoxGeometry(4.2, 3.6, 1.2), frameMat);
  frame.position.y = 1.8;
  const door = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.35, 0.45, 12), doorMat);
  door.rotation.x = Math.PI / 2;
  door.position.set(0, 1.65, 0.55);
  const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.09, 6, 12), new THREE.MeshStandardMaterial({ color: '#f5b800', metalness: 0.8, roughness: 0.25 }));
  wheel.position.set(0, 0, 0.28);
  door.add(wheel);
  const beacon = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.26, 0.25), light);
  beacon.position.set(0, 3.25, 0.62);
  group.add(frame, door, beacon);
  return { group, door, light };
}

export function createZiplineVisual(
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
): THREE.Group {
  const g = new THREE.Group();
  const poleMat = new THREE.MeshStandardMaterial({ color: '#f5b800', roughness: 0.4, metalness: 0.65 });
  for (const [px, py, pz] of [[ax, ay, az], [bx, by, bz]]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.26, 5.2, 8), poleMat);
    pole.position.set(px, py + 2.6, pz);
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.55, 0.07, 6, 12),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8 }),
    );
    ring.position.set(px, py + 4.9, pz);
    g.add(pole, ring);
  }
  const lineGeo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(ax, ay + 4.9, az),
    new THREE.Vector3(bx, by + 4.9, bz),
  ]);
  const line = new THREE.Line(lineGeo, new THREE.LineBasicMaterial({ color: 0x38bdf8 }));
  g.add(line);
  return g;
}

export function createTargetDummyMesh(): THREE.Group {
  const g = new THREE.Group();
  const post = new THREE.Mesh(
    new THREE.CylinderGeometry(0.12, 0.22, 1.0, 8),
    new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.6 }),
  );
  post.position.y = 0.5;
  const board = new THREE.Mesh(
    new THREE.BoxGeometry(0.92, 1.15, 0.18),
    new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.4 }),
  );
  board.position.y = 1.42;
  const ring = new THREE.Mesh(
    new THREE.BoxGeometry(0.58, 0.72, 0.21),
    new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.4 }),
  );
  ring.position.y = 1.42;
  const bull = new THREE.Mesh(
    new THREE.SphereGeometry(0.18, 10, 10),
    new THREE.MeshStandardMaterial({ color: '#facc15', emissive: '#f59e0b', emissiveIntensity: 0.6 }),
  );
  bull.position.set(0, 1.55, 0.05);
  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.24, 10, 10),
    new THREE.MeshStandardMaterial({ color: '#38bdf8', emissive: '#0284c7', emissiveIntensity: 0.5 }),
  );
  head.position.set(0, 2.25, 0);
  g.add(post, board, ring, bull, head);
  return g;
}

export function createFlagMesh(colorHex: number): THREE.Group {
  const g = new THREE.Group();
  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(1.15, 1.35, 0.25, 14),
    new THREE.MeshStandardMaterial({ color: colorHex, emissive: colorHex, emissiveIntensity: 0.55 }),
  );
  base.position.y = 0.12;
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.08, 4.2, 8),
    new THREE.MeshStandardMaterial({ color: '#f8fafc', metalness: 0.7, roughness: 0.25 }),
  );
  pole.position.y = 2.2;
  const cloth = new THREE.Mesh(
    new THREE.BoxGeometry(1.75, 1.0, 0.08),
    new THREE.MeshStandardMaterial({ color: colorHex, emissive: colorHex, emissiveIntensity: 0.45 }),
  );
  cloth.position.set(0.92, 3.65, 0);
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.36, 16, 8, 1, true),
    new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide }),
  );
  beam.position.y = 8;
  g.add(base, pole, cloth, beam);
  return g;
}

export function createNpcMesh(color: string): THREE.Group {
  const g = new THREE.Group();
  const jacketMat = new THREE.MeshStandardMaterial({ color, roughness: 0.44, metalness: 0.22 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: '#162235', roughness: 0.68, metalness: 0.1 });
  const bootMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.55, metalness: 0.25 });
  const skinMat = new THREE.MeshStandardMaterial({ color: '#dca984', roughness: 0.62, metalness: 0.04 });
  const hairMat = new THREE.MeshStandardMaterial({ color: '#1f1b18', roughness: 0.72 });
  const accentMat = new THREE.MeshStandardMaterial({ color: '#f5b800', roughness: 0.32, metalness: 0.55 });
  const glowMat = new THREE.MeshStandardMaterial({ color: '#38bdf8', emissive: '#0ea5e9', emissiveIntensity: 0.85, roughness: 0.2 });

  // Sculpted legs & tactical boots
  for (const s of [-1, 1] as const) {
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.082, 0.54, 5, 10), pantsMat);
    leg.position.set(s * 0.115, 0.44, 0);
    leg.castShadow = true;
    const boot = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.12, 4, 8), bootMat);
    boot.rotation.x = Math.PI * 0.48;
    boot.position.set(s * 0.115, 0.075, -0.035);
    const knee = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 6), bootMat);
    knee.scale.set(1, 0.9, 0.7);
    knee.position.set(s * 0.115, 0.44, -0.055);
    g.add(leg, boot, knee);
  }

  // Tapered athletic torso + belt + collar
  const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.175, 0.16, 12), pantsMat);
  pelvis.scale.set(1.12, 1, 0.76);
  pelvis.position.y = 0.82;
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.205, 0.205, 0.065, 12), bootMat);
  belt.scale.set(1.08, 1, 0.78);
  belt.position.y = 0.91;
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.055, 0.04), accentMat);
  buckle.position.set(0, 0.91, -0.155);
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.255, 0.19, 0.54, 14), jacketMat);
  torso.scale.set(1.08, 1, 0.72);
  torso.position.y = 1.19;
  torso.castShadow = true;
  const badge = new THREE.Mesh(new THREE.OctahedronGeometry(0.045, 0), glowMat);
  badge.position.set(0, 1.25, -0.185);
  g.add(pelvis, belt, buckle, torso, badge);

  // Articulated shoulders, arms & gloved hands
  for (const s of [-1, 1] as const) {
    const pad = new THREE.Mesh(new THREE.SphereGeometry(0.092, 10, 8), accentMat);
    pad.scale.set(1.1, 0.8, 1);
    pad.position.set(s * 0.285, 1.38, 0);
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.056, 0.42, 4, 8), jacketMat);
    arm.position.set(s * 0.305, 1.12, -0.01);
    arm.rotation.z = s * 0.12;
    arm.castShadow = true;
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 8), bootMat);
    hand.position.set(s * 0.335, 0.87, -0.02);
    g.add(pad, arm, hand);
  }

  // Neck, oval human head, hair cap, eyes, nose & comms headset
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.078, 0.12, 10), skinMat);
  neck.position.y = 1.49;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.145, 14, 12), skinMat);
  head.scale.set(0.92, 1.14, 0.96);
  head.position.y = 1.67;
  head.castShadow = true;
  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.152, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56),
    hairMat,
  );
  hair.scale.set(0.96, 1.05, 1.04);
  hair.position.set(0, 1.69, 0.012);
  const eyeMat = new THREE.MeshBasicMaterial({ color: '#0f172a' });
  for (const s of [-1, 1] as const) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.016, 6, 6), eyeMat);
    eye.position.set(s * 0.048, 1.68, -0.132);
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.025, 10), accentMat);
    cup.rotation.z = Math.PI / 2;
    cup.position.set(s * 0.142, 1.67, 0);
    g.add(eye, cup);
  }
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.042, 6), skinMat);
  nose.rotation.x = -Math.PI * 0.45;
  nose.position.set(0, 1.65, -0.145);
  const visor = new THREE.Mesh(
    new THREE.CylinderGeometry(0.138, 0.138, 0.048, 14, 1, true, Math.PI * 0.72, Math.PI * 0.56),
    new THREE.MeshStandardMaterial({ color: '#38bdf8', emissive: '#0284c7', emissiveIntensity: 0.7, transparent: true, opacity: 0.65, side: THREE.DoubleSide }),
  );
  visor.position.set(0, 1.685, -0.01);
  g.add(neck, head, hair, nose, visor);

  // Floating contract marker crystal above head
  const icon = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.22, 0),
    new THREE.MeshBasicMaterial({ color: 0xfacc15 }),
  );
  icon.position.set(0, 2.38, 0);
  g.add(icon);
  return g;
}

/**
 * Builds dedicated high-altitude sky arenas for non-island modes (Box Fights, 1v1 Build,
 * TDM, CTF, Training Ground, Creative, and user-created FORTDAY Studios maps).
 */
export function buildDedicatedArena(modeId: GameModeId, customMap?: StudioMap): BuiltArena {
  const group = new THREE.Group();
  const colliders: StaticBoxCollider[] = [];
  const raycastMeshes: THREE.Object3D[] = [];
  const blueSpawns: Array<{ x: number; y: number; z: number }> = [];
  const redSpawns: Array<{ x: number; y: number; z: number }> = [];
  const chestSpots: Array<{ x: number; y: number; z: number; highTier?: boolean }> = [];
  const lootSpots: Array<{ x: number; y: number; z: number; forceWeaponId?: string; forceMythic?: boolean }> = [];
  const launchPads: Array<{ x: number; y: number; z: number; boostY: number; boostFwd: number }> = [];
  const upgradeBenches: Array<{ x: number; y: number; z: number }> = [];
  const targets: BuiltArena['targets'] = [];
  const y0 = ARENA_ELEVATION;

  const floorThemeColors: Record<string, number> = {
    grass: 0x3f8f46,
    concrete: 0x475569,
    sand: 0xc9a86b,
    snow: 0xdbeafe,
    volcanic: 0x3b2f2f,
  };

  const addBox = (
    w: number,
    h: number,
    d: number,
    x: number,
    by: number,
    z: number,
    color: number,
    opts: { isFloor?: boolean; collider?: boolean; metalness?: number; roughness?: number; emissive?: number; opacity?: number } = {},
  ) => {
    const mat = new THREE.MeshStandardMaterial({
      color,
      roughness: opts.roughness ?? 0.65,
      metalness: opts.metalness ?? 0.25,
      emissive: opts.emissive ?? 0x000000,
      emissiveIntensity: opts.emissive ? 0.45 : 0,
      transparent: opts.opacity !== undefined,
      opacity: opts.opacity ?? 1,
    });
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, by + h / 2, z);
    m.receiveShadow = true;
    m.castShadow = !opts.isFloor && (opts.opacity ?? 1) > 0.8;
    group.add(m);
    if (opts.collider !== false) {
      colliders.push({
        minX: x - w / 2,
        maxX: x + w / 2,
        minY: by,
        maxY: by + h,
        minZ: z - d / 2,
        maxZ: z + d / 2,
        isRoofOrFloor: opts.isFloor,
      });
      raycastMeshes.push(m);
    }
    return m;
  };

  const addGridLines = (size: number, step: number, color: number) => {
    const grid = new THREE.GridHelper(size, Math.round(size / step), color, color);
    grid.position.set(0, y0 + 0.04, 0);
    (grid.material as THREE.Material).transparent = true;
    (grid.material as THREE.Material).opacity = 0.26;
    group.add(grid);
  };

  let boundsHalf = 36;
  let flagBluePos: { x: number; y: number; z: number } | undefined;
  let flagRedPos: { x: number; y: number; z: number } | undefined;

  if (customMap) {
    boundsHalf = 52;
    const fCol = floorThemeColors[customMap.rules.floorTheme] ?? 0x475569;
    addBox(108, 1.6, 108, 0, y0 - 1.6, 0, fCol, { isFloor: true, roughness: 0.78 });
    addGridLines(104, 4, 0x38bdf8);
    // Low neon arena perimeter bumper
    addBox(108, 1.4, 0.8, 0, y0, -54, 0x1e293b, { emissive: 0x0ea5e9 });
    addBox(108, 1.4, 0.8, 0, y0, 54, 0x1e293b, { emissive: 0x0ea5e9 });
    addBox(0.8, 1.4, 108, -54, y0, 0, 0x1e293b, { emissive: 0x0ea5e9 });
    addBox(0.8, 1.4, 108, 54, y0, 0, 0x1e293b, { emissive: 0x0ea5e9 });

    customMap.objects.forEach((obj, idx) => {
      const wx = obj.gx * 4;
      const wz = obj.gz * 4;
      const wy = y0 + obj.gy * 3.2;
      const rot = (obj.rot % 4) * (Math.PI / 2);
      const isRotZ = obj.rot % 2 === 1;
      if (obj.kind === 'wall') {
        addBox(isRotZ ? 0.5 : 4, 3.2, isRotZ ? 4 : 0.5, wx, wy, wz, 0x334155);
      } else if (obj.kind === 'floor') {
        addBox(4, 0.35, 4, wx, wy, wz, 0x64748b, { isFloor: true });
      } else if (obj.kind === 'ramp') {
        const ramp = new THREE.Mesh(
          new THREE.BoxGeometry(4, 0.32, 5.12),
          new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.72 }),
        );
        ramp.position.set(wx, wy + 1.6, wz);
        ramp.rotation.y = rot;
        ramp.rotation.x = Math.atan2(3.2, 4);
        group.add(ramp);
        addBox(3.6, 1.5, 3.6, wx, wy, wz, 0xb45309, { isFloor: true, opacity: 0.01 });
      } else if (obj.kind === 'tower') {
        addBox(4, 6.4, 4, wx, wy, wz, 0x1e3a5f);
        addBox(4.4, 0.35, 4.4, wx, wy + 6.4, wz, 0xf5b800, { isFloor: true });
      } else if (obj.kind === 'crate') {
        addBox(2.2, 2.0, 2.2, wx, wy, wz, 0x9a6b3b);
      } else if (obj.kind === 'chest') {
        chestSpots.push({ x: wx, y: wy, z: wz, highTier: true });
      } else if (obj.kind === 'launch_pad') {
        launchPads.push({ x: wx, y: wy, z: wz, boostY: 22, boostFwd: 14 });
      } else if (obj.kind === 'upgrade_bench') {
        upgradeBenches.push({ x: wx, y: wy, z: wz });
      } else if (obj.kind === 'target') {
        const tg = createTargetDummyMesh();
        tg.position.set(wx, wy, wz);
        group.add(tg);
        targets.push({ id: `st_${idx}`, group: tg, baseX: wx, y: wy, z: wz, range: 3.5, speed: 1.6, phase: idx, hp: 100, maxHp: 100, respawnTimer: 0 });
      } else if (obj.kind === 'spawn_blue') {
        blueSpawns.push({ x: wx, y: wy + 0.1, z: wz });
      } else if (obj.kind === 'spawn_red') {
        redSpawns.push({ x: wx, y: wy + 0.1, z: wz });
      } else if (obj.kind === 'flag_blue') {
        flagBluePos = { x: wx, y: wy, z: wz };
      } else if (obj.kind === 'flag_red') {
        flagRedPos = { x: wx, y: wy, z: wz };
      } else if (obj.kind === 'tree') {
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.46, 3.2, 7), new THREE.MeshStandardMaterial({ color: 0x6b4423 }));
        trunk.position.set(wx, wy + 1.6, wz);
        const crown = new THREE.Mesh(new THREE.ConeGeometry(2.2, 4.8, 7), new THREE.MeshStandardMaterial({ color: 0x2e8b44 }));
        crown.position.set(wx, wy + 4.8, wz);
        group.add(trunk, crown);
        colliders.push({ minX: wx - 0.6, maxX: wx + 0.6, minY: wy, maxY: wy + 4, minZ: wz - 0.6, maxZ: wz + 0.6 });
      } else if (obj.kind === 'rock') {
        const rk = new THREE.Mesh(new THREE.DodecahedronGeometry(1.5, 0), new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.9 }));
        rk.position.set(wx, wy + 0.9, wz);
        group.add(rk);
        colliders.push({ minX: wx - 1.3, maxX: wx + 1.3, minY: wy, maxY: wy + 2.0, minZ: wz - 1.3, maxZ: wz + 1.3 });
      }
    });

    if (blueSpawns.length === 0) blueSpawns.push({ x: 0, y: y0 + 0.1, z: 24 });
    if (redSpawns.length === 0) {
      redSpawns.push({ x: -12, y: y0 + 0.1, z: -20 }, { x: 12, y: y0 + 0.1, z: -20 }, { x: 0, y: y0 + 0.1, z: -26 });
    }
    return { group, colliders, raycastMeshes, floorY: y0, boundsHalf, blueSpawns, redSpawns, chestSpots, lootSpots, launchPads, upgradeBenches, targets, flagBluePos, flagRedPos };
  }

  if (modeId === 'box_fights') {
    boundsHalf = 14;
    const S = 28;
    addBox(S, 1.4, S, 0, y0 - 1.4, 0, 0x1e293b, { isFloor: true });
    addGridLines(S, 4, 0x38bdf8);
    // Enclosed glowing Box Fight chamber walls
    addBox(S, 10, 0.8, 0, y0, -S / 2, 0x0f172a, { emissive: 0x0284c7 });
    addBox(S, 10, 0.8, 0, y0, S / 2, 0x0f172a, { emissive: 0x0284c7 });
    addBox(0.8, 10, S, -S / 2, y0, 0, 0x0f172a, { emissive: 0x9333ea });
    addBox(0.8, 10, S, S / 2, y0, 0, 0x0f172a, { emissive: 0x9333ea });
    addBox(S, 0.4, S, 0, y0 + 10, 0, 0x38bdf8, { opacity: 0.16, collider: false });
    // Tactical cover blocks inside
    for (const [cx, cz] of [[-5, 0], [5, 0], [0, -5], [0, 5]]) {
      addBox(2.2, 2.2, 2.2, cx, y0, cz, 0x475569);
    }
    blueSpawns.push({ x: 0, y: y0 + 0.1, z: 10 });
    redSpawns.push({ x: 0, y: y0 + 0.1, z: -10 }, { x: -9, y: y0 + 0.1, z: -8 }, { x: 9, y: y0 + 0.1, z: -8 });
    chestSpots.push({ x: 0, y: y0, z: 0, highTier: true });
  } else if (modeId === 'build_1v1') {
    boundsHalf = 36;
    addBox(76, 1.6, 76, 0, y0 - 1.6, 0, 0x0f172a, { isFloor: true, metalness: 0.55, roughness: 0.35 });
    addGridLines(72, 4, 0xf5b800);
    // Central neon 1v1 start pad + twin facing ramps
    addBox(12, 0.25, 16, 0, y0, 0, 0x1e293b, { isFloor: true, emissive: 0xf5b800 });
    for (const dir of [-1, 1]) {
      const ramp = new THREE.Mesh(
        new THREE.BoxGeometry(4, 0.28, 5.12),
        new THREE.MeshStandardMaterial({ color: dir === 1 ? 0x0ea5e9 : 0xef4444, roughness: 0.35 }),
      );
      ramp.position.set(dir * 2.2, y0 + 1.6, dir * 2.2);
      ramp.rotation.x = dir * Math.atan2(3.2, 4);
      group.add(ramp);
    }
    addBox(76, 1.2, 0.8, 0, y0, -38, 0xf5b800);
    addBox(76, 1.2, 0.8, 0, y0, 38, 0xf5b800);
    addBox(0.8, 1.2, 76, -38, y0, 0, 0x38bdf8);
    addBox(0.8, 1.2, 76, 38, y0, 0, 0x38bdf8);
    blueSpawns.push({ x: 0, y: y0 + 0.25, z: 12 });
    redSpawns.push({ x: 0, y: y0 + 0.25, z: -12 });
    upgradeBenches.push({ x: -10, y: y0, z: 12 });
    launchPads.push({ x: 14, y: y0, z: 14, boostY: 22, boostFwd: 12 }, { x: -14, y: y0, z: -14, boostY: 22, boostFwd: 12 });
  } else if (modeId === 'tdm' || modeId === 'ctf') {
    boundsHalf = 44;
    addBox(92, 1.6, 92, 0, y0 - 1.6, 0, 0x334155, { isFloor: true });
    addGridLines(88, 4, 0x94a3b8);
    // Blue base fort (south, +Z)
    addBox(22, 4.2, 1.2, 0, y0, 30, 0x0284c7);
    addBox(6, 5.2, 6, -15, y0, 28, 0x0369a1, { isFloor: true });
    addBox(6, 5.2, 6, 15, y0, 28, 0x0369a1, { isFloor: true });
    // Red base fort (north, -Z)
    addBox(22, 4.2, 1.2, 0, y0, -30, 0xdc2626);
    addBox(6, 5.2, 6, -15, y0, -28, 0xb91c1c, { isFloor: true });
    addBox(6, 5.2, 6, 15, y0, -28, 0xb91c1c, { isFloor: true });
    // Central tactical plaza & side lanes
    addBox(12, 3.2, 12, 0, y0, 0, 0x1e293b, { isFloor: true });
    addBox(3.5, 2.8, 12, -24, y0, 0, 0x475569);
    addBox(3.5, 2.8, 12, 24, y0, 0, 0x475569);
    addBox(10, 2.4, 2.4, -12, y0, 14, 0x475569);
    addBox(10, 2.4, 2.4, 12, y0, -14, 0x475569);
    addBox(92, 2.4, 0.8, 0, y0, -46, 0xdc2626);
    addBox(92, 2.4, 0.8, 0, y0, 46, 0x0284c7);
    addBox(0.8, 2.4, 92, -46, y0, 0, 0x1e293b);
    addBox(0.8, 2.4, 92, 46, y0, 0, 0x1e293b);

    blueSpawns.push({ x: 0, y: y0 + 0.1, z: 36 }, { x: -10, y: y0 + 0.1, z: 36 }, { x: 10, y: y0 + 0.1, z: 36 });
    redSpawns.push({ x: 0, y: y0 + 0.1, z: -36 }, { x: -10, y: y0 + 0.1, z: -36 }, { x: 10, y: y0 + 0.1, z: -36 });
    launchPads.push({ x: -28, y: y0, z: 22, boostY: 20, boostFwd: 16 }, { x: 28, y: y0, z: -22, boostY: 20, boostFwd: 16 });
    chestSpots.push({ x: 0, y: y0 + 3.2, z: 0, highTier: true }, { x: -24, y: y0, z: 10 }, { x: 24, y: y0, z: -10 });
    upgradeBenches.push({ x: -18, y: y0, z: 38 });
    if (modeId === 'ctf') {
      flagBluePos = { x: 0, y: y0, z: 34 };
      flagRedPos = { x: 0, y: y0, z: -34 };
    }
  } else {
    // Training Ground & Creative default island sandbox
    boundsHalf = 48;
    addBox(100, 1.6, 100, 0, y0 - 1.6, 0, modeId === 'training' ? 0x3b4d3e : 0x3f8f46, { isFloor: true, roughness: 0.8 });
    addGridLines(96, 4, 0xfacc15);
    addBox(100, 1.5, 0.8, 0, y0, -50, 0x1e293b, { emissive: 0x38bdf8 });
    addBox(100, 1.5, 0.8, 0, y0, 50, 0x1e293b, { emissive: 0x38bdf8 });
    addBox(0.8, 1.5, 100, -50, y0, 0, 0x1e293b, { emissive: 0x38bdf8 });
    addBox(0.8, 1.5, 100, 50, y0, 0, 0x1e293b, { emissive: 0x38bdf8 });

    // Shooting gallery lane backstop
    addBox(44, 6, 1.2, 0, y0, -32, 0x1e293b);
    addBox(44, 0.4, 1.4, 0, y0 + 6, -32, 0xf5b800, { collider: false });

    // 8 moving target dummies at varying distances & speeds
    const dummyRows: Array<[number, number, number, number]> = [
      [-14, -8, 4, 1.2],
      [-4, -10, 5, 1.8],
      [6, -12, 5, 2.2],
      [15, -14, 4, 1.5],
      [-12, -20, 6, 2.5],
      [0, -22, 8, 2.9],
      [12, -24, 6, 2.1],
      [0, -28, 10, 3.2],
    ];
    dummyRows.forEach(([tx, tz, range, speed], i) => {
      const tg = createTargetDummyMesh();
      tg.position.set(tx, y0, tz);
      group.add(tg);
      targets.push({
        id: `tgt_${i}`,
        group: tg,
        baseX: tx,
        y: y0,
        z: tz,
        range,
        speed,
        phase: i * 1.1,
        hp: 100,
        maxHp: 100,
        respawnTimer: 0,
      });
    });

    // Weapon showcase rack (Mythic / Exotic / Seasonal / Burst / Sniper / Launcher)
    addBox(22, 0.45, 2.2, 0, y0, 8, 0x1e293b, { isFloor: true });
    const rackWeapons = [
      'solaris_mythic',
      'omega_sg_mythic',
      'exotic_impulse',
      'tridente_burst',
      'esquadro_sniper',
      'granada_pulso',
      'glaciar_seasonal',
    ];
    rackWeapons.forEach((wid, idx) => {
      lootSpots.push({ x: -9 + idx * 3, y: y0 + 0.5, z: 8, forceWeaponId: wid });
    });

    // Build / Edit practice platform on the right
    addBox(16, 0.25, 28, 28, y0, 0, 0x334155, { isFloor: true });
    upgradeBenches.push({ x: -16, y: y0, z: 12 });
    launchPads.push({ x: -24, y: y0, z: 14, boostY: 24, boostFwd: 14 }, { x: 28, y: y0, z: 16, boostY: 24, boostFwd: 14 });
    chestSpots.push({ x: -16, y: y0, z: 4, highTier: true }, { x: 18, y: y0, z: 12, highTier: true });

    blueSpawns.push({ x: 0, y: y0 + 0.1, z: 16 });
    redSpawns.push({ x: -26, y: y0 + 0.1, z: -18 }, { x: 24, y: y0 + 0.1, z: -20 });
  }

  return {
    group,
    colliders,
    raycastMeshes,
    floorY: y0,
    boundsHalf,
    blueSpawns,
    redSpawns,
    chestSpots,
    lootSpots,
    launchPads,
    upgradeBenches,
    targets,
    flagBluePos,
    flagRedPos,
  };
}
