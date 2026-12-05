import { Award, Brain, Coins, Crown, Film, Trophy } from 'lucide-react';
import { GAME_MODE_BY_ID } from '../game/catalog';
import type { MatchSummary } from '../game/types';

function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export function PauseModal({
  onResume,
  onRestart,
  onLobby,
  onOpenSettings,
  onPhotoMode,
}: {
  onResume: () => void;
  onRestart: () => void;
  onLobby: () => void;
  onOpenSettings: () => void;
  onPhotoMode?: () => void;
}) {
  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#040a14]/80 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Jogo em Pausa"
    >
      <div className="w-full max-w-sm rounded-xl border border-white/18 bg-[#0c1829] p-6 text-center shadow-2xl">
        <h2 className="mb-1 font-display text-4xl font-extrabold italic tracking-wider text-white uppercase">
          PAUSA
        </h2>
        <p className="mb-6 text-xs text-slate-400">Simulação suspensa · Esc ou P para retomar</p>
        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onResume}
            className="w-full cursor-pointer rounded-lg bg-[#f5b800] py-3 font-display text-xl font-extrabold tracking-wider text-[#091426] uppercase transition-colors hover:bg-[#ffc926]"
          >
            Retomar Partida
          </button>
          {onPhotoMode && (
            <button
              type="button"
              onClick={onPhotoMode}
              className="w-full cursor-pointer rounded-lg border border-sky-400/35 bg-sky-500/15 py-2.5 text-sm font-semibold text-sky-200 transition-colors hover:bg-sky-500/25"
            >
              Modo Foto [U]
            </button>
          )}
          <button
            type="button"
            onClick={onRestart}
            className="w-full cursor-pointer rounded-lg bg-white/10 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-white/16"
          >
            Reiniciar Partida
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            className="w-full cursor-pointer rounded-lg bg-white/10 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-white/16"
          >
            Definições no Lobby
          </button>
          <button
            type="button"
            onClick={onLobby}
            className="w-full cursor-pointer rounded-lg bg-red-600/85 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-red-500"
          >
            Sair para o Lobby
          </button>
        </div>
      </div>
    </div>
  );
}

export function EndMatchModal({
  summary,
  isGuest,
  onPlayAgain,
  onSpectate,
  onWatchReplay,
  onLobby,
}: {
  summary: MatchSummary;
  isGuest: boolean;
  onPlayAgain: () => void;
  onSpectate: () => void;
  onWatchReplay?: () => void;
  onLobby: () => void;
}) {
  const modeDef = GAME_MODE_BY_ID[summary.modeId];
  const fcDisplay = summary.fcEarned ?? summary.creditsEarned ?? 0;

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center overflow-y-auto bg-[#040a14]/84 p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label={summary.victory ? 'Vitória Royale' : 'Fim de Partida'}
    >
      <div
        className={`w-full max-w-2xl rounded-xl border p-5 sm:p-7 shadow-2xl ${
          summary.victory
            ? 'border-[#f5b800] bg-[#0b1b30]'
            : 'border-white/20 bg-[#0c1626]'
        }`}
      >
        <div className="mb-4 text-center">
          <div className="mb-1 flex flex-wrap items-center justify-center gap-2 text-xs font-bold tracking-widest uppercase">
            <span className={summary.victory ? 'text-[#f5b800]' : 'text-sky-300'}>
              #{summary.placement} de {summary.totalPlayers}
            </span>
            <span className="text-white/25">·</span>
            <span className="text-slate-200">{modeDef?.name ?? summary.modeId}</span>
            {summary.mvp && (
              <span className="inline-flex items-center gap-1 rounded bg-[#f5b800] px-2 py-0.5 text-[10px] font-black text-[#081223]">
                <Crown className="h-3 w-3" /> MVP
              </span>
            )}
          </div>
          <h2
            className={`font-display text-5xl font-extrabold italic tracking-wide uppercase hud-stroke sm:text-6xl ${
              summary.victory ? 'text-[#f5b800]' : 'text-white'
            }`}
          >
            {summary.victory ? 'VITÓRIA ROYALE!' : 'FIM DE PARTIDA'}
          </h2>
        </div>

        {/* Verified +5 FC Reward & RP Banner */}
        <div className="mb-4 flex flex-wrap items-center justify-center gap-2.5 text-xs">
          <div
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 font-mono-num font-black ${
              fcDisplay > 0
                ? 'border-[#f5b800] bg-[#f5b800]/18 text-[#f5b800]'
                : 'border-white/12 bg-white/5 text-slate-300'
            }`}
          >
            <Coins className="h-4 w-4" />
            {fcDisplay > 0
              ? `+${fcDisplay} FORT COINS (FC) ${summary.fcVerified ? '· Verificado' : isGuest ? '· Sessão Convidado' : ''}`
              : modeDef && !modeDef.fcEligible
                ? '0 FC (Modo de Prática)'
                : '0 FC (+5 FC apenas em Victory Royale)'}
          </div>
          <div className="inline-flex items-center gap-1 rounded-lg border border-sky-400/35 bg-sky-500/15 px-3 py-1.5 font-mono-num font-bold text-sky-200">
            +{summary.xpEarned} XP
          </div>
          <div
            className={`inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 font-mono-num font-bold ${
              summary.rpDelta >= 0
                ? 'border-emerald-400/35 bg-emerald-500/15 text-emerald-300'
                : 'border-rose-400/35 bg-rose-500/15 text-rose-300'
            }`}
          >
            <Trophy className="h-3.5 w-3.5" />
            {summary.rpDelta >= 0 ? `+${summary.rpDelta}` : summary.rpDelta} RP
          </div>
        </div>

        {/* Core Stats Grid */}
        <div className="mb-4 grid grid-cols-3 gap-2.5 sm:grid-cols-6">
          {[
            ['Elims', summary.eliminations],
            ['Headshots', summary.headshots],
            ['Dano', summary.damageDealt],
            ['Precisão', `${summary.accuracyPct}%`],
            ['Construções', summary.buildsPlaced],
            ['Tempo', formatTime(summary.survivalSec)],
          ].map(([lbl, val]) => (
            <div key={String(lbl)} className="rounded-lg border border-white/10 bg-[#08111f] p-2.5 text-center">
              <div className="font-display text-2xl font-extrabold text-white tabular-nums leading-none">
                {val}
              </div>
              <div className="mt-1 text-[10px] tracking-wider text-slate-400 uppercase">{lbl}</div>
            </div>
          ))}
        </div>

        {/* Secondary Info Row */}
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#12223a] px-3.5 py-2 text-xs text-slate-300">
          <span>
            Arma principal: <strong className="text-white">{summary.favoriteWeapon}</strong>
          </span>
          <span>
            Baús abertos: <strong className="font-mono-num text-white">{summary.chestsOpened}</strong>
          </span>
        </div>

        {/* Top 3 Podium */}
        {summary.podium && summary.podium.length > 0 && (
          <div className="mb-4">
            <div className="mb-1.5 text-[10px] font-extrabold tracking-wider text-slate-400 uppercase">
              Pódio da Partida
            </div>
            <div className="grid grid-cols-3 gap-2">
              {summary.podium.slice(0, 3).map((p, idx) => (
                <div
                  key={`${p.name}-${idx}`}
                  className={`rounded-lg border p-2 text-center text-xs ${
                    idx === 0
                      ? 'border-[#f5b800]/60 bg-[#f5b800]/12'
                      : 'border-white/10 bg-[#08111f]'
                  }`}
                >
                  <div className="font-display text-base font-black text-white">#{idx + 1}</div>
                  <div className="truncate font-bold text-white">{p.name}</div>
                  <div className="font-mono-num text-[10px] text-slate-300">{p.elims} elims</div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Medals */}
        {summary.medals && summary.medals.length > 0 && (
          <div className="mb-4 flex flex-wrap gap-1.5">
            {summary.medals.map((m) => (
              <span
                key={m}
                className="inline-flex items-center gap-1 rounded-md border border-[#f5b800]/40 bg-[#f5b800]/12 px-2.5 py-1 text-[11px] font-bold text-amber-200"
              >
                <Award className="h-3 w-3 text-[#f5b800]" /> {m}
              </span>
            ))}
          </div>
        )}

        {/* AI Training Coach Feedback */}
        {summary.coachAdvice && summary.coachAdvice.length > 0 && (
          <div className="mb-4 rounded-lg border border-teal-400/30 bg-teal-950/25 p-3">
            <div className="mb-1 flex items-center gap-1.5 text-[10px] font-extrabold tracking-wider text-teal-300 uppercase">
              <Brain className="h-3.5 w-3.5" /> AI Training Coach
            </div>
            <ul className="space-y-1 text-xs text-slate-200">
              {summary.coachAdvice.map((tip) => (
                <li key={tip}>• {tip}</li>
              ))}
            </ul>
          </div>
        )}

        {isGuest && (
          <p className="mb-3 text-center text-[11px] text-amber-200/90">
            Modo Convidado: cria conta no Lobby para guardar XP, Ranked e +5 FORT COINS verificados no servidor.
          </p>
        )}

        <div className="flex flex-col gap-2 sm:flex-row">
          <button
            type="button"
            data-start="true"
            onClick={onPlayAgain}
            className="flex-1 cursor-pointer rounded-lg bg-[#f5b800] px-4 py-3 font-display text-xl font-extrabold tracking-wider text-[#091426] uppercase transition-colors hover:bg-[#ffc926]"
          >
            Jogar Novamente
          </button>
          {summary.hasReplay && onWatchReplay && (
            <button
              type="button"
              onClick={onWatchReplay}
              className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-purple-400/45 bg-purple-600/30 px-4 py-3 text-xs font-extrabold whitespace-nowrap text-purple-100 uppercase transition-colors hover:bg-purple-600/45"
            >
              <Film className="h-4 w-4" /> Replay 360°
            </button>
          )}
          {summary.canSpectate && (
            <button
              type="button"
              onClick={onSpectate}
              className="cursor-pointer rounded-lg bg-sky-600 px-4 py-3 text-xs font-extrabold whitespace-nowrap text-white uppercase transition-colors hover:bg-sky-500"
            >
              Espectador
            </button>
          )}
          <button
            type="button"
            onClick={onLobby}
            className="cursor-pointer rounded-lg bg-white/12 px-4 py-3 text-xs font-extrabold whitespace-nowrap text-white uppercase transition-colors hover:bg-white/18"
          >
            Lobby
          </button>
        </div>
      </div>
    </div>
  );
}
