import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { FortdayAudio } from './audio';
import {
  BOT_CALLSIGNS,
  BUILD_COST,
  BUILD_GRID_SIZE,
  BUILD_HEIGHT_SIZE,
  CONSUMABLES,
  DEFAULT_SETTINGS,
  EMOTES,
  GAME_MODE_BY_ID,
  GLIDERS,
  INVENTORY_SLOTS,
  ISLAND_RADIUS,
  LOBBY_BACKGROUNDS,
  MATERIAL_META,
  MUSIC_TRACKS,
  PICKAXES,
  RARITY_META,
  SKINS,
  WATER_LEVEL,
  WEAPON_BY_ID,
  WEAPONS,
  WRAPS,
} from './catalog';
import { buildIslandWorld, type IslandBuildResult, type StaticBoxCollider } from './islandBuilder';
import {
  createBuildStructureMesh,
  createCharacterModel,
  createChestMesh,
  createSkyCarrier,
  createSupplyDropMesh,
  createWeaponMesh,
  type CharacterRig,
} from './models';
import {
  applyDamage,
  buildSlotKey,
  calculateMatchXp,
  canPlaceBuild,
  computeDirectorDifficulty,
  computeMatchMedals,
  cycleBuildEdit,
  deductBuildMaterial,
  dropInventorySlot,
  generateAiCoachAdvice,
  generateStormCenters,
  getEffectiveMagSize,
  getEffectiveReloadTime,
  getNextUpgradeRarity,
  getStormState,
  getWeaponDamage,
  pickupItemToInventory,
  reloadWeaponSlot,
  rollWeightedRarity,
  snapToBuildGrid,
  tickOvershield,
  upgradeWeaponItem,
  ZONE_WARS_PHASES,
  type StormCenters,
} from './rules';
import {
  computeStereoPanAndAtten,
  detectRecommendedProfile,
  findUnsupportedBuilds,
  getGraphicsProfileSpec,
  resolveAdaptiveScale,
  resolveFootstepSurface,
  sampleDayNightCycle,
  type DayNightPhaseLabel,
  type NextGenProfileId,
} from './nextGen';
import {
  createDynamicSkyDome,
  createLightningBoltPoints,
  createStormWallMaterial,
  type SkyDomeRig,
  type StormWallRig,
} from './shaders';
import { getBiomeAt, getNearestPoiName, groundHeightAt, INSTANT_SPAWN_POS, LOBBY_PLATFORM_POS } from './terrain';
import { createTexturePack, type TexturePack } from './textures';
import {
  buildDedicatedArena,
  createFlagMesh,
  createLaunchPadMesh,
  createNpcMesh,
  createTrainMesh,
  createUpgradeBenchMesh,
  createVaultDoorMesh,
  createVehicleMesh,
  createZiplineVisual,
  type BuiltArena,
} from './worldExtras';
import type {
  ActiveVehicleHud,
  AmmoReserve,
  AmmoType,
  BuildEditVariant,
  BuildMaterialType,
  BuildPieceType,
  ConsumableType,
  DropPhase,
  DynamicMatchEvent,
  EmoteDef,
  EquippedCosmetics,
  FloatingDamage,
  GameScreenState,
  GameSettings,
  HudSnapshot,
  InteractPrompt,
  InventoryItem,
  KillFeedEntry,
  LobbyBgDef,
  MatchConfig,
  MatchSummary,
  Materials,
  MinimapActor,
  ModeScoreboard,
  MusicTrackDef,
  NpcContract,
  PlacedBuild,
  Rarity,
  RecordedReplay,
  RemotePeerInfo,
  ReplayFrame,
  SeasonBiomeTheme,
  SkinDef,
  StudioMap,
  VehicleKind,
  WeaponCategory,
  WeatherType,
} from './types';

// Pre-allocated scratch math helpers (zero GC inside animation loop)
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _proj = new THREE.Vector3();
const _dummy = new THREE.Object3D();
const _color = new THREE.Color();

function detectSoftwareWebGL(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

type WorldLoot = {
  id: string;
  x: number;
  y: number;
  z: number;
  kind: 'item' | 'ammo' | 'mats' | 'reboot_card';
  item?: InventoryItem;
  ammoType?: AmmoType;
  ammoAmount?: number;
  matType?: BuildMaterialType;
  matAmount?: number;
  allyId?: string;
  allyName?: string;
  mesh: THREE.Group;
  bobPhase: number;
};

type WorldChest = {
  id: string;
  x: number;
  y: number;
  z: number;
  highTier: boolean;
  opened: boolean;
  lidAngle: number;
  group: THREE.Group;
  lid: THREE.Group;
  glow: THREE.Mesh;
};

type WorldSupplyDrop = {
  id: string;
  x: number;
  y: number;
  z: number;
  groundY: number;
  landed: boolean;
  opened: boolean;
  group: THREE.Group;
  chute: THREE.Group;
  beacon: THREE.Mesh;
};

type BotArchetype = 'aggressor' | 'sniper' | 'survivor';

type BotActor = {
  id: string;
  name: string;
  isAlly: boolean;
  archetype: BotArchetype;
  skinId: string;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  knocked: boolean;
  bleedTimer: number;
  eliminated: boolean;
  koTimer: number;
  weaponId: string;
  rarity: Rarity;
  fireCooldown: number;
  strafeDir: number;
  strafeTimer: number;
  wanderX: number;
  wanderZ: number;
  hitFlash: number;
  gaitDist: number;
  telegraphTimer: number;
  telegraphTargetX: number;
  telegraphTargetY: number;
  telegraphTargetZ: number;
  buildCooldown: number;
  rig: CharacterRig;
  dropPhase: DropPhase;
  hasRebootCard: boolean;
};

type ActiveProjectile = {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  ownerId: string;
  ownerName: string;
  isPlayerOwner: boolean;
  isAllyOwner: boolean;
  weaponId: string;
  rarity: Rarity;
  damage: number;
  splashRadius: number;
  structureDamage: number;
  life: number;
  isRocket: boolean;
  isPlasma: boolean;
  mesh: THREE.Mesh;
};

type ParticleSlot = {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  size: number;
  gravity: number;
  r: number;
  g: number;
  b: number;
};

type TracerLine = {
  line: THREE.Line;
  life: number;
};

type EngineCallbacks = {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onMatchEnd: (summary: MatchSummary) => void;
  onToggleMap: () => void;
  onToggleInventory: () => void;
  onScreenChange: (screen: GameScreenState) => void;
};

const MAX_PARTICLES = 140;
const PLAYER_RADIUS = 0.45;
const PLAYER_HEIGHT = 1.85;

export class FortdayEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private sunLight: THREE.DirectionalLight;
  private textures: TexturePack;
  private island: IslandBuildResult;
  private audio = new FortdayAudio();
  private raycaster = new THREE.Raycaster();

  private frameId = 0;
  private disposed = false;
  private lastTime = 0;
  private hudEmitAccum = 0;
  private fpsAccum = 0;
  private fpsFrames = 0;
  private currentFps = 60;
  private hitstopTimer = 0;
  private cameraTrauma = 0;
  private worldTime = 0;

  // Screen & match state
  private screen: GameScreenState = 'title';
  private config: MatchConfig = {
    modeId: 'br_solo',
    teamMode: 'solo',
    buildRules: 'build',
    networkMode: 'bots',
    botCount: 24,
    roomCode: 'AURORA-1',
    botDifficulty: 'adaptive',
    weather: 'dynamic',
    seasonTheme: 'aurora_spring',
  };
  private settings: GameSettings = { ...DEFAULT_SETTINGS, keybinds: { ...DEFAULT_SETTINGS.keybinds } };
  private cosmetics: EquippedCosmetics = {
    skinId: 'vanguard_sol',
    backBlingId: 'bb_mochila_solar',
    gliderId: 'asa_aurora',
    pickaxeId: 'picareta_solar',
    wrapId: 'wrap_tatico',
    emoteId: 'em_onda',
    emoteWheel: ['em_onda', 'em_saudacao', 'em_pulso', 'em_giro'],
    trailId: 'tr_solar',
    lobbyBgId: 'bg_aurora',
    musicId: 'mus_aurora',
    bannerId: 'ban_sol',
    victoryFxId: 'vfx_aurora',
    title: 'Recruta da Ilha',
  };
  private customSkins: SkinDef[] = [];
  private playerUsername = 'Convidado';

  // Lobby turntable, camera view & live emote preview
  private lobbyTurntableYaw = Math.PI + 0.24;
  private lobbyCameraView: 'front' | 'back' | 'studio' = 'front';
  private lobbyDragging = false;
  private lobbyDragLastX = 0;

  // Sky / lighting / weather / season / day-night handles
  private skyRig!: SkyDomeRig;
  private stormRig!: StormWallRig;
  private hemiLight!: THREE.HemisphereLight;
  private rimLight!: THREE.DirectionalLight;
  private timeOfDay = 0.44;
  private timeOfDayPreview: number | null = null;
  private dayPhaseLabel: DayNightPhaseLabel = 'Dia';
  private weather: WeatherType = 'clear';
  private weatherChangeTimer = 75;
  private weatherPoints!: THREE.Points;
  private weatherPosArr!: Float32Array;
  private weatherMat!: THREE.PointsMaterial;
  private ambientPoints!: THREE.Points;
  private ambientPosArr!: Float32Array;
  private ambientMat!: THREE.PointsMaterial;
  private lightningFlash = 0;
  private lightningBolts: Array<{ line: THREE.Line; life: number }> = [];
  private seasonTheme: SeasonBiomeTheme = 'aurora_spring';
  private activeLobbyBg: LobbyBgDef = LOBBY_BACKGROUNDS[0];

  // Next-gen combat animations, structural collapse debris, cameras & adaptive scaling
  private fallingDebris: Array<{
    mesh: THREE.Object3D;
    vx: number;
    vy: number;
    vz: number;
    rx: number;
    ry: number;
    rz: number;
    life: number;
    maxLife: number;
  }> = [];
  private swapAnimTimer = 0;
  private reloadStageSent = 0;
  private lastStepIdx = 0;
  private currentSurfaceLabel = 'Relva';
  private lobbyIntroTimer = 0;
  private lobbyParallaxX = 0;
  private lobbyParallaxY = 0;
  private introTimer = 0;
  private introDuration = 2.4;
  private spectateFreeCam = false;
  private freeCamPos = new THREE.Vector3();
  private activeResScale = 1.0;
  private adaptiveTimer = 0;
  private adaptiveFpsSum = 0;
  private adaptiveFpsSamples = 0;
  private currentShadowSize = 1024;
  private particleBudgetScale = 1.0;

  // Dedicated 3D Sky Arena & Custom Studio Map
  private activeArena: BuiltArena | null = null;
  private activeCustomMap: StudioMap | null = null;
  private activeFlagBlueMesh: THREE.Group | null = null;
  private activeFlagRedMesh: THREE.Group | null = null;
  private playerCarryingFlag = false;

  // BR Mobility & Interactive World Extras
  private vehicles: Array<{
    id: string;
    kind: VehicleKind;
    label: string;
    x: number;
    y: number;
    z: number;
    yaw: number;
    speed: number;
    vy: number;
    hp: number;
    maxHp: number;
    boost: number;
    maxSpeed: number;
    group: THREE.Group;
    rotor?: THREE.Object3D;
  }> = [];
  private activeVehicleId: string | null = null;
  private engineSoundAccum = 0;
  private trainGroup: THREE.Group | null = null;
  private trainAngle = 0.4;
  private trainLootCooldown = 0;
  private launchPads: Array<{ x: number; y: number; z: number; boostY: number; boostFwd: number; cooldown: number }> = [];
  private ziplines: Array<{ ax: number; ay: number; az: number; bx: number; by: number; bz: number }> = [];
  private activeZipline: { ax: number; ay: number; az: number; bx: number; by: number; bz: number; t: number } | null = null;
  private upgradeBenches: Array<{ id: string; x: number; y: number; z: number; group: THREE.Group }> = [];
  private vault: { x: number; y: number; z: number; open: boolean; openAnim: number; door: THREE.Mesh; light: THREE.MeshStandardMaterial } | null = null;
  private underwaterCache: { x: number; y: number; z: number; opened: boolean; mesh: THREE.Mesh } | null = null;
  private npcs: Array<{
    id: string;
    name: string;
    role: string;
    x: number;
    y: number;
    z: number;
    color: string;
    contract: NpcContract;
    talked: boolean;
    group: THREE.Group;
  }> = [];

  // Dynamic Match Events, NPC Contracts, Scoreboard, AI Director & Coach
  private dynamicEvent: DynamicMatchEvent | null = null;
  private nextDynamicEventSec = 38;
  private npcContract: NpcContract | null = null;
  private scoreboard: ModeScoreboard | null = null;
  private directorIntensity: 'calmo' | 'equilibrado' | 'intenso' = 'equilibrado';
  private directorAccMult = 1.0;
  private coachTip: string | null = null;
  private frostSlowTimer = 0;

  // Gadgets, Inspect, Emotes & Photo Mode
  private inspectTimer = 0;
  private activeEmote: EmoteDef | null = null;
  private emoteTimer = 0;
  private droneTimer = 0;
  private droneMarkedCount = 0;
  private droneRingMesh: THREE.Mesh | null = null;
  private photoMode = false;
  private photoFov = 54;
  private photoTilt = 0;

  // Combat telemetry, Pro Spectator & Kill Cam
  private shotsFired = 0;
  private shotsHit = 0;
  private headshots = 0;
  private weaponKills: Record<string, number> = {};
  private botElims = new Map<string, number>();
  private spectateProHud = true;
  private killCamTimer = 0;
  private killCamKiller: string | null = null;
  private killCamWeapon: string | null = null;
  private killCamPos = new THREE.Vector3();

  // Real Replay Recorder & 360° Playback
  private recordingFrames: ReplayFrame[] = [];
  private recordingHighlights: Array<{ t: number; label: string }> = [];
  private replayRecordAccum = 0;
  private lastReplay: RecordedReplay | null = null;
  private activeReplay: RecordedReplay | null = null;
  private replayTime = 0;
  private replayPlaying = false;
  private replaySpeed = 1;
  private replayCamMode: 'follow' | 'orbit360' | 'free' = 'orbit360';
  private replayOrbitYaw = 0;
  private replayActorPool: THREE.Mesh[] = [];
  private wsChatHandler: ((sender: string, text: string) => void) | null = null;

  // Sky-Carrier
  private carrierMesh: THREE.Group;
  private carrierStart = new THREE.Vector2(-190, 110);
  private carrierEnd = new THREE.Vector2(190, -110);
  private carrierProgress = 0;

  // Storm
  private stormMesh: THREE.Mesh;
  private stormCenters: StormCenters = generateStormCenters(2026);
  private matchElapsed = 0;
  private stormDamageAccum = 0;

  // Player state
  private playerRig: CharacterRig;
  private dropPhase: DropPhase = 'ground';
  private px = INSTANT_SPAWN_POS.x;
  private py = 8;
  private pz = INSTANT_SPAWN_POS.z;
  private pvx = 0;
  private pvy = 0;
  private pvz = 0;
  private pYaw = 0;
  private pPitch = -0.14;
  private camPos = new THREE.Vector3();
  private camLook = new THREE.Vector3();
  private grounded = false;
  private coyoteTimer = 0;
  private jumpBufferTimer = 0;
  private squashX = 1;
  private squashY = 1;
  private gaitDist = 0;
  private stamina = 100;
  private isSprinting = false;
  private isCrouching = false;
  private isSliding = false;
  private slideTimer = 0;
  private slideDirX = 0;
  private slideDirZ = 0;

  // Health & Combat
  private hp = 100;
  private maxHp = 100;
  private shield = 50;
  private maxShield = 100;
  private overshield = 0;
  private maxOvershield = 0;
  private secondsSinceDamage = 99;
  private knocked = false;
  private eliminated = false;
  private hurtFlash = 0;
  private fireCooldown = 0;
  private pickaxeSwingAnim = 0;
  private recoilOffset = 0;
  private hitmarkerType: HudSnapshot['hitmarkerType'] = 'none';
  private hitmarkerTimer = 0;
  private isReloading = false;
  private reloadTimer = 0;
  private reloadDuration = 1.5;
  private usingConsumable: ConsumableType | null = null;
  private consumableTimer = 0;
  private consumableDuration = 2.0;

  // Inventory & Building
  private activeSlot = 0; // -1 = pickaxe, 0..4 = inventory
  private inventory: Array<InventoryItem | null> = [null, null, null, null, null];
  private ammo: AmmoReserve = { light: 90, medium: 90, heavy: 16, shells: 24, rockets: 3, energy: 24 };
  private materials: Materials = { wood: 150, stone: 80, metal: 50 };
  private buildMode = false;
  private buildPiece: BuildPieceType = 'wall';
  private buildMaterial: BuildMaterialType = 'wood';
  private previewGroup: THREE.Group | null = null;
  private previewKey = '';
  private placedBuilds: PlacedBuild[] = [];
  private buildMeshes = new Map<string, THREE.Group>();
  private buildKeys = new Set<string>();
  private dynamicGroup = new THREE.Group();

  // Dynamic match entities
  private chests: WorldChest[] = [];
  private loots: WorldLoot[] = [];
  private supplyDrops: WorldSupplyDrop[] = [];
  private nextSupplyDropSec = 28;
  private bots: BotActor[] = [];
  private projectiles: ActiveProjectile[] = [];
  private tracers: TracerLine[] = [];
  private killFeed: KillFeedEntry[] = [];
  private floatingDamages: Array<FloatingDamage & { wx: number; wy: number; wz: number }> = [];
  private collectedRebootCards = new Set<string>();

  // Stats
  private eliminations = 0;
  private damageDealt = 0;
  private buildsPlaced = 0;
  private chestsOpened = 0;
  private totalCount = 25;
  private aliveCount = 25;
  private matchEnded = false;
  private endBeatTimer = -1;
  private pendingSummary: MatchSummary | null = null;
  private announcement: string | null = null;
  private announcementTimer = 0;
  private pingPos: { x: number; z: number } | null = null;
  private pingMesh: THREE.Mesh;

  // Hold interaction (Revive / Reboot)
  private holdInteractTimer = 0;
  private holdInteractTargetId: string | null = null;

  // Spectator
  private spectating = false;
  private spectateIndex = 0;

  // Pooled Instanced Particles
  private particlePool: ParticleSlot[] = [];
  private particleCursor = 0;
  private particleInst: THREE.InstancedMesh;

  // Input hub
  private keysHeld = new Set<string>();
  private mouseLeft = false;
  private mouseLeftJustPressed = false;
  private mouseRight = false;
  private pointerLocked = false;
  private ignoreLockMoves = 0;
  private canvasDraggingAim = false;
  private lastDragX = 0;
  private lastDragY = 0;
  private touchMoveX = 0;
  private touchMoveY = 0;
  private touchFire = false;
  private touchAim = false;
  private modalOpen = false;
  private uidCounter = 1;

  // Optional WebSocket multiplayer client
  private ws: WebSocket | null = null;
  private wsSendAccum = 0;
  private remotePeers = new Map<string, { info: RemotePeerInfo; rig: CharacterRig; targetPos: THREE.Vector3 }>();

  // Bound event listeners
  private resizeObserver: ResizeObserver;

  constructor(container: HTMLElement, callbacks: EngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareWebGL();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.98;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.setAttribute('data-testid', 'fortday-canvas');
    container.appendChild(this.renderer.domElement);

    const w = Math.max(1, container.clientWidth || window.innerWidth);
    const h = Math.max(1, container.clientHeight || window.innerHeight);
    this.renderer.setSize(w, h, false);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x52b0f2);
    this.scene.fog = new THREE.Fog(0x9bd3f8, 175, 470);

    // Mandatory studio environment reflection map on every device (balanced intensity for rich colors)
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.34;
    pmrem.dispose();

    // Next-Gen GLSL Atmospheric Sky Dome (Rayleigh/Mie, volumetric-style drifting clouds, stars, moon & Aurora Borealis)
    this.skyRig = createDynamicSkyDome();
    this.scene.add(this.skyRig.mesh);

    this.camera = new THREE.PerspectiveCamera(62, w / h, 0.2, 860);

    // Warm/Cool outdoor daylight lighting rig (1 shadow caster with tight dynamic frustum)
    this.hemiLight = new THREE.HemisphereLight(0x8ecfff, 0x2f5a2b, 0.62);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff0cc, 1.72);
    this.sunLight.position.set(60, 95, -55);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 230;
    const d = 58;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.03;
    this.scene.add(this.sunLight, this.sunLight.target);

    // Rim backlight for crisp hero readability
    this.rimLight = new THREE.DirectionalLight(0x88d4ff, 0.5);
    this.rimLight.position.set(-50, 35, 70);
    this.scene.add(this.rimLight);

    // Textures & 12-POI Island
    this.textures = createTexturePack(this.renderer.capabilities.getMaxAnisotropy());
    this.island = buildIslandWorld(this.textures, false);
    this.scene.add(this.island.group);
    this.scene.add(this.dynamicGroup);

    // Sky-Carrier (Aero-Arca)
    this.carrierMesh = createSkyCarrier();
    this.carrierMesh.position.set(-18, 52, 10);
    this.scene.add(this.carrierMesh);

    // Next-Gen Swirling GLSL Storm Plasma Wall
    const stormGeo = new THREE.CylinderGeometry(1, 1, 185, 56, 1, true);
    this.stormRig = createStormWallMaterial();
    this.stormMesh = new THREE.Mesh(stormGeo, this.stormRig.material);
    this.stormMesh.position.y = 72;
    this.stormMesh.visible = false;
    this.scene.add(this.stormMesh);

    // Lightweight pooled ambient biome particles (pollen / fireflies / drifting snow motes)
    const ambCount = 84;
    this.ambientPosArr = new Float32Array(ambCount * 3);
    for (let i = 0; i < ambCount; i++) {
      this.ambientPosArr[i * 3] = LOBBY_PLATFORM_POS.x + (Math.random() - 0.5) * 44;
      this.ambientPosArr[i * 3 + 1] = 2 + Math.random() * 14;
      this.ambientPosArr[i * 3 + 2] = LOBBY_PLATFORM_POS.z + (Math.random() - 0.5) * 44;
    }
    const ambGeo = new THREE.BufferGeometry();
    ambGeo.setAttribute('position', new THREE.BufferAttribute(this.ambientPosArr, 3));
    this.ambientMat = new THREE.PointsMaterial({
      color: 0xfff3c4,
      size: 0.16,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    });
    this.ambientPoints = new THREE.Points(ambGeo, this.ambientMat);
    this.ambientPoints.frustumCulled = false;
    this.scene.add(this.ambientPoints);

    // Map Ping Beacon
    this.pingMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.28, 95, 8, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.52, side: THREE.DoubleSide, depthWrite: false }),
    );
    this.pingMesh.visible = false;
    this.scene.add(this.pingMesh);

    // Player Character Rig
    this.playerRig = createCharacterModel(this.cosmetics.skinId, this.cosmetics.gliderId, this.textures);
    this.scene.add(this.playerRig.root);

    // Pooled Zero-GC Instanced Particle System
    const pGeo = new THREE.BoxGeometry(0.24, 0.24, 0.24);
    const pMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.particleInst = new THREE.InstancedMesh(pGeo, pMat, MAX_PARTICLES);
    this.particleInst.frustumCulled = false;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.particlePool.push({
        active: false, x: 0, y: -999, z: 0, vx: 0, vy: 0, vz: 0,
        life: 0, maxLife: 1, size: 1, gravity: 12, r: 1, g: 1, b: 1,
      });
      _dummy.position.set(0, -999, 0);
      _dummy.scale.setScalar(0.001);
      _dummy.updateMatrix();
      this.particleInst.setMatrixAt(i, _dummy.matrix);
      this.particleInst.setColorAt(i, _color.setRGB(1, 1, 1));
    }
    this.particleInst.instanceMatrix.needsUpdate = true;
    if (this.particleInst.instanceColor) this.particleInst.instanceColor.needsUpdate = true;
    this.scene.add(this.particleInst);

    // Lightweight pooled weather particles (240 points — smooth on SwiftShader too)
    const wCount = 240;
    this.weatherPosArr = new Float32Array(wCount * 3);
    for (let i = 0; i < wCount; i++) {
      this.weatherPosArr[i * 3] = (Math.random() - 0.5) * 60;
      this.weatherPosArr[i * 3 + 1] = Math.random() * 28;
      this.weatherPosArr[i * 3 + 2] = (Math.random() - 0.5) * 60;
    }
    const wGeo = new THREE.BufferGeometry();
    wGeo.setAttribute('position', new THREE.BufferAttribute(this.weatherPosArr, 3));
    this.weatherMat = new THREE.PointsMaterial({ color: 0xe0f2fe, size: 0.26, transparent: true, opacity: 0.72, depthWrite: false });
    this.weatherPoints = new THREE.Points(wGeo, this.weatherMat);
    this.weatherPoints.visible = false;
    this.weatherPoints.frustumCulled = false;
    this.scene.add(this.weatherPoints);

    this.setupLobbyPose();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Bind events
    this.bindEvents();
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);

    this.lastTime = performance.now();
    this.tick();
  }

  private bindEvents(): void {
    const dom = this.renderer.domElement;
    dom.addEventListener('webglcontextlost', this.onContextLost);
    dom.addEventListener('webglcontextrestored', this.onContextRestored);
    dom.addEventListener('mousedown', this.onMouseDown);
    dom.addEventListener('contextmenu', this.onContextMenu);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('wheel', this.onWheel, { passive: true });
    window.addEventListener('blur', this.onWindowBlur);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
  }

  private onContextLost = (e: Event): void => {
    e.preventDefault();
  };

  private onContextRestored = (): void => {
    this.handleResize();
    this.updateAtmosphere(0);
  };

  private onContextMenu = (e: MouseEvent): void => {
    if (this.screen === 'playing') e.preventDefault();
  };

  private onPointerLockChange = (): void => {
    const nowLocked = document.pointerLockElement === this.renderer.domElement;
    if (nowLocked && !this.pointerLocked) {
      // Discard Chromium's initial cursor-centering synthetic mousemove delta
      this.ignoreLockMoves = 2;
    }
    this.pointerLocked = nowLocked;
    this.emitHudNow();
  };

  private onWindowBlur = (): void => {
    this.clearInputs();
  };

  private onVisibilityChange = (): void => {
    if (document.hidden) this.clearInputs();
  };

  private clearInputs(): void {
    this.keysHeld.clear();
    this.mouseLeft = false;
    this.mouseLeftJustPressed = false;
    this.mouseRight = false;
    this.canvasDraggingAim = false;
    this.lobbyDragging = false;
    this.touchFire = false;
    this.touchAim = false;
    this.touchMoveX = 0;
    this.touchMoveY = 0;
    this.holdInteractTimer = 0;
  }

  private onMouseDown = (e: MouseEvent): void => {
    this.audio.unlock();
    if (this.screen === 'title') {
      if (e.button === 0) {
        this.lobbyDragging = true;
        this.lobbyDragLastX = e.clientX;
      }
      return;
    }
    if (this.screen !== 'playing' || this.modalOpen) return;

    if (e.button === 0) {
      this.mouseLeft = true;
      this.mouseLeftJustPressed = true;
      this.canvasDraggingAim = !this.pointerLocked;
      this.lastDragX = e.clientX;
      this.lastDragY = e.clientY;
      // Request PointerLock gently (ignores failures in headless/iframe gracefully)
      if (!this.pointerLocked && this.renderer.domElement.requestPointerLock) {
        try {
          const maybePromise = this.renderer.domElement.requestPointerLock() as unknown as Promise<void> | undefined;
          if (maybePromise && typeof maybePromise.catch === 'function') {
            maybePromise.catch(() => {});
          }
        } catch {
          // Fallback drag aim already active
        }
      }
    } else if (e.button === 2) {
      if (this.buildMode) {
        this.cycleBuildMaterial();
      } else {
        this.mouseRight = true;
      }
    }
  };

  private onMouseUp = (e: MouseEvent): void => {
    if (e.button === 0) {
      this.mouseLeft = false;
      this.canvasDraggingAim = false;
      this.lobbyDragging = false;
    } else if (e.button === 2) {
      this.mouseRight = false;
    }
  };

  private onMouseMove = (e: MouseEvent): void => {
    if (this.screen === 'title') {
      const vw = Math.max(1, window.innerWidth);
      const vh = Math.max(1, window.innerHeight);
      this.lobbyParallaxX = THREE.MathUtils.clamp((e.clientX / vw - 0.5) * 2, -1, 1);
      this.lobbyParallaxY = THREE.MathUtils.clamp((e.clientY / vh - 0.5) * 2, -1, 1);
      if (this.lobbyDragging) {
        const dx = e.clientX - this.lobbyDragLastX;
        this.lobbyDragLastX = e.clientX;
        this.lobbyTurntableYaw += dx * 0.011;
      }
      return;
    }
    if (this.screen !== 'playing' || this.modalOpen) return;
    const sens = 0.0024 * this.settings.sensitivity * (this.isAdsActive() ? 0.55 : 1);
    if (this.pointerLocked) {
      if (this.ignoreLockMoves > 0) {
        this.ignoreLockMoves--;
        return;
      }
      if (Math.abs(e.movementX) > 220 || Math.abs(e.movementY) > 220) return;
      const mx = THREE.MathUtils.clamp(e.movementX, -75, 75);
      const my = THREE.MathUtils.clamp(e.movementY, -75, 75);
      this.pYaw -= mx * sens;
      this.pPitch = THREE.MathUtils.clamp(this.pPitch - my * sens, -1.05, 0.92);
    } else if (this.canvasDraggingAim) {
      const dx = THREE.MathUtils.clamp(e.clientX - this.lastDragX, -75, 75);
      const dy = THREE.MathUtils.clamp(e.clientY - this.lastDragY, -75, 75);
      this.lastDragX = e.clientX;
      this.lastDragY = e.clientY;
      this.pYaw -= dx * sens * 1.4;
      this.pPitch = THREE.MathUtils.clamp(this.pPitch - dy * sens * 1.4, -1.05, 0.92);
    }
  };

  private onWheel = (e: WheelEvent): void => {
    if (this.screen !== 'playing' || this.modalOpen) return;
    if (e.altKey) {
      const curDist = this.settings.cameraDistance ?? 4.85;
      const nextDist = THREE.MathUtils.clamp(Number((curDist + (e.deltaY > 0 ? 0.35 : -0.35)).toFixed(2)), 3.4, 6.8);
      this.settings.cameraDistance = nextDist;
      this.emitHudNow();
      return;
    }
    if (this.buildMode) {
      const pieces: BuildPieceType[] = ['wall', 'floor', 'ramp', 'roof'];
      const idx = pieces.indexOf(this.buildPiece);
      const next = (idx + (e.deltaY > 0 ? 1 : -1) + pieces.length) % pieces.length;
      this.buildPiece = pieces[next];
      this.emitHudNow();
      return;
    }
    const order = [-1, 0, 1, 2, 3, 4];
    const cur = order.indexOf(this.activeSlot);
    const next = (cur + (e.deltaY > 0 ? 1 : -1) + order.length) % order.length;
    this.selectSlot(order[next]);
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    // Ignore when typing inside form inputs
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
      return;
    }
    const kb = this.settings.keybinds;

    if (this.screen === 'playing' || this.screen === 'paused') {
      if (e.code === 'Escape' || e.code === 'KeyP') {
        e.preventDefault();
        if (this.modalOpen) {
          this.modalOpen = false;
          this.emitHudNow();
          return;
        }
        if (this.screen === 'playing') this.pauseGame();
        else if (this.screen === 'paused') this.resumeGame();
        return;
      }
    }

    if (this.screen !== 'playing') return;

    if (e.code === kb.map) {
      e.preventDefault();
      this.callbacks.onToggleMap();
      return;
    }
    if (e.code === kb.inventory) {
      e.preventDefault();
      this.callbacks.onToggleInventory();
      return;
    }

    if (this.modalOpen) return;

    const alreadyHeld = this.keysHeld.has(e.code);
    this.keysHeld.add(e.code);
    if (alreadyHeld) return;

    // Edge-triggered actions
    if (this.introTimer > 0 && (e.code === 'Space' || e.code === 'Enter')) {
      e.preventDefault();
      this.skipIntro();
      return;
    }
    if (this.spectating && e.code === 'KeyF') {
      e.preventDefault();
      this.toggleSpectateFreeCam();
      return;
    }
    if (e.code === 'Space') {
      e.preventDefault();
      if (this.dropPhase === 'carrier') {
        this.jumpFromCarrier();
      } else if (this.dropPhase === 'skydive') {
        this.deployGlider();
      } else if (this.dropPhase === 'glider') {
        // Allow toggling skydive back when still high up
        const groundY = groundHeightAt(this.px, this.pz);
        if (this.py - groundY > 18) {
          this.dropPhase = 'skydive';
          this.playerRig.setGliderVisible(false);
        }
      } else if (this.dropPhase === 'ground' && !this.knocked) {
        this.jumpBufferTimer = 0.13;
      }
    } else if (e.code === kb.crouch) {
      e.preventDefault();
      this.toggleCrouchOrSlide();
    } else if (e.code === kb.buildToggle) {
      this.toggleBuildMode();
    } else if (e.code === kb.wall) {
      this.enterBuildPiece('wall');
    } else if (e.code === kb.floor) {
      this.enterBuildPiece('floor');
    } else if (e.code === kb.ramp) {
      this.enterBuildPiece('ramp');
    } else if (e.code === kb.roof) {
      this.enterBuildPiece('roof');
    } else if (e.code === kb.editBuild) {
      this.tryEditLookedBuild();
    } else if (e.code === kb.switchMaterial) {
      this.cycleBuildMaterial();
    } else if (e.code === kb.reload) {
      this.startReload();
    } else if (e.code === kb.interact) {
      this.tryInstantInteract();
    } else if (e.code === kb.inspect) {
      this.triggerInspect();
    } else if (e.code === kb.emote) {
      this.triggerEmote();
    } else if (e.code === kb.drone) {
      this.triggerDrone();
    } else if (e.code === kb.photoMode) {
      this.togglePhotoMode();
    } else if (e.code === kb.pickaxe) {
      this.buildMode = false;
      this.selectSlot(-1);
    } else if (e.code === 'Digit1') {
      this.buildMode = false; this.selectSlot(0);
    } else if (e.code === 'Digit2') {
      this.buildMode = false; this.selectSlot(1);
    } else if (e.code === 'Digit3') {
      this.buildMode = false; this.selectSlot(2);
    } else if (e.code === 'Digit4') {
      this.buildMode = false; this.selectSlot(3);
    } else if (e.code === 'Digit5') {
      this.buildMode = false; this.selectSlot(4);
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keysHeld.delete(e.code);
    // Variable jump cut when releasing Space early while ascending
    if (e.code === 'Space' && this.dropPhase === 'ground' && this.pvy > 4.0) {
      this.pvy *= 0.52;
    }
    if (e.code === this.settings.keybinds.interact) {
      this.holdInteractTimer = 0;
      this.holdInteractTargetId = null;
    }
  };

  private handleResize(): void {
    if (this.disposed) return;
    const w = Math.max(1, this.container.clientWidth || window.innerWidth);
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  // --- Public API used by React ---

  private updateAtmosphere(dt: number): void {
    // Advance subtle dynamic day/night cycle during live matches (full cycle ~7 min)
    if (this.screen === 'playing' && (this.settings.dayNightCycle ?? true) && this.timeOfDayPreview === null) {
      this.timeOfDay = (this.timeOfDay + dt * 0.0024) % 1;
    }
    const activeTime = this.timeOfDayPreview !== null ? this.timeOfDayPreview : this.timeOfDay;
    const sample = sampleDayNightCycle(activeTime, this.weather, this.seasonTheme);
    this.dayPhaseLabel = sample.phaseLabel;

    // Sky dome shader uniforms
    const su = this.skyRig.uniforms;
    su.uTime.value = this.worldTime;
    su.uSunDir.value.set(sample.sunDir[0], sample.sunDir[1], sample.sunDir[2]).normalize();
    su.uSunColor.value.setRGB(sample.sunColor[0], sample.sunColor[1], sample.sunColor[2]);
    su.uCloudTint.value.setRGB(sample.cloudTint[0], sample.cloudTint[1], sample.cloudTint[2]);
    su.uStarAlpha.value = sample.starAlpha;
    su.uAuroraAlpha.value = sample.auroraAlpha;
    su.uCloudCoverage.value = this.weather === 'storm' ? 0.85 : this.weather === 'rain' ? 0.76 : this.weather === 'fog' ? 0.8 : this.weather === 'snow' ? 0.68 : 0.48;
    su.uLightningFlash.value = this.lightningFlash;

    // In lobby title mode with default day (no manual time-of-day preview), blend equipped Lobby Background palette
    const useLobbyPalette = this.screen === 'title' && this.timeOfDayPreview === null && this.activeLobbyBg.id !== LOBBY_BACKGROUNDS[0].id;
    if (useLobbyPalette) {
      su.uSkyTop.value.set(this.activeLobbyBg.skyTop);
      su.uSkyMid.value.set(this.activeLobbyBg.skyHorizon);
      su.uSkyHorizon.value.set(this.activeLobbyBg.fogColor);
      this.sunLight.color.set(this.activeLobbyBg.sunColor);
    } else {
      su.uSkyTop.value.setRGB(sample.skyTop[0], sample.skyTop[1], sample.skyTop[2]);
      su.uSkyMid.value.setRGB(sample.skyMid[0], sample.skyMid[1], sample.skyMid[2]);
      su.uSkyHorizon.value.setRGB(sample.skyHorizon[0], sample.skyHorizon[1], sample.skyHorizon[2]);
      this.sunLight.color.setRGB(sample.sunColor[0], sample.sunColor[1], sample.sunColor[2]);
    }

    // Scene background & atmospheric distance fog tuned to active graphics profile & weather
    const spec = getGraphicsProfileSpec(this.settings.graphicsQuality);
    const fogFarBase = this.settings.renderDistance === 'near' ? Math.min(spec.fogFar, 300) : this.settings.renderDistance === 'far' ? Math.max(spec.fogFar, 520) : spec.fogFar;
    let fogNear = spec.fogNear;
    let fogFar = fogFarBase;
    if (this.screen === 'playing') {
      if (this.weather === 'fog') { fogNear = 36; fogFar = 175; }
      else if (this.weather === 'storm') { fogNear = 70; fogFar = Math.min(fogFarBase, 265); }
      else if (this.weather === 'rain' || this.weather === 'snow') { fogNear = 100; fogFar = Math.min(fogFarBase, 340); }
    }
    const fogCol = useLobbyPalette
      ? _color.set(this.activeLobbyBg.fogColor)
      : _color.setRGB(sample.fogColor[0], sample.fogColor[1], sample.fogColor[2]);
    if (this.scene.fog instanceof THREE.Fog) {
      this.scene.fog.color.copy(fogCol);
      this.scene.fog.near = fogNear;
      this.scene.fog.far = fogFar;
    } else {
      this.scene.fog = new THREE.Fog(fogCol.getHex(), fogNear, fogFar);
    }
    if (this.scene.background instanceof THREE.Color) {
      this.scene.background.copy(su.uSkyMid.value);
    } else {
      this.scene.background = su.uSkyMid.value.clone();
    }

    // Lighting rig (sun + hemisphere + rim + exposure)
    this.sunLight.intensity = sample.sunIntensity + this.lightningFlash * 2.4;
    this.hemiLight.color.setRGB(sample.hemiSky[0], sample.hemiSky[1], sample.hemiSky[2]);
    this.hemiLight.groundColor.setRGB(sample.hemiGround[0], sample.hemiGround[1], sample.hemiGround[2]);
    this.hemiLight.intensity = sample.hemiIntensity;
    this.rimLight.color.setRGB(sample.rimColor[0], sample.rimColor[1], sample.rimColor[2]);
    this.rimLight.intensity = sample.rimIntensity;
    this.renderer.toneMappingExposure = sample.exposure;

    // Warm golden city window glow & beacon boost at sunset/night
    const nf = sample.nightLightFactor;
    this.island.glassMat.color.setHex(nf > 0.22 ? 0xffe49e : 0x8be0ff);
    this.island.glassMat.emissive.setHex(nf > 0.18 ? 0xffb83d : 0x0e4d72);
    this.island.glassMat.emissiveIntensity = nf > 0.18 ? 0.35 + nf * 1.95 : 0.24;
    this.island.glassMat.metalness = nf > 0.22 ? 0.25 : 0.8;
    this.island.beaconLightMat.opacity = 0.5 + nf * 0.45;

    // Sync GLSL animated ocean shader uniforms
    const ou = this.island.oceanRig.uniforms;
    ou.uTime.value = this.worldTime;
    ou.uSunDir.value.copy(su.uSunDir.value);
    ou.uSunColor.value.copy(su.uSunColor.value);
    ou.uSkyColor.value.copy(su.uSkyMid.value);
    ou.uFogColor.value.copy(fogCol);
    ou.uFogNear.value = fogNear;
    ou.uFogFar.value = fogFar;
    ou.uWaveAmp.value = this.weather === 'storm' ? 0.56 : this.weather === 'rain' ? 0.36 : 0.24;

    // Sync GPU foliage wind sway uniforms
    const wu = this.island.windUniforms;
    wu.uTime.value = this.worldTime;
    const allowSway = (this.settings.foliageSway ?? true) && this.settings.graphicsQuality !== 'low';
    wu.uWindStrength.value = allowSway
      ? (this.weather === 'storm' ? 2.5 : this.weather === 'rain' || this.weather === 'snow' ? 1.5 : 0.92)
      : 0;

    // Sync storm plasma wall shader
    this.stormRig.uniforms.uTime.value = this.worldTime;
    this.stormRig.uniforms.uFlash.value = this.lightningFlash;

    // Tint ambient particles by night/biome/weather
    if (this.ambientMat) {
      if (this.weather === 'snow' || this.seasonTheme === 'frost_winter') {
        this.ambientMat.color.setHex(0xe0f2fe);
        this.ambientMat.opacity = 0.65;
      } else if (nf > 0.35) {
        this.ambientMat.color.setHex(0x67e8f9); // glowing Aurora fireflies
        this.ambientMat.opacity = 0.72;
      } else if (this.seasonTheme === 'amber_autumn') {
        this.ambientMat.color.setHex(0xfbbf24);
        this.ambientMat.opacity = 0.58;
      } else {
        this.ambientMat.color.setHex(0xfff7cc);
        this.ambientMat.opacity = 0.48;
      }
    }
  }

  private applyWeatherVisuals(w: WeatherType): void {
    this.weather = w;
    this.weatherPoints.visible = w === 'rain' || w === 'snow' || w === 'storm';
    if (w === 'snow') {
      this.weatherMat.color.setHex(0xffffff);
      this.weatherMat.size = 0.38;
      this.island.terrainMat.roughness = 0.78;
    } else if (w === 'storm') {
      this.weatherMat.color.setHex(0xc4b5fd);
      this.weatherMat.size = 0.25;
      this.island.terrainMat.roughness = 0.34;
    } else if (w === 'rain') {
      this.weatherMat.color.setHex(0xbbe8ff);
      this.weatherMat.size = 0.22;
      this.island.terrainMat.roughness = 0.42;
    } else if (w === 'fog') {
      this.island.terrainMat.roughness = 0.85;
    } else {
      this.island.terrainMat.roughness = 0.9;
    }
    this.updateAtmosphere(0);
  }

  setSettings(settings: GameSettings): void {
    this.settings = { ...settings, keybinds: { ...settings.keybinds } };
    this.audio.setConfig(
      settings.volume,
      settings.muted,
      settings.musicVolume,
      settings.sfxVolume,
      settings.ambientVolume ?? 0.52,
      settings.uiVolume ?? 0.65,
    );
    const spec = getGraphicsProfileSpec(settings.graphicsQuality);
    this.particleBudgetScale = spec.particleBudgetScale;
    this.activeResScale = settings.resolutionScale || spec.resolutionScale;

    // Texture anisotropy & camera draw distance
    this.textures.setAnisotropy(Math.min(spec.anisotropyCap, this.renderer.capabilities.getMaxAnisotropy()));
    if (Math.abs(this.camera.far - spec.cameraFar) > 5) {
      this.camera.far = spec.cameraFar;
      this.camera.updateProjectionMatrix();
    }

    // Water GLSL shader detail tier (0=low, 1=medium, 2=high)
    const wq = settings.waterQuality ?? spec.waterQuality;
    this.island.oceanRig.uniforms.uQuality.value = wq === 'low' ? 0 : wq === 'medium' ? 1 : 2;
    this.ambientPoints.visible = spec.ambientParticles && settings.graphicsQuality !== 'low';

    if (!this.isSoftwareGl) {
      const enableShadows = settings.shadows && settings.graphicsQuality !== 'low';
      this.renderer.shadowMap.enabled = enableShadows;
      this.sunLight.castShadow = enableShadows;
      if (enableShadows && this.currentShadowSize !== spec.shadowMapSize) {
        this.currentShadowSize = spec.shadowMapSize;
        this.sunLight.shadow.mapSize.set(spec.shadowMapSize, spec.shadowMapSize);
        if (this.sunLight.shadow.map) {
          this.sunLight.shadow.map.dispose();
          this.sunLight.shadow.map = null;
        }
      }
      const dprBase = Math.min(window.devicePixelRatio || 1, spec.maxDpr);
      this.renderer.setPixelRatio(Math.max(0.6, dprBase * this.activeResScale));
    }
    this.updateAtmosphere(0);
  }

  getHardwareRecommendation(): { profile: NextGenProfileId; note: string; isSoftwareGl: boolean } {
    const isMobile = typeof window !== 'undefined' && (window.innerWidth <= 900 || navigator.maxTouchPoints > 1);
    const cores = typeof navigator !== 'undefined' ? (navigator.hardwareConcurrency || 4) : 4;
    const deviceMemoryGb = typeof navigator !== 'undefined'
      ? (navigator as unknown as { deviceMemory?: number }).deviceMemory
      : undefined;
    const rec = detectRecommendedProfile({ isSoftwareGl: this.isSoftwareGl, isMobile, cores, deviceMemoryGb });
    return { ...rec, isSoftwareGl: this.isSoftwareGl };
  }

  setTimeOfDayPreview(t: number | null): void {
    this.timeOfDayPreview = t === null ? null : ((t % 1) + 1) % 1;
    this.updateAtmosphere(0);
    this.emitHudNow();
  }

  getTimeOfDayPreview(): number | null {
    return this.timeOfDayPreview;
  }

  setCameraDistance(dist: number): void {
    this.settings.cameraDistance = THREE.MathUtils.clamp(Number(dist.toFixed(2)), 3.4, 6.8);
    this.emitHudNow();
  }

  toggleSpectateFreeCam(): void {
    if (!this.spectating) return;
    this.spectateFreeCam = !this.spectateFreeCam;
    if (this.spectateFreeCam) {
      this.freeCamPos.copy(this.camera.position);
      this.showAnnouncement('Câmara Livre ativada (WASD + Espaço/Shift)', 2.0);
    } else {
      this.showAnnouncement('Câmara de seguimento ativada', 1.4);
    }
    this.emitHudNow();
  }

  skipIntro(): void {
    if (this.introTimer > 0) {
      this.introTimer = 0;
      this.computeCameraGoal(this.camPos, this.camLook);
      this.emitHudNow();
    }
  }

  setCosmetics(cosmetics: EquippedCosmetics, username: string, customSkins?: SkinDef[]): void {
    this.cosmetics = { ...cosmetics };
    if (customSkins) this.customSkins = customSkins;
    this.playerUsername = username || 'Convidado';
    this.playerRig.applyCosmetics(
      cosmetics.skinId,
      cosmetics.gliderId,
      cosmetics.pickaxeId,
      cosmetics.wrapId,
      {
        backBlingId: cosmetics.backBlingId,
        skinStyleId: cosmetics.skinStyleId,
        customSkins: this.customSkins,
      },
    );
    const bg = LOBBY_BACKGROUNDS.find((b) => b.id === cosmetics.lobbyBgId) ?? LOBBY_BACKGROUNDS[0];
    this.setLobbyBackground(bg);
    this.syncPlayerWeaponMesh();
  }

  setLobbyBackground(bg: LobbyBgDef): void {
    this.activeLobbyBg = bg;
    if (this.screen === 'title') {
      this.island.padRingMat.color.set(bg.platformRim);
      this.island.padRingMat.emissive.set(bg.platformRim);
      this.updateAtmosphere(0);
    }
  }

  setLobbyCameraView(view: 'front' | 'back' | 'studio'): void {
    this.lobbyCameraView = view;
    if (view === 'back') this.lobbyTurntableYaw = 0.24;
    else this.lobbyTurntableYaw = Math.PI + 0.24;
  }

  setSeasonTheme(season: SeasonBiomeTheme): void {
    if (this.seasonTheme === season) return;
    this.seasonTheme = season;
    this.island.recolorSeason(season);
    this.updateAtmosphere(0);
  }

  setPreviewWeather(w: WeatherType): void {
    this.applyWeatherVisuals(w);
  }

  previewLobbyEmote(emoteId?: string): void {
    const em = EMOTES.find((e) => e.id === (emoteId ?? this.cosmetics.emoteId)) ?? EMOTES[0];
    this.activeEmote = em;
    this.emoteTimer = em.duration;
    this.audio.unlock();
    this.audio.playEmote();
  }

  toggleLobbyMusic(trackId?: string): boolean {
    if (this.audio.isMusicPlaying()) {
      this.audio.stopLobbyMusic();
      return false;
    }
    const tr: MusicTrackDef = MUSIC_TRACKS.find((m) => m.id === (trackId ?? this.cosmetics.musicId)) ?? MUSIC_TRACKS[0];
    this.audio.startLobbyMusic(tr);
    return true;
  }

  playLobbyMusicTrack(trackId: string): void {
    const tr = MUSIC_TRACKS.find((m) => m.id === trackId);
    if (tr && this.audio.isMusicPlaying()) {
      this.audio.startLobbyMusic(tr);
    }
  }

  stopLobbyMusic(): void {
    this.audio.stopLobbyMusic();
  }

  triggerEmote(emoteId?: string): void {
    if (this.screen !== 'playing' || this.dropPhase !== 'ground' || this.knocked || this.activeVehicleId) return;
    const em = EMOTES.find((e) => e.id === (emoteId ?? this.cosmetics.emoteId)) ?? EMOTES[0];
    this.activeEmote = em;
    this.emoteTimer = em.duration;
    this.audio.playEmote();
    this.showAnnouncement(`Emote: ${em.name}`, 1.8);
    this.emitHudNow();
  }

  triggerInspect(): void {
    if (this.screen !== 'playing' || this.dropPhase !== 'ground' || this.buildMode) return;
    this.inspectTimer = 2.4;
    this.audio.playInspect();
    const item = this.activeSlot >= 0 ? this.inventory[this.activeSlot] : null;
    if (item?.kind === 'weapon') {
      const def = WEAPON_BY_ID[item.weaponId];
      this.showAnnouncement(`A inspecionar: ${def?.name ?? 'Arma'} (${RARITY_META[item.rarity].label})`, 2.0);
    }
    this.emitHudNow();
  }

  triggerDrone(): void {
    if (this.screen !== 'playing' || this.dropPhase !== 'ground' || this.knocked) return;
    if (this.droneTimer > 0) return;
    // Allow if holding recon_drone consumable, or free cooldown pulse in creative/training
    const slotIdx = this.inventory.findIndex((it) => it?.kind === 'consumable' && it.consumableType === 'recon_drone');
    const freeMode = this.config.modeId === 'creative' || this.config.modeId === 'training';
    if (slotIdx === -1 && !freeMode) {
      this.showAnnouncement('Precisas de um Drone Recon (encontrado em baús e cofres)!', 2.0);
      return;
    }
    if (slotIdx !== -1 && !freeMode) {
      const s = this.inventory[slotIdx];
      if (s && s.kind === 'consumable') {
        this.inventory[slotIdx] = s.count > 1 ? { ...s, count: s.count - 1 } : null;
      }
    }
    this.droneTimer = 7.5;
    this.audio.playDronePing();
    const marked = this.bots.filter((b) => !b.eliminated && !b.isAlly && Math.hypot(b.x - this.px, b.z - this.pz) <= 95);
    this.droneMarkedCount = marked.length;
    if (!this.droneRingMesh) {
      this.droneRingMesh = new THREE.Mesh(
        new THREE.RingGeometry(0.8, 1.2, 32),
        new THREE.MeshBasicMaterial({ color: 0x22d3ee, side: THREE.DoubleSide, transparent: true, opacity: 0.65, depthWrite: false }),
      );
      this.droneRingMesh.rotation.x = -Math.PI / 2;
    }
    this.droneRingMesh.position.set(this.px, this.py + 0.5, this.pz);
    this.droneRingMesh.scale.setScalar(1);
    this.droneRingMesh.visible = true;
    this.dynamicGroup.add(this.droneRingMesh);
    this.showAnnouncement(`Drone Recon ativo — ${marked.length} inimigo(s) detetado(s) (95m)!`, 3.0);
    this.emitHudNow();
  }

  togglePhotoMode(): void {
    if (this.screen !== 'playing' && this.screen !== 'replay') return;
    this.photoMode = !this.photoMode;
    if (this.photoMode && document.pointerLockElement) document.exitPointerLock?.();
    this.emitHudNow();
  }

  setPhotoParams(fov: number, tilt: number): void {
    this.photoFov = THREE.MathUtils.clamp(fov, 28, 92);
    this.photoTilt = THREE.MathUtils.clamp(tilt, -0.35, 0.35);
    this.camera.fov = this.photoFov;
    this.camera.updateProjectionMatrix();
  }

  captureScreenshotDataUrl(): string {
    this.renderer.render(this.scene, this.camera);
    try {
      return this.renderer.domElement.toDataURL('image/png');
    } catch {
      return '';
    }
  }

  toggleProSpectate(): void {
    this.spectateProHud = !this.spectateProHud;
    this.emitHudNow();
  }

  setTrainingDrill(mode: 'aim' | 'build' | 'edit' | 'combat'): void {
    if (!this.scoreboard) return;
    this.scoreboard.trainingMode = mode;
    if (mode === 'aim') {
      this.coachTip = 'Treino de Mira: Atinge os 8 alvos móveis à frente. Tenta acertar na esfera azul (headshot)!';
    } else if (mode === 'build') {
      this.coachTip = 'Treino de Construção: Vai à plataforma à direita e pratica 90° com [Z] Parede + [C] Escada.';
    } else if (mode === 'edit') {
      this.coachTip = 'Treino de Edição: Coloca uma parede [Z], aponta para ela e prime [G] para abrir porta/janela rápida.';
    } else {
      this.coachTip = 'Treino de Combate: Enfrenta os [BOT]s táticos e usa a Bancada de Melhoria [E] à esquerda!';
    }
    this.showAnnouncement(`Drill ativo: ${mode.toUpperCase()}`, 1.8);
    this.emitHudNow();
  }

  setWsChatHandler(cb: ((sender: string, text: string) => void) | null): void {
    this.wsChatHandler = cb;
  }

  sendRoomChat(text: string): void {
    if (!text.trim()) return;
    this.sendWs({ type: 'chat', text: text.trim().slice(0, 140) });
  }

  getLastReplay(): RecordedReplay | null {
    return this.lastReplay;
  }

  startReplay(replay?: RecordedReplay | null): boolean {
    const target = replay ?? this.lastReplay;
    if (!target || target.frames.length < 2) return false;
    this.clearDynamicEntities();
    this.activeReplay = target;
    this.replayTime = 0;
    this.replayPlaying = true;
    this.replaySpeed = 1;
    this.replayCamMode = 'orbit360';
    this.replayOrbitYaw = 0;
    this.photoMode = false;
    this.stormMesh.visible = false;
    this.playerRig.root.visible = true;
    this.playerRig.setGliderVisible(false);
    this.screen = 'replay';
    document.body.dataset.state = 'replay';
    if (document.pointerLockElement) document.exitPointerLock?.();
    this.callbacks.onScreenChange('replay');
    this.applyReplayFrame(0);
    this.emitHudNow();
    return true;
  }

  setReplayPlaying(playing: boolean): void {
    this.replayPlaying = playing;
    this.emitHudNow();
  }

  seekReplay(t: number): void {
    if (!this.activeReplay) return;
    this.replayTime = THREE.MathUtils.clamp(t, 0, Math.max(0.1, this.activeReplay.durationSec));
    this.applyReplayFrame(this.replayTime);
    this.emitHudNow();
  }

  setReplaySpeed(speed: number): void {
    this.replaySpeed = speed;
    this.emitHudNow();
  }

  setReplayCamMode(mode: 'follow' | 'orbit360' | 'free'): void {
    this.replayCamMode = mode;
    this.emitHudNow();
  }

  exitReplay(): void {
    this.activeReplay = null;
    this.replayPlaying = false;
    this.photoMode = false;
    this.returnToLobby();
  }

  startCustomMap(map: StudioMap, baseConfig?: Partial<MatchConfig>): void {
    const modeId = map.rules.baseMode;
    const modeDef = GAME_MODE_BY_ID[modeId] ?? GAME_MODE_BY_ID.creative;
    const cfg: MatchConfig = {
      modeId,
      teamMode: modeDef.teamMode,
      buildRules: map.rules.allowBuild ? 'build' : 'zero_build',
      networkMode: 'bots',
      botCount: map.rules.botCount,
      roomCode: map.code,
      botDifficulty: baseConfig?.botDifficulty ?? 'normal',
      weather: map.rules.weather,
      seasonTheme: baseConfig?.seasonTheme ?? this.seasonTheme,
      customMapId: map.id,
    };
    this.activeCustomMap = map;
    this.startMatch(cfg, true);
    this.showAnnouncement(`Mapa FORTDAY Studios: ${map.title} (${map.code})`, 3.6);
  }

  setModalOpen(open: boolean): void {
    this.modalOpen = open;
    if (open && document.pointerLockElement) {
      document.exitPointerLock?.();
    }
    this.mouseLeft = false;
    this.mouseRight = false;
  }

  setPing(x: number | null, z: number | null): void {
    if (x === null || z === null) {
      this.pingPos = null;
      this.pingMesh.visible = false;
    } else {
      this.pingPos = { x, z };
      this.pingMesh.position.set(x, groundHeightAt(x, z) + 46, z);
      this.pingMesh.visible = true;
      this.audio.playUiClick();
    }
    this.emitHudNow();
  }

  selectSlot(slot: number): void {
    if (slot < -1 || slot >= INVENTORY_SLOTS) return;
    if (this.activeSlot !== slot) {
      this.activeSlot = slot;
      this.isReloading = false;
      this.reloadStageSent = 0;
      this.usingConsumable = null;
      this.buildMode = false;
      this.swapAnimTimer = 0.28;
      this.syncPlayerWeaponMesh();
      this.audio.playWeaponSwap();
      this.emitHudNow();
    }
  }

  dropSlot(slotIndex: number): void {
    const res = dropInventorySlot(this.inventory, slotIndex);
    if (!res.dropped) return;
    this.inventory = res.nextInventory;
    const fx = -Math.sin(this.pYaw);
    const fz = -Math.cos(this.pYaw);
    this.spawnItemLoot(this.px + fx * 1.8, this.py + 0.2, this.pz + fz * 1.8, res.dropped);
    if (this.activeSlot === slotIndex) {
      this.isReloading = false;
      this.usingConsumable = null;
      this.syncPlayerWeaponMesh();
    }
    this.audio.playUiClick();
    this.emitHudNow();
  }

  swapSlots(a: number, b: number): void {
    if (a < 0 || b < 0 || a >= INVENTORY_SLOTS || b >= INVENTORY_SLOTS || a === b) return;
    const tmp = this.inventory[a];
    this.inventory[a] = this.inventory[b];
    this.inventory[b] = tmp;
    this.syncPlayerWeaponMesh();
    this.audio.playUiClick();
    this.emitHudNow();
  }

  toggleBuildMode(): void {
    if (this.config.buildRules === 'zero_build') {
      this.showAnnouncement('Zero Build ativo — construção desativada');
      return;
    }
    if (this.dropPhase !== 'ground' || this.knocked) return;
    this.buildMode = !this.buildMode;
    this.isReloading = false;
    this.usingConsumable = null;
    this.mouseRight = false;
    this.audio.playUiClick();
    this.emitHudNow();
  }

  enterBuildPiece(piece: BuildPieceType): void {
    if (this.config.buildRules === 'zero_build' || this.dropPhase !== 'ground' || this.knocked) return;
    this.buildMode = true;
    this.buildPiece = piece;
    this.isReloading = false;
    this.usingConsumable = null;
    this.audio.playUiClick();
    this.emitHudNow();
  }

  cycleBuildMaterial(): void {
    const order: BuildMaterialType[] = ['wood', 'stone', 'metal'];
    this.buildMaterial = order[(order.indexOf(this.buildMaterial) + 1) % order.length];
    this.audio.playUiClick();
    this.emitHudNow();
  }

  toggleCrouchOrSlide(): void {
    if (this.dropPhase !== 'ground' || this.knocked) return;
    if (this.isSprinting && this.grounded && !this.isSliding && Math.hypot(this.pvx, this.pvz) > 6.5) {
      this.isSliding = true;
      this.isCrouching = true;
      this.slideTimer = 0.72;
      const spd = Math.hypot(this.pvx, this.pvz) || 1;
      this.slideDirX = this.pvx / spd;
      this.slideDirZ = this.pvz / spd;
      this.audio.playSlide();
      this.spawnBurst(this.px, this.py + 0.15, this.pz, 7, 0.85, 0.78, 0.62, 4.5);
    } else {
      this.isSliding = false;
      this.isCrouching = !this.isCrouching;
    }
    this.emitHudNow();
  }

  // Mobile Touch Input API
  setTouchMove(nx: number, ny: number): void {
    this.touchMoveX = THREE.MathUtils.clamp(nx, -1, 1);
    this.touchMoveY = THREE.MathUtils.clamp(ny, -1, 1);
  }

  addTouchLook(dx: number, dy: number): void {
    if (this.screen !== 'playing' || this.modalOpen) return;
    const sens = 0.0042 * this.settings.sensitivity * (this.isAdsActive() ? 0.55 : 1);
    this.pYaw -= dx * sens;
    this.pPitch = THREE.MathUtils.clamp(this.pPitch - dy * sens, -1.05, 0.92);
  }

  setTouchFire(active: boolean): void {
    this.audio.unlock();
    if (active && !this.touchFire) {
      this.mouseLeftJustPressed = true;
    }
    this.touchFire = active;
  }

  setTouchAim(active: boolean): void {
    this.touchAim = active;
  }

  triggerTouchJump(): void {
    this.audio.unlock();
    if (this.dropPhase === 'carrier') this.jumpFromCarrier();
    else if (this.dropPhase === 'skydive') this.deployGlider();
    else this.jumpBufferTimer = 0.14;
  }

  triggerTouchReload(): void {
    this.startReload();
  }

  triggerTouchInteract(): void {
    this.tryInstantInteract();
  }

  triggerTouchEdit(): void {
    this.tryEditLookedBuild();
  }

  // Spectator controls
  enterSpectator(): void {
    const alive = this.bots.filter((b) => !b.eliminated);
    if (alive.length === 0) return;
    this.spectating = true;
    this.spectateIndex = 0;
    this.screen = 'playing';
    document.body.dataset.state = 'playing';
    this.callbacks.onScreenChange('playing');
    this.emitHudNow();
  }

  cycleSpectate(dir: 1 | -1): void {
    const alive = this.bots.filter((b) => !b.eliminated);
    if (alive.length === 0) return;
    this.spectateIndex = (this.spectateIndex + dir + alive.length) % alive.length;
    this.emitHudNow();
  }

  exitSpectatorToSummary(): void {
    this.spectating = false;
    if (this.pendingSummary) {
      this.screen = 'gameover';
      document.body.dataset.state = 'gameover';
      this.callbacks.onScreenChange('gameover');
      this.callbacks.onMatchEnd(this.pendingSummary);
    } else {
      this.returnToLobby();
    }
  }

  private isArenaMode(modeId: MatchConfig['modeId']): boolean {
    return (
      modeId === 'box_fights' ||
      modeId === 'build_1v1' ||
      modeId === 'tdm' ||
      modeId === 'ctf' ||
      modeId === 'training' ||
      modeId === 'creative'
    );
  }

  private hasInfiniteMaterials(): boolean {
    return this.config.modeId === 'creative' || this.config.modeId === 'training';
  }

  // Lifecycle transitions
  startMatch(config: MatchConfig, instantGround = false): void {
    this.audio.unlock();
    this.audio.stopLobbyMusic();
    const keepCustom = config.customMapId && this.activeCustomMap?.id === config.customMapId ? this.activeCustomMap : null;
    this.config = { ...config };
    this.clearDynamicEntities();
    this.activeCustomMap = keepCustom;
    this.clearInputs();
    this.modalOpen = false;
    this.spectating = false;
    this.photoMode = false;
    this.matchEnded = false;
    this.endBeatTimer = -1;
    this.pendingSummary = null;
    this.collectedRebootCards.clear();
    this.pingPos = null;
    this.pingMesh.visible = false;
    this.activeVehicleId = null;
    this.activeZipline = null;
    this.dynamicEvent = null;
    this.nextDynamicEventSec = 36;
    this.npcContract = null;
    this.scoreboard = null;
    this.coachTip = null;
    this.activeEmote = null;
    this.emoteTimer = 0;
    this.inspectTimer = 0;
    this.droneTimer = 0;
    this.droneMarkedCount = 0;
    this.playerCarryingFlag = false;
    this.killCamTimer = 0;
    this.killCamKiller = null;
    this.killCamWeapon = null;
    this.shotsFired = 0;
    this.shotsHit = 0;
    this.headshots = 0;
    this.weaponKills = {};
    this.botElims.clear();
    this.recordingFrames = [];
    this.recordingHighlights = [];
    this.replayRecordAccum = 0;

    // Apply seasonal biome palette & weather
    this.setSeasonTheme(config.seasonTheme ?? 'aurora_spring');
    const chosenWeather: WeatherType =
      config.weather === 'dynamic'
        ? (['clear', 'clear', 'rain', 'snow', 'fog', 'storm'][Math.floor(Math.random() * 6)] as WeatherType)
        : (config.weather ?? 'clear');
    this.weatherChangeTimer = 75;
    this.screen = 'playing'; // set before applyWeatherVisuals so gameplay fog applies
    this.applyWeatherVisuals(chosenWeather);

    // Reset harvest nodes visually & HP
    this.resetHarvestNodes();

    const useArena = Boolean(this.activeCustomMap) || this.isArenaMode(config.modeId);
    const forceInstant = instantGround || useArena || config.modeId === 'zone_wars';

    if (useArena) {
      this.activeArena = buildDedicatedArena(config.modeId, this.activeCustomMap ?? undefined);
      this.dynamicGroup.add(this.activeArena.group);
      for (const lp of this.activeArena.launchPads) {
        const m = createLaunchPadMesh();
        m.position.set(lp.x, lp.y, lp.z);
        this.dynamicGroup.add(m);
        this.launchPads.push({ ...lp, cooldown: 0 });
      }
      for (let i = 0; i < this.activeArena.upgradeBenches.length; i++) {
        const ub = this.activeArena.upgradeBenches[i];
        const m = createUpgradeBenchMesh();
        m.position.set(ub.x, ub.y, ub.z);
        this.dynamicGroup.add(m);
        this.upgradeBenches.push({ id: `ub_a_${i}`, ...ub, group: m });
      }
      if (this.activeArena.flagBluePos) {
        this.activeFlagBlueMesh = createFlagMesh(0x0ea5e9);
        this.activeFlagBlueMesh.position.set(this.activeArena.flagBluePos.x, this.activeArena.flagBluePos.y, this.activeArena.flagBluePos.z);
        this.dynamicGroup.add(this.activeFlagBlueMesh);
      }
      if (this.activeArena.flagRedPos) {
        this.activeFlagRedMesh = createFlagMesh(0xef4444);
        this.activeFlagRedMesh.position.set(this.activeArena.flagRedPos.x, this.activeArena.flagRedPos.y, this.activeArena.flagRedPos.z);
        this.dynamicGroup.add(this.activeFlagRedMesh);
      }
    }

    // Scoreboards for specialized modes
    if (config.modeId === 'tdm') {
      this.scoreboard = { blueScore: 0, redScore: 0, targetScore: this.activeCustomMap?.rules.targetScore ?? 15, blueLabel: 'AZUL', redLabel: 'VERMELHO' };
    } else if (config.modeId === 'ctf') {
      this.scoreboard = { blueScore: 0, redScore: 0, targetScore: this.activeCustomMap?.rules.targetScore ?? 3, blueLabel: 'AZUL', redLabel: 'VERMELHO', carryingFlag: false };
    } else if (config.modeId === 'build_1v1') {
      this.scoreboard = { blueScore: 0, redScore: 0, targetScore: 3, blueLabel: 'TU', redLabel: 'RIVAL [BOT]', round: 1, maxRounds: 5 };
    } else if (config.modeId === 'training') {
      this.scoreboard = { blueScore: 0, redScore: 0, targetScore: 20, blueLabel: 'ALVOS', redLabel: 'META', trainingHits: 0, trainingShots: 0, trainingStreak: 0, trainingMode: 'aim' };
      this.coachTip = 'AI Coach: Atinge os alvos móveis à frente (esfera azul = headshot). Experimenta as armas Míticas no suporte!';
    }

    // Storm
    this.stormCenters = generateStormCenters(Math.floor(Math.random() * 100000));
    this.matchElapsed = 0;
    this.stormDamageAccum = 0;
    const stormActive = this.activeCustomMap ? this.activeCustomMap.rules.stormEnabled : !useArena;
    this.stormMesh.visible = stormActive;

    // Reset player stats & combat state
    this.hp = 100;
    this.maxHp = 100;
    this.shield = useArena || config.modeId === 'zone_wars' ? 100 : forceInstant ? 50 : 25;
    this.maxShield = 100;
    this.maxOvershield = config.buildRules === 'zero_build' ? 50 : 0;
    this.overshield = this.maxOvershield;
    this.secondsSinceDamage = 99;
    this.knocked = false;
    this.eliminated = false;
    this.hurtFlash = 0;
    this.stamina = 100;
    this.isCrouching = false;
    this.isSliding = false;
    this.isReloading = false;
    this.usingConsumable = null;
    this.buildMode = false;
    this.eliminations = 0;
    this.damageDealt = 0;
    this.buildsPlaced = 0;
    this.chestsOpened = 0;
    this.killFeed = [];
    this.floatingDamages = [];
    this.nextSupplyDropSec = 26;

    // Mode-tailored starter loadouts
    if (config.modeId === 'box_fights' || config.modeId === 'build_1v1' || config.modeId === 'zone_wars') {
      this.inventory = [
        { kind: 'weapon', uid: this.nextUid(), weaponId: 'trovao_shotgun', rarity: 'epic', mag: 6, attachments: { grip: 'vertical' } },
        { kind: 'weapon', uid: this.nextUid(), weaponId: 'solari_ar', rarity: 'epic', mag: 30, attachments: { optic: 'holo' } },
        { kind: 'weapon', uid: this.nextUid(), weaponId: 'rajada_smg', rarity: 'rare', mag: 32 },
        { kind: 'consumable', uid: this.nextUid(), consumableType: 'shield_mini', rarity: 'uncommon', count: 4, maxStack: 6 },
        { kind: 'consumable', uid: this.nextUid(), consumableType: 'surge_flask', rarity: 'epic', count: 1, maxStack: 2 },
      ];
      this.ammo = { light: 220, medium: 220, heavy: 24, shells: 48, rockets: 4, energy: 40 };
      const sm = this.activeCustomMap?.rules.startingMaterials ?? 500;
      this.materials = { wood: sm, stone: sm, metal: sm };
      this.activeSlot = 0;
    } else if (config.modeId === 'tdm' || config.modeId === 'ctf') {
      this.inventory = [
        { kind: 'weapon', uid: this.nextUid(), weaponId: 'tridente_burst', rarity: 'rare', mag: 27, attachments: { optic: 'reflex' } },
        { kind: 'weapon', uid: this.nextUid(), weaponId: 'ciclo_auto_sg', rarity: 'rare', mag: 8 },
        { kind: 'weapon', uid: this.nextUid(), weaponId: 'esquadro_sniper', rarity: 'rare', mag: 4 },
        { kind: 'consumable', uid: this.nextUid(), consumableType: 'shield_big', rarity: 'rare', count: 2, maxStack: 3 },
        { kind: 'consumable', uid: this.nextUid(), consumableType: 'recon_drone', rarity: 'epic', count: 2, maxStack: 2 },
      ];
      this.ammo = { light: 180, medium: 240, heavy: 32, shells: 48, rockets: 4, energy: 40 };
      this.materials = { wood: 250, stone: 150, metal: 100 };
      this.activeSlot = 0;
    } else if (config.modeId === 'training' || config.modeId === 'creative') {
      this.inventory = [
        { kind: 'weapon', uid: this.nextUid(), weaponId: 'solari_ar', rarity: 'legendary', mag: 30, attachments: { optic: 'holo', grip: 'vertical' } },
        { kind: 'weapon', uid: this.nextUid(), weaponId: 'trovao_shotgun', rarity: 'legendary', mag: 6 },
        { kind: 'weapon', uid: this.nextUid(), weaponId: 'esquadro_sniper', rarity: 'legendary', mag: 4 },
        { kind: 'weapon', uid: this.nextUid(), weaponId: 'exotic_impulse', rarity: 'exotic', mag: 8 },
        { kind: 'consumable', uid: this.nextUid(), consumableType: 'recon_drone', rarity: 'epic', count: 2, maxStack: 2 },
      ];
      this.ammo = { light: 999, medium: 999, heavy: 99, shells: 180, rockets: 24, energy: 180 };
      this.materials = { wood: 999, stone: 999, metal: 999 };
      this.activeSlot = 0;
    } else if (forceInstant) {
      this.inventory = [
        { kind: 'weapon', uid: this.nextUid(), weaponId: 'solari_ar', rarity: 'rare', mag: 30, attachments: { optic: 'holo' } },
        { kind: 'weapon', uid: this.nextUid(), weaponId: 'trovao_shotgun', rarity: 'uncommon', mag: 6 },
        { kind: 'weapon', uid: this.nextUid(), weaponId: 'esquadro_sniper', rarity: 'rare', mag: 4 },
        { kind: 'consumable', uid: this.nextUid(), consumableType: 'shield_mini', rarity: 'uncommon', count: 3, maxStack: 6 },
        { kind: 'consumable', uid: this.nextUid(), consumableType: 'recon_drone', rarity: 'epic', count: 1, maxStack: 2 },
      ];
      this.ammo = { light: 90, medium: 120, heavy: 16, shells: 24, rockets: 2, energy: 24 };
      this.materials = { wood: 220, stone: 120, metal: 80 };
      this.activeSlot = 0;
    } else {
      this.inventory = [
        { kind: 'weapon', uid: this.nextUid(), weaponId: 'faisca_pistol', rarity: 'common', mag: 16 },
        { kind: 'consumable', uid: this.nextUid(), consumableType: 'bandage', rarity: 'common', count: 5, maxStack: 15 },
        { kind: 'consumable', uid: this.nextUid(), consumableType: 'shield_mini', rarity: 'uncommon', count: 2, maxStack: 6 },
        null,
        null,
      ];
      this.ammo = { light: 48, medium: 20, heavy: 0, shells: 0, rockets: 0, energy: 0 };
      this.materials = { wood: 80, stone: 30, metal: 20 };
      this.activeSlot = 0;
    }

    // Spawn Chests, Ground Loot & Island Mobility/Vault/NPCs/Train
    this.spawnWorldLootAndChests();
    if (!useArena) {
      this.spawnIslandExtras();
    }

    // Randomize Sky-Carrier flight path across island
    const angle = Math.random() * Math.PI * 2;
    this.carrierStart.set(Math.cos(angle) * 185, Math.sin(angle) * 185);
    this.carrierEnd.set(-Math.cos(angle) * 185, -Math.sin(angle) * 185);
    this.carrierProgress = 0.08;
    this.carrierMesh.visible = !useArena;

    if (useArena && this.activeArena) {
      const sp = this.activeArena.blueSpawns[0] ?? { x: 0, y: this.activeArena.floorY + 0.1, z: 10 };
      this.dropPhase = 'ground';
      this.px = sp.x;
      this.py = sp.y;
      this.pz = sp.z;
      this.pvx = 0; this.pvy = 0; this.pvz = 0;
      this.pYaw = 0; // face -Z into arena center / targets
      this.pPitch = -0.04;
      this.playerRig.root.visible = true;
      this.playerRig.setGliderVisible(false);
      const mDef = GAME_MODE_BY_ID[config.modeId];
      this.showAnnouncement(`${mDef.name} — ${mDef.objective}`, 3.5);
    } else if (forceInstant) {
      this.dropPhase = 'ground';
      const zwCenter = this.stormCenters[this.stormCenters.length - 1] ?? { x: 0, z: 0 };
      this.px = config.modeId === 'zone_wars' ? zwCenter.x - 18 : INSTANT_SPAWN_POS.x;
      this.pz = config.modeId === 'zone_wars' ? zwCenter.z + 22 : INSTANT_SPAWN_POS.z;
      this.py = groundHeightAt(this.px, this.pz);
      this.pvx = 0; this.pvy = 0; this.pvz = 0;
      this.pYaw = -0.26;
      this.pPitch = -0.06;
      this.playerRig.root.visible = true;
      this.playerRig.setGliderVisible(false);
      this.carrierProgress = 0.45;
      this.showAnnouncement(
        config.modeId === 'zone_wars'
          ? 'Zone Wars — tempestade rápida ativa!'
          : config.modeId === 'arena'
            ? 'Arena Ranked — +30 Sifão por eliminação!'
            : 'Combate iniciado — Metrópole Aurora à frente!',
      );
    } else {
      this.dropPhase = 'carrier';
      this.px = THREE.MathUtils.lerp(this.carrierStart.x, this.carrierEnd.x, this.carrierProgress);
      this.pz = THREE.MathUtils.lerp(this.carrierStart.y, this.carrierEnd.y, this.carrierProgress);
      this.py = 68;
      this.pvx = 0; this.pvy = 0; this.pvz = 0;
      this.pYaw = Math.atan2(this.carrierStart.x - this.carrierEnd.x, this.carrierStart.y - this.carrierEnd.y);
      this.pPitch = -0.35;
      this.playerRig.root.visible = false;
      this.playerRig.setGliderVisible(false);
      this.showAnnouncement('Aero-Arca em voo — prime ESPAÇO para saltar!');
    }

    // Spawn AI Bots (clearly tagged [BOT] / [BOT ALIADO])
    this.spawnBots(forceInstant);

    // Connect WebSocket room if Online Beta selected
    this.disconnectMultiplayer();
    if (config.networkMode === 'online_beta') {
      this.connectMultiplayer(config.roomCode);
    }

    this.spectateFreeCam = false;
    this.swapAnimTimer = 0.25;
    this.reloadStageSent = 0;
    this.lastStepIdx = 0;
    this.introTimer = !instantGround && !forceInstant && (this.settings.cinematicIntro ?? true) ? this.introDuration : 0;

    this.syncPlayerWeaponMesh();
    this.playerRig.root.position.set(this.px, this.py, this.pz);
    this.playerRig.root.rotation.set(0, this.pYaw, 0);

    this.computeCameraGoal(this.camPos, this.camLook);
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);

    this.screen = 'playing';
    this.playerRig.weaponMount.visible = true;
    this.updateAtmosphere(0);
    document.body.dataset.state = 'playing';
    this.callbacks.onScreenChange('playing');
    this.emitHudNow();
  }

  pauseGame(): void {
    if (this.screen !== 'playing') return;
    this.screen = 'paused';
    document.body.dataset.state = 'paused';
    this.clearInputs();
    if (document.pointerLockElement) document.exitPointerLock?.();
    this.callbacks.onScreenChange('paused');
    this.emitHudNow();
  }

  resumeGame(): void {
    if (this.screen !== 'paused') return;
    this.screen = 'playing';
    document.body.dataset.state = 'playing';
    this.clearInputs();
    this.lastTime = performance.now();
    this.callbacks.onScreenChange('playing');
    this.emitHudNow();
  }

  returnToLobby(): void {
    this.disconnectMultiplayer();
    this.clearDynamicEntities();
    this.clearInputs();
    this.modalOpen = false;
    this.spectating = false;
    this.spectateFreeCam = false;
    this.introTimer = 0;
    this.photoMode = false;
    this.activeVehicleId = null;
    this.activeCustomMap = null;
    this.stormMesh.visible = false;
    this.pingMesh.visible = false;
    this.weatherPoints.visible = false;
    this.island.terrainMat.roughness = 0.9;
    this.screen = 'title';
    document.body.dataset.state = 'title';
    if (document.pointerLockElement) document.exitPointerLock?.();
    this.setupLobbyPose(true);
    this.setLobbyBackground(this.activeLobbyBg);
    this.callbacks.onScreenChange('title');
    this.emitHudNow();
  }

  private setupLobbyPose(withDrop = false): void {
    const lpy = groundHeightAt(LOBBY_PLATFORM_POS.x, LOBBY_PLATFORM_POS.z);
    this.lobbyIntroTimer = withDrop && !this.isSoftwareGl ? 0.32 : 0;
    this.playerRig.root.visible = true;
    this.playerRig.setGliderVisible(false);
    this.playerRig.buildTablet.visible = false;
    this.playerRig.consumableProp.visible = false;
    this.playerRig.swingArc.visible = false;
    this.lobbyTurntableYaw = this.lobbyCameraView === 'back' ? 0.24 : Math.PI + 0.24;
    this.playerRig.root.rotation.set(0, this.lobbyTurntableYaw, 0);
    this.playerRig.root.position.set(LOBBY_PLATFORM_POS.x, lpy + 0.65, LOBBY_PLATFORM_POS.z);
    this.playerRig.root.scale.set(1, 1, 1);
    this.playerRig.bodyGroup.position.set(0, 0, 0);
    this.playerRig.bodyGroup.rotation.set(0, 0, 0);
    this.playerRig.bodyGroup.scale.set(1, 1, 1);
    this.playerRig.leftLeg.rotation.set(0, 0, -0.055);
    this.playerRig.rightLeg.rotation.set(0, 0, 0.055);
    this.playerRig.leftShin.rotation.set(0.04, 0, 0);
    this.playerRig.rightShin.rotation.set(0.04, 0, 0);
    this.playerRig.leftArm.rotation.set(0.06, 0, -0.15);
    this.playerRig.rightArm.rotation.set(0.06, 0, 0.15);
    this.playerRig.leftForearm.rotation.set(0.14, 0, 0.05);
    this.playerRig.rightForearm.rotation.set(0.14, 0, -0.05);
    // Hide handheld weapon mesh in lobby idle so hero's chest emblem, skin, and visor stay 100% clear
    this.playerRig.weaponMount.visible = false;
    const pk = PICKAXES.find((p) => p.id === this.cosmetics.pickaxeId);
    const wr = WRAPS.find((w) => w.id === this.cosmetics.wrapId);
    this.playerRig.setWeapon('ar', 0x38bdf8, pk, wr);

    this.camera.fov = 42;
    this.camera.updateProjectionMatrix();
    const narrow = this.camera.aspect < 0.78;
    this.camera.position.set(LOBBY_PLATFORM_POS.x - 0.1, lpy + (narrow ? 2.15 : 2.18), LOBBY_PLATFORM_POS.z + (narrow ? 6.1 : 4.45));
    this.camera.lookAt(LOBBY_PLATFORM_POS.x, lpy + (narrow ? 1.56 : 1.58), LOBBY_PLATFORM_POS.z - 2.0);
    this.carrierMesh.visible = true;
  }

  private nextUid(): string {
    return `u${this.uidCounter++}`;
  }

  private showAnnouncement(msg: string, duration = 3.2): void {
    this.announcement = msg;
    this.announcementTimer = duration;
  }

  private resetHarvestNodes(): void {
    for (const node of this.island.harvestNodes) {
      if (!node.alive) {
        node.alive = true;
        node.hp = node.maxHp;
        if (node.instanceMesh && node.instanceIndex !== undefined) {
          _dummy.position.set(node.x, node.y - 0.12, node.z);
          _dummy.rotation.set(0, 0, 0);
          _dummy.scale.setScalar(1);
          _dummy.updateMatrix();
          node.instanceMesh.setMatrixAt(node.instanceIndex, _dummy.matrix);
          node.instanceMesh.instanceMatrix.needsUpdate = true;
          if (node.instanceMeshSecondary) {
            node.instanceMeshSecondary.setMatrixAt(node.instanceIndex, _dummy.matrix);
            node.instanceMeshSecondary.instanceMatrix.needsUpdate = true;
          }
        }
      } else {
        node.hp = node.maxHp;
      }
    }
  }

  private clearDynamicEntities(): void {
    while (this.dynamicGroup.children.length > 0) {
      this.dynamicGroup.remove(this.dynamicGroup.children[0]);
    }
    this.activeArena = null;
    this.activeFlagBlueMesh = null;
    this.activeFlagRedMesh = null;
    this.vehicles = [];
    this.activeVehicleId = null;
    this.trainGroup = null;
    this.launchPads = [];
    this.ziplines = [];
    this.activeZipline = null;
    this.upgradeBenches = [];
    this.vault = null;
    this.underwaterCache = null;
    this.npcs = [];
    this.replayActorPool = [];
    this.chests = [];
    this.loots = [];
    this.supplyDrops = [];
    this.bots = [];
    this.projectiles = [];
    this.tracers = [];
    this.fallingDebris = [];
    for (const lb of this.lightningBolts) {
      lb.line.geometry.dispose();
      (lb.line.material as THREE.Material).dispose();
    }
    this.lightningBolts = [];
    this.placedBuilds = [];
    this.buildMeshes.clear();
    this.buildKeys.clear();
    this.previewGroup = null;
    this.previewKey = '';
  }

  private spawnIslandExtras(): void {
    // 1. Tactical Battle Royale Vehicles (combat mobility only — zero traffic/garages!)
    const vDefs: Array<{ kind: VehicleKind; label: string; x: number; z: number; maxHp: number; maxSpeed: number }> = [
      { kind: 'car', label: 'Coupé Tático', x: -24, z: 24, maxHp: 600, maxSpeed: 28 },
      { kind: 'moto', label: 'Mota Relâmpago', x: -58, z: 20, maxHp: 350, maxSpeed: 33 },
      { kind: 'jeep', label: 'Jipe 4×4 Aurora', x: 18, z: -2, maxHp: 850, maxSpeed: 24 },
      { kind: 'boat', label: 'Lancha Atlântico', x: 22, z: 72, maxHp: 550, maxSpeed: 26 },
      { kind: 'heli', label: 'Sky-Copter BR', x: -102, z: -16, maxHp: 900, maxSpeed: 27 },
    ];
    vDefs.forEach((vd, idx) => {
      const { group, rotor } = createVehicleMesh(vd.kind);
      const y = vd.kind === 'boat' ? WATER_LEVEL : Math.max(WATER_LEVEL + 0.1, groundHeightAt(vd.x, vd.z));
      group.position.set(vd.x, y, vd.z);
      this.dynamicGroup.add(group);
      this.vehicles.push({
        id: `veh_${idx}`,
        kind: vd.kind,
        label: vd.label,
        x: vd.x,
        y,
        z: vd.z,
        yaw: idx * 0.8,
        speed: 0,
        vy: 0,
        hp: vd.maxHp,
        maxHp: vd.maxHp,
        boost: 100,
        maxSpeed: vd.maxSpeed,
        group,
        rotor,
      });
    });

    // 2. Moving Expresso Aurora Train looping around central island corridor
    this.trainGroup = createTrainMesh();
    this.trainAngle = 0.55;
    this.dynamicGroup.add(this.trainGroup);

    // 3. Tactical Launch Pads
    const padCoords: Array<[number, number]> = [
      [-12, 16], [4, -92], [-66, 36], [78, 22], [96, -8],
    ];
    for (const [px, pz] of padCoords) {
      const py = groundHeightAt(px, pz);
      const m = createLaunchPadMesh();
      m.position.set(px, py, pz);
      this.dynamicGroup.add(m);
      this.launchPads.push({ x: px, y: py, z: pz, boostY: 32, boostFwd: 18, cooldown: 0 });
    }

    // 4. Ziplines linking elevated tactical rotations
    const zipPairs: Array<[number, number, number, number]> = [
      [0, -28, 4, -84],
      [-50, 22, -20, 4],
      [78, 28, 90, -10],
    ];
    for (const [ax, az, bx, bz] of zipPairs) {
      const ay = groundHeightAt(ax, az);
      const by = groundHeightAt(bx, bz);
      this.dynamicGroup.add(createZiplineVisual(ax, ay, az, bx, by, bz));
      this.ziplines.push({ ax, ay, az, bx, by, bz });
    }

    // 5. Weapon Upgrade Stations (rarity upgrade + attachments)
    const benchCoords: Array<[number, number]> = [
      [-19, 28], [-64, 29], [-91, -4], [74, 44],
    ];
    benchCoords.forEach(([bx, bz], i) => {
      const by = groundHeightAt(bx, bz);
      const m = createUpgradeBenchMesh();
      m.position.set(bx, by, bz);
      this.dynamicGroup.add(m);
      this.upgradeBenches.push({ id: `ub_${i}`, x: bx, y: by, z: bz, group: m });
    });

    // 6. Secret Keycard Vault at Abrigo Ômega (56, -80)
    const vx = 56, vz = -79;
    const vy = groundHeightAt(vx, vz);
    const vBuilt = createVaultDoorMesh();
    vBuilt.group.position.set(vx, vy, vz);
    this.dynamicGroup.add(vBuilt.group);
    this.vault = { x: vx, y: vy, z: vz, open: false, openAnim: 0, door: vBuilt.door, light: vBuilt.light };

    // 7. Underwater Crystal Cache in Lagoa Cristal
    const cx = 8, cz = 64;
    const cMesh = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.95, 0),
      new THREE.MeshStandardMaterial({ color: 0x2dd4bf, emissive: 0x14b8a6, emissiveIntensity: 1.2, roughness: 0.15 }),
    );
    cMesh.position.set(cx, WATER_LEVEL + 0.25, cz);
    this.dynamicGroup.add(cMesh);
    this.underwaterCache = { x: cx, y: WATER_LEVEL, z: cz, opened: false, mesh: cMesh };

    // 8. Battle Royale Contract NPCs (strictly combat contracts & tactical loot — NO life sim)
    const npcDefs: Array<{ id: string; name: string; role: string; x: number; z: number; color: string; contract: NpcContract }> = [
      {
        id: 'npc_kael',
        name: 'Comandante Kael',
        role: 'Contrato de Eliminação BR',
        x: -8, z: 24, color: '#0ea5e9',
        contract: { npcName: 'Comandante Kael', title: 'Elimina 2 adversários', metric: 'eliminations', current: 0, target: 2, rewardLabel: 'Carabina Solaris Mítica + Escudo', completed: false },
      },
      {
        id: 'npc_vega',
        name: 'Exploradora Vega',
        role: 'Contrato de Saque BR',
        x: -60, z: 26, color: '#a855f7',
        contract: { npcName: 'Exploradora Vega', title: 'Abre 2 baús na ilha', metric: 'chests', current: 0, target: 2, rewardLabel: 'Cartão de Acesso Ômega + 100 Metal', completed: false },
      },
      {
        id: 'npc_orion',
        name: 'Técnico Orion',
        role: 'Contrato de Construção BR',
        x: 68, z: 42, color: '#f59e0b',
        contract: { npcName: 'Técnico Orion', title: 'Coloca 5 estruturas', metric: 'builds', current: 0, target: 5, rewardLabel: 'Pistola Impulso Exótica + Drone', completed: false },
      },
    ];
    for (const nd of npcDefs) {
      const ny = groundHeightAt(nd.x, nd.z);
      const grp = createNpcMesh(nd.color);
      grp.position.set(nd.x, ny, nd.z);
      this.dynamicGroup.add(grp);
      this.npcs.push({ ...nd, y: ny, talked: false, group: grp });
    }
  }

  private spawnWorldLootAndChests(): void {
    const chestPool = this.activeArena ? this.activeArena.chestSpots : this.island.chestSpots;
    for (let i = 0; i < chestPool.length; i++) {
      const spot = chestPool[i];
      const { group, lid, glow } = createChestMesh();
      group.position.set(spot.x, spot.y, spot.z);
      this.dynamicGroup.add(group);
      this.chests.push({
        id: `chest_${i}`,
        x: spot.x,
        y: spot.y,
        z: spot.z,
        highTier: Boolean(spot.highTier),
        opened: false,
        lidAngle: 0,
        group,
        lid,
        glow,
      });
    }

    const normalWeapons = WEAPONS.filter((w) => !w.fixedRarity);
    const lootPool: Array<{ x: number; y: number; z: number; forceWeaponId?: string }> = this.activeArena
      ? this.activeArena.lootSpots
      : this.island.lootSpots;
    for (const spot of lootPool) {
      if (spot.forceWeaponId) {
        const w = WEAPON_BY_ID[spot.forceWeaponId];
        if (w) {
          this.spawnItemLoot(spot.x, spot.y, spot.z, {
            kind: 'weapon',
            uid: this.nextUid(),
            weaponId: w.id,
            rarity: w.fixedRarity ?? 'legendary',
            mag: w.magSize,
          });
        }
        continue;
      }
      if (Math.random() < 0.72) {
        const w = normalWeapons[Math.floor(Math.random() * normalWeapons.length)] ?? WEAPONS[0];
        const rarity = rollWeightedRarity('common');
        this.spawnItemLoot(spot.x, spot.y, spot.z, {
          kind: 'weapon',
          uid: this.nextUid(),
          weaponId: w.id,
          rarity,
          mag: w.magSize,
        });
        this.spawnAmmoLoot(spot.x + 0.85, spot.y, spot.z + 0.4, w.ammoType, w.magSize);
      } else {
        const cTypes: ConsumableType[] = ['bandage', 'medkit', 'shield_big', 'shield_mini', 'surge_flask'];
        const ct = cTypes[Math.floor(Math.random() * cTypes.length)];
        const cDef = CONSUMABLES[ct];
        this.spawnItemLoot(spot.x, spot.y, spot.z, {
          kind: 'consumable',
          uid: this.nextUid(),
          consumableType: ct,
          rarity: cDef.rarity,
          count: ct === 'shield_mini' ? 2 : ct === 'bandage' ? 5 : 1,
          maxStack: cDef.maxStack,
        });
      }
    }
  }

  private spawnItemLoot(x: number, y: number, z: number, item: InventoryItem): void {
    const g = new THREE.Group();
    const rHex = RARITY_META[item.rarity].hex;

    if (item.kind === 'weapon') {
      const def = WEAPON_BY_ID[item.weaponId];
      const wm = createWeaponMesh(def ? def.category : 'ar', rHex);
      wm.position.set(0, 0.55, 0);
      wm.scale.setScalar(1.18);
      g.add(wm);
    } else {
      const cDef = CONSUMABLES[item.consumableType];
      const body = new THREE.Mesh(
        item.consumableType === 'medkit'
          ? new THREE.BoxGeometry(0.55, 0.4, 0.42)
          : new THREE.CylinderGeometry(0.22, 0.25, item.consumableType === 'shield_big' ? 0.52 : 0.36, 10),
        new THREE.MeshStandardMaterial({
          color: cDef.color,
          emissive: cDef.color,
          emissiveIntensity: 0.35,
          roughness: 0.25,
        }),
      );
      body.position.y = 0.45;
      g.add(body);
    }

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.32, 0.52, 16),
      new THREE.MeshBasicMaterial({ color: rHex, side: THREE.DoubleSide, transparent: true, opacity: 0.72, depthWrite: false }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.05;
    g.add(ring);

    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.28, 1.8, 8, 1, true),
      new THREE.MeshBasicMaterial({ color: rHex, transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false }),
    );
    beam.position.y = 0.9;
    g.add(beam);

    g.position.set(x, y, z);
    this.dynamicGroup.add(g);
    this.loots.push({
      id: this.nextUid(),
      x, y, z,
      kind: 'item',
      item,
      mesh: g,
      bobPhase: Math.random() * Math.PI * 2,
    });
  }

  private spawnAmmoLoot(x: number, y: number, z: number, ammoType: AmmoType, amount: number): void {
    const g = new THREE.Group();
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.28, 0.32),
      new THREE.MeshStandardMaterial({ color: 0x4d7c0f, roughness: 0.65, metalness: 0.25 }),
    );
    box.position.y = 0.16;
    const cap = new THREE.Mesh(
      new THREE.BoxGeometry(0.44, 0.06, 0.34),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4 }),
    );
    cap.position.y = 0.3;
    g.add(box, cap);
    g.position.set(x, y, z);
    this.dynamicGroup.add(g);
    this.loots.push({
      id: this.nextUid(),
      x, y, z,
      kind: 'ammo',
      ammoType,
      ammoAmount: Math.max(4, Math.round(amount)),
      mesh: g,
      bobPhase: Math.random() * Math.PI * 2,
    });
  }

  private spawnMatLoot(x: number, y: number, z: number, matType: BuildMaterialType, amount: number): void {
    const g = new THREE.Group();
    const m = new THREE.Mesh(
      new THREE.BoxGeometry(0.48, 0.24, 0.48),
      new THREE.MeshStandardMaterial({ color: MATERIAL_META[matType].hex, roughness: 0.7 }),
    );
    m.position.y = 0.14;
    g.add(m);
    g.position.set(x, y, z);
    this.dynamicGroup.add(g);
    this.loots.push({
      id: this.nextUid(),
      x, y, z,
      kind: 'mats',
      matType,
      matAmount: amount,
      mesh: g,
      bobPhase: Math.random() * Math.PI * 2,
    });
  }

  private spawnRebootCard(x: number, y: number, z: number, allyId: string, allyName: string): void {
    const g = new THREE.Group();
    const card = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.62, 0.08),
      new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x06b6d4, emissiveIntensity: 1.1, roughness: 0.2 }),
    );
    card.position.y = 0.7;
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.25, 8, 8, 1, true),
      new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false }),
    );
    beam.position.y = 4;
    g.add(card, beam);
    g.position.set(x, y, z);
    this.dynamicGroup.add(g);
    this.loots.push({
      id: this.nextUid(),
      x, y, z,
      kind: 'reboot_card',
      allyId,
      allyName,
      mesh: g,
      bobPhase: 0,
    });
  }

  private spawnBots(instantGround: boolean): void {
    const modeId = this.config.modeId;
    const allyCount =
      modeId === 'tdm' || modeId === 'ctf'
        ? 3
        : this.config.teamMode === 'duos'
          ? 1
          : this.config.teamMode === 'squads'
            ? 3
            : 0;
    const rawEnemies =
      modeId === 'build_1v1'
        ? 1
        : modeId === 'box_fights'
          ? 3
          : modeId === 'tdm' || modeId === 'ctf'
            ? 4
            : modeId === 'training'
              ? 2
              : modeId === 'creative'
                ? (this.activeCustomMap ? this.activeCustomMap.rules.botCount : 2)
                : Math.max(4, Math.min(36, this.config.botCount));
    const enemyCount = Math.max(0, rawEnemies);
    const totalBots = allyCount + enemyCount;
    const archetypes: BotArchetype[] = ['aggressor', 'sniper', 'survivor'];

    for (let i = 0; i < totalBots; i++) {
      const isAlly = i < allyCount;
      const callsign = BOT_CALLSIGNS[i % BOT_CALLSIGNS.length];
      const name = isAlly ? `[BOT ALIADO] ${callsign}` : `[BOT] ${callsign}`;
      const archetype = archetypes[i % archetypes.length];
      const skin = SKINS[(i + 1) % SKINS.length];
      const glider = GLIDERS[i % GLIDERS.length];

      let bx = 0;
      let by = 0;
      let bz = 0;
      if (this.activeArena) {
        const pool = isAlly ? this.activeArena.blueSpawns : this.activeArena.redSpawns;
        const sp = pool[i % Math.max(1, pool.length)] ?? { x: 0, y: this.activeArena.floorY + 0.1, z: isAlly ? 12 : -12 };
        bx = sp.x + ((i % 3) - 1) * 2.4;
        bz = sp.z + (isAlly ? -1.5 : 1.5);
        by = sp.y;
      } else if (isAlly) {
        bx = this.px + (i - 1) * 4.5 + 3.5;
        bz = this.pz + 2.5;
        by = groundHeightAt(bx, bz);
      } else if (modeId === 'zone_wars') {
        const ang = ((i - allyCount) / Math.max(1, enemyCount)) * Math.PI * 2;
        const rad = 22 + Math.random() * 28;
        const zwCenter = this.stormCenters[this.stormCenters.length - 1] ?? { x: 0, z: 0 };
        bx = zwCenter.x + Math.cos(ang) * rad;
        bz = zwCenter.z + Math.sin(ang) * rad;
        by = groundHeightAt(bx, bz);
      } else if (i === allyCount && instantGround) {
        bx = -4;
        bz = -2;
        by = groundHeightAt(bx, bz);
      } else {
        for (let tries = 0; tries < 20; tries++) {
          const ang = Math.random() * Math.PI * 2;
          const rad = 28 + Math.random() * 112;
          const cx = Math.cos(ang) * rad;
          const cz = Math.sin(ang) * rad;
          if (groundHeightAt(cx, cz) > WATER_LEVEL + 1.0 && Math.hypot(cx - this.px, cz - this.pz) > 26) {
            bx = cx;
            bz = cz;
            break;
          }
        }
        by = groundHeightAt(bx, bz);
      }

      const weaponId =
        archetype === 'aggressor'
          ? (i % 2 === 0 ? 'rajada_smg' : 'trovao_shotgun')
          : archetype === 'sniper'
            ? (i % 3 === 0 ? 'esquadro_sniper' : 'tridente_burst')
            : 'solari_ar';
      const rarity = rollWeightedRarity(modeId === 'zone_wars' || modeId === 'arena' ? 'rare' : archetype === 'sniper' ? 'uncommon' : 'common');
      const rig = createCharacterModel(skin.id, glider.id, this.textures, {
        isAlly,
        isBot: true,
        withLaser: archetype === 'sniper' && !isAlly,
      });
      const wDef = WEAPON_BY_ID[weaponId];
      rig.setWeapon(wDef.category, RARITY_META[rarity].hex);
      const startInAir = !instantGround && !isAlly && !this.activeArena;
      rig.root.position.set(bx, startInAir ? by + 35 + Math.random() * 22 : by, bz);
      rig.setGliderVisible(startInAir);
      this.dynamicGroup.add(rig.root);

      this.bots.push({
        id: `bot_${i}`,
        name,
        isAlly,
        archetype,
        skinId: skin.id,
        x: bx,
        y: startInAir ? by + 35 + Math.random() * 22 : by,
        z: bz,
        vx: 0,
        vy: 0,
        vz: 0,
        yaw: Math.random() * Math.PI * 2,
        hp: 100,
        maxHp: 100,
        shield: isAlly ? 50 : Math.random() < 0.5 ? 25 : 50,
        maxShield: 100,
        knocked: false,
        bleedTimer: 35,
        eliminated: false,
        koTimer: 0,
        weaponId,
        rarity,
        fireCooldown: 1.0 + Math.random() * 1.4,
        strafeDir: Math.random() < 0.5 ? 1 : -1,
        strafeTimer: 1.5 + Math.random() * 2,
        wanderX: bx + (Math.random() - 0.5) * 40,
        wanderZ: bz + (Math.random() - 0.5) * 40,
        hitFlash: 0,
        gaitDist: 0,
        telegraphTimer: 0,
        telegraphTargetX: 0,
        telegraphTargetY: 0,
        telegraphTargetZ: 0,
        buildCooldown: 0,
        rig,
        dropPhase: startInAir ? 'glider' : 'ground',
        hasRebootCard: false,
      });
    }

    this.totalCount = 1 + totalBots;
    this.aliveCount = this.totalCount;
  }

  private syncPlayerWeaponMesh(): void {
    this.playerRig.weaponMount.visible = this.screen !== 'title';
    const pk = PICKAXES.find((p) => p.id === this.cosmetics.pickaxeId) ?? PICKAXES[0];
    const wr = WRAPS.find((w) => w.id === this.cosmetics.wrapId) ?? WRAPS[0];
    if (this.activeSlot === -1) {
      this.playerRig.setWeapon('pickaxe', 0xf5b800, pk, wr);
      return;
    }
    const item = this.inventory[this.activeSlot];
    if (!item || item.kind === 'consumable') {
      this.playerRig.setWeapon('pickaxe', 0xf5b800, pk, wr);
      return;
    }
    const def = WEAPON_BY_ID[item.weaponId];
    this.playerRig.setWeapon(def ? def.category : 'ar', RARITY_META[item.rarity].hex, pk, wr);
  }

  private jumpFromCarrier(): void {
    this.dropPhase = 'skydive';
    this.playerRig.root.visible = true;
    this.pvy = -8;
    this.audio.playJump();
    this.showAnnouncement('Queda livre — prime ESPAÇO para abrir o planador!', 2.8);
    this.emitHudNow();
  }

  private deployGlider(): void {
    if (this.dropPhase === 'glider') return;
    this.dropPhase = 'glider';
    this.playerRig.setGliderVisible(true);
    this.audio.playGliderDeploy();
    this.emitHudNow();
  }

  private isAdsActive(): boolean {
    if (this.dropPhase !== 'ground' || this.buildMode || this.knocked || this.spectating) return false;
    const item = this.activeSlot >= 0 ? this.inventory[this.activeSlot] : null;
    if (!item || item.kind !== 'weapon') return false;
    return this.mouseRight || this.touchAim;
  }

  private startReload(): void {
    if (this.isReloading || this.activeSlot < 0 || this.dropPhase !== 'ground' || this.buildMode) return;
    const item = this.inventory[this.activeSlot];
    if (!item || item.kind !== 'weapon') return;
    const def = WEAPON_BY_ID[item.weaponId];
    const maxMag = getEffectiveMagSize(item.weaponId, item.attachments);
    if (!def || item.mag >= maxMag || (this.ammo[def.ammoType] ?? 0) <= 0) return;
    const relTime = getEffectiveReloadTime(item.weaponId, item.attachments);
    this.isReloading = true;
    this.reloadDuration = relTime;
    this.reloadTimer = relTime;
    this.reloadStageSent = 1;
    this.usingConsumable = null;
    this.audio.playReloadStage('eject');
    this.emitHudNow();
  }

  private spawnBurst(
    x: number,
    y: number,
    z: number,
    count: number,
    r: number,
    g: number,
    b: number,
    speed: number,
    size = 0.24,
    gravity = 14,
  ): void {
    for (let i = 0; i < count; i++) {
      const slot = this.particlePool[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % MAX_PARTICLES;
      const a = Math.random() * Math.PI * 2;
      const up = 0.2 + Math.random() * 0.9;
      const spd = speed * (0.4 + Math.random() * 0.75);
      slot.active = true;
      slot.x = x;
      slot.y = y;
      slot.z = z;
      slot.vx = Math.cos(a) * spd;
      slot.vy = up * spd;
      slot.vz = Math.sin(a) * spd;
      slot.maxLife = 0.28 + Math.random() * 0.34;
      slot.life = slot.maxLife;
      slot.size = size * (0.6 + Math.random() * 0.8);
      slot.gravity = gravity;
      slot.r = r;
      slot.g = g;
      slot.b = b;
    }
  }

  private spawnTracer(x1: number, y1: number, z1: number, x2: number, y2: number, z2: number, colorHex: number): void {
    const geo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(x1, y1, z1),
      new THREE.Vector3(x2, y2, z2),
    ]);
    const mat = new THREE.LineBasicMaterial({ color: colorHex, transparent: true, opacity: 0.85 });
    const line = new THREE.Line(geo, mat);
    this.dynamicGroup.add(line);
    this.tracers.push({ line, life: 0.085 });
  }

  private addFloatingDamage(wx: number, wy: number, wz: number, amount: number, isShield: boolean, isHeadshot: boolean): void {
    this.floatingDamages.push({
      id: this.nextUid(),
      x: 50,
      y: 50,
      wx: wx + (Math.random() - 0.5) * 0.4,
      wy: wy + 0.3,
      wz: wz + (Math.random() - 0.5) * 0.4,
      amount: Math.round(amount),
      isShield,
      isHeadshot,
      age: 0,
    });
    if (this.floatingDamages.length > 14) {
      this.floatingDamages.shift();
    }
  }

  private pushKillFeed(killer: string, victim: string, weapon: string, isPlayerKiller: boolean, isPlayerVictim: boolean): void {
    this.killFeed.unshift({
      id: this.nextUid(),
      killer,
      victim,
      weapon,
      isPlayerKiller,
      isPlayerVictim,
      timestamp: this.worldTime,
    });
    if (this.killFeed.length > 5) this.killFeed.length = 5;
  }

  // --- Main Game Loop with Software-WebGL afterDraw Pacing ---

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 85);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.ALREADY_SIGNALED;
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = (): void => {
    if (this.disposed) return;

    const now = performance.now();
    const rawDt = Math.max(0.001, (now - this.lastTime) / 1000);
    this.lastTime = now;
    const dt = Math.min(rawDt, 0.05);

    this.fpsAccum += rawDt;
    this.fpsFrames += 1;
    if (this.fpsAccum >= 0.5) {
      this.currentFps = Math.round(this.fpsFrames / this.fpsAccum);
      this.fpsAccum = 0;
      this.fpsFrames = 0;
      if (this.settings.adaptiveResolution && !this.isSoftwareGl && this.screen === 'playing') {
        this.adaptiveFpsSum += this.currentFps;
        this.adaptiveFpsSamples += 1;
        this.adaptiveTimer += 0.5;
        if (this.adaptiveTimer >= 2.5 && this.adaptiveFpsSamples > 0) {
          const avg = this.adaptiveFpsSum / this.adaptiveFpsSamples;
          const next = resolveAdaptiveScale(this.activeResScale, avg, 55);
          if (Math.abs(next - this.activeResScale) >= 0.01) {
            this.activeResScale = next;
            const spec = getGraphicsProfileSpec(this.settings.graphicsQuality);
            const dprBase = Math.min(window.devicePixelRatio || 1, spec.maxDpr);
            this.renderer.setPixelRatio(Math.max(0.6, dprBase * this.activeResScale));
          }
          this.adaptiveTimer = 0;
          this.adaptiveFpsSum = 0;
          this.adaptiveFpsSamples = 0;
        }
      }
    }

    this.worldTime += dt;

    // Next-Gen GLSL sky, ocean waves, foliage wind, drifting clouds & dynamic day/night
    if (this.screen !== 'paused') {
      this.updateAtmosphere(dt);
      this.island.oceanMesh.position.y = WATER_LEVEL;
      for (let i = 0; i < this.island.clouds.length; i++) {
        const c = this.island.clouds[i];
        c.position.x += dt * (1.2 + (i % 3) * 0.4);
        if (c.position.x > 310) c.position.x = -310;
      }
    }

    if (this.screen === 'title') {
      const lpy = groundHeightAt(LOBBY_PLATFORM_POS.x, LOBBY_PLATFORM_POS.z);
      this.updateLobby(dt);
      this.updateWeatherParticles(dt, LOBBY_PLATFORM_POS.x, lpy + 2, LOBBY_PLATFORM_POS.z);
      this.updateAmbientParticles(dt, LOBBY_PLATFORM_POS.x, lpy + 2, LOBBY_PLATFORM_POS.z);
      this.audio.updateAmbient(dt, {
        screen: 'title',
        biome: 'beach',
        weather: this.weather,
        nearWater: true,
        inStorm: false,
        speed: 0,
      });
    } else if (this.screen === 'replay') {
      this.updateReplayPlayback(dt);
      this.hudEmitAccum += dt;
      if (this.hudEmitAccum >= 0.12) {
        this.hudEmitAccum = 0;
        this.emitHudNow();
      }
    } else if (this.screen === 'playing') {
      this.updateHitstopAndEffects(dt);
      const simDt = this.hitstopTimer > 0 || this.photoMode ? 0 : dt;
      if (simDt > 0) {
        this.updatePlaying(simDt);
      }
      this.updateCamera(dt);
      this.hudEmitAccum += dt;
      if (this.hudEmitAccum >= 0.1) {
        this.hudEmitAccum = 0;
        this.emitHudNow();
      }
    }

    this.mouseLeftJustPressed = false;
    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private applyEmotePose(rig: CharacterRig, t: number, kind: EmoteDef['animKind']): void {
    if (kind === 'wave') {
      rig.leftArm.rotation.set(Math.PI * 0.85, 0, 0.35 + Math.sin(t * 11) * 0.35);
      rig.rightArm.rotation.set(-0.08, 0, -0.18);
      rig.headGroup.rotation.z = Math.sin(t * 5) * 0.12;
    } else if (kind === 'victory_spin') {
      rig.bodyGroup.rotation.y = t * 5.2;
      rig.leftArm.rotation.set(Math.PI * 0.8, 0, 0.4);
      rig.rightArm.rotation.set(Math.PI * 0.8, 0, -0.4);
      rig.bodyGroup.position.y = Math.abs(Math.sin(t * 6)) * 0.25;
    } else if (kind === 'pulse_dance') {
      rig.bodyGroup.position.y = Math.abs(Math.sin(t * 8)) * 0.16;
      rig.leftArm.rotation.set(Math.sin(t * 8) * 1.1, 0, 0.35);
      rig.rightArm.rotation.set(-Math.sin(t * 8) * 1.1, 0, -0.35);
      rig.leftLeg.rotation.x = Math.sin(t * 8) * 0.35;
      rig.rightLeg.rotation.x = -Math.sin(t * 8) * 0.35;
    } else if (kind === 'salute') {
      rig.rightArm.rotation.set(Math.PI * 0.72, 0.3, -0.15);
      rig.leftArm.rotation.set(0.05, 0, 0.1);
    } else if (kind === 'flex') {
      rig.leftArm.rotation.set(0.8, 0, 1.1 + Math.sin(t * 6) * 0.12);
      rig.rightArm.rotation.set(0.8, 0, -1.1 - Math.sin(t * 6) * 0.12);
    } else {
      // hover
      rig.bodyGroup.position.y = 0.32 + Math.sin(t * 4) * 0.12;
      rig.leftArm.rotation.set(0.15, 0, 0.65);
      rig.rightArm.rotation.set(0.15, 0, -0.65);
    }
  }

  private updateWeatherParticles(dt: number, cx: number, cy: number, cz: number): void {
    if (!this.weatherPoints.visible) return;
    const isSnow = this.weather === 'snow';
    const fall = isSnow ? 3.2 : 24;
    const drift = isSnow ? Math.sin(this.worldTime * 1.4) * 1.6 : 3.5;
    const arr = this.weatherPosArr;
    for (let i = 0; i < arr.length; i += 3) {
      arr[i] += drift * dt;
      arr[i + 1] -= fall * dt;
      if (arr[i + 1] < cy - 4) {
        arr[i] = cx + (Math.random() - 0.5) * 58;
        arr[i + 1] = cy + 16 + Math.random() * 14;
        arr[i + 2] = cz + (Math.random() - 0.5) * 58;
      }
    }
    (this.weatherPoints.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  }

  private updateAmbientParticles(dt: number, cx: number, cy: number, cz: number): void {
    if (!this.ambientPoints || !this.ambientPoints.visible) return;
    const arr = this.ambientPosArr;
    const isSnow = this.weather === 'snow' || this.seasonTheme === 'frost_winter';
    const t = this.worldTime;
    for (let i = 0; i < arr.length; i += 3) {
      const idx = i / 3;
      arr[i] += (Math.sin(t * 0.7 + idx) * 0.45 + 0.35) * dt;
      arr[i + 1] += (isSnow ? -0.95 : Math.sin(t * 1.2 + idx * 1.7) * 0.32) * dt;
      arr[i + 2] += Math.cos(t * 0.6 + idx * 0.9) * 0.35 * dt;
      if (Math.abs(arr[i] - cx) > 26 || Math.abs(arr[i + 2] - cz) > 26 || arr[i + 1] < cy - 2.5 || arr[i + 1] > cy + 16) {
        arr[i] = cx + (Math.random() - 0.5) * 44;
        arr[i + 1] = cy + 0.8 + Math.random() * 13;
        arr[i + 2] = cz + (Math.random() - 0.5) * 44;
      }
    }
    (this.ambientPoints.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  }

  private spawnLightningBolt(cx: number, cz: number): void {
    const ang = Math.random() * Math.PI * 2;
    const dist = 38 + Math.random() * 85;
    const bx = cx + Math.cos(ang) * dist;
    const bz = cz + Math.sin(ang) * dist;
    const gy = groundHeightAt(bx, bz);
    const pts = createLightningBoltPoints(bx, bz, gy + 95, gy, 11);
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const mat = new THREE.LineBasicMaterial({ color: 0xe9d5ff, transparent: true, opacity: 0.96, fog: false });
    const line = new THREE.Line(geo, mat);
    this.dynamicGroup.add(line);
    this.lightningBolts.push({ line, life: 0.22 });
    const { pan, atten } = computeStereoPanAndAtten(this.px, this.pz, this.pYaw, bx, bz, 180);
    this.audio.playThunder(Math.max(0.28, atten), pan);
  }

  private updateLobby(dt: number): void {
    const lpy = groundHeightAt(LOBBY_PLATFORM_POS.x, LOBBY_PLATFORM_POS.z);
    const breath = Math.sin(this.worldTime * 2.1) * 0.024;
    let dropOffset = 0;
    let dropSquashY = 1;
    let dropSquashX = 1;
    if (this.lobbyIntroTimer > 0) {
      this.lobbyIntroTimer = Math.max(0, this.lobbyIntroTimer - dt);
      const p = 1 - this.lobbyIntroTimer / 0.32;
      if (p < 0.65) {
        const k = 1 - p / 0.65;
        dropOffset = k * k * 0.65;
      } else {
        const b = Math.sin(((p - 0.65) / 0.35) * Math.PI);
        dropSquashY = 1 - b * 0.08;
        dropSquashX = 1 + b * 0.06;
      }
    }
    this.playerRig.root.position.set(LOBBY_PLATFORM_POS.x, lpy + 0.65 + dropOffset, LOBBY_PLATFORM_POS.z);
    this.playerRig.bodyGroup.scale.set(dropSquashX, dropSquashY, dropSquashX);
    this.playerRig.root.rotation.y = THREE.MathUtils.damp(
      this.playerRig.root.rotation.y,
      this.lobbyTurntableYaw + Math.sin(this.worldTime * 0.55) * 0.05,
      8,
      dt,
    );

    if (this.emoteTimer > 0 && this.activeEmote) {
      this.emoteTimer -= dt;
      this.applyEmotePose(this.playerRig, this.activeEmote.duration - this.emoteTimer, this.activeEmote.animKind);
      this.playerRig.updateFace(dt, this.worldTime, 'victory');
      if (this.emoteTimer <= 0) {
        this.activeEmote = null;
        this.playerRig.bodyGroup.rotation.set(0, 0, 0);
        this.playerRig.headGroup.rotation.set(0, 0, 0);
        this.playerRig.leftLeg.rotation.set(0, 0, -0.055);
        this.playerRig.rightLeg.rotation.set(0, 0, 0.055);
      }
    } else {
      this.playerRig.weaponMount.visible = false;
      this.playerRig.buildTablet.visible = false;
      this.playerRig.consumableProp.visible = false;
      this.playerRig.swingArc.visible = false;
      this.playerRig.bodyGroup.position.y = breath;
      this.playerRig.bodyGroup.rotation.y = 0;
      this.playerRig.headGroup.rotation.y = Math.sin(this.worldTime * 0.8) * 0.11 + this.lobbyParallaxX * 0.08;
      this.playerRig.headGroup.rotation.z = 0;
      // Confident athletic V-stance: arms angled slightly outward past hips so chest emblem stays 100% clear
      this.playerRig.leftLeg.rotation.set(0, 0, -0.055);
      this.playerRig.rightLeg.rotation.set(0, 0, 0.055);
      this.playerRig.rightArm.rotation.set(0.06 + breath * 0.7, 0, 0.15 + breath * 0.25);
      this.playerRig.leftArm.rotation.set(0.06 - breath * 0.7, 0, -0.15 - breath * 0.25);
      this.playerRig.rightForearm.rotation.set(0.14 + breath * 1.1, 0, -0.05);
      this.playerRig.leftForearm.rotation.set(0.14 - breath * 1.1, 0, 0.05);
      this.playerRig.leftShin.rotation.set(0.04, 0, 0);
      this.playerRig.rightShin.rotation.set(0.04, 0, 0);
      this.playerRig.updateFace(dt, this.worldTime, 'neutral');
    }

    // Subtle cape & scarf cloth sway + visor glow pulse
    if (this.playerRig.capePivot) {
      this.playerRig.capePivot.rotation.x = 0.08 + Math.sin(this.worldTime * 2.6) * 0.09;
    }
    this.playerRig.scarfPivot.rotation.x = 0.12 + Math.sin(this.worldTime * 2.9 + 0.5) * 0.1;
    this.playerRig.scarfPivot.rotation.z = Math.cos(this.worldTime * 2.1) * 0.06;
    this.playerRig.visorMat.emissiveIntensity = 0.52 + Math.sin(this.worldTime * 3.1) * 0.18;

    // Responsive lobby camera with subtle cursor parallax (pulls back cleanly on narrow phones)
    const narrow = this.camera.aspect < 0.78;
    const baseZ = narrow ? 6.1 : this.lobbyCameraView === 'studio' ? 3.55 : 4.45;
    const targetCamX = LOBBY_PLATFORM_POS.x - 0.1 + this.lobbyParallaxX * (narrow ? 0.08 : 0.22);
    const targetCamY = lpy + (narrow ? 2.15 : 2.18) - this.lobbyParallaxY * (narrow ? 0.04 : 0.1);
    const targetCamZ = LOBBY_PLATFORM_POS.z + baseZ;
    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, targetCamX, 7, dt);
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, targetCamY, 7, dt);
    this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, targetCamZ, 7, dt);
    this.camera.lookAt(LOBBY_PLATFORM_POS.x, lpy + (narrow ? 1.56 : 1.58), LOBBY_PLATFORM_POS.z - 2.0);

    // Gentle Aero-Arca flyby across the distant island vista
    const ang = this.worldTime * 0.06;
    this.carrierMesh.position.set(Math.cos(ang) * 95, 58 + Math.sin(this.worldTime * 0.8) * 1.5, -20 + Math.sin(ang) * 55);
    this.carrierMesh.rotation.y = -ang;

    // Keep sun shadow centered near lobby hero
    const sd = this.skyRig.uniforms.uSunDir.value;
    this.sunLight.position.set(LOBBY_PLATFORM_POS.x + sd.x * 55, lpy + Math.max(24, sd.y * 65), LOBBY_PLATFORM_POS.z + Math.abs(sd.z) * 32);
    this.sunLight.target.position.set(LOBBY_PLATFORM_POS.x, lpy, LOBBY_PLATFORM_POS.z);
    this.sunLight.target.updateMatrixWorld();
  }

  private updateHitstopAndEffects(dt: number): void {
    if (this.hitstopTimer > 0) this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
    if (this.cameraTrauma > 0) this.cameraTrauma = Math.max(0, this.cameraTrauma - dt * 2.4);
    if (this.hurtFlash > 0) this.hurtFlash = Math.max(0, this.hurtFlash - dt * 2.8);
    if (this.hitmarkerTimer > 0) {
      this.hitmarkerTimer -= dt;
      if (this.hitmarkerTimer <= 0) this.hitmarkerType = 'none';
    }
    if (this.announcementTimer > 0) {
      this.announcementTimer -= dt;
      if (this.announcementTimer <= 0) this.announcement = null;
    }
    this.recoilOffset = THREE.MathUtils.damp(this.recoilOffset, 0, 14, dt);

    // Update pooled particles
    let anyDirty = false;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.particlePool[i];
      if (!p.active) continue;
      anyDirty = true;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        _dummy.position.set(0, -999, 0);
        _dummy.scale.setScalar(0.001);
        _dummy.updateMatrix();
        this.particleInst.setMatrixAt(i, _dummy.matrix);
        continue;
      }
      p.vy -= p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const s = p.size * (p.life / p.maxLife);
      _dummy.position.set(p.x, p.y, p.z);
      _dummy.rotation.set(p.life * 6, p.life * 4, 0);
      _dummy.scale.setScalar(Math.max(0.01, s));
      _dummy.updateMatrix();
      this.particleInst.setMatrixAt(i, _dummy.matrix);
      this.particleInst.setColorAt(i, _color.setRGB(p.r, p.g, p.b));
    }
    if (anyDirty) {
      this.particleInst.instanceMatrix.needsUpdate = true;
      if (this.particleInst.instanceColor) this.particleInst.instanceColor.needsUpdate = true;
    }

    // Update bullet tracers
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const tr = this.tracers[i];
      tr.life -= dt;
      if (tr.life <= 0) {
        this.dynamicGroup.remove(tr.line);
        tr.line.geometry.dispose();
        (tr.line.material as THREE.Material).dispose();
        this.tracers.splice(i, 1);
      }
    }

    // Update tumbling collapsed building debris
    for (let i = this.fallingDebris.length - 1; i >= 0; i--) {
      const d = this.fallingDebris[i];
      d.life -= dt;
      if (d.life <= 0) {
        this.dynamicGroup.remove(d.mesh);
        this.fallingDebris.splice(i, 1);
        continue;
      }
      d.vy -= 18 * dt;
      d.mesh.position.x += d.vx * dt;
      d.mesh.position.y += d.vy * dt;
      d.mesh.position.z += d.vz * dt;
      d.mesh.rotation.x += d.rx * dt;
      d.mesh.rotation.y += d.ry * dt;
      d.mesh.rotation.z += d.rz * dt;
      const gy = this.activeArena ? this.activeArena.floorY : groundHeightAt(d.mesh.position.x, d.mesh.position.z);
      if (d.mesh.position.y < gy + 0.15) {
        d.mesh.position.y = gy + 0.15;
        d.vy = Math.abs(d.vy) * 0.24;
        d.vx *= 0.65;
        d.vz *= 0.65;
      }
      const fade = Math.min(1, d.life / 0.35);
      d.mesh.scale.setScalar(Math.max(0.05, fade));
    }

    // Fade 3D storm lightning bolts
    for (let i = this.lightningBolts.length - 1; i >= 0; i--) {
      const lb = this.lightningBolts[i];
      lb.life -= dt;
      if (lb.life <= 0) {
        this.dynamicGroup.remove(lb.line);
        lb.line.geometry.dispose();
        (lb.line.material as THREE.Material).dispose();
        this.lightningBolts.splice(i, 1);
      } else {
        (lb.line.material as THREE.LineBasicMaterial).opacity = lb.life / 0.22;
      }
    }

    // Update projected floating damage numbers
    for (let i = this.floatingDamages.length - 1; i >= 0; i--) {
      const fd = this.floatingDamages[i];
      fd.age += dt;
      fd.wy += dt * 1.45;
      if (fd.age > 0.85) {
        this.floatingDamages.splice(i, 1);
        continue;
      }
      _proj.set(fd.wx, fd.wy, fd.wz).project(this.camera);
      if (_proj.z >= -1 && _proj.z <= 1) {
        fd.x = (_proj.x * 0.5 + 0.5) * 100;
        fd.y = (-_proj.y * 0.5 + 0.5) * 100;
      } else {
        fd.x = -50;
        fd.y = -50;
      }
    }
  }

  private updatePlaying(dt: number): void {
    this.matchElapsed += dt;

    // Delayed defeat beat / Kill Cam before Victory/Game Over modal
    if (this.killCamTimer > 0) {
      this.killCamTimer = Math.max(0, this.killCamTimer - dt);
    }
    if (this.endBeatTimer > 0) {
      this.endBeatTimer -= dt;
      if (this.endBeatTimer <= 0 && this.pendingSummary && !this.spectating) {
        this.killCamTimer = 0;
        this.screen = 'gameover';
        document.body.dataset.state = 'gameover';
        if (document.pointerLockElement) document.exitPointerLock?.();
        this.callbacks.onScreenChange('gameover');
        this.callbacks.onMatchEnd(this.pendingSummary);
        return;
      }
    }

    // Dynamic weather rotation & lightning flash
    if (this.config.weather === 'dynamic') {
      this.weatherChangeTimer -= dt;
      if (this.weatherChangeTimer <= 0) {
        this.weatherChangeTimer = 75;
        const pool: WeatherType[] = ['clear', 'rain', 'snow', 'fog', 'storm'];
        const nextW = pool[Math.floor(Math.random() * pool.length)];
        this.applyWeatherVisuals(nextW);
        const wLabels: Record<WeatherType, string> = { clear: 'Céu Limpo', rain: 'Chuva', snow: 'Neve', fog: 'Nevoeiro', storm: 'Tempestade Elétrica' };
        this.showAnnouncement(`Clima mudou: ${wLabels[nextW]}`, 2.4);
      }
    }
    if (this.introTimer > 0) {
      this.introTimer = Math.max(0, this.introTimer - dt);
    }
    if (this.swapAnimTimer > 0) {
      this.swapAnimTimer = Math.max(0, this.swapAnimTimer - dt);
    }
    if (this.spectating && this.spectateFreeCam && !this.modalOpen) {
      const { ix, iz } = this.getMoveInput();
      const spd = (this.keysHeld.has('ShiftLeft') || this.keysHeld.has('ShiftRight') ? 34 : 18) * dt;
      const fx = -Math.sin(this.pYaw);
      const fz = -Math.cos(this.pYaw);
      const rx = Math.cos(this.pYaw);
      const rz = -Math.sin(this.pYaw);
      this.freeCamPos.x = THREE.MathUtils.clamp(this.freeCamPos.x + (fx * iz + rx * ix) * spd, -ISLAND_RADIUS - 30, ISLAND_RADIUS + 30);
      this.freeCamPos.z = THREE.MathUtils.clamp(this.freeCamPos.z + (fz * iz + rz * ix) * spd, -ISLAND_RADIUS - 30, ISLAND_RADIUS + 30);
      const up = (this.keysHeld.has('Space') ? 1 : 0) - (this.keysHeld.has(this.settings.keybinds.crouch) ? 1 : 0);
      const minY = (this.activeArena ? this.activeArena.floorY : groundHeightAt(this.freeCamPos.x, this.freeCamPos.z)) + 1.4;
      this.freeCamPos.y = THREE.MathUtils.clamp(this.freeCamPos.y + up * spd, minY, 120);
    }
    if (this.weather === 'storm') {
      if (this.lightningFlash > 0) {
        this.lightningFlash = Math.max(0, this.lightningFlash - dt * 5.2);
      } else if (Math.random() < dt * 0.16) {
        this.lightningFlash = 1.0;
        this.spawnLightningBolt(this.px, this.pz);
      }
    } else if (this.lightningFlash > 0) {
      this.lightningFlash = Math.max(0, this.lightningFlash - dt * 6);
    }
    this.updateWeatherParticles(dt, this.px, this.py + 2, this.pz);
    this.updateAmbientParticles(dt, this.px, this.py + 2, this.pz);
    const biomeNow = this.activeArena ? 'concrete' : getBiomeAt(this.px, this.pz, this.py);
    const stormNow = getStormState(this.matchElapsed, this.stormCenters, this.px, this.pz, this.config.modeId === 'zone_wars' ? ZONE_WARS_PHASES : undefined);
    const inStormNow = stormNow.playerOutside;
    this.audio.updateAmbient(dt, {
      screen: 'playing',
      biome: biomeNow,
      weather: this.weather,
      nearWater: !this.activeArena && this.py < WATER_LEVEL + 4.5,
      inStorm: inStormNow,
      speed: Math.hypot(this.pvx, this.pvz, this.pvy * 0.5),
    });

    // AI Match Director adaptive intensity
    if (this.config.botDifficulty === 'adaptive') {
      const dir = computeDirectorDifficulty(this.eliminations, this.matchElapsed, (this.hp + this.shield) / 200);
      this.directorIntensity = dir.intensity;
      this.directorAccMult = dir.botAccuracyMult;
    } else {
      const map: Record<string, { i: 'calmo' | 'equilibrado' | 'intenso'; m: number }> = {
        easy: { i: 'calmo', m: 0.65 },
        normal: { i: 'equilibrado', m: 1.0 },
        hard: { i: 'intenso', m: 1.3 },
        pro: { i: 'intenso', m: 1.55 },
      };
      const entry = map[this.config.botDifficulty] ?? map.normal;
      this.directorIntensity = entry.i;
      this.directorAccMult = entry.m;
    }

    // Dynamic Match Events (rare zone, supply wave, low gravity, vault unlock)
    if (!this.activeArena) {
      if (this.dynamicEvent) {
        this.dynamicEvent.timeLeft -= dt;
        if (this.dynamicEvent.timeLeft <= 0) this.dynamicEvent = null;
      } else if (this.matchElapsed >= this.nextDynamicEventSec) {
        this.nextDynamicEventSec += 68;
        const kinds: DynamicMatchEvent['kind'][] = ['supply_wave', 'low_gravity', 'rare_zone', 'vault_unlock'];
        const kind = kinds[Math.floor(Math.random() * kinds.length)];
        if (kind === 'supply_wave') {
          this.dynamicEvent = { id: this.nextUid(), title: 'Onda de Supply Drops', description: '2 caixas lendárias a descer!', timeLeft: 24, kind };
          this.spawnSupplyDrop(this.px + 18, this.pz - 18, 16);
        } else if (kind === 'low_gravity') {
          this.dynamicEvent = { id: this.nextUid(), title: 'Gravidade Baixa Aurora', description: 'Saltos ampliados em toda a ilha!', timeLeft: 25, kind };
        } else if (kind === 'rare_zone') {
          this.dynamicEvent = { id: this.nextUid(), title: 'Zona de Loot Exótico', description: 'Arma sazonal caída na Metrópole Aurora!', timeLeft: 28, kind, x: 0, z: -6 };
          this.spawnItemLoot(0, groundHeightAt(0, -6) + 0.6, -6, {
            kind: 'weapon', uid: this.nextUid(), weaponId: 'glaciar_seasonal', rarity: 'exotic', mag: 16,
          });
        } else {
          this.dynamicEvent = { id: this.nextUid(), title: 'Cofre Ômega Aberto!', description: 'Porta do Abrigo Ômega desbloqueada!', timeLeft: 30, kind, x: 56, z: -79 };
          if (this.vault && !this.vault.open) this.openSecretVault();
        }
        this.showAnnouncement(`EVENTO: ${this.dynamicEvent.title}!`, 3.4);
      }
    }

    // Move Expresso Aurora Train around island loop
    if (this.trainGroup) {
      this.trainAngle += dt * 0.14;
      const rx = 56, rz = 46;
      const tx = Math.cos(this.trainAngle) * rx;
      const tz = Math.sin(this.trainAngle) * rz;
      const ty = Math.max(WATER_LEVEL + 1.1, groundHeightAt(tx, tz) + 0.25);
      this.trainGroup.position.set(tx, ty, tz);
      const nx = Math.cos(this.trainAngle + 0.05) * rx;
      const nz = Math.sin(this.trainAngle + 0.05) * rz;
      this.trainGroup.rotation.y = Math.atan2(tx - nx, tz - nz);
      if (this.trainLootCooldown > 0) this.trainLootCooldown -= dt;
      if (!this.eliminated && this.trainLootCooldown <= 0 && Math.hypot(this.px - tx, this.pz - tz) < 5.5) {
        this.trainLootCooldown = 25;
        this.materials.metal = Math.min(999, this.materials.metal + 60);
        this.shield = Math.min(this.maxShield, this.shield + 25);
        this.audio.playChestOpen();
        this.showAnnouncement('Expresso Aurora saqueado! +60 Metal & +25 Escudo', 2.8);
      }
    }

    // Animate vault door, underwater crystal, upgrade holos, helicopter rotors, CTF flags & training dummies
    if (this.vault && this.vault.open && this.vault.openAnim < 1) {
      this.vault.openAnim = Math.min(1, this.vault.openAnim + dt * 0.9);
      this.vault.door.position.x = this.vault.openAnim * 2.8;
      this.vault.door.rotation.z = this.vault.openAnim * Math.PI;
    }
    if (this.underwaterCache && !this.underwaterCache.opened) {
      this.underwaterCache.mesh.rotation.y += dt * 1.8;
      this.underwaterCache.mesh.position.y = WATER_LEVEL + 0.25 + Math.sin(this.worldTime * 3) * 0.15;
    }
    for (const v of this.vehicles) {
      if (v.rotor) {
        v.rotor.rotation.y += dt * (this.activeVehicleId === v.id ? 18 : 2.2);
      }
    }
    if (this.activeArena) {
      for (const tg of this.activeArena.targets) {
        if (tg.respawnTimer > 0) {
          tg.respawnTimer -= dt;
          if (tg.respawnTimer <= 0) {
            tg.hp = tg.maxHp;
            tg.group.visible = true;
          }
        } else {
          const tx = tg.baseX + Math.sin(this.worldTime * tg.speed + tg.phase) * tg.range;
          tg.group.position.set(tx, tg.y, tg.z);
        }
      }
      // Capture the Flag logic
      if (this.config.modeId === 'ctf' && this.scoreboard && this.activeArena.flagRedPos && this.activeArena.flagBluePos && !this.eliminated) {
        const fr = this.activeArena.flagRedPos;
        const fb = this.activeArena.flagBluePos;
        if (!this.playerCarryingFlag && Math.hypot(this.px - fr.x, this.pz - fr.z) < 2.8) {
          this.playerCarryingFlag = true;
          this.scoreboard.carryingFlag = true;
          if (this.activeFlagRedMesh) this.activeFlagRedMesh.visible = false;
          this.audio.playPickup();
          this.showAnnouncement('Apanhaste a Bandeira Vermelha! Volta à Base Azul!', 3.0);
        } else if (this.playerCarryingFlag && Math.hypot(this.px - fb.x, this.pz - fb.z) < 3.2) {
          this.playerCarryingFlag = false;
          this.scoreboard.carryingFlag = false;
          this.scoreboard.blueScore += 1;
          if (this.activeFlagRedMesh) this.activeFlagRedMesh.visible = true;
          this.audio.playFlagScore();
          this.showAnnouncement(`Bandeira capturada! (${this.scoreboard.blueScore}/${this.scoreboard.targetScore})`, 3.0);
          this.recordingHighlights.push({ t: this.matchElapsed, label: 'Captura de Bandeira' });
          if (this.scoreboard.blueScore >= this.scoreboard.targetScore) {
            this.finishMatch(true, 1);
            return;
          }
        }
      }
    }

    // Launch Pads proximity boost
    for (const lp of this.launchPads) {
      if (lp.cooldown > 0) lp.cooldown -= dt;
      if (!this.eliminated && !this.activeVehicleId && this.dropPhase === 'ground' && lp.cooldown <= 0) {
        if (Math.hypot(this.px - lp.x, this.pz - lp.z) < 2.1 && Math.abs(this.py - lp.y) < 1.8) {
          lp.cooldown = 1.6;
          this.pvy = lp.boostY;
          this.pvx = -Math.sin(this.pYaw) * lp.boostFwd;
          this.pvz = -Math.cos(this.pYaw) * lp.boostFwd;
          this.grounded = false;
          if (!this.activeArena) {
            this.dropPhase = 'glider';
            this.playerRig.setGliderVisible(true);
          }
          this.audio.playLaunchPad();
          this.spawnBurst(lp.x, lp.y + 0.5, lp.z, 12, 0.22, 0.82, 0.98, 7, 0.22, 4);
        }
      }
    }

    // Recon Drone expanding pulse visual
    if (this.droneTimer > 0) {
      this.droneTimer = Math.max(0, this.droneTimer - dt);
      if (this.droneRingMesh) {
        const prog = 1 - this.droneTimer / 7.5;
        this.droneRingMesh.scale.setScalar(1 + prog * 42);
        (this.droneRingMesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.6 * (1 - prog * 1.4));
        if (this.droneTimer <= 0) this.droneRingMesh.visible = false;
      }
    }

    if (this.inspectTimer > 0) this.inspectTimer = Math.max(0, this.inspectTimer - dt);
    if (this.frostSlowTimer > 0) this.frostSlowTimer = Math.max(0, this.frostSlowTimer - dt);

    // Move Sky-Carrier across island
    if (!this.activeArena && this.carrierProgress < 1.15) {
      this.carrierProgress += dt * 0.026;
      const cx = THREE.MathUtils.lerp(this.carrierStart.x, this.carrierEnd.x, this.carrierProgress);
      const cz = THREE.MathUtils.lerp(this.carrierStart.y, this.carrierEnd.y, this.carrierProgress);
      this.carrierMesh.position.set(cx, 69 + Math.sin(this.worldTime * 1.6) * 0.6, cz);
      this.carrierMesh.rotation.y = Math.atan2(
        this.carrierStart.x - this.carrierEnd.x,
        this.carrierStart.y - this.carrierEnd.y,
      );
      if (this.dropPhase === 'carrier') {
        this.px = cx;
        this.pz = cz;
        this.py = 66;
        if (this.carrierProgress >= 0.86) {
          this.jumpFromCarrier();
        }
      }
    } else {
      this.carrierMesh.visible = false;
    }

    // Storm circle update (uses fast ZONE_WARS_PHASES in Zone Wars)
    const stormPhases = this.config.modeId === 'zone_wars' ? ZONE_WARS_PHASES : undefined;
    const storm = getStormState(this.matchElapsed, this.stormCenters, this.px, this.pz, stormPhases);
    const stormActive = this.stormMesh.visible;
    if (stormActive) {
      this.stormMesh.position.set(storm.currentX, 70, storm.currentZ);
      const r = Math.max(0.5, storm.currentRadius);
      this.stormMesh.scale.set(r, 1, r);
      if (!this.eliminated && this.dropPhase !== 'carrier' && storm.playerOutside) {
        this.stormDamageAccum += storm.dps * dt;
        if (this.stormDamageAccum >= 1) {
          const dmg = Math.floor(this.stormDamageAccum);
          this.stormDamageAccum -= dmg;
          this.damagePlayer(dmg, 'Tempestade', 'Zona Segura', true);
        }
      }
    }

    // Zero Build overshield regen
    if (!this.eliminated && !this.knocked && this.maxOvershield > 0) {
      this.secondsSinceDamage += dt;
      this.overshield = tickOvershield(this.overshield, this.maxOvershield, this.secondsSinceDamage, dt);
    }

    // Supply Drop spawner (island modes)
    if (!this.activeArena && this.matchElapsed >= this.nextSupplyDropSec && this.supplyDrops.length < 4 && storm.currentRadius > 24) {
      this.nextSupplyDropSec += 42;
      this.spawnSupplyDrop(storm.nextX, storm.nextZ, Math.max(12, storm.nextRadius * 0.6));
    }
    this.updateSupplyDrops(dt);

    // Update Player movement & actions (or active vehicle / zipline)
    if (!this.eliminated) {
      if (this.activeZipline) {
        this.activeZipline.t += dt * 0.55;
        const zt = Math.min(1, this.activeZipline.t);
        this.px = THREE.MathUtils.lerp(this.activeZipline.ax, this.activeZipline.bx, zt);
        this.py = THREE.MathUtils.lerp(this.activeZipline.ay, this.activeZipline.by, zt) + 3.2;
        this.pz = THREE.MathUtils.lerp(this.activeZipline.az, this.activeZipline.bz, zt);
        this.playerRig.root.position.set(this.px, this.py, this.pz);
        if (zt >= 1) {
          this.activeZipline = null;
          this.pvy = 4;
        }
      } else if (this.activeVehicleId) {
        this.updateDrivenVehicle(dt);
      } else {
        this.updatePlayer(dt);
        this.updatePlayerCombatAndBuild(dt);
        this.updateHoldInteract(dt);
      }
    }

    // Animate chests & bobbing loot
    for (const c of this.chests) {
      if (c.opened && c.lidAngle < 1.15) {
        c.lidAngle = Math.min(1.15, c.lidAngle + dt * 4.2);
        c.lid.rotation.x = -c.lidAngle;
      }
    }
    for (const l of this.loots) {
      l.bobPhase += dt * 2.4;
      l.mesh.position.y = l.y + Math.sin(l.bobPhase) * 0.08;
      l.mesh.rotation.y += dt * 1.1;
    }
    // Auto-pickup ammo & mats when stepping close
    if (!this.eliminated && this.dropPhase === 'ground' && this.settings.autoPickup) {
      for (let i = this.loots.length - 1; i >= 0; i--) {
        const l = this.loots[i];
        if (l.kind !== 'ammo' && l.kind !== 'mats') continue;
        const d = Math.hypot(l.x - this.px, l.z - this.pz);
        if (d < 2.2 && Math.abs(l.y - this.py) < 2.2) {
          if (l.kind === 'ammo' && l.ammoType && l.ammoAmount) {
            this.ammo[l.ammoType] = (this.ammo[l.ammoType] ?? 0) + l.ammoAmount;
          } else if (l.kind === 'mats' && l.matType && l.matAmount) {
            this.materials[l.matType] = Math.min(999, this.materials[l.matType] + l.matAmount);
          }
          this.dynamicGroup.remove(l.mesh);
          this.loots.splice(i, 1);
          this.audio.playPickup();
        }
      }
    }

    // Update Projectiles & AI Bots
    this.updateProjectiles(dt);
    this.updateBots(dt, storm);

    // Update remote multiplayer peers interpolation & send state
    this.updateMultiplayer(dt);

    // Record real Replay frame at 4Hz (capped at 480 frames = 2 min rolling window)
    this.replayRecordAccum += dt;
    if (this.replayRecordAccum >= 0.25 && !this.matchEnded) {
      this.replayRecordAccum = 0;
      if (this.recordingFrames.length >= 480) this.recordingFrames.shift();
      this.recordingFrames.push({
        t: Number(this.matchElapsed.toFixed(2)),
        px: Number(this.px.toFixed(2)),
        py: Number(this.py.toFixed(2)),
        pz: Number(this.pz.toFixed(2)),
        pYaw: Number(this.pYaw.toFixed(2)),
        pPitch: Number(this.pPitch.toFixed(2)),
        hp: Math.round(this.hp),
        shield: Math.round(this.shield),
        alive: this.aliveCount,
        elims: this.eliminations,
        actors: this.bots.slice(0, 14).map((b) => ({
          x: Number(b.x.toFixed(1)),
          y: Number(b.y.toFixed(1)),
          z: Number(b.z.toFixed(1)),
          yaw: Number(b.yaw.toFixed(2)),
          color: b.isAlly ? 0x22d3ee : 0xef4444,
          alive: !b.eliminated,
        })),
      });
    }

    // Keep tight directional shadow frustum tracking player/spectate target
    const focusX = this.spectating ? (this.getSpectateTarget()?.x ?? this.px) : this.px;
    const focusY = this.spectating ? (this.getSpectateTarget()?.y ?? this.py) : this.py;
    const focusZ = this.spectating ? (this.getSpectateTarget()?.z ?? this.pz) : this.pz;
    this.sunLight.position.set(focusX + 46, focusY + 78, focusZ - 42);
    this.sunLight.target.position.set(focusX, focusY, focusZ);
    this.sunLight.target.updateMatrixWorld();

    // Alive counter & Victory check (non-respawn modes)
    const aliveBots = this.bots.filter((b) => !b.eliminated);
    const aliveEnemies = aliveBots.filter((b) => !b.isAlly);
    this.aliveCount = (this.eliminated ? 0 : 1) + aliveBots.length;

    const mDef = GAME_MODE_BY_ID[this.config.modeId];
    if (!this.matchEnded && !this.eliminated && !mDef.respawns && this.config.modeId !== 'build_1v1' && aliveEnemies.length === 0 && this.bots.some((b) => !b.isAlly)) {
      this.finishMatch(true, 1);
    }
  }

  private updateDrivenVehicle(dt: number): void {
    const v = this.vehicles.find((x) => x.id === this.activeVehicleId);
    if (!v) { this.activeVehicleId = null; return; }
    const { ix, iz } = this.modalOpen ? { ix: 0, iz: 0 } : this.getMoveInput();
    const boosting = (this.keysHeld.has('ShiftLeft') || this.keysHeld.has('ShiftRight')) && v.boost > 2 && iz > 0;
    if (boosting) v.boost = Math.max(0, v.boost - 34 * dt);
    else v.boost = Math.min(100, v.boost + 16 * dt);

    const topSpd = v.maxSpeed * (boosting ? 1.38 : 1);
    if (iz !== 0) {
      v.speed = THREE.MathUtils.damp(v.speed, iz * topSpd, 4.2, dt);
    } else {
      v.speed = THREE.MathUtils.damp(v.speed, 0, 3.0, dt);
    }
    const steerRate = v.kind === 'moto' ? 2.6 : v.kind === 'heli' ? 1.8 : 2.1;
    v.yaw -= ix * steerRate * dt * (v.speed >= -0.5 ? 1 : -1);
    this.pYaw = v.yaw;

    const fx = -Math.sin(v.yaw);
    const fz = -Math.cos(v.yaw);
    v.x = THREE.MathUtils.clamp(v.x + fx * v.speed * dt, -ISLAND_RADIUS - 25, ISLAND_RADIUS + 25);
    v.z = THREE.MathUtils.clamp(v.z + fz * v.speed * dt, -ISLAND_RADIUS - 25, ISLAND_RADIUS + 25);

    const gh = groundHeightAt(v.x, v.z);
    if (v.kind === 'heli') {
      const wantUp = this.keysHeld.has('Space') ? 1 : this.keysHeld.has(this.settings.keybinds.crouch) ? -1 : 0;
      v.vy = THREE.MathUtils.damp(v.vy, wantUp * 14, 4, dt);
      v.y = THREE.MathUtils.clamp(v.y + v.vy * dt, Math.max(WATER_LEVEL + 0.5, gh), 72);
    } else if (v.kind === 'boat') {
      v.y = Math.max(WATER_LEVEL, gh);
      if (gh > WATER_LEVEL + 0.4) v.speed *= 0.85;
    } else {
      v.y = Math.max(WATER_LEVEL + 0.05, gh);
    }

    const spdAbs = Math.abs(v.speed);
    const suspBounce = v.kind === 'heli'
      ? Math.sin(this.worldTime * 3.5) * 0.12
      : v.kind === 'boat'
        ? Math.sin(this.worldTime * 4.2 + v.x * 0.2) * 0.14
        : Math.sin(this.worldTime * (8 + spdAbs * 0.45)) * Math.min(0.06, spdAbs * 0.0028);
    v.group.position.set(v.x, v.y + suspBounce, v.z);
    v.group.rotation.y = v.yaw;
    const targetRoll = v.kind === 'moto' ? ix * 0.28 : v.kind === 'heli' ? ix * 0.16 : -ix * Math.min(0.11, spdAbs * 0.0045);
    const targetPitch = v.kind === 'heli' ? iz * 0.18 : v.kind === 'boat' ? -Math.min(0.14, spdAbs * 0.005) : -iz * (boosting ? 0.075 : 0.032);
    v.group.rotation.z = THREE.MathUtils.damp(v.group.rotation.z, targetRoll, 8, dt);
    v.group.rotation.x = THREE.MathUtils.damp(v.group.rotation.x, targetPitch, 7, dt);
    if (v.kind !== 'heli' && spdAbs > 9 && (boosting || Math.abs(ix) > 0.3) && Math.random() < dt * 16) {
      const isBoat = v.kind === 'boat';
      this.spawnBurst(v.x - fx * 1.4, v.y + 0.18, v.z - fz * 1.4, 2, isBoat ? 0.85 : 0.78, isBoat ? 0.96 : 0.72, isBoat ? 1.0 : 0.58, 2.4, 0.22, 1.5);
    }

    this.px = v.x;
    this.py = v.y + (v.kind === 'heli' ? 1.1 : 0.7);
    this.pz = v.z;
    this.playerRig.root.visible = false;

    this.engineSoundAccum += dt;
    if (this.engineSoundAccum >= 0.14 && Math.abs(v.speed) > 1.5) {
      this.engineSoundAccum = 0;
      this.audio.playEnginePulse(Math.abs(v.speed) / v.maxSpeed);
    }
  }

  private openSecretVault(): void {
    if (!this.vault || this.vault.open) return;
    this.vault.open = true;
    this.vault.light.color.setHex(0x22c55e);
    this.vault.light.emissive.setHex(0x22c55e);
    this.audio.playVaultOpen();
    this.spawnBurst(this.vault.x, this.vault.y + 2, this.vault.z + 1, 20, 1, 0.85, 0.2, 6, 0.24, 5);
    // Spawn Mythic & Exotic vault treasure!
    this.spawnItemLoot(this.vault.x - 1.2, this.vault.y, this.vault.z + 2.1, {
      kind: 'weapon', uid: this.nextUid(), weaponId: 'omega_sg_mythic', rarity: 'mythic', mag: 7,
    });
    this.spawnItemLoot(this.vault.x + 1.2, this.vault.y, this.vault.z + 2.1, {
      kind: 'weapon', uid: this.nextUid(), weaponId: 'solaris_mythic', rarity: 'mythic', mag: 36,
    });
    this.spawnItemLoot(this.vault.x, this.vault.y, this.vault.z + 2.8, {
      kind: 'consumable', uid: this.nextUid(), consumableType: 'surge_flask', rarity: 'epic', count: 2, maxStack: 2,
    });
    this.materials.metal = Math.min(999, this.materials.metal + 150);
    this.showAnnouncement('COFRE ÔMEGA DESBLOQUEADO — Loot Mítico disponível!', 4.0);
  }

  private progressNpcContract(metric: NpcContract['metric'], delta: number): void {
    if (!this.npcContract || this.npcContract.completed || this.npcContract.metric !== metric) return;
    this.npcContract.current = Math.min(this.npcContract.target, this.npcContract.current + delta);
    if (this.npcContract.current >= this.npcContract.target) {
      this.npcContract.completed = true;
      this.audio.playVictory();
      if (metric === 'eliminations') {
        this.spawnItemLoot(this.px + 1.2, this.py, this.pz, {
          kind: 'weapon', uid: this.nextUid(), weaponId: 'solaris_mythic', rarity: 'mythic', mag: 36,
        });
        this.shield = Math.min(this.maxShield, this.shield + 50);
      } else if (metric === 'chests') {
        this.spawnItemLoot(this.px + 1.2, this.py, this.pz, {
          kind: 'consumable', uid: this.nextUid(), consumableType: 'keycard', rarity: 'mythic', count: 1, maxStack: 1,
        });
        this.materials.metal = Math.min(999, this.materials.metal + 100);
      } else {
        this.spawnItemLoot(this.px + 1.2, this.py, this.pz, {
          kind: 'weapon', uid: this.nextUid(), weaponId: 'exotic_impulse', rarity: 'exotic', mag: 8,
        });
        this.spawnItemLoot(this.px - 1.2, this.py, this.pz, {
          kind: 'consumable', uid: this.nextUid(), consumableType: 'recon_drone', rarity: 'epic', count: 1, maxStack: 2,
        });
      }
      this.showAnnouncement(`Contrato concluído! Recompensa: ${this.npcContract.rewardLabel}`, 4.0);
    }
  }

  private updateReplayPlayback(dt: number): void {
    if (!this.activeReplay) return;
    if (this.replayPlaying) {
      this.replayTime += dt * this.replaySpeed;
      if (this.replayTime >= this.activeReplay.durationSec) {
        this.replayTime = 0;
      }
    }
    this.replayOrbitYaw += dt * 0.45;
    this.applyReplayFrame(this.replayTime);
  }

  private applyReplayFrame(t: number): void {
    if (!this.activeReplay || this.activeReplay.frames.length === 0) return;
    const frames = this.activeReplay.frames;
    let f = frames[0];
    for (let i = 1; i < frames.length; i++) {
      if (frames[i].t >= t) { f = frames[i]; break; }
      f = frames[i];
    }
    this.playerRig.root.position.set(f.px, f.py, f.pz);
    this.playerRig.root.rotation.y = f.pYaw;
    this.playerRig.root.visible = true;

    // Ensure actor markers
    while (this.replayActorPool.length < f.actors.length) {
      const m = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.35, 1.0, 4, 8),
        new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.4 }),
      );
      this.dynamicGroup.add(m);
      this.replayActorPool.push(m);
    }
    for (let i = 0; i < this.replayActorPool.length; i++) {
      const m = this.replayActorPool[i];
      const a = f.actors[i];
      if (!a || !a.alive) {
        m.visible = false;
      } else {
        m.visible = true;
        m.position.set(a.x, a.y + 0.9, a.z);
        (m.material as THREE.MeshStandardMaterial).color.setHex(a.color);
      }
    }

    if (this.replayCamMode === 'orbit360') {
      const r = 8.5;
      this.camera.position.set(
        f.px + Math.cos(this.replayOrbitYaw) * r,
        f.py + 4.4,
        f.pz + Math.sin(this.replayOrbitYaw) * r,
      );
      this.camera.lookAt(f.px, f.py + 1.4, f.pz);
    } else if (this.replayCamMode === 'free') {
      this.camera.position.set(f.px + 16, f.py + 18, f.pz + 16);
      this.camera.lookAt(f.px, f.py + 1.2, f.pz);
    } else {
      const bx = Math.sin(f.pYaw) * 5.8;
      const bz = Math.cos(f.pYaw) * 5.8;
      this.camera.position.set(f.px + bx, f.py + 3.0, f.pz + bz);
      this.camera.lookAt(f.px, f.py + 1.4, f.pz);
    }
  }

  private getMoveInput(): { ix: number; iz: number } {
    let ix = this.touchMoveX;
    let iz = this.touchMoveY;
    if (this.keysHeld.has('KeyW') || this.keysHeld.has('ArrowUp')) iz += 1;
    if (this.keysHeld.has('KeyS') || this.keysHeld.has('ArrowDown')) iz -= 1;
    if (this.keysHeld.has('KeyD') || this.keysHeld.has('ArrowRight')) ix += 1;
    if (this.keysHeld.has('KeyA') || this.keysHeld.has('ArrowLeft')) ix -= 1;
    const len = Math.hypot(ix, iz);
    if (len > 1) { ix /= len; iz /= len; }
    return { ix, iz };
  }

  private updatePlayer(dt: number): void {
    const { ix, iz } = this.modalOpen ? { ix: 0, iz: 0 } : this.getMoveInput();
    const forwardX = -Math.sin(this.pYaw);
    const forwardZ = -Math.cos(this.pYaw);
    const rightX = Math.cos(this.pYaw);
    const rightZ = -Math.sin(this.pYaw);
    const wishX = forwardX * iz + rightX * ix;
    const wishZ = forwardZ * iz + rightZ * ix;

    if (this.dropPhase === 'carrier') return;

    if (this.dropPhase === 'skydive' || this.dropPhase === 'glider') {
      const horizSpeed = this.dropPhase === 'skydive' ? 20 : 16;
      const fallSpeed = this.dropPhase === 'skydive' ? -24 : -7.5;
      this.pvx = THREE.MathUtils.damp(this.pvx, wishX * horizSpeed, 4, dt);
      this.pvz = THREE.MathUtils.damp(this.pvz, wishZ * horizSpeed, 4, dt);
      this.pvy = THREE.MathUtils.damp(this.pvy, fallSpeed, 5, dt);
      this.px += this.pvx * dt;
      this.pz += this.pvz * dt;
      this.py += this.pvy * dt;

      const floorY = Math.max(WATER_LEVEL - 0.6, this.getSupportHeight(this.px, this.pz, this.py));
      if (this.dropPhase === 'skydive' && this.py - floorY < 16) {
        this.deployGlider();
      }
      if (this.py <= floorY) {
        this.py = floorY;
        this.pvy = 0;
        this.dropPhase = 'ground';
        this.grounded = true;
        this.playerRig.setGliderVisible(false);
        this.squashX = 1.24;
        this.squashY = 0.76;
        this.audio.playLand();
        this.spawnBurst(this.px, this.py + 0.1, this.pz, 8, 0.85, 0.8, 0.68, 4.2);
      }

      this.playerRig.root.position.set(this.px, this.py, this.pz);
      this.playerRig.root.rotation.y = this.pYaw;
      this.playerRig.bodyGroup.rotation.x = this.dropPhase === 'skydive' ? -0.95 : -0.14;
      this.playerRig.leftArm.rotation.x = this.dropPhase === 'glider' ? Math.PI * 0.88 : 0.4;
      this.playerRig.rightArm.rotation.x = this.dropPhase === 'glider' ? Math.PI * 0.88 : 0.4;
      this.playerRig.shadowDisc.visible = false;
      return;
    }

    // Knocked (DBNO) bleed-out crawl
    if (this.knocked) {
      this.hp = Math.max(0, this.hp - 2.4 * dt);
      if (this.hp <= 0) {
        this.eliminated = true;
        this.knocked = false;
        this.onPlayerEliminated('Sangramento');
        return;
      }
    }

    // Sprint & Stamina
    const wantSprint =
      !this.knocked &&
      !this.isCrouching &&
      !this.isAdsActive() &&
      !this.usingConsumable &&
      iz > 0.35 &&
      (this.keysHeld.has('ShiftLeft') || this.keysHeld.has('ShiftRight')) &&
      this.stamina > 2;
    this.isSprinting = wantSprint;
    if (this.isSprinting) {
      this.stamina = Math.max(0, this.stamina - 22 * dt);
    } else {
      this.stamina = Math.min(100, this.stamina + 18 * dt);
    }

    // Move speed
    const inWater = groundHeightAt(this.px, this.pz) < WATER_LEVEL - 0.35 && this.py <= WATER_LEVEL + 0.15;
    let maxSpeed = 7.8;
    if (this.knocked) maxSpeed = 2.4;
    else if (this.usingConsumable) maxSpeed = 2.6;
    else if (this.isSliding) maxSpeed = 12.2;
    else if (this.isAdsActive()) maxSpeed = 4.6;
    else if (this.isCrouching) maxSpeed = 4.2;
    else if (this.isSprinting) maxSpeed = 11.4;
    if (inWater) maxSpeed *= 0.72;

    if (this.isSliding) {
      this.slideTimer -= dt;
      this.pvx = this.slideDirX * maxSpeed * Math.max(0.45, this.slideTimer / 0.72);
      this.pvz = this.slideDirZ * maxSpeed * Math.max(0.45, this.slideTimer / 0.72);
      if (Math.random() < 0.4) {
        this.spawnBurst(this.px, this.py + 0.1, this.pz, 1, 0.82, 0.76, 0.62, 2.0, 0.18, 6);
      }
      if (this.slideTimer <= 0) {
        this.isSliding = false;
        this.isCrouching = false;
      }
    } else {
      const accel = this.grounded ? 14 : 5.5;
      this.pvx = THREE.MathUtils.damp(this.pvx, wishX * maxSpeed, accel, dt);
      this.pvz = THREE.MathUtils.damp(this.pvz, wishZ * maxSpeed, accel, dt);
    }

    // Coyote & Jump buffer
    if (this.grounded) this.coyoteTimer = 0.11;
    else this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    if (this.jumpBufferTimer > 0) this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);

    if (this.jumpBufferTimer > 0 && this.coyoteTimer > 0 && !this.knocked) {
      this.pvy = 10.6;
      this.grounded = false;
      this.coyoteTimer = 0;
      this.jumpBufferTimer = 0;
      this.isSliding = false;
      this.isCrouching = false;
      this.squashX = 0.85;
      this.squashY = 1.18;
      this.audio.playJump();
      this.spawnBurst(this.px, this.py + 0.08, this.pz, 4, 0.86, 0.84, 0.76, 2.6, 0.16);
    }

    // Gravity (respects Low Gravity dynamic event!)
    const grav = this.dynamicEvent?.kind === 'low_gravity' ? 12.2 : 26.5;
    this.pvy -= grav * dt;

    // Horizontal move with AABB collision resolution
    const nextX = this.px + this.pvx * dt;
    const nextZ = this.pz + this.pvz * dt;
    const resolved = this.resolveHorizontalCollision(nextX, nextZ, this.py, PLAYER_RADIUS);
    const limit = this.activeArena ? this.activeArena.boundsHalf - 0.8 : ISLAND_RADIUS + 35;
    this.px = THREE.MathUtils.clamp(resolved.x, -limit, limit);
    this.pz = THREE.MathUtils.clamp(resolved.z, -limit, limit);

    // Vertical integration & landing
    const wasGrounded = this.grounded;
    const prevVy = this.pvy;
    this.py += this.pvy * dt;
    const minFloor = this.activeArena ? this.activeArena.floorY : WATER_LEVEL - 0.65;
    const supportY = Math.max(minFloor, this.getSupportHeight(this.px, this.pz, this.py));

    if (this.py <= supportY) {
      this.py = supportY;
      this.pvy = 0;
      this.grounded = true;
      if (!wasGrounded && prevVy < -6.5) {
        this.squashX = 1.2;
        this.squashY = 0.8;
        this.audio.playLand();
        this.spawnBurst(this.px, this.py + 0.06, this.pz, 5, 0.82, 0.78, 0.68, 3.0, 0.16);
      }
    } else {
      this.grounded = false;
    }

    // Animate squash-and-stretch + distance-synced gait + emote/inspect/cape sway
    this.squashX = THREE.MathUtils.damp(this.squashX, 1, 12, dt);
    this.squashY = THREE.MathUtils.damp(this.squashY, 1, 12, dt);
    const horizSpd = Math.hypot(this.pvx, this.pvz);
    if (horizSpd > 0.6 && this.emoteTimer > 0) {
      this.emoteTimer = 0;
      this.activeEmote = null;
      this.playerRig.bodyGroup.rotation.y = 0;
    }
    if (this.grounded && !this.isSliding) {
      this.gaitDist += horizSpd * dt * 2.2;
      const stepIdx = Math.floor(this.gaitDist / Math.PI);
      if (stepIdx !== this.lastStepIdx && horizSpd > 1.2) {
        this.lastStepIdx = stepIdx;
        let standingMat: BuildMaterialType | null = null;
        for (let bi = 0; bi < this.placedBuilds.length; bi++) {
          const b = this.placedBuilds[bi];
          if (b.type === 'wall') continue;
          const bwx = b.gx * BUILD_GRID_SIZE;
          const bwy = b.gy * BUILD_HEIGHT_SIZE;
          const bwz = b.gz * BUILD_GRID_SIZE;
          if (Math.abs(this.px - bwx) <= BUILD_GRID_SIZE * 0.52 && Math.abs(this.pz - bwz) <= BUILD_GRID_SIZE * 0.52 && Math.abs(this.py - bwy) < 1.2) {
            standingMat = b.material;
            break;
          }
        }
        const biomeHere = this.activeArena ? 'concrete' : getBiomeAt(this.px, this.pz, this.py);
        const surf = resolveFootstepSurface(biomeHere, this.py, WATER_LEVEL, standingMat);
        const surfLabels: Record<string, string> = {
          grass: 'Relva', sand: 'Areia', stone: 'Pedra', metal: 'Metal', snow: 'Neve', water: 'Água', wood: 'Madeira',
        };
        this.currentSurfaceLabel = surfLabels[surf] ?? 'Relva';
        this.audio.playFootstep(surf, this.isSprinting);
        if (surf === 'water') {
          this.spawnBurst(this.px, WATER_LEVEL + 0.08, this.pz, 3, 0.85, 0.96, 1.0, 2.2, 0.14, 6);
        }
      }
    }
    const swing = this.grounded && !this.isSliding && horizSpd > 0.4 ? Math.sin(this.gaitDist) * Math.min(0.78, horizSpd * 0.078) : 0;

    this.playerRig.root.position.set(this.px, this.py, this.pz);
    this.playerRig.root.rotation.y = this.pYaw;
    this.playerRig.bodyGroup.scale.set(this.squashX, this.squashY * (this.isCrouching ? 0.74 : 1), this.squashX);

    // Toggle contextual combat props (holo build tablet, consumable flask, pickaxe crescent arc)
    this.playerRig.buildTablet.visible = this.buildMode && this.dropPhase === 'ground' && !this.knocked;
    this.playerRig.consumableProp.visible = Boolean(this.usingConsumable) && this.dropPhase === 'ground' && !this.knocked;
    this.playerRig.swingArc.visible = this.pickaxeSwingAnim > 0.06;

    const isVictoryPose = this.endBeatTimer > 0 && Boolean(this.pendingSummary?.victory);
    if (isVictoryPose) {
      const vt = this.worldTime * 3.5;
      this.playerRig.bodyGroup.rotation.set(0, Math.sin(vt * 0.5) * 0.25, 0);
      this.playerRig.bodyGroup.position.y = Math.abs(Math.sin(vt * 1.4)) * 0.18;
      this.playerRig.leftArm.rotation.set(Math.PI * 0.86, 0, 0.45 + Math.sin(vt * 2) * 0.14);
      this.playerRig.rightArm.rotation.set(Math.PI * 0.86, 0, -0.45 - Math.sin(vt * 2) * 0.14);
      this.playerRig.leftForearm.rotation.set(0.28, 0, 0);
      this.playerRig.rightForearm.rotation.set(0.28, 0, 0);
      this.playerRig.leftLeg.rotation.x = 0.06;
      this.playerRig.rightLeg.rotation.x = -0.06;
      this.playerRig.leftShin.rotation.x = 0.05;
      this.playerRig.rightShin.rotation.x = 0.05;
      this.playerRig.updateFace(dt, this.worldTime, 'victory');
    } else if (this.emoteTimer > 0 && this.activeEmote) {
      this.emoteTimer -= dt;
      this.applyEmotePose(this.playerRig, this.activeEmote.duration - this.emoteTimer, this.activeEmote.animKind);
      this.playerRig.leftForearm.rotation.set(0.32, 0, 0);
      this.playerRig.rightForearm.rotation.set(0.32, 0, 0);
      this.playerRig.updateFace(dt, this.worldTime, 'victory');
      if (this.emoteTimer <= 0) {
        this.activeEmote = null;
        this.playerRig.bodyGroup.rotation.set(0, 0, 0);
      }
    } else {
      const sprintLean = this.isSprinting && horizSpd > 4 ? -0.14 : 0;
      this.playerRig.bodyGroup.rotation.x = this.knocked ? -1.1 : this.isSliding ? 0.44 : sprintLean;
      this.playerRig.bodyGroup.rotation.y = this.isAdsActive() ? -0.12 : 0;
      this.playerRig.bodyGroup.position.y = this.knocked ? 0.35 : this.isSliding ? -0.12 : Math.abs(swing) * 0.085;

      // Articulated 2-segment legs (hips + knees/shins)
      if (!this.grounded && this.dropPhase === 'ground') {
        const rise = THREE.MathUtils.clamp(this.pvy * 0.08, -0.45, 0.55);
        this.playerRig.leftLeg.rotation.x = 0.25 + rise * 0.5;
        this.playerRig.rightLeg.rotation.x = -0.22 - rise * 0.4;
        this.playerRig.leftShin.rotation.x = -0.52;
        this.playerRig.rightShin.rotation.x = -0.34;
      } else if (this.isSliding) {
        this.playerRig.leftLeg.rotation.x = 0.72;
        this.playerRig.rightLeg.rotation.x = -0.48;
        this.playerRig.leftShin.rotation.x = -0.18;
        this.playerRig.rightShin.rotation.x = -0.95;
      } else {
        this.playerRig.leftLeg.rotation.x = swing;
        this.playerRig.rightLeg.rotation.x = -swing;
        this.playerRig.leftShin.rotation.x = -Math.max(0, -swing) * 0.85 - (this.isCrouching ? 0.35 : 0.04);
        this.playerRig.rightShin.rotation.x = -Math.max(0, swing) * 0.85 - (this.isCrouching ? 0.35 : 0.04);
      }

      // Articulated 2-segment arms (combat, staged reload, swap flourish, inspect, build tablet, flask)
      if (this.pickaxeSwingAnim > 0) {
        this.pickaxeSwingAnim = Math.max(0, this.pickaxeSwingAnim - dt * 5.2);
        const s = Math.sin(this.pickaxeSwingAnim * Math.PI);
        this.playerRig.rightArm.rotation.set(0.4 + s * 1.45, 0.25 * s, -0.2 - s * 0.42);
        this.playerRig.rightForearm.rotation.set(0.35 + s * 0.55, 0, 0);
        this.playerRig.leftArm.rotation.set(0.25 - s * 0.35, 0, 0.22);
        this.playerRig.leftForearm.rotation.set(0.3, 0, 0);
        this.playerRig.swingArc.rotation.z = -0.7 + (1 - this.pickaxeSwingAnim) * 2.1;
        const arcMat = this.playerRig.swingArc.material as THREE.MeshBasicMaterial;
        arcMat.opacity = Math.sin(this.pickaxeSwingAnim * Math.PI) * 0.72;
      } else if (this.usingConsumable) {
        const pulse = Math.sin(this.worldTime * 7) * 0.1;
        this.playerRig.rightArm.rotation.set(1.25 + pulse, -0.35, -0.25);
        this.playerRig.rightForearm.rotation.set(0.85, 0, 0);
        this.playerRig.leftArm.rotation.set(0.55, 0.2, 0.18);
        this.playerRig.leftForearm.rotation.set(0.5, 0, 0);
      } else if (this.buildMode) {
        this.playerRig.leftArm.rotation.set(0.95, 0.28, 0.12);
        this.playerRig.leftForearm.rotation.set(0.68, 0, 0);
        this.playerRig.rightArm.rotation.set(0.68, -0.18, -0.14);
        this.playerRig.rightForearm.rotation.set(0.42, 0, 0);
      } else if (this.isReloading) {
        const rp = 1 - this.reloadTimer / Math.max(0.1, this.reloadDuration);
        const tilt = Math.sin(rp * Math.PI) * 0.45;
        this.playerRig.rightArm.rotation.set(1.05 - tilt * 0.4, 0.25, -0.25 - tilt * 0.3);
        this.playerRig.rightForearm.rotation.set(0.45, 0, 0);
        const leftAction = rp < 0.4 ? -rp * 1.4 : rp < 0.75 ? -0.56 + (rp - 0.4) * 2.1 : 0.18 - (rp - 0.75) * 0.8;
        this.playerRig.leftArm.rotation.set(1.0 + leftAction, 0.35, 0.12);
        this.playerRig.leftForearm.rotation.set(0.75, 0, 0);
      } else if (this.inspectTimer > 0) {
        const p = (2.4 - this.inspectTimer) / 2.4;
        this.playerRig.rightArm.rotation.set(1.12, Math.sin(p * Math.PI * 2) * 0.75, -0.38);
        this.playerRig.rightForearm.rotation.set(0.55, Math.cos(p * Math.PI * 2) * 0.35, 0);
        this.playerRig.leftArm.rotation.set(0.85, 0.25, 0.15);
        this.playerRig.leftForearm.rotation.set(0.45, 0, 0);
      } else {
        const swapDip = this.swapAnimTimer > 0 ? Math.sin((this.swapAnimTimer / 0.28) * Math.PI) * 0.65 : 0;
        const aimPitch = this.activeSlot >= 0 ? Math.PI * 0.42 + this.pPitch * 0.7 - swapDip : 0.22 - swing * 0.52 - swapDip;
        this.playerRig.rightArm.rotation.set(aimPitch + this.recoilOffset * 2.3, 0, this.isAdsActive() ? -0.02 : -0.08);
        this.playerRig.rightForearm.rotation.set(this.activeSlot >= 0 ? 0.24 + this.recoilOffset * 0.8 : 0.22, 0, 0);
        this.playerRig.leftArm.rotation.set(
          this.activeSlot >= 0 ? Math.PI * 0.36 - swapDip * 0.6 : swing * 0.58,
          this.activeSlot >= 0 ? 0.28 : 0,
          this.activeSlot >= 0 ? 0.08 : 0.12,
        );
        this.playerRig.leftForearm.rotation.set(this.activeSlot >= 0 ? 0.46 : 0.24, 0, 0);
      }

      // Expressive facial animation synchronized with combat state
      const expr = this.hurtFlash > 0.18
        ? 'hurt'
        : (this.mouseLeft || this.touchFire || this.recoilOffset > 0.04)
          ? 'firing'
          : (this.isAdsActive() || this.isReloading || this.isSprinting)
            ? 'focused'
            : 'neutral';
      this.playerRig.updateFace(dt, this.worldTime, expr);
    }

    // Dynamic cape & scarf physics sway driven by speed + wind
    const windAmt = this.island.windUniforms.uWindStrength.value;
    if (this.playerRig.capePivot) {
      this.playerRig.capePivot.rotation.x = 0.08 + Math.min(0.68, horizSpd * 0.058 + windAmt * 0.06) + Math.sin(this.worldTime * 4 + this.gaitDist) * 0.09;
    }
    this.playerRig.scarfPivot.rotation.x = 0.1 + Math.min(0.75, horizSpd * 0.068 + windAmt * 0.08) + Math.sin(this.worldTime * 5.2 + this.gaitDist) * 0.11;
    this.playerRig.scarfPivot.rotation.z = Math.cos(this.worldTime * 3.4) * (0.05 + windAmt * 0.03);

    this.playerRig.shadowDisc.visible = this.grounded && (!inWater || Boolean(this.activeArena));
    const activeItem = this.activeSlot >= 0 ? this.inventory[this.activeSlot] : null;
    const sniperScope = this.isAdsActive() && activeItem?.kind === 'weapon' && WEAPON_BY_ID[activeItem.weaponId]?.hasScope;
    this.playerRig.root.visible = !sniperScope;
  }

  private updatePlayerCombatAndBuild(dt: number): void {
    if (this.fireCooldown > 0) this.fireCooldown -= dt;

    // 3-Stage Reload Timer + Foley cues (eject -> insert -> rack)
    if (this.isReloading) {
      this.reloadTimer -= dt;
      const prog = 1 - this.reloadTimer / Math.max(0.1, this.reloadDuration);
      if (this.reloadStageSent < 2 && prog >= 0.45) {
        this.reloadStageSent = 2;
        this.audio.playReloadStage('insert');
      } else if (this.reloadStageSent < 3 && prog >= 0.82) {
        this.reloadStageSent = 3;
        this.audio.playReloadStage('rack');
      }
      if (this.reloadTimer <= 0) {
        this.isReloading = false;
        this.reloadStageSent = 0;
        const item = this.activeSlot >= 0 ? this.inventory[this.activeSlot] : null;
        const res = reloadWeaponSlot(item, this.ammo);
        if (this.activeSlot >= 0) this.inventory[this.activeSlot] = res.nextItem;
        this.ammo = res.nextAmmo;
        this.emitHudNow();
      }
    }

    // Consumable timer
    if (this.usingConsumable) {
      this.consumableTimer -= dt;
      if (this.consumableTimer <= 0) {
        const ct = this.usingConsumable;
        this.usingConsumable = null;
        const def = CONSUMABLES[ct];
        const slot = this.activeSlot >= 0 ? this.inventory[this.activeSlot] : null;
        if (slot && slot.kind === 'consumable' && slot.consumableType === ct && slot.count > 0) {
          if (def.hpGain > 0) this.hp = Math.min(this.maxHp, this.hp + def.hpGain);
          if (def.shieldGain > 0 && this.shield < def.shieldCap) {
            this.shield = Math.min(def.shieldCap, this.shield + def.shieldGain);
          }
          if (slot.count <= 1) this.inventory[this.activeSlot] = null;
          else this.inventory[this.activeSlot] = { ...slot, count: slot.count - 1 };
          this.audio.playHealComplete();
          this.spawnBurst(this.px, this.py + 1.1, this.pz, 10, 0.2, 0.88, 0.65, 3.2, 0.16, -2);
          this.emitHudNow();
        }
      }
    }

    // Building preview & placement
    if (this.buildMode && this.dropPhase === 'ground' && !this.knocked) {
      this.updateBuildPreview();
      if ((this.mouseLeftJustPressed || (this.mouseLeft && this.fireCooldown <= 0)) && !this.modalOpen) {
        this.tryPlaceBuild();
        this.fireCooldown = 0.18;
      }
      return;
    } else if (this.previewGroup) {
      this.previewGroup.visible = false;
    }

    if (this.dropPhase !== 'ground' || this.knocked || this.modalOpen) return;

    const firingHeld = this.mouseLeft || this.touchFire;
    if (!firingHeld && !this.mouseLeftJustPressed) return;

    // Pickaxe swing / harvest
    if (this.activeSlot === -1) {
      if (this.fireCooldown <= 0) {
        this.fireCooldown = 0.48;
        this.pickaxeSwingAnim = 1.0;
        this.performPickaxeStrike();
      }
      return;
    }

    const item = this.inventory[this.activeSlot];
    if (!item) {
      if (this.fireCooldown <= 0) {
        this.fireCooldown = 0.48;
        this.pickaxeSwingAnim = 1.0;
        this.performPickaxeStrike();
      }
      return;
    }

    // Start using consumable (or trigger Recon Drone directly!)
    if (item.kind === 'consumable') {
      if (item.consumableType === 'recon_drone' && this.mouseLeftJustPressed) {
        this.triggerDrone();
        return;
      }
      if (item.consumableType === 'keycard' && this.mouseLeftJustPressed) {
        this.showAnnouncement('Leva o Cartão Ômega ao cofre em Abrigo Ômega (nordeste)!', 2.4);
        return;
      }
      if (!this.usingConsumable && this.mouseLeftJustPressed) {
        const cDef = CONSUMABLES[item.consumableType];
        if (cDef.hpGain > 0 && cDef.shieldGain === 0 && this.hp >= this.maxHp) {
          this.showAnnouncement('Vida já está cheia!', 1.5);
          return;
        }
        if (cDef.shieldGain > 0 && cDef.hpGain === 0 && this.shield >= cDef.shieldCap) {
          this.showAnnouncement(`Escudo já está em ${Math.round(this.shield)}/${cDef.shieldCap}!`, 1.5);
          return;
        }
        this.usingConsumable = item.consumableType;
        this.consumableDuration = cDef.useTime;
        this.consumableTimer = cDef.useTime;
        this.emitHudNow();
      }
      return;
    }

    // Weapon Fire (supports Burst 3x, Attachments recoil/spread, Grenade & Seasonal launchers)
    const wDef = WEAPON_BY_ID[item.weaponId];
    if (!wDef || this.isReloading) return;
    if (!wDef.automatic && !this.mouseLeftJustPressed) return;
    if (this.fireCooldown > 0) return;

    if (item.mag <= 0) {
      this.startReload();
      return;
    }

    const burstShots = Math.min(item.mag, wDef.burstCount ?? 1);
    item.mag -= burstShots;
    this.shotsFired += burstShots;
    if (this.scoreboard && this.config.modeId === 'training') {
      this.scoreboard.trainingShots = (this.scoreboard.trainingShots ?? 0) + burstShots;
    }
    this.inspectTimer = 0;
    this.fireCooldown = 1 / wDef.fireRate;
    const gripRecoilMult = item.attachments?.grip === 'vertical' ? 0.75 : 1;
    const gripSpreadMult = item.attachments?.grip === 'angled' ? 0.78 : 1;
    this.recoilOffset = Math.min(0.16, this.recoilOffset + wDef.recoil * gripRecoilMult);
    this.pPitch = Math.min(0.92, this.pPitch + wDef.recoil * 0.45 * gripRecoilMult);
    this.cameraTrauma = Math.min(0.55, this.cameraTrauma + wDef.recoil * 3.8);
    this.audio.playShot(wDef.category, 1);

    const muzzleX = this.px + Math.cos(this.pYaw) * 0.45 - Math.sin(this.pYaw) * 0.65;
    const muzzleY = this.py + (this.isCrouching ? 1.05 : 1.42);
    const muzzleZ = this.pz - Math.sin(this.pYaw) * 0.45 - Math.cos(this.pYaw) * 0.65;
    this.spawnBurst(muzzleX, muzzleY, muzzleZ, 3, 1, 0.85, 0.35, 5, 0.14, 2);

    const aimOrigin = this.camera.position;
    const aimDir = _v1.set(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();
    let targetX = aimOrigin.x + aimDir.x * wDef.range;
    let targetY = aimOrigin.y + aimDir.y * wDef.range;
    let targetZ = aimOrigin.z + aimDir.z * wDef.range;

    this.raycaster.set(aimOrigin, aimDir);
    this.raycaster.far = wDef.range;
    const rayTargets = this.activeArena ? this.activeArena.raycastMeshes : this.island.raycastMeshes;
    const envHits = this.raycaster.intersectObjects(rayTargets, false);
    if (envHits.length > 0 && envHits[0].distance > 3.2) {
      targetX = envHits[0].point.x;
      targetY = envHits[0].point.y;
      targetZ = envHits[0].point.z;
    }

    const baseDir = _v2.set(targetX - muzzleX, targetY - muzzleY, targetZ - muzzleZ).normalize();
    const ads = this.isAdsActive();
    const spread = (ads ? wDef.spreadAds : wDef.spreadHip) * gripSpreadMult * (this.isCrouching ? 0.72 : 1) * (this.grounded ? 1 : 1.5);

    const totalShots = wDef.pellets * burstShots;
    for (let p = 0; p < totalShots; p++) {
      const dx = baseDir.x + (Math.random() - 0.5) * spread * 2;
      const dy = baseDir.y + (Math.random() - 0.5) * spread * 2;
      const dz = baseDir.z + (Math.random() - 0.5) * spread * 2;
      const len = Math.hypot(dx, dy, dz) || 1;
      const ndx = dx / len, ndy = dy / len, ndz = dz / len;

      if (wDef.category === 'explosive' || wDef.category === 'grenade' || wDef.category === 'special' || wDef.category === 'seasonal') {
        this.spawnProjectile({
          x: muzzleX, y: muzzleY, z: muzzleZ,
          vx: ndx * wDef.projectileSpeed,
          vy: ndy * wDef.projectileSpeed + (wDef.category === 'grenade' ? 6 : 0),
          vz: ndz * wDef.projectileSpeed,
          ownerId: 'player',
          ownerName: this.playerUsername,
          isPlayerOwner: true,
          isAllyOwner: false,
          weaponId: wDef.id,
          rarity: item.rarity,
          damage: getWeaponDamage(wDef.id, item.rarity, false),
          splashRadius: wDef.splashRadius,
          structureDamage: wDef.structureDamage,
          isRocket: wDef.category === 'explosive' || wDef.category === 'grenade',
          isPlasma: wDef.category === 'special' || wDef.category === 'seasonal',
        });
      } else {
        this.fireHitscanShot(
          muzzleX, muzzleY, muzzleZ, ndx, ndy, ndz,
          wDef.range, wDef.id, item.rarity, wDef.structureDamage,
          'player', this.playerUsername, true, false,
        );
      }
    }

    // Exotic impulse weapon knockback hop!
    if (wDef.specialEffect === 'impulse' && !this.grounded) {
      this.pvx -= baseDir.x * 7;
      this.pvy += 4.5;
      this.pvz -= baseDir.z * 7;
    }

    this.sendWs({ type: 'shot', weaponCategory: wDef.category, x: muzzleX, y: muzzleY, z: muzzleZ });

    if (item.mag === 0 && (this.ammo[wDef.ammoType] ?? 0) > 0) {
      this.startReload();
    }
    this.emitHudNow();
  }

  private performPickaxeStrike(): void {
    this.audio.playPickaxeSwing();
    const fx = -Math.sin(this.pYaw);
    const fz = -Math.cos(this.pYaw);
    const hx = this.px + fx * 2.2;
    const hy = this.py + 1.1;
    const hz = this.pz + fz * 2.2;

    // 1. Check harvest nodes (trees, rocks, scrap metal)
    for (const node of this.island.harvestNodes) {
      if (!node.alive) continue;
      const d = Math.hypot(node.x - hx, node.z - hz);
      if (d < node.radius + 1.55 && Math.abs(node.y - this.py) < 4.0) {
        node.hp -= 38;
        this.materials[node.material] = Math.min(999, this.materials[node.material] + node.yieldPerHit);
        this.audio.playHarvest(node.material);
        this.cameraTrauma = Math.min(0.25, this.cameraTrauma + 0.1);
        const c = node.material === 'wood' ? [0.76, 0.52, 0.25] : node.material === 'stone' ? [0.62, 0.66, 0.7] : [0.45, 0.65, 0.85];
        this.spawnBurst(hx, hy, hz, 6, c[0], c[1], c[2], 4.5, 0.18);
        this.addFloatingDamage(node.x, node.y + 1.6, node.z, node.yieldPerHit, false, false);

        if (node.hp <= 0) {
          node.alive = false;
          this.materials[node.material] = Math.min(999, this.materials[node.material] + 14);
          this.audio.playBuildBreak();
          if (node.instanceMesh && node.instanceIndex !== undefined) {
            _dummy.position.set(0, -999, 0);
            _dummy.scale.setScalar(0.001);
            _dummy.updateMatrix();
            node.instanceMesh.setMatrixAt(node.instanceIndex, _dummy.matrix);
            node.instanceMesh.instanceMatrix.needsUpdate = true;
            if (node.instanceMeshSecondary) {
              node.instanceMeshSecondary.setMatrixAt(node.instanceIndex, _dummy.matrix);
              node.instanceMeshSecondary.instanceMatrix.needsUpdate = true;
            }
          }
          this.spawnBurst(node.x, node.y + 2.0, node.z, 12, c[0], c[1], c[2], 6.5, 0.28);
        }
        this.emitHudNow();
        return;
      }
    }

    // 2. Check player-placed builds
    for (let i = this.placedBuilds.length - 1; i >= 0; i--) {
      const b = this.placedBuilds[i];
      const wx = b.gx * BUILD_GRID_SIZE;
      const wy = b.gy * BUILD_HEIGHT_SIZE + BUILD_HEIGHT_SIZE * 0.5;
      const wz = b.gz * BUILD_GRID_SIZE;
      if (Math.hypot(wx - hx, wz - hz) < 2.8 && Math.abs(wy - hy) < 2.6) {
        this.damageBuild(b, 65, hx, hy, hz);
        this.audio.playHarvest(b.material);
        return;
      }
    }

    // 3. Melee hit on enemy bots
    for (const bot of this.bots) {
      if (bot.eliminated || bot.isAlly) continue;
      if (Math.hypot(bot.x - hx, bot.z - hz) < 1.8 && Math.abs(bot.y - this.py) < 2.2) {
        this.damageBot(bot, 26, false, 'player', this.playerUsername, 'Picareta Solar', true, false);
        return;
      }
    }
  }

  private fireHitscanShot(
    ox: number, oy: number, oz: number,
    dx: number, dy: number, dz: number,
    range: number,
    weaponId: string,
    rarity: Rarity,
    structureDmg: number,
    ownerId: string,
    ownerName: string,
    isPlayerOwner: boolean,
    isAllyOwner: boolean,
  ): void {
    let bestDist = range;
    let hitKind: 'none' | 'env' | 'bot' | 'player' | 'build' = 'none';
    let hitBot: BotActor | null = null;
    let hitHead = false;
    let hitBuild: PlacedBuild | null = null;

    // 1. Check static island/arena building raycast
    this.raycaster.set(_v3.set(ox, oy, oz), _v1.set(dx, dy, dz));
    this.raycaster.far = range;
    const rayTargets = this.activeArena ? this.activeArena.raycastMeshes : this.island.raycastMeshes;
    const envHits = this.raycaster.intersectObjects(rayTargets, false);
    if (envHits.length > 0 && envHits[0].distance < bestDist) {
      bestDist = envHits[0].distance;
      hitKind = 'env';
    }

    // 1b. Training Ground / Studio moving target dummies
    if (isPlayerOwner && this.activeArena && this.activeArena.targets.length > 0) {
      for (const tg of this.activeArena.targets) {
        if (tg.respawnTimer > 0) continue;
        const tx = tg.group.position.x;
        const ty = tg.y + 1.5;
        const tz = tg.z;
        const t = (tx - ox) * dx + (ty - oy) * dy + (tz - oz) * dz;
        if (t <= 0.4 || t >= bestDist) continue;
        const hx = ox + dx * t;
        const hy = oy + dy * t;
        const hz = oz + dz * t;
        if (Math.hypot(hx - tx, hz - tz) <= 0.8 && hy >= tg.y + 0.6 && hy <= tg.y + 2.65) {
          const isHead = hy >= tg.y + 2.0;
          const dmg = getWeaponDamage(weaponId, rarity, isHead);
          tg.hp -= dmg;
          this.shotsHit += 1;
          if (isHead) this.headshots += 1;
          this.addFloatingDamage(tx, hy, tz, dmg, false, isHead);
          this.hitmarkerType = isHead ? 'head' : 'body';
          this.hitmarkerTimer = 0.18;
          this.audio.playHitmarker(isHead ? 'head' : 'body');
          this.spawnBurst(hx, hy, hz, 8, 1, 0.85, 0.25, 5, 0.18);
          if (tg.hp <= 0) {
            tg.respawnTimer = 2.6;
            tg.group.visible = false;
            this.audio.playHitmarker('kill');
            if (this.scoreboard) {
              this.scoreboard.blueScore += 1;
              this.scoreboard.trainingHits = (this.scoreboard.trainingHits ?? 0) + 1;
              this.scoreboard.trainingStreak = (this.scoreboard.trainingStreak ?? 0) + 1;
              const acc = Math.round((this.shotsHit / Math.max(1, this.shotsFired)) * 100);
              this.coachTip =
                acc >= 45
                  ? `AI Coach: Precisão excelente (${acc}%)! Tenta alternar rajadas com movimento lateral.`
                  : `AI Coach: ${this.scoreboard.trainingHits} alvos derrubados (${acc}%). Usa botão direito (ADS) para fechar o spread!`;
            }
          }
          this.spawnTracer(ox, oy, oz, hx, hy, hz, 0xfff3a1);
          return;
        }
      }
    }

    // 2. Check placed builds (fast sphere/box distance check along ray)
    for (const b of this.placedBuilds) {
      const bx = b.gx * BUILD_GRID_SIZE;
      const by = b.gy * BUILD_HEIGHT_SIZE + (b.type === 'floor' ? 0.12 : BUILD_HEIGHT_SIZE * 0.5);
      const bz = b.gz * BUILD_GRID_SIZE;
      const t = (bx - ox) * dx + (by - oy) * dy + (bz - oz) * dz;
      if (t <= 0.4 || t >= bestDist) continue;
      const px = ox + dx * t;
      const py = oy + dy * t;
      const pz = oz + dz * t;
      const rCheck = b.type === 'floor' ? 2.1 : 1.95;
      if (Math.abs(px - bx) < rCheck && Math.abs(pz - bz) < rCheck && Math.abs(py - by) < (b.type === 'floor' ? 0.45 : 1.65)) {
        // Don't block through doorway / window / arch center opening
        if (b.type === 'wall' && (b.edit === 'door' || b.edit === 'arch') && Math.hypot(px - bx, pz - bz) < 0.7 && py < b.gy * BUILD_HEIGHT_SIZE + 2.2) {
          continue;
        }
        if (b.type === 'wall' && b.edit === 'half' && py > b.gy * BUILD_HEIGHT_SIZE + BUILD_HEIGHT_SIZE * 0.5) {
          continue;
        }
        bestDist = t;
        hitKind = 'build';
        hitBuild = b;
      }
    }

    // 3. Check Bots
    for (const bot of this.bots) {
      if (bot.eliminated || bot.id === ownerId) continue;
      if ((isPlayerOwner || isAllyOwner) && bot.isAlly) continue;
      const t = (bot.x - ox) * dx + (bot.y + 1.0 - oy) * dy + (bot.z - oz) * dz;
      if (t <= 0.4 || t >= bestDist) continue;
      const px = ox + dx * t;
      const py = oy + dy * t;
      const pz = oz + dz * t;
      const radial = Math.hypot(px - bot.x, pz - bot.z);
      const maxR = isPlayerOwner ? 0.68 : 0.55; // Slight aim forgiveness for snappy 3rd-person feel
      if (radial <= maxR && py >= bot.y - 0.1 && py <= bot.y + 2.05) {
        bestDist = t;
        hitKind = 'bot';
        hitBot = bot;
        hitHead = py >= bot.y + 1.52 && radial <= 0.42;
      }
    }

    // 4. Check Player (when fired by enemy bot)
    if (!isPlayerOwner && !isAllyOwner && !this.eliminated && this.dropPhase !== 'carrier') {
      const t = (this.px - ox) * dx + (this.py + 1.0 - oy) * dy + (this.pz - oz) * dz;
      if (t > 0.4 && t < bestDist) {
        const px = ox + dx * t;
        const py = oy + dy * t;
        const pz = oz + dz * t;
        const h = this.isCrouching ? 1.45 : PLAYER_HEIGHT;
        if (Math.hypot(px - this.px, pz - this.pz) <= 0.52 && py >= this.py && py <= this.py + h) {
          bestDist = t;
          hitKind = 'player';
        }
      }
    }

    const ex = ox + dx * bestDist;
    const ey = oy + dy * bestDist;
    const ez = oz + dz * bestDist;
    const tracerCol = isPlayerOwner ? 0xfff3a1 : isAllyOwner ? 0x38bdf8 : 0xff7b72;
    this.spawnTracer(ox, oy, oz, ex, ey, ez, tracerCol);

    const wDefHit = WEAPON_BY_ID[weaponId];
    const wName = wDefHit?.name ?? 'Arma';
    if (hitKind === 'bot' && hitBot) {
      const dmg = getWeaponDamage(weaponId, rarity, hitHead);
      if (isPlayerOwner) {
        this.shotsHit += 1;
        if (hitHead) this.headshots += 1;
        // Mythic siphon shield restore on hit!
        if (wDefHit?.specialEffect === 'siphon') {
          this.shield = Math.min(this.maxShield, this.shield + 6);
        }
      }
      this.damageBot(hitBot, dmg, hitHead, ownerId, ownerName, wName, isPlayerOwner, isAllyOwner);
    } else if (hitKind === 'player') {
      const raw = getWeaponDamage(weaponId, rarity, false);
      const scaled = Math.max(4, Math.round(raw * 0.45 * this.directorAccMult));
      this.damagePlayer(scaled, ownerName, wName, false);
    } else if (hitKind === 'build' && hitBuild) {
      this.damageBuild(hitBuild, structureDmg, ex, ey, ez);
    } else if (hitKind === 'env') {
      this.spawnBurst(ex, ey, ez, 3, 0.85, 0.85, 0.78, 3.8, 0.14);
    }
  }

  private spawnProjectile(opts: Omit<ActiveProjectile, 'life' | 'mesh'>): void {
    const mesh = new THREE.Mesh(
      opts.isRocket ? new THREE.SphereGeometry(0.24, 8, 6) : new THREE.SphereGeometry(0.18, 8, 6),
      new THREE.MeshBasicMaterial({ color: opts.isRocket ? 0xf97316 : 0x2dd4bf }),
    );
    mesh.position.set(opts.x, opts.y, opts.z);
    this.dynamicGroup.add(mesh);
    this.projectiles.push({ ...opts, life: 3.4, mesh });
  }

  private updateProjectiles(dt: number): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      if (p.isRocket) p.vy -= 4.2 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.mesh.position.set(p.x, p.y, p.z);

      let explode = p.life <= 0 || p.y <= groundHeightAt(p.x, p.z) + 0.15;
      if (!explode) {
        for (const bot of this.bots) {
          if (bot.eliminated || bot.id === p.ownerId) continue;
          if (Math.hypot(bot.x - p.x, bot.z - p.z) < 0.95 && p.y >= bot.y && p.y <= bot.y + 2.0) {
            explode = true;
            break;
          }
        }
      }
      if (!explode) {
        for (const b of this.placedBuilds) {
          const bx = b.gx * BUILD_GRID_SIZE;
          const by = b.gy * BUILD_HEIGHT_SIZE + BUILD_HEIGHT_SIZE * 0.5;
          const bz = b.gz * BUILD_GRID_SIZE;
          if (Math.abs(p.x - bx) < 2.0 && Math.abs(p.z - bz) < 2.0 && Math.abs(p.y - by) < 1.6) {
            explode = true;
            break;
          }
        }
      }

      if (explode) {
        this.detonateProjectile(p);
        this.dynamicGroup.remove(p.mesh);
        p.mesh.geometry.dispose();
        (p.mesh.material as THREE.Material).dispose();
        this.projectiles.splice(i, 1);
      }
    }
  }

  private detonateProjectile(p: ActiveProjectile): void {
    const distToPlayer = Math.hypot(p.x - this.px, p.z - this.pz);
    const { pan, atten } = computeStereoPanAndAtten(this.px, this.pz, this.pYaw, p.x, p.z, 125);
    if (p.isRocket) {
      this.audio.playExplosion(Math.max(0.12, atten), pan);
      const scale = this.particleBudgetScale;
      this.spawnBurst(p.x, p.y + 0.4, p.z, Math.max(8, Math.round(26 * scale)), 1.0, 0.54, 0.14, 12.2, 0.52, 8);
      this.spawnBurst(p.x, p.y + 0.8, p.z, Math.max(4, Math.round(12 * scale)), 0.28, 0.28, 0.32, 6.8, 0.65, -2);
      if (distToPlayer < 26) {
        this.cameraTrauma = Math.min(1, this.cameraTrauma + (1 - distToPlayer / 26) * 0.72);
      }
      // Explosion shockwave impulse on nearby vehicles & tumbling debris
      for (const v of this.vehicles) {
        const vd = Math.hypot(v.x - p.x, v.z - p.z);
        if (vd < p.splashRadius * 2.2) {
          const push = (1 - vd / (p.splashRadius * 2.2)) * 12;
          const ang = Math.atan2(v.x - p.x, v.z - p.z);
          v.x += Math.sin(ang) * push * 0.32;
          v.z += Math.cos(ang) * push * 0.32;
          v.speed += push * 0.6;
          v.group.position.set(v.x, v.y + 0.35, v.z);
        }
      }
      for (const d of this.fallingDebris) {
        const dd = Math.hypot(d.mesh.position.x - p.x, d.mesh.position.z - p.z);
        if (dd < p.splashRadius * 2.0) {
          const k = 1 - dd / (p.splashRadius * 2.0);
          d.vx += ((d.mesh.position.x - p.x) / (dd || 1)) * 11 * k;
          d.vz += ((d.mesh.position.z - p.z) / (dd || 1)) * 11 * k;
          d.vy += 8 * k;
        }
      }
      this.hitstopTimer = Math.max(this.hitstopTimer, 0.04);
    } else {
      this.spawnBurst(p.x, p.y, p.z, Math.max(5, Math.round(12 * this.particleBudgetScale)), 0.18, 0.92, 0.8, 7.5, 0.25, 2);
    }

    const wName = WEAPON_BY_ID[p.weaponId]?.name ?? 'Explosivo';
    const r = p.splashRadius;
    for (const bot of this.bots) {
      if (bot.eliminated) continue;
      if ((p.isPlayerOwner || p.isAllyOwner) && bot.isAlly) continue;
      const d = Math.hypot(bot.x - p.x, bot.z - p.z, bot.y + 1 - p.y);
      if (d <= r) {
        const falloff = Math.max(0.35, 1 - d / r);
        const mult = p.isPlasma && bot.shield > 0 ? 1.45 : 1.0;
        this.damageBot(bot, Math.round(p.damage * falloff * mult), false, p.ownerId, p.ownerName, wName, p.isPlayerOwner, p.isAllyOwner);
      }
    }
    for (let i = this.placedBuilds.length - 1; i >= 0; i--) {
      const b = this.placedBuilds[i];
      const bx = b.gx * BUILD_GRID_SIZE;
      const by = b.gy * BUILD_HEIGHT_SIZE + 1.4;
      const bz = b.gz * BUILD_GRID_SIZE;
      if (Math.hypot(bx - p.x, bz - p.z, by - p.y) <= r + 1.8) {
        this.damageBuild(b, p.structureDamage, bx, by, bz);
      }
    }
    if (!p.isPlayerOwner && !p.isAllyOwner && !this.eliminated) {
      const d = Math.hypot(this.px - p.x, this.pz - p.z, this.py + 1 - p.y);
      if (d <= r) {
        this.damagePlayer(Math.round(p.damage * 0.45 * (1 - d / r)), p.ownerName, wName, false);
      }
    }
  }

  private damageBot(
    bot: BotActor,
    amount: number,
    headshot: boolean,
    attackerId: string,
    attackerName: string,
    weaponName: string,
    isPlayerAttacker: boolean,
    _isAllyAttacker: boolean,
  ): void {
    if (bot.eliminated) return;
    const hasLivingAlly = bot.isAlly && (!this.eliminated && !this.knocked || this.bots.some((b) => b.isAlly && b.id !== bot.id && !b.eliminated && !b.knocked));
    const res = applyDamage(
      {
        hp: bot.hp,
        maxHp: bot.maxHp,
        shield: bot.shield,
        maxShield: bot.maxShield,
        overshield: 0,
        maxOvershield: 0,
        knocked: bot.knocked,
        eliminated: bot.eliminated,
      },
      amount,
      { teamMode: bot.isAlly ? this.config.teamMode : 'solo', hasLivingAlly },
    );

    bot.hp = res.next.hp;
    bot.shield = res.next.shield;
    bot.knocked = res.next.knocked;
    bot.hitFlash = 0.065;
    for (const m of bot.rig.hitFlashMats) {
      m.emissive.setHex(res.shieldDealt > 0 ? 0x38bdf8 : 0xffffff);
      m.emissiveIntensity = 0.7;
    }

    if (isPlayerAttacker) {
      const total = res.shieldDealt + res.hpDealt;
      this.damageDealt += total;
      this.addFloatingDamage(bot.x, bot.y + (headshot ? 1.9 : 1.3), bot.z, total, res.shieldDealt > 0 && res.hpDealt === 0, headshot);
      if (res.wasEliminated) {
        this.hitmarkerType = 'kill';
        this.hitmarkerTimer = 0.28;
        this.hitstopTimer = 0.05;
        this.audio.playHitmarker('kill');
        this.eliminations += 1;
        this.weaponKills[weaponName] = (this.weaponKills[weaponName] ?? 0) + 1;
        this.recordingHighlights.push({ t: Number(this.matchElapsed.toFixed(1)), label: `Eliminação: ${bot.name}` });
        this.progressNpcContract('eliminations', 1);
        // Arena Ranked Siphon (+30 shield/HP on elimination!)
        if (this.config.modeId === 'arena' || this.config.modeId === 'zone_wars' || this.config.modeId === 'box_fights') {
          const heal = Math.min(30, this.maxHp - this.hp);
          this.hp += heal;
          this.shield = Math.min(this.maxShield, this.shield + (30 - heal));
        }
        this.showAnnouncement(`Eliminaste ${bot.name}!`, 2.2);
      } else if (headshot) {
        this.hitmarkerType = 'head';
        this.hitmarkerTimer = 0.2;
        this.hitstopTimer = 0.03;
        this.audio.playHitmarker('head');
      } else if (res.shieldBroke || res.shieldDealt > 0) {
        this.hitmarkerType = 'shield';
        this.hitmarkerTimer = 0.16;
        this.audio.playHitmarker('shield');
      } else {
        this.hitmarkerType = 'body';
        this.hitmarkerTimer = 0.14;
        this.audio.playHitmarker('body');
      }
      this.spawnBurst(bot.x, bot.y + 1.2, bot.z, res.shieldBroke ? 14 : 6, res.shieldDealt > 0 ? 0.22 : 1, res.shieldDealt > 0 ? 0.8 : 0.88, res.shieldDealt > 0 ? 0.98 : 0.3, 6.0, 0.18);
    }

    if (res.wasKnocked && bot.isAlly) {
      bot.bleedTimer = 35;
      this.showAnnouncement(`${bot.name} foi derrubado! Aproxima-te e segura E para reviver.`, 3.8);
    }

    if (res.wasEliminated) {
      if (!isPlayerAttacker && attackerId.startsWith('bot_')) {
        this.botElims.set(attackerId, (this.botElims.get(attackerId) ?? 0) + 1);
      }
      this.pushKillFeed(attackerName, bot.name, weaponName, isPlayerAttacker, false);

      // Handle 1v1 Build Fights best-of-5 round reset!
      if (this.config.modeId === 'build_1v1' && this.scoreboard && !bot.isAlly) {
        this.scoreboard.blueScore += 1;
        if (this.scoreboard.blueScore >= this.scoreboard.targetScore) {
          bot.eliminated = true;
          this.finishMatch(true, 1);
          return;
        }
        this.scoreboard.round = (this.scoreboard.round ?? 1) + 1;
        this.reset1v1Round(bot);
        this.showAnnouncement(`Ronda ganha! (${this.scoreboard.blueScore}–${this.scoreboard.redScore})`, 2.6);
        return;
      }

      // Handle Respawn modes (TDM, CTF, Training, Creative)
      if (GAME_MODE_BY_ID[this.config.modeId].respawns && this.activeArena) {
        if (this.config.modeId === 'tdm' && this.scoreboard) {
          if (bot.isAlly) this.scoreboard.redScore += 1;
          else this.scoreboard.blueScore += 1;
          if (this.scoreboard.blueScore >= this.scoreboard.targetScore) {
            this.finishMatch(true, 1);
            return;
          }
          if (this.scoreboard.redScore >= this.scoreboard.targetScore) {
            this.finishMatch(false, 2);
            return;
          }
        }
        const pool = bot.isAlly ? this.activeArena.blueSpawns : this.activeArena.redSpawns;
        const sp = pool[Math.floor(Math.random() * pool.length)] ?? { x: 0, y: this.activeArena.floorY + 0.1, z: bot.isAlly ? 24 : -24 };
        bot.x = sp.x + (Math.random() - 0.5) * 4;
        bot.y = sp.y;
        bot.z = sp.z + (Math.random() - 0.5) * 4;
        bot.hp = bot.maxHp;
        bot.shield = 50;
        bot.knocked = false;
        bot.eliminated = false;
        bot.rig.root.position.set(bot.x, bot.y, bot.z);
        return;
      }

      bot.eliminated = true;
      bot.koTimer = 0.42;
      if (bot.rig.laserLine) bot.rig.laserLine.visible = false;

      // Chance to drop Omega Keycard for Secret Vault!
      if (!this.activeArena && !this.vault?.open && Math.random() < 0.35) {
        this.spawnItemLoot(bot.x + 0.4, bot.y, bot.z - 0.4, {
          kind: 'consumable', uid: this.nextUid(), consumableType: 'keycard', rarity: 'mythic', count: 1, maxStack: 1,
        });
      }

      // Drop loot burst
      const wDef = WEAPON_BY_ID[bot.weaponId];
      if (wDef) {
        this.spawnItemLoot(bot.x, bot.y, bot.z, {
          kind: 'weapon',
          uid: this.nextUid(),
          weaponId: wDef.id,
          rarity: bot.rarity,
          mag: wDef.magSize,
        });
        this.spawnAmmoLoot(bot.x + 0.7, bot.y, bot.z + 0.5, wDef.ammoType, wDef.magSize);
      }
      this.spawnMatLoot(bot.x - 0.7, bot.y, bot.z, 'wood', 30);
      if (Math.random() < 0.65) {
        this.spawnItemLoot(bot.x, bot.y, bot.z - 0.7, {
          kind: 'consumable',
          uid: this.nextUid(),
          consumableType: 'shield_mini',
          rarity: 'uncommon',
          count: 2,
          maxStack: 6,
        });
      }
      if (bot.isAlly) {
        bot.hasRebootCard = true;
        this.spawnRebootCard(bot.x, bot.y, bot.z, bot.id, bot.name);
        this.showAnnouncement(`Apanha o Cartão de Reboot de ${bot.name} e vai a uma Carrinha de Reboot!`, 4.0);
      }
    } else if (!bot.isAlly && this.config.buildRules === 'build' && bot.buildCooldown <= 0 && bot.hp < 65 && Math.random() < 0.45 && attackerId === 'player') {
      // Defensive bot cover wall!
      bot.buildCooldown = 7.5;
      const yawToPlayer = Math.atan2(bot.x - this.px, bot.z - this.pz);
      const snap = snapToBuildGrid(bot.x, bot.y, bot.z, yawToPlayer, 0, 'wall');
      const key = buildSlotKey('wall', snap.gx, snap.gy, snap.gz, snap.rotY);
      if (!this.buildKeys.has(key)) {
        this.placeBuildInternal('wall', 'wood', snap.gx, snap.gy, snap.gz, snap.rotY, bot.id, false);
      }
    }
  }

  private damagePlayer(amount: number, attackerName: string, weaponName: string, ignoreShield: boolean): void {
    if (this.eliminated || this.matchEnded) return;
    const hasLivingAlly = this.bots.some((b) => b.isAlly && !b.eliminated && !b.knocked);
    const res = applyDamage(
      {
        hp: this.hp,
        maxHp: this.maxHp,
        shield: this.shield,
        maxShield: this.maxShield,
        overshield: this.overshield,
        maxOvershield: this.maxOvershield,
        knocked: this.knocked,
        eliminated: this.eliminated,
      },
      amount,
      { ignoreShield, teamMode: this.config.teamMode, hasLivingAlly },
    );
    this.hp = res.next.hp;
    this.shield = res.next.shield;
    this.overshield = res.next.overshield;
    this.knocked = res.next.knocked;
    this.secondsSinceDamage = 0;
    this.hurtFlash = Math.min(0.85, this.hurtFlash + (ignoreShield ? 0.25 : 0.48));
    if (!ignoreShield) {
      this.cameraTrauma = Math.min(0.8, this.cameraTrauma + 0.26);
      this.audio.playHurt();
    }

    if (res.wasKnocked) {
      this.buildMode = false;
      this.isReloading = false;
      this.usingConsumable = null;
      this.showAnnouncement('Foste derrubado! O teu colega [BOT] vem ajudar-te.', 3.6);
    }

    if (res.wasEliminated) {
      this.pushKillFeed(attackerName, this.playerUsername, weaponName, false, true);
      // Respawn modes (TDM, CTF, Training, Creative) or 1v1 round loss
      if (this.config.modeId === 'build_1v1' && this.scoreboard) {
        this.scoreboard.redScore += 1;
        const rival = this.bots.find((b) => !b.isAlly);
        if (this.scoreboard.redScore >= this.scoreboard.targetScore) {
          this.eliminated = true;
          this.finishMatch(false, 2);
          return;
        }
        this.scoreboard.round = (this.scoreboard.round ?? 1) + 1;
        if (rival) this.reset1v1Round(rival);
        this.showAnnouncement(`Ronda perdida (${this.scoreboard.blueScore}–${this.scoreboard.redScore})`, 2.6);
        return;
      }
      if (GAME_MODE_BY_ID[this.config.modeId].respawns && this.activeArena) {
        if (this.config.modeId === 'tdm' && this.scoreboard) {
          this.scoreboard.redScore += 1;
          if (this.scoreboard.redScore >= this.scoreboard.targetScore) {
            this.eliminated = true;
            this.finishMatch(false, 2);
            return;
          }
        }
        if (this.playerCarryingFlag) {
          this.playerCarryingFlag = false;
          if (this.scoreboard) this.scoreboard.carryingFlag = false;
          if (this.activeFlagRedMesh) this.activeFlagRedMesh.visible = true;
        }
        const sp = this.activeArena.blueSpawns[0] ?? { x: 0, y: this.activeArena.floorY + 0.1, z: 24 };
        this.px = sp.x; this.py = sp.y; this.pz = sp.z;
        this.hp = this.maxHp; this.shield = 100; this.knocked = false; this.eliminated = false;
        this.showAnnouncement(`Eliminado por ${attackerName} — Respawn instantâneo!`, 2.2);
        this.emitHudNow();
        return;
      }
      this.eliminated = true;
      this.killCamKiller = attackerName;
      this.killCamWeapon = weaponName;
      const killerBot = this.bots.find((b) => b.name === attackerName);
      if (killerBot) {
        this.killCamPos.set(killerBot.x, killerBot.y + 1.5, killerBot.z);
        this.killCamTimer = 2.0;
      }
      this.onPlayerEliminated(attackerName);
    }
    this.emitHudNow();
  }

  private reset1v1Round(rival: BotActor): void {
    // Clear placed builds for fresh 1v1 round
    for (const m of this.buildMeshes.values()) this.dynamicGroup.remove(m);
    this.placedBuilds = [];
    this.buildMeshes.clear();
    this.buildKeys.clear();
    const y0 = this.activeArena?.floorY ?? 112;
    this.px = 0; this.py = y0 + 0.25; this.pz = 12;
    this.pYaw = 0; this.hp = 100; this.shield = 100; this.knocked = false; this.eliminated = false;
    this.materials = { wood: 500, stone: 500, metal: 500 };
    rival.x = 0; rival.y = y0 + 0.25; rival.z = -12;
    rival.hp = 100; rival.shield = 100; rival.eliminated = false; rival.knocked = false;
    rival.rig.root.visible = true;
    rival.rig.root.position.set(rival.x, rival.y, rival.z);
  }

  private onPlayerEliminated(_by: string): void {
    const aliveRemaining = this.bots.filter((b) => !b.eliminated).length;
    const placement = Math.max(2, aliveRemaining + 1);
    this.finishMatch(false, placement);
  }

  private finishMatch(victory: boolean, placement: number): void {
    if (this.matchEnded) return;
    this.matchEnded = true;
    const survivalSec = Math.round(this.matchElapsed);
    const dmg = Math.round(this.damageDealt);
    const accuracyPct = this.shotsFired > 0 ? Math.min(100, Math.round((this.shotsHit / this.shotsFired) * 100)) : 0;

    const reward = calculateMatchXp({
      modeId: this.config.modeId,
      victory,
      placement,
      eliminations: this.eliminations,
      survivalSec,
      chestsOpened: this.chestsOpened,
      buildsPlaced: this.buildsPlaced,
      damageDealt: dmg,
    });
    const medals = computeMatchMedals({
      victory,
      eliminations: this.eliminations,
      headshots: this.headshots,
      damageDealt: dmg,
      buildsPlaced: this.buildsPlaced,
      chestsOpened: this.chestsOpened,
      survivalSec,
    });
    const coachAdvice = generateAiCoachAdvice({
      victory,
      eliminations: this.eliminations,
      accuracyPct,
      buildsPlaced: this.buildsPlaced,
      damageDealt: dmg,
      survivalSec,
      zeroBuild: this.config.buildRules === 'zero_build',
    });

    let favWeapon = 'Carabina Solari';
    let bestWk = 0;
    for (const [wn, cnt] of Object.entries(this.weaponKills)) {
      if (cnt > bestWk) { bestWk = cnt; favWeapon = wn; }
    }

    // Save recorded replay in memory
    if (this.recordingFrames.length >= 2) {
      this.lastReplay = {
        id: `rep_${Date.now()}`,
        dateIso: new Date().toISOString(),
        modeId: this.config.modeId,
        durationSec: Math.max(1, Number(this.matchElapsed.toFixed(1))),
        eliminations: this.eliminations,
        victory,
        frames: [...this.recordingFrames],
        highlights: [...this.recordingHighlights],
      };
    }

    // Podium top 3
    const contenders = [
      { name: this.playerUsername, skinId: this.cosmetics.skinId, elims: this.eliminations, isPlayer: true, isBot: false },
      ...this.bots.slice(0, 6).map((b) => ({
        name: b.name,
        skinId: b.skinId,
        elims: this.botElims.get(b.id) ?? 0,
        isPlayer: false,
        isBot: true,
      })),
    ].sort((a, b) => (victory && a.isPlayer ? -1 : victory && b.isPlayer ? 1 : b.elims - a.elims));
    const maxElims = Math.max(this.eliminations, ...contenders.map((c) => c.elims));
    const mvp = victory || (this.eliminations > 0 && this.eliminations >= maxElims);

    this.pendingSummary = {
      modeId: this.config.modeId,
      victory,
      placement,
      totalPlayers: this.totalCount,
      eliminations: this.eliminations,
      headshots: this.headshots,
      damageDealt: dmg,
      survivalSec,
      buildsPlaced: this.buildsPlaced,
      chestsOpened: this.chestsOpened,
      accuracyPct,
      xpEarned: reward.xp,
      creditsEarned: reward.fc,
      fcEarned: reward.fc,
      rpDelta: reward.rpDelta,
      mvp,
      medals,
      coachAdvice,
      favoriteWeapon: favWeapon,
      weaponKills: { ...this.weaponKills },
      teamMode: this.config.teamMode,
      buildRules: this.config.buildRules,
      canSpectate: !victory && this.bots.some((b) => !b.eliminated),
      hasReplay: Boolean(this.lastReplay),
      podium: contenders.slice(0, 3),
    };
    if (victory) {
      this.audio.playVictory();
      this.showAnnouncement(
        reward.fc > 0 ? 'VITÓRIA ROYALE! (+5 FORT COINS)' : 'VITÓRIA DA PARTIDA!',
        4.0,
      );
      this.endBeatTimer = 2.05;
    } else {
      this.audio.playDefeat();
      this.endBeatTimer = this.killCamTimer > 0 ? 2.0 : 0.65;
    }
    this.emitHudNow();
  }

  // --- Building & Editing ---

  private updateBuildPreview(): void {
    const snap = snapToBuildGrid(this.px, this.py, this.pz, this.pYaw, this.pPitch, this.buildPiece);
    const key = buildSlotKey(this.buildPiece, snap.gx, snap.gy, snap.gz, snap.rotY);
    const valid = canPlaceBuild(
      this.materials,
      this.buildMaterial,
      this.buildKeys,
      key,
      this.config.buildRules === 'zero_build',
      this.hasInfiniteMaterials(),
    );
    const pKey = `${this.buildPiece}:${valid}`;
    if (!this.previewGroup || this.previewKey !== pKey) {
      if (this.previewGroup) this.dynamicGroup.remove(this.previewGroup);
      this.previewGroup = createBuildStructureMesh(this.buildPiece, this.buildMaterial, 'solid', this.textures, true, valid);
      this.dynamicGroup.add(this.previewGroup);
      this.previewKey = pKey;
    }
    this.previewGroup.visible = true;
    this.previewGroup.position.set(snap.wx, snap.wy, snap.wz);
    this.previewGroup.rotation.y = snap.rotY;
  }

  private tryPlaceBuild(): void {
    const snap = snapToBuildGrid(this.px, this.py, this.pz, this.pYaw, this.pPitch, this.buildPiece);
    const key = buildSlotKey(this.buildPiece, snap.gx, snap.gy, snap.gz, snap.rotY);
    const inf = this.hasInfiniteMaterials();
    if (!canPlaceBuild(this.materials, this.buildMaterial, this.buildKeys, key, this.config.buildRules === 'zero_build', inf)) {
      if (!inf && this.materials[this.buildMaterial] < BUILD_COST) {
        this.showAnnouncement(`Sem ${MATERIAL_META[this.buildMaterial].label} suficiente (custo: ${BUILD_COST})`, 1.4);
      }
      return;
    }
    this.materials = deductBuildMaterial(this.materials, this.buildMaterial, inf);
    this.buildsPlaced += 1;
    this.progressNpcContract('builds', 1);
    this.placeBuildInternal(this.buildPiece, this.buildMaterial, snap.gx, snap.gy, snap.gz, snap.rotY, 'player', true);
    this.audio.playBuildPlace(this.buildMaterial);
    this.spawnBurst(snap.wx, snap.wy + 1.2, snap.wz, 6, 0.5, 0.85, 1.0, 3.8, 0.16, 4);
    this.sendWs({
      type: 'build',
      piece: this.buildPiece,
      material: this.buildMaterial,
      gx: snap.gx,
      gy: snap.gy,
      gz: snap.gz,
      rotY: snap.rotY,
    });
    this.emitHudNow();
  }

  private placeBuildInternal(
    type: BuildPieceType,
    material: BuildMaterialType,
    gx: number,
    gy: number,
    gz: number,
    rotY: number,
    ownerId: string,
    _fromPlayer: boolean,
  ): void {
    const id = this.nextUid();
    const maxHp = MATERIAL_META[material].maxHp;
    const record: PlacedBuild = {
      id,
      type,
      material,
      gx,
      gy,
      gz,
      rotY,
      hp: maxHp,
      maxHp,
      edit: 'solid',
      ownerId,
    };
    this.placedBuilds.push(record);
    this.buildKeys.add(buildSlotKey(type, gx, gy, gz, rotY));

    const mesh = createBuildStructureMesh(type, material, 'solid', this.textures, false);
    mesh.position.set(gx * BUILD_GRID_SIZE, gy * BUILD_HEIGHT_SIZE, gz * BUILD_GRID_SIZE);
    mesh.rotation.y = rotY;
    this.dynamicGroup.add(mesh);
    this.buildMeshes.set(id, mesh);
  }

  private findLookedBuild(): PlacedBuild | null {
    const fx = -Math.sin(this.pYaw);
    const fz = -Math.cos(this.pYaw);
    const tx = this.px + fx * 3.8;
    const tz = this.pz + fz * 3.8;
    let best: PlacedBuild | null = null;
    let bestD = 3.6;
    for (const b of this.placedBuilds) {
      if (b.ownerId !== 'player') continue;
      const wx = b.gx * BUILD_GRID_SIZE;
      const wy = b.gy * BUILD_HEIGHT_SIZE;
      const wz = b.gz * BUILD_GRID_SIZE;
      const d = Math.hypot(wx - tx, wz - tz);
      if (d < bestD && Math.abs(wy - this.py) < 3.6) {
        bestD = d;
        best = b;
      }
    }
    return best;
  }

  private tryEditLookedBuild(): void {
    const b = this.findLookedBuild();
    if (!b) return;
    b.edit = cycleBuildEdit(b.type, b.edit);
    const old = this.buildMeshes.get(b.id);
    if (old) this.dynamicGroup.remove(old);
    const next = createBuildStructureMesh(b.type, b.material, b.edit, this.textures, false);
    next.position.set(b.gx * BUILD_GRID_SIZE, b.gy * BUILD_HEIGHT_SIZE, b.gz * BUILD_GRID_SIZE);
    next.rotation.y = b.rotY;
    this.dynamicGroup.add(next);
    this.buildMeshes.set(b.id, next);
    this.audio.playBuildEdit();
    this.showAnnouncement(`Estrutura editada: ${this.editLabelPt(b.edit)}`, 1.4);
    this.emitHudNow();
  }

  private editLabelPt(e: BuildEditVariant): string {
    switch (e) {
      case 'door': return 'Porta';
      case 'window': return 'Janela';
      case 'arch': return 'Arco';
      case 'half': return 'Meia altura';
      case 'corner': return 'Corte de canto';
      case 'rot90': return 'Rodar 90°';
      case 'rot180': return 'Rodar 180°';
      case 'rot270': return 'Rodar 270°';
      default: return 'Sólida';
    }
  }

  private damageBuild(b: PlacedBuild, amount: number, hx: number, hy: number, hz: number): void {
    b.hp -= amount;
    // Material-distinct impact behavior & particles (wood splinters, stone dust, metal sparks)
    const c = b.material === 'wood' ? [0.78, 0.54, 0.26] : b.material === 'stone' ? [0.64, 0.66, 0.7] : [0.95, 0.86, 0.45];
    const hitSpd = b.material === 'metal' ? 7.2 : b.material === 'wood' ? 5.2 : 3.8;
    const hitGrav = b.material === 'stone' ? 14 : b.material === 'wood' ? 9 : 11;
    this.spawnBurst(hx, hy, hz, Math.max(3, Math.round(6 * this.particleBudgetScale)), c[0], c[1], c[2], hitSpd, b.material === 'metal' ? 0.14 : 0.2, hitGrav);

    if (b.hp <= 0) {
      const turnIntoDebris = (piece: PlacedBuild, kickMult: number) => {
        const idx = this.placedBuilds.indexOf(piece);
        if (idx !== -1) this.placedBuilds.splice(idx, 1);
        this.buildKeys.delete(buildSlotKey(piece.type, piece.gx, piece.gy, piece.gz, piece.rotY));
        const m = this.buildMeshes.get(piece.id);
        const pc = piece.material === 'wood' ? [0.76, 0.52, 0.25] : piece.material === 'stone' ? [0.6, 0.64, 0.68] : [0.46, 0.66, 0.88];
        if (m) {
          this.buildMeshes.delete(piece.id);
          if (this.fallingDebris.length < 28) {
            this.fallingDebris.push({
              mesh: m,
              vx: (Math.random() - 0.5) * 4.5 * kickMult,
              vy: (1.6 + Math.random() * 2.8) * kickMult,
              vz: (Math.random() - 0.5) * 4.5 * kickMult,
              rx: (Math.random() - 0.5) * 4.2,
              ry: (Math.random() - 0.5) * 3.6,
              rz: (Math.random() - 0.5) * 4.2,
              life: 1.05 + Math.random() * 0.45,
              maxLife: 1.4,
            });
          } else {
            this.dynamicGroup.remove(m);
          }
        }
        this.spawnBurst(
          piece.gx * BUILD_GRID_SIZE,
          piece.gy * BUILD_HEIGHT_SIZE + 1.4,
          piece.gz * BUILD_GRID_SIZE,
          Math.max(5, Math.round(11 * this.particleBudgetScale)),
          pc[0], pc[1], pc[2],
          6.8,
          0.28,
        );
      };

      turnIntoDebris(b, 1.0);
      this.audio.playBuildBreak();

      // Competitive structural collapse: drop floating upper pieces whose ground anchor was severed!
      const unsupportedIds = findUnsupportedBuilds(
        this.placedBuilds,
        (x, z) => (this.activeArena ? this.activeArena.floorY : groundHeightAt(x, z)),
        1.9,
      );
      if (unsupportedIds.length > 0) {
        const dropSet = new Set(unsupportedIds);
        const toDrop = this.placedBuilds.filter((pb) => dropSet.has(pb.id));
        for (const piece of toDrop) {
          turnIntoDebris(piece, 0.72);
        }
        this.audio.playCollapse(toDrop.length);
      }
    } else {
      const m = this.buildMeshes.get(b.id);
      if (m) {
        const ratio = Math.max(0.35, b.hp / b.maxHp);
        m.scale.set(1, 0.96 + ratio * 0.04, 1);
      }
    }
  }

  // --- Interactions: Chests, Supply Drops, Loot, Revive, Reboot ---

  private getCurrentInteractable(): {
    prompt: InteractPrompt;
    kind: 'chest' | 'drop' | 'loot' | 'revive' | 'reboot' | 'vehicle_exit' | 'vehicle' | 'upgrade' | 'vault' | 'npc' | 'zipline' | 'crystal';
    id: string;
  } | null {
    if (this.activeVehicleId) {
      return {
        kind: 'vehicle_exit',
        id: this.activeVehicleId,
        prompt: { label: 'Sair do Veículo', sublabel: 'Prima E', progress: 0, holdRequired: false },
      };
    }
    if (this.dropPhase !== 'ground' || this.knocked || this.eliminated) return null;

    // 1. Knocked ally revive (hold 2.5s)
    for (const bot of this.bots) {
      if (bot.isAlly && bot.knocked && !bot.eliminated) {
        if (Math.hypot(bot.x - this.px, bot.z - this.pz) < 3.0) {
          const prog = this.holdInteractTargetId === bot.id ? Math.min(1, this.holdInteractTimer / 2.5) : 0;
          return {
            kind: 'revive',
            id: bot.id,
            prompt: { label: `Reviver ${bot.name}`, sublabel: 'Segura E (2.5s)', progress: prog, holdRequired: true },
          };
        }
      }
    }

    // 2. Reboot Van (if holding at least one ally card)
    if (this.collectedRebootCards.size > 0 && !this.activeArena) {
      for (let i = 0; i < this.island.rebootVans.length; i++) {
        const rv = this.island.rebootVans[i];
        if (Math.hypot(rv.x - this.px, rv.z - this.pz) < 4.4) {
          const id = `van_${i}`;
          const prog = this.holdInteractTargetId === id ? Math.min(1, this.holdInteractTimer / 3.0) : 0;
          return {
            kind: 'reboot',
            id,
            prompt: { label: 'Reboot de Equipa', sublabel: `Segura E (${this.collectedRebootCards.size} cartão)`, progress: prog, holdRequired: true },
          };
        }
      }
    }

    // 2b. Secret Keycard Vault
    if (this.vault && !this.vault.open && Math.hypot(this.vault.x - this.px, this.vault.z - this.pz) < 4.2) {
      const hasCard = this.inventory.some((it) => it?.kind === 'consumable' && it.consumableType === 'keycard');
      return {
        kind: 'vault',
        id: 'vault_omega',
        prompt: {
          label: hasCard ? 'Abrir Cofre Ômega' : 'Cofre Ômega Trancado',
          sublabel: hasCard ? 'Usar Cartão Ômega (Loot Mítico)' : 'Requer Cartão Ômega (de bots/contrato)',
          rarity: 'mythic',
          progress: 0,
          holdRequired: false,
        },
      };
    }

    // 2c. Weapon Upgrade Station
    for (const ub of this.upgradeBenches) {
      if (Math.hypot(ub.x - this.px, ub.z - this.pz) < 3.2 && Math.abs(ub.y - this.py) < 2.4) {
        const held = this.activeSlot >= 0 ? this.inventory[this.activeSlot] : null;
        if (held?.kind === 'weapon') {
          const info = getNextUpgradeRarity(held.rarity);
          return {
            kind: 'upgrade',
            id: ub.id,
            prompt: info
              ? { label: `Melhorar para ${RARITY_META[info.next].label}`, sublabel: `Custo: ${info.cost} mats (+acessório)`, rarity: info.next, progress: 0, holdRequired: false }
              : { label: 'Bancada de Melhoria', sublabel: 'Arma já no nível máximo!', rarity: held.rarity, progress: 0, holdRequired: false },
          };
        }
        return {
          kind: 'upgrade',
          id: ub.id,
          prompt: { label: 'Bancada de Melhoria', sublabel: 'Seleciona uma arma para melhorar', progress: 0, holdRequired: false },
        };
      }
    }

    // 2d. Battle Royale Contract NPC
    for (const npc of this.npcs) {
      if (Math.hypot(npc.x - this.px, npc.z - this.pz) < 3.4) {
        return {
          kind: 'npc',
          id: npc.id,
          prompt: {
            label: `${npc.name} (${npc.role})`,
            sublabel: npc.talked ? 'Contrato aceite' : `${npc.contract.title} · Recompensa: ${npc.contract.rewardLabel}`,
            rarity: 'epic',
            progress: 0,
            holdRequired: false,
          },
        };
      }
    }

    // 2e. Underwater Crystal Cache
    if (this.underwaterCache && !this.underwaterCache.opened && Math.hypot(this.underwaterCache.x - this.px, this.underwaterCache.z - this.pz) < 3.4) {
      return {
        kind: 'crystal',
        id: 'uw_crystal',
        prompt: { label: 'Recolher Cristal Subaquático', sublabel: 'Arma Exótica + 50 Escudo', rarity: 'exotic', progress: 0, holdRequired: false },
      };
    }

    // 2f. Zipline endpoint
    for (let i = 0; i < this.ziplines.length; i++) {
      const z = this.ziplines[i];
      if (Math.hypot(z.ax - this.px, z.az - this.pz) < 3.2) {
        return { kind: 'zipline', id: `zip_${i}_a`, prompt: { label: 'Usar Tirolesa (Zipline)', sublabel: 'Rotação rápida aérea', progress: 0, holdRequired: false } };
      }
      if (Math.hypot(z.bx - this.px, z.bz - this.pz) < 3.2) {
        return { kind: 'zipline', id: `zip_${i}_b`, prompt: { label: 'Usar Tirolesa (Zipline)', sublabel: 'Rotação rápida aérea', progress: 0, holdRequired: false } };
      }
    }

    // 2g. Rideable Battle Royale Vehicle
    for (const v of this.vehicles) {
      if (Math.hypot(v.x - this.px, v.z - this.pz) < 3.8 && Math.abs(v.y - this.py) < 3.0) {
        return {
          kind: 'vehicle',
          id: v.id,
          prompt: { label: `Entrar: ${v.label}`, sublabel: v.kind === 'heli' ? 'WASD voar · ESPAÇO subir' : 'WASD conduzir · SHIFT turbo', progress: 0, holdRequired: false },
        };
      }
    }

    // 3. Supply Drop
    for (const sd of this.supplyDrops) {
      if (!sd.opened && sd.landed && Math.hypot(sd.x - this.px, sd.z - this.pz) < 3.2) {
        return {
          kind: 'drop',
          id: sd.id,
          prompt: { label: 'Abrir Supply Drop', sublabel: 'Loot Épico / Lendário / Mítico', rarity: 'legendary', progress: 0, holdRequired: false },
        };
      }
    }

    // 4. Chest
    for (const c of this.chests) {
      if (!c.opened && Math.hypot(c.x - this.px, c.z - this.pz) < 2.8 && Math.abs(c.y - this.py) < 2.2) {
        return {
          kind: 'chest',
          id: c.id,
          prompt: { label: c.highTier ? 'Abrir Baú Especial' : 'Abrir Baú', sublabel: 'Armas, escudo, gadgets e mats', rarity: c.highTier ? 'epic' : 'rare', progress: 0, holdRequired: false },
        };
      }
    }

    // 5. Nearest Item / Reboot card loot
    let bestLoot: WorldLoot | null = null;
    let bestD = 2.9;
    for (const l of this.loots) {
      if (l.kind !== 'item' && l.kind !== 'reboot_card') continue;
      const d = Math.hypot(l.x - this.px, l.z - this.pz);
      if (d < bestD && Math.abs(l.y - this.py) < 2.2) {
        bestD = d;
        bestLoot = l;
      }
    }
    if (bestLoot) {
      if (bestLoot.kind === 'reboot_card') {
        return {
          kind: 'loot',
          id: bestLoot.id,
          prompt: { label: `Cartão de ${bestLoot.allyName}`, sublabel: 'Levar a uma Carrinha de Reboot', rarity: 'rare', progress: 0, holdRequired: false },
        };
      }
      if (bestLoot.item) {
        if (bestLoot.item.kind === 'weapon') {
          const def = WEAPON_BY_ID[bestLoot.item.weaponId];
          return {
            kind: 'loot',
            id: bestLoot.id,
            prompt: {
              label: def ? def.name : 'Arma',
              sublabel: `${RARITY_META[bestLoot.item.rarity].label} · ${def?.role ?? ''}`,
              rarity: bestLoot.item.rarity,
              progress: 0,
              holdRequired: false,
            },
          };
        } else {
          const cDef = CONSUMABLES[bestLoot.item.consumableType];
          return {
            kind: 'loot',
            id: bestLoot.id,
            prompt: {
              label: `${cDef.name} x${bestLoot.item.count}`,
              sublabel: cDef.role,
              rarity: bestLoot.item.rarity,
              progress: 0,
              holdRequired: false,
            },
          };
        }
      }
    }

    return null;
  }

  private tryInstantInteract(): void {
    const inter = this.getCurrentInteractable();
    if (!inter || inter.prompt.holdRequired) return;

    if (inter.kind === 'vehicle_exit') {
      const v = this.vehicles.find((x) => x.id === this.activeVehicleId);
      this.activeVehicleId = null;
      this.playerRig.root.visible = true;
      if (v) {
        this.px = v.x + Math.cos(v.yaw) * 2.6;
        this.pz = v.z - Math.sin(v.yaw) * 2.6;
        this.py = v.y + 0.5;
        if (v.kind === 'heli' && v.y - groundHeightAt(v.x, v.z) > 10) {
          this.dropPhase = 'glider';
          this.playerRig.setGliderVisible(true);
        }
      }
      this.audio.playUiClick();
      this.emitHudNow();
      return;
    }

    if (inter.kind === 'vehicle') {
      this.activeVehicleId = inter.id;
      this.buildMode = false;
      this.isReloading = false;
      this.usingConsumable = null;
      this.audio.playUiClick();
      this.emitHudNow();
      return;
    }

    if (inter.kind === 'zipline') {
      const parts = inter.id.split('_');
      const zi = Number(parts[1]);
      const fromA = parts[2] === 'a';
      const z = this.ziplines[zi];
      if (z) {
        this.activeZipline = fromA
          ? { ax: z.ax, ay: z.ay, az: z.az, bx: z.bx, by: z.by, bz: z.bz, t: 0 }
          : { ax: z.bx, ay: z.by, az: z.bz, bx: z.ax, by: z.ay, bz: z.az, t: 0 };
        this.audio.playLaunchPad();
      }
      return;
    }

    if (inter.kind === 'upgrade') {
      if (this.activeSlot < 0) return;
      const cur = this.inventory[this.activeSlot];
      const res = upgradeWeaponItem(cur, this.materials);
      if (res.upgraded && res.nextItem && res.nextRarity) {
        this.inventory[this.activeSlot] = res.nextItem;
        if (!this.hasInfiniteMaterials()) this.materials = res.nextMaterials;
        this.syncPlayerWeaponMesh();
        this.audio.playUpgrade();
        this.spawnBurst(this.px, this.py + 1.4, this.pz, 14, 0.7, 0.4, 1, 5, 0.2, 4);
        this.showAnnouncement(`Arma melhorada para ${RARITY_META[res.nextRarity].label} (+acessório)!`, 2.6);
      } else {
        this.showAnnouncement('Materiais insuficientes ou arma já no máximo!', 1.8);
      }
      this.emitHudNow();
      return;
    }

    if (inter.kind === 'vault') {
      const idx = this.inventory.findIndex((it) => it?.kind === 'consumable' && it.consumableType === 'keycard');
      if (idx !== -1) {
        this.inventory[idx] = null;
        this.openSecretVault();
      } else {
        this.showAnnouncement('Elimina bots ou completa o contrato da Exploradora Vega para obter o Cartão Ômega!', 2.8);
      }
      this.emitHudNow();
      return;
    }

    if (inter.kind === 'crystal' && this.underwaterCache && !this.underwaterCache.opened) {
      this.underwaterCache.opened = true;
      this.underwaterCache.mesh.visible = false;
      this.shield = Math.min(this.maxShield, this.shield + 50);
      this.audio.playChestOpen();
      this.spawnItemLoot(this.px + 1.0, Math.max(WATER_LEVEL + 0.1, this.py), this.pz, {
        kind: 'weapon', uid: this.nextUid(), weaponId: 'glaciar_seasonal', rarity: 'exotic', mag: 16,
      });
      this.showAnnouncement('Cristal Subaquático recolhido! Lança-Geada Sazonal + 50 Escudo!', 3.2);
      this.emitHudNow();
      return;
    }

    if (inter.kind === 'npc') {
      const npc = this.npcs.find((n) => n.id === inter.id);
      if (npc && !npc.talked) {
        npc.talked = true;
        this.npcContract = { ...npc.contract };
        this.audio.playPickup();
        this.showAnnouncement(`Contrato aceite: ${npc.contract.title}`, 3.0);
      }
      this.emitHudNow();
      return;
    }

    if (inter.kind === 'chest') {
      const c = this.chests.find((x) => x.id === inter.id);
      if (!c || c.opened) return;
      c.opened = true;
      c.glow.visible = false;
      this.chestsOpened += 1;
      this.progressNpcContract('chests', 1);
      this.audio.playChestOpen();
      this.spawnBurst(c.x, c.y + 0.8, c.z, 16, 1.0, 0.86, 0.25, 5.5, 0.18, 6);

      const pool = c.highTier ? WEAPONS : WEAPONS.filter((w) => !w.fixedRarity);
      const w = pool[Math.floor(Math.random() * pool.length)] ?? WEAPONS[0];
      const rarity = w.fixedRarity ?? rollWeightedRarity(c.highTier ? 'rare' : 'uncommon', Math.random, c.highTier);
      this.spawnItemLoot(c.x + 0.9, c.y, c.z + 0.6, {
        kind: 'weapon', uid: this.nextUid(), weaponId: w.id, rarity, mag: w.magSize,
        attachments: c.highTier ? { optic: 'holo', grip: 'vertical' } : undefined,
      });
      this.spawnAmmoLoot(c.x - 0.8, c.y, c.z + 0.7, w.ammoType, w.magSize * 1.5);
      const roll = Math.random();
      const ct: ConsumableType = roll < 0.2 ? 'recon_drone' : roll < 0.4 ? 'surge_flask' : roll < 0.65 ? 'shield_big' : roll < 0.85 ? 'shield_mini' : 'medkit';
      this.spawnItemLoot(c.x, c.y, c.z - 0.9, {
        kind: 'consumable', uid: this.nextUid(), consumableType: ct, rarity: CONSUMABLES[ct].rarity,
        count: ct === 'shield_mini' ? 2 : 1, maxStack: CONSUMABLES[ct].maxStack,
      });
      this.materials.wood = Math.min(999, this.materials.wood + 35);
      this.materials.stone = Math.min(999, this.materials.stone + 20);
      this.sendWs({ type: 'loot_opened', id: c.id });
    } else if (inter.kind === 'drop') {
      const sd = this.supplyDrops.find((x) => x.id === inter.id);
      if (!sd || sd.opened) return;
      sd.opened = true;
      sd.beacon.visible = false;
      this.dynamicGroup.remove(sd.group);
      this.chestsOpened += 1;
      this.progressNpcContract('chests', 1);
      this.audio.playChestOpen();
      this.spawnBurst(sd.x, sd.y + 1.2, sd.z, 22, 0.25, 0.85, 1.0, 7.2, 0.26, 6);

      const elitePool = ['solaris_mythic', 'aether_plasma', 'cometa_launcher', 'granada_pulso', 'esquadro_sniper', 'exotic_impulse'];
      const wId = elitePool[Math.floor(Math.random() * elitePool.length)];
      const w = WEAPON_BY_ID[wId] ?? WEAPONS[0];
      const rarity: Rarity = w.fixedRarity ?? (Math.random() < 0.65 ? 'legendary' : 'epic');
      this.spawnItemLoot(sd.x + 0.8, sd.y, sd.z, {
        kind: 'weapon', uid: this.nextUid(), weaponId: w.id, rarity, mag: w.magSize,
        attachments: { optic: 'acog', mag: 'extended', grip: 'vertical' },
      });
      this.spawnAmmoLoot(sd.x - 0.8, sd.y, sd.z, w.ammoType, Math.max(6, w.magSize * 2));
      this.spawnItemLoot(sd.x, sd.y, sd.z + 0.9, {
        kind: 'consumable', uid: this.nextUid(), consumableType: 'surge_flask', rarity: 'epic', count: 2, maxStack: 2,
      });
      this.materials.metal = Math.min(999, this.materials.metal + 80);
      this.showAnnouncement(`Supply Drop aberto — ${w.name} (${RARITY_META[rarity].label})!`);
    } else if (inter.kind === 'loot') {
      const idx = this.loots.findIndex((x) => x.id === inter.id);
      if (idx === -1) return;
      const l = this.loots[idx];
      if (l.kind === 'reboot_card' && l.allyId) {
        this.collectedRebootCards.add(l.allyId);
        this.dynamicGroup.remove(l.mesh);
        this.loots.splice(idx, 1);
        this.audio.playPickup();
        this.showAnnouncement(`Cartão de ${l.allyName} recolhido! Vai a uma Carrinha de Reboot.`, 3.0);
      } else if (l.kind === 'item' && l.item) {
        const res = pickupItemToInventory(this.inventory, this.activeSlot, l.item);
        this.inventory = res.nextInventory;
        this.activeSlot = res.nextActiveSlot;
        this.dynamicGroup.remove(l.mesh);
        this.loots.splice(idx, 1);
        if (res.dropped) {
          this.spawnItemLoot(l.x + 0.35, l.y, l.z + 0.35, res.dropped);
        }
        this.syncPlayerWeaponMesh();
        this.audio.playPickup();
      }
    }
    this.emitHudNow();
  }

  private updateHoldInteract(dt: number): void {
    if (!this.keysHeld.has(this.settings.keybinds.interact)) {
      this.holdInteractTimer = 0;
      this.holdInteractTargetId = null;
      return;
    }
    const inter = this.getCurrentInteractable();
    if (!inter || !inter.prompt.holdRequired) {
      this.holdInteractTimer = 0;
      this.holdInteractTargetId = null;
      return;
    }
    if (this.holdInteractTargetId !== inter.id) {
      this.holdInteractTargetId = inter.id;
      this.holdInteractTimer = 0;
    }
    this.holdInteractTimer += dt;
    if (inter.kind === 'revive' && this.holdInteractTimer >= 2.5) {
      const ally = this.bots.find((b) => b.id === inter.id);
      if (ally && ally.knocked) {
        ally.knocked = false;
        ally.hp = 45;
        ally.shield = 20;
        this.audio.playHealComplete();
        this.showAnnouncement(`Reviveste ${ally.name}!`, 2.4);
      }
      this.holdInteractTimer = 0;
      this.holdInteractTargetId = null;
    } else if (inter.kind === 'reboot' && this.holdInteractTimer >= 3.0) {
      for (const allyId of this.collectedRebootCards) {
        const ally = this.bots.find((b) => b.id === allyId);
        if (ally) {
          ally.eliminated = false;
          ally.knocked = false;
          ally.hasRebootCard = false;
          ally.hp = 100;
          ally.shield = 25;
          ally.x = this.px + (Math.random() - 0.5) * 4;
          ally.z = this.pz + (Math.random() - 0.5) * 4;
          ally.y = this.py + 3;
          ally.rig.root.visible = true;
          ally.rig.bodyGroup.rotation.set(0, 0, 0);
        }
      }
      this.collectedRebootCards.clear();
      this.audio.playChestOpen();
      this.showAnnouncement('Equipa reanimada na Carrinha de Reboot!', 3.2);
      this.holdInteractTimer = 0;
      this.holdInteractTargetId = null;
    }
  }

  private spawnSupplyDrop(cx: number, cz: number, radius: number): void {
    const a = Math.random() * Math.PI * 2;
    const r = Math.random() * radius;
    const x = cx + Math.cos(a) * r;
    const z = cz + Math.sin(a) * r;
    const gy = Math.max(WATER_LEVEL + 0.1, groundHeightAt(x, z));
    const { group, chute, beacon } = createSupplyDropMesh();
    group.position.set(x, gy + 54, z);
    this.dynamicGroup.add(group);
    this.supplyDrops.push({
      id: this.nextUid(),
      x, y: gy + 54, z,
      groundY: gy,
      landed: false,
      opened: false,
      group, chute, beacon,
    });
    this.showAnnouncement(`Supply Drop a cair perto de ${getNearestPoiName(x, z)}!`, 3.4);
  }

  private updateSupplyDrops(dt: number): void {
    for (const sd of this.supplyDrops) {
      if (sd.opened || sd.landed) continue;
      sd.y -= 5.8 * dt;
      if (sd.y <= sd.groundY) {
        sd.y = sd.groundY;
        sd.landed = true;
        sd.chute.visible = false;
        this.spawnBurst(sd.x, sd.y + 0.3, sd.z, 10, 0.85, 0.85, 0.9, 4.5, 0.25);
      }
      sd.group.position.y = sd.y;
    }
  }

  // --- AI Bots (3 Distinct Archetypes + Attack Token Pool + Sniper Telegraph) ---

  private updateBots(dt: number, storm: HudSnapshot['storm']): void {
    let playerAttackTokens = 3; // Fair crowd limit: max 3 bots engage player simultaneously

    for (const bot of this.bots) {
      if (bot.eliminated) {
        if (bot.koTimer > 0) {
          bot.koTimer -= dt;
          bot.rig.bodyGroup.rotation.x = THREE.MathUtils.lerp(0, Math.PI * 0.48, 1 - bot.koTimer / 0.42);
          bot.rig.bodyGroup.position.y = -0.25 * (1 - bot.koTimer / 0.42);
          if (bot.koTimer <= 0) {
            bot.rig.root.visible = false;
          }
        }
        continue;
      }

      if (bot.hitFlash > 0) {
        bot.hitFlash -= dt;
        if (bot.hitFlash <= 0) {
          for (const m of bot.rig.hitFlashMats) {
            m.emissive.setHex(0x000000);
            m.emissiveIntensity = 0;
          }
        }
      }
      if (bot.buildCooldown > 0) bot.buildCooldown -= dt;

      // Gliding descent at start of match
      if (bot.dropPhase === 'glider') {
        bot.y -= 9.5 * dt;
        const gy = Math.max(WATER_LEVEL, groundHeightAt(bot.x, bot.z));
        if (bot.y <= gy) {
          bot.y = gy;
          bot.dropPhase = 'ground';
          bot.rig.setGliderVisible(false);
        }
        bot.rig.root.position.set(bot.x, bot.y, bot.z);
        continue;
      }

      // Storm damage on bots (only when storm is active)
      if (this.stormMesh.visible && Math.hypot(bot.x - storm.currentX, bot.z - storm.currentZ) > storm.currentRadius) {
        bot.hp -= storm.dps * dt;
        if (bot.hp <= 0) {
          this.damageBot(bot, 999, false, 'storm', 'Tempestade', 'Zona Segura', false, false);
          continue;
        }
      }

      // Knocked ally bleed-out
      if (bot.knocked) {
        bot.bleedTimer -= dt;
        bot.rig.bodyGroup.rotation.x = -1.05;
        bot.rig.bodyGroup.position.y = 0.35;
        if (bot.bleedTimer <= 0) {
          this.damageBot(bot, 999, false, 'bleed', 'Tempestade', 'Eliminação', false, false);
        }
        continue;
      }

      // Ally auto-revive player if player is knocked
      if (bot.isAlly && this.knocked && !this.eliminated) {
        const dPlayer = Math.hypot(this.px - bot.x, this.pz - bot.z);
        if (dPlayer > 2.4) {
          this.moveBotToward(bot, this.px, this.pz, 7.2, dt);
        } else {
          this.knocked = false;
          this.hp = 45;
          this.showAnnouncement(`${bot.name} reviveu-te!`, 2.6);
        }
        continue;
      }

      // Pick nearest valid enemy target
      let targetX = 0, targetY = 0, targetZ = 0, targetDist = Infinity;
      let targetingPlayer = false;
      let targetBot: BotActor | null = null;

      if (!bot.isAlly && !this.eliminated && this.dropPhase === 'ground') {
        const dp = Math.hypot(this.px - bot.x, this.pz - bot.z);
        const engageRange = bot.archetype === 'sniper' ? 92 : bot.archetype === 'aggressor' ? 62 : 54;
        if (dp < engageRange && playerAttackTokens > 0) {
          targetDist = dp;
          targetX = this.px;
          targetY = this.py + 1.05;
          targetZ = this.pz;
          targetingPlayer = true;
        }
      }

      for (const other of this.bots) {
        if (other === bot || other.eliminated) continue;
        if (bot.isAlly && other.isAlly) continue;
        if (!bot.isAlly && !other.isAlly && Math.random() > 0.995) {
          // Allow organic bot-vs-bot fights across island
        }
        const d = Math.hypot(other.x - bot.x, other.z - bot.z);
        const botRange = bot.isAlly ? 64 : 58;
        if (d < botRange && d < targetDist) {
          targetDist = d;
          targetX = other.x;
          targetY = other.y + 1.05;
          targetZ = other.z;
          targetingPlayer = false;
          targetBot = other;
        }
      }

      if (targetingPlayer) playerAttackTokens--;

      const distToSafe = Math.hypot(bot.x - storm.nextX, bot.z - storm.nextZ);
      const outsideNext = distToSafe > Math.max(8, storm.currentRadius * 0.85);

      if (bot.rig.laserLine) bot.rig.laserLine.visible = false;

      if (outsideNext && targetDist > 26) {
        this.moveBotToward(bot, storm.nextX, storm.nextZ, 6.8, dt);
      } else if (targetDist < Infinity) {
        // Distinct movement policies per archetype!
        const toAngle = Math.atan2(bot.x - targetX, bot.z - targetZ);
        bot.yaw = toAngle;
        bot.strafeTimer -= dt;
        if (bot.strafeTimer <= 0) {
          bot.strafeDir *= -1;
          bot.strafeTimer = 1.2 + Math.random() * 1.6;
        }

        const sx = Math.cos(toAngle) * bot.strafeDir;
        const sz = -Math.sin(toAngle) * bot.strafeDir;
        const fx = -Math.sin(toAngle);
        const fz = -Math.cos(toAngle);

        if (bot.archetype === 'aggressor') {
          // Chaser / Flanker: rushes in & weaves laterally
          const push = targetDist > 12 ? 1.0 : targetDist < 6 ? -0.4 : 0.1;
          this.stepBotVelocity(bot, (fx * push + sx * 0.7) * 6.8, (fz * push + sz * 0.7) * 6.8, dt);
        } else if (bot.archetype === 'sniper') {
          // Kiter / Ranged: backs away if too close, holds steady while telegraphing
          const push = targetDist < 28 ? -0.75 : targetDist > 68 ? 0.5 : 0;
          const speed = bot.telegraphTimer > 0 ? 1.2 : 4.8;
          this.stepBotVelocity(bot, (fx * push + sx * 0.45) * speed, (fz * push + sz * 0.45) * speed, dt);
        } else {
          // Survivor: cautious strafing around medium range
          const push = targetDist > 32 ? 0.5 : targetDist < 16 ? -0.5 : 0;
          this.stepBotVelocity(bot, (fx * push + sx * 0.6) * 5.2, (fz * push + sz * 0.6) * 5.2, dt);
        }

        // Firing & Sniper telegraph
        bot.fireCooldown -= dt;
        if (bot.archetype === 'sniper' && bot.weaponId === 'esquadro_sniper' && targetingPlayer) {
          if (bot.telegraphTimer > 0) {
            bot.telegraphTimer -= dt;
            if (bot.rig.laserLine) {
              bot.rig.laserLine.visible = true;
              const lp = bot.rig.laserLine.geometry.attributes.position as THREE.BufferAttribute;
              lp.setXYZ(0, 0, 1.42, 0);
              lp.setXYZ(1, 0, 1.42 + (bot.telegraphTargetY - (bot.y + 1.42)), -Math.min(90, targetDist));
              lp.needsUpdate = true;
            }
            if (bot.telegraphTimer <= 0) {
              this.fireBotWeapon(bot, bot.telegraphTargetX, bot.telegraphTargetY, bot.telegraphTargetZ, 0.032);
              bot.fireCooldown = 2.6 + Math.random() * 1.1;
            }
          } else if (bot.fireCooldown <= 0) {
            bot.telegraphTimer = 0.55; // Visible & audible 0.55s telegraph!
            bot.telegraphTargetX = targetX;
            bot.telegraphTargetY = targetY;
            bot.telegraphTargetZ = targetZ;
            this.audio.playSniperTelegraph();
          }
        } else if (bot.fireCooldown <= 0) {
          // Slightly tighter accuracy against other bots so match progresses naturally
          const spread = targetingPlayer ? 0.095 : 0.045;
          this.fireBotWeapon(bot, targetX, targetY, targetZ, spread);
          const wDef = WEAPON_BY_ID[bot.weaponId];
          bot.fireCooldown = (wDef ? 1.55 / wDef.fireRate : 0.7) + (targetingPlayer ? 0.35 : 0.2) + Math.random() * 0.35;
          if (targetBot && !targetingPlayer && Math.random() < 0.14 && Math.hypot(bot.x - this.px, bot.z - this.pz) > 75) {
            // Fast distant skirmish hit resolution
            this.damageBot(targetBot, 22, false, bot.id, bot.name, wDef?.name ?? 'Arma', false, bot.isAlly);
          }
        }
      } else if (bot.isAlly && !this.eliminated && this.dropPhase === 'ground') {
        // Follow player in formation
        const dP = Math.hypot(this.px - bot.x, this.pz - bot.z);
        if (dP > 9) {
          this.moveBotToward(bot, this.px + 3, this.pz + 3, 7.2, dt);
        } else {
          this.stepBotVelocity(bot, 0, 0, dt);
        }
      } else {
        // Wander toward safe zone / POIs
        if (Math.hypot(bot.wanderX - bot.x, bot.wanderZ - bot.z) < 5) {
          const a = Math.random() * Math.PI * 2;
          const r = Math.random() * Math.max(12, storm.nextRadius * 0.85);
          bot.wanderX = storm.nextX + Math.cos(a) * r;
          bot.wanderZ = storm.nextZ + Math.sin(a) * r;
        }
        this.moveBotToward(bot, bot.wanderX, bot.wanderZ, 5.2, dt);
      }
    }
  }

  private moveBotToward(bot: BotActor, tx: number, tz: number, speed: number, dt: number): void {
    const dx = tx - bot.x;
    const dz = tz - bot.z;
    const len = Math.hypot(dx, dz) || 1;
    bot.yaw = Math.atan2(-dx, -dz);
    this.stepBotVelocity(bot, (dx / len) * speed, (dz / len) * speed, dt);
  }

  private stepBotVelocity(bot: BotActor, vx: number, vz: number, dt: number): void {
    const res = this.resolveHorizontalCollision(bot.x + vx * dt, bot.z + vz * dt, bot.y, 0.45);
    bot.x = THREE.MathUtils.clamp(res.x, -ISLAND_RADIUS + 5, ISLAND_RADIUS - 5);
    bot.z = THREE.MathUtils.clamp(res.z, -ISLAND_RADIUS + 5, ISLAND_RADIUS - 5);
    const gy = Math.max(WATER_LEVEL - 0.5, this.getSupportHeight(bot.x, bot.z, bot.y + 0.4));
    bot.y = THREE.MathUtils.damp(bot.y, gy, 14, dt);

    const spd = Math.hypot(vx, vz);
    bot.gaitDist += spd * dt * 2.1;
    const sw = spd > 0.4 ? Math.sin(bot.gaitDist) * 0.68 : 0;
    bot.rig.root.position.set(bot.x, bot.y, bot.z);
    bot.rig.root.rotation.y = bot.yaw;
    bot.rig.bodyGroup.rotation.x = spd > 4.2 ? -0.1 : 0;
    bot.rig.bodyGroup.position.y = Math.abs(sw) * 0.065;
    bot.rig.leftLeg.rotation.x = sw;
    bot.rig.rightLeg.rotation.x = -sw;
    bot.rig.leftShin.rotation.x = -Math.max(0, -sw) * 0.78 - 0.04;
    bot.rig.rightShin.rotation.x = -Math.max(0, sw) * 0.78 - 0.04;
    bot.rig.rightArm.rotation.x = Math.PI * 0.38;
    bot.rig.rightForearm.rotation.x = 0.24;
    bot.rig.leftArm.rotation.x = Math.PI * 0.32;
    bot.rig.leftForearm.rotation.x = 0.42;
    bot.rig.scarfPivot.rotation.x = 0.1 + Math.min(0.55, spd * 0.07) + Math.sin(this.worldTime * 4 + bot.gaitDist) * 0.08;
    if (Math.hypot(bot.x - this.px, bot.z - this.pz) < 38) {
      bot.rig.updateFace(dt, this.worldTime, spd > 4 ? 'focused' : 'neutral');
    }
  }

  private fireBotWeapon(bot: BotActor, tx: number, ty: number, tz: number, spread: number): void {
    const wDef = WEAPON_BY_ID[bot.weaponId] ?? WEAPONS[0];
    const ox = bot.x - Math.sin(bot.yaw) * 0.6;
    const oy = bot.y + 1.38;
    const oz = bot.z - Math.cos(bot.yaw) * 0.6;
    const dx = tx - ox;
    const dy = ty - oy;
    const dz = tz - oz;
    const len = Math.hypot(dx, dy, dz) || 1;
    const sx = dx / len + (Math.random() - 0.5) * spread * 2;
    const sy = dy / len + (Math.random() - 0.5) * spread * 1.4;
    const sz = dz / len + (Math.random() - 0.5) * spread * 2;
    const sl = Math.hypot(sx, sy, sz) || 1;

    const { pan, atten } = computeStereoPanAndAtten(this.px, this.pz, this.pYaw, bot.x, bot.z, 105);
    if (atten > 0.04) {
      this.audio.playShot(wDef.category, atten * 0.62, pan);
    }
    this.fireHitscanShot(
      ox, oy, oz, sx / sl, sy / sl, sz / sl,
      wDef.range, wDef.id, bot.rarity, wDef.structureDamage * 0.5,
      bot.id, bot.name, false, bot.isAlly,
    );
  }

  // --- Collision & Support Height (Terrain + Buildings + Player Structures!) ---

  private getSupportHeight(x: number, z: number, currentY: number): number {
    let best = this.activeArena ? this.activeArena.floorY : groundHeightAt(x, z);

    // Static floors/roofs (arena or island)
    const colliders = this.activeArena ? this.activeArena.colliders : this.island.colliders;
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      if (!c.isRoofOrFloor) continue;
      if (x >= c.minX - 0.25 && x <= c.maxX + 0.25 && z >= c.minZ - 0.25 && z <= c.maxZ + 0.25) {
        if (c.maxY <= currentY + 1.05 && c.maxY > best) {
          best = c.maxY;
        }
      }
    }

    // Placed player/bot building floors, ramps & roofs
    const half = BUILD_GRID_SIZE * 0.52;
    for (let i = 0; i < this.placedBuilds.length; i++) {
      const b = this.placedBuilds[i];
      if (b.type === 'wall') continue;
      const wx = b.gx * BUILD_GRID_SIZE;
      const wy = b.gy * BUILD_HEIGHT_SIZE;
      const wz = b.gz * BUILD_GRID_SIZE;
      if (Math.abs(x - wx) > half || Math.abs(z - wz) > half) continue;

      if (b.type === 'floor') {
        const top = wy + 0.24;
        if (top <= currentY + 1.1 && top > best) best = top;
      } else if (b.type === 'ramp') {
        let rot = b.rotY;
        if (b.edit === 'rot90') rot += Math.PI / 2;
        else if (b.edit === 'rot180') rot += Math.PI;
        else if (b.edit === 'rot270') rot += Math.PI * 1.5;
        const lx = x - wx;
        const lz = z - wz;
        const localZ = -lx * Math.sin(rot) + lz * Math.cos(rot);
        const t = THREE.MathUtils.clamp((BUILD_GRID_SIZE * 0.5 - localZ) / BUILD_GRID_SIZE, 0, 1);
        const top = wy + t * BUILD_HEIGHT_SIZE + 0.16;
        if (top <= currentY + 1.65 && top > best) best = top;
      } else if (b.type === 'roof') {
        const coneH = b.edit === 'half' ? BUILD_HEIGHT_SIZE * 0.45 : BUILD_HEIGHT_SIZE * 0.72;
        const dNorm = Math.min(1, Math.max(Math.abs(x - wx), Math.abs(z - wz)) / (BUILD_GRID_SIZE * 0.5));
        const top = wy + (1 - dNorm) * coneH;
        if (top <= currentY + 1.2 && top > best) best = top;
      }
    }

    return best;
  }

  private resolveHorizontalCollision(x: number, z: number, y: number, radius: number): { x: number; z: number } {
    let rx = x;
    let rz = z;
    const footY = y + 0.35;
    const headY = y + 1.7;

    const pushBox = (c: StaticBoxCollider) => {
      if (headY <= c.minY || footY >= c.maxY) return;
      const closestX = Math.max(c.minX, Math.min(rx, c.maxX));
      const closestZ = Math.max(c.minZ, Math.min(rz, c.maxZ));
      const dx = rx - closestX;
      const dz = rz - closestZ;
      const distSq = dx * dx + dz * dz;
      if (distSq < radius * radius) {
        if (distSq > 0.00001) {
          const dist = Math.sqrt(distSq);
          const overlap = radius - dist;
          rx += (dx / dist) * overlap;
          rz += (dz / dist) * overlap;
        } else {
          const penL = Math.abs(rx - c.minX);
          const penR = Math.abs(c.maxX - rx);
          const penT = Math.abs(rz - c.minZ);
          const penB = Math.abs(c.maxZ - rz);
          const m = Math.min(penL, penR, penT, penB);
          if (m === penL) rx = c.minX - radius;
          else if (m === penR) rx = c.maxX + radius;
          else if (m === penT) rz = c.minZ - radius;
          else rz = c.maxZ + radius;
        }
      }
    };

    const colliders = this.activeArena ? this.activeArena.colliders : this.island.colliders;
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      if (c.isRoofOrFloor) continue;
      pushBox(c);
    }

    // Solid player-placed walls
    for (let i = 0; i < this.placedBuilds.length; i++) {
      const b = this.placedBuilds[i];
      if (b.type !== 'wall') continue;
      const wy = b.gy * BUILD_HEIGHT_SIZE;
      const wallH = b.edit === 'half' ? BUILD_HEIGHT_SIZE * 0.48 : BUILD_HEIGHT_SIZE;
      if (headY <= wy || footY >= wy + wallH) continue;
      const wx = b.gx * BUILD_GRID_SIZE;
      const wz = b.gz * BUILD_GRID_SIZE;
      const cardinal = ((Math.round(b.rotY / (Math.PI / 2)) % 4) + 4) % 4;
      const isZAligned = cardinal === 1 || cardinal === 3;
      // Allow walking through edited doorways & arches!
      if ((b.edit === 'door' || b.edit === 'arch') && footY < wy + 2.1) {
        const along = isZAligned ? Math.abs(rz - wz) : Math.abs(rx - wx);
        if (along < (b.edit === 'arch' ? 1.15 : 0.68)) continue;
      }
      const hw = isZAligned ? 0.16 : BUILD_GRID_SIZE / 2;
      const hd = isZAligned ? BUILD_GRID_SIZE / 2 : 0.16;
      pushBox({ minX: wx - hw, maxX: wx + hw, minY: wy, maxY: wy + wallH, minZ: wz - hd, maxZ: wz + hd });
    }

    return { x: rx, z: rz };
  }

  // --- Camera Rig with Exponential Damping, Wall Pull-In, FOV Kick & Trauma Shake ---

  private getSpectateTarget(): BotActor | null {
    const alive = this.bots.filter((b) => !b.eliminated);
    if (alive.length === 0) return null;
    return alive[this.spectateIndex % alive.length];
  }

  private computeCameraGoal(outPos: THREE.Vector3, outLook: THREE.Vector3): void {
    // Victory Royale 360° celebratory orbit camera
    if (this.endBeatTimer > 0 && this.pendingSummary?.victory) {
      const orbitAng = this.pYaw + Math.PI + (2.05 - this.endBeatTimer) * 2.15;
      outPos.set(this.px + Math.sin(orbitAng) * 4.4, this.py + 2.15, this.pz + Math.cos(orbitAng) * 4.4);
      outLook.set(this.px, this.py + 1.35, this.pz);
      return;
    }

    // Skippable cinematic match intro flyover
    if (this.introTimer > 0) {
      const k = this.introTimer / this.introDuration;
      const ease = k * k * (3 - 2 * k);
      const ang = this.pYaw + ease * 1.35;
      const dist = this.dropPhase === 'carrier' ? 24 + ease * 36 : 5 + ease * 18;
      const lift = this.dropPhase === 'carrier' ? 12 + ease * 18 : 2.6 + ease * 12;
      outPos.set(this.px + Math.sin(ang) * dist, this.py + lift, this.pz + Math.cos(ang) * dist);
      outLook.set(this.px, this.py + 1.8, this.pz);
      return;
    }

    if (this.killCamTimer > 0) {
      const ka = this.worldTime * 1.1;
      outPos.set(this.killCamPos.x + Math.cos(ka) * 4.8, this.killCamPos.y + 2.3, this.killCamPos.z + Math.sin(ka) * 4.8);
      outLook.copy(this.killCamPos);
      return;
    }

    if (this.spectating) {
      if (this.spectateFreeCam) {
        const cosP = Math.cos(this.pPitch);
        outPos.copy(this.freeCamPos);
        outLook.set(
          this.freeCamPos.x - Math.sin(this.pYaw) * cosP * 24,
          this.freeCamPos.y + Math.sin(this.pPitch) * 24,
          this.freeCamPos.z - Math.cos(this.pYaw) * cosP * 24,
        );
        return;
      }
      const t = this.getSpectateTarget();
      if (t) {
        const backX = Math.sin(t.yaw) * 5.6;
        const backZ = Math.cos(t.yaw) * 5.6;
        outPos.set(t.x + backX, t.y + 3.0, t.z + backZ);
        outLook.set(t.x, t.y + 1.45, t.z);
        return;
      }
    }

    if (this.activeVehicleId) {
      const v = this.vehicles.find((x) => x.id === this.activeVehicleId);
      if (v) {
        const dist = v.kind === 'heli' ? 11.5 : 7.6;
        const h = v.kind === 'heli' ? 4.8 : 3.2;
        outPos.set(v.x + Math.sin(v.yaw) * dist, v.y + h, v.z + Math.cos(v.yaw) * dist);
        outLook.set(v.x - Math.sin(v.yaw) * 10, v.y + 1.5, v.z - Math.cos(v.yaw) * 10);
        return;
      }
    }

    if (this.dropPhase === 'carrier') {
      const dist = 24;
      const backX = Math.sin(this.pYaw) * dist;
      const backZ = Math.cos(this.pYaw) * dist;
      outPos.set(this.px + backX, this.py + 12, this.pz + backZ);
      outLook.set(this.px, this.py + 2, this.pz);
      return;
    }

    const ads = this.isAdsActive();
    const activeItem = this.activeSlot >= 0 ? this.inventory[this.activeSlot] : null;
    const isSniper = ads && activeItem?.kind === 'weapon' && WEAPON_BY_ID[activeItem.weaponId]?.hasScope;

    const shoulderRight = isSniper ? 0 : ads ? 0.85 : 1.05;
    const anchorH = this.isCrouching ? 1.25 : this.dropPhase === 'ground' ? 1.72 : 1.9;
    const baseDist = THREE.MathUtils.clamp(this.settings.cameraDistance ?? 4.85, 3.4, 6.8);
    const dist = isSniper ? 0.35 : this.dropPhase === 'skydive' || this.dropPhase === 'glider' ? baseDist + 2.35 : ads ? Math.max(2.1, baseDist * 0.52) : baseDist;

    const rx = Math.cos(this.pYaw);
    const rz = -Math.sin(this.pYaw);
    const anchorX = this.px + rx * shoulderRight;
    const anchorY = this.py + anchorH;
    const anchorZ = this.pz + rz * shoulderRight;

    const cosP = Math.cos(this.pPitch);
    const sinP = Math.sin(this.pPitch);
    const dirX = Math.sin(this.pYaw) * cosP;
    const dirY = -sinP;
    const dirZ = Math.cos(this.pYaw) * cosP;

    let finalDist = dist;
    if (!isSniper && this.dropPhase === 'ground') {
      this.raycaster.set(_v1.set(anchorX, anchorY, anchorZ), _v2.set(dirX, dirY, dirZ));
      this.raycaster.far = dist;
      const rayTargets = this.activeArena ? this.activeArena.raycastMeshes : this.island.raycastMeshes;
      const hits = this.raycaster.intersectObjects(rayTargets, false);
      if (hits.length > 0) {
        finalDist = Math.max(0.85, hits[0].distance - 0.35);
      }
    }

    outPos.set(anchorX + dirX * finalDist, anchorY + dirY * finalDist, anchorZ + dirZ * finalDist);
    const minCamY = (this.activeArena ? this.activeArena.floorY : groundHeightAt(outPos.x, outPos.z)) + 0.55;
    if (outPos.y < minCamY) outPos.y = minCamY;

    outLook.set(
      anchorX - dirX * 28,
      anchorY - dirY * 28,
      anchorZ - dirZ * 28,
    );
  }

  private updateCamera(dt: number): void {
    const goalPos = _v3;
    const goalLook = _proj;
    this.computeCameraGoal(goalPos, goalLook);

    const lambda = this.isAdsActive() ? 24 : 16;
    const alpha = 1 - Math.exp(-lambda * dt);
    this.camPos.lerp(goalPos, alpha);
    this.camLook.lerp(goalLook, alpha);

    const shake = this.photoMode ? 0 : this.cameraTrauma * this.cameraTrauma;
    const sx = shake * (Math.random() - 0.5) * 0.42;
    const sy = shake * (Math.random() - 0.5) * 0.42;

    this.camera.position.set(this.camPos.x + sx, this.camPos.y + sy, this.camPos.z);
    this.camera.lookAt(this.camLook.x, this.camLook.y + sy * 0.5, this.camLook.z);
    if (this.photoMode) {
      this.camera.rotation.z += this.photoTilt;
    }

    let targetFov = this.photoMode ? this.photoFov : (this.settings.cameraFov || 62);
    if (!this.photoMode) {
      if (this.dropPhase === 'skydive') targetFov = 74;
      else if (this.activeVehicleId) targetFov = 72;
      else if (this.isSliding) targetFov = 72;
      else if (this.isSprinting) targetFov = Math.min(82, targetFov + 7);
      else if (this.isAdsActive()) {
        const item = this.activeSlot >= 0 ? this.inventory[this.activeSlot] : null;
        const wDef = item?.kind === 'weapon' ? WEAPON_BY_ID[item.weaponId] : null;
        targetFov = wDef ? wDef.adsFov : 46;
      }
    }
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 14, dt);
      this.camera.updateProjectionMatrix();
    }
  }

  // --- Optional WebSocket Room Sync (Single-Node Real-Time Beta) ---

  private connectMultiplayer(roomCode: string): void {
    try {
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const url = `${proto}//${window.location.host}/ws/match`;
      const ws = new WebSocket(url);
      this.ws = ws;
      ws.onopen = () => {
        ws.send(JSON.stringify({
          type: 'join',
          roomCode: roomCode || 'AURORA-1',
          username: this.playerUsername,
          skinId: this.cosmetics.skinId,
        }));
      };
      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(String(ev.data));
          if (msg.type === 'welcome' && Array.isArray(msg.peers)) {
            for (const p of msg.peers) this.upsertRemotePeer(p);
          } else if (msg.type === 'peer_join' || msg.type === 'peer_state') {
            this.upsertRemotePeer(msg);
          } else if (msg.type === 'peer_leave' && typeof msg.peerId === 'string') {
            const entry = this.remotePeers.get(msg.peerId);
            if (entry) {
              this.dynamicGroup.remove(entry.rig.root);
              this.remotePeers.delete(msg.peerId);
            }
          } else if (msg.type === 'build' && typeof msg.gx === 'number') {
            const piece: BuildPieceType = ['wall', 'floor', 'ramp', 'roof'].includes(msg.piece) ? msg.piece : 'wall';
            const mat: BuildMaterialType = ['wood', 'stone', 'metal'].includes(msg.material) ? msg.material : 'wood';
            const key = buildSlotKey(piece, msg.gx, msg.gy, msg.gz, msg.rotY ?? 0);
            if (!this.buildKeys.has(key)) {
              this.placeBuildInternal(piece, mat, msg.gx, msg.gy, msg.gz, msg.rotY ?? 0, msg.peerId ?? 'peer', false);
            }
          } else if (msg.type === 'loot_opened' && typeof msg.id === 'string') {
            const c = this.chests.find((x) => x.id === msg.id);
            if (c && !c.opened) { c.opened = true; c.glow.visible = false; }
          } else if (msg.type === 'chat' && typeof msg.text === 'string' && this.wsChatHandler) {
            this.wsChatHandler(String(msg.username ?? 'Jogador'), msg.text);
          }
        } catch {
          // Ignore malformed WS packet
        }
      };
      ws.onerror = () => {};
    } catch {
      // Gracefully continue locally
    }
  }

  private upsertRemotePeer(p: Partial<RemotePeerInfo> & { peerId?: string }): void {
    if (!p.peerId) return;
    let entry = this.remotePeers.get(p.peerId);
    if (!entry) {
      const skinId = p.skinId && SKINS.some((s) => s.id === p.skinId) ? p.skinId : 'sentinel_cobalt';
      const rig = createCharacterModel(skinId, 'asa_aurora', this.textures, { isPeer: true });
      this.dynamicGroup.add(rig.root);
      entry = {
        info: {
          peerId: p.peerId,
          username: p.username ?? `Jogador_${p.peerId.slice(0, 4)}`,
          skinId,
          x: p.x ?? 0,
          y: p.y ?? 10,
          z: p.z ?? 0,
          yaw: p.yaw ?? 0,
          pitch: p.pitch ?? 0,
          crouching: Boolean(p.crouching),
          dropPhase: p.dropPhase ?? 'ground',
          weaponCategory: p.weaponCategory ?? 'ar',
          hp: p.hp ?? 100,
          shield: p.shield ?? 0,
          alive: p.alive !== false,
        },
        rig,
        targetPos: new THREE.Vector3(p.x ?? 0, p.y ?? 10, p.z ?? 0),
      };
      this.remotePeers.set(p.peerId, entry);
    } else {
      if (typeof p.x === 'number') entry.targetPos.x = p.x;
      if (typeof p.y === 'number') entry.targetPos.y = p.y;
      if (typeof p.z === 'number') entry.targetPos.z = p.z;
      if (typeof p.yaw === 'number') entry.info.yaw = p.yaw;
      if (typeof p.alive === 'boolean') entry.info.alive = p.alive;
      if (p.dropPhase) entry.info.dropPhase = p.dropPhase;
    }
    entry.rig.root.visible = entry.info.alive && entry.info.dropPhase !== 'carrier';
    entry.rig.setGliderVisible(entry.info.dropPhase === 'glider');
  }

  private updateMultiplayer(dt: number): void {
    for (const entry of this.remotePeers.values()) {
      entry.rig.root.position.lerp(entry.targetPos, 1 - Math.exp(-12 * dt));
      entry.rig.root.rotation.y = entry.info.yaw;
    }
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.wsSendAccum += dt;
    if (this.wsSendAccum >= 0.085) {
      this.wsSendAccum = 0;
      const item = this.activeSlot >= 0 ? this.inventory[this.activeSlot] : null;
      const cat = item?.kind === 'weapon' ? (WEAPON_BY_ID[item.weaponId]?.category ?? 'ar') : 'pickaxe';
      this.sendWs({
        type: 'state',
        x: this.px,
        y: this.py,
        z: this.pz,
        yaw: this.pYaw,
        pitch: this.pPitch,
        crouching: this.isCrouching,
        dropPhase: this.dropPhase,
        weaponCategory: cat,
        hp: this.hp,
        shield: this.shield,
        alive: !this.eliminated,
      });
    }
  }

  private sendWs(payload: unknown): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      try {
        this.ws.send(JSON.stringify(payload));
      } catch {
        // Ignore send errors
      }
    }
  }

  private disconnectMultiplayer(): void {
    if (this.ws) {
      try { this.ws.close(); } catch { /* ignore */ }
      this.ws = null;
    }
    for (const entry of this.remotePeers.values()) {
      this.dynamicGroup.remove(entry.rig.root);
    }
    this.remotePeers.clear();
  }

  // --- HUD Snapshot Emitter (throttled <= 10Hz) ---

  private emitHudNow(): void {
    const stormPhases = this.config.modeId === 'zone_wars' ? ZONE_WARS_PHASES : undefined;
    const storm = getStormState(this.matchElapsed, this.stormCenters, this.px, this.pz, stormPhases);
    const inter = this.screen === 'playing' && !this.spectating ? this.getCurrentInteractable() : null;
    const ads = this.isAdsActive();
    const activeItem = this.activeSlot >= 0 ? this.inventory[this.activeSlot] : null;
    const activeWeapon = activeItem?.kind === 'weapon' ? WEAPON_BY_ID[activeItem.weaponId] : null;
    const isSniperScope = Boolean(ads && activeWeapon?.hasScope);
    const spreadBase = activeWeapon ? (ads ? activeWeapon.spreadAds : activeWeapon.spreadHip) : 0.025;
    const crosshairSpread = Math.round(spreadBase * 420 + this.recoilOffset * 180 + (this.isSprinting ? 10 : 0));

    const snap = this.buildMode
      ? snapToBuildGrid(this.px, this.py, this.pz, this.pYaw, this.pPitch, this.buildPiece)
      : null;
    const canPlaceCurrentBuild = snap
      ? canPlaceBuild(
          this.materials,
          this.buildMaterial,
          this.buildKeys,
          buildSlotKey(this.buildPiece, snap.gx, snap.gy, snap.gz, snap.rotY),
          this.config.buildRules === 'zero_build',
          this.hasInfiniteMaterials(),
        )
      : false;

    const teammates = this.bots
      .filter((b) => b.isAlly)
      .map((b) => ({
        id: b.id,
        name: b.name,
        hp: Math.round(b.hp),
        maxHp: b.maxHp,
        shield: Math.round(b.shield),
        maxShield: b.maxShield,
        knocked: b.knocked,
        eliminated: b.eliminated,
        hasRebootCard: b.hasRebootCard && !this.collectedRebootCards.has(b.id),
        x: b.x,
        z: b.z,
      }));

    const minimapActors: MinimapActor[] = [];
    for (const tm of teammates) {
      if (!tm.eliminated) minimapActors.push({ x: tm.x, z: tm.z, kind: 'ally', label: tm.name });
    }
    for (const peer of this.remotePeers.values()) {
      if (peer.info.alive) minimapActors.push({ x: peer.targetPos.x, z: peer.targetPos.z, kind: 'peer', label: `[JOGADOR] ${peer.info.username}` });
    }
    for (const sd of this.supplyDrops) {
      if (!sd.opened) minimapActors.push({ x: sd.x, z: sd.z, kind: 'drop' });
    }
    if (!this.activeArena) {
      for (const rv of this.island.rebootVans) minimapActors.push({ x: rv.x, z: rv.z, kind: 'reboot' });
      for (const v of this.vehicles) minimapActors.push({ x: v.x, z: v.z, kind: 'vehicle', label: v.label });
      if (this.trainGroup) minimapActors.push({ x: this.trainGroup.position.x, z: this.trainGroup.position.z, kind: 'train', label: 'Expresso Aurora' });
      for (const n of this.npcs) minimapActors.push({ x: n.x, z: n.z, kind: 'npc', label: n.name });
      if (this.vault) minimapActors.push({ x: this.vault.x, z: this.vault.z, kind: 'vault', label: 'Cofre Ômega' });
    } else {
      if (this.activeArena.flagBluePos) minimapActors.push({ x: this.activeArena.flagBluePos.x, z: this.activeArena.flagBluePos.z, kind: 'flag_blue' });
      if (this.activeArena.flagRedPos) minimapActors.push({ x: this.activeArena.flagRedPos.x, z: this.activeArena.flagRedPos.z, kind: 'flag_red' });
    }
    for (const ub of this.upgradeBenches) minimapActors.push({ x: ub.x, z: ub.z, kind: 'upgrade' });
    // Recon drone reveals enemies temporarily as pings on minimap!
    if (this.droneTimer > 0) {
      for (const b of this.bots) {
        if (!b.eliminated && !b.isAlly && Math.hypot(b.x - this.px, b.z - this.pz) <= 95) {
          minimapActors.push({ x: b.x, z: b.z, kind: 'ping', label: b.name });
        }
      }
    }
    if (this.pingPos) {
      minimapActors.push({ x: this.pingPos.x, z: this.pingPos.z, kind: 'ping' });
    }

    const activeVehObj = this.activeVehicleId ? this.vehicles.find((x) => x.id === this.activeVehicleId) : null;
    const activeVehicle: ActiveVehicleHud | null = activeVehObj
      ? {
          kind: activeVehObj.kind,
          label: activeVehObj.label,
          speedKmh: Math.round(Math.abs(activeVehObj.speed) * 3.6),
          hp: Math.round(activeVehObj.hp),
          maxHp: activeVehObj.maxHp,
          boost: Math.round(activeVehObj.boost),
        }
      : null;

    const specTarget = this.spectating ? this.getSpectateTarget() : null;
    const poiLabel = this.activeCustomMap
      ? `Estúdio: ${this.activeCustomMap.title}`
      : this.activeArena
        ? GAME_MODE_BY_ID[this.config.modeId].mapLabel
        : getNearestPoiName(specTarget ? specTarget.x : this.px, specTarget ? specTarget.z : this.pz);

    this.callbacks.onHudUpdate({
      screen: this.screen,
      modeId: this.config.modeId,
      dropPhase: this.dropPhase,
      hp: Math.round(this.hp),
      maxHp: this.maxHp,
      shield: Math.round(this.shield),
      maxShield: this.maxShield,
      overshield: Math.round(this.overshield),
      maxOvershield: this.maxOvershield,
      stamina: Math.round(this.stamina),
      isSprinting: this.isSprinting,
      isCrouching: this.isCrouching,
      isSliding: this.isSliding,
      isAds: ads,
      isSniperScope,
      isReloading: this.isReloading,
      reloadProgress: this.isReloading ? 1 - this.reloadTimer / Math.max(0.1, this.reloadDuration) : 0,
      isInspecting: this.inspectTimer > 0,
      activeEmoteName: this.emoteTimer > 0 && this.activeEmote ? this.activeEmote.name : null,
      droneActive: this.droneTimer > 0,
      droneTimeLeft: Math.ceil(this.droneTimer),
      droneMarkedCount: this.droneMarkedCount,
      usingConsumable: this.usingConsumable ? CONSUMABLES[this.usingConsumable].name : null,
      consumableProgress: this.usingConsumable ? 1 - this.consumableTimer / Math.max(0.1, this.consumableDuration) : 0,
      aliveCount: this.aliveCount + this.remotePeers.size,
      totalCount: this.totalCount + this.remotePeers.size,
      eliminations: this.eliminations,
      damageDealt: Math.round(this.damageDealt),
      survivalSec: Math.round(this.matchElapsed),
      buildsPlaced: this.buildsPlaced,
      chestsOpened: this.chestsOpened,
      activeSlot: this.activeSlot,
      inventory: this.inventory.map((it) => (it ? { ...it } : null)),
      ammo: { ...this.ammo },
      materials: { ...this.materials },
      buildMode: this.buildMode,
      buildPiece: this.buildPiece,
      buildMaterial: this.buildMaterial,
      canPlaceCurrentBuild,
      canEditLookedBuild: Boolean(this.findLookedBuild()),
      buildRules: this.config.buildRules,
      teamMode: this.config.teamMode,
      networkMode: this.config.networkMode,
      onlinePeers: this.remotePeers.size,
      storm,
      weather: this.weather,
      dynamicEvent: this.dynamicEvent ? { ...this.dynamicEvent, timeLeft: Math.ceil(this.dynamicEvent.timeLeft) } : null,
      npcContract: this.npcContract ? { ...this.npcContract } : null,
      activeVehicle,
      scoreboard: this.scoreboard ? { ...this.scoreboard } : null,
      coachTip: this.coachTip,
      directorIntensity: this.directorIntensity,
      playerX: specTarget ? specTarget.x : this.px,
      playerY: specTarget ? specTarget.y : this.py,
      playerZ: specTarget ? specTarget.z : this.pz,
      playerYaw: specTarget ? specTarget.yaw : this.pYaw,
      carrierX: this.carrierMesh.position.x,
      carrierZ: this.carrierMesh.position.z,
      currentPoi: poiLabel,
      interactPrompt: inter ? inter.prompt : null,
      hitmarkerType: this.hitmarkerType,
      crosshairSpread,
      hurtFlash: this.hurtFlash,
      pointerLocked: this.pointerLocked,
      killFeed: this.killFeed.filter((k) => this.worldTime - k.timestamp < 8),
      floatingDamages: this.floatingDamages.map(({ id, x, y, amount, isShield, isHeadshot, age }) => ({
        id, x, y, amount, isShield, isHeadshot, age,
      })),
      teammates,
      minimapActors,
      spectating: this.spectating,
      spectateProHud: this.spectateProHud,
      spectateTargetName: specTarget ? specTarget.name : null,
      spectateTargetHp: specTarget ? Math.round(specTarget.hp) : 0,
      spectateTargetShield: specTarget ? Math.round(specTarget.shield) : 0,
      spectateTargetElims: specTarget ? (this.botElims.get(specTarget.id) ?? 0) : 0,
      spectateTargetWeapon: specTarget ? (WEAPON_BY_ID[specTarget.weaponId]?.name ?? 'Arma') : '',
      killCamActive: this.killCamTimer > 0,
      killCamKiller: this.killCamKiller,
      killCamWeapon: this.killCamWeapon,
      knocked: this.knocked,
      fps: this.currentFps,
      pingPos: this.pingPos,
      announcement: this.announcement,
      photoMode: this.photoMode,
      replayTime: this.activeReplay ? Number(this.replayTime.toFixed(1)) : undefined,
      replayDuration: this.activeReplay?.durationSec,
      replayPlaying: this.replayPlaying,
      replayCamMode: this.replayCamMode,
      dayPhase: this.dayPhaseLabel,
      timeOfDay: this.timeOfDayPreview !== null ? this.timeOfDayPreview : this.timeOfDay,
      cameraDistance: this.settings.cameraDistance ?? 4.85,
      spectateFreeCam: this.spectateFreeCam,
      introActive: this.introTimer > 0,
      surfaceLabel: this.currentSurfaceLabel,
      activeResolutionScale: this.activeResScale,
    });
  }

  dispose(): void {
    this.disposed = true;
    this.audio.stopLobbyMusic();
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.disconnectMultiplayer();
    this.resizeObserver.disconnect();
    const dom = this.renderer.domElement;
    dom.removeEventListener('webglcontextlost', this.onContextLost);
    dom.removeEventListener('webglcontextrestored', this.onContextRestored);
    dom.removeEventListener('mousedown', this.onMouseDown);
    dom.removeEventListener('contextmenu', this.onContextMenu);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('wheel', this.onWheel);
    window.removeEventListener('blur', this.onWindowBlur);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
    this.skyRig.dispose();
    this.island.oceanRig.dispose();
    this.stormRig.dispose();
    this.ambientPoints.geometry.dispose();
    this.ambientMat.dispose();
    this.textures.dispose();
    this.renderer.dispose();
    if (dom.parentElement === this.container) {
      this.container.removeChild(dom);
    }
  }
}
