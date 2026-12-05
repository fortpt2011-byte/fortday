import { useState } from 'react';
import {
  CloudRain,
  Coins,
  Globe,
  Layers,
  Shield,
  Sparkles,
  Swords,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import { GAME_MODES } from '../game/catalog';
import type {
  BotDifficulty,
  GameModeDef,
  MatchConfig,
  SeasonBiomeTheme,
  WeatherType,
} from '../game/types';

type Props = {
  open: boolean;
  config: MatchConfig;
  onClose: () => void;
  onChangeConfig: (next: MatchConfig) => void;
  onPreviewSeason: (season: SeasonBiomeTheme) => void;
  onPreviewWeather: (weather: WeatherType) => void;
  onPlayNow: (next: MatchConfig) => void;
};

type FilterCat = 'all' | GameModeDef['category'];

const CAT_LABELS: Array<{ id: FilterCat; label: string }> = [
  { id: 'all', label: 'Todos (12)' },
  { id: 'battle_royale', label: 'Battle Royale' },
  { id: 'competitive', label: 'Competitivo' },
  { id: 'special', label: 'Especiais' },
  { id: 'practice', label: 'Prática' },
];

const DIFF_OPTIONS: Array<{ id: BotDifficulty; label: string; hint: string }> = [
  { id: 'adaptive', label: 'IA Dinâmica', hint: 'Match Director' },
  { id: 'easy', label: 'Fácil', hint: 'Iniciante' },
  { id: 'normal', label: 'Normal', hint: 'Equilibrado' },
  { id: 'hard', label: 'Difícil', hint: 'Tático' },
  { id: 'pro', label: 'Pro', hint: 'Arena' },
];

const WEATHER_OPTIONS: Array<{ id: WeatherType | 'dynamic'; label: string }> = [
  { id: 'dynamic', label: 'Dinâmico' },
  { id: 'clear', label: 'Limpo' },
  { id: 'rain', label: 'Chuva' },
  { id: 'snow', label: 'Neve' },
  { id: 'fog', label: 'Nevoeiro' },
  { id: 'storm', label: 'Tempestade' },
];

const SEASON_OPTIONS: Array<{ id: SeasonBiomeTheme; label: string; dot: string }> = [
  { id: 'aurora_spring', label: 'Primavera', dot: '#4ade80' },
  { id: 'solar_summer', label: 'Verão', dot: '#f5b800' },
  { id: 'amber_autumn', label: 'Outono', dot: '#f97316' },
  { id: 'frost_winter', label: 'Inverno', dot: '#7dd3fc' },
];

export function ModesModal({
  open,
  config,
  onClose,
  onChangeConfig,
  onPreviewSeason,
  onPreviewWeather,
  onPlayNow,
}: Props) {
  const [cat, setCat] = useState<FilterCat>('all');
  if (!open) return null;

  const filtered = cat === 'all' ? GAME_MODES : GAME_MODES.filter((m) => m.category === cat);
  const selectedDef = GAME_MODES.find((m) => m.id === config.modeId) ?? GAME_MODES[0];

  const selectMode = (m: GameModeDef) => {
    onChangeConfig({
      ...config,
      modeId: m.id,
      teamMode: m.teamMode,
      buildRules: m.buildRules,
      botCount: m.defaultBots,
      customMapId: undefined,
    });
  };

  const isBrIsland = ['br_solo', 'br_duos', 'br_squads', 'zero_build', 'arena', 'zone_wars'].includes(
    selectedDef.id,
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#040a16]/85 p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Selecionar Modo de Jogo"
    >
      <div className="hud-panel flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-xl border border-white/20 bg-[#081223]/98">
        {/* Header */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-white/10 px-5 py-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#f5b800] text-[#081223]">
              <Swords className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-xl font-black tracking-wide text-white uppercase leading-none sm:text-2xl">
                Modos de Jogo FORTDAY
              </h2>
              <p className="mt-0.5 text-[11px] text-slate-300">
                12 modos 3D jogáveis com regras, arenas e objetivos próprios · Bots claramente identificados com [BOT]
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="hidden items-center gap-1.5 rounded-md border border-[#f5b800]/40 bg-[#f5b800]/12 px-2.5 py-1 text-xs font-bold text-[#f5b800] sm:flex">
              <Coins className="h-3.5 w-3.5" />
              +5 FC por Victory Royale verificada
            </div>
            <button
              type="button"
              onClick={onClose}
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-white/15 bg-white/5 text-slate-200 hover:bg-white/15"
              aria-label="Fechar"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Category Filter Bar */}
        <div className="flex shrink-0 items-center gap-2 overflow-x-auto border-b border-white/10 bg-[#0b182e]/90 px-5 py-2 fortday-scroll">
          {CAT_LABELS.map((c) => {
            const active = cat === c.id;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => setCat(c.id)}
                className={`shrink-0 cursor-pointer rounded-md px-3 py-1 text-xs font-extrabold tracking-wider uppercase transition ${
                  active
                    ? 'bg-[#f5b800] text-[#081223]'
                    : 'border border-white/10 bg-white/5 text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                {c.label}
              </button>
            );
          })}
        </div>

        {/* Modes Grid */}
        <div className="grid min-h-0 flex-1 auto-rows-max content-start grid-cols-1 gap-2.5 overflow-y-auto p-4 sm:grid-cols-2 lg:grid-cols-3 fortday-scroll">
          {filtered.map((m) => {
            const selected = config.modeId === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => selectMode(m)}
                onDoubleClick={() => {
                  const next: MatchConfig = {
                    ...config,
                    modeId: m.id,
                    teamMode: m.teamMode,
                    buildRules: m.buildRules,
                    botCount: m.defaultBots,
                    customMapId: undefined,
                  };
                  onChangeConfig(next);
                  onPlayNow(next);
                }}
                className={`group relative flex h-full cursor-pointer flex-col overflow-hidden rounded-xl border p-3 text-left transition ${
                  selected
                    ? 'border-[#f5b800] bg-[#132744] ring-2 ring-[#f5b800]/50'
                    : 'border-white/12 bg-[#0c1a30]/95 hover:border-white/30 hover:bg-[#102340]'
                }`}
              >
                {/* Top accent bar */}
                <div
                  className="absolute top-0 right-0 left-0 h-1"
                  style={{ backgroundColor: m.accent }}
                />

                <div className="mt-0.5 flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-display text-lg font-black tracking-wide text-white uppercase leading-tight">
                      {m.name}
                    </div>
                    <div className="text-[10px] font-bold tracking-wider text-sky-300 uppercase">
                      {m.mapLabel}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    {m.isRanked && (
                      <span className="inline-flex items-center gap-0.5 rounded bg-orange-500/20 px-1.5 py-0.5 text-[9px] font-extrabold text-orange-300 uppercase border border-orange-400/35">
                        <Trophy className="h-2.5 w-2.5" /> Ranked
                      </span>
                    )}
                    {m.fcEligible ? (
                      <span className="inline-flex items-center rounded bg-[#f5b800]/18 px-1.5 py-0.5 text-[9px] font-extrabold text-[#f5b800] uppercase border border-[#f5b800]/35">
                        +5 FC
                      </span>
                    ) : (
                      <span className="rounded bg-white/10 px-1.5 py-0.5 text-[9px] font-bold text-slate-300 uppercase">
                        Prática
                      </span>
                    )}
                  </div>
                </div>

                <p className="mt-1.5 pb-2.5 text-[11px] leading-snug text-slate-300">{m.description}</p>

                <div className="mt-auto flex flex-wrap items-center justify-between gap-x-2 gap-y-1 border-t border-white/10 pt-2 text-[10px] text-slate-300">
                  <span className="inline-flex items-center gap-1 font-semibold text-white">
                    <Sparkles className="h-3 w-3 shrink-0 text-[#f5b800]" />
                    {m.objective}
                  </span>
                  <div className="flex items-center gap-2 text-[10px] font-bold uppercase text-slate-400">
                    <span className="inline-flex items-center gap-1">
                      <Shield className="h-2.5 w-2.5" />
                      {m.buildRules === 'zero_build' ? 'Zero Build' : 'Construção'}
                    </span>
                    <span className="inline-flex items-center gap-0.5 font-mono-num">
                      <Users className="h-2.5 w-2.5" />
                      {m.defaultBots + 1}
                    </span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Bottom Configuration Strip */}
        <div className="shrink-0 border-t border-white/15 bg-[#060f1e] px-5 py-2.5">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-5">
            {/* Bot Difficulty */}
            <div>
              <div className="mb-1 text-[10px] font-extrabold tracking-wider text-slate-400 uppercase">
                Dificuldade IA
              </div>
              <select
                value={config.botDifficulty}
                onChange={(e) =>
                  onChangeConfig({ ...config, botDifficulty: e.target.value as BotDifficulty })
                }
                className="w-full rounded-md border border-white/15 bg-[#0e1e36] px-2.5 py-1.5 text-xs font-semibold text-white outline-none focus:border-[#f5b800]"
              >
                {DIFF_OPTIONS.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.label} ({d.hint})
                  </option>
                ))}
              </select>
            </div>

            {/* Weather */}
            <div>
              <div className="mb-1 flex items-center gap-1 text-[10px] font-extrabold tracking-wider text-slate-400 uppercase">
                <CloudRain className="h-3 w-3" /> Clima
              </div>
              <select
                value={config.weather}
                onChange={(e) => {
                  const val = e.target.value as WeatherType | 'dynamic';
                  onChangeConfig({ ...config, weather: val });
                  onPreviewWeather(val === 'dynamic' ? 'clear' : val);
                }}
                className="w-full rounded-md border border-white/15 bg-[#0e1e36] px-2.5 py-1.5 text-xs font-semibold text-white outline-none focus:border-[#f5b800]"
              >
                {WEATHER_OPTIONS.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Season Theme */}
            <div>
              <div className="mb-1 flex items-center gap-1 text-[10px] font-extrabold tracking-wider text-slate-400 uppercase">
                <Layers className="h-3 w-3" /> Estação da Ilha
              </div>
              <div className="grid grid-cols-2 gap-1">
                {SEASON_OPTIONS.map((s) => {
                  const active = config.seasonTheme === s.id;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => {
                        onChangeConfig({ ...config, seasonTheme: s.id });
                        onPreviewSeason(s.id);
                      }}
                      className={`flex cursor-pointer items-center gap-1.5 rounded border px-2 py-1 text-[11px] font-bold transition ${
                        active
                          ? 'border-[#f5b800] bg-[#f5b800]/18 text-white'
                          : 'border-white/10 bg-[#0e1e36] text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: s.dot }}
                      />
                      <span className="truncate">{s.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Bots slider / Room mode */}
            <div>
              <div className="mb-1 flex items-center justify-between text-[10px] font-extrabold tracking-wider text-slate-400 uppercase">
                <span>Participantes [BOT]</span>
                <span className="font-mono-num text-[#f5b800]">
                  {isBrIsland ? `${config.botCount} bots` : `${selectedDef.defaultBots} (fixo)`}
                </span>
              </div>
              {isBrIsland ? (
                <input
                  type="range"
                  min={4}
                  max={36}
                  step={2}
                  value={config.botCount}
                  onChange={(e) =>
                    onChangeConfig({ ...config, botCount: Number(e.target.value) })
                  }
                  className="mt-1.5 w-full accent-[#f5b800]"
                />
              ) : (
                <div className="rounded-md border border-white/10 bg-[#0e1e36] px-2.5 py-1.5 text-[11px] text-slate-300">
                  Arena equilibrada ({selectedDef.defaultBots + 1} jog.)
                </div>
              )}
            </div>

            {/* Network Mode */}
            <div>
              <div className="mb-1 flex items-center gap-1 text-[10px] font-extrabold tracking-wider text-slate-400 uppercase">
                <Globe className="h-3 w-3" /> Rede
              </div>
              <div className="flex gap-1">
                <button
                  type="button"
                  onClick={() => onChangeConfig({ ...config, networkMode: 'bots' })}
                  className={`flex-1 cursor-pointer rounded border px-2 py-1 text-[11px] font-bold ${
                    config.networkMode === 'bots'
                      ? 'border-sky-400 bg-sky-500/20 text-white'
                      : 'border-white/10 bg-[#0e1e36] text-slate-300'
                  }`}
                >
                  Solo/Bots
                </button>
                <button
                  type="button"
                  onClick={() => onChangeConfig({ ...config, networkMode: 'online_beta' })}
                  className={`flex-1 cursor-pointer rounded border px-2 py-1 text-[11px] font-bold ${
                    config.networkMode === 'online_beta'
                      ? 'border-emerald-400 bg-emerald-500/20 text-white'
                      : 'border-white/10 bg-[#0e1e36] text-slate-300'
                  }`}
                >
                  Online Beta
                </button>
              </div>
              {config.networkMode === 'online_beta' && (
                <input
                  type="text"
                  maxLength={12}
                  value={config.roomCode}
                  onChange={(e) =>
                    onChangeConfig({
                      ...config,
                      roomCode: e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, ''),
                    })
                  }
                  placeholder="AURORA-1"
                  className="mt-1 w-full rounded border border-emerald-400/40 bg-[#0a1d28] px-2 py-0.5 font-mono-num text-[11px] text-emerald-200 outline-none"
                />
              )}
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-3">
            <div className="text-xs text-slate-300">
              Selecionado:{' '}
              <span className="font-extrabold text-white">{selectedDef.name}</span> ·{' '}
              <span className="text-sky-300">{selectedDef.mapLabel}</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="cursor-pointer rounded-lg border border-white/15 bg-white/5 px-4 py-2 text-xs font-extrabold tracking-wider text-white uppercase hover:bg-white/12"
              >
                Confirmar
              </button>
              <button
                type="button"
                onClick={() => onPlayNow(config)}
                className="cursor-pointer rounded-lg bg-[#f5b800] px-6 py-2 font-display text-lg font-black tracking-wider text-[#081223] uppercase hover:bg-[#ffca28]"
              >
                Jogar Agora
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
