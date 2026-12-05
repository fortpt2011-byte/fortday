export type GameScreenState = 'title' | 'playing' | 'paused' | 'gameover' | 'replay';

export type LobbyTab =
  | 'play'
  | 'locker'
  | 'shop'
  | 'pass'
  | 'quests'
  | 'compete'
  | 'studio'
  | 'friends'
  | 'career'
  | 'tv'
  | 'settings';

export type GameModeId =
  | 'br_solo'
  | 'br_duos'
  | 'br_squads'
  | 'zero_build'
  | 'arena'
  | 'creative'
  | 'box_fights'
  | 'zone_wars'
  | 'tdm'
  | 'ctf'
  | 'build_1v1'
  | 'training';

export type TeamMode = 'solo' | 'duos' | 'squads';
export type BuildRules = 'build' | 'zero_build';
export type NetworkMode = 'bots' | 'online_beta';
export type BotDifficulty = 'adaptive' | 'easy' | 'normal' | 'hard' | 'pro';
export type WeatherType = 'clear' | 'rain' | 'snow' | 'fog' | 'storm';
export type SeasonBiomeTheme = 'aurora_spring' | 'solar_summer' | 'amber_autumn' | 'frost_winter';

export type GameModeDef = {
  id: GameModeId;
  name: string;
  shortName: string;
  category: 'battle_royale' | 'competitive' | 'special' | 'practice';
  description: string;
  objective: string;
  mapLabel: string;
  teamMode: TeamMode;
  buildRules: BuildRules;
  defaultBots: number;
  isRanked: boolean;
  fcEligible: boolean;
  accent: string;
  respawns: boolean;
  targetScore?: number;
};

export type MatchConfig = {
  modeId: GameModeId;
  teamMode: TeamMode;
  buildRules: BuildRules;
  networkMode: NetworkMode;
  botCount: number;
  roomCode: string;
  botDifficulty: BotDifficulty;
  weather: WeatherType | 'dynamic';
  seasonTheme: SeasonBiomeTheme;
  customMapId?: string;
};

export type Rarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary' | 'mythic' | 'exotic';

export type WeaponCategory =
  | 'ar'
  | 'burst_ar'
  | 'shotgun'
  | 'smg'
  | 'sniper'
  | 'pistol'
  | 'explosive'
  | 'grenade'
  | 'special'
  | 'seasonal';

export type WeaponAttachmentSlot = 'optic' | 'mag' | 'grip';

export type WeaponAttachments = {
  optic?: 'iron' | 'holo' | 'reflex' | 'acog';
  mag?: 'standard' | 'extended' | 'fast';
  grip?: 'none' | 'vertical' | 'angled';
};

export type ConsumableType =
  | 'bandage'
  | 'medkit'
  | 'shield_mini'
  | 'shield_big'
  | 'surge_flask'
  | 'keycard'
  | 'recon_drone';

export type AmmoType = 'light' | 'medium' | 'heavy' | 'shells' | 'rockets' | 'energy';

export type WeaponDef = {
  id: string;
  name: string;
  category: WeaponCategory;
  role: string;
  ammoType: AmmoType;
  baseDamage: number;
  headshotMult: number;
  fireRate: number; // shots per second
  magSize: number;
  reloadTime: number; // seconds
  spreadHip: number; // radians
  spreadAds: number; // radians
  pellets: number;
  burstCount?: number;
  range: number;
  projectileSpeed: number;
  splashRadius: number;
  structureDamage: number;
  adsFov: number;
  hasScope: boolean;
  automatic: boolean;
  recoil: number;
  fixedRarity?: Rarity;
  specialEffect?: 'shield_burn' | 'impulse' | 'siphon' | 'frost_slow' | 'thermal' | 'cluster';
};

export type InventoryItem =
  | {
      kind: 'weapon';
      uid: string;
      weaponId: string;
      rarity: Rarity;
      mag: number;
      attachments?: WeaponAttachments;
    }
  | {
      kind: 'consumable';
      uid: string;
      consumableType: ConsumableType;
      rarity: Rarity;
      count: number;
      maxStack: number;
    };

export type BuildPieceType = 'wall' | 'floor' | 'ramp' | 'roof';
export type BuildMaterialType = 'wood' | 'stone' | 'metal';

export type BuildEditVariant =
  | 'solid'
  | 'door'
  | 'window'
  | 'arch'
  | 'half'
  | 'corner'
  | 'rot90'
  | 'rot180'
  | 'rot270';

export type PlacedBuild = {
  id: string;
  type: BuildPieceType;
  material: BuildMaterialType;
  gx: number;
  gy: number;
  gz: number;
  rotY: number;
  hp: number;
  maxHp: number;
  edit: BuildEditVariant;
  ownerId: string;
};

export type Materials = {
  wood: number;
  stone: number;
  metal: number;
};

export type AmmoReserve = Record<AmmoType, number>;

export type DropPhase = 'carrier' | 'skydive' | 'glider' | 'ground';

export type VehicleKind = 'car' | 'moto' | 'jeep' | 'boat' | 'heli';

export type BiomeType =
  | 'ocean'
  | 'beach'
  | 'grass'
  | 'forest'
  | 'mountain'
  | 'snow'
  | 'desert'
  | 'volcano'
  | 'tropical'
  | 'autumn'
  | 'river'
  | 'road'
  | 'runway'
  | 'concrete';

export type PoiDef = {
  id: string;
  name: string;
  category: string;
  biomeLabel?: string;
  x: number;
  z: number;
  radius: number;
  color: string;
  description: string;
};

export type CosmeticCollection =
  | 'Streetwear'
  | 'Cyber'
  | 'Shadow'
  | 'Winter'
  | 'Royal'
  | 'Military'
  | 'Futuristic'
  | 'Fantasy'
  | 'Luxury';

export type ShopCategory =
  | 'skin'
  | 'backbling'
  | 'glider'
  | 'pickaxe'
  | 'emote'
  | 'trail'
  | 'wrap'
  | 'lobby_bg'
  | 'music'
  | 'banner'
  | 'victory_fx';

export type SkinStyleVariant = {
  id: string;
  name: string;
  primary: string;
  secondary: string;
  accent: string;
  visor: string;
};

export type SkinDef = {
  id: string;
  name: string;
  collection: CosmeticCollection;
  rarity: Rarity;
  price: number; // in FORT COINS (FC)
  unlockSource: 'starter' | 'shop' | 'pass' | 'custom';
  passTier?: number;
  primary: string;
  secondary: string;
  accent: string;
  visor: string;
  skinTone: string;
  hair: string;
  helmetStyle: 'visor' | 'hood' | 'crest' | 'bandana' | 'helm' | 'cap' | 'crown';
  reactive?: boolean;
  evolutive?: boolean;
  hasCape?: boolean;
  styles?: SkinStyleVariant[];
  tagline: string;
};

export type BackBlingDef = {
  id: string;
  name: string;
  collection: CosmeticCollection;
  rarity: Rarity;
  price: number;
  unlockSource: 'starter' | 'shop' | 'pass';
  passTier?: number;
  shape: 'pack' | 'cape' | 'wings' | 'shield' | 'reactor';
  color: string;
  accent: string;
};

export type GliderDef = {
  id: string;
  name: string;
  collection: CosmeticCollection;
  rarity: Rarity;
  price: number;
  unlockSource: 'starter' | 'shop' | 'pass';
  passTier?: number;
  wingColor: string;
  trimColor: string;
  glowColor: string;
  animated?: boolean;
};

export type PickaxeDef = {
  id: string;
  name: string;
  collection: CosmeticCollection;
  rarity: Rarity;
  price: number;
  unlockSource: 'starter' | 'shop' | 'pass';
  passTier?: number;
  headColor: string;
  edgeColor: string;
  handleColor: string;
  style?: 'dual' | 'blade' | 'hammer' | 'classic';
};

export type WrapDef = {
  id: string;
  name: string;
  collection: CosmeticCollection;
  rarity: Rarity;
  price: number;
  unlockSource: 'starter' | 'shop' | 'pass';
  passTier?: number;
  baseColor: string;
  accentColor: string;
  animated?: boolean;
};

export type EmoteDef = {
  id: string;
  name: string;
  rarity: Rarity;
  price: number;
  unlockSource: 'starter' | 'shop' | 'pass';
  passTier?: number;
  animKind: 'wave' | 'victory_spin' | 'pulse_dance' | 'salute' | 'flex' | 'hover';
  duration: number;
  description: string;
};

export type TrailDef = {
  id: string;
  name: string;
  rarity: Rarity;
  price: number;
  unlockSource: 'starter' | 'shop' | 'pass';
  passTier?: number;
  colorA: string;
  colorB: string;
};

export type LobbyBgDef = {
  id: string;
  name: string;
  rarity: Rarity;
  price: number;
  unlockSource: 'starter' | 'shop' | 'pass';
  passTier?: number;
  skyTop: string;
  skyHorizon: string;
  fogColor: string;
  sunColor: string;
  platformRim: string;
  description: string;
};

export type MusicTrackDef = {
  id: string;
  name: string;
  rarity: Rarity;
  price: number;
  unlockSource: 'starter' | 'shop' | 'pass';
  passTier?: number;
  bpm: number;
  scale: number[];
  mood: string;
};

export type BannerDef = {
  id: string;
  name: string;
  rarity: Rarity;
  price: number;
  unlockSource: 'starter' | 'shop' | 'pass';
  passTier?: number;
  color: string;
  icon: 'sun' | 'crown' | 'bolt' | 'shield' | 'star' | 'flame' | 'hex' | 'wing';
  animated?: boolean;
};

export type VictoryFxDef = {
  id: string;
  name: string;
  rarity: Rarity;
  price: number;
  unlockSource: 'starter' | 'shop' | 'pass';
  passTier?: number;
  color: string;
  secondary: string;
  style: 'burst' | 'crown_rain' | 'nova' | 'aurora';
};

export type EquippedCosmetics = {
  skinId: string;
  skinStyleId?: string;
  backBlingId: string;
  gliderId: string;
  pickaxeId: string;
  wrapId: string;
  emoteId: string;
  emoteWheel: string[];
  trailId: string;
  lobbyBgId: string;
  musicId: string;
  bannerId: string;
  victoryFxId: string;
  title: string;
};

export type CosmeticPreset = {
  id: string;
  name: string;
  equipped: EquippedCosmetics;
};

export type QuestDef = {
  id: string;
  title: string;
  cadence: 'daily' | 'weekly' | 'season' | 'squad';
  metric: 'eliminations' | 'chests' | 'builds' | 'damage' | 'survivalSec' | 'top5' | 'wins' | 'matches';
  target: number;
  xpReward: number;
  fcReward: number;
};

export type QuestProgress = {
  id: string;
  current: number;
  claimed: boolean;
};

export type PassTierDef = {
  tier: number;
  xpRequired: number;
  track: 'free' | 'season';
  label: string;
  rewardType: 'fc' | ShopCategory | 'title' | 'xp_boost';
  rewardId?: string;
  fcAmount?: number;
  rarity: Rarity;
};

export type FcTransaction = {
  id: string;
  dateIso: string;
  amount: number; // +5 or -800 etc.
  reason: string;
  matchId?: string;
  balanceAfter: number;
};

export type RankDivision =
  | 'Bronze'
  | 'Silver'
  | 'Gold'
  | 'Platinum'
  | 'Diamond'
  | 'Elite'
  | 'Champion';

export type ModeStats = {
  matches: number;
  wins: number;
  eliminations: number;
  bestElims: number;
};

export type MatchRecord = {
  id: string;
  dateIso: string;
  modeId: GameModeId;
  teamMode: TeamMode;
  buildRules: BuildRules;
  placement: number;
  totalPlayers: number;
  eliminations: number;
  damageDealt: number;
  survivalSec: number;
  buildsPlaced: number;
  chestsOpened: number;
  victory: boolean;
  mvp?: boolean;
  medals?: string[];
  xpEarned: number;
  fcEarned: number; // Strictly 5 FC for verified Victory Royale
  rpDelta: number;
  favoriteWeapon?: string;
};

export type UserProfile = {
  id: string;
  playerCode: string;
  username: string;
  email?: string;
  isGuest: boolean;
  xp: number;
  level: number;
  credits: number; // Alias kept for compatibility = FORT COINS (FC)
  fortCoins: number;
  rankPoints: number;
  rankDivision: RankDivision;
  peakRankPoints: number;
  fairPlayScore: number; // 0..100
  clanId?: string;
  clanTag?: string;
  seasonPassUnlocked: boolean; // Free preview / XP unlockable, no real-money payments
  bio?: string;
  stats: {
    matches: number;
    wins: number;
    eliminations: number;
    damageDealt: number;
    survivalSec: number;
    chestsOpened: number;
    buildsPlaced: number;
    bestElims: number;
    bestDamage: number;
    headshots: number;
    trainingHits: number;
    weaponKills: Record<string, number>;
    byMode: Partial<Record<GameModeId, ModeStats>>;
  };
  ownedSkins: string[];
  ownedBackBlings: string[];
  ownedGliders: string[];
  ownedPickaxes: string[];
  ownedWraps: string[];
  ownedEmotes: string[];
  ownedTrails: string[];
  ownedLobbyBgs: string[];
  ownedMusic: string[];
  ownedBanners: string[];
  ownedVictoryFx: string[];
  unlockedTitles: string[];
  medals: Record<string, number>;
  customSkins: SkinDef[];
  presets: CosmeticPreset[];
  equipped: EquippedCosmetics;
  quests: QuestProgress[];
  claimedPassTiers: number[];
  friends: Array<{ playerCode: string; username: string; addedAt: string; online?: boolean }>;
  history: MatchRecord[];
  transactions: FcTransaction[];
  savedSettings?: GameSettings;
};

export type Keybinds = {
  buildToggle: string;
  wall: string;
  floor: string;
  ramp: string;
  roof: string;
  editBuild: string;
  switchMaterial: string;
  interact: string;
  reload: string;
  inventory: string;
  map: string;
  crouch: string;
  pickaxe: string;
  inspect: string;
  emote: string;
  drone: string;
  photoMode: string;
};

export type CrosshairStyle = 'classic' | 'dot' | 'tactical' | 'circle';

export type GameSettings = {
  sensitivity: number;
  adsSensitivity: number;
  buildSensitivity: number;
  invertY: boolean;
  cameraFov: number; // 58..78
  cameraDistance?: number; // 3.4..6.8 third-person distance
  volume: number;
  musicVolume: number;
  sfxVolume: number;
  ambientVolume?: number;
  uiVolume?: number;
  muted: boolean;
  graphicsQuality: 'low' | 'medium' | 'high' | 'ultra' | 'custom';
  resolutionScale: number; // 0.6..1.0
  adaptiveResolution?: boolean;
  fpsLimit: 0 | 30 | 60 | 120;
  vsync: boolean;
  shadows: boolean;
  textures: 'low' | 'medium' | 'high';
  antialiasing: boolean;
  motionBlur: boolean;
  effects: 'low' | 'medium' | 'high';
  renderDistance: 'near' | 'medium' | 'far';
  waterQuality?: 'low' | 'medium' | 'high';
  foliageSway?: boolean;
  dayNightCycle?: boolean;
  cinematicIntro?: boolean;
  touchControls: 'auto' | 'always' | 'off';
  mobileSensitivity: number;
  mobileAimAssist: boolean;
  mobileGyro: boolean;
  hudScale: number; // 0.8 - 1.2
  hudOpacity: number; // 0.55 - 1.0
  autoSprint: boolean;
  autoPickup: boolean;
  damageIndicators: boolean;
  crosshairStyle: CrosshairStyle;
  crosshairColor: string;
  showFps: boolean;
  quickEdit: boolean;
  language: 'pt-PT' | 'pt-BR' | 'en';
  keybinds: Keybinds;
};

export type KillFeedEntry = {
  id: string;
  killer: string;
  victim: string;
  weapon: string;
  isPlayerKiller: boolean;
  isPlayerVictim: boolean;
  timestamp: number;
};

export type FloatingDamage = {
  id: string;
  x: number;
  y: number;
  amount: number;
  isShield: boolean;
  isHeadshot: boolean;
  age: number;
};

export type TeammateHud = {
  id: string;
  name: string;
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  knocked: boolean;
  eliminated: boolean;
  hasRebootCard: boolean;
  x: number;
  z: number;
};

export type InteractPrompt = {
  label: string;
  sublabel: string;
  rarity?: Rarity;
  progress: number;
  holdRequired: boolean;
};

export type StormSnapshot = {
  phase: number;
  totalPhases: number;
  state: 'waiting' | 'shrinking' | 'final';
  timeLeft: number;
  currentX: number;
  currentZ: number;
  currentRadius: number;
  nextX: number;
  nextZ: number;
  nextRadius: number;
  dps: number;
  playerOutside: boolean;
};

export type MinimapActor = {
  x: number;
  z: number;
  kind: 'ally' | 'peer' | 'drop' | 'reboot' | 'chest' | 'ping' | 'vehicle' | 'train' | 'npc' | 'vault' | 'flag_blue' | 'flag_red' | 'upgrade';
  label?: string;
};

export type DynamicMatchEvent = {
  id: string;
  title: string;
  description: string;
  timeLeft: number;
  kind: 'rare_zone' | 'supply_wave' | 'bounty_surge' | 'low_gravity' | 'vault_unlock';
  x?: number;
  z?: number;
};

export type NpcContract = {
  npcName: string;
  title: string;
  metric: 'eliminations' | 'damage' | 'chests' | 'builds';
  current: number;
  target: number;
  rewardLabel: string;
  completed: boolean;
};

export type ModeScoreboard = {
  blueScore: number;
  redScore: number;
  targetScore: number;
  blueLabel: string;
  redLabel: string;
  round?: number;
  maxRounds?: number;
  carryingFlag?: boolean;
  trainingHits?: number;
  trainingShots?: number;
  trainingStreak?: number;
  trainingMode?: 'aim' | 'build' | 'edit' | 'combat';
};

export type ActiveVehicleHud = {
  kind: VehicleKind;
  label: string;
  speedKmh: number;
  hp: number;
  maxHp: number;
  boost: number;
};

export type ReplayFrame = {
  t: number;
  px: number;
  py: number;
  pz: number;
  pYaw: number;
  pPitch: number;
  hp: number;
  shield: number;
  alive: number;
  elims: number;
  actors: Array<{ x: number; y: number; z: number; yaw: number; color: number; alive: boolean }>;
  event?: string;
};

export type RecordedReplay = {
  id: string;
  dateIso: string;
  modeId: GameModeId;
  durationSec: number;
  eliminations: number;
  victory: boolean;
  frames: ReplayFrame[];
  highlights: Array<{ t: number; label: string }>;
};

export type HudSnapshot = {
  screen: GameScreenState;
  modeId: GameModeId;
  dropPhase: DropPhase;
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  overshield: number;
  maxOvershield: number;
  stamina: number;
  isSprinting: boolean;
  isCrouching: boolean;
  isSliding: boolean;
  isAds: boolean;
  isSniperScope: boolean;
  isReloading: boolean;
  reloadProgress: number;
  isInspecting: boolean;
  activeEmoteName: string | null;
  droneActive: boolean;
  droneTimeLeft: number;
  droneMarkedCount: number;
  usingConsumable: string | null;
  consumableProgress: number;
  aliveCount: number;
  totalCount: number;
  eliminations: number;
  damageDealt: number;
  survivalSec: number;
  buildsPlaced: number;
  chestsOpened: number;
  activeSlot: number;
  inventory: Array<InventoryItem | null>;
  ammo: AmmoReserve;
  materials: Materials;
  buildMode: boolean;
  buildPiece: BuildPieceType;
  buildMaterial: BuildMaterialType;
  canPlaceCurrentBuild: boolean;
  canEditLookedBuild: boolean;
  buildRules: BuildRules;
  teamMode: TeamMode;
  networkMode: NetworkMode;
  onlinePeers: number;
  storm: StormSnapshot;
  weather: WeatherType;
  dynamicEvent: DynamicMatchEvent | null;
  npcContract: NpcContract | null;
  activeVehicle: ActiveVehicleHud | null;
  scoreboard: ModeScoreboard | null;
  coachTip: string | null;
  directorIntensity: 'calmo' | 'equilibrado' | 'intenso';
  playerX: number;
  playerY: number;
  playerZ: number;
  playerYaw: number;
  carrierX: number;
  carrierZ: number;
  currentPoi: string;
  interactPrompt: InteractPrompt | null;
  hitmarkerType: 'none' | 'body' | 'shield' | 'head' | 'kill';
  crosshairSpread: number;
  hurtFlash: number;
  pointerLocked: boolean;
  killFeed: KillFeedEntry[];
  floatingDamages: FloatingDamage[];
  teammates: TeammateHud[];
  minimapActors: MinimapActor[];
  spectating: boolean;
  spectateProHud: boolean;
  spectateTargetName: string | null;
  spectateTargetHp: number;
  spectateTargetShield: number;
  spectateTargetElims: number;
  spectateTargetWeapon: string;
  killCamActive: boolean;
  killCamKiller: string | null;
  killCamWeapon: string | null;
  knocked: boolean;
  fps: number;
  pingPos: { x: number; z: number } | null;
  announcement: string | null;
  photoMode: boolean;
  replayTime?: number;
  replayDuration?: number;
  replayPlaying?: boolean;
  replayCamMode?: 'follow' | 'orbit360' | 'free';
  dayPhase?: string;
  timeOfDay?: number;
  cameraDistance?: number;
  spectateFreeCam?: boolean;
  introActive?: boolean;
  surfaceLabel?: string;
  activeResolutionScale?: number;
};

export type MatchSummary = {
  matchToken?: string;
  modeId: GameModeId;
  victory: boolean;
  placement: number;
  totalPlayers: number;
  eliminations: number;
  headshots: number;
  damageDealt: number;
  survivalSec: number;
  buildsPlaced: number;
  chestsOpened: number;
  accuracyPct: number;
  xpEarned: number;
  creditsEarned: number; // Same as fcEarned (strictly 5 FC on verified Victory Royale)
  fcEarned: number;
  fcVerified?: boolean;
  rpDelta: number;
  mvp: boolean;
  medals: string[];
  coachAdvice: string[];
  favoriteWeapon: string;
  weaponKills: Record<string, number>;
  teamMode: TeamMode;
  buildRules: BuildRules;
  canSpectate: boolean;
  hasReplay: boolean;
  podium: Array<{ name: string; skinId: string; elims: number; isPlayer?: boolean; isBot?: boolean }>;
};

export type RemotePeerInfo = {
  peerId: string;
  username: string;
  skinId: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  crouching: boolean;
  dropPhase: DropPhase;
  weaponCategory: WeaponCategory | 'pickaxe';
  hp: number;
  shield: number;
  alive: boolean;
};

// Creative / FORTDAY Studios
export type StudioPropKind =
  | 'wall'
  | 'ramp'
  | 'floor'
  | 'tower'
  | 'crate'
  | 'chest'
  | 'launch_pad'
  | 'target'
  | 'spawn_blue'
  | 'spawn_red'
  | 'flag_blue'
  | 'flag_red'
  | 'tree'
  | 'rock'
  | 'upgrade_bench';

export type StudioObject = {
  id: string;
  kind: StudioPropKind;
  gx: number; // -12..12 grid cells (4m each)
  gz: number; // -12..12
  gy: number; // 0..4 vertical level
  rot: number; // 0..3 (x 90deg)
};

export type StudioMap = {
  id: string;
  code: string;
  title: string;
  description: string;
  authorId: string;
  authorName: string;
  published: boolean;
  featured?: boolean;
  likes: number;
  plays: number;
  createdAt: string;
  updatedAt: string;
  rules: {
    baseMode: 'creative' | 'box_fights' | 'zone_wars' | 'tdm' | 'ctf' | 'build_1v1';
    allowBuild: boolean;
    startingMaterials: number;
    botCount: number;
    stormEnabled: boolean;
    weather: WeatherType;
    targetScore: number;
    floorTheme: 'grass' | 'concrete' | 'sand' | 'snow' | 'volcanic';
  };
  objects: StudioObject[];
};

export type ClanInfo = {
  id: string;
  name: string;
  tag: string;
  color: string;
  description: string;
  leaderCode: string;
  leaderName: string;
  members: Array<{ playerCode: string; username: string; rankPoints: number; wins: number; role: 'leader' | 'member' }>;
  totalWins: number;
  totalRp: number;
  chat: Array<{ id: string; sender: string; text: string; at: string }>;
};

export type TournamentInfo = {
  id: string;
  code?: string;
  name: string;
  modeId: GameModeId;
  region: string;
  isPrivate: boolean;
  status: 'open' | 'active' | 'finished';
  startsAtIso: string;
  prizeLabel: string;
  minDivision: RankDivision;
  createdBy: string;
  participants: Array<{ playerCode: string; username: string; score: number; wins: number }>;
};

export type LeaderboardEntry = {
  rank: number;
  playerCode: string;
  username: string;
  rankPoints: number;
  division: RankDivision;
  wins: number;
  eliminations: number;
  level: number;
  clanTag?: string;
  title?: string;
  isBot?: boolean;
};

export type LiveEventDef = {
  id: string;
  title: string;
  seasonTag: string;
  category: 'live_show' | 'season_finale' | 'holiday' | 'community' | 'map_shift';
  dateLabel: string;
  description: string;
  rewardLabel: string;
  accent: string;
  previewWeather: WeatherType;
  previewSky: string;
};

export type TvArticleDef = {
  id: string;
  tag: string;
  title: string;
  date: string;
  summary: string;
  highlights: string[];
  accent: string;
};
