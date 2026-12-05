import { useEffect, useState } from 'react';
import {
  Activity,
  Brain,
  Camera,
  ChevronLeft,
  ChevronRight,
  CloudRain,
  Eye,
  Flag,
  Gauge,
  Map as MapIcon,
  Pause,
  Radar,
  ScrollText,
  Sparkles,
  Sun,
  Trash2,
  Users,
  Video,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  AMMO_LABELS,
  BUILD_COST,
  CONSUMABLES,
  formatKeyCode,
  GAME_MODE_BY_ID,
  MATERIAL_META,
  POIS,
  RARITY_META,
  WEAPON_BY_ID,
} from '../game/catalog';
import type {
  BuildMaterialType,
  BuildPieceType,
  GameSettings,
  HudSnapshot,
  WeatherType,
} from '../game/types';
import { BuildPieceIcon, WeaponIconSvg } from './FortdayLogo';
import { MinimapCanvas } from './MinimapCanvas';

function formatClock(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r.toString().padStart(2, '0')}`;
}

const WEATHER_LABELS: Record<WeatherType, string> = {
  clear: 'Limpo',
  rain: 'Chuva',
  snow: 'Neve',
  fog: 'Nevoeiro',
  storm: 'Tempestade',
};

const COMPASS_MARKS: Array<{ deg: number; label: string; major?: boolean }> = [
  { deg: 0, label: 'N', major: true },
  { deg: 45, label: 'NE' },
  { deg: 90, label: 'E', major: true },
  { deg: 135, label: 'SE' },
  { deg: 180, label: 'S', major: true },
  { deg: 225, label: 'SO' },
  { deg: 270, label: 'O', major: true },
  { deg: 315, label: 'NO' },
];

function computeHeadingDeg(yaw: number): number {
  // Three.js forward is (-sin(yaw), -cos(yaw)); yaw=0 faces North (-Z) -> 0 deg
  const deg = ((-yaw * 180) / Math.PI) % 360;
  return (deg + 360) % 360;
}

type GameHudProps = {
  hud: HudSnapshot;
  settings: GameSettings;
  mapOpen: boolean;
  inventoryOpen: boolean;
  onToggleMap: () => void;
  onToggleInventory: () => void;
  onToggleMute: () => void;
  onPause: () => void;
  onSelectSlot: (slot: number) => void;
  onDropSlot: (slot: number) => void;
  onSwapSlots: (a: number, b: number) => void;
  onToggleBuild: () => void;
  onSelectBuildPiece: (piece: BuildPieceType) => void;
  onCycleMaterial: () => void;
  onSetPing: (x: number | null, z: number | null) => void;
  onCycleSpectate: (dir: 1 | -1) => void;
  onToggleProSpectate: () => void;
  onToggleFreeCam?: () => void;
  onSkipIntro?: () => void;
  onExitSpectate: () => void;
  onTriggerInspect: () => void;
  onTriggerEmote: () => void;
  onTriggerDrone: () => void;
  onTogglePhotoMode: () => void;
  onSetTrainingDrill: (drill: 'aim' | 'build' | 'edit' | 'combat') => void;
};

export function GameHud({
  hud,
  settings,
  mapOpen,
  inventoryOpen,
  onToggleMap,
  onToggleInventory,
  onToggleMute,
  onPause,
  onSelectSlot,
  onDropSlot,
  onSwapSlots,
  onToggleBuild,
  onSelectBuildPiece,
  onCycleMaterial,
  onSetPing,
  onCycleSpectate,
  onToggleProSpectate,
  onToggleFreeCam,
  onSkipIntro,
  onExitSpectate,
  onTriggerInspect,
  onTriggerEmote,
  onTriggerDrone,
  onTogglePhotoMode,
  onSetTrainingDrill,
}: GameHudProps) {
  const [ghostHp, setGhostHp] = useState(hud.hp);
  const [ghostShield, setGhostShield] = useState(hud.shield);
  const [swapOrigin, setSwapOrigin] = useState<number | null>(null);

  useEffect(() => {
    if (hud.hp >= ghostHp) {
      setGhostHp(hud.hp);
      return;
    }
    const t = window.setTimeout(() => setGhostHp(hud.hp), 320);
    return () => window.clearTimeout(t);
  }, [hud.hp, ghostHp]);

  useEffect(() => {
    if (hud.shield >= ghostShield) {
      setGhostShield(hud.shield);
      return;
    }
    const t = window.setTimeout(() => setGhostShield(hud.shield), 320);
    return () => window.clearTimeout(t);
  }, [hud.shield, ghostShield]);

  const kb = settings.keybinds;
  const activeItem = hud.activeSlot >= 0 ? hud.inventory[hud.activeSlot] : null;
  const activeWeapon = activeItem?.kind === 'weapon' ? WEAPON_BY_ID[activeItem.weaponId] : null;
  const lowHp = hud.hp > 0 && hud.hp <= 28 && !hud.spectating;
  const modeDef = GAME_MODE_BY_ID[hud.modeId];
  const chColor = settings.crosshairColor || '#ffffff';
  const chGap = 8 + Math.min(26, hud.crosshairSpread * 0.45);
  const hudAlpha = Math.max(0.55, Math.min(1, settings.hudOpacity ?? 1));

  return (
    <div className="fixed inset-0 z-10 pointer-events-none select-none overflow-hidden">
      {/* Peripheral Damage / Storm / Low-HP Screen Vignette */}
      {(hud.hurtFlash > 0.02 || hud.storm.playerOutside || lowHp) && (
        <div
          className="fixed inset-0 pointer-events-none"
          style={{
            boxShadow:
              hud.hurtFlash > 0.02
                ? `inset 0 0 110px rgba(239, 68, 68, ${Math.min(0.75, hud.hurtFlash)})`
                : hud.storm.playerOutside
                  ? 'inset 0 0 120px rgba(168, 85, 247, 0.55)'
                  : 'inset 0 0 90px rgba(220, 38, 38, 0.42)',
          }}
        />
      )}

      {/* Optical Sniper Scope Overlay */}
      {hud.isSniperScope && (
        <div className="fixed inset-0 pointer-events-none flex items-center justify-center">
          <div
            className="w-full h-full"
            style={{
              background: 'radial-gradient(circle, transparent 32%, rgba(4, 8, 16, 0.96) 44%)',
            }}
          />
          <div className="fixed inset-x-0 top-1/2 h-[1.5px] bg-black/85" />
          <div className="fixed inset-y-0 left-1/2 w-[1.5px] bg-black/85" />
          <div className="fixed w-2 h-2 rounded-full bg-red-500 left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2" />
        </div>
      )}

      {/* Center Accuracy-Reactive Customizable Crosshair & Hitmarker */}
      {!hud.isSniperScope &&
        hud.dropPhase === 'ground' &&
        !hud.spectating &&
        !hud.killCamActive &&
        !mapOpen &&
        !inventoryOpen && (
          <div
            className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          >
            {hud.buildMode ? (
              <div className="w-4 h-4 border-2 border-sky-300 rotate-45 shadow-[0_0_4px_rgba(0,0,0,0.9)]" />
            ) : settings.crosshairStyle === 'dot' ? (
              <span
                className="block w-2 h-2 rounded-full shadow-[0_0_3px_#000]"
                style={{ backgroundColor: chColor }}
              />
            ) : settings.crosshairStyle === 'circle' ? (
              <div
                className="rounded-full border-2 flex items-center justify-center shadow-[0_0_2px_#000]"
                style={{
                  borderColor: chColor,
                  width: `${Math.round(chGap * 2.2)}px`,
                  height: `${Math.round(chGap * 2.2)}px`,
                }}
              >
                <span className="w-1 h-1 rounded-full" style={{ backgroundColor: chColor }} />
              </div>
            ) : (
              <div className="relative w-12 h-12 flex items-center justify-center">
                <span
                  className="w-1 h-1 rounded-full shadow-[0_0_2px_#000]"
                  style={{ backgroundColor: chColor }}
                />
                {settings.crosshairStyle !== 'tactical' && (
                  <span
                    className="absolute w-[2px] h-2.5 shadow-[0_0_2px_#000]"
                    style={{ backgroundColor: chColor, transform: `translateY(${-chGap}px)` }}
                  />
                )}
                <span
                  className="absolute w-[2px] h-2.5 shadow-[0_0_2px_#000]"
                  style={{ backgroundColor: chColor, transform: `translateY(${chGap}px)` }}
                />
                <span
                  className="absolute h-[2px] w-2.5 shadow-[0_0_2px_#000]"
                  style={{ backgroundColor: chColor, transform: `translateX(${-chGap}px)` }}
                />
                <span
                  className="absolute h-[2px] w-2.5 shadow-[0_0_2px_#000]"
                  style={{ backgroundColor: chColor, transform: `translateX(${chGap}px)` }}
                />
              </div>
            )}

            {/* Hitmarker X */}
            {hud.hitmarkerType !== 'none' && (
              <svg
                viewBox="0 0 32 32"
                className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-8 h-8"
              >
                <path
                  d="M7 7L12 12M25 7L20 12M7 25L12 20M25 25L20 20"
                  stroke={
                    hud.hitmarkerType === 'kill'
                      ? '#ef4444'
                      : hud.hitmarkerType === 'head'
                        ? '#facc15'
                        : hud.hitmarkerType === 'shield'
                          ? '#38bdf8'
                          : '#ffffff'
                  }
                  strokeWidth="2.8"
                  strokeLinecap="round"
                />
              </svg>
            )}

            {/* Reload / Consumable progress bar below crosshair */}
            {(hud.isReloading || hud.usingConsumable) && (
              <div className="fixed left-1/2 top-1/2 -translate-x-1/2 translate-y-7 hud-panel px-2.5 py-1 rounded text-center min-w-[116px]">
                <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                  {hud.usingConsumable ? hud.usingConsumable : 'A recarregar'}
                </div>
                <div className="h-1 bg-white/15 rounded overflow-hidden mt-1">
                  <div
                    className="h-full bg-[#f5b800]"
                    style={{
                      width: `${Math.round((hud.usingConsumable ? hud.consumableProgress : hud.reloadProgress) * 100)}%`,
                    }}
                  />
                </div>
              </div>
            )}
          </div>
        )}

      {/* Floating 3D-projected damage numbers */}
      {settings.damageIndicators !== false &&
        hud.floatingDamages.map((fd) =>
          fd.x >= 0 && fd.x <= 100 && fd.y >= 0 && fd.y <= 100 ? (
            <div
              key={fd.id}
              className="fixed font-display font-extrabold hud-stroke pointer-events-none tabular-nums"
              style={{
                left: `${fd.x}%`,
                top: `${fd.y}%`,
                transform: 'translate(-50%, -50%)',
                opacity: Math.max(0, 1 - fd.age / 0.85),
                fontSize: fd.isHeadshot ? '1.65rem' : '1.25rem',
                color: fd.isHeadshot ? '#facc15' : fd.isShield ? '#38bdf8' : '#ffffff',
              }}
            >
              {fd.amount}
            </div>
          ) : null,
        )}

      {/* TOP-LEFT: Storm Timer + Weather/Director Chip + Mobile Compact Vitals + Teammates + NPC Contract + Kill Feed */}
      <div
        style={{ opacity: hudAlpha }}
        className="fixed top-2.5 left-2.5 sm:top-3.5 sm:left-3.5 flex flex-col gap-1.5 max-w-[175px] sm:max-w-[265px]"
      >
        <div className="hud-panel px-2.5 py-1.5 sm:px-3 sm:py-2 rounded flex items-center gap-2 sm:gap-3">
          <div>
            <div className="text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-purple-300 leading-tight">
              {hud.storm.state === 'shrinking'
                ? `Tempestade ${hud.storm.phase} · A fechar`
                : hud.storm.state === 'final'
                  ? 'Tempestade Final'
                  : `Zona Segura ${hud.storm.phase}/${hud.storm.totalPhases}`}
            </div>
            <div className="flex items-baseline gap-1.5 sm:gap-2">
              <span className="font-display text-xl sm:text-2xl font-extrabold text-white leading-none tabular-nums">
                {formatClock(hud.storm.timeLeft)}
              </span>
              <span className="text-[10px] sm:text-[11px] text-slate-300 tabular-nums">
                {hud.storm.dps} dano/s
              </span>
            </div>
          </div>
          {hud.storm.playerOutside && (
            <span className="text-[9px] sm:text-[10px] font-extrabold uppercase text-purple-200 bg-purple-700/80 px-1.5 py-0.5 rounded">
              FORA
            </span>
          )}
        </div>

        {/* Desktop compact Weather + Day Phase + AI Director tag */}
        <div className="hidden sm:flex flex-wrap items-center gap-1.5 text-[10px] font-bold text-slate-200">
          <span className="hud-panel inline-flex items-center gap-1 rounded px-2 py-0.5 uppercase">
            <CloudRain className="h-3 w-3 text-sky-300" />
            {WEATHER_LABELS[hud.weather] ?? hud.weather}
          </span>
          {hud.dayPhase && (
            <span className="hud-panel inline-flex items-center gap-1 rounded px-2 py-0.5 uppercase text-amber-200">
              <Sun className="h-3 w-3 text-amber-300" />
              {hud.dayPhase}
            </span>
          )}
          <span className="hud-panel inline-flex items-center gap-1 rounded px-2 py-0.5 uppercase">
            <Activity className="h-3 w-3 text-[#f5b800]" />
            IA: {hud.directorIntensity}
          </span>
        </div>

        {/* Mobile compact Shield + Health bars tucked under storm chip */}
        {!hud.spectating && (
          <div className="sm:hidden hud-panel px-2 py-1.5 rounded flex flex-col gap-1 w-[156px]">
            {hud.maxOvershield > 0 && (
              <div className="flex items-center gap-1.5">
                <div className="flex-1 h-1.5 bg-[#081221] rounded-sm overflow-hidden">
                  <div
                    className="h-full bg-indigo-400"
                    style={{ width: `${(hud.overshield / hud.maxOvershield) * 100}%` }}
                  />
                </div>
                <span className="text-[10px] font-mono-num font-bold text-indigo-200 w-6 text-right">
                  {hud.overshield}
                </span>
              </div>
            )}
            <div className="flex items-center gap-1.5">
              <div className="flex-1 h-2.5 bg-[#081221] rounded-sm overflow-hidden">
                <div
                  className="h-full bg-[#22b8f0]"
                  style={{ width: `${(hud.shield / hud.maxShield) * 100}%` }}
                />
              </div>
              <span className="text-[10px] font-mono-num font-bold text-sky-300 w-6 text-right">
                {hud.shield}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <div className="flex-1 h-3 bg-[#081221] rounded-sm overflow-hidden">
                <div
                  className={`h-full ${lowHp ? 'bg-red-500' : 'bg-[#22c55e]'}`}
                  style={{ width: `${(hud.hp / hud.maxHp) * 100}%` }}
                />
              </div>
              <span className="text-[10px] font-mono-num font-bold text-white w-6 text-right">
                {hud.hp}
              </span>
            </div>
            {hud.buildRules === 'build' && (
              <div className="flex items-center justify-between text-[9px] font-mono-num text-slate-300 pt-0.5 border-t border-white/10">
                <span className="text-amber-300">M:{hud.materials.wood}</span>
                <span className="text-slate-300">P:{hud.materials.stone}</span>
                <span className="text-sky-300">F:{hud.materials.metal}</span>
              </div>
            )}
          </div>
        )}

        {/* Active NPC Contract (Desktop) */}
        {hud.npcContract && (
          <div className="hidden sm:block hud-panel rounded border-[#f5b800]/50 px-2.5 py-1.5 text-[11px]">
            <div className="flex items-center justify-between text-[10px] font-extrabold text-[#f5b800] uppercase">
              <span className="inline-flex items-center gap-1">
                <ScrollText className="h-3 w-3" /> {hud.npcContract.npcName}
              </span>
              <span className="font-mono-num">
                {hud.npcContract.current}/{hud.npcContract.target}
              </span>
            </div>
            <div className="text-white font-semibold leading-tight mt-0.5">
              {hud.npcContract.title}
            </div>
            <div className="text-[10px] text-emerald-300">
              {hud.npcContract.completed ? 'Concluído!' : hud.npcContract.rewardLabel}
            </div>
          </div>
        )}

        {/* Active Recon Drone Badge */}
        {hud.droneActive && (
          <div className="hud-panel rounded border-sky-400/50 px-2.5 py-1 text-[10px] font-extrabold text-sky-200 flex items-center gap-1.5">
            <Radar className="h-3.5 w-3.5 text-sky-400 animate-spin" />
            <span>
              Drone {Math.ceil(hud.droneTimeLeft)}s · {hud.droneMarkedCount} marcados
            </span>
          </div>
        )}

        {/* Squad / Duo Ally Status */}
        {hud.teammates.length > 0 && (
          <div className="flex flex-col gap-1">
            {hud.teammates.slice(0, 3).map((tm) => (
              <div key={tm.id} className="hud-panel px-2.5 py-1 rounded">
                <div className="flex items-center justify-between text-[10px] sm:text-[11px] font-semibold">
                  <span className={tm.eliminated ? 'text-slate-500 line-through' : 'text-sky-200 truncate'}>
                    {tm.name}
                  </span>
                  <span className="text-[10px] font-bold text-slate-300 ml-2">
                    {tm.eliminated
                      ? tm.hasRebootCard
                        ? 'CARTÃO'
                        : 'ELIM'
                      : tm.knocked
                        ? 'DERRUBADO'
                        : `${tm.hp}`}
                  </span>
                </div>
                {!tm.eliminated && (
                  <div className="mt-1 space-y-0.5">
                    <div className="h-1 bg-white/10 rounded overflow-hidden">
                      <div
                        className="h-full bg-sky-400"
                        style={{ width: `${(tm.shield / tm.maxShield) * 100}%` }}
                      />
                    </div>
                    <div className="h-1.5 bg-white/10 rounded overflow-hidden">
                      <div
                        className={`h-full ${tm.knocked ? 'bg-red-500' : 'bg-emerald-500'}`}
                        style={{ width: `${(tm.hp / tm.maxHp) * 100}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        {/* Compact Kill Feed */}
        {hud.killFeed.length > 0 && (
          <div className="hidden sm:flex flex-col gap-1 mt-1">
            {hud.killFeed.slice(0, 4).map((kf) => (
              <div
                key={kf.id}
                className="text-[11px] px-2 py-0.5 rounded bg-[#07111f]/78 text-slate-200 truncate"
              >
                <span className={kf.isPlayerKiller ? 'text-[#f5b800] font-bold' : 'text-white font-medium'}>
                  {kf.killer}
                </span>
                <span className="text-slate-400 mx-1">eliminou</span>
                <span className={kf.isPlayerVictim ? 'text-red-400 font-bold' : 'text-slate-200'}>
                  {kf.victim}
                </span>
                <span className="text-slate-400 ml-1">({kf.weapon})</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* TOP-CENTER: Current POI + Mode Scoreboards (TDM/CTF/1v1/Training) + Dynamic Events + Drop prompts */}
      <div
        style={{ opacity: hudAlpha }}
        className="fixed top-[148px] sm:top-3.5 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1 sm:gap-1.5 w-[92vw] sm:w-auto max-w-[500px]"
      >
        {/* Crisp Desktop Tactical Compass Strip */}
        {(() => {
          const heading = computeHeadingDeg(hud.playerYaw);
          return (
            <div
              className="hidden sm:flex items-center gap-1.5"
              aria-label={`Bússola ${Math.round(heading)} graus`}
            >
              <div className="relative w-[208px] h-5 overflow-hidden rounded border border-white/15 bg-[#081223]/84 flex items-center justify-center">
                <div className="absolute top-0 left-1/2 -translate-x-1/2 w-0 h-0 border-l-[4px] border-r-[4px] border-t-[5px] border-l-transparent border-r-transparent border-t-[#f5b800]" />
                {COMPASS_MARKS.map((m) => {
                  const delta = ((m.deg - heading + 540) % 360) - 180;
                  if (Math.abs(delta) > 68) return null;
                  const px = delta * 1.42;
                  return (
                    <span
                      key={m.label}
                      className={`absolute font-mono-num select-none ${
                        m.major ? 'text-[10px] font-black text-white' : 'text-[9px] font-semibold text-slate-300'
                      }`}
                      style={{ transform: `translateX(${px.toFixed(1)}px)` }}
                    >
                      {m.label}
                    </span>
                  );
                })}
              </div>
              <span className="h-5 px-1.5 rounded border border-amber-300/30 bg-[#081223]/88 inline-flex items-center text-[9px] font-mono-num font-extrabold text-amber-300 tabular-nums">
                {Math.round(heading)}°
              </span>
            </div>
          );
        })()}

        <div className="text-[10px] sm:text-xs font-semibold tracking-wider uppercase text-white hud-stroke text-center">
          <span className="text-[#f5b800] mr-1.5">{modeDef?.shortName ?? hud.modeId}</span>
          · {hud.currentPoi}
          {hud.networkMode === 'online_beta' && (
            <span className="text-emerald-300 ml-1.5">· Online ({hud.onlinePeers + 1})</span>
          )}
          {settings.showFps && (
            <span className="text-slate-200 ml-1.5 font-mono-num">· {hud.fps} FPS</span>
          )}
        </div>

        {/* Skippable Cinematic Intro Prompt */}
        {hud.introActive && (
          <button
            type="button"
            onClick={() => onSkipIntro?.()}
            className="pointer-events-auto cursor-pointer hud-panel rounded border-[#f5b800]/55 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-amber-200 hover:text-white"
          >
            [ESPAÇO] Saltar Intro Cinematográfica
          </button>
        )}

        {/* Dedicated Mode Scoreboards */}
        {hud.scoreboard && hud.modeId === 'training' && (
          <div className="pointer-events-auto hud-panel rounded-lg px-3 py-1.5 flex flex-wrap items-center justify-center gap-2 text-[11px]">
            <span className="font-mono-num font-bold text-emerald-300">
              Alvos: {hud.scoreboard.trainingHits ?? 0}
            </span>
            <span className="text-white/20">·</span>
            <span className="font-mono-num font-bold text-sky-300">
              Prec.:{' '}
              {hud.scoreboard.trainingShots && hud.scoreboard.trainingShots > 0
                ? Math.round(
                    ((hud.scoreboard.trainingHits ?? 0) / hud.scoreboard.trainingShots) * 100,
                  )
                : 0}
              %
            </span>
            <span className="text-white/20">·</span>
            <div className="flex gap-1">
              {(
                [
                  ['aim', 'Mira'],
                  ['build', 'Build'],
                  ['edit', 'Edit'],
                  ['combat', 'Combate'],
                ] as const
              ).map(([d, lbl]) => (
                <button
                  key={d}
                  type="button"
                  tabIndex={-1}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onSetTrainingDrill(d);
                  }}
                  className={`cursor-pointer rounded px-1.5 py-0.5 text-[10px] font-extrabold uppercase ${
                    hud.scoreboard?.trainingMode === d
                      ? 'bg-[#f5b800] text-[#081223]'
                      : 'bg-white/10 text-slate-200 hover:bg-white/20'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>
        )}

        {hud.scoreboard && hud.modeId !== 'training' && (
          <div className="hud-panel rounded-lg px-3.5 py-1.5 flex items-center gap-3 font-mono-num text-xs">
            <span className="font-black text-sky-300">
              {hud.scoreboard.blueLabel}: {hud.scoreboard.blueScore}
            </span>
            <span className="text-[10px] text-slate-400 uppercase">
              {hud.scoreboard.round
                ? `Ronda ${hud.scoreboard.round}/${hud.scoreboard.maxRounds ?? 5}`
                : `Meta ${hud.scoreboard.targetScore}`}
            </span>
            <span className="font-black text-rose-400">
              {hud.scoreboard.redLabel}: {hud.scoreboard.redScore}
            </span>
            {hud.scoreboard.carryingFlag && (
              <span className="inline-flex items-center gap-1 rounded bg-rose-500 px-1.5 py-0.5 text-[10px] font-black text-white uppercase">
                <Flag className="h-3 w-3" /> Com Bandeira!
              </span>
            )}
          </div>
        )}

        {/* Dynamic Match Event Banner */}
        {hud.dynamicEvent && (
          <div className="hud-panel rounded border-purple-400/60 px-3 py-1 text-center text-[11px]">
            <span className="font-display font-black tracking-wider text-purple-200 uppercase">
              {hud.dynamicEvent.title}
            </span>
            <span className="ml-2 font-mono-num text-amber-300">
              {Math.ceil(hud.dynamicEvent.timeLeft)}s
            </span>
          </div>
        )}

        {hud.announcement && (
          <div className="hud-panel px-3 py-1 sm:px-4 sm:py-1.5 rounded border-[#f5b800]/60 text-xs sm:text-sm font-display font-bold uppercase tracking-wider text-[#f5b800] text-center">
            {hud.announcement}
          </div>
        )}

        {(hud.isInspecting || hud.activeEmoteName) && (
          <div className="hud-panel px-3 py-0.5 rounded text-[11px] font-bold text-sky-200">
            {hud.activeEmoteName ? `Emote: ${hud.activeEmoteName}` : 'A inspecionar arma...'}
          </div>
        )}

        {hud.dropPhase === 'carrier' && (
          <div className="hud-panel px-5 py-2 rounded border-[#f5b800] text-center">
            <div className="font-display text-xl font-extrabold uppercase tracking-wider text-white">
              A bordo da Aero-Arca
            </div>
            <div className="text-xs text-[#f5b800] font-semibold">
              Prime ESPAÇO para saltar · M para abrir o mapa
            </div>
          </div>
        )}
        {hud.dropPhase === 'skydive' && (
          <div className="hud-panel px-4 py-1.5 rounded text-xs font-semibold text-sky-200">
            Queda Livre · Altitude {Math.max(0, Math.round(hud.playerY))}m · ESPAÇO p/ planador
          </div>
        )}
        {hud.dropPhase === 'glider' && (
          <div className="hud-panel px-4 py-1.5 rounded text-xs font-semibold text-emerald-200">
            Planador ativo · Altitude {Math.max(0, Math.round(hud.playerY))}m · WASD p/ planear
          </div>
        )}
      </div>

      {/* TOP-RIGHT: Minimap + Alive / Eliminations + Compact Utility Icons */}
      <div
        style={{ opacity: hudAlpha }}
        className="fixed top-2.5 right-2.5 sm:top-3.5 sm:right-3.5 flex flex-col items-end gap-1.5"
      >
        <div className="flex items-start gap-1 sm:gap-1.5">
          <div className="pointer-events-auto flex flex-col gap-1">
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => { e.currentTarget.blur(); onToggleMute(); }}
              aria-label={settings.muted ? 'Ativar som' : 'Silenciar som'}
              className="w-7 h-7 sm:w-8 sm:h-8 rounded hud-panel cursor-pointer flex items-center justify-center text-slate-200 hover:text-white hover:border-white/40 transition-colors"
            >
              {settings.muted ? (
                <VolumeX className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-red-400" />
              ) : (
                <Volume2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              )}
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => { e.currentTarget.blur(); onToggleMap(); }}
              aria-label={`Abrir mapa (${formatKeyCode(kb.map)})`}
              className="w-7 h-7 sm:w-8 sm:h-8 rounded hud-panel cursor-pointer flex items-center justify-center text-slate-200 hover:text-white hover:border-white/40 transition-colors"
            >
              <MapIcon className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => { e.currentTarget.blur(); onTogglePhotoMode(); }}
              aria-label={`Modo Foto (${formatKeyCode(kb.photoMode)})`}
              className="hidden sm:flex w-8 h-8 rounded hud-panel cursor-pointer items-center justify-center text-slate-200 hover:text-sky-300 hover:border-sky-400/40 transition-colors"
            >
              <Camera className="w-4 h-4" />
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => { e.currentTarget.blur(); onPause(); }}
              aria-label="Pausa (Esc)"
              className="w-7 h-7 sm:w-8 sm:h-8 rounded hud-panel cursor-pointer flex items-center justify-center text-slate-200 hover:text-white hover:border-white/40 transition-colors"
            >
              <Pause className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </button>
          </div>

          {/* Minimap */}
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => { e.currentTarget.blur(); onToggleMap(); }}
            aria-label="Expandir minimapa"
            className="pointer-events-auto cursor-pointer w-[96px] h-[96px] sm:w-[152px] sm:h-[152px] rounded overflow-hidden border-2 border-white/28 shadow-xl bg-[#0c2744]"
          >
            <MinimapCanvas
              size={152}
              playerX={hud.playerX}
              playerZ={hud.playerZ}
              playerYaw={hud.playerYaw}
              storm={hud.storm}
              actors={hud.minimapActors}
              carrierX={hud.carrierX}
              carrierZ={hud.carrierZ}
              showCarrier={hud.dropPhase === 'carrier'}
            />
          </button>
        </div>

        {/* Alive & Eliminations counters */}
        <div className="hud-panel px-2.5 sm:px-3 py-0.5 sm:py-1 rounded flex items-center gap-3 sm:gap-4 tabular-nums">
          <div className="flex items-center gap-1 sm:gap-1.5">
            <Users className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-sky-300" aria-hidden="true" />
            <span className="font-display text-lg sm:text-2xl font-extrabold text-white leading-none">
              {hud.aliveCount}
            </span>
            <span className="text-[9px] sm:text-[10px] font-bold uppercase text-slate-400">Vivos</span>
          </div>
          <div className="w-px h-3.5 sm:h-4 bg-white/15" />
          <div className="flex items-baseline gap-1 sm:gap-1.5">
            <span className="font-display text-lg sm:text-2xl font-extrabold text-[#f5b800] leading-none">
              {hud.eliminations}
            </span>
            <span className="text-[9px] sm:text-[10px] font-bold uppercase text-slate-400">Elims</span>
          </div>
        </div>
      </div>

      {/* ACTIVE VEHICLE HUD */}
      {hud.activeVehicle && !hud.spectating && (
        <div className="fixed left-1/2 bottom-20 sm:bottom-6 -translate-x-1/2 hud-panel rounded-lg border-sky-400/50 px-4 py-2 min-w-[230px]">
          <div className="flex items-center justify-between text-xs font-extrabold">
            <span className="inline-flex items-center gap-1.5 text-white uppercase">
              <Gauge className="h-4 w-4 text-[#f5b800]" /> {hud.activeVehicle.label}
            </span>
            <span className="font-mono-num text-lg font-black text-[#f5b800]">
              {Math.round(hud.activeVehicle.speedKmh)} km/h
            </span>
          </div>
          <div className="mt-1.5 grid grid-cols-2 gap-2 text-[9px] font-bold uppercase">
            <div>
              <div className="text-emerald-300 mb-0.5">
                Blindagem {Math.round(hud.activeVehicle.hp)}
              </div>
              <div className="h-1.5 rounded bg-white/15 overflow-hidden">
                <div
                  className="h-full bg-emerald-400"
                  style={{ width: `${(hud.activeVehicle.hp / Math.max(1, hud.activeVehicle.maxHp)) * 100}%` }}
                />
              </div>
            </div>
            <div>
              <div className="text-sky-300 mb-0.5">Turbo [Shift]</div>
              <div className="h-1.5 rounded bg-white/15 overflow-hidden">
                <div
                  className="h-full bg-sky-400"
                  style={{ width: `${Math.round(hud.activeVehicle.boost)}%` }}
                />
              </div>
            </div>
          </div>
          <div className="mt-1 text-center text-[10px] text-slate-300">
            [{formatKeyCode(kb.interact)}] Sair do veículo
            {hud.activeVehicle.kind === 'heli' ? ' · [Espaço] Subir · [Ctrl] Descer' : ''}
          </div>
        </div>
      )}

      {/* INTERACTION PROMPT */}
      {hud.interactPrompt && !hud.spectating && !mapOpen && !inventoryOpen && (
        <div className="fixed left-1/2 bottom-[28%] -translate-x-1/2 hud-panel px-4 py-2 rounded flex items-center gap-3">
          <span className="w-7 h-7 rounded bg-[#f5b800] text-[#091426] font-mono-num font-bold text-sm flex items-center justify-center shrink-0">
            {formatKeyCode(kb.interact)}
          </span>
          <div>
            <div
              className="text-sm font-bold leading-tight"
              style={{
                color: hud.interactPrompt.rarity ? RARITY_META[hud.interactPrompt.rarity].color : '#ffffff',
              }}
            >
              {hud.interactPrompt.label}
            </div>
            <div className="text-[11px] text-slate-300">{hud.interactPrompt.sublabel}</div>
            {hud.interactPrompt.holdRequired && hud.interactPrompt.progress > 0 && (
              <div className="h-1.5 bg-white/15 rounded overflow-hidden mt-1 w-40">
                <div
                  className="h-full bg-sky-400"
                  style={{ width: `${Math.round(hud.interactPrompt.progress * 100)}%` }}
                />
              </div>
            )}
          </div>
        </div>
      )}

      {/* KILL CAM BANNER */}
      {hud.killCamActive && (
        <div className="fixed bottom-10 left-1/2 -translate-x-1/2 hud-panel border-rose-500/80 px-6 py-3 rounded-xl text-center">
          <div className="text-[10px] font-black tracking-widest text-rose-400 uppercase">
            KILL CAM
          </div>
          <div className="font-display text-2xl font-black text-white uppercase">
            Eliminado por {hud.killCamKiller ?? 'Adversário'}
          </div>
          {hud.killCamWeapon && (
            <div className="text-xs text-slate-300">Arma: {hud.killCamWeapon}</div>
          )}
        </div>
      )}

      {/* SPECTATOR MODE PRO BANNER */}
      {hud.spectating && !hud.killCamActive && (
        <div className="pointer-events-auto fixed bottom-6 left-1/2 -translate-x-1/2 hud-panel px-4 sm:px-5 py-3 rounded-lg flex flex-wrap items-center justify-center gap-3 border-sky-400/50">
          <button
            type="button"
            onClick={() => onCycleSpectate(-1)}
            aria-label="Jogador anterior"
            className="p-1.5 cursor-pointer rounded bg-white/10 hover:bg-white/20 text-white"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <div className="text-center min-w-[180px]">
            <div className="text-[10px] font-bold uppercase tracking-widest text-sky-300">
              {hud.spectateProHud ? 'Espectador Pro' : 'Modo Espectador'}
            </div>
            <div className="font-display text-xl font-extrabold text-white">
              {hud.spectateTargetName ?? 'A procurar...'}
            </div>
            <div className="text-xs text-slate-300 font-mono-num">
              Vida {hud.spectateTargetHp} · Escudo {hud.spectateTargetShield}
              {hud.spectateProHud && (
                <>
                  {' '}· <span className="text-[#f5b800]">{hud.spectateTargetElims} elims</span>
                </>
              )}
            </div>
            {hud.spectateProHud && hud.spectateTargetWeapon && (
              <div className="text-[10px] text-sky-200 mt-0.5">
                Arma: {hud.spectateTargetWeapon} · {hud.aliveCount} vivos
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => onCycleSpectate(1)}
            aria-label="Próximo jogador"
            className="p-1.5 cursor-pointer rounded bg-white/10 hover:bg-white/20 text-white"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
          {onToggleFreeCam && (
            <button
              type="button"
              onClick={onToggleFreeCam}
              className={`cursor-pointer inline-flex items-center gap-1 px-2.5 py-2 rounded border text-[10px] font-extrabold uppercase ${
                hud.spectateFreeCam
                  ? 'border-amber-400/70 bg-amber-400/20 text-amber-200'
                  : 'border-white/15 bg-white/10 text-slate-200 hover:bg-white/20'
              }`}
            >
              <Video className="w-3.5 h-3.5" />
              {hud.spectateFreeCam ? '[F] Livre ON' : '[F] Câm. Livre'}
            </button>
          )}
          <button
            type="button"
            onClick={onToggleProSpectate}
            className="cursor-pointer px-2.5 py-2 rounded border border-sky-400/40 bg-sky-500/20 text-sky-200 text-[10px] font-extrabold uppercase"
          >
            {hud.spectateProHud ? 'HUD Simples' : 'HUD Pro'}
          </button>
          <button
            type="button"
            onClick={onExitSpectate}
            className="cursor-pointer px-3 py-2 rounded bg-[#f5b800] text-[#091426] text-xs font-extrabold uppercase"
          >
            Resumo
          </button>
        </div>
      )}

      {/* BOTTOM-LEFT: Desktop Overshield, Shield & Health Bars + Stamina + AI Coach Tip + Quick Action Strip */}
      {!hud.spectating && (
        <div
          style={{
            transform: `scale(${settings.hudScale})`,
            transformOrigin: 'bottom left',
            opacity: hudAlpha,
          }}
          className="hidden sm:flex fixed bottom-4 left-4 w-[296px] flex-col gap-1.5"
        >
          {hud.coachTip && (
            <div className="hud-panel rounded border-teal-400/45 px-2.5 py-1.5 text-[11px] text-teal-100 flex items-start gap-1.5">
              <Brain className="h-3.5 w-3.5 shrink-0 text-teal-300 mt-0.5" />
              <span>{hud.coachTip}</span>
            </div>
          )}

          {hud.knocked && (
            <div className="bg-red-600/95 text-white text-xs font-extrabold uppercase tracking-wider px-2.5 py-1 rounded">
              Derrubado — a aguardar ajuda!
            </div>
          )}

          {/* Quick Emote / Inspect / Drone buttons */}
          <div className="pointer-events-auto flex items-center gap-1">
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => { e.currentTarget.blur(); onTriggerInspect(); }}
              className="hud-panel cursor-pointer rounded px-2 py-0.5 text-[10px] font-bold text-slate-200 hover:text-white inline-flex items-center gap-1"
            >
              <Eye className="h-3 w-3 text-sky-300" /> [{formatKeyCode(kb.inspect)}] Inspec.
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => { e.currentTarget.blur(); onTriggerEmote(); }}
              className="hud-panel cursor-pointer rounded px-2 py-0.5 text-[10px] font-bold text-slate-200 hover:text-white inline-flex items-center gap-1"
            >
              <Sparkles className="h-3 w-3 text-[#f5b800]" /> [{formatKeyCode(kb.emote)}] Emote
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => { e.currentTarget.blur(); onTriggerDrone(); }}
              className="hud-panel cursor-pointer rounded px-2 py-0.5 text-[10px] font-bold text-slate-200 hover:text-white inline-flex items-center gap-1"
            >
              <Radar className="h-3 w-3 text-teal-300" /> [{formatKeyCode(kb.drone)}] Drone
            </button>
          </div>

          {hud.maxOvershield > 0 && (
            <div className="flex items-center gap-2">
              <div className="flex-1 h-2.5 bg-[#081221]/90 border border-white/20 rounded-sm overflow-hidden">
                <div
                  className="h-full bg-indigo-400 transition-transform duration-100 origin-left"
                  style={{ width: `${(hud.overshield / hud.maxOvershield) * 100}%` }}
                />
              </div>
              <span className="text-[11px] font-mono-num font-bold text-indigo-200 w-7 text-right hud-stroke">
                {hud.overshield}
              </span>
            </div>
          )}

          <div className="flex items-center gap-2">
            <div className="relative flex-1 h-4 bg-[#081221]/90 border border-white/22 rounded-sm overflow-hidden">
              <div
                className="absolute inset-y-0 left-0 bg-white/45 transition-all duration-300"
                style={{ width: `${(ghostShield / hud.maxShield) * 100}%` }}
              />
              <div
                className="absolute inset-y-0 left-0 bg-[#22b8f0]"
                style={{ width: `${(hud.shield / hud.maxShield) * 100}%` }}
              />
              <span className="relative z-10 pl-2 text-[10px] font-bold uppercase tracking-wider text-white hud-stroke leading-4 block">
                Escudo
              </span>
            </div>
            <span className="font-display text-xl font-extrabold text-sky-300 w-9 text-right leading-none tabular-nums hud-stroke">
              {hud.shield}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <div className="relative flex-1 h-5 bg-[#081221]/90 border border-white/25 rounded-sm overflow-hidden">
              <div
                className="absolute inset-y-0 left-0 bg-amber-300/65 transition-all duration-300"
                style={{ width: `${(ghostHp / hud.maxHp) * 100}%` }}
              />
              <div
                className={`absolute inset-y-0 left-0 ${lowHp ? 'bg-red-500' : 'bg-[#22c55e]'}`}
                style={{ width: `${(hud.hp / hud.maxHp) * 100}%` }}
              />
              <span className="relative z-10 pl-2 text-[10px] font-bold uppercase tracking-wider text-white hud-stroke leading-5 block">
                Vida
              </span>
            </div>
            <span className="font-display text-2xl font-extrabold text-white w-9 text-right leading-none tabular-nums hud-stroke">
              {hud.hp}
            </span>
          </div>

          {hud.stamina < 99 && (
            <div className="h-1 bg-black/50 rounded overflow-hidden mr-11">
              <div className="h-full bg-amber-300" style={{ width: `${hud.stamina}%` }} />
            </div>
          )}

          {!hud.pointerLocked && hud.dropPhase === 'ground' && (
            <div className="text-[10px] text-white/80 hud-stroke mt-0.5">
              Clica no jogo p/ mira livre · [{formatKeyCode(kb.buildToggle)}] Construir · [{formatKeyCode(kb.inventory)}] Inventário
            </div>
          )}
        </div>
      )}

      {/* BOTTOM-RIGHT (centered bottom on mobile): Materials, Build Bar, Active Ammo & 5-Slot Hotbar */}
      {!hud.spectating && (
        <div
          style={{ opacity: hudAlpha }}
          className="fixed bottom-2.5 inset-x-0 flex justify-center sm:inset-x-auto sm:bottom-4 sm:right-4 sm:block pointer-events-none"
        >
          <div
            style={{ transform: `scale(${settings.hudScale})` }}
            className="origin-bottom sm:origin-bottom-right flex flex-col items-center sm:items-end gap-1.5"
          >
            {activeWeapon && activeItem?.kind === 'weapon' && !hud.buildMode && (
              <div className="hidden sm:flex hud-panel px-3 py-1 rounded items-baseline gap-2.5 tabular-nums">
                <span className="text-[11px] font-semibold" style={{ color: RARITY_META[activeItem.rarity].color }}>
                  {activeWeapon.name}
                </span>
                {activeItem.attachments && (
                  <span className="text-[9px] text-purple-300 uppercase">
                    {[activeItem.attachments.optic, activeItem.attachments.mag, activeItem.attachments.grip]
                      .filter((x) => x && x !== 'iron' && x !== 'standard' && x !== 'none')
                      .join(' · ')}
                  </span>
                )}
                <span className="font-display text-2xl font-extrabold text-white leading-none">
                  {activeItem.mag}
                </span>
                <span className="text-xs text-slate-400 font-mono-num">
                  / {hud.ammo[activeWeapon.ammoType] ?? 0}
                </span>
              </div>
            )}

            {hud.buildRules === 'build' ? (
              <div className="hidden sm:flex pointer-events-auto items-center gap-1.5">
                {hud.canEditLookedBuild && (
                  <div className="hud-panel px-2 py-1 rounded text-[10px] font-bold text-sky-300">
                    [{formatKeyCode(kb.editBuild)}] Editar
                  </div>
                )}
                {(['wood', 'stone', 'metal'] as BuildMaterialType[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    tabIndex={-1}
                    onClick={(e) => { e.currentTarget.blur(); onCycleMaterial(); }}
                    aria-label={`Material ${MATERIAL_META[m].label}: ${hud.materials[m]}`}
                    className={`hud-panel cursor-pointer px-2 py-0.5 rounded flex items-center gap-1.5 text-xs font-mono-num font-bold ${
                      hud.buildMode && hud.buildMaterial === m ? 'border-[#f5b800] text-white' : 'text-slate-300'
                    }`}
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-[2px]"
                      style={{ backgroundColor: MATERIAL_META[m].color }}
                    />
                    {hud.modeId === 'creative' || hud.modeId === 'training' ? '∞' : hud.materials[m]}
                  </button>
                ))}
              </div>
            ) : (
              <div className="hidden sm:block text-[10px] font-bold uppercase tracking-wider text-indigo-200 hud-stroke">
                Zero Build · Sobrescudo ativo
              </div>
            )}

            {hud.buildRules === 'build' && hud.buildMode && (
              <div className="hidden sm:flex pointer-events-auto items-center gap-1">
                {([
                  ['wall', 'Parede', kb.wall],
                  ['floor', 'Piso', kb.floor],
                  ['ramp', 'Escada', kb.ramp],
                  ['roof', 'Telhado', kb.roof],
                ] as Array<[BuildPieceType, string, string]>).map(([pc, lbl, code]) => (
                  <button
                    key={pc}
                    type="button"
                    tabIndex={-1}
                    onClick={(e) => { e.currentTarget.blur(); onSelectBuildPiece(pc); }}
                    aria-label={`Construir ${lbl}`}
                    className={`w-12 h-12 cursor-pointer rounded flex flex-col items-center justify-center border transition-colors ${
                      hud.buildPiece === pc
                        ? 'bg-sky-500 border-white text-[#071324]'
                        : 'bg-[#0a1628]/88 border-white/20 text-slate-200 hover:border-white/50'
                    }`}
                  >
                    <BuildPieceIcon piece={pc} className="w-5 h-5" />
                    <span className="text-[9px] font-bold uppercase leading-none mt-0.5">
                      {formatKeyCode(code)} · {BUILD_COST}
                    </span>
                  </button>
                ))}
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={(e) => { e.currentTarget.blur(); onToggleBuild(); }}
                  className="px-2 h-12 cursor-pointer rounded bg-white/15 border border-white/25 text-[10px] font-bold text-white uppercase"
                >
                  Armas [{formatKeyCode(kb.buildToggle)}]
                </button>
              </div>
            )}

            {/* Pickaxe + 5-Slot Hotbar */}
            <div className="pointer-events-auto flex items-center gap-1">
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => { e.currentTarget.blur(); onSelectSlot(-1); }}
                aria-label={`Picareta (${formatKeyCode(kb.pickaxe)})`}
                className={`relative cursor-pointer w-11 h-11 sm:w-13 sm:h-13 rounded border flex items-center justify-center transition-transform ${
                  hud.activeSlot === -1 && !hud.buildMode
                    ? 'bg-[#1a2f4d] border-[#f5b800] -translate-y-1 shadow-lg'
                    : 'bg-[#091526]/85 border-white/18 hover:border-white/40'
                }`}
              >
                <span className="absolute top-0.5 left-1 text-[9px] font-mono-num text-slate-300">
                  {formatKeyCode(kb.pickaxe)}
                </span>
                <WeaponIconSvg kind="pickaxe" className="w-7 h-5" />
              </button>

              {hud.inventory.map((slot, idx) => {
                const isSelected = hud.activeSlot === idx && !hud.buildMode;
                const rMeta = slot ? RARITY_META[slot.rarity] : null;
                const wDef = slot?.kind === 'weapon' ? WEAPON_BY_ID[slot.weaponId] : null;
                return (
                  <button
                    key={idx}
                    type="button"
                    tabIndex={-1}
                    onClick={(e) => { e.currentTarget.blur(); onSelectSlot(idx); }}
                    aria-label={
                      slot
                        ? slot.kind === 'weapon'
                          ? `Espaço ${idx + 1}: ${wDef?.name ?? 'Arma'}`
                          : `Espaço ${idx + 1}: ${CONSUMABLES[slot.consumableType].name} x${slot.count}`
                        : `Espaço ${idx + 1}: vazio`
                    }
                    className={`relative cursor-pointer w-11 h-11 sm:w-14 sm:h-14 rounded border flex items-center justify-center transition-transform overflow-hidden ${
                      isSelected
                        ? 'border-white -translate-y-1 shadow-xl ring-1 ring-[#f5b800]'
                        : 'border-white/18 hover:border-white/40'
                    }`}
                    style={{
                      backgroundColor: rMeta ? rMeta.bg : 'rgba(9, 21, 38, 0.78)',
                    }}
                  >
                    <span className="absolute top-0.5 left-1 text-[9px] font-mono-num font-bold text-white/85">
                      {idx + 1}
                    </span>
                    {slot && (
                      <>
                        <WeaponIconSvg
                          kind={slot.kind === 'weapon' ? (wDef?.category ?? 'ar') : slot.consumableType}
                          className="w-8 h-6 sm:w-10 sm:h-7"
                        />
                        <span className="absolute bottom-0.5 right-1 text-[10px] font-mono-num font-bold text-white hud-stroke">
                          {slot.kind === 'weapon' ? slot.mag : `x${slot.count}`}
                        </span>
                        <span
                          className="absolute bottom-0 inset-x-0 h-[3px]"
                          style={{ backgroundColor: rMeta?.color }}
                        />
                      </>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* FULL-SCREEN INTERACTIVE ISLAND MAP (M) */}
      {mapOpen && (
        <div
          className="pointer-events-auto fixed inset-0 z-30 flex items-center justify-center bg-[#040a14]/84 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Mapa da Ilha Aurora"
        >
          <div className="bg-[#0c1829] border border-white/20 rounded-xl p-4 max-w-[800px] w-full flex flex-col md:flex-row gap-4 shadow-2xl">
            <div className="w-full max-w-[480px] aspect-square rounded overflow-hidden border border-white/25 mx-auto">
              <MinimapCanvas
                size={480}
                fullMap
                playerX={hud.playerX}
                playerZ={hud.playerZ}
                playerYaw={hud.playerYaw}
                storm={hud.storm}
                actors={hud.minimapActors}
                carrierX={hud.carrierX}
                carrierZ={hud.carrierZ}
                showCarrier={hud.dropPhase === 'carrier'}
                onMapClick={(wx, wz) => onSetPing(wx, wz)}
              />
            </div>
            <div className="flex-1 flex flex-col justify-between min-w-[210px]">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <h2 className="font-display text-2xl font-extrabold uppercase text-white">
                    Ilha Aurora (12 Zonas)
                  </h2>
                  <button
                    type="button"
                    onClick={onToggleMap}
                    aria-label="Fechar mapa"
                    className="p-1 cursor-pointer rounded text-slate-400 hover:text-white hover:bg-white/10"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
                <p className="text-xs text-slate-400 mb-2">
                  Clica no mapa para colocar um marcador luminoso no mundo 3D.
                </p>
                <div className="flex flex-wrap gap-2 text-[10px] text-slate-300 mb-2.5 bg-[#081223] p-2 rounded border border-white/10">
                  <span className="inline-flex items-center gap-1"><span className="w-3 h-1.5 bg-[#f5b800] inline-block" /> Comboio</span>
                  <span className="inline-flex items-center gap-1"><span className="w-2 h-2 bg-amber-500 rotate-45 inline-block" /> Cofre</span>
                  <span className="inline-flex items-center gap-1"><span className="w-2 h-2 bg-purple-400 inline-block" /> Upgrade</span>
                  <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-yellow-300 inline-block" /> NPC</span>
                  <span className="inline-flex items-center gap-1"><span className="w-2 h-2 bg-cyan-400 inline-block" /> Reboot</span>
                </div>
                <div className="space-y-0.5 max-h-[300px] overflow-y-auto fortday-scroll pr-1 text-[11px]">
                  {POIS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => onSetPing(p.x, p.z)}
                      className="w-full cursor-pointer text-left px-2 py-1 rounded hover:bg-white/10 flex items-center justify-between text-slate-200 leading-tight"
                    >
                      <span className="font-medium">{p.name}</span>
                      <span className="text-[10px] text-slate-400">{p.category}</span>
                    </button>
                  ))}
                </div>
              </div>
              <div className="pt-3 border-t border-white/10 flex gap-2 mt-3">
                {hud.pingPos && (
                  <button
                    type="button"
                    onClick={() => onSetPing(null, null)}
                    className="flex-1 cursor-pointer py-2 rounded bg-white/10 hover:bg-white/18 text-xs font-semibold text-white"
                  >
                    Remover Marcador
                  </button>
                )}
                <button
                  type="button"
                  onClick={onToggleMap}
                  className="flex-1 cursor-pointer py-2 rounded bg-[#f5b800] text-[#091426] text-xs font-extrabold uppercase"
                >
                  Fechar [{formatKeyCode(kb.map)}]
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* FULL INVENTORY MODAL (Tab) */}
      {inventoryOpen && (
        <div
          className="pointer-events-auto fixed inset-0 z-30 flex items-center justify-center bg-[#040a14]/82 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Inventário"
        >
          <div className="bg-[#0c1829] border border-white/20 rounded-xl p-5 max-w-2xl w-full shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="font-display text-2xl font-extrabold uppercase text-white">
                  Inventário (5 Espaços)
                </h2>
                <p className="text-xs text-slate-400">
                  Clica em dois espaços para trocar a ordem ou larga um item. Melhora armas nas Bancadas Upgrade [E].
                </p>
              </div>
              <button
                type="button"
                onClick={onToggleInventory}
                aria-label="Fechar inventário"
                className="p-1.5 cursor-pointer rounded text-slate-400 hover:text-white hover:bg-white/10"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-5 gap-2.5 mb-5">
              {hud.inventory.map((slot, idx) => {
                const wDef = slot?.kind === 'weapon' ? WEAPON_BY_ID[slot.weaponId] : null;
                const rMeta = slot ? RARITY_META[slot.rarity] : null;
                const isSwapPicked = swapOrigin === idx;
                return (
                  <div
                    key={idx}
                    className={`rounded border p-2.5 flex flex-col justify-between min-h-[136px] ${
                      isSwapPicked ? 'border-[#f5b800] ring-1 ring-[#f5b800]' : 'border-white/15'
                    }`}
                    style={{ backgroundColor: rMeta ? rMeta.bg : 'rgba(8, 16, 30, 0.9)' }}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        if (swapOrigin === null) {
                          setSwapOrigin(idx);
                        } else if (swapOrigin === idx) {
                          setSwapOrigin(null);
                          onSelectSlot(idx);
                        } else {
                          onSwapSlots(swapOrigin, idx);
                          setSwapOrigin(null);
                        }
                      }}
                      className="cursor-pointer text-left flex-1 flex flex-col items-center justify-center gap-1"
                    >
                      <span className="self-start text-[10px] font-mono-num text-white/75">#{idx + 1}</span>
                      {slot ? (
                        <>
                          <WeaponIconSvg
                            kind={slot.kind === 'weapon' ? (wDef?.category ?? 'ar') : slot.consumableType}
                            className="w-12 h-8"
                          />
                          <div className="text-xs font-bold text-white text-center leading-tight">
                            {slot.kind === 'weapon' ? wDef?.name : CONSUMABLES[slot.consumableType].name}
                          </div>
                          <div className="text-[10px] text-slate-200 font-mono-num">
                            {rMeta?.label} · {slot.kind === 'weapon' ? `${slot.mag}/${wDef?.magSize}` : `x${slot.count}`}
                          </div>
                          {slot.kind === 'weapon' && slot.attachments && (
                            <div className="text-[9px] text-purple-200 text-center leading-tight">
                              {[slot.attachments.optic, slot.attachments.mag, slot.attachments.grip]
                                .filter((x) => x && x !== 'iron' && x !== 'standard' && x !== 'none')
                                .join(' · ')}
                            </div>
                          )}
                        </>
                      ) : (
                        <span className="text-xs text-slate-500">Vazio</span>
                      )}
                    </button>
                    {slot && (
                      <button
                        type="button"
                        onClick={() => { onDropSlot(idx); setSwapOrigin(null); }}
                        aria-label={`Largar espaço ${idx + 1}`}
                        className="mt-2 w-full cursor-pointer py-1 rounded bg-black/45 hover:bg-red-600/80 text-[10px] font-semibold text-white flex items-center justify-center gap-1 transition-colors"
                      >
                        <Trash2 className="w-3 h-3" /> Largar
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 text-center text-xs mb-4 tabular-nums">
              {(Object.keys(AMMO_LABELS) as Array<keyof typeof AMMO_LABELS>).map((at) => (
                <div key={at} className="bg-[#08101e] border border-white/10 rounded py-1.5 px-2">
                  <div className="font-mono-num font-bold text-white">{hud.ammo[at] ?? 0}</div>
                  <div className="text-[10px] text-slate-400">{AMMO_LABELS[at]}</div>
                </div>
              ))}
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={onToggleInventory}
                className="cursor-pointer px-5 py-2 rounded bg-[#f5b800] text-[#091426] text-xs font-extrabold uppercase"
              >
                Voltar ao Combate
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
