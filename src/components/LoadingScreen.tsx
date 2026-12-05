import { useEffect, useState } from 'react';
import { FortdayLogo } from './FortdayLogo';
import { LOADING_TIPS_PT } from '../game/nextGen';

interface LoadingScreenProps {
  modeLabel: string;
  mapLabel: string;
  teamLabel: string;
  onSkip?: () => void;
}

export function LoadingScreen({ modeLabel, mapLabel, teamLabel, onSkip }: LoadingScreenProps) {
  const [progress, setProgress] = useState(14);
  const [tipIndex] = useState(() => Math.floor(Math.random() * LOADING_TIPS_PT.length));

  useEffect(() => {
    const start = performance.now();
    const duration = 640;
    let raf = 0;
    const step = (now: number) => {
      const k = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - k, 3);
      setProgress(Math.round(14 + eased * 86));
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, []);

  const tip = LOADING_TIPS_PT[tipIndex % LOADING_TIPS_PT.length];

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col justify-between bg-[#070d19] text-white select-none p-6 sm:p-10"
      style={{
        backgroundImage:
          'radial-gradient(ellipse 80% 55% at 50% 25%, rgba(56,189,248,0.22), transparent 68%), radial-gradient(ellipse 65% 45% at 80% 85%, rgba(250,204,21,0.12), transparent 62%), linear-gradient(180deg, #0b162a 0%, #070d19 60%, #050912 100%)',
      }}
    >
      {/* Top header */}
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <FortdayLogo compact />
          <div className="hidden sm:block border-l border-white/15 pl-3">
            <div className="text-[11px] font-bold uppercase tracking-[0.2em] text-sky-300">
              A preparar implantação
            </div>
            <div className="text-xs text-slate-300">{mapLabel}</div>
          </div>
        </div>
        {onSkip && (
          <button
            type="button"
            onClick={onSkip}
            className="px-3 py-1.5 rounded-md bg-slate-900/90 border border-white/15 text-xs font-bold uppercase tracking-wider text-slate-200 hover:bg-slate-800 hover:text-white transition-colors"
          >
            Entrar Já
          </button>
        )}
      </div>

      {/* Center focal mode card */}
      <div className="mx-auto w-full max-w-xl text-center space-y-3">
        <div className="inline-block px-3 py-1 rounded bg-sky-500/20 border border-sky-400/40 text-[11px] font-black uppercase tracking-[0.22em] text-sky-200">
          {teamLabel}
        </div>
        <h2 className="font-display text-4xl sm:text-6xl font-black uppercase tracking-tight text-white drop-shadow-[0_6px_24px_rgba(14,165,233,0.35)]">
          {modeLabel}
        </h2>
        <p className="text-sm sm:text-base font-medium text-slate-300">
          Ilha Aurora Next-Gen · {mapLabel}
        </p>
      </div>

      {/* Bottom progress bar + tactical tip */}
      <div className="mx-auto w-full max-w-3xl space-y-3">
        <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider">
          <span className="text-amber-300 truncate pr-4">{tip}</span>
          <span className="tabular-nums text-sky-300 shrink-0">{progress}%</span>
        </div>
        <div className="h-2.5 w-full overflow-hidden rounded-sm bg-slate-900 border border-white/15">
          <div
            className="h-full bg-gradient-to-r from-sky-400 via-cyan-300 to-amber-300 transition-[width] duration-75"
            style={{ width: `${progress}%` }}
          />
        </div>
      </div>
    </div>
  );
}
