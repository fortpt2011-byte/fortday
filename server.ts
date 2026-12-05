import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import { WebSocketServer, WebSocket } from 'ws';
import {
  BACK_BLINGS,
  BANNERS,
  BATTLE_PASS_TIERS,
  EMOTES,
  FEATURED_STUDIO_MAPS,
  GAME_MODE_BY_ID,
  GLIDERS,
  LOBBY_BACKGROUNDS,
  MUSIC_TRACKS,
  PICKAXES,
  QUESTS,
  SKINS,
  TRAILS,
  VICTORY_FX,
  VICTORY_ROYALE_FC_REWARD,
  WRAPS,
} from './src/game/catalog.ts';
import {
  calculateMatchXp,
  computeLevelFromXp,
  computeMatchMedals,
  computeRankDivision,
  isValidHexColor,
  moderateText,
  updateQuestProgress,
} from './src/game/rules.ts';
import type {
  ClanInfo,
  CosmeticPreset,
  FcTransaction,
  GameModeId,
  GameSettings,
  LeaderboardEntry,
  MatchRecord,
  SkinDef,
  StudioMap,
  StudioObject,
  StudioPropKind,
  TournamentInfo,
  UserProfile,
} from './src/game/types.ts';

type StoredUser = {
  id: string;
  playerCode: string;
  username: string;
  usernameLower: string;
  email: string;
  emailLower: string;
  salt: string;
  passwordHash: string;
  resetCodeHash?: string;
  resetExpiresAt?: number;
  xp: number;
  fortCoins: number;
  rankPoints: number;
  peakRankPoints: number;
  fairPlayScore: number;
  clanId?: string;
  seasonPassUnlocked: boolean;
  bio?: string;
  stats: UserProfile['stats'];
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
  equipped: UserProfile['equipped'];
  quests: UserProfile['quests'];
  claimedPassTiers: number[];
  claimedMatchTokens: string[];
  friends: UserProfile['friends'];
  history: MatchRecord[];
  transactions: FcTransaction[];
  savedSettings?: GameSettings;
};

type FairPlayReport = {
  id: string;
  reporterCode: string;
  targetType: 'player' | 'map' | 'clan';
  targetId: string;
  reason: string;
  details: string;
  createdAt: string;
};

type DbShape = {
  users: StoredUser[];
  clans: ClanInfo[];
  tournaments: TournamentInfo[];
  studioMaps: StudioMap[];
  reports: FairPlayReport[];
};

type SessionRecord = { userId: string; expiresAt: number };
type PendingMatchToken = { userId: string; modeId: GameModeId; issuedAt: number; consumed: boolean };

const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = path.resolve(process.cwd(), '.data');
const DB_PATH = path.resolve(DATA_DIR, 'fortday-db.json');

const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7;
const sessions = new Map<string, SessionRecord>();
const pendingMatches = new Map<string, PendingMatchToken>();
const authAttempts = new Map<string, { count: number; resetAt: number }>();

const VALID_PROP_KINDS = new Set<StudioPropKind>([
  'wall', 'ramp', 'floor', 'tower', 'crate', 'chest', 'launch_pad',
  'target', 'spawn_blue', 'spawn_red', 'flag_blue', 'flag_red',
  'tree', 'rock', 'upgrade_bench',
]);

function defaultTournaments(): TournamentInfo[] {
  const now = Date.now();
  return [
    {
      id: 'tour_aurora_cup',
      name: 'Taça Convergência Aurora (Solo)',
      modeId: 'arena',
      region: 'Europa / Local',
      isPrivate: false,
      status: 'open',
      startsAtIso: new Date(now + 1000 * 60 * 60 * 6).toISOString(),
      prizeLabel: 'Título Campeão + Troféu Digital + 5 FC/Vitória',
      minDivision: 'Bronze',
      createdBy: 'FORTDAY Competitivo',
      participants: [],
    },
    {
      id: 'tour_box_masters',
      name: 'Mestres de Box Fights',
      modeId: 'box_fights',
      region: 'Europa / Local',
      isPrivate: false,
      status: 'active',
      startsAtIso: new Date(now - 1000 * 60 * 30).toISOString(),
      prizeLabel: 'Medalha Oficial + Destaque no Hall of Fame',
      minDivision: 'Bronze',
      createdBy: 'FORTDAY Competitivo',
      participants: [],
    },
    {
      id: 'tour_zone_elite',
      name: 'Circuito Zone Wars Semanal',
      modeId: 'zone_wars',
      region: 'Europa / Local',
      isPrivate: false,
      status: 'open',
      startsAtIso: new Date(now + 1000 * 60 * 60 * 24).toISOString(),
      prizeLabel: 'Pontos Ranked 1.5× + Banner Sazonal',
      minDivision: 'Silver',
      createdBy: 'FORTDAY Competitivo',
      participants: [],
    },
  ];
}

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
}

function migrateUser(raw: Partial<StoredUser> & { credits?: number }): StoredUser {
  const fc = typeof raw.fortCoins === 'number' ? raw.fortCoins : typeof raw.credits === 'number' ? raw.credits : 0;
  return {
    id: raw.id ?? crypto.randomUUID(),
    playerCode: raw.playerCode ?? `FD-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
    username: raw.username ?? 'Jogador',
    usernameLower: (raw.username ?? 'jogador').toLowerCase(),
    email: raw.email ?? '',
    emailLower: (raw.email ?? '').toLowerCase(),
    salt: raw.salt ?? '',
    passwordHash: raw.passwordHash ?? '',
    resetCodeHash: raw.resetCodeHash,
    resetExpiresAt: raw.resetExpiresAt,
    xp: typeof raw.xp === 'number' ? raw.xp : 0,
    fortCoins: fc,
    rankPoints: typeof raw.rankPoints === 'number' ? raw.rankPoints : 0,
    peakRankPoints: typeof raw.peakRankPoints === 'number' ? raw.peakRankPoints : (raw.rankPoints ?? 0),
    fairPlayScore: typeof raw.fairPlayScore === 'number' ? raw.fairPlayScore : 100,
    clanId: raw.clanId,
    seasonPassUnlocked: raw.seasonPassUnlocked ?? true,
    bio: raw.bio ?? '',
    stats: {
      matches: raw.stats?.matches ?? 0,
      wins: raw.stats?.wins ?? 0,
      eliminations: raw.stats?.eliminations ?? 0,
      damageDealt: raw.stats?.damageDealt ?? 0,
      survivalSec: raw.stats?.survivalSec ?? 0,
      chestsOpened: raw.stats?.chestsOpened ?? 0,
      buildsPlaced: raw.stats?.buildsPlaced ?? 0,
      bestElims: raw.stats?.bestElims ?? 0,
      bestDamage: raw.stats?.bestDamage ?? 0,
      headshots: raw.stats?.headshots ?? 0,
      trainingHits: raw.stats?.trainingHits ?? 0,
      weaponKills: raw.stats?.weaponKills ?? {},
      byMode: raw.stats?.byMode ?? {},
    },
    ownedSkins: raw.ownedSkins?.length ? raw.ownedSkins : ['vanguard_sol', 'sentinel_cobalt'],
    ownedBackBlings: raw.ownedBackBlings?.length ? raw.ownedBackBlings : ['bb_pack_sol'],
    ownedGliders: raw.ownedGliders?.length ? raw.ownedGliders : ['asa_aurora'],
    ownedPickaxes: raw.ownedPickaxes?.length ? raw.ownedPickaxes : ['picareta_solar'],
    ownedWraps: raw.ownedWraps?.length ? raw.ownedWraps : ['wrap_tatico'],
    ownedEmotes: raw.ownedEmotes?.length ? raw.ownedEmotes : ['em_aceno'],
    ownedTrails: raw.ownedTrails?.length ? raw.ownedTrails : ['tr_brisa'],
    ownedLobbyBgs: raw.ownedLobbyBgs?.length ? raw.ownedLobbyBgs : ['bg_aurora'],
    ownedMusic: raw.ownedMusic?.length ? raw.ownedMusic : ['mus_aurora'],
    ownedBanners: raw.ownedBanners?.length ? raw.ownedBanners : ['bn_sol'],
    ownedVictoryFx: raw.ownedVictoryFx?.length ? raw.ownedVictoryFx : ['vfx_ouro'],
    unlockedTitles: raw.unlockedTitles?.length ? raw.unlockedTitles : ['Recruta Aurora'],
    medals: raw.medals ?? {},
    customSkins: Array.isArray(raw.customSkins) ? raw.customSkins : [],
    presets: Array.isArray(raw.presets) ? raw.presets : [],
    equipped: {
      skinId: raw.equipped?.skinId ?? 'vanguard_sol',
      skinStyleId: raw.equipped?.skinStyleId,
      backBlingId: raw.equipped?.backBlingId ?? 'bb_pack_sol',
      gliderId: raw.equipped?.gliderId ?? 'asa_aurora',
      pickaxeId: raw.equipped?.pickaxeId ?? 'picareta_solar',
      wrapId: raw.equipped?.wrapId ?? 'wrap_tatico',
      emoteId: raw.equipped?.emoteId ?? 'em_aceno',
      emoteWheel: raw.equipped?.emoteWheel?.length ? raw.equipped.emoteWheel : ['em_aceno'],
      trailId: raw.equipped?.trailId ?? 'tr_brisa',
      lobbyBgId: raw.equipped?.lobbyBgId ?? 'bg_aurora',
      musicId: raw.equipped?.musicId ?? 'mus_aurora',
      bannerId: raw.equipped?.bannerId ?? 'bn_sol',
      victoryFxId: raw.equipped?.victoryFxId ?? 'vfx_ouro',
      title: raw.equipped?.title ?? 'Recruta Aurora',
    },
    quests: raw.quests?.length ? raw.quests : QUESTS.map((q) => ({ id: q.id, current: 0, claimed: false })),
    claimedPassTiers: Array.isArray(raw.claimedPassTiers) ? raw.claimedPassTiers : [],
    claimedMatchTokens: Array.isArray(raw.claimedMatchTokens) ? raw.claimedMatchTokens.slice(-200) : [],
    friends: Array.isArray(raw.friends) ? raw.friends : [],
    history: Array.isArray(raw.history) ? raw.history : [],
    transactions: Array.isArray(raw.transactions) ? raw.transactions : [],
    savedSettings: raw.savedSettings,
  };
}

function loadDb(): DbShape {
  ensureDataDir();
  if (!fs.existsSync(DB_PATH)) {
    return { users: [], clans: [], tournaments: defaultTournaments(), studioMaps: [], reports: [] };
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(DB_PATH, 'utf8')) as Partial<DbShape>;
    return {
      users: Array.isArray(parsed.users) ? parsed.users.map(migrateUser) : [],
      clans: Array.isArray(parsed.clans) ? parsed.clans : [],
      tournaments: Array.isArray(parsed.tournaments) && parsed.tournaments.length ? parsed.tournaments : defaultTournaments(),
      studioMaps: Array.isArray(parsed.studioMaps) ? parsed.studioMaps : [],
      reports: Array.isArray(parsed.reports) ? parsed.reports : [],
    };
  } catch {
    return { users: [], clans: [], tournaments: defaultTournaments(), studioMaps: [], reports: [] };
  }
}

function saveDb(d: DbShape): void {
  ensureDataDir();
  const resolved = path.resolve(DATA_DIR, `fortday-db.${process.pid}.tmp`);
  if (!resolved.startsWith(DATA_DIR + path.sep)) return;
  fs.writeFileSync(resolved, JSON.stringify(d, null, 2), 'utf8');
  fs.renameSync(resolved, DB_PATH);
}

const db: DbShape = loadDb();

function hashPassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function safeEqualHex(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'hex');
  const bufB = Buffer.from(b, 'hex');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function issueSession(userId: string): string {
  const rawToken = crypto.randomBytes(32).toString('hex');
  sessions.set(hashToken(rawToken), { userId, expiresAt: Date.now() + SESSION_TTL_MS });
  return rawToken;
}

function getAuthenticatedUser(req: express.Request): StoredUser | null {
  const header = req.header('authorization');
  if (!header || !header.startsWith('Bearer ')) return null;
  const rawToken = header.slice(7).trim();
  if (!rawToken || rawToken.length > 128) return null;
  const rec = sessions.get(hashToken(rawToken));
  if (!rec) return null;
  if (rec.expiresAt < Date.now()) {
    sessions.delete(hashToken(rawToken));
    return null;
  }
  return db.users.find((u) => u.id === rec.userId) ?? null;
}

function recordTransaction(user: StoredUser, amount: number, reason: string, matchId?: string): void {
  user.fortCoins = Math.max(0, user.fortCoins + amount);
  const tx: FcTransaction = {
    id: crypto.randomUUID(),
    dateIso: new Date().toISOString(),
    amount,
    reason,
    matchId,
    balanceAfter: user.fortCoins,
  };
  user.transactions.unshift(tx);
  if (user.transactions.length > 80) user.transactions.length = 80;
}

function toPublicProfile(user: StoredUser, onlineUsernames?: Set<string>): UserProfile {
  const lvl = computeLevelFromXp(user.xp);
  const clan = user.clanId ? db.clans.find((c) => c.id === user.clanId) : undefined;
  return {
    id: user.id,
    playerCode: user.playerCode,
    username: user.username,
    email: user.email,
    isGuest: false,
    xp: user.xp,
    level: lvl.level,
    credits: user.fortCoins,
    fortCoins: user.fortCoins,
    rankPoints: user.rankPoints,
    rankDivision: computeRankDivision(user.rankPoints),
    peakRankPoints: user.peakRankPoints,
    fairPlayScore: user.fairPlayScore,
    clanId: clan?.id,
    clanTag: clan?.tag,
    seasonPassUnlocked: user.seasonPassUnlocked,
    bio: user.bio,
    stats: {
      ...user.stats,
      weaponKills: { ...user.stats.weaponKills },
      byMode: { ...user.stats.byMode },
    },
    ownedSkins: [...user.ownedSkins],
    ownedBackBlings: [...user.ownedBackBlings],
    ownedGliders: [...user.ownedGliders],
    ownedPickaxes: [...user.ownedPickaxes],
    ownedWraps: [...user.ownedWraps],
    ownedEmotes: [...user.ownedEmotes],
    ownedTrails: [...user.ownedTrails],
    ownedLobbyBgs: [...user.ownedLobbyBgs],
    ownedMusic: [...user.ownedMusic],
    ownedBanners: [...user.ownedBanners],
    ownedVictoryFx: [...user.ownedVictoryFx],
    unlockedTitles: [...user.unlockedTitles],
    medals: { ...user.medals },
    customSkins: user.customSkins.map((s) => ({ ...s })),
    presets: user.presets.map((p) => ({ ...p, equipped: { ...p.equipped } })),
    equipped: { ...user.equipped, emoteWheel: [...user.equipped.emoteWheel] },
    quests: user.quests.map((q) => ({ ...q })),
    claimedPassTiers: [...user.claimedPassTiers],
    friends: user.friends.map((f) => ({ ...f, online: onlineUsernames?.has(f.username.toLowerCase()) ?? false })),
    history: user.history.slice(0, 30),
    transactions: user.transactions.slice(0, 50),
    savedSettings: user.savedSettings,
  };
}

function checkRateLimit(key: string, maxPerMin = 30): boolean {
  const now = Date.now();
  const entry = authAttempts.get(key);
  if (!entry || entry.resetAt < now) {
    authAttempts.set(key, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  entry.count += 1;
  return entry.count <= maxPerMin;
}

function generatePlayerCode(): string {
  for (let i = 0; i < 20; i++) {
    const code = `FD-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    if (!db.users.some((u) => u.playerCode === code)) return code;
  }
  return `FD-${Date.now().toString(36).toUpperCase()}`;
}

function isValidUsername(name: string): boolean {
  return /^[a-zA-Z0-9_.-]{3,18}$/.test(name);
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) && email.length <= 120;
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '128kb' }));

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // Track live WebSocket peers for honest online status & party invites
  type RoomPeer = {
    peerId: string;
    roomCode: string;
    username: string;
    skinId: string;
    ws: WebSocket;
    state: Record<string, unknown>;
  };
  const rooms = new Map<string, Map<string, RoomPeer>>();
  const getOnlineNames = (): Set<string> => {
    const set = new Set<string>();
    for (const m of rooms.values()) {
      for (const p of m.values()) set.add(p.username.toLowerCase());
    }
    return set;
  };

  // --- Auth Routes ---
  app.post('/api/auth/register', (req, res) => {
    const ip = req.ip ?? 'unknown';
    if (!checkRateLimit(`reg:${ip}`, 20)) {
      res.status(429).json({ error: 'Demasiadas tentativas. Tenta novamente dentro de um minuto.' });
      return;
    }
    const username = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
    const email = typeof req.body?.email === 'string' ? req.body.email.trim() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!isValidUsername(username) || !moderateText(username).ok) {
      res.status(400).json({ error: 'Nome de jogador inválido (3–18 caracteres, sem termos bloqueados).' });
      return;
    }
    if (!isValidEmail(email)) {
      res.status(400).json({ error: 'Indica um endereço de email válido.' });
      return;
    }
    if (password.length < 6 || password.length > 100) {
      res.status(400).json({ error: 'A palavra-passe deve ter pelo menos 6 caracteres.' });
      return;
    }

    const uLower = username.toLowerCase();
    const eLower = email.toLowerCase();
    if (db.users.some((u) => u.usernameLower === uLower)) {
      res.status(409).json({ error: 'Este nome de jogador já está em uso.' });
      return;
    }
    if (db.users.some((u) => u.emailLower === eLower)) {
      res.status(409).json({ error: 'Já existe uma conta registada com este email.' });
      return;
    }

    const salt = crypto.randomBytes(16).toString('hex');
    const newUser = migrateUser({
      id: crypto.randomUUID(),
      playerCode: generatePlayerCode(),
      username,
      email,
      salt,
      passwordHash: hashPassword(password, salt),
      xp: 0,
      fortCoins: 0,
    });
    recordTransaction(newUser, 0, 'Conta criada — ganha 5 FC por cada Victory Royale verificada');

    db.users.push(newUser);
    saveDb(db);
    const token = issueSession(newUser.id);
    res.status(201).json({ token, profile: toPublicProfile(newUser, getOnlineNames()) });
  });

  app.post('/api/auth/login', (req, res) => {
    const ip = req.ip ?? 'unknown';
    if (!checkRateLimit(`login:${ip}`, 25)) {
      res.status(429).json({ error: 'Demasiadas tentativas. Aguarda um momento.' });
      return;
    }
    const identifier = typeof req.body?.identifier === 'string' ? req.body.identifier.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!identifier || !password) {
      res.status(400).json({ error: 'Preenche o utilizador/email e a palavra-passe.' });
      return;
    }
    const user = db.users.find((u) => u.usernameLower === identifier || u.emailLower === identifier);
    if (!user || !safeEqualHex(hashPassword(password, user.salt), user.passwordHash)) {
      res.status(401).json({ error: 'Credenciais inválidas.' });
      return;
    }
    const token = issueSession(user.id);
    res.json({ token, profile: toPublicProfile(user, getOnlineNames()) });
  });

  app.post('/api/auth/logout', (req, res) => {
    const header = req.header('authorization');
    if (header?.startsWith('Bearer ')) {
      sessions.delete(hashToken(header.slice(7).trim()));
    }
    res.json({ ok: true });
  });

  app.post('/api/auth/reset-request', (req, res) => {
    const ip = req.ip ?? 'unknown';
    if (!checkRateLimit(`rst:${ip}`, 10)) {
      res.status(429).json({ error: 'Demasiados pedidos de recuperação.' });
      return;
    }
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    if (!isValidEmail(email)) { res.status(400).json({ error: 'Indica um email válido.' }); return; }
    const user = db.users.find((u) => u.emailLower === email);
    if (!user) { res.status(404).json({ error: 'Nenhuma conta encontrada com esse email.' }); return; }
    const code = crypto.randomInt(100000, 999999).toString();
    user.resetCodeHash = hashToken(code);
    user.resetExpiresAt = Date.now() + 10 * 60_000;
    saveDb(db);
    res.json({
      ok: true,
      localDevNotice: 'Sem serviço SMTP externo configurado. Código de verificação temporário gerado localmente (válido 10 min).',
      localCode: code,
    });
  });

  app.post('/api/auth/reset-confirm', (req, res) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
    if (!isValidEmail(email) || !/^\d{6}$/.test(code)) {
      res.status(400).json({ error: 'Email ou código de 6 dígitos inválido.' });
      return;
    }
    if (newPassword.length < 6 || newPassword.length > 100) {
      res.status(400).json({ error: 'A nova palavra-passe deve ter pelo menos 6 caracteres.' });
      return;
    }
    const user = db.users.find((u) => u.emailLower === email);
    if (!user || !user.resetCodeHash || !user.resetExpiresAt || user.resetExpiresAt < Date.now()) {
      res.status(400).json({ error: 'Código expirado ou inválido.' });
      return;
    }
    if (!safeEqualHex(hashToken(code), user.resetCodeHash)) {
      res.status(400).json({ error: 'Código incorreto.' });
      return;
    }
    const salt = crypto.randomBytes(16).toString('hex');
    user.salt = salt;
    user.passwordHash = hashPassword(newPassword, salt);
    delete user.resetCodeHash;
    delete user.resetExpiresAt;
    saveDb(db);
    res.json({ ok: true });
  });

  // --- Protected Profile, Settings, Cosmetics, Skin Creator & Presets ---
  app.get('/api/profile', (req, res) => {
    const user = getAuthenticatedUser(req);
    if (!user) { res.status(401).json({ error: 'Sessão não iniciada.' }); return; }
    res.json({ profile: toPublicProfile(user, getOnlineNames()) });
  });

  app.post('/api/profile/bio', (req, res) => {
    const user = getAuthenticatedUser(req);
    if (!user) { res.status(401).json({ error: 'Sessão não iniciada.' }); return; }
    const raw = typeof req.body?.bio === 'string' ? req.body.bio.slice(0, 120) : '';
    const mod = moderateText(raw);
    if (!mod.ok) { res.status(400).json({ error: mod.reason }); return; }
    user.bio = mod.sanitized;
    saveDb(db);
    res.json({ profile: toPublicProfile(user, getOnlineNames()) });
  });

  app.post('/api/profile/settings', (req, res) => {
    const user = getAuthenticatedUser(req);
    if (!user) { res.status(401).json({ error: 'Sessão não iniciada.' }); return; }
    const s = req.body?.settings;
    if (!s || typeof s !== 'object') { res.status(400).json({ error: 'Definições inválidas.' }); return; }
    user.savedSettings = s as GameSettings;
    saveDb(db);
    res.json({ ok: true, profile: toPublicProfile(user, getOnlineNames()) });
  });

  const handleCosmeticsEquip = (req: express.Request, res: express.Response) => {
    const user = getAuthenticatedUser(req);
    if (!user) { res.status(401).json({ error: 'Sessão não iniciada.' }); return; }
    const b = req.body ?? {};
    const validSkin = (id: string) => user.ownedSkins.includes(id) || user.customSkins.some((cs) => cs.id === id);
    if (typeof b.skinId === 'string' && validSkin(b.skinId)) user.equipped.skinId = b.skinId;
    if (typeof b.skinStyleId === 'string' && b.skinStyleId.length <= 24) user.equipped.skinStyleId = b.skinStyleId;
    if (typeof b.backBlingId === 'string' && user.ownedBackBlings.includes(b.backBlingId)) user.equipped.backBlingId = b.backBlingId;
    if (typeof b.gliderId === 'string' && user.ownedGliders.includes(b.gliderId)) user.equipped.gliderId = b.gliderId;
    if (typeof b.pickaxeId === 'string' && user.ownedPickaxes.includes(b.pickaxeId)) user.equipped.pickaxeId = b.pickaxeId;
    if (typeof b.wrapId === 'string' && user.ownedWraps.includes(b.wrapId)) user.equipped.wrapId = b.wrapId;
    if (typeof b.emoteId === 'string' && user.ownedEmotes.includes(b.emoteId)) user.equipped.emoteId = b.emoteId;
    if (Array.isArray(b.emoteWheel)) {
      user.equipped.emoteWheel = b.emoteWheel.filter((e: unknown) => typeof e === 'string' && user.ownedEmotes.includes(e)).slice(0, 6);
    }
    if (typeof b.trailId === 'string' && user.ownedTrails.includes(b.trailId)) user.equipped.trailId = b.trailId;
    if (typeof b.lobbyBgId === 'string' && user.ownedLobbyBgs.includes(b.lobbyBgId)) user.equipped.lobbyBgId = b.lobbyBgId;
    if (typeof b.musicId === 'string' && user.ownedMusic.includes(b.musicId)) user.equipped.musicId = b.musicId;
    if (typeof b.bannerId === 'string' && user.ownedBanners.includes(b.bannerId)) user.equipped.bannerId = b.bannerId;
    if (typeof b.victoryFxId === 'string' && user.ownedVictoryFx.includes(b.victoryFxId)) user.equipped.victoryFxId = b.victoryFxId;
    if (typeof b.title === 'string' && user.unlockedTitles.includes(b.title)) user.equipped.title = b.title;
    saveDb(db);
    res.json({ profile: toPublicProfile(user, getOnlineNames()) });
  };
  app.post('/api/profile/cosmetics', handleCosmeticsEquip);
  app.put('/api/profile/cosmetics', handleCosmeticsEquip);

  // Skin Creator (controlled customization + content moderation)
  app.post('/api/profile/custom-skin', (req, res) => {
    const user = getAuthenticatedUser(req);
    if (!user) { res.status(401).json({ error: 'Inicia sessão para guardar skins personalizadas.' }); return; }
    if (user.customSkins.length >= 6) {
      res.status(400).json({ error: 'Limite de 6 skins personalizadas atingido. Remove uma primeiro.' });
      return;
    }
    const b = req.body ?? {};
    const nameRaw = typeof b.name === 'string' ? b.name.slice(0, 22) : '';
    const mod = moderateText(nameRaw);
    if (!mod.ok || mod.sanitized.length < 3) {
      res.status(400).json({ error: mod.reason || 'Nome deve ter entre 3 e 22 caracteres.' });
      return;
    }
    const primary = isValidHexColor(b.primary) ? b.primary : '#1e3a5f';
    const secondary = isValidHexColor(b.secondary) ? b.secondary : '#f5b800';
    const accent = isValidHexColor(b.accent) ? b.accent : '#38bdf8';
    const visor = isValidHexColor(b.visor) ? b.visor : '#22d3ee';
    const skinTone = isValidHexColor(b.skinTone) ? b.skinTone : '#d9a482';
    const allowedHelmets = ['visor', 'hood', 'crest', 'bandana', 'helm', 'cap', 'crown'] as const;
    const helmetStyle = allowedHelmets.includes(b.helmetStyle) ? b.helmetStyle : 'visor';

    const skin: SkinDef = {
      id: `custom_${crypto.randomBytes(4).toString('hex')}`,
      name: mod.sanitized,
      collection: 'Streetwear',
      rarity: 'epic',
      price: 0,
      unlockSource: 'custom',
      primary,
      secondary,
      accent,
      visor,
      skinTone,
      hair: '#1e293b',
      helmetStyle,
      hasCape: Boolean(b.hasCape),
      tagline: `Criada por ${user.username} no Skin Creator.`,
    };
    user.customSkins.push(skin);
    user.ownedSkins.push(skin.id);
    user.equipped.skinId = skin.id;
    saveDb(db);
    res.status(201).json({ profile: toPublicProfile(user, getOnlineNames()), skin });
  });

  app.delete('/api/profile/custom-skin/:id', (req, res) => {
    const user = getAuthenticatedUser(req);
    if (!user) { res.status(401).json({ error: 'Sessão não iniciada.' }); return; }
    const id = req.params.id;
    user.customSkins = user.customSkins.filter((s) => s.id !== id);
    user.ownedSkins = user.ownedSkins.filter((s) => s !== id);
    if (user.equipped.skinId === id) user.equipped.skinId = 'vanguard_sol';
    saveDb(db);
    res.json({ profile: toPublicProfile(user, getOnlineNames()) });
  });

  // Locker Loadout Presets
  app.post('/api/profile/presets', (req, res) => {
    const user = getAuthenticatedUser(req);
    if (!user) { res.status(401).json({ error: 'Inicia sessão para guardar presets.' }); return; }
    if (user.presets.length >= 8) { res.status(400).json({ error: 'Máximo de 8 presets.' }); return; }
    const mod = moderateText(typeof req.body?.name === 'string' ? req.body.name.slice(0, 20) : '');
    if (!mod.ok || mod.sanitized.length < 2) {
      res.status(400).json({ error: mod.reason || 'Nome de preset inválido.' });
      return;
    }
    user.presets.push({
      id: crypto.randomUUID(),
      name: mod.sanitized,
      equipped: { ...user.equipped, emoteWheel: [...user.equipped.emoteWheel] },
    });
    saveDb(db);
    res.json({ profile: toPublicProfile(user, getOnlineNames()) });
  });

  app.delete('/api/profile/presets/:id', (req, res) => {
    const user = getAuthenticatedUser(req);
    if (!user) { res.status(401).json({ error: 'Sessão não iniciada.' }); return; }
    user.presets = user.presets.filter((p) => p.id !== req.params.id);
    saveDb(db);
    res.json({ profile: toPublicProfile(user, getOnlineNames()) });
  });

  // FORT COINS Item Shop (100% cosmetic, zero real-money payments, zero lootboxes)
  app.post('/api/profile/shop/buy', (req, res) => {
    const user = getAuthenticatedUser(req);
    if (!user) { res.status(401).json({ error: 'Inicia sessão para comprar na loja.' }); return; }
    const category = typeof req.body?.category === 'string' ? req.body.category : '';
    const itemId = typeof req.body?.itemId === 'string' ? req.body.itemId : '';

    const lookup: Record<string, { list: string[]; catalog: Array<{ id: string; name: string; price: number; unlockSource: string }> }> = {
      skin: { list: user.ownedSkins, catalog: SKINS },
      backbling: { list: user.ownedBackBlings, catalog: BACK_BLINGS },
      glider: { list: user.ownedGliders, catalog: GLIDERS },
      pickaxe: { list: user.ownedPickaxes, catalog: PICKAXES },
      wrap: { list: user.ownedWraps, catalog: WRAPS },
      emote: { list: user.ownedEmotes, catalog: EMOTES },
      trail: { list: user.ownedTrails, catalog: TRAILS },
      lobby_bg: { list: user.ownedLobbyBgs, catalog: LOBBY_BACKGROUNDS },
      music: { list: user.ownedMusic, catalog: MUSIC_TRACKS },
      banner: { list: user.ownedBanners, catalog: BANNERS },
      victory_fx: { list: user.ownedVictoryFx, catalog: VICTORY_FX },
    };

    const bucket = lookup[category];
    if (!bucket) { res.status(400).json({ error: 'Categoria inválida.' }); return; }
    const def = bucket.catalog.find((i) => i.id === itemId && i.unlockSource === 'shop');
    if (!def) { res.status(404).json({ error: 'Item indisponível na loja.' }); return; }
    if (bucket.list.includes(itemId)) { res.status(400).json({ error: 'Já possuis este cosmético.' }); return; }
    if (user.fortCoins < def.price) {
      res.status(400).json({ error: `FORT COINS insuficientes (precisas de ${def.price} FC). Ganha 5 FC por cada Victory Royale verificada!` });
      return;
    }
    bucket.list.push(itemId);
    recordTransaction(user, -def.price, `Compra na Loja: ${def.name}`);
    saveDb(db);
    res.json({ profile: toPublicProfile(user, getOnlineNames()) });
  });

  app.post('/api/profile/quests/claim', (req, res) => {
    const user = getAuthenticatedUser(req);
    if (!user) { res.status(401).json({ error: 'Sessão não iniciada.' }); return; }
    const questId = typeof req.body?.questId === 'string' ? req.body.questId : '';
    const def = QUESTS.find((q) => q.id === questId);
    if (!def) { res.status(404).json({ error: 'Missão não encontrada.' }); return; }
    const entry = user.quests.find((q) => q.id === questId);
    if (!entry || entry.claimed || entry.current < def.target) {
      res.status(400).json({ error: 'Missão ainda não concluída ou já resgatada.' });
      return;
    }
    entry.claimed = true;
    user.xp += def.xpReward;
    saveDb(db);
    res.json({ profile: toPublicProfile(user, getOnlineNames()) });
  });

  // 100-Tier Battle Pass Claim
  app.post('/api/profile/pass/claim', (req, res) => {
    const user = getAuthenticatedUser(req);
    if (!user) { res.status(401).json({ error: 'Sessão não iniciada.' }); return; }
    const tierNum = Number(req.body?.tier);
    const tier = BATTLE_PASS_TIERS.find((t) => t.tier === tierNum);
    if (!tier) { res.status(404).json({ error: 'Patamar inválido.' }); return; }
    if (user.claimedPassTiers.includes(tier.tier)) { res.status(400).json({ error: 'Recompensa já resgatada.' }); return; }
    if (user.xp < tier.xpRequired) { res.status(400).json({ error: 'XP insuficiente para este patamar.' }); return; }

    user.claimedPassTiers.push(tier.tier);
    const addUnique = (arr: string[], id?: string) => { if (id && !arr.includes(id)) arr.push(id); };
    if (tier.rewardType === 'fc' && tier.fcAmount) {
      recordTransaction(user, tier.fcAmount, `Passe de Batalha — Nível ${tier.tier}`);
    } else if (tier.rewardType === 'skin') addUnique(user.ownedSkins, tier.rewardId);
    else if (tier.rewardType === 'backbling') addUnique(user.ownedBackBlings, tier.rewardId);
    else if (tier.rewardType === 'glider') addUnique(user.ownedGliders, tier.rewardId);
    else if (tier.rewardType === 'pickaxe') addUnique(user.ownedPickaxes, tier.rewardId);
    else if (tier.rewardType === 'wrap') addUnique(user.ownedWraps, tier.rewardId);
    else if (tier.rewardType === 'emote') addUnique(user.ownedEmotes, tier.rewardId);
    else if (tier.rewardType === 'trail') addUnique(user.ownedTrails, tier.rewardId);
    else if (tier.rewardType === 'lobby_bg') addUnique(user.ownedLobbyBgs, tier.rewardId);
    else if (tier.rewardType === 'music') addUnique(user.ownedMusic, tier.rewardId);
    else if (tier.rewardType === 'banner') addUnique(user.ownedBanners, tier.rewardId);
    else if (tier.rewardType === 'victory_fx') addUnique(user.ownedVictoryFx, tier.rewardId);
    else if (tier.rewardType === 'title') addUnique(user.unlockedTitles, tier.rewardId);

    saveDb(db);
    res.json({ profile: toPublicProfile(user, getOnlineNames()) });
  });

  // Single-use Match Start Token (Anti-duplication for +5 FC Victory Royale rewards)
  app.post('/api/match/start', (req, res) => {
    const user = getAuthenticatedUser(req);
    if (!user) { res.status(401).json({ error: 'Sessão não iniciada.' }); return; }
    const rawMode = typeof req.body?.modeId === 'string' ? req.body.modeId : 'br_solo';
    const modeId: GameModeId = GAME_MODE_BY_ID[rawMode] ? (rawMode as GameModeId) : 'br_solo';
    const matchToken = crypto.randomBytes(16).toString('hex');
    pendingMatches.set(matchToken, { userId: user.id, modeId, issuedAt: Date.now(), consumed: false });
    // Prune stale tokens older than 2 hours
    if (pendingMatches.size > 2000) {
      const cutoff = Date.now() - 1000 * 60 * 120;
      for (const [k, v] of pendingMatches.entries()) {
        if (v.issuedAt < cutoff || v.consumed) pendingMatches.delete(k);
      }
    }
    res.json({ matchToken, modeId });
  });

  // Match Finish + Server-Verified Strictly +5 FC Victory Royale + Anti-Duplication
  app.post('/api/profile/match', (req, res) => {
    const user = getAuthenticatedUser(req);
    if (!user) { res.status(401).json({ error: 'Sessão não iniciada.' }); return; }
    const b = req.body ?? {};
    const matchToken = typeof b.matchToken === 'string' ? b.matchToken.trim() : '';

    // Prevent duplicate submission of same matchToken
    if (matchToken && user.claimedMatchTokens.includes(matchToken)) {
      res.status(409).json({ error: 'Recompensa desta partida já foi registada (proteção anti-duplicação).' });
      return;
    }

    const rawMode = typeof b.modeId === 'string' && GAME_MODE_BY_ID[b.modeId] ? (b.modeId as GameModeId) : 'br_solo';
    const modeDef = GAME_MODE_BY_ID[rawMode];
    const teamMode = b.teamMode === 'duos' || b.teamMode === 'squads' ? b.teamMode : modeDef.teamMode;
    const buildRules = b.buildRules === 'zero_build' ? 'zero_build' : modeDef.buildRules;
    const totalPlayers = Math.max(2, Math.min(100, Math.round(Number(b.totalPlayers) || 24)));
    const placement = Math.max(1, Math.min(totalPlayers, Math.round(Number(b.placement) || totalPlayers)));
    const victory = Boolean(b.victory) && placement === 1;
    const eliminations = Math.max(0, Math.min(60, Math.round(Number(b.eliminations) || 0)));
    const headshots = Math.max(0, Math.min(eliminations + 20, Math.round(Number(b.headshots) || 0)));
    const damageDealt = Math.max(0, Math.min(20000, Math.round(Number(b.damageDealt) || 0)));
    const survivalSec = Math.max(0, Math.min(2400, Math.round(Number(b.survivalSec) || 0)));
    const buildsPlaced = Math.max(0, Math.min(500, Math.round(Number(b.buildsPlaced) || 0)));
    const chestsOpened = Math.max(0, Math.min(100, Math.round(Number(b.chestsOpened) || 0)));
    const favoriteWeapon = typeof b.favoriteWeapon === 'string' ? b.favoriteWeapon.slice(0, 32) : 'Carabina Solari';

    // Verify matchToken for +5 FC Victory Royale reward
    let fcVerified = false;
    if (matchToken) {
      const pending = pendingMatches.get(matchToken);
      if (pending && pending.userId === user.id && !pending.consumed && Date.now() - pending.issuedAt >= 3000) {
        pending.consumed = true;
        fcVerified = true;
      }
      user.claimedMatchTokens.push(matchToken);
      if (user.claimedMatchTokens.length > 200) user.claimedMatchTokens.shift();
    }

    const reward = calculateMatchXp({
      modeId: rawMode,
      victory,
      placement,
      eliminations,
      survivalSec,
      chestsOpened,
      buildsPlaced,
      damageDealt,
    });

    // Strictly 5 FC ONLY if Victory Royale is eligible AND server token verified
    const fcAwarded = victory && modeDef.fcEligible && fcVerified ? VICTORY_ROYALE_FC_REWARD : 0;

    user.xp += reward.xp;
    user.rankPoints = Math.max(0, user.rankPoints + reward.rpDelta);
    if (user.rankPoints > user.peakRankPoints) user.peakRankPoints = user.rankPoints;

    if (fcAwarded > 0) {
      recordTransaction(user, fcAwarded, `Victory Royale verificada (${modeDef.shortName})`, matchToken);
    }

    user.stats.matches += 1;
    if (victory) user.stats.wins += 1;
    user.stats.eliminations += eliminations;
    user.stats.headshots += headshots;
    user.stats.damageDealt += damageDealt;
    user.stats.survivalSec += survivalSec;
    user.stats.buildsPlaced += buildsPlaced;
    user.stats.chestsOpened += chestsOpened;
    if (eliminations > user.stats.bestElims) user.stats.bestElims = eliminations;
    if (damageDealt > user.stats.bestDamage) user.stats.bestDamage = damageDealt;

    const prevMode = user.stats.byMode[rawMode] ?? { matches: 0, wins: 0, eliminations: 0, bestElims: 0 };
    user.stats.byMode[rawMode] = {
      matches: prevMode.matches + 1,
      wins: prevMode.wins + (victory ? 1 : 0),
      eliminations: prevMode.eliminations + eliminations,
      bestElims: Math.max(prevMode.bestElims, eliminations),
    };

    if (b.weaponKills && typeof b.weaponKills === 'object') {
      for (const [wName, cnt] of Object.entries(b.weaponKills as Record<string, unknown>)) {
        const clean = wName.slice(0, 32);
        const n = Math.max(0, Math.min(50, Math.round(Number(cnt) || 0)));
        if (n > 0) user.stats.weaponKills[clean] = (user.stats.weaponKills[clean] ?? 0) + n;
      }
    }

    const medals = computeMatchMedals({
      victory, eliminations, headshots, damageDealt, buildsPlaced, chestsOpened, survivalSec,
    });
    for (const m of medals) user.medals[m] = (user.medals[m] ?? 0) + 1;

    user.quests = updateQuestProgress(user.quests, {
      eliminations, chests: chestsOpened, builds: buildsPlaced, damage: damageDealt, survivalSec, placement, victory,
    });

    // Sync clan aggregate stats & tournament scores if enrolled
    if (user.clanId) {
      const clan = db.clans.find((c) => c.id === user.clanId);
      if (clan) {
        const mem = clan.members.find((m) => m.playerCode === user.playerCode);
        if (mem) { mem.rankPoints = user.rankPoints; mem.wins = user.stats.wins; }
        clan.totalWins = clan.members.reduce((s, m) => s + m.wins, 0);
        clan.totalRp = clan.members.reduce((s, m) => s + m.rankPoints, 0);
      }
    }
    for (const t of db.tournaments) {
      if (t.modeId === rawMode && t.status !== 'finished') {
        const part = t.participants.find((p) => p.playerCode === user.playerCode);
        if (part) {
          part.score += (victory ? 30 : placement <= 5 ? 12 : 2) + eliminations * 5;
          if (victory) part.wins += 1;
        }
      }
    }

    const record: MatchRecord = {
      id: matchToken || crypto.randomUUID(),
      dateIso: new Date().toISOString(),
      modeId: rawMode,
      teamMode,
      buildRules,
      placement,
      totalPlayers,
      eliminations,
      damageDealt,
      survivalSec,
      buildsPlaced,
      chestsOpened,
      victory,
      mvp: victory || eliminations >= 6,
      medals,
      xpEarned: reward.xp,
      fcEarned: fcAwarded,
      rpDelta: reward.rpDelta,
      favoriteWeapon,
    };
    user.history.unshift(record);
    if (user.history.length > 35) user.history.length = 35;
    saveDb(db);
    res.json({ profile: toPublicProfile(user, getOnlineNames()), record, fcVerified, fcAwarded });
  });

  // --- Friends ---
  app.post('/api/friends/add', (req, res) => {
    const user = getAuthenticatedUser(req);
    if (!user) { res.status(401).json({ error: 'Inicia sessão para adicionar amigos.' }); return; }
    const query = typeof req.body?.query === 'string' ? req.body.query.trim() : '';
    if (!query || query.length > 32) { res.status(400).json({ error: 'Indica um nome de jogador ou ID (ex: FD-A1B2C3).' }); return; }
    const target = db.users.find(
      (u) => u.usernameLower === query.toLowerCase() || u.playerCode.toUpperCase() === query.toUpperCase(),
    );
    if (!target) { res.status(404).json({ error: 'Jogador não encontrado neste servidor.' }); return; }
    if (target.id === user.id) { res.status(400).json({ error: 'Não podes adicionar-te a ti próprio.' }); return; }
    if (user.friends.some((f) => f.playerCode === target.playerCode)) { res.status(400).json({ error: 'Esse jogador já está na tua lista.' }); return; }
    user.friends.push({ playerCode: target.playerCode, username: target.username, addedAt: new Date().toISOString() });
    saveDb(db);
    res.json({ profile: toPublicProfile(user, getOnlineNames()) });
  });

  app.post('/api/friends/remove', (req, res) => {
    const user = getAuthenticatedUser(req);
    if (!user) { res.status(401).json({ error: 'Sessão não iniciada.' }); return; }
    const playerCode = typeof req.body?.playerCode === 'string' ? req.body.playerCode.trim() : '';
    user.friends = user.friends.filter((f) => f.playerCode !== playerCode);
    saveDb(db);
    res.json({ profile: toPublicProfile(user, getOnlineNames()) });
  });

  // --- Competitive: Leaderboards & Tournaments ---
  app.get('/api/competitive/leaderboard', (_req, res) => {
    const entries: LeaderboardEntry[] = db.users
      .map((u) => {
        const clan = u.clanId ? db.clans.find((c) => c.id === u.clanId) : undefined;
        return {
          rank: 0,
          playerCode: u.playerCode,
          username: u.username,
          rankPoints: u.rankPoints,
          division: computeRankDivision(u.rankPoints),
          wins: u.stats.wins,
          eliminations: u.stats.eliminations,
          level: computeLevelFromXp(u.xp).level,
          clanTag: clan?.tag,
          title: u.equipped.title,
          isBot: false,
        };
      })
      .sort((a, b) => b.rankPoints - a.rankPoints || b.wins - a.wins || b.eliminations - a.eliminations)
      .slice(0, 50)
      .map((e, i) => ({ ...e, rank: i + 1 }));
    res.json({
      entries,
      totalRegistered: db.users.length,
      scopeNote: 'Classificação real dos jogadores registados neste servidor local. Ranking mundial sincronizado requer base de dados global dedicada.',
    });
  });

  app.get('/api/tournaments', (_req, res) => {
    res.json({ tournaments: db.tournaments });
  });

  app.post('/api/tournaments/create', (req, res) => {
    const user = getAuthenticatedUser(req);
    if (!user) { res.status(401).json({ error: 'Inicia sessão para criar um torneio privado.' }); return; }
    if (!checkRateLimit(`tour:${user.id}`, 6)) { res.status(429).json({ error: 'Aguarda antes de criar outro torneio.' }); return; }
    const mod = moderateText(typeof req.body?.name === 'string' ? req.body.name.slice(0, 42) : '');
    if (!mod.ok || mod.sanitized.length < 4) {
      res.status(400).json({ error: mod.reason || 'Nome do torneio deve ter 4–42 caracteres.' });
      return;
    }
    const modeId: GameModeId = typeof req.body?.modeId === 'string' && GAME_MODE_BY_ID[req.body.modeId]
      ? (req.body.modeId as GameModeId) : 'arena';
    const isPrivate = Boolean(req.body?.isPrivate);
    const t: TournamentInfo = {
      id: crypto.randomUUID(),
      code: isPrivate ? `CUP-${crypto.randomBytes(2).toString('hex').toUpperCase()}` : undefined,
      name: mod.sanitized,
      modeId,
      region: 'Europa / Local',
      isPrivate,
      status: 'open',
      startsAtIso: new Date(Date.now() + 1000 * 60 * 15).toISOString(),
      prizeLabel: 'Torneio Comunitário · Glória & Hall of Fame',
      minDivision: 'Bronze',
      createdBy: user.username,
      participants: [{ playerCode: user.playerCode, username: user.username, score: 0, wins: 0 }],
    };
    db.tournaments.unshift(t);
    if (db.tournaments.length > 30) db.tournaments.length = 30;
    saveDb(db);
    res.status(201).json({ tournament: t, tournaments: db.tournaments });
  });

  app.post('/api/tournaments/join', (req, res) => {
    const user = getAuthenticatedUser(req);
    if (!user) { res.status(401).json({ error: 'Inicia sessão para inscrever-te.' }); return; }
    const id = typeof req.body?.tournamentId === 'string' ? req.body.tournamentId : '';
    const code = typeof req.body?.code === 'string' ? req.body.code.trim().toUpperCase() : '';
    const t = db.tournaments.find((x) => x.id === id || (code && x.code === code));
    if (!t) { res.status(404).json({ error: 'Torneio não encontrado.' }); return; }
    if (t.isPrivate && t.code && code !== t.code && !t.participants.some((p) => p.playerCode === user.playerCode)) {
      res.status(403).json({ error: 'Código de torneio privado incorreto.' });
      return;
    }
    if (!t.participants.some((p) => p.playerCode === user.playerCode)) {
      t.participants.push({ playerCode: user.playerCode, username: user.username, score: 0, wins: 0 });
      saveDb(db);
    }
    res.json({ tournament: t, tournaments: db.tournaments });
  });

  // --- Competitive Clans ---
  app.get('/api/clans', (_req, res) => {
    res.json({ clans: db.clans });
  });

  app.post('/api/clans/create', (req, res) => {
    const user = getAuthenticatedUser(req);
    if (!user) { res.status(401).json({ error: 'Inicia sessão para criar um clã.' }); return; }
    if (user.clanId) { res.status(400).json({ error: 'Já pertences a um clã. Sai primeiro.' }); return; }
    const nameMod = moderateText(typeof req.body?.name === 'string' ? req.body.name.slice(0, 24) : '');
    const tagRaw = typeof req.body?.tag === 'string' ? req.body.tag.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4) : '';
    const descMod = moderateText(typeof req.body?.description === 'string' ? req.body.description.slice(0, 90) : 'Clã competitivo de Battle Royale.');
    const color = isValidHexColor(req.body?.color) ? req.body.color : '#f5b800';

    if (!nameMod.ok || nameMod.sanitized.length < 3) { res.status(400).json({ error: nameMod.reason || 'Nome inválido (3–24).' }); return; }
    if (tagRaw.length < 2 || !moderateText(tagRaw).ok) { res.status(400).json({ error: 'Tag deve ter 2–4 letras/números.' }); return; }
    if (!descMod.ok) { res.status(400).json({ error: descMod.reason }); return; }
    if (db.clans.some((c) => c.tag === tagRaw || c.name.toLowerCase() === nameMod.sanitized.toLowerCase())) {
      res.status(409).json({ error: 'Nome ou tag de clã já existe.' });
      return;
    }
    const clan: ClanInfo = {
      id: crypto.randomUUID(),
      name: nameMod.sanitized,
      tag: tagRaw,
      color,
      description: descMod.sanitized || 'Clã competitivo FORTDAY.',
      leaderCode: user.playerCode,
      leaderName: user.username,
      members: [{ playerCode: user.playerCode, username: user.username, rankPoints: user.rankPoints, wins: user.stats.wins, role: 'leader' }],
      totalWins: user.stats.wins,
      totalRp: user.rankPoints,
      chat: [{ id: crypto.randomUUID(), sender: 'Sistema', text: `Clã [${tagRaw}] ${nameMod.sanitized} fundado por ${user.username}!`, at: new Date().toISOString() }],
    };
    db.clans.unshift(clan);
    user.clanId = clan.id;
    saveDb(db);
    res.status(201).json({ clan, clans: db.clans, profile: toPublicProfile(user, getOnlineNames()) });
  });

  app.post('/api/clans/join', (req, res) => {
    const user = getAuthenticatedUser(req);
    if (!user) { res.status(401).json({ error: 'Inicia sessão para entrar num clã.' }); return; }
    if (user.clanId) { res.status(400).json({ error: 'Já pertences a um clã.' }); return; }
    const clan = db.clans.find((c) => c.id === req.body?.clanId);
    if (!clan) { res.status(404).json({ error: 'Clã não encontrado.' }); return; }
    if (clan.members.length >= 30) { res.status(400).json({ error: 'Clã cheio (máx. 30 membros).' }); return; }
    clan.members.push({ playerCode: user.playerCode, username: user.username, rankPoints: user.rankPoints, wins: user.stats.wins, role: 'member' });
    clan.totalWins = clan.members.reduce((s, m) => s + m.wins, 0);
    clan.totalRp = clan.members.reduce((s, m) => s + m.rankPoints, 0);
    user.clanId = clan.id;
    saveDb(db);
    res.json({ clan, clans: db.clans, profile: toPublicProfile(user, getOnlineNames()) });
  });

  app.post('/api/clans/leave', (req, res) => {
    const user = getAuthenticatedUser(req);
    if (!user || !user.clanId) { res.status(400).json({ error: 'Não pertences a nenhum clã.' }); return; }
    const clan = db.clans.find((c) => c.id === user.clanId);
    if (clan) {
      clan.members = clan.members.filter((m) => m.playerCode !== user.playerCode);
      if (clan.members.length === 0) {
        db.clans = db.clans.filter((c) => c.id !== clan.id);
      } else {
        clan.totalWins = clan.members.reduce((s, m) => s + m.wins, 0);
        clan.totalRp = clan.members.reduce((s, m) => s + m.rankPoints, 0);
        if (clan.leaderCode === user.playerCode) {
          clan.members[0].role = 'leader';
          clan.leaderCode = clan.members[0].playerCode;
          clan.leaderName = clan.members[0].username;
        }
      }
    }
    delete user.clanId;
    saveDb(db);
    res.json({ clans: db.clans, profile: toPublicProfile(user, getOnlineNames()) });
  });

  app.post('/api/clans/chat', (req, res) => {
    const user = getAuthenticatedUser(req);
    if (!user || !user.clanId) { res.status(401).json({ error: 'Entra num clã para enviar mensagens.' }); return; }
    if (!checkRateLimit(`cchat:${user.id}`, 20)) { res.status(429).json({ error: 'Calma no chat!' }); return; }
    const clan = db.clans.find((c) => c.id === user.clanId);
    if (!clan) { res.status(404).json({ error: 'Clã não encontrado.' }); return; }
    const mod = moderateText(typeof req.body?.text === 'string' ? req.body.text.slice(0, 140) : '');
    if (!mod.ok || !mod.sanitized) { res.status(400).json({ error: mod.reason || 'Mensagem vazia.' }); return; }
    clan.chat.push({ id: crypto.randomUUID(), sender: user.username, text: mod.sanitized, at: new Date().toISOString() });
    if (clan.chat.length > 40) clan.chat.shift();
    saveDb(db);
    res.json({ clan, clans: db.clans });
  });

  // --- Fair-Play Reports / Moderation ---
  app.post('/api/moderation/report', (req, res) => {
    const user = getAuthenticatedUser(req);
    const ip = req.ip ?? 'unknown';
    if (!checkRateLimit(`rep:${user?.id ?? ip}`, 8)) { res.status(429).json({ error: 'Demasiadas denúncias.' }); return; }
    const targetType = ['player', 'map', 'clan'].includes(req.body?.targetType) ? req.body.targetType : 'player';
    const targetId = typeof req.body?.targetId === 'string' ? req.body.targetId.trim().slice(0, 48) : '';
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim().slice(0, 48) : '';
    const details = typeof req.body?.details === 'string' ? req.body.details.replace(/[<>]/g, '').trim().slice(0, 200) : '';
    if (!targetId || !reason) { res.status(400).json({ error: 'Indica o alvo e o motivo da denúncia.' }); return; }
    db.reports.unshift({
      id: crypto.randomUUID(),
      reporterCode: user?.playerCode ?? 'GUEST',
      targetType,
      targetId,
      reason,
      details,
      createdAt: new Date().toISOString(),
    });
    if (db.reports.length > 200) db.reports.length = 200;
    saveDb(db);
    res.status(201).json({ ok: true, message: 'Denúncia registada para análise de moderação e fair play.' });
  });

  // --- FORTDAY Studios (Creative Map Editor & Community Showcase) ---
  app.get('/api/studio/maps', (req, res) => {
    const user = getAuthenticatedUser(req);
    const all = [
      ...FEATURED_STUDIO_MAPS,
      ...db.studioMaps.filter((m) => m.published || (user && m.authorId === user.id)),
    ];
    res.json({ maps: all });
  });

  app.post('/api/studio/maps', (req, res) => {
    const user = getAuthenticatedUser(req);
    if (!user) { res.status(401).json({ error: 'Inicia sessão para guardar ou publicar mapas no FORTDAY Studios.' }); return; }
    const b = req.body ?? {};
    const titleMod = moderateText(typeof b.title === 'string' ? b.title.slice(0, 36) : '');
    const descMod = moderateText(typeof b.description === 'string' ? b.description.slice(0, 120) : '');
    if (!titleMod.ok || titleMod.sanitized.length < 3) {
      res.status(400).json({ error: titleMod.reason || 'Título do mapa deve ter 3–36 caracteres.' });
      return;
    }
    if (!descMod.ok) { res.status(400).json({ error: descMod.reason }); return; }

    const rawObjs = Array.isArray(b.objects) ? b.objects.slice(0, 180) : [];
    const objects: StudioObject[] = rawObjs
      .filter((o: unknown) => o && typeof o === 'object' && VALID_PROP_KINDS.has((o as StudioObject).kind))
      .map((o: StudioObject) => ({
        id: typeof o.id === 'string' ? o.id.slice(0, 20) : crypto.randomBytes(3).toString('hex'),
        kind: o.kind,
        gx: Math.max(-12, Math.min(12, Math.round(Number(o.gx) || 0))),
        gz: Math.max(-12, Math.min(12, Math.round(Number(o.gz) || 0))),
        gy: Math.max(0, Math.min(4, Math.round(Number(o.gy) || 0))),
        rot: ((Math.round(Number(o.rot) || 0) % 4) + 4) % 4,
      }));

    const r = b.rules ?? {};
    const validBase = ['creative', 'box_fights', 'zone_wars', 'tdm', 'ctf', 'build_1v1'];
    const validWeather = ['clear', 'rain', 'snow', 'fog', 'storm'];
    const validFloor = ['grass', 'concrete', 'sand', 'snow', 'volcanic'];
    const rules: StudioMap['rules'] = {
      baseMode: validBase.includes(r.baseMode) ? r.baseMode : 'creative',
      allowBuild: r.allowBuild !== false,
      startingMaterials: Math.max(0, Math.min(999, Math.round(Number(r.startingMaterials) || 500))),
      botCount: Math.max(0, Math.min(14, Math.round(Number(r.botCount) || 4))),
      stormEnabled: Boolean(r.stormEnabled),
      weather: validWeather.includes(r.weather) ? r.weather : 'clear',
      targetScore: Math.max(1, Math.min(30, Math.round(Number(r.targetScore) || 10))),
      floorTheme: validFloor.includes(r.floorTheme) ? r.floorTheme : 'concrete',
    };

    const existing = typeof b.id === 'string' ? db.studioMaps.find((m) => m.id === b.id && m.authorId === user.id) : undefined;
    const nowIso = new Date().toISOString();
    if (existing) {
      existing.title = titleMod.sanitized;
      existing.description = descMod.sanitized;
      existing.published = Boolean(b.published);
      existing.rules = rules;
      existing.objects = objects;
      existing.updatedAt = nowIso;
      saveDb(db);
      res.json({ map: existing });
      return;
    }

    const userMapCount = db.studioMaps.filter((m) => m.authorId === user.id).length;
    if (userMapCount >= 12) { res.status(400).json({ error: 'Limite de 12 mapas por criador atingido.' }); return; }

    const created: StudioMap = {
      id: crypto.randomUUID(),
      code: `FD-MAP-${crypto.randomBytes(2).toString('hex').toUpperCase()}`,
      title: titleMod.sanitized,
      description: descMod.sanitized || 'Mapa criado no FORTDAY Studios.',
      authorId: user.id,
      authorName: user.username,
      published: Boolean(b.published),
      likes: 0,
      plays: 0,
      createdAt: nowIso,
      updatedAt: nowIso,
      rules,
      objects,
    };
    db.studioMaps.unshift(created);
    if (!user.unlockedTitles.includes('Arquiteto Criativo')) user.unlockedTitles.push('Arquiteto Criativo');
    saveDb(db);
    res.status(201).json({ map: created });
  });

  app.delete('/api/studio/maps/:id', (req, res) => {
    const user = getAuthenticatedUser(req);
    if (!user) { res.status(401).json({ error: 'Sessão não iniciada.' }); return; }
    const idx = db.studioMaps.findIndex((m) => m.id === req.params.id && m.authorId === user.id);
    if (idx === -1) { res.status(404).json({ error: 'Mapa não encontrado ou sem permissão.' }); return; }
    db.studioMaps.splice(idx, 1);
    saveDb(db);
    res.json({ ok: true });
  });

  app.post('/api/studio/maps/:id/like', (req, res) => {
    const ip = req.ip ?? 'unknown';
    if (!checkRateLimit(`like:${ip}`, 20)) { res.status(429).json({ error: 'Demasiados pedidos.' }); return; }
    const m = db.studioMaps.find((x) => x.id === req.params.id);
    if (!m) { res.status(404).json({ error: 'Mapa comunitário não encontrado.' }); return; }
    m.likes += 1;
    saveDb(db);
    res.json({ likes: m.likes });
  });

  // --- Multiplayer Status ---
  app.get('/api/multiplayer/status', (_req, res) => {
    let totalOnline = 0;
    const activeRooms: Array<{ roomCode: string; players: number }> = [];
    for (const [code, map] of rooms.entries()) {
      if (map.size > 0) {
        totalOnline += map.size;
        activeRooms.push({ roomCode: code, players: map.size });
      }
    }
    res.json({
      wsAvailable: true,
      totalOnline,
      activeRooms,
      maxRoomCapacity: 16,
      targetBattleRoyaleCapacity: 100,
      voiceAvailable: false,
      note: 'Servidor WebSocket local de nó único (Beta). Matchmaking global de 100 jogadores e chat de voz seguro requerem infraestrutura dedicada externa (ex: Agones/Colyseus + WebRTC SFU/LiveKit + Redis).',
    });
  });

  // Mount Vite middleware in dev, or serve dist in prod
  const distDir = path.resolve(process.cwd(), 'dist');
  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(distDir);
  if (isProd) {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => res.sendFile(path.resolve(distDir, 'index.html')));
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({ server: { middlewareMode: true }, appType: 'spa' });
    app.use(vite.middlewares);
  }

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws/match', maxPayload: 8192 });
  const VALID_SKIN_IDS = new Set(SKINS.map((s) => s.id));

  function broadcastRoom(roomCode: string, senderId: string, payload: unknown): void {
    const room = rooms.get(roomCode);
    if (!room) return;
    const text = JSON.stringify(payload);
    for (const [id, peer] of room.entries()) {
      if (id !== senderId && peer.ws.readyState === WebSocket.OPEN) peer.ws.send(text);
    }
  }

  wss.on('connection', (ws) => {
    const peerId = crypto.randomUUID().slice(0, 8);
    let currentPeer: RoomPeer | null = null;

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(String(raw));
        if (!msg || typeof msg.type !== 'string') return;
        if (msg.type === 'join') {
          const roomCode = (typeof msg.roomCode === 'string' ? msg.roomCode.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 12) : '') || 'AURORA-1';
          const username = typeof msg.username === 'string' ? msg.username.replace(/[^a-zA-Z0-9_ .-]/g, '').slice(0, 18) : `Jogador_${peerId.slice(0, 4)}`;
          const skinId = typeof msg.skinId === 'string' && VALID_SKIN_IDS.has(msg.skinId) ? msg.skinId : 'vanguard_sol';
          if (!rooms.has(roomCode)) rooms.set(roomCode, new Map());
          const room = rooms.get(roomCode)!;
          if (room.size >= 16) {
            ws.send(JSON.stringify({ type: 'error', message: 'Sala cheia (máx. 16 jogadores reais).' }));
            return;
          }
          currentPeer = { peerId, roomCode, username, skinId, ws, state: {} };
          room.set(peerId, currentPeer);
          const peers = [...room.values()].filter((p) => p.peerId !== peerId).map((p) => ({ peerId: p.peerId, username: p.username, skinId: p.skinId, ...p.state }));
          ws.send(JSON.stringify({ type: 'welcome', peerId, roomCode, peers }));
          broadcastRoom(roomCode, peerId, { type: 'peer_join', peerId, username, skinId });
        } else if (msg.type === 'state' && currentPeer) {
          const clampNum = (v: unknown, min: number, max: number) => Math.max(min, Math.min(max, typeof v === 'number' && Number.isFinite(v) ? v : 0));
          currentPeer.state = {
            x: clampNum(msg.x, -300, 300), y: clampNum(msg.y, -20, 220), z: clampNum(msg.z, -300, 300),
            yaw: clampNum(msg.yaw, -10, 10), pitch: clampNum(msg.pitch, -2, 2),
            crouching: Boolean(msg.crouching),
            dropPhase: ['carrier', 'skydive', 'glider', 'ground'].includes(msg.dropPhase) ? msg.dropPhase : 'ground',
            weaponCategory: typeof msg.weaponCategory === 'string' ? msg.weaponCategory.slice(0, 12) : 'ar',
            hp: clampNum(msg.hp, 0, 100), shield: clampNum(msg.shield, 0, 100), alive: Boolean(msg.alive),
          };
          broadcastRoom(currentPeer.roomCode, peerId, { type: 'peer_state', peerId, username: currentPeer.username, skinId: currentPeer.skinId, ...currentPeer.state });
        } else if (msg.type === 'chat' && currentPeer) {
          const mod = moderateText(typeof msg.text === 'string' ? msg.text.slice(0, 120) : '');
          if (mod.ok && mod.sanitized) {
            broadcastRoom(currentPeer.roomCode, peerId, { type: 'chat', peerId, sender: currentPeer.username, text: mod.sanitized, at: new Date().toISOString() });
          }
        } else if ((msg.type === 'build' || msg.type === 'shot' || msg.type === 'loot_opened') && currentPeer) {
          broadcastRoom(currentPeer.roomCode, peerId, { ...msg, peerId, username: currentPeer.username });
        }
      } catch { /* ignore malformed packet */ }
    });

    ws.on('close', () => {
      if (!currentPeer) return;
      const room = rooms.get(currentPeer.roomCode);
      if (room) {
        room.delete(peerId);
        broadcastRoom(currentPeer.roomCode, peerId, { type: 'peer_leave', peerId });
        if (room.size === 0) rooms.delete(currentPeer.roomCode);
      }
    });
  });

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`FORTDAY server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start FORTDAY server:', err);
  process.exit(1);
});
