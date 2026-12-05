import { useEffect, useState } from 'react';
import {
  CloudRain,
  Coins,
  Crown,
  Film,
  Music,
  RotateCw,
  Save,
  Sliders,
  Sparkles,
  Sun,
  Swords,
  User,
  VolumeX,
  Cpu,
} from 'lucide-react';
import {
  DEFAULT_KEYBINDS,
  DEFAULT_SETTINGS,
  formatKeyCode,
  GAME_MODE_BY_ID,
  QUESTS,
} from '../game/catalog';
import { GRAPHICS_PROFILES, type NextGenProfileId } from '../game/nextGen';
import { computeLevelFromXp } from '../game/rules';
import type {
  CrosshairStyle,
  EquippedCosmetics,
  GameModeId,
  GameSettings,
  Keybinds,
  LiveEventDef,
  LobbyBgDef,
  LobbyTab,
  MatchConfig,
  ShopCategory,
  SkinDef,
  StudioMap,
  UserProfile,
  WeatherType,
} from '../game/types';
import { CompetePanel, SocialPanel, TvEventsPanel } from './CompetitiveSocialHub';
import { FortdayLogo } from './FortdayLogo';
import { BattlePassPanel, LockerPanel, ShopPanel } from './LockerShopPass';
import { StudioEditor } from './StudioEditor';

const TABS: Array<{ id: LobbyTab; label: string }> = [
  { id: 'play', label: 'Jogar' },
  { id: 'locker', label: 'Cacifo' },
  { id: 'shop', label: 'Loja' },
  { id: 'pass', label: 'Passe' },
  { id: 'quests', label: 'Missões' },
  { id: 'compete', label: 'Competir' },
  { id: 'studio', label: 'Estúdio' },
  { id: 'friends', label: 'Comunidade' },
  { id: 'career', label: 'Carreira' },
  { id: 'tv', label: 'TV' },
  { id: 'settings', label: 'Definições' },
];

const KEYBIND_LABELS: Array<{ key: keyof Keybinds; label: string }> = [
  { key: 'buildToggle', label: 'Alternar Construção' },
  { key: 'wall', label: 'Parede' },
  { key: 'floor', label: 'Piso' },
  { key: 'ramp', label: 'Escada' },
  { key: 'roof', label: 'Telhado' },
  { key: 'editBuild', label: 'Editar Estrutura' },
  { key: 'switchMaterial', label: 'Trocar Material' },
  { key: 'interact', label: 'Interagir / Veículos / Reviver' },
  { key: 'reload', label: 'Recarregar' },
  { key: 'crouch', label: 'Agachar / Deslizar' },
  { key: 'pickaxe', label: 'Picareta' },
  { key: 'inventory', label: 'Inventário' },
  { key: 'map', label: 'Mapa' },
  { key: 'inspect', label: 'Inspecionar Arma' },
  { key: 'emote', label: 'Emote' },
  { key: 'drone', label: 'Drone de Reconhecimento' },
  { key: 'photoMode', label: 'Modo Foto' },
];

const CADENCE_LABELS: Record<string, string> = {
  daily: 'Diária',
  weekly: 'Semanal',
  season: 'Temporada',
  squad: 'Equipa',
};

type SettingsSub = 'graphics' | 'audio' | 'pc' | 'mobile' | 'gameplay' | 'keys';

type LobbyOverlayProps = {
  tab: LobbyTab;
  onTabChange: (t: LobbyTab) => void;
  profile: UserProfile;
  authToken: string | null;
  config: MatchConfig;
  onConfigChange: (c: MatchConfig) => void;
  settings: GameSettings;
  onSettingsChange: (s: GameSettings) => void;
  onSaveSettingsCloud: () => Promise<void>;
  musicPlaying: boolean;
  onToggleLobbyMusic: () => void;
  onPreviewMusic: (trackId: string) => void;
  onPreviewEmote: (emoteId?: string) => void;
  cameraView: 'front' | 'back' | 'studio';
  onChangeCameraView: (view: 'front' | 'back' | 'studio') => void;
  onOpenModes: () => void;
  onPlay: (instantGround?: boolean, overrideConfig?: MatchConfig) => void;
  onPlayStudioMap: (map: StudioMap) => void;
  onPreviewEvent: (weather: WeatherType, bg: LobbyBgDef) => void;
  onPlayEvent: (ev: LiveEventDef) => void;
  onOpenAuth: () => void;
  onEquip: (partial: Partial<EquippedCosmetics>) => void;
  onBuyShopItem: (category: ShopCategory, itemId: string) => Promise<void>;
  onClaimQuest: (questId: string) => Promise<string | null>;
  onClaimPassTier: (tier: number) => Promise<void>;
  onSavePreset: (name: string) => Promise<void>;
  onDeletePreset: (id: string) => Promise<void>;
  onCreateCustomSkin: (data: {
    name: string;
    primary: string;
    secondary: string;
    accent: string;
    visor: string;
    skinTone: string;
    helmetStyle: SkinDef['helmetStyle'];
    hasCape: boolean;
  }) => Promise<string | null>;
  onDeleteCustomSkin: (id: string) => Promise<void>;
  onUpdateBio: (bio: string) => Promise<void>;
  onAddFriend: (query: string) => Promise<void>;
  onRemoveFriend: (playerCode: string) => Promise<void>;
  onProfileUpdate: (p: UserProfile) => void;
  onNotify: (msg: string) => void;
  hasLastReplay: boolean;
  onWatchLastReplay: () => void;
  timeOfDayPreview: number | null;
  onChangeTimeOfDayPreview: (t: number | null) => void;
  onDetectHardware?: () => { profile: NextGenProfileId; note: string; isSoftwareGl: boolean } | null;
};

export function LobbyOverlay({
  tab,
  onTabChange,
  profile,
  authToken,
  config,
  onConfigChange,
  settings,
  onSettingsChange,
  onSaveSettingsCloud,
  musicPlaying,
  onToggleLobbyMusic,
  onPreviewMusic,
  onPreviewEmote,
  cameraView,
  onChangeCameraView,
  onOpenModes,
  onPlay,
  onPlayStudioMap,
  onPreviewEvent,
  onPlayEvent,
  onOpenAuth,
  onEquip,
  onBuyShopItem,
  onClaimQuest,
  onClaimPassTier,
  onSavePreset,
  onDeletePreset,
  onCreateCustomSkin,
  onDeleteCustomSkin,
  onUpdateBio,
  onAddFriend,
  onRemoveFriend,
  onProfileUpdate,
  onNotify,
  hasLastReplay,
  onWatchLastReplay,
  timeOfDayPreview,
  onChangeTimeOfDayPreview,
  onDetectHardware,
}: LobbyOverlayProps) {
  const [questNotice, setQuestNotice] = useState<string | null>(null);
  const [settingsSub, setSettingsSub] = useState<SettingsSub>('graphics');
  const [rebindingKey, setRebindingKey] = useState<keyof Keybinds | null>(null);
  const [bioDraft, setBioDraft] = useState(profile.bio ?? '');
  const [hwNote, setHwNote] = useState<string | null>(null);

  const TIME_PRESETS: Array<{ label: string; short: string; t: number | null }> = [
    { label: 'Dia', short: 'Dia', t: null },
    { label: 'Amanhecer', short: 'Manhã', t: 0.25 },
    { label: 'Pôr do Sol', short: 'Ocaso', t: 0.78 },
    { label: 'Noite Aurora', short: 'Noite', t: 0.02 },
  ];
  const currentTimePresetIdx = Math.max(
    0,
    TIME_PRESETS.findIndex((p) =>
      p.t === null ? timeOfDayPreview === null : timeOfDayPreview !== null && Math.abs(timeOfDayPreview - p.t) < 0.05,
    ),
  );
  const cycleLobbyTime = () => {
    const next = TIME_PRESETS[(currentTimePresetIdx + 1) % TIME_PRESETS.length];
    onChangeTimeOfDayPreview(next.t);
  };

  useEffect(() => {
    setBioDraft(profile.bio ?? '');
  }, [profile.bio]);

  const lvlInfo = computeLevelFromXp(profile.xp);
  const modeDef = GAME_MODE_BY_ID[config.modeId] ?? GAME_MODE_BY_ID.br_solo;

  useEffect(() => {
    if (!rebindingKey) return;
    const handler = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.code === 'Escape') {
        setRebindingKey(null);
        return;
      }
      onSettingsChange({
        ...settings,
        keybinds: { ...settings.keybinds, [rebindingKey]: e.code },
      });
      setRebindingKey(null);
    };
    window.addEventListener('keydown', handler, true);
    return () => window.removeEventListener('keydown', handler, true);
  }, [rebindingKey, settings, onSettingsChange]);

  const formatDuration = (sec: number) => {
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = Math.floor(sec % 60);
    return h > 0 ? `${h}h ${m}m` : `${m}m ${s}s`;
  };

  const claimableQuests = profile.quests.filter((qp) => {
    const def = QUESTS.find((q) => q.id === qp.id);
    return def && !qp.claimed && qp.current >= def.target;
  }).length;

  const handlePlayRanked = (modeId: GameModeId) => {
    const def = GAME_MODE_BY_ID[modeId] ?? modeDef;
    const next: MatchConfig = {
      ...config,
      modeId: def.id,
      teamMode: def.teamMode,
      buildRules: def.buildRules,
      botCount: def.defaultBots,
      customMapId: undefined,
    };
    onConfigChange(next);
    onPlay(false, next);
  };

  const applyQualityPreset = (q: NextGenProfileId) => {
    const spec = GRAPHICS_PROFILES[q];
    onSettingsChange({
      ...settings,
      graphicsQuality: q,
      resolutionScale: spec.resolutionScale,
      shadows: spec.shadows,
      textures: spec.textures,
      antialiasing: spec.antialiasing,
      effects: spec.effects,
      renderDistance: spec.renderDistance,
      waterQuality: spec.waterQuality,
      foliageSway: spec.foliageSway,
      motionBlur: q === 'ultra',
    });
  };

  const topWeapons = Object.entries(profile.stats.weaponKills ?? {})
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5);

  return (
    <div className="fixed inset-0 z-10 pointer-events-none flex flex-col">
      {/* Single-line Clean Top Navigation Strip */}
      <header className="pointer-events-auto w-full bg-[#081324]/92 border-b border-white/14 px-3 sm:px-5 h-14 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <button
            type="button"
            onClick={() => {
              onTabChange('play');
              onChangeCameraView('front');
            }}
            className="cursor-pointer shrink-0"
            aria-label="Ir para Jogar"
          >
            <FortdayLogo compact />
          </button>
          <nav
            className="flex items-center gap-0.5 sm:gap-1 overflow-x-auto fortday-scroll py-1"
            aria-label="Navegação do Lobby"
          >
            {TABS.map((t) => {
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    onTabChange(t.id);
                    setQuestNotice(null);
                    if (t.id === 'play') onChangeCameraView('front');
                  }}
                  className={`cursor-pointer px-2 sm:px-2.5 py-1.5 text-[13px] font-display font-bold uppercase tracking-wider whitespace-nowrap shrink-0 border-b-2 transition-colors ${
                    active
                      ? 'text-[#f5b800] border-[#f5b800]'
                      : 'text-slate-200 border-transparent hover:text-white hover:border-white/35'
                  }`}
                >
                  {t.label}
                  {t.id === 'quests' && claimableQuests > 0 && (
                    <span className="ml-1 text-[10px] text-[#091426] bg-[#f5b800] px-1 rounded font-sans font-black">
                      {claimableQuests}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Account, Ranked & FORT COINS (FC) */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <div className="hidden xl:flex items-center gap-2 text-xs text-slate-200 tabular-nums whitespace-nowrap">
            <span>
              Nv. <strong className="text-white">{lvlInfo.level}</strong>
            </span>
            <span className="text-white/25">·</span>
            <span className="text-orange-300 font-bold">{profile.rankDivision}</span>
          </div>
          <button
            type="button"
            onClick={() => onTabChange('shop')}
            className="cursor-pointer inline-flex items-center gap-1 rounded border border-[#f5b800]/40 bg-[#f5b800]/12 px-2.5 py-1 font-mono-num text-xs font-black text-[#f5b800] hover:bg-[#f5b800]/20 whitespace-nowrap"
            title="FORT COINS (+5 FC por cada Victory Royale verificada)"
          >
            <Coins className="h-3.5 w-3.5" />
            {profile.fortCoins} FC
          </button>
          <button
            type="button"
            onClick={onOpenAuth}
            className="cursor-pointer flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded bg-white/10 hover:bg-white/18 border border-white/15 text-xs font-semibold text-white whitespace-nowrap shrink-0 transition-colors"
          >
            <User className="w-3.5 h-3.5 text-[#f5b800]" aria-hidden="true" />
            <span className="max-w-[100px] truncate">
              {profile.isGuest
                ? 'Entrar'
                : `${profile.clanTag ? `[${profile.clanTag}] ` : ''}${profile.username}`}
            </span>
          </button>
        </div>
      </header>

      {/* Main Content Area below Top Strip */}
      <div className="relative flex-1 min-h-0 overflow-hidden">
        {/* MAIN LOBBY PLAY VIEW (center 3D hero 100% unobstructed!) */}
        {tab === 'play' && (
          <div className="pointer-events-none h-full relative px-5 sm:px-10 py-5 flex flex-col justify-between">
            {/* Top-left Brand Emblem */}
            <div className="max-w-md mt-1 sm:mt-4">
              <FortdayLogo />
              <div className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs sm:text-sm font-semibold text-white hud-stroke">
                <span>12 Modos 3D</span>
                <span aria-hidden="true">·</span>
                <span>Expresso Aurora</span>
                <span aria-hidden="true">·</span>
                <span>FORTDAY Studios</span>
              </div>
              <div className="mt-1 text-xs text-sky-100/95 hud-stroke">
                {config.networkMode === 'bots'
                  ? `Temporada 1 · Partida com ${config.botCount} [BOT] · +5 FC por Victory Royale`
                  : `Sala Online Beta (${config.roomCode}) · vagas preenchidas por [BOT]`}
              </div>
            </div>

            {/* Bottom Row: Controls Left + Anchored Mode Card & JOGAR CTA Right */}
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div className="hidden sm:flex flex-col gap-1 text-xs text-white/90 hud-stroke max-w-xl">
                <span className="flex items-center gap-1.5 text-white/80">
                  <RotateCw className="w-3.5 h-3.5" aria-hidden="true" />
                  Arrasta o personagem para rodar 360° · {profile.equipped.title}
                </span>
                <span className="text-[11px] text-white/80">
                  WASD Mover · Rato Mira · Q Construir · E Interagir/Veículos · I Inspecionar · T Emote · H Drone · U Foto · M Mapa
                </span>
              </div>

              {/* Anchored Bottom-Right Play Dock */}
              <div className="pointer-events-auto w-full sm:w-[348px] hud-panel rounded-xl p-3.5 space-y-2.5">
                {/* Selected Mode Card */}
                <button
                  type="button"
                  onClick={onOpenModes}
                  className="relative w-full cursor-pointer overflow-hidden rounded-lg border border-white/18 bg-[#0b1b33] p-3 text-left transition hover:border-[#f5b800]"
                >
                  <div
                    className="absolute top-0 bottom-0 left-0 w-1.5"
                    style={{ backgroundColor: modeDef.accent }}
                  />
                  <div className="pl-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-extrabold tracking-widest text-sky-300 uppercase">
                        Modo Selecionado
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {modeDef.fcEligible && (
                          <span className="rounded border border-[#f5b800]/35 bg-[#f5b800]/15 px-1.5 py-0.5 font-mono-num text-[10px] font-black text-[#f5b800] leading-none">
                            +5 FC
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1 rounded bg-white/12 px-2 py-0.5 text-[10px] font-extrabold text-white uppercase leading-tight">
                          <Swords className="h-3 w-3 text-[#f5b800]" /> Mudar (12)
                        </span>
                      </div>
                    </div>
                    <div className="mt-1 font-display text-[22px] font-black text-white uppercase leading-tight">
                      {modeDef.name}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px] text-slate-300">
                      <span>{modeDef.mapLabel}</span>
                      <span>·</span>
                      <span className="inline-flex items-center gap-0.5">
                        <CloudRain className="h-2.5 w-2.5" />
                        {config.weather === 'dynamic' ? 'Clima Din.' : config.weather}
                      </span>
                      {modeDef.isRanked && (
                        <span className="rounded bg-orange-500/25 px-1 text-[9px] font-black text-orange-300 uppercase">
                          Ranked
                        </span>
                      )}
                    </div>
                  </div>
                </button>

                {/* Quick Lobby Audio, Emote & Time-of-Day Strip */}
                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    onClick={onToggleLobbyMusic}
                    className={`cursor-pointer inline-flex items-center justify-center gap-1 rounded-md border py-1.5 text-[10px] font-bold transition ${
                      musicPlaying
                        ? 'border-sky-400/50 bg-sky-500/20 text-sky-200'
                        : 'border-white/12 bg-white/5 text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    {musicPlaying ? <Music className="h-3 w-3 shrink-0" /> : <VolumeX className="h-3 w-3 shrink-0" />}
                    {musicPlaying ? 'Som ON' : 'Música'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onPreviewEmote()}
                    className="cursor-pointer inline-flex items-center justify-center gap-1 rounded-md border border-white/12 bg-white/5 py-1.5 text-[10px] font-bold text-slate-200 hover:bg-white/12"
                  >
                    <Sparkles className="h-3 w-3 shrink-0 text-[#f5b800]" /> Emote
                  </button>
                  <button
                    type="button"
                    onClick={cycleLobbyTime}
                    title="Pré-visualizar ciclo Dia/Noite na Ilha Aurora"
                    data-testid="lobby-time-btn"
                    className="cursor-pointer inline-flex items-center justify-center gap-1 rounded-md border border-amber-300/30 bg-amber-400/10 py-1.5 text-[10px] font-bold text-amber-200 hover:bg-amber-400/20"
                  >
                    <Sun className="h-3 w-3 shrink-0 text-amber-300" /> {TIME_PRESETS[currentTimePresetIdx].short}
                  </button>
                </div>

                <button
                  type="button"
                  data-start="true"
                  onClick={() => onPlay(false)}
                  className="w-full cursor-pointer py-3.5 rounded-lg bg-[#f5b800] hover:bg-[#ffc926] active:scale-[0.99] text-[#091426] font-display text-3xl font-extrabold italic uppercase tracking-widest shadow-lg transition-all"
                >
                  JOGAR
                </button>
                <button
                  type="button"
                  onClick={() => onPlay(true)}
                  className="w-full cursor-pointer py-1.5 rounded-md bg-white/10 hover:bg-white/16 text-xs font-semibold text-slate-100 transition-colors"
                >
                  Salto Rápido (chão + armas)
                </button>
              </div>
            </div>
          </div>
        )}

        {/* LOCKER 3D */}
        {tab === 'locker' && (
          <LockerPanel
            profile={profile}
            cameraView={cameraView}
            onChangeCameraView={onChangeCameraView}
            onEquip={onEquip}
            onPreviewEmote={(id) => onPreviewEmote(id)}
            onPreviewMusic={onPreviewMusic}
            onSavePreset={onSavePreset}
            onDeletePreset={onDeletePreset}
            onCreateCustomSkin={onCreateCustomSkin}
            onDeleteCustomSkin={onDeleteCustomSkin}
            onOpenAuth={onOpenAuth}
          />
        )}

        {/* DAILY ROTATING ITEM SHOP */}
        {tab === 'shop' && (
          <ShopPanel profile={profile} onBuy={onBuyShopItem} onOpenAuth={onOpenAuth} />
        )}

        {/* 100-TIER BATTLE PASS */}
        {tab === 'pass' && (
          <BattlePassPanel
            profile={profile}
            onClaimTier={onClaimPassTier}
            onOpenAuth={onOpenAuth}
          />
        )}

        {/* QUESTS */}
        {tab === 'quests' && (
          <div className="flex h-full w-full items-stretch justify-center p-3 sm:p-5">
            <div className="pointer-events-auto w-full max-w-3xl hud-panel rounded-xl border border-white/18 bg-[#081223]/95 p-5 flex flex-col">
              <div className="flex flex-wrap items-baseline justify-between gap-2 mb-1">
                <h2 className="font-display text-3xl font-extrabold uppercase text-white">
                  Missões & Desafios
                </h2>
                <span className="text-[11px] text-[#f5b800] font-bold">
                  XP para o Passe de 100 Níveis · +5 FC por Victory Royale
                </span>
              </div>
              <p className="text-xs text-slate-400 mb-4">
                O progresso atualiza automaticamente no final de cada partida.
              </p>
              {questNotice && (
                <div className="mb-3 px-3 py-2 rounded bg-emerald-950 border border-emerald-400/40 text-xs text-emerald-200">
                  {questNotice}
                </div>
              )}
              <div className="space-y-2.5 overflow-y-auto fortday-scroll pr-1 flex-1">
                {QUESTS.map((q) => {
                  const prog = profile.quests.find((p) => p.id === q.id) ?? {
                    id: q.id,
                    current: 0,
                    claimed: false,
                  };
                  const pct = Math.min(100, Math.round((prog.current / q.target) * 100));
                  const done = prog.current >= q.target;
                  return (
                    <div
                      key={q.id}
                      className="p-3.5 rounded-lg bg-[#0d1d35] border border-white/12 flex items-center justify-between gap-4"
                    >
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="rounded bg-sky-500/20 px-1.5 py-0.5 text-[9px] font-black text-sky-300 uppercase">
                            {CADENCE_LABELS[q.cadence] ?? q.cadence}
                          </span>
                          <span className="font-bold text-sm text-white truncate">{q.title}</span>
                        </div>
                        <div className="text-xs text-sky-300 mt-0.5 tabular-nums font-semibold">
                          +{q.xpReward} XP
                        </div>
                        <div className="mt-2 flex items-center gap-2">
                          <div className="flex-1 h-2 bg-white/10 rounded overflow-hidden">
                            <div
                              className={`h-full ${done ? 'bg-emerald-400' : 'bg-sky-400'}`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <span className="text-xs font-mono-num text-slate-200">
                            {prog.current}/{q.target}
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={!done || prog.claimed}
                        onClick={async () => {
                          const err = await onClaimQuest(q.id);
                          setQuestNotice(err ?? `Missão concluída: +${q.xpReward} XP!`);
                        }}
                        className={`cursor-pointer px-3.5 py-2 rounded-lg text-xs font-extrabold uppercase whitespace-nowrap shrink-0 ${
                          prog.claimed
                            ? 'bg-emerald-900/50 text-emerald-300 cursor-default'
                            : done
                              ? 'bg-[#f5b800] hover:bg-[#ffc926] text-[#091426]'
                              : 'bg-white/8 text-slate-500 cursor-not-allowed'
                        }`}
                      >
                        {prog.claimed ? 'Concluída' : done ? 'Resgatar' : 'Em curso'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* COMPETITIVE HUB */}
        {tab === 'compete' && (
          <CompetePanel
            profile={profile}
            authToken={authToken}
            onNotify={onNotify}
            onOpenAuth={onOpenAuth}
            onPlayRanked={handlePlayRanked}
          />
        )}

        {/* FORTDAY STUDIOS */}
        {tab === 'studio' && (
          <StudioEditor
            profile={profile}
            authToken={authToken}
            onPlayMap={onPlayStudioMap}
            onNotify={onNotify}
            onOpenAuth={onOpenAuth}
          />
        )}

        {/* COMMUNITY, FRIENDS, CLANS & FAIR PLAY */}
        {tab === 'friends' && (
          <SocialPanel
            profile={profile}
            authToken={authToken}
            roomCode={config.roomCode}
            onChangeRoomCode={(code) => onConfigChange({ ...config, roomCode: code })}
            onAddFriend={onAddFriend}
            onRemoveFriend={onRemoveFriend}
            onProfileUpdate={onProfileUpdate}
            onNotify={onNotify}
            onOpenAuth={onOpenAuth}
          />
        )}

        {/* CAREER & REPLAY */}
        {tab === 'career' && (
          <div className="flex h-full w-full items-stretch justify-center p-3 sm:p-5">
            <div className="pointer-events-auto w-full max-w-5xl hud-panel rounded-xl border border-white/18 bg-[#081223]/95 p-5 flex flex-col overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="font-display text-3xl font-extrabold uppercase text-white leading-none">
                      {profile.clanTag ? `[${profile.clanTag}] ` : ''}
                      {profile.username}
                    </h2>
                    <span className="inline-flex items-center gap-1 rounded bg-orange-500/20 px-2 py-0.5 text-[11px] font-black text-orange-300 uppercase">
                      <Crown className="h-3 w-3" /> {profile.rankDivision} ({profile.rankPoints} RP)
                    </span>
                  </div>
                  <div className="text-xs text-slate-300 font-mono-num mt-1">
                    {profile.equipped.title} · ID: {profile.playerCode} · Nível {lvlInfo.level} ({lvlInfo.currentLevelXp}/{lvlInfo.nextLevelXp} XP)
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {hasLastReplay && (
                    <button
                      type="button"
                      onClick={onWatchLastReplay}
                      className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg border border-purple-400/50 bg-purple-500/25 px-3 py-2 text-xs font-extrabold text-purple-100 uppercase hover:bg-purple-500/35"
                    >
                      <Film className="h-3.5 w-3.5" /> Último Replay 360°
                    </button>
                  )}
                  {profile.isGuest && (
                    <button
                      type="button"
                      onClick={onOpenAuth}
                      className="cursor-pointer px-3 py-2 rounded-lg bg-[#f5b800] text-[#091426] text-xs font-extrabold uppercase"
                    >
                      Guardar com Conta
                    </button>
                  )}
                </div>
              </div>

              <div className="flex-1 overflow-y-auto fortday-scroll space-y-4 pr-1">
                {/* Bio Editor */}
                <div className="flex gap-2">
                  <input
                    type="text"
                    maxLength={120}
                    value={bioDraft}
                    onChange={(e) => setBioDraft(e.target.value)}
                    placeholder="Escreve a tua biografia competitiva (moderada)..."
                    className="flex-1 rounded-lg border border-white/15 bg-[#0c1a30] px-3 py-1.5 text-xs text-white"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (profile.isGuest) { onOpenAuth(); return; }
                      void onUpdateBio(bioDraft);
                    }}
                    className="cursor-pointer rounded-lg border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-bold text-white hover:bg-white/18"
                  >
                    Guardar Bio
                  </button>
                </div>

                {/* Headline Stats */}
                <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5 tabular-nums">
                  {[
                    ['Vitórias', profile.stats.wins],
                    ['Elims', profile.stats.eliminations],
                    ['Headshots', profile.stats.headshots],
                    ['Recorde Elims', profile.stats.bestElims],
                    ['Recorde Dano', profile.stats.bestDamage],
                    ['Tempo', formatDuration(profile.stats.survivalSec)],
                  ].map(([lbl, val]) => (
                    <div key={String(lbl)} className="bg-[#0c1a30] border border-white/10 rounded-lg p-3 text-center">
                      <div className="font-display text-2xl font-extrabold text-white">{val}</div>
                      <div className="text-[10px] uppercase tracking-wider text-slate-400">{lbl}</div>
                    </div>
                  ))}
                </div>

                {/* Per-mode & Top weapons */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="rounded-lg border border-white/10 bg-[#0c1a30] p-3">
                    <div className="text-[11px] font-extrabold text-sky-300 uppercase mb-2">
                      Estatísticas por Modo
                    </div>
                    {Object.keys(profile.stats.byMode ?? {}).length === 0 ? (
                      <p className="text-xs text-slate-400">Sem partidas registadas por modo ainda.</p>
                    ) : (
                      <div className="space-y-1 text-xs">
                        {Object.entries(profile.stats.byMode).map(([mId, st]) =>
                          st ? (
                            <div key={mId} className="flex justify-between font-mono-num border-b border-white/5 py-1">
                              <span className="font-sans font-bold text-white">
                                {GAME_MODE_BY_ID[mId]?.shortName ?? mId}
                              </span>
                              <span className="text-slate-300">
                                {st.wins}V / {st.matches}J · {st.eliminations} elims
                              </span>
                            </div>
                          ) : null,
                        )}
                      </div>
                    )}
                  </div>

                  <div className="rounded-lg border border-white/10 bg-[#0c1a30] p-3">
                    <div className="text-[11px] font-extrabold text-[#f5b800] uppercase mb-2">
                      Armas Mais Letais
                    </div>
                    {topWeapons.length === 0 ? (
                      <p className="text-xs text-slate-400">Elimina adversários para registar a tua arma favorita.</p>
                    ) : (
                      <div className="space-y-1 text-xs">
                        {topWeapons.map(([w, kills]) => (
                          <div key={w} className="flex justify-between border-b border-white/5 py-1">
                            <span className="font-bold text-white">{w}</span>
                            <span className="font-mono-num text-[#f5b800]">{kills} elims</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Match History */}
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300 mb-2">
                    Histórico de Partidas
                  </h3>
                  {profile.history.length === 0 ? (
                    <div className="p-6 text-center text-xs text-slate-400 bg-[#0c1a30] rounded-lg border border-white/8">
                      Ainda não jogaste nenhuma partida nesta conta.
                    </div>
                  ) : (
                    <div className="overflow-x-auto rounded-lg border border-white/10 bg-[#0c1a30]">
                      <table className="w-full text-xs text-left tabular-nums">
                        <thead className="text-[10px] uppercase text-slate-400 border-b border-white/10 bg-[#091426]">
                          <tr>
                            <th className="px-3 py-2">Resultado</th>
                            <th className="px-3 py-2">Modo</th>
                            <th className="px-3 py-2">Elims</th>
                            <th className="px-3 py-2">Dano</th>
                            <th className="px-3 py-2">Tempo</th>
                            <th className="px-3 py-2 text-right">RP</th>
                            <th className="px-3 py-2 text-right">FC</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/8">
                          {profile.history.map((m) => (
                            <tr key={m.id}>
                              <td className={`px-3 py-2 font-bold ${m.victory ? 'text-[#f5b800]' : 'text-white'}`}>
                                {m.victory ? 'Vitória #1' : `#${m.placement}/${m.totalPlayers}`}
                              </td>
                              <td className="px-3 py-2 text-slate-300">
                                {GAME_MODE_BY_ID[m.modeId]?.shortName ?? m.modeId}
                              </td>
                              <td className="px-3 py-2 text-white">{m.eliminations}</td>
                              <td className="px-3 py-2 text-slate-300">{m.damageDealt}</td>
                              <td className="px-3 py-2 text-slate-300">{formatDuration(m.survivalSec)}</td>
                              <td className={`px-3 py-2 text-right font-mono-num ${(m.rpDelta ?? 0) >= 0 ? 'text-emerald-300' : 'text-rose-300'}`}>
                                {(m.rpDelta ?? 0) >= 0 ? `+${m.rpDelta ?? 0}` : m.rpDelta}
                              </td>
                              <td className="px-3 py-2 text-right font-mono-num font-black text-[#f5b800]">
                                {m.fcEarned > 0 ? `+${m.fcEarned}` : '0'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* FORTDAY TV & LIVE EVENTS */}
        {tab === 'tv' && (
          <TvEventsPanel onPreviewEvent={onPreviewEvent} onPlayEvent={onPlayEvent} />
        )}

        {/* ADVANCED SETTINGS */}
        {tab === 'settings' && (
          <div className="flex h-full w-full items-stretch justify-center p-3 sm:p-5">
            <div className="pointer-events-auto w-full max-w-4xl hud-panel rounded-xl border border-white/18 bg-[#081223]/95 flex flex-col overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-5 py-3.5">
                <div className="flex items-center gap-2.5">
                  <Sliders className="h-5 w-5 text-[#f5b800]" />
                  <h2 className="font-display text-2xl font-black uppercase text-white">
                    Definições Avançadas
                  </h2>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onSettingsChange(DEFAULT_SETTINGS)}
                    className="cursor-pointer rounded-md border border-white/15 bg-white/5 px-3 py-1.5 text-[11px] font-bold text-slate-200 hover:bg-white/12"
                  >
                    Repor Padrão
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (profile.isGuest) { onOpenAuth(); return; }
                      void onSaveSettingsCloud();
                    }}
                    className="cursor-pointer inline-flex items-center gap-1 rounded-md bg-[#f5b800] px-3 py-1.5 text-[11px] font-black text-[#081223] uppercase hover:bg-[#ffca28]"
                  >
                    <Save className="h-3.5 w-3.5" /> Guardar na Conta
                  </button>
                </div>
              </div>

              <div className="flex gap-1 overflow-x-auto border-b border-white/10 bg-[#0b182e] px-5 py-2 fortday-scroll">
                {(
                  [
                    ['graphics', 'Gráficos'],
                    ['audio', 'Áudio'],
                    ['pc', 'PC / Rato'],
                    ['mobile', 'Mobile / Touch'],
                    ['gameplay', 'Gameplay & Mira'],
                    ['keys', 'Teclas (17)'],
                  ] as Array<[SettingsSub, string]>
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setSettingsSub(id)}
                    className={`shrink-0 cursor-pointer rounded px-3 py-1 text-xs font-extrabold uppercase ${
                      settingsSub === id ? 'bg-[#f5b800] text-[#081223]' : 'bg-white/5 text-slate-300 hover:bg-white/12'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="flex-1 overflow-y-auto p-5 text-xs space-y-4 fortday-scroll">
                {settingsSub === 'graphics' && (
                  <div className="space-y-4">
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                        <span className="text-slate-300 font-bold uppercase text-[10px]">
                          Perfis Gráficos Next-Gen
                        </span>
                        {onDetectHardware && (
                          <button
                            type="button"
                            onClick={() => {
                              const rec = onDetectHardware();
                              if (rec) {
                                applyQualityPreset(rec.profile);
                                setHwNote(rec.note);
                              }
                            }}
                            className="cursor-pointer inline-flex items-center gap-1 rounded border border-sky-400/40 bg-sky-500/15 px-2.5 py-1 text-[10px] font-extrabold uppercase text-sky-200 hover:bg-sky-500/25"
                          >
                            <Cpu className="h-3 w-3" /> Detetar Hardware
                          </button>
                        )}
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        {(['low', 'medium', 'high', 'ultra'] as const).map((q) => {
                          const spec = GRAPHICS_PROFILES[q];
                          return (
                            <button
                              key={q}
                              type="button"
                              onClick={() => applyQualityPreset(q)}
                              className={`cursor-pointer p-2 rounded-lg border text-left transition ${
                                settings.graphicsQuality === q
                                  ? 'border-[#f5b800] bg-[#f5b800] text-[#081223]'
                                  : 'border-white/12 bg-[#0d1d35] text-slate-200 hover:border-white/25'
                              }`}
                            >
                              <div className="font-extrabold uppercase text-xs">{spec.label}</div>
                              <div className={`text-[10px] leading-tight mt-0.5 ${settings.graphicsQuality === q ? 'text-[#081223]/80 font-semibold' : 'text-slate-400'}`}>
                                {spec.recommendedFpsLabel}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                      <p className="text-[10px] text-slate-400 mt-1.5">
                        {hwNote ?? 'Nota realista: O perfil Ultra e 120 FPS exigem GPU dedicada e monitor compatível; em portáteis/mobile recomenda-se Performance ou Balanced.'}
                      </p>
                    </div>

                    {/* Quick Time-of-Day atmosphere preview */}
                    <div>
                      <div className="text-slate-300 font-bold mb-1.5 uppercase text-[10px]">
                        Pré-visualizar Atmosfera / Hora do Dia
                      </div>
                      <div className="grid grid-cols-4 gap-2">
                        {TIME_PRESETS.map((p) => {
                          const active = p.t === null
                            ? timeOfDayPreview === null
                            : timeOfDayPreview !== null && Math.abs(timeOfDayPreview - p.t) < 0.05;
                          return (
                            <button
                              key={p.label}
                              type="button"
                              onClick={() => onChangeTimeOfDayPreview(p.t)}
                              className={`cursor-pointer py-1.5 px-2 rounded-lg border text-[11px] font-bold transition ${
                                active
                                  ? 'border-sky-400 bg-sky-500/25 text-sky-100'
                                  : 'border-white/12 bg-[#0d1d35] text-slate-300 hover:text-white'
                              }`}
                            >
                              {p.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <label className="block">
                        <span className="flex justify-between text-slate-300 font-semibold mb-1">
                          Escala de Resolução <strong className="font-mono-num text-white">{Math.round(settings.resolutionScale * 100)}%</strong>
                        </span>
                        <input type="range" min={0.6} max={1.0} step={0.05} value={settings.resolutionScale} onChange={(e) => onSettingsChange({ ...settings, graphicsQuality: 'custom', resolutionScale: Number(e.target.value) })} className="w-full accent-[#f5b800]" />
                      </label>
                      <label className="block">
                        <span className="flex justify-between text-slate-300 font-semibold mb-1">
                          Campo de Visão (FOV) <strong className="font-mono-num text-white">{settings.cameraFov}°</strong>
                        </span>
                        <input type="range" min={58} max={78} step={1} value={settings.cameraFov} onChange={(e) => onSettingsChange({ ...settings, cameraFov: Number(e.target.value) })} className="w-full accent-[#f5b800]" />
                      </label>
                      <label className="block">
                        <span className="block text-slate-300 font-semibold mb-1">Qualidade da Água (Shader)</span>
                        <select
                          value={settings.waterQuality ?? 'high'}
                          onChange={(e) => onSettingsChange({ ...settings, graphicsQuality: 'custom', waterQuality: e.target.value as 'low' | 'medium' | 'high' })}
                          className="w-full rounded border border-white/15 bg-[#0d1d35] px-2.5 py-2 text-white"
                        >
                          <option value="low">Baixa (Performance)</option>
                          <option value="medium">Média (Ondas + Reflexo)</option>
                          <option value="high">Alta (Cáusticas + Espuma)</option>
                        </select>
                      </label>
                      <label className="block">
                        <span className="block text-slate-300 font-semibold mb-1">Distância de Renderização</span>
                        <select value={settings.renderDistance} onChange={(e) => onSettingsChange({ ...settings, graphicsQuality: 'custom', renderDistance: e.target.value as GameSettings['renderDistance'] })} className="w-full rounded border border-white/15 bg-[#0d1d35] px-2.5 py-2 text-white">
                          <option value="near">Curta (Desempenho)</option>
                          <option value="medium">Média</option>
                          <option value="far">Longa (Ilha completa)</option>
                        </select>
                      </label>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {(
                        [
                          ['shadows', 'Sombras 3D', settings.shadows],
                          ['antialiasing', 'Antialiasing', settings.antialiasing],
                          ['foliageSway', 'Vento na Vegetação', settings.foliageSway ?? true],
                          ['dayNightCycle', 'Ciclo Dia/Noite', settings.dayNightCycle ?? true],
                          ['adaptiveResolution', 'Res. Adaptativa', settings.adaptiveResolution ?? false],
                          ['cinematicIntro', 'Intro Cinematog.', settings.cinematicIntro ?? true],
                          ['vsync', 'V-Sync', settings.vsync],
                          ['showFps', 'Mostrar FPS', settings.showFps],
                        ] as Array<[keyof GameSettings, string, boolean]>
                      ).map(([k, lbl, val]) => (
                        <label key={k} className="flex cursor-pointer items-center gap-2 rounded-lg border border-white/12 bg-[#0d1d35] p-2.5 text-white font-semibold">
                          <input type="checkbox" checked={Boolean(val)} onChange={(e) => onSettingsChange({ ...settings, [k]: e.target.checked })} className="accent-[#f5b800]" />
                          <span className="text-[11px] leading-tight">{lbl}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                )}

                {settingsSub === 'audio' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <label className="block">
                      <span className="flex justify-between text-slate-300 font-semibold mb-1">
                        Volume Geral <strong className="font-mono-num text-white">{Math.round(settings.volume * 100)}%</strong>
                      </span>
                      <input type="range" min={0} max={1} step={0.05} value={settings.volume} onChange={(e) => onSettingsChange({ ...settings, volume: Number(e.target.value), muted: false })} className="w-full accent-[#f5b800]" />
                    </label>
                    <label className="block">
                      <span className="flex justify-between text-slate-300 font-semibold mb-1">
                        Volume Música Lobby <strong className="font-mono-num text-white">{Math.round(settings.musicVolume * 100)}%</strong>
                      </span>
                      <input type="range" min={0} max={1} step={0.05} value={settings.musicVolume} onChange={(e) => onSettingsChange({ ...settings, musicVolume: Number(e.target.value) })} className="w-full accent-[#f5b800]" />
                    </label>
                    <label className="block">
                      <span className="flex justify-between text-slate-300 font-semibold mb-1">
                        Volume Efeitos (SFX 3D) <strong className="font-mono-num text-white">{Math.round(settings.sfxVolume * 100)}%</strong>
                      </span>
                      <input type="range" min={0} max={1} step={0.05} value={settings.sfxVolume} onChange={(e) => onSettingsChange({ ...settings, sfxVolume: Number(e.target.value) })} className="w-full accent-[#f5b800]" />
                    </label>
                    <label className="block">
                      <span className="flex justify-between text-slate-300 font-semibold mb-1">
                        Volume Ambiente (Vento/Mar/Chuva) <strong className="font-mono-num text-white">{Math.round((settings.ambientVolume ?? 0.52) * 100)}%</strong>
                      </span>
                      <input type="range" min={0} max={1} step={0.05} value={settings.ambientVolume ?? 0.52} onChange={(e) => onSettingsChange({ ...settings, ambientVolume: Number(e.target.value) })} className="w-full accent-[#f5b800]" />
                    </label>
                    <label className="block">
                      <span className="flex justify-between text-slate-300 font-semibold mb-1">
                        Volume Interface (UI) <strong className="font-mono-num text-white">{Math.round((settings.uiVolume ?? 0.65) * 100)}%</strong>
                      </span>
                      <input type="range" min={0} max={1} step={0.05} value={settings.uiVolume ?? 0.65} onChange={(e) => onSettingsChange({ ...settings, uiVolume: Number(e.target.value) })} className="w-full accent-[#f5b800]" />
                    </label>
                    <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-white/12 bg-[#0d1d35] p-3 text-white font-semibold self-end">
                      <input type="checkbox" checked={settings.muted} onChange={(e) => onSettingsChange({ ...settings, muted: e.target.checked })} className="accent-[#f5b800]" />
                      Silenciar Todo o Áudio
                    </label>
                  </div>
                )}

                {settingsSub === 'pc' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <label className="block">
                      <span className="flex justify-between text-slate-300 font-semibold mb-1">
                        Sensibilidade Rato <strong className="font-mono-num text-white">{settings.sensitivity.toFixed(2)}</strong>
                      </span>
                      <input type="range" min={0.3} max={2.4} step={0.05} value={settings.sensitivity} onChange={(e) => onSettingsChange({ ...settings, sensitivity: Number(e.target.value) })} className="w-full accent-[#f5b800]" />
                    </label>
                    <label className="block">
                      <span className="flex justify-between text-slate-300 font-semibold mb-1">
                        Sensibilidade Mira (ADS) <strong className="font-mono-num text-white">{settings.adsSensitivity.toFixed(2)}</strong>
                      </span>
                      <input type="range" min={0.2} max={1.5} step={0.05} value={settings.adsSensitivity} onChange={(e) => onSettingsChange({ ...settings, adsSensitivity: Number(e.target.value) })} className="w-full accent-[#f5b800]" />
                    </label>
                    <label className="block">
                      <span className="flex justify-between text-slate-300 font-semibold mb-1">
                        Sensibilidade Construção <strong className="font-mono-num text-white">{settings.buildSensitivity.toFixed(2)}×</strong>
                      </span>
                      <input type="range" min={0.6} max={2.2} step={0.05} value={settings.buildSensitivity} onChange={(e) => onSettingsChange({ ...settings, buildSensitivity: Number(e.target.value) })} className="w-full accent-[#f5b800]" />
                    </label>
                    <label className="block">
                      <span className="flex justify-between text-slate-300 font-semibold mb-1">
                        Distância Câmara 3ª Pessoa (Alt+Roda) <strong className="font-mono-num text-white">{(settings.cameraDistance ?? 4.85).toFixed(2)}m</strong>
                      </span>
                      <input type="range" min={3.4} max={6.8} step={0.15} value={settings.cameraDistance ?? 4.85} onChange={(e) => onSettingsChange({ ...settings, cameraDistance: Number(e.target.value) })} className="w-full accent-[#f5b800]" />
                    </label>
                    <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-white/12 bg-[#0d1d35] p-3 text-white font-semibold self-end">
                      <input type="checkbox" checked={settings.invertY} onChange={(e) => onSettingsChange({ ...settings, invertY: e.target.checked })} className="accent-[#f5b800]" />
                      Inverter Eixo Vertical (Y)
                    </label>
                  </div>
                )}

                {settingsSub === 'mobile' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <label className="block">
                      <span className="block text-slate-300 font-semibold mb-1">Controlos Táteis</span>
                      <select value={settings.touchControls} onChange={(e) => onSettingsChange({ ...settings, touchControls: e.target.value as GameSettings['touchControls'] })} className="w-full rounded border border-white/15 bg-[#0d1d35] px-2.5 py-2 text-white">
                        <option value="auto">Automático (telemóvel/tablet)</option>
                        <option value="always">Sempre visíveis</option>
                        <option value="off">Desativados</option>
                      </select>
                    </label>
                    <label className="block">
                      <span className="flex justify-between text-slate-300 font-semibold mb-1">
                        Sensibilidade Tátil <strong className="font-mono-num text-white">{settings.mobileSensitivity.toFixed(2)}</strong>
                      </span>
                      <input type="range" min={0.4} max={2.0} step={0.05} value={settings.mobileSensitivity} onChange={(e) => onSettingsChange({ ...settings, mobileSensitivity: Number(e.target.value) })} className="w-full accent-[#f5b800]" />
                    </label>
                    <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-white/12 bg-[#0d1d35] p-3 text-white font-semibold">
                      <input type="checkbox" checked={settings.mobileAimAssist} onChange={(e) => onSettingsChange({ ...settings, mobileAimAssist: e.target.checked })} className="accent-[#f5b800]" />
                      Assistência de Mira Tátil
                    </label>
                    <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-white/12 bg-[#0d1d35] p-3 text-white font-semibold">
                      <input type="checkbox" checked={settings.mobileGyro} onChange={(e) => onSettingsChange({ ...settings, mobileGyro: e.target.checked })} className="accent-[#f5b800]" />
                      Preferir Giroscópio (se suportado)
                    </label>
                  </div>
                )}

                {settingsSub === 'gameplay' && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <label className="block">
                        <span className="flex justify-between text-slate-300 font-semibold mb-1">
                          Escala do HUD <strong className="font-mono-num text-white">{Math.round(settings.hudScale * 100)}%</strong>
                        </span>
                        <input type="range" min={0.8} max={1.2} step={0.05} value={settings.hudScale} onChange={(e) => onSettingsChange({ ...settings, hudScale: Number(e.target.value) })} className="w-full accent-[#f5b800]" />
                      </label>
                      <label className="block">
                        <span className="flex justify-between text-slate-300 font-semibold mb-1">
                          Opacidade do HUD <strong className="font-mono-num text-white">{Math.round(settings.hudOpacity * 100)}%</strong>
                        </span>
                        <input type="range" min={0.55} max={1.0} step={0.05} value={settings.hudOpacity} onChange={(e) => onSettingsChange({ ...settings, hudOpacity: Number(e.target.value) })} className="w-full accent-[#f5b800]" />
                      </label>
                      <label className="block">
                        <span className="block text-slate-300 font-semibold mb-1">Estilo da Mira (Crosshair)</span>
                        <select value={settings.crosshairStyle} onChange={(e) => onSettingsChange({ ...settings, crosshairStyle: e.target.value as CrosshairStyle })} className="w-full rounded border border-white/15 bg-[#0d1d35] px-2.5 py-2 text-white">
                          <option value="classic">Clássica (4 traços)</option>
                          <option value="tactical">Tática (3 traços abertos)</option>
                          <option value="dot">Ponto Central</option>
                          <option value="circle">Círculo Reativo</option>
                        </select>
                      </label>
                      <label className="block">
                        <span className="block text-slate-300 font-semibold mb-1">Cor da Mira</span>
                        <div className="flex items-center gap-2">
                          {['#ffffff', '#f5b800', '#22d3ee', '#4ade80', '#f43f5e'].map((hex) => (
                            <button
                              key={hex}
                              type="button"
                              onClick={() => onSettingsChange({ ...settings, crosshairColor: hex })}
                              className={`h-8 w-8 cursor-pointer rounded border-2 ${
                                settings.crosshairColor === hex ? 'border-white scale-110' : 'border-white/25'
                              }`}
                              style={{ backgroundColor: hex }}
                              aria-label={`Cor ${hex}`}
                            />
                          ))}
                        </div>
                      </label>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {(
                        [
                          ['autoSprint', 'Correr Automático'],
                          ['autoPickup', 'Recolha Auto (Munições)'],
                          ['damageIndicators', 'Números de Dano'],
                          ['quickEdit', 'Edição Rápida [G]'],
                        ] as const
                      ).map(([k, lbl]) => (
                        <label key={k} className="flex cursor-pointer items-center gap-2 rounded-lg border border-white/12 bg-[#0d1d35] p-2.5 text-white font-semibold">
                          <input type="checkbox" checked={Boolean(settings[k])} onChange={(e) => onSettingsChange({ ...settings, [k]: e.target.checked })} className="accent-[#f5b800]" />
                          {lbl}
                        </label>
                      ))}
                    </div>
                  </div>
                )}

                {settingsSub === 'keys' && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-slate-300">
                        Clica numa tecla e prime o novo atalho (ESC cancela).
                      </span>
                      <button
                        type="button"
                        onClick={() => onSettingsChange({ ...settings, keybinds: { ...DEFAULT_KEYBINDS } })}
                        className="cursor-pointer text-[#f5b800] underline text-xs font-bold"
                      >
                        Repor Teclas
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {KEYBIND_LABELS.map(({ key, label }) => {
                        const waiting = rebindingKey === key;
                        return (
                          <div
                            key={key}
                            className="flex items-center justify-between rounded-lg border border-white/12 bg-[#0d1d35] px-3 py-2"
                          >
                            <span className="text-white font-semibold">{label}</span>
                            <button
                              type="button"
                              onClick={() => setRebindingKey(waiting ? null : key)}
                              className={`cursor-pointer min-w-[74px] rounded px-2.5 py-1 font-mono-num text-xs font-black uppercase ${
                                waiting
                                  ? 'bg-[#f5b800] text-[#081223]'
                                  : 'bg-[#081223] border border-white/20 text-sky-200 hover:border-[#f5b800]'
                              }`}
                            >
                              {waiting ? 'Prime...' : formatKeyCode(settings.keybinds[key])}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
