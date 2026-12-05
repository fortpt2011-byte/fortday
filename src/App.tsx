/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { AuthModal } from './components/AuthModal';
import { GameHud } from './components/GameHud';
import { LobbyOverlay } from './components/LobbyOverlay';
import { LoadingScreen } from './components/LoadingScreen';
import { MobileControls } from './components/MobileControls';
import { ModesModal } from './components/ModesModal';
import { PhotoModeOverlay, ReplayOverlay } from './components/ReplayPhotoOverlay';
import { EndMatchModal, PauseModal } from './components/StatusModals';
import {
  BATTLE_PASS_TIERS,
  createGuestProfile,
  DEFAULT_SETTINGS,
  GAME_MODE_BY_ID,
  LOBBY_BACKGROUNDS,
  QUESTS,
  VICTORY_ROYALE_FC_REWARD,
} from './game/catalog';
import { FortdayEngine } from './game/engine';
import { computeLevelFromXp, computeRankDivision, updateQuestProgress } from './game/rules';
import type {
  EquippedCosmetics,
  GameModeId,
  GameScreenState,
  GameSettings,
  HudSnapshot,
  LiveEventDef,
  LobbyBgDef,
  LobbyTab,
  MatchConfig,
  MatchRecord,
  MatchSummary,
  RecordedReplay,
  ShopCategory,
  SkinDef,
  StudioMap,
  UserProfile,
  WeatherType,
} from './game/types';

function loadSavedSettings(): GameSettings {
  try {
    const raw = window.localStorage.getItem('fortday_settings_v2');
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<GameSettings>;
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      keybinds: { ...DEFAULT_SETTINGS.keybinds, ...(parsed.keybinds ?? {}) },
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<FortdayEngine | null>(null);

  // Auth bearer token stays strictly in React memory (never localStorage/sessionStorage)
  const [authToken, setAuthToken] = useState<string | null>(null);
  const authTokenRef = useRef<string | null>(null);
  authTokenRef.current = authToken;

  // Single-use server-issued match token for verified +5 FC Victory Royale rewards
  const activeMatchTokenRef = useRef<string | undefined>(undefined);

  const [profile, setProfile] = useState<UserProfile>(() => createGuestProfile());
  const profileRef = useRef<UserProfile>(profile);
  profileRef.current = profile;

  const [screen, setScreen] = useState<GameScreenState>('title');
  const [lobbyTab, setLobbyTab] = useState<LobbyTab>('play');
  const [authOpen, setAuthOpen] = useState(false);
  const [modesOpen, setModesOpen] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const [inventoryOpen, setInventoryOpen] = useState(false);
  const [summary, setSummary] = useState<MatchSummary | null>(null);
  const [lastReplay, setLastReplay] = useState<RecordedReplay | null>(null);
  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [musicPlaying, setMusicPlaying] = useState(false);
  const [cameraView, setCameraView] = useState<'front' | 'back' | 'studio'>('front');

  const [config, setConfig] = useState<MatchConfig>({
    modeId: 'br_solo',
    teamMode: 'solo',
    buildRules: 'build',
    networkMode: 'bots',
    botCount: 24,
    roomCode: 'AURORA-1',
    botDifficulty: 'adaptive',
    weather: 'dynamic',
    seasonTheme: 'aurora_spring',
  });
  const configRef = useRef(config);
  configRef.current = config;

  const [settings, setSettings] = useState<GameSettings>(() => loadSavedSettings());
  const [isNarrowOrTouch, setIsNarrowOrTouch] = useState(false);
  const [timeOfDayPreview, setTimeOfDayPreview] = useState<number | null>(null);
  const [loadingMatch, setLoadingMatch] = useState<{
    cfg: MatchConfig;
    instantGround: boolean;
  } | null>(null);
  const loadingTimerRef = useRef<number | null>(null);

  const notify = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    const check = () => {
      const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
      setIsNarrowOrTouch(coarse || window.innerWidth < 820);
    };
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);

  const recordMatchLocallyOrServer = useCallback(async (s: MatchSummary) => {
    const token = authTokenRef.current;
    const matchToken = activeMatchTokenRef.current;
    activeMatchTokenRef.current = undefined;

    if (token && !profileRef.current.isGuest) {
      try {
        const res = await fetch('/api/profile/match', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ ...s, matchToken }),
        });
        if (res.ok) {
          const data = await res.json();
          if (data.profile) setProfile(data.profile);
          if (typeof data.fcAwarded === 'number') {
            setSummary((prev) =>
              prev
                ? {
                    ...prev,
                    fcEarned: data.fcAwarded,
                    creditsEarned: data.fcAwarded,
                    fcVerified: Boolean(data.fcVerified),
                  }
                : prev,
            );
          }
          return;
        }
      } catch {
        // Fall through to local session update
      }
    }

    // Guest / offline session progression update
    const modeDef = GAME_MODE_BY_ID[s.modeId];
    const guestFc = s.victory && modeDef?.fcEligible ? VICTORY_ROYALE_FC_REWARD : 0;
    setProfile((prev) => {
      const nextXp = prev.xp + s.xpEarned;
      const lvl = computeLevelFromXp(nextXp).level;
      const nextRp = Math.max(0, prev.rankPoints + s.rpDelta);
      const prevMode = prev.stats.byMode[s.modeId] ?? {
        matches: 0,
        wins: 0,
        eliminations: 0,
        bestElims: 0,
      };
      const nextWeaponKills = { ...prev.stats.weaponKills };
      for (const [w, cnt] of Object.entries(s.weaponKills ?? {})) {
        if (cnt > 0) nextWeaponKills[w] = (nextWeaponKills[w] ?? 0) + cnt;
      }
      const nextMedals = { ...prev.medals };
      for (const m of s.medals ?? []) nextMedals[m] = (nextMedals[m] ?? 0) + 1;

      const rec: MatchRecord = {
        id: `local_${Date.now()}`,
        dateIso: new Date().toISOString(),
        modeId: s.modeId,
        teamMode: s.teamMode,
        buildRules: s.buildRules,
        placement: s.placement,
        totalPlayers: s.totalPlayers,
        eliminations: s.eliminations,
        damageDealt: s.damageDealt,
        survivalSec: s.survivalSec,
        buildsPlaced: s.buildsPlaced,
        chestsOpened: s.chestsOpened,
        victory: s.victory,
        mvp: s.mvp,
        medals: s.medals,
        xpEarned: s.xpEarned,
        fcEarned: guestFc,
        rpDelta: s.rpDelta,
        favoriteWeapon: s.favoriteWeapon,
      };

      const nextFc = prev.fortCoins + guestFc;
      const nextTx =
        guestFc > 0
          ? [
              {
                id: `tx_${Date.now()}`,
                dateIso: new Date().toISOString(),
                amount: guestFc,
                reason: `Victory Royale (sessão convidado · ${modeDef?.shortName ?? s.modeId})`,
                balanceAfter: nextFc,
              },
              ...prev.transactions,
            ].slice(0, 40)
          : prev.transactions;

      return {
        ...prev,
        xp: nextXp,
        level: lvl,
        fortCoins: nextFc,
        credits: nextFc,
        rankPoints: nextRp,
        peakRankPoints: Math.max(prev.peakRankPoints, nextRp),
        rankDivision: computeRankDivision(nextRp),
        medals: nextMedals,
        stats: {
          ...prev.stats,
          matches: prev.stats.matches + 1,
          wins: prev.stats.wins + (s.victory ? 1 : 0),
          eliminations: prev.stats.eliminations + s.eliminations,
          headshots: prev.stats.headshots + s.headshots,
          damageDealt: prev.stats.damageDealt + s.damageDealt,
          survivalSec: prev.stats.survivalSec + s.survivalSec,
          chestsOpened: prev.stats.chestsOpened + s.chestsOpened,
          buildsPlaced: prev.stats.buildsPlaced + s.buildsPlaced,
          bestElims: Math.max(prev.stats.bestElims, s.eliminations),
          bestDamage: Math.max(prev.stats.bestDamage, s.damageDealt),
          weaponKills: nextWeaponKills,
          byMode: {
            ...prev.stats.byMode,
            [s.modeId]: {
              matches: prevMode.matches + 1,
              wins: prevMode.wins + (s.victory ? 1 : 0),
              eliminations: prevMode.eliminations + s.eliminations,
              bestElims: Math.max(prevMode.bestElims, s.eliminations),
            },
          },
        },
        quests: updateQuestProgress(prev.quests, {
          eliminations: s.eliminations,
          chests: s.chestsOpened,
          builds: s.buildsPlaced,
          damage: s.damageDealt,
          survivalSec: s.survivalSec,
          placement: s.placement,
          victory: s.victory,
        }),
        history: [rec, ...prev.history].slice(0, 30),
        transactions: nextTx,
      };
    });
  }, []);

  const callbacksRef = useRef({
    onHudUpdate: (snap: HudSnapshot) => setHud(snap),
    onMatchEnd: (s: MatchSummary) => {
      setSummary(s);
      setMapOpen(false);
      setInventoryOpen(false);
      const rep = engineRef.current?.getLastReplay() ?? null;
      if (rep) setLastReplay(rep);
      void recordMatchLocallyOrServer(s);
    },
    onToggleMap: () => {
      setInventoryOpen(false);
      setMapOpen((prev) => !prev);
    },
    onToggleInventory: () => {
      setMapOpen(false);
      setInventoryOpen((prev) => !prev);
    },
    onScreenChange: (next: GameScreenState) => {
      setScreen(next);
      if (next !== 'playing') {
        setMapOpen(false);
        setInventoryOpen(false);
      }
      if (next === 'title') {
        document.body.dataset.state = 'title';
      } else {
        document.body.dataset.state = next;
      }
    },
  });

  // Mount Three.js renderer strictly once
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;
    let engine: FortdayEngine | null = null;
    try {
      engine = new FortdayEngine(mount, {
        onHudUpdate: (s) => callbacksRef.current.onHudUpdate(s),
        onMatchEnd: (s) => callbacksRef.current.onMatchEnd(s),
        onToggleMap: () => callbacksRef.current.onToggleMap(),
        onToggleInventory: () => callbacksRef.current.onToggleInventory(),
        onScreenChange: (st) => callbacksRef.current.onScreenChange(st),
      });
      engineRef.current = engine;
      engine.setSettings(settings);
      engine.setCosmetics(
        profileRef.current.equipped,
        profileRef.current.username,
        profileRef.current.customSkins,
      );

      // Support ?autostart=1 and optional ?mode=training / box_fights / etc.
      const params = new URLSearchParams(window.location.search);
      const qMode = params.get('mode');
      let initialCfg = configRef.current;
      if (qMode && GAME_MODE_BY_ID[qMode]) {
        const md = GAME_MODE_BY_ID[qMode];
        initialCfg = {
          ...initialCfg,
          modeId: md.id as GameModeId,
          teamMode: md.teamMode,
          buildRules: md.buildRules,
          botCount: md.defaultBots,
        };
        setConfig(initialCfg);
        configRef.current = initialCfg;
      }
      if (params.get('autostart') === '1') {
        document.body.dataset.state = 'playing';
        engine.startMatch(initialCfg, true);
      } else {
        document.body.dataset.state = 'title';
      }
    } catch (err) {
      setWebglError(err instanceof Error ? err.message : 'WebGL indisponível neste navegador.');
    }

    return () => {
      engine?.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync settings to engine & non-sensitive local preferences
  useEffect(() => {
    engineRef.current?.setSettings(settings);
    try {
      window.localStorage.setItem('fortday_settings_v2', JSON.stringify(settings));
    } catch {
      // ignore
    }
  }, [settings]);

  // Sync equipped cosmetics & custom skins to live 3D character + lobby background
  useEffect(() => {
    engineRef.current?.setCosmetics(profile.equipped, profile.username, profile.customSkins);
    const bg = LOBBY_BACKGROUNDS.find((b) => b.id === profile.equipped.lobbyBgId);
    if (bg) engineRef.current?.setLobbyBackground(bg);
  }, [profile.equipped, profile.username, profile.customSkins]);

  // Pause look/fire when any modal is open
  useEffect(() => {
    engineRef.current?.setModalOpen(mapOpen || inventoryOpen || authOpen || modesOpen);
  }, [mapOpen, inventoryOpen, authOpen, modesOpen]);

  const requestMatchToken = useCallback(async (modeId: GameModeId) => {
    const token = authTokenRef.current;
    if (!token || profileRef.current.isGuest) {
      activeMatchTokenRef.current = undefined;
      return;
    }
    try {
      const res = await fetch('/api/match/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ modeId }),
      });
      if (res.ok) {
        const d = await res.json();
        activeMatchTokenRef.current = typeof d.matchToken === 'string' ? d.matchToken : undefined;
      }
    } catch {
      activeMatchTokenRef.current = undefined;
    }
  }, []);

  const launchMatchNow = useCallback(
    (cfg: MatchConfig, instantGround: boolean) => {
      if (loadingTimerRef.current !== null) {
        window.clearTimeout(loadingTimerRef.current);
        loadingTimerRef.current = null;
      }
      setLoadingMatch(null);
      document.body.dataset.state = 'playing';
      void requestMatchToken(cfg.modeId);
      engineRef.current?.startMatch(cfg, instantGround);
    },
    [requestMatchToken],
  );

  const handlePlay = useCallback(
    (instantGround = false, overrideConfig?: MatchConfig) => {
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      const cfg = overrideConfig ?? configRef.current;
      setSummary(null);
      setMapOpen(false);
      setInventoryOpen(false);
      setAuthOpen(false);
      setModesOpen(false);
      engineRef.current?.stopLobbyMusic();
      setMusicPlaying(false);
      if (instantGround) {
        launchMatchNow(cfg, true);
        return;
      }
      setLoadingMatch({ cfg, instantGround: false });
      if (loadingTimerRef.current !== null) window.clearTimeout(loadingTimerRef.current);
      loadingTimerRef.current = window.setTimeout(() => {
        launchMatchNow(cfg, false);
      }, 640);
    },
    [launchMatchNow],
  );

  useEffect(() => {
    return () => {
      if (loadingTimerRef.current !== null) {
        window.clearTimeout(loadingTimerRef.current);
      }
    };
  }, []);

  const handlePlayStudioMap = useCallback(
    (map: StudioMap) => {
      setSummary(null);
      setModesOpen(false);
      setAuthOpen(false);
      engineRef.current?.stopLobbyMusic();
      setMusicPlaying(false);
      document.body.dataset.state = 'playing';
      activeMatchTokenRef.current = undefined;
      engineRef.current?.startCustomMap(map, configRef.current);
    },
    [],
  );

  const handlePreviewEvent = useCallback(
    (weather: WeatherType, bg: LobbyBgDef) => {
      engineRef.current?.setLobbyBackground(bg);
      engineRef.current?.setPreviewWeather(weather);
      setLobbyTab('play');
      notify(`Pré-visualização aplicada no Lobby (${bg.name}).`);
    },
    [notify],
  );

  const handlePlayEvent = useCallback(
    (ev: LiveEventDef) => {
      const next: MatchConfig = {
        ...configRef.current,
        modeId: 'br_solo',
        teamMode: 'solo',
        buildRules: 'build',
        weather: ev.previewWeather,
        seasonTheme:
          ev.previewWeather === 'snow'
            ? 'frost_winter'
            : ev.previewWeather === 'fog'
              ? 'amber_autumn'
              : 'solar_summer',
      };
      setConfig(next);
      configRef.current = next;
      handlePlay(false, next);
    },
    [handlePlay],
  );

  // Enter / Space shortcut on main Lobby Play screen
  useEffect(() => {
    if (screen !== 'title' || lobbyTab !== 'play' || authOpen || modesOpen) return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        ['INPUT', 'SELECT', 'BUTTON', 'TEXTAREA'].includes(target.tagName)
      ) {
        return;
      }
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        handlePlay(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [screen, lobbyTab, authOpen, modesOpen, handlePlay]);

  // Cosmetics & Progression Handlers
  const handleEquip = async (partial: Partial<EquippedCosmetics>) => {
    setProfile((prev) => ({ ...prev, equipped: { ...prev.equipped, ...partial } }));
    if (authToken && !profile.isGuest) {
      try {
        const res = await fetch('/api/profile/cosmetics', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
          body: JSON.stringify(partial),
        });
        if (res.ok) {
          const data = await res.json();
          if (data.profile) setProfile(data.profile);
        }
      } catch {
        // keep optimistic state
      }
    }
  };

  const handleBuyShopItem = async (category: ShopCategory, itemId: string) => {
    if (!authToken || profile.isGuest) {
      setAuthOpen(true);
      return;
    }
    try {
      const res = await fetch('/api/profile/shop/buy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
        body: JSON.stringify({ category, itemId }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify(data.error || 'Não foi possível concluir a compra.');
        return;
      }
      setProfile(data.profile);
      notify('Cosmético desbloqueado e enviado para o Cacifo!');
    } catch {
      notify('Erro de ligação ao servidor.');
    }
  };

  const handleClaimQuest = async (questId: string): Promise<string | null> => {
    if (authToken && !profile.isGuest) {
      try {
        const res = await fetch('/api/profile/quests/claim', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
          body: JSON.stringify({ questId }),
        });
        const data = await res.json();
        if (!res.ok) return data.error || 'Erro ao resgatar missão.';
        setProfile(data.profile);
        return null;
      } catch {
        return 'Erro de ligação ao servidor.';
      }
    }
    const def = QUESTS.find((q) => q.id === questId);
    if (!def) return 'Missão inválida.';
    setProfile((prev) => {
      const nextXp = prev.xp + def.xpReward;
      return {
        ...prev,
        xp: nextXp,
        level: computeLevelFromXp(nextXp).level,
        quests: prev.quests.map((q) => (q.id === questId ? { ...q, claimed: true } : q)),
      };
    });
    return null;
  };

  const handleClaimPassTier = async (tierNum: number) => {
    if (authToken && !profile.isGuest) {
      try {
        const res = await fetch('/api/profile/pass/claim', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
          body: JSON.stringify({ tier: tierNum }),
        });
        const data = await res.json();
        if (!res.ok) {
          notify(data.error || 'Erro ao resgatar patamar.');
          return;
        }
        setProfile(data.profile);
        notify(`Patamar #${tierNum} resgatado!`);
      } catch {
        notify('Erro de ligação ao servidor.');
      }
      return;
    }
    const tier = BATTLE_PASS_TIERS.find((t) => t.tier === tierNum);
    if (!tier || profile.xp < tier.xpRequired) {
      notify('XP insuficiente para este patamar.');
      return;
    }
    setProfile((prev) => {
      const add = (arr: string[], id?: string) => (id && !arr.includes(id) ? [...arr, id] : arr);
      const fcBonus = tier.rewardType === 'fc' ? tier.fcAmount ?? 0 : 0;
      return {
        ...prev,
        fortCoins: prev.fortCoins + fcBonus,
        credits: prev.credits + fcBonus,
        ownedSkins: tier.rewardType === 'skin' ? add(prev.ownedSkins, tier.rewardId) : prev.ownedSkins,
        ownedBackBlings: tier.rewardType === 'backbling' ? add(prev.ownedBackBlings, tier.rewardId) : prev.ownedBackBlings,
        ownedGliders: tier.rewardType === 'glider' ? add(prev.ownedGliders, tier.rewardId) : prev.ownedGliders,
        ownedPickaxes: tier.rewardType === 'pickaxe' ? add(prev.ownedPickaxes, tier.rewardId) : prev.ownedPickaxes,
        ownedWraps: tier.rewardType === 'wrap' ? add(prev.ownedWraps, tier.rewardId) : prev.ownedWraps,
        ownedEmotes: tier.rewardType === 'emote' ? add(prev.ownedEmotes, tier.rewardId) : prev.ownedEmotes,
        ownedTrails: tier.rewardType === 'trail' ? add(prev.ownedTrails, tier.rewardId) : prev.ownedTrails,
        ownedLobbyBgs: tier.rewardType === 'lobby_bg' ? add(prev.ownedLobbyBgs, tier.rewardId) : prev.ownedLobbyBgs,
        ownedMusic: tier.rewardType === 'music' ? add(prev.ownedMusic, tier.rewardId) : prev.ownedMusic,
        ownedBanners: tier.rewardType === 'banner' ? add(prev.ownedBanners, tier.rewardId) : prev.ownedBanners,
        ownedVictoryFx: tier.rewardType === 'victory_fx' ? add(prev.ownedVictoryFx, tier.rewardId) : prev.ownedVictoryFx,
        unlockedTitles: tier.rewardType === 'title' ? add(prev.unlockedTitles, tier.rewardId) : prev.unlockedTitles,
        claimedPassTiers: [...prev.claimedPassTiers, tierNum],
      };
    });
    notify(`Patamar #${tierNum} resgatado!`);
  };

  const handleSavePreset = async (name: string) => {
    if (!authToken) { setAuthOpen(true); return; }
    const res = await fetch('/api/profile/presets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
      body: JSON.stringify({ name }),
    });
    const d = await res.json();
    if (!res.ok) { notify(d.error || 'Erro ao guardar preset.'); return; }
    setProfile(d.profile);
    notify(`Preset "${name}" guardado!`);
  };

  const handleDeletePreset = async (id: string) => {
    if (!authToken) return;
    const res = await fetch(`/api/profile/presets/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${authToken}` },
    });
    if (res.ok) {
      const d = await res.json();
      setProfile(d.profile);
      notify('Preset eliminado.');
    }
  };

  const handleCreateCustomSkin = async (data: {
    name: string;
    primary: string;
    secondary: string;
    accent: string;
    visor: string;
    skinTone: string;
    helmetStyle: SkinDef['helmetStyle'];
    hasCape: boolean;
  }): Promise<string | null> => {
    if (!authToken) return 'Inicia sessão primeiro.';
    try {
      const res = await fetch('/api/profile/custom-skin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
        body: JSON.stringify(data),
      });
      const d = await res.json();
      if (!res.ok) return d.error || 'Erro ao guardar skin.';
      setProfile(d.profile);
      notify(`Skin "${d.skin?.name ?? data.name}" criada e equipada!`);
      return null;
    } catch {
      return 'Erro de ligação ao servidor.';
    }
  };

  const handleDeleteCustomSkin = async (id: string) => {
    if (!authToken) return;
    const res = await fetch(`/api/profile/custom-skin/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${authToken}` },
    });
    if (res.ok) {
      const d = await res.json();
      setProfile(d.profile);
      notify('Skin personalizada removida.');
    }
  };

  const handleUpdateBio = async (bio: string) => {
    if (!authToken) { setAuthOpen(true); return; }
    const res = await fetch('/api/profile/bio', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
      body: JSON.stringify({ bio }),
    });
    const d = await res.json();
    if (!res.ok) { notify(d.error || 'Biografia bloqueada pela moderação.'); return; }
    setProfile(d.profile);
    notify('Biografia atualizada!');
  };

  const handleSaveSettingsCloud = async () => {
    if (!authToken) { setAuthOpen(true); return; }
    const res = await fetch('/api/profile/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
      body: JSON.stringify({ settings }),
    });
    if (res.ok) {
      const d = await res.json();
      if (d.profile) setProfile(d.profile);
      notify('Definições sincronizadas com a tua conta!');
    } else {
      notify('Erro ao guardar definições.');
    }
  };

  const handleAddFriend = async (query: string) => {
    if (!authToken || profile.isGuest) {
      setAuthOpen(true);
      return;
    }
    const res = await fetch('/api/friends/add', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
      body: JSON.stringify({ query }),
    });
    const d = await res.json();
    if (!res.ok) { notify(d.error || 'Não foi possível adicionar amigo.'); return; }
    setProfile(d.profile);
    notify('Amigo adicionado!');
  };

  const handleRemoveFriend = async (playerCode: string) => {
    if (!authToken || profile.isGuest) return;
    const res = await fetch('/api/friends/remove', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
      body: JSON.stringify({ playerCode }),
    });
    if (res.ok) {
      const d = await res.json();
      setProfile(d.profile);
      notify('Amigo removido.');
    }
  };

  const handleLogout = async () => {
    if (authToken) {
      fetch('/api/auth/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${authToken}` },
      }).catch(() => {});
    }
    setAuthToken(null);
    setProfile(createGuestProfile());
    setAuthOpen(false);
    notify('Sessão terminada.');
  };

  const handleWatchReplay = () => {
    const rep = lastReplay ?? engineRef.current?.getLastReplay() ?? null;
    if (!rep || rep.frames.length === 0) {
      notify('Nenhum replay gravado nesta sessão ainda.');
      return;
    }
    setLastReplay(rep);
    engineRef.current?.startReplay(rep);
  };

  const showMobileControls =
    screen === 'playing' &&
    hud !== null &&
    !hud.spectating &&
    !hud.photoMode &&
    !mapOpen &&
    !inventoryOpen &&
    (settings.touchControls === 'always' || (settings.touchControls === 'auto' && isNarrowOrTouch));

  return (
    <main className="relative w-full h-full overflow-hidden bg-[#0b1628]">
      {/* Isolated WebGL mount container */}
      <div ref={canvasMountRef} className="fixed inset-0 z-0 w-full h-full" />

      {/* Global Toast */}
      {toast && (
        <div
          role="status"
          className="fixed top-16 left-1/2 z-[60] -translate-x-1/2 rounded-lg border border-[#f5b800]/60 bg-[#081223]/96 px-4 py-2 text-xs font-bold text-white shadow-xl"
        >
          {toast}
        </div>
      )}

      {/* Graceful WebGL fallback */}
      {webglError && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0b1628] p-6 text-center">
          <div className="max-w-md bg-[#112038] border border-white/15 rounded-lg p-6">
            <h1 className="font-display text-3xl font-extrabold text-[#f5b800] uppercase mb-2">
              FORTDAY — WebGL Indisponível
            </h1>
            <p className="text-sm text-slate-300">{webglError}</p>
          </div>
        </div>
      )}

      {/* 3D Lobby Shell */}
      {screen === 'title' && (
        <LobbyOverlay
          tab={lobbyTab}
          onTabChange={setLobbyTab}
          profile={profile}
          authToken={authToken}
          config={config}
          onConfigChange={setConfig}
          settings={settings}
          onSettingsChange={setSettings}
          onSaveSettingsCloud={handleSaveSettingsCloud}
          musicPlaying={musicPlaying}
          onToggleLobbyMusic={() => {
            const playing = engineRef.current?.toggleLobbyMusic(profile.equipped.musicId) ?? false;
            setMusicPlaying(playing);
          }}
          onPreviewMusic={(trackId) => {
            engineRef.current?.playLobbyMusicTrack(trackId);
            setMusicPlaying(true);
          }}
          onPreviewEmote={(id) => engineRef.current?.previewLobbyEmote(id)}
          cameraView={cameraView}
          onChangeCameraView={(view) => {
            setCameraView(view);
            engineRef.current?.setLobbyCameraView(view);
          }}
          onOpenModes={() => setModesOpen(true)}
          onPlay={handlePlay}
          onPlayStudioMap={handlePlayStudioMap}
          onPreviewEvent={handlePreviewEvent}
          onPlayEvent={handlePlayEvent}
          onOpenAuth={() => setAuthOpen(true)}
          onEquip={handleEquip}
          onBuyShopItem={handleBuyShopItem}
          onClaimQuest={handleClaimQuest}
          onClaimPassTier={handleClaimPassTier}
          onSavePreset={handleSavePreset}
          onDeletePreset={handleDeletePreset}
          onCreateCustomSkin={handleCreateCustomSkin}
          onDeleteCustomSkin={handleDeleteCustomSkin}
          onUpdateBio={handleUpdateBio}
          onAddFriend={handleAddFriend}
          onRemoveFriend={handleRemoveFriend}
          onProfileUpdate={setProfile}
          onNotify={notify}
          hasLastReplay={Boolean(lastReplay && lastReplay.frames.length > 0)}
          onWatchLastReplay={handleWatchReplay}
          timeOfDayPreview={timeOfDayPreview}
          onChangeTimeOfDayPreview={(t) => {
            setTimeOfDayPreview(t);
            engineRef.current?.setTimeOfDayPreview(t);
          }}
          onDetectHardware={() => engineRef.current?.getHardwareRecommendation() ?? null}
        />
      )}

      {/* Sleek Animated Match Loading Transition (manual start only, bypassed on ?autostart=1) */}
      {loadingMatch && (
        <LoadingScreen
          modeLabel={GAME_MODE_BY_ID[loadingMatch.cfg.modeId]?.name ?? loadingMatch.cfg.modeId}
          mapLabel={GAME_MODE_BY_ID[loadingMatch.cfg.modeId]?.mapLabel ?? 'Ilha Aurora'}
          teamLabel={
            loadingMatch.cfg.teamMode === 'squads'
              ? 'Squads (4)'
              : loadingMatch.cfg.teamMode === 'duos'
                ? 'Duos (2)'
                : 'Solo'
          }
          onSkip={() => launchMatchNow(loadingMatch.cfg, loadingMatch.instantGround)}
        />
      )}

      {/* 12-Mode Selector Modal */}
      <ModesModal
        open={modesOpen}
        config={config}
        onClose={() => setModesOpen(false)}
        onChangeConfig={setConfig}
        onPreviewSeason={(s) => engineRef.current?.setSeasonTheme(s)}
        onPreviewWeather={(w) => engineRef.current?.setPreviewWeather(w)}
        onPlayNow={(next) => {
          setConfig(next);
          handlePlay(false, next);
        }}
      />

      {/* Active Gameplay HUD */}
      {screen === 'playing' && hud && !hud.photoMode && (
        <GameHud
          hud={hud}
          settings={settings}
          mapOpen={mapOpen}
          inventoryOpen={inventoryOpen}
          onToggleMap={() => { setInventoryOpen(false); setMapOpen((v) => !v); }}
          onToggleInventory={() => { setMapOpen(false); setInventoryOpen((v) => !v); }}
          onToggleMute={() => setSettings((s) => ({ ...s, muted: !s.muted }))}
          onPause={() => engineRef.current?.pauseGame()}
          onSelectSlot={(slot) => engineRef.current?.selectSlot(slot)}
          onDropSlot={(slot) => engineRef.current?.dropSlot(slot)}
          onSwapSlots={(a, b) => engineRef.current?.swapSlots(a, b)}
          onToggleBuild={() => engineRef.current?.toggleBuildMode()}
          onSelectBuildPiece={(pc) => engineRef.current?.enterBuildPiece(pc)}
          onCycleMaterial={() => engineRef.current?.cycleBuildMaterial()}
          onSetPing={(x, z) => engineRef.current?.setPing(x, z)}
          onCycleSpectate={(dir) => engineRef.current?.cycleSpectate(dir)}
          onToggleProSpectate={() => engineRef.current?.toggleProSpectate()}
          onToggleFreeCam={() => engineRef.current?.toggleSpectateFreeCam()}
          onSkipIntro={() => engineRef.current?.skipIntro()}
          onExitSpectate={() => engineRef.current?.exitSpectatorToSummary()}
          onTriggerInspect={() => engineRef.current?.triggerInspect()}
          onTriggerEmote={() => engineRef.current?.triggerEmote()}
          onTriggerDrone={() => engineRef.current?.triggerDrone()}
          onTogglePhotoMode={() => engineRef.current?.togglePhotoMode()}
          onSetTrainingDrill={(d) => engineRef.current?.setTrainingDrill(d)}
        />
      )}

      {/* Mobile Touch Controls */}
      {showMobileControls && hud && (
        <MobileControls
          scale={settings.hudScale}
          dropPhase={hud.dropPhase}
          buildMode={hud.buildMode}
          buildPiece={hud.buildPiece}
          zeroBuild={hud.buildRules === 'zero_build'}
          hasInteract={Boolean(hud.interactPrompt)}
          canEditBuild={hud.canEditLookedBuild}
          onMove={(nx, ny) => engineRef.current?.setTouchMove(nx, ny)}
          onLook={(dx, dy) => engineRef.current?.addTouchLook(dx, dy)}
          onFire={(active) => engineRef.current?.setTouchFire(active)}
          onAim={(active) => engineRef.current?.setTouchAim(active)}
          onJump={() => engineRef.current?.triggerTouchJump()}
          onCrouch={() => engineRef.current?.toggleCrouchOrSlide()}
          onReload={() => engineRef.current?.triggerTouchReload()}
          onInteract={() => engineRef.current?.triggerTouchInteract()}
          onToggleBuild={() => engineRef.current?.toggleBuildMode()}
          onSelectPiece={(pc) => engineRef.current?.enterBuildPiece(pc)}
          onEditBuild={() => engineRef.current?.triggerTouchEdit()}
        />
      )}

      {/* 360° Replay Mode Overlay */}
      {screen === 'replay' && hud && !hud.photoMode && (
        <ReplayOverlay
          replay={lastReplay}
          time={hud.replayTime ?? 0}
          duration={hud.replayDuration ?? lastReplay?.durationSec ?? 1}
          playing={hud.replayPlaying ?? false}
          camMode={hud.replayCamMode ?? 'orbit360'}
          onTogglePlay={() => engineRef.current?.setReplayPlaying(!(hud.replayPlaying ?? false))}
          onSeek={(t) => engineRef.current?.seekReplay(t)}
          onSpeed={(sp) => engineRef.current?.setReplaySpeed(sp)}
          onCamMode={(m) => engineRef.current?.setReplayCamMode(m)}
          onOpenPhoto={() => engineRef.current?.togglePhotoMode()}
          onExit={() => {
            engineRef.current?.exitReplay();
            setLobbyTab('play');
          }}
        />
      )}

      {/* Photo Mode Overlay */}
      {(screen === 'playing' || screen === 'replay') && hud?.photoMode && (
        <PhotoModeOverlay
          onChangeParams={(fov, tilt) => engineRef.current?.setPhotoParams(fov, tilt)}
          onCapture={() => engineRef.current?.captureScreenshotDataUrl() ?? null}
          onExit={() => engineRef.current?.togglePhotoMode()}
          onNotify={notify}
        />
      )}

      {/* Pause Modal */}
      {screen === 'paused' && (
        <PauseModal
          onResume={() => engineRef.current?.resumeGame()}
          onRestart={() => handlePlay(false)}
          onPhotoMode={() => {
            engineRef.current?.resumeGame();
            engineRef.current?.togglePhotoMode();
          }}
          onOpenSettings={() => {
            engineRef.current?.returnToLobby();
            setLobbyTab('settings');
          }}
          onLobby={() => {
            engineRef.current?.returnToLobby();
            setLobbyTab('play');
          }}
        />
      )}

      {/* Victory / End Match Modal */}
      {screen === 'gameover' && summary && (
        <EndMatchModal
          summary={summary}
          isGuest={profile.isGuest}
          onPlayAgain={() => handlePlay(false)}
          onSpectate={() => engineRef.current?.enterSpectator()}
          onWatchReplay={summary.hasReplay ? handleWatchReplay : undefined}
          onLobby={() => {
            engineRef.current?.returnToLobby();
            setLobbyTab('play');
          }}
        />
      )}

      {/* Account Auth Modal */}
      <AuthModal
        open={authOpen}
        profile={profile}
        onClose={() => setAuthOpen(false)}
        onAuthSuccess={(token, nextProfile) => {
          setAuthToken(token);
          setProfile(nextProfile);
          if (nextProfile.savedSettings) {
            setSettings({
              ...DEFAULT_SETTINGS,
              ...nextProfile.savedSettings,
              keybinds: {
                ...DEFAULT_SETTINGS.keybinds,
                ...(nextProfile.savedSettings.keybinds ?? {}),
              },
            });
          }
          notify(`Bem-vindo, ${nextProfile.username}!`);
        }}
        onLogout={handleLogout}
      />
    </main>
  );
}
