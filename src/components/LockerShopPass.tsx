import { useMemo, useState } from 'react';
import {
  Check,
  Coins,
  Crown,
  Dices,
  Eye,
  History,
  Lock,
  Music,
  Palette,
  Play,
  Plus,
  RotateCcw,
  ShoppingBag,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  BACK_BLINGS,
  BANNERS,
  BATTLE_PASS_100,
  EMOTES,
  GLIDERS,
  LOBBY_BACKGROUNDS,
  MUSIC_TRACKS,
  PICKAXES,
  RARITY_META,
  SEASON_INFO,
  SKINS,
  TRAILS,
  VICTORY_FX,
  WRAPS,
} from '../game/catalog';
import { computeLevelFromXp, getDailyShopIndices } from '../game/rules';
import type {
  CosmeticCollection,
  EquippedCosmetics,
  ShopCategory,
  SkinDef,
  UserProfile,
} from '../game/types';

const COLLECTIONS: Array<'Todas' | CosmeticCollection> = [
  'Todas',
  'Streetwear',
  'Cyber',
  'Shadow',
  'Winter',
  'Royal',
  'Military',
  'Futuristic',
  'Fantasy',
  'Luxury',
];

type LockerSection =
  | 'skin'
  | 'backbling'
  | 'pickaxe'
  | 'glider'
  | 'emote'
  | 'trail'
  | 'wrap'
  | 'lobby_bg'
  | 'music'
  | 'banner'
  | 'victory_fx'
  | 'title'
  | 'presets'
  | 'creator';

const LOCKER_TABS: Array<{ id: LockerSection; label: string }> = [
  { id: 'skin', label: 'Skins' },
  { id: 'backbling', label: 'Mochilas' },
  { id: 'pickaxe', label: 'Picaretas' },
  { id: 'glider', label: 'Planadores' },
  { id: 'emote', label: 'Emotes' },
  { id: 'trail', label: 'Rastos' },
  { id: 'wrap', label: 'Wraps' },
  { id: 'lobby_bg', label: 'Fundos' },
  { id: 'music', label: 'Música' },
  { id: 'banner', label: 'Banners' },
  { id: 'victory_fx', label: 'Vitória' },
  { id: 'title', label: 'Títulos' },
  { id: 'presets', label: 'Presets' },
  { id: 'creator', label: 'Criar Skin' },
];

type LockerProps = {
  profile: UserProfile;
  cameraView: 'front' | 'back' | 'studio';
  onChangeCameraView: (view: 'front' | 'back' | 'studio') => void;
  onEquip: (patch: Partial<EquippedCosmetics>) => void;
  onPreviewEmote: (emoteId: string) => void;
  onPreviewMusic: (trackId: string) => void;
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
  onOpenAuth: () => void;
};

export function LockerPanel({
  profile,
  cameraView,
  onChangeCameraView,
  onEquip,
  onPreviewEmote,
  onPreviewMusic,
  onSavePreset,
  onDeletePreset,
  onCreateCustomSkin,
  onDeleteCustomSkin,
  onOpenAuth,
}: LockerProps) {
  const [section, setSection] = useState<LockerSection>('skin');
  const [colFilter, setColFilter] = useState<'Todas' | CosmeticCollection>('Todas');
  const [presetName, setPresetName] = useState('');

  // Skin Creator state
  const [cName, setCName] = useState('Aurora Prime');
  const [cPrimary, setCPrimary] = useState('#1d4ed8');
  const [cSecondary, setCSecondary] = useState('#f5b800');
  const [cAccent, setCAccent] = useState('#22d3ee');
  const [cVisor, setCVisor] = useState('#38bdf8');
  const [cTone, setCTone] = useState('#d9a482');
  const [cHelmet, setCHelmet] = useState<SkinDef['helmetStyle']>('visor');
  const [cCape, setCCape] = useState(true);
  const [cError, setCError] = useState<string | null>(null);
  const [cBusy, setCBusy] = useState(false);

  const allSkins = useMemo(() => [...SKINS, ...profile.customSkins], [profile.customSkins]);
  const equippedSkin = allSkins.find((s) => s.id === profile.equipped.skinId) ?? SKINS[0];

  const randomizeLoadout = () => {
    const pick = <T,>(arr: T[], fallback: T): T =>
      arr.length > 0 ? arr[Math.floor(Math.random() * arr.length)] : fallback;
    onEquip({
      skinId: pick(profile.ownedSkins, 'vanguard_sol'),
      skinStyleId: '',
      backBlingId: pick(profile.ownedBackBlings, 'bb_pack_sol'),
      pickaxeId: pick(profile.ownedPickaxes, 'pico_aurora'),
      gliderId: pick(profile.ownedGliders, 'asa_aurora'),
      emoteId: pick(profile.ownedEmotes, 'em_aceno'),
      trailId: pick(profile.ownedTrails, 'tr_brisa'),
      wrapId: pick(profile.ownedWraps, 'wrap_aurora'),
      lobbyBgId: pick(profile.ownedLobbyBgs, 'bg_aurora'),
      musicId: pick(profile.ownedMusic, 'mus_aurora'),
      bannerId: pick(profile.ownedBanners, 'bn_sol'),
      victoryFxId: pick(profile.ownedVictoryFx, 'vfx_ouro'),
      title: pick(profile.unlockedTitles, 'Recruta Aurora'),
    });
  };

  const handleCreateSkin = async () => {
    setCError(null);
    if (profile.isGuest) {
      onOpenAuth();
      return;
    }
    setCBusy(true);
    const err = await onCreateCustomSkin({
      name: cName,
      primary: cPrimary,
      secondary: cSecondary,
      accent: cAccent,
      visor: cVisor,
      skinTone: cTone,
      helmetStyle: cHelmet,
      hasCape: cCape,
    });
    setCBusy(false);
    if (err) setCError(err);
    else setSection('skin');
  };

  return (
    <div className="pointer-events-none flex h-full w-full flex-col justify-end p-3 sm:flex-row sm:items-stretch sm:justify-between sm:p-5">
      {/* Left Translucent Drawer — keeps center 3D hero completely unobstructed */}
      <div className="hud-panel pointer-events-auto flex max-h-[62vh] w-full flex-col overflow-hidden rounded-xl border border-white/18 bg-[#081223]/92 sm:max-h-full sm:w-[440px] lg:w-[490px]">
        <div className="flex items-center justify-between gap-2 border-b border-white/10 px-4 py-3">
          <div>
            <h2 className="font-display text-2xl font-black tracking-wide text-white uppercase leading-none">
              Cacifo 3D
            </h2>
            <p className="text-[11px] text-slate-300">
              100% cosmético · Zero pay-to-win · Visualização ao vivo
            </p>
          </div>
          <button
            type="button"
            onClick={randomizeLoadout}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-[#f5b800]/45 bg-[#f5b800]/15 px-2.5 py-1.5 text-[11px] font-extrabold text-[#f5b800] uppercase hover:bg-[#f5b800]/25"
            title="Combinação aleatória"
          >
            <Dices className="h-3.5 w-3.5" /> Aleatório
          </button>
        </div>

        {/* Category Pills Row */}
        <div className="flex items-center gap-1 overflow-x-auto border-b border-white/10 bg-[#0b182e]/90 px-3 py-2 fortday-scroll">
          {LOCKER_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setSection(t.id);
                if (t.id === 'backbling') onChangeCameraView('back');
                else if (t.id === 'skin' || t.id === 'creator') onChangeCameraView('front');
              }}
              className={`shrink-0 cursor-pointer rounded px-2.5 py-1 text-[11px] font-extrabold tracking-wide uppercase transition ${
                section === t.id
                  ? 'bg-[#f5b800] text-[#081223]'
                  : 'bg-white/5 text-slate-300 hover:bg-white/12 hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Content Scroll */}
        <div className="flex-1 overflow-y-auto p-3.5 fortday-scroll">
          {section === 'skin' && (
            <div className="space-y-3">
              {/* Collection filter */}
              <div className="flex flex-wrap gap-1">
                {COLLECTIONS.map((col) => (
                  <button
                    key={col}
                    type="button"
                    onClick={() => setColFilter(col)}
                    className={`cursor-pointer rounded border px-2 py-0.5 text-[10px] font-bold uppercase ${
                      colFilter === col
                        ? 'border-sky-400 bg-sky-500/25 text-white'
                        : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    {col}
                  </button>
                ))}
              </div>

              {/* Active skin style variants */}
              {equippedSkin?.styles && equippedSkin.styles.length > 0 && (
                <div className="rounded-lg border border-[#f5b800]/35 bg-[#f5b800]/8 p-2.5">
                  <div className="mb-1.5 text-[10px] font-extrabold tracking-wider text-[#f5b800] uppercase">
                    Estilos de {equippedSkin.name}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => onEquip({ skinId: equippedSkin.id, skinStyleId: '' })}
                      className={`cursor-pointer rounded border px-2 py-1 text-[11px] font-bold ${
                        !profile.equipped.skinStyleId
                          ? 'border-[#f5b800] bg-[#f5b800] text-[#081223]'
                          : 'border-white/15 bg-white/5 text-slate-200'
                      }`}
                    >
                      Padrão
                    </button>
                    {equippedSkin.styles.map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => onEquip({ skinId: equippedSkin.id, skinStyleId: st.id })}
                        className={`inline-flex cursor-pointer items-center gap-1.5 rounded border px-2 py-1 text-[11px] font-bold ${
                          profile.equipped.skinStyleId === st.id
                            ? 'border-[#f5b800] bg-[#f5b800] text-[#081223]'
                            : 'border-white/15 bg-white/5 text-slate-200'
                        }`}
                      >
                        <span
                          className="h-2.5 w-2.5 rounded-full border border-black/30"
                          style={{ backgroundColor: st.primary }}
                        />
                        {st.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2">
                {allSkins
                  .filter((s) => colFilter === 'Todas' || s.collection === colFilter)
                  .map((s) => {
                    const owned =
                      profile.ownedSkins.includes(s.id) || s.unlockSource === 'custom';
                    const equipped = profile.equipped.skinId === s.id;
                    const rm = RARITY_META[s.rarity];
                    return (
                      <div
                        key={s.id}
                        className={`relative flex flex-col rounded-lg border p-2.5 transition ${
                          equipped
                            ? 'border-[#f5b800] bg-[#162d4d]'
                            : owned
                              ? 'border-white/12 bg-[#0d1d35] hover:border-white/30'
                              : 'border-white/8 bg-[#091426]/80 opacity-65'
                        }`}
                      >
                        <button
                          type="button"
                          disabled={!owned}
                          onClick={() => onEquip({ skinId: s.id, skinStyleId: '' })}
                          className="flex flex-1 cursor-pointer flex-col text-left disabled:cursor-not-allowed"
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span
                              className="h-4 w-4 rounded-full border border-white/30"
                              style={{
                                background: `linear-gradient(135deg, ${s.primary} 50%, ${s.accent} 50%)`,
                              }}
                            />
                            <span
                              className="text-[9px] font-extrabold uppercase"
                              style={{ color: rm.color }}
                            >
                              {s.unlockSource === 'custom' ? 'Personalizada' : rm.label}
                            </span>
                          </div>
                          <div className="mt-1.5 text-xs font-extrabold text-white truncate">
                            {s.name}
                          </div>
                          <div className="text-[10px] text-slate-400">
                            {s.collection}
                            {s.hasCape ? ' · Capa' : ''}
                            {s.reactive ? ' · Reativa' : ''}
                          </div>
                          <div className="mt-2 text-[10px] font-bold">
                            {equipped ? (
                              <span className="inline-flex items-center gap-1 text-[#f5b800]">
                                <Check className="h-3 w-3" /> Equipada
                              </span>
                            ) : owned ? (
                              <span className="text-sky-300">Equipar</span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-slate-400">
                                <Lock className="h-3 w-3" />
                                {s.unlockSource === 'pass'
                                  ? `Passe Nív. ${s.passTier}`
                                  : `${s.price} FC (Loja)`}
                              </span>
                            )}
                          </div>
                        </button>
                        {s.unlockSource === 'custom' && (
                          <button
                            type="button"
                            onClick={() => onDeleteCustomSkin(s.id)}
                            className="absolute right-2 bottom-2 cursor-pointer rounded p-1 text-rose-400 hover:bg-rose-500/20"
                            title="Eliminar skin personalizada"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    );
                  })}
              </div>
            </div>
          )}

          {section === 'backbling' && (
            <div className="grid grid-cols-2 gap-2">
              {BACK_BLINGS.map((b) => {
                const owned = profile.ownedBackBlings.includes(b.id);
                const eq = profile.equipped.backBlingId === b.id;
                return (
                  <button
                    key={b.id}
                    type="button"
                    disabled={!owned}
                    onClick={() => onEquip({ backBlingId: b.id })}
                    className={`cursor-pointer rounded-lg border p-2.5 text-left transition disabled:cursor-not-allowed ${
                      eq
                        ? 'border-[#f5b800] bg-[#162d4d]'
                        : owned
                          ? 'border-white/12 bg-[#0d1d35] hover:border-white/30'
                          : 'border-white/8 bg-[#091426]/80 opacity-60'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className="h-4 w-4 rounded border border-white/30"
                        style={{ backgroundColor: b.color }}
                      />
                      <span
                        className="text-[9px] font-extrabold uppercase"
                        style={{ color: RARITY_META[b.rarity].color }}
                      >
                        {b.shape}
                      </span>
                    </div>
                    <div className="mt-1.5 text-xs font-extrabold text-white">{b.name}</div>
                    <div className="mt-1 text-[10px] text-slate-300">
                      {eq ? 'Equipada' : owned ? 'Equipar' : b.unlockSource === 'pass' ? `Passe Nív. ${b.passTier}` : `${b.price} FC`}
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {section === 'pickaxe' && (
            <div className="grid grid-cols-2 gap-2">
              {PICKAXES.map((p) => {
                const owned = profile.ownedPickaxes.includes(p.id);
                const eq = profile.equipped.pickaxeId === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    disabled={!owned}
                    onClick={() => onEquip({ pickaxeId: p.id })}
                    className={`cursor-pointer rounded-lg border p-2.5 text-left transition disabled:cursor-not-allowed ${
                      eq ? 'border-[#f5b800] bg-[#162d4d]' : owned ? 'border-white/12 bg-[#0d1d35]' : 'border-white/8 bg-[#091426]/80 opacity-60'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="h-3.5 w-6 rounded-sm" style={{ background: `linear-gradient(90deg, ${p.headColor}, ${p.edgeColor})` }} />
                      <span className="text-[9px] font-extrabold uppercase" style={{ color: RARITY_META[p.rarity].color }}>{RARITY_META[p.rarity].label}</span>
                    </div>
                    <div className="mt-1.5 text-xs font-extrabold text-white">{p.name}</div>
                    <div className="mt-1 text-[10px] text-slate-300">
                      {eq ? 'Equipada' : owned ? 'Equipar' : p.unlockSource === 'pass' ? `Passe Nív. ${p.passTier}` : `${p.price} FC`}
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {section === 'glider' && (
            <div className="grid grid-cols-2 gap-2">
              {GLIDERS.map((g) => {
                const owned = profile.ownedGliders.includes(g.id);
                const eq = profile.equipped.gliderId === g.id;
                return (
                  <button
                    key={g.id}
                    type="button"
                    disabled={!owned}
                    onClick={() => onEquip({ gliderId: g.id })}
                    className={`cursor-pointer rounded-lg border p-2.5 text-left transition disabled:cursor-not-allowed ${
                      eq ? 'border-[#f5b800] bg-[#162d4d]' : owned ? 'border-white/12 bg-[#0d1d35]' : 'border-white/8 bg-[#091426]/80 opacity-60'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="h-3.5 w-6 rounded-sm" style={{ background: `linear-gradient(90deg, ${g.wingColor}, ${g.glowColor})` }} />
                      <span className="text-[9px] font-extrabold uppercase" style={{ color: RARITY_META[g.rarity].color }}>{RARITY_META[g.rarity].label}</span>
                    </div>
                    <div className="mt-1.5 text-xs font-extrabold text-white">{g.name}</div>
                    <div className="mt-1 text-[10px] text-slate-300">
                      {eq ? 'Equipado' : owned ? 'Equipar' : g.unlockSource === 'pass' ? `Passe Nív. ${g.passTier}` : `${g.price} FC`}
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {section === 'emote' && (
            <div className="space-y-2">
              {EMOTES.map((em) => {
                const owned = profile.ownedEmotes.includes(em.id);
                const eq = profile.equipped.emoteId === em.id;
                return (
                  <div
                    key={em.id}
                    className={`flex items-center justify-between gap-2 rounded-lg border p-2.5 ${
                      eq ? 'border-[#f5b800] bg-[#162d4d]' : 'border-white/12 bg-[#0d1d35]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold text-white">{em.name}</div>
                      <div className="truncate text-[10px] text-slate-300">{em.description}</div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onPreviewEmote(em.id)}
                        className="inline-flex cursor-pointer items-center gap-1 rounded border border-sky-400/40 bg-sky-500/18 px-2 py-1 text-[10px] font-bold text-sky-200 hover:bg-sky-500/30"
                      >
                        <Play className="h-3 w-3" /> Testar
                      </button>
                      <button
                        type="button"
                        disabled={!owned}
                        onClick={() => {
                          onEquip({ emoteId: em.id });
                          onPreviewEmote(em.id);
                        }}
                        className={`cursor-pointer rounded px-2 py-1 text-[10px] font-extrabold uppercase disabled:opacity-50 ${
                          eq ? 'bg-[#f5b800] text-[#081223]' : 'bg-white/10 text-white hover:bg-white/20'
                        }`}
                      >
                        {eq ? 'Ativo' : owned ? 'Equipar' : em.unlockSource === 'pass' ? `Nív.${em.passTier}` : `${em.price} FC`}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {section === 'trail' && (
            <div className="grid grid-cols-2 gap-2">
              {TRAILS.map((tr) => {
                const owned = profile.ownedTrails.includes(tr.id);
                const eq = profile.equipped.trailId === tr.id;
                return (
                  <button
                    key={tr.id}
                    type="button"
                    disabled={!owned}
                    onClick={() => onEquip({ trailId: tr.id })}
                    className={`cursor-pointer rounded-lg border p-2.5 text-left disabled:opacity-60 ${
                      eq ? 'border-[#f5b800] bg-[#162d4d]' : 'border-white/12 bg-[#0d1d35]'
                    }`}
                  >
                    <div className="h-2 w-full rounded" style={{ background: `linear-gradient(90deg, ${tr.colorA}, ${tr.colorB})` }} />
                    <div className="mt-2 text-xs font-extrabold text-white">{tr.name}</div>
                    <div className="text-[10px] text-slate-300">
                      {eq ? 'Equipado' : owned ? 'Equipar' : tr.unlockSource === 'pass' ? `Passe Nív. ${tr.passTier}` : `${tr.price} FC`}
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {section === 'wrap' && (
            <div className="grid grid-cols-2 gap-2">
              {WRAPS.map((w) => {
                const owned = profile.ownedWraps.includes(w.id);
                const eq = profile.equipped.wrapId === w.id;
                return (
                  <button
                    key={w.id}
                    type="button"
                    disabled={!owned}
                    onClick={() => onEquip({ wrapId: w.id })}
                    className={`cursor-pointer rounded-lg border p-2.5 text-left disabled:opacity-60 ${
                      eq ? 'border-[#f5b800] bg-[#162d4d]' : 'border-white/12 bg-[#0d1d35]'
                    }`}
                  >
                    <div className="h-3 w-full rounded" style={{ background: `linear-gradient(120deg, ${w.baseColor}, ${w.accentColor})` }} />
                    <div className="mt-2 text-xs font-extrabold text-white">{w.name}</div>
                    <div className="text-[10px] text-slate-300">
                      {eq ? 'Equipada' : owned ? 'Equipar' : w.unlockSource === 'pass' ? `Passe Nív. ${w.passTier}` : `${w.price} FC`}
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {section === 'lobby_bg' && (
            <div className="space-y-2">
              {LOBBY_BACKGROUNDS.map((bg) => {
                const owned = profile.ownedLobbyBgs.includes(bg.id);
                const eq = profile.equipped.lobbyBgId === bg.id;
                return (
                  <button
                    key={bg.id}
                    type="button"
                    disabled={!owned}
                    onClick={() => onEquip({ lobbyBgId: bg.id })}
                    className={`flex w-full cursor-pointer items-center gap-3 rounded-lg border p-2.5 text-left disabled:opacity-60 ${
                      eq ? 'border-[#f5b800] bg-[#162d4d]' : 'border-white/12 bg-[#0d1d35]'
                    }`}
                  >
                    <div
                      className="h-10 w-14 shrink-0 rounded border border-white/20"
                      style={{ background: `linear-gradient(180deg, ${bg.skyTop}, ${bg.skyHorizon})` }}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-extrabold text-white">{bg.name}</div>
                      <div className="truncate text-[10px] text-slate-300">{bg.description}</div>
                    </div>
                    <span className="text-[10px] font-extrabold text-[#f5b800]">
                      {eq ? 'Ativo' : owned ? 'Usar' : bg.unlockSource === 'pass' ? `Nív.${bg.passTier}` : `${bg.price} FC`}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {section === 'music' && (
            <div className="space-y-2">
              {MUSIC_TRACKS.map((m) => {
                const owned = profile.ownedMusic.includes(m.id);
                const eq = profile.equipped.musicId === m.id;
                return (
                  <div
                    key={m.id}
                    className={`flex items-center justify-between gap-2 rounded-lg border p-2.5 ${
                      eq ? 'border-[#f5b800] bg-[#162d4d]' : 'border-white/12 bg-[#0d1d35]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <Music className="h-4 w-4 text-sky-300" />
                      <div>
                        <div className="text-xs font-extrabold text-white">{m.name}</div>
                        <div className="text-[10px] text-slate-400">
                          {m.mood} · {m.bpm} BPM
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onPreviewMusic(m.id)}
                        className="cursor-pointer rounded border border-sky-400/40 bg-sky-500/20 px-2 py-1 text-[10px] font-bold text-sky-200"
                      >
                        Ouvir
                      </button>
                      <button
                        type="button"
                        disabled={!owned}
                        onClick={() => {
                          onEquip({ musicId: m.id });
                          onPreviewMusic(m.id);
                        }}
                        className={`cursor-pointer rounded px-2 py-1 text-[10px] font-extrabold disabled:opacity-50 ${
                          eq ? 'bg-[#f5b800] text-[#081223]' : 'bg-white/10 text-white'
                        }`}
                      >
                        {eq ? 'Ativa' : owned ? 'Usar' : m.unlockSource === 'pass' ? `Nív.${m.passTier}` : `${m.price} FC`}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {section === 'banner' && (
            <div className="grid grid-cols-2 gap-2">
              {BANNERS.map((bn) => {
                const owned = profile.ownedBanners.includes(bn.id);
                const eq = profile.equipped.bannerId === bn.id;
                return (
                  <button
                    key={bn.id}
                    type="button"
                    disabled={!owned}
                    onClick={() => onEquip({ bannerId: bn.id })}
                    className={`flex cursor-pointer items-center gap-2.5 rounded-lg border p-2.5 text-left disabled:opacity-60 ${
                      eq ? 'border-[#f5b800] bg-[#162d4d]' : 'border-white/12 bg-[#0d1d35]'
                    }`}
                  >
                    <span
                      className="flex h-8 w-8 items-center justify-center rounded-md text-xs font-black text-[#081223] uppercase"
                      style={{ backgroundColor: bn.color }}
                    >
                      {bn.icon.slice(0, 2)}
                    </span>
                    <div className="min-w-0">
                      <div className="truncate text-xs font-extrabold text-white">{bn.name}</div>
                      <div className="text-[10px] text-slate-300">
                        {eq ? 'Ativo' : owned ? 'Equipar' : bn.unlockSource === 'pass' ? `Nív.${bn.passTier}` : `${bn.price} FC`}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {section === 'victory_fx' && (
            <div className="grid grid-cols-2 gap-2">
              {VICTORY_FX.map((fx) => {
                const owned = profile.ownedVictoryFx.includes(fx.id);
                const eq = profile.equipped.victoryFxId === fx.id;
                return (
                  <button
                    key={fx.id}
                    type="button"
                    disabled={!owned}
                    onClick={() => onEquip({ victoryFxId: fx.id })}
                    className={`cursor-pointer rounded-lg border p-2.5 text-left disabled:opacity-60 ${
                      eq ? 'border-[#f5b800] bg-[#162d4d]' : 'border-white/12 bg-[#0d1d35]'
                    }`}
                  >
                    <div className="h-3 w-full rounded" style={{ background: `linear-gradient(90deg, ${fx.color}, ${fx.secondary})` }} />
                    <div className="mt-2 text-xs font-extrabold text-white">{fx.name}</div>
                    <div className="text-[10px] text-slate-300">
                      {eq ? 'Ativo' : owned ? 'Equipar' : fx.unlockSource === 'pass' ? `Passe Nív. ${fx.passTier}` : `${fx.price} FC`}
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {section === 'title' && (
            <div className="space-y-1.5">
              {profile.unlockedTitles.map((title) => {
                const eq = profile.equipped.title === title;
                return (
                  <button
                    key={title}
                    type="button"
                    onClick={() => onEquip({ title })}
                    className={`flex w-full cursor-pointer items-center justify-between rounded-lg border px-3 py-2 text-xs font-bold ${
                      eq ? 'border-[#f5b800] bg-[#162d4d] text-[#f5b800]' : 'border-white/10 bg-[#0d1d35] text-white'
                    }`}
                  >
                    <span>{title}</span>
                    {eq && <Check className="h-4 w-4" />}
                  </button>
                );
              })}
            </div>
          )}

          {section === 'presets' && (
            <div className="space-y-3">
              <div className="flex gap-2">
                <input
                  type="text"
                  maxLength={20}
                  value={presetName}
                  onChange={(e) => setPresetName(e.target.value)}
                  placeholder="Nome do preset (ex: Arena Pro)"
                  className="flex-1 rounded-md border border-white/15 bg-[#0e1e36] px-2.5 py-1.5 text-xs text-white outline-none focus:border-[#f5b800]"
                />
                <button
                  type="button"
                  onClick={async () => {
                    if (profile.isGuest) { onOpenAuth(); return; }
                    if (presetName.trim().length < 2) return;
                    await onSavePreset(presetName.trim());
                    setPresetName('');
                  }}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-md bg-[#f5b800] px-3 py-1.5 text-xs font-extrabold text-[#081223]"
                >
                  <Plus className="h-3.5 w-3.5" /> Guardar
                </button>
              </div>
              {profile.presets.length === 0 ? (
                <p className="rounded-lg border border-white/10 bg-white/5 p-3 text-xs text-slate-300">
                  Ainda sem presets guardados. Combina skin, mochila, emote e fundo e guarda aqui (máx. 8).
                </p>
              ) : (
                <div className="space-y-1.5">
                  {profile.presets.map((pr) => (
                    <div key={pr.id} className="flex items-center justify-between rounded-lg border border-white/12 bg-[#0d1d35] px-3 py-2">
                      <div>
                        <div className="text-xs font-extrabold text-white">{pr.name}</div>
                        <div className="text-[10px] text-slate-400">Skin: {pr.equipped.skinId}</div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onEquip(pr.equipped)}
                          className="cursor-pointer rounded bg-sky-500/25 px-2.5 py-1 text-[10px] font-bold text-sky-200 hover:bg-sky-500/35"
                        >
                          Aplicar
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeletePreset(pr.id)}
                          className="cursor-pointer rounded p-1 text-rose-400 hover:bg-rose-500/20"
                          aria-label="Eliminar preset"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {section === 'creator' && (
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-xs font-extrabold text-[#f5b800] uppercase">
                <Palette className="h-4 w-4" /> Skin Creator Original (Moderado)
              </div>
              <p className="text-[11px] text-slate-300">
                Cria até 6 skins originais para a tua conta. Nomes passam por moderação automática.
              </p>

              <div>
                <label className="mb-1 block text-[10px] font-bold text-slate-400 uppercase">
                  Nome da Skin (3–22 car.)
                </label>
                <input
                  type="text"
                  maxLength={22}
                  value={cName}
                  onChange={(e) => setCName(e.target.value)}
                  className="w-full rounded-md border border-white/15 bg-[#0e1e36] px-2.5 py-1.5 text-xs text-white outline-none focus:border-[#f5b800]"
                />
              </div>

              <div className="grid grid-cols-5 gap-2">
                {[
                  { label: 'Fato', val: cPrimary, set: setCPrimary },
                  { label: 'Detalhes', val: cSecondary, set: setCSecondary },
                  { label: 'Destaque', val: cAccent, set: setCAccent },
                  { label: 'Visor', val: cVisor, set: setCVisor },
                  { label: 'Pele', val: cTone, set: setCTone },
                ].map((c) => (
                  <label key={c.label} className="flex flex-col items-center gap-1 text-[10px] font-bold text-slate-300">
                    <input
                      type="color"
                      value={c.val}
                      onChange={(e) => c.set(e.target.value)}
                      className="h-8 w-full cursor-pointer rounded border border-white/20 bg-transparent"
                    />
                    {c.label}
                  </label>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-[10px] font-bold text-slate-400 uppercase">
                    Capacete / Cabeça
                  </label>
                  <select
                    value={cHelmet}
                    onChange={(e) => setCHelmet(e.target.value as SkinDef['helmetStyle'])}
                    className="w-full rounded-md border border-white/15 bg-[#0e1e36] px-2 py-1.5 text-xs text-white"
                  >
                    <option value="visor">Visor Tático</option>
                    <option value="hood">Capuz</option>
                    <option value="crest">Crista Cyber</option>
                    <option value="bandana">Bandana</option>
                    <option value="helm">Elmo Blindado</option>
                    <option value="cap">Boné Streetwear</option>
                    <option value="crown">Coroa Real</option>
                  </select>
                </div>
                <label className="mt-4 flex cursor-pointer items-center gap-2 rounded-md border border-white/12 bg-[#0e1e36] px-3 py-1.5 text-xs font-bold text-white">
                  <input
                    type="checkbox"
                    checked={cCape}
                    onChange={(e) => setCCape(e.target.checked)}
                    className="accent-[#f5b800]"
                  />
                  Capa Animada
                </label>
              </div>

              {cError && (
                <div className="rounded-md border border-rose-400/50 bg-rose-500/15 px-3 py-1.5 text-xs font-semibold text-rose-200">
                  {cError}
                </div>
              )}

              <button
                type="button"
                disabled={cBusy}
                onClick={handleCreateSkin}
                className="w-full cursor-pointer rounded-lg bg-[#f5b800] py-2 font-display text-base font-black tracking-wider text-[#081223] uppercase hover:bg-[#ffca28] disabled:opacity-60"
              >
                {profile.isGuest
                  ? 'Iniciar Sessão para Guardar Skin'
                  : cBusy
                    ? 'A validar & guardar...'
                    : 'Guardar & Equipar Skin 3D'}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Right floating camera view controls */}
      <div className="pointer-events-auto mb-2 flex items-center gap-1.5 self-end sm:mb-0 sm:self-end">
        <button
          type="button"
          onClick={() => onChangeCameraView('front')}
          className={`inline-flex cursor-pointer items-center gap-1 rounded-lg border px-3 py-1.5 text-xs font-extrabold uppercase ${
            cameraView === 'front'
              ? 'border-[#f5b800] bg-[#f5b800] text-[#081223]'
              : 'border-white/20 bg-[#081223]/90 text-white hover:bg-white/15'
          }`}
        >
          <Eye className="h-3.5 w-3.5" /> Frente
        </button>
        <button
          type="button"
          onClick={() => onChangeCameraView('back')}
          className={`inline-flex cursor-pointer items-center gap-1 rounded-lg border px-3 py-1.5 text-xs font-extrabold uppercase ${
            cameraView === 'back'
              ? 'border-[#f5b800] bg-[#f5b800] text-[#081223]'
              : 'border-white/20 bg-[#081223]/90 text-white hover:bg-white/15'
          }`}
        >
          <RotateCcw className="h-3.5 w-3.5" /> Costas / Capa
        </button>
        <button
          type="button"
          onClick={() => onPreviewEmote(profile.equipped.emoteId)}
          className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-sky-400/50 bg-[#081223]/90 px-3 py-1.5 text-xs font-extrabold text-sky-200 uppercase hover:bg-sky-500/25"
        >
          <Sparkles className="h-3.5 w-3.5" /> Emote
        </button>
      </div>
    </div>
  );
}

// ============================================================================
// ITEM SHOP PANEL (Daily Rotating + All 11 Categories + FC Transaction Ledger)
// ============================================================================
type ShopItem = {
  category: ShopCategory;
  catLabel: string;
  id: string;
  name: string;
  rarity: SkinDef['rarity'];
  price: number;
  swatchA: string;
  swatchB: string;
  subtitle: string;
  owned: boolean;
};

type ShopProps = {
  profile: UserProfile;
  onBuy: (category: ShopCategory, itemId: string) => Promise<void>;
  onOpenAuth: () => void;
};

export function ShopPanel({ profile, onBuy, onOpenAuth }: ShopProps) {
  const [catFilter, setCatFilter] = useState<'all' | 'daily' | ShopCategory>('all');
  const [showLedger, setShowLedger] = useState(false);
  const [buyingId, setBuyingId] = useState<string | null>(null);

  const items: ShopItem[] = useMemo(() => {
    const out: ShopItem[] = [];
    for (const s of SKINS.filter((x) => x.unlockSource === 'shop')) {
      out.push({ category: 'skin', catLabel: 'Skin', id: s.id, name: s.name, rarity: s.rarity, price: s.price, swatchA: s.primary, swatchB: s.accent, subtitle: s.collection, owned: profile.ownedSkins.includes(s.id) });
    }
    for (const b of BACK_BLINGS.filter((x) => x.unlockSource === 'shop')) {
      out.push({ category: 'backbling', catLabel: 'Mochila', id: b.id, name: b.name, rarity: b.rarity, price: b.price, swatchA: b.color, swatchB: b.accent, subtitle: b.collection, owned: profile.ownedBackBlings.includes(b.id) });
    }
    for (const p of PICKAXES.filter((x) => x.unlockSource === 'shop')) {
      out.push({ category: 'pickaxe', catLabel: 'Picareta', id: p.id, name: p.name, rarity: p.rarity, price: p.price, swatchA: p.headColor, swatchB: p.edgeColor, subtitle: p.collection, owned: profile.ownedPickaxes.includes(p.id) });
    }
    for (const g of GLIDERS.filter((x) => x.unlockSource === 'shop')) {
      out.push({ category: 'glider', catLabel: 'Planador', id: g.id, name: g.name, rarity: g.rarity, price: g.price, swatchA: g.wingColor, swatchB: g.glowColor, subtitle: g.collection, owned: profile.ownedGliders.includes(g.id) });
    }
    for (const e of EMOTES.filter((x) => x.unlockSource === 'shop')) {
      out.push({ category: 'emote', catLabel: 'Emote', id: e.id, name: e.name, rarity: e.rarity, price: e.price, swatchA: '#38bdf8', swatchB: '#c084fc', subtitle: 'Animação 3D', owned: profile.ownedEmotes.includes(e.id) });
    }
    for (const t of TRAILS.filter((x) => x.unlockSource === 'shop')) {
      out.push({ category: 'trail', catLabel: 'Rasto', id: t.id, name: t.name, rarity: t.rarity, price: t.price, swatchA: t.colorA, swatchB: t.colorB, subtitle: 'Queda livre', owned: profile.ownedTrails.includes(t.id) });
    }
    for (const w of WRAPS.filter((x) => x.unlockSource === 'shop')) {
      out.push({ category: 'wrap', catLabel: 'Wrap', id: w.id, name: w.name, rarity: w.rarity, price: w.price, swatchA: w.baseColor, swatchB: w.accentColor, subtitle: w.collection, owned: profile.ownedWraps.includes(w.id) });
    }
    for (const bg of LOBBY_BACKGROUNDS.filter((x) => x.unlockSource === 'shop')) {
      out.push({ category: 'lobby_bg', catLabel: 'Fundo Lobby', id: bg.id, name: bg.name, rarity: bg.rarity, price: bg.price, swatchA: bg.skyTop, swatchB: bg.skyHorizon, subtitle: 'Cenário 3D', owned: profile.ownedLobbyBgs.includes(bg.id) });
    }
    for (const m of MUSIC_TRACKS.filter((x) => x.unlockSource === 'shop')) {
      out.push({ category: 'music', catLabel: 'Música', id: m.id, name: m.name, rarity: m.rarity, price: m.price, swatchA: '#0ea5e9', swatchB: '#f5b800', subtitle: m.mood, owned: profile.ownedMusic.includes(m.id) });
    }
    for (const bn of BANNERS.filter((x) => x.unlockSource === 'shop')) {
      out.push({ category: 'banner', catLabel: 'Banner', id: bn.id, name: bn.name, rarity: bn.rarity, price: bn.price, swatchA: bn.color, swatchB: '#0f172a', subtitle: 'Perfil', owned: profile.ownedBanners.includes(bn.id) });
    }
    for (const fx of VICTORY_FX.filter((x) => x.unlockSource === 'shop')) {
      out.push({ category: 'victory_fx', catLabel: 'Efeito Vitória', id: fx.id, name: fx.name, rarity: fx.rarity, price: fx.price, swatchA: fx.color, swatchB: fx.secondary, subtitle: 'Celebração', owned: profile.ownedVictoryFx.includes(fx.id) });
    }
    return out;
  }, [profile]);

  const dailySet = useMemo(() => {
    const idxs = getDailyShopIndices(items.length, 6, new Date().toISOString());
    return new Set(idxs.map((i) => items[i]?.id).filter(Boolean));
  }, [items]);

  const visible =
    catFilter === 'all'
      ? items
      : catFilter === 'daily'
        ? items.filter((i) => dailySet.has(i.id))
        : items.filter((i) => i.category === catFilter);

  const handlePurchase = async (it: ShopItem) => {
    if (profile.isGuest) { onOpenAuth(); return; }
    setBuyingId(it.id);
    await onBuy(it.category, it.id);
    setBuyingId(null);
  };

  return (
    <div className="flex h-full w-full items-stretch justify-center p-3 sm:p-5">
      <div className="hud-panel flex w-full max-w-6xl flex-col overflow-hidden rounded-xl border border-white/18 bg-[#081223]/94">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-5 py-3.5">
          <div className="flex items-center gap-3">
            <ShoppingBag className="h-6 w-6 text-[#f5b800]" />
            <div>
              <h2 className="font-display text-2xl font-black tracking-wide text-white uppercase leading-none">
                Loja Cosmética FORTDAY
              </h2>
              <p className="text-[11px] text-slate-300">
                +5 FC por cada Victory Royale verificada · Sem pagamentos reais · Sem lootboxes · Zero pay-to-win
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="inline-flex items-center gap-1.5 rounded-lg border border-[#f5b800]/50 bg-[#f5b800]/15 px-3 py-1.5 font-mono-num text-sm font-black text-[#f5b800]">
              <Coins className="h-4 w-4" />
              {profile.fortCoins} FC
            </div>
            <button
              type="button"
              onClick={() => setShowLedger((v) => !v)}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-extrabold uppercase ${
                showLedger
                  ? 'border-sky-400 bg-sky-500/25 text-white'
                  : 'border-white/15 bg-white/5 text-slate-200 hover:bg-white/12'
              }`}
            >
              <History className="h-3.5 w-3.5" /> Histórico FC
            </button>
          </div>
        </div>

        {/* Category Filter */}
        {!showLedger && (
          <div className="flex items-center gap-1.5 overflow-x-auto border-b border-white/10 bg-[#0b182e]/90 px-5 py-2 fortday-scroll">
            {(
              [
                ['all', 'Tudo'],
                ['daily', 'Rotação Diária'],
                ['skin', 'Skins'],
                ['backbling', 'Mochilas'],
                ['pickaxe', 'Picaretas'],
                ['glider', 'Planadores'],
                ['emote', 'Emotes'],
                ['trail', 'Rastos'],
                ['wrap', 'Wraps'],
                ['lobby_bg', 'Fundos'],
                ['music', 'Música'],
                ['banner', 'Banners'],
                ['victory_fx', 'Vitória'],
              ] as Array<['all' | 'daily' | ShopCategory, string]>
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setCatFilter(id)}
                className={`shrink-0 cursor-pointer rounded px-2.5 py-1 text-[11px] font-extrabold uppercase ${
                  catFilter === id
                    ? 'bg-[#f5b800] text-[#081223]'
                    : 'bg-white/5 text-slate-300 hover:bg-white/12'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-5 fortday-scroll">
          {showLedger ? (
            <div className="space-y-2">
              <h3 className="font-display text-lg font-black tracking-wide text-white uppercase">
                Histórico de Transações FORT COINS (FC)
              </h3>
              {profile.transactions.length === 0 ? (
                <p className="rounded-lg border border-white/10 bg-white/5 p-4 text-xs text-slate-300">
                  Sem transações registadas ainda. Vence partidas para receber +5 FC verificados pelo servidor!
                </p>
              ) : (
                <div className="divide-y divide-white/10 rounded-xl border border-white/12 bg-[#0c1a30]">
                  {profile.transactions.map((tx) => (
                    <div key={tx.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs">
                      <div>
                        <div className="font-bold text-white">{tx.reason}</div>
                        <div className="text-[10px] text-slate-400">
                          {new Date(tx.dateIso).toLocaleString('pt-PT')}
                        </div>
                      </div>
                      <div className="text-right font-mono-num">
                        <div
                          className={`font-black ${
                            tx.amount > 0
                              ? 'text-emerald-400'
                              : tx.amount < 0
                                ? 'text-rose-400'
                                : 'text-slate-300'
                          }`}
                        >
                          {tx.amount > 0 ? `+${tx.amount}` : tx.amount} FC
                        </div>
                        <div className="text-[10px] text-slate-400">Saldo: {tx.balanceAfter} FC</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
              {visible.map((it) => {
                const rm = RARITY_META[it.rarity];
                const isDaily = dailySet.has(it.id);
                const canAfford = profile.fortCoins >= it.price;
                return (
                  <div
                    key={`${it.category}-${it.id}`}
                    className="flex flex-col overflow-hidden rounded-xl border border-white/14 bg-[#0d1d35]"
                  >
                    <div
                      className="relative flex h-24 items-end justify-between p-3"
                      style={{
                        background: `linear-gradient(135deg, ${it.swatchA}, ${it.swatchB})`,
                      }}
                    >
                      <span className="rounded bg-[#081223]/80 px-1.5 py-0.5 text-[10px] font-extrabold text-white uppercase">
                        {it.catLabel}
                      </span>
                      {isDaily && (
                        <span className="rounded bg-[#f5b800] px-1.5 py-0.5 text-[9px] font-black text-[#081223] uppercase">
                          Destaque Hoje
                        </span>
                      )}
                    </div>
                    <div className="flex flex-1 flex-col p-3">
                      <div className="flex items-center justify-between gap-1">
                        <span
                          className="text-[10px] font-extrabold uppercase"
                          style={{ color: rm.color }}
                        >
                          {rm.label}
                        </span>
                        <span className="text-[10px] text-slate-400">{it.subtitle}</span>
                      </div>
                      <div className="mt-1 font-display text-lg font-black text-white uppercase leading-tight">
                        {it.name}
                      </div>
                      <button
                        type="button"
                        disabled={it.owned || buyingId === it.id || (!profile.isGuest && !canAfford)}
                        onClick={() => handlePurchase(it)}
                        className={`mt-auto flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-extrabold uppercase transition ${
                          it.owned
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/35 cursor-default'
                            : profile.isGuest
                              ? 'bg-sky-500/25 text-sky-200 border border-sky-400/40 hover:bg-sky-500/35'
                              : canAfford
                                ? 'bg-[#f5b800] text-[#081223] hover:bg-[#ffca28]'
                                : 'bg-white/8 text-slate-400 cursor-not-allowed'
                        }`}
                      >
                        {it.owned ? (
                          <>
                            <Check className="h-3.5 w-3.5" /> Adquirido
                          </>
                        ) : profile.isGuest ? (
                          <>Entrar · {it.price} FC</>
                        ) : buyingId === it.id ? (
                          'A comprar...'
                        ) : (
                          <>
                            <Coins className="h-3.5 w-3.5" /> {it.price} FC
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 100-TIER BATTLE PASS PANEL
// ============================================================================
type PassProps = {
  profile: UserProfile;
  onClaimTier: (tier: number) => Promise<void>;
  onOpenAuth: () => void;
};

export function BattlePassPanel({ profile, onClaimTier, onOpenAuth }: PassProps) {
  const [page, setPage] = useState(0); // 0..9 (10 tiers per page = 100 tiers)
  const [busyTier, setBusyTier] = useState<number | null>(null);
  const lvl = computeLevelFromXp(profile.xp);

  const pageTiers = BATTLE_PASS_100.slice(page * 10, page * 10 + 10);

  return (
    <div className="flex h-full w-full items-stretch justify-center p-3 sm:p-5">
      <div className="hud-panel flex w-full max-w-6xl flex-col overflow-hidden rounded-xl border border-white/18 bg-[#081223]/94">
        {/* Season Banner */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 bg-[#0d1f3a] px-5 py-4">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-extrabold tracking-widest text-[#f5b800] uppercase">
              <Crown className="h-3.5 w-3.5" /> Passe de Batalha · 100 Níveis (Gratuito por XP)
            </div>
            <h2 className="font-display text-2xl font-black tracking-wide text-white uppercase sm:text-3xl">
              {SEASON_INFO.name}
            </h2>
            <p className="mt-0.5 text-xs text-slate-300">{SEASON_INFO.story}</p>
          </div>
          <div className="min-w-[200px] rounded-xl border border-white/15 bg-[#081223] p-3">
            <div className="flex items-center justify-between text-xs font-extrabold">
              <span className="text-[#f5b800]">NÍVEL {lvl.level}</span>
              <span className="font-mono-num text-slate-300">{profile.xp.toLocaleString()} XP</span>
            </div>
            <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full bg-[#f5b800]"
                style={{ width: `${Math.min(100, Math.round((lvl.currentLevelXp / Math.max(1, lvl.nextLevelXp)) * 100))}%` }}
              />
            </div>
            <div className="mt-1 text-[10px] text-slate-400">
              Resgatados: {profile.claimedPassTiers.length} / 100 patamares
            </div>
          </div>
        </div>

        {/* Page Selector (1-10 .. 91-100) */}
        <div className="flex items-center gap-1 overflow-x-auto border-b border-white/10 bg-[#0b182e] px-5 py-2 fortday-scroll">
          {Array.from({ length: 10 }, (_, idx) => {
            const start = idx * 10 + 1;
            const end = start + 9;
            return (
              <button
                key={idx}
                type="button"
                onClick={() => setPage(idx)}
                className={`shrink-0 cursor-pointer rounded px-2.5 py-1 font-mono-num text-xs font-extrabold ${
                  page === idx
                    ? 'bg-[#f5b800] text-[#081223]'
                    : 'bg-white/5 text-slate-300 hover:bg-white/12'
                }`}
              >
                {start}–{end}
              </button>
            );
          })}
        </div>

        {/* Tier Cards */}
        <div className="flex-1 overflow-y-auto p-5 fortday-scroll">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            {pageTiers.map((t) => {
              const unlocked = profile.xp >= t.xpRequired;
              const claimed = profile.claimedPassTiers.includes(t.tier);
              const rm = RARITY_META[t.rarity];
              return (
                <div
                  key={t.tier}
                  className={`flex flex-col rounded-xl border p-3 transition ${
                    claimed
                      ? 'border-emerald-400/40 bg-emerald-950/25'
                      : unlocked
                        ? 'border-[#f5b800] bg-[#142a4a]'
                        : 'border-white/12 bg-[#0c1a30]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-display text-xl font-black text-white">
                      #{t.tier}
                    </span>
                    <span
                      className={`rounded px-1.5 py-0.5 text-[9px] font-black uppercase ${
                        t.track === 'free'
                          ? 'bg-sky-500/20 text-sky-300'
                          : 'bg-amber-500/20 text-amber-300'
                      }`}
                    >
                      {t.track === 'free' ? 'Grátis' : 'Temporada'}
                    </span>
                  </div>
                  <div
                    className="mt-2 h-1.5 w-full rounded"
                    style={{ backgroundColor: rm.color }}
                  />
                  <div className="mt-2.5 text-xs font-extrabold text-white leading-snug">
                    {t.label}
                  </div>
                  <div className="mt-1 font-mono-num text-[10px] text-slate-400">
                    {t.xpRequired.toLocaleString()} XP
                  </div>
                  <button
                    type="button"
                    disabled={claimed || !unlocked || busyTier === t.tier}
                    onClick={async () => {
                      if (profile.isGuest) { onOpenAuth(); return; }
                      setBusyTier(t.tier);
                      await onClaimTier(t.tier);
                      setBusyTier(null);
                    }}
                    className={`mt-auto flex w-full cursor-pointer items-center justify-center gap-1 rounded-md py-1.5 text-[10px] font-extrabold uppercase ${
                      claimed
                        ? 'bg-emerald-500/20 text-emerald-300 cursor-default'
                        : unlocked
                          ? 'bg-[#f5b800] text-[#081223] hover:bg-[#ffca28]'
                          : 'bg-white/8 text-slate-400 cursor-not-allowed'
                    }`}
                  >
                    {claimed ? (
                      <>
                        <Check className="h-3 w-3" /> Resgatado
                      </>
                    ) : unlocked ? (
                      busyTier === t.tier ? '...' : 'Resgatar'
                    ) : (
                      <>
                        <Lock className="h-3 w-3" /> Bloqueado
                      </>
                    )}
                  </button>
                </div>
              );
            })}
          </div>

          {/* Map changes recap */}
          <div className="mt-5 rounded-xl border border-white/10 bg-[#0c1a30] p-4">
            <div className="text-xs font-extrabold tracking-wider text-sky-300 uppercase">
              Novidades da Ilha na Temporada 1
            </div>
            <div className="mt-2 grid grid-cols-1 gap-1.5 text-xs text-slate-300 sm:grid-cols-2">
              {SEASON_INFO.mapChanges.map((ch) => (
                <div key={ch} className="flex items-start gap-2">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#f5b800]" />
                  <span>{ch}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
