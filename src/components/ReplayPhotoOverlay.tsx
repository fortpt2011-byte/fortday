import { useState } from 'react';
import {
  Camera,
  Download,
  Eye,
  EyeOff,
  Film,
  LogOut,
  Orbit,
  Pause,
  Play,
  Sparkles,
  Video,
  X,
} from 'lucide-react';
import type { RecordedReplay } from '../game/types';

type ReplayProps = {
  replay: RecordedReplay | null;
  time: number;
  duration: number;
  playing: boolean;
  camMode: 'follow' | 'orbit360' | 'free';
  onTogglePlay: () => void;
  onSeek: (t: number) => void;
  onSpeed: (speed: number) => void;
  onCamMode: (mode: 'follow' | 'orbit360' | 'free') => void;
  onOpenPhoto: () => void;
  onExit: () => void;
};

function fmtTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r.toString().padStart(2, '0')}`;
}

export function ReplayOverlay({
  replay,
  time,
  duration,
  playing,
  camMode,
  onTogglePlay,
  onSeek,
  onSpeed,
  onCamMode,
  onOpenPhoto,
  onExit,
}: ReplayProps) {
  const [speed, setSpeed] = useState(1);

  return (
    <div className="pointer-events-none fixed inset-0 z-40 flex flex-col justify-between p-4">
      {/* Top Cinema Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="hud-panel pointer-events-auto flex items-center gap-2.5 rounded-lg px-3.5 py-2">
          <Film className="h-4 w-4 text-[#f5b800]" />
          <div>
            <div className="font-display text-base font-black tracking-wider text-white uppercase leading-none">
              Modo Replay 360° · Cinema
            </div>
            <div className="text-[10px] text-slate-300">
              {replay ? `${replay.eliminations} elims · ${replay.victory ? 'Victory Royale' : 'Partida gravada'}` : 'Reprodução real 4Hz'}
            </div>
          </div>
        </div>

        <div className="pointer-events-auto flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenPhoto}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-sky-400/45 bg-[#081223]/92 px-3 py-2 text-xs font-extrabold text-sky-200 uppercase hover:bg-sky-500/25"
          >
            <Camera className="h-3.5 w-3.5" /> Modo Foto [U]
          </button>
          <button
            type="button"
            onClick={onExit}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-rose-400/45 bg-[#081223]/92 px-3 py-2 text-xs font-extrabold text-rose-200 uppercase hover:bg-rose-500/25"
          >
            <LogOut className="h-3.5 w-3.5" /> Sair para Lobby
          </button>
        </div>
      </div>

      {/* Bottom Timeline */}
      <div className="hud-panel pointer-events-auto mx-auto w-full max-w-4xl rounded-xl border border-white/18 bg-[#081223]/94 p-3.5">
        {/* Highlight jump chips */}
        {replay && replay.highlights.length > 0 && (
          <div className="mb-2 flex items-center gap-1.5 overflow-x-auto pb-1 fortday-scroll">
            <span className="inline-flex shrink-0 items-center gap-1 text-[10px] font-extrabold text-[#f5b800] uppercase">
              <Sparkles className="h-3 w-3" /> Momentos:
            </span>
            {replay.highlights.map((h, i) => (
              <button
                key={`${h.t}-${i}`}
                type="button"
                onClick={() => onSeek(Math.max(0, h.t - 1.5))}
                className="shrink-0 cursor-pointer rounded border border-[#f5b800]/35 bg-[#f5b800]/12 px-2 py-0.5 font-mono-num text-[10px] font-bold text-amber-200 hover:bg-[#f5b800]/25"
              >
                {fmtTime(h.t)} · {h.label}
              </button>
            ))}
          </div>
        )}

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onTogglePlay}
            className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg bg-[#f5b800] text-[#081223] hover:bg-[#ffca28]"
            aria-label={playing ? 'Pausar' : 'Reproduzir'}
          >
            {playing ? <Pause className="h-4 w-4 fill-current" /> : <Play className="h-4 w-4 fill-current" />}
          </button>

          <span className="w-10 font-mono-num text-xs font-bold text-white">{fmtTime(time)}</span>
          <input
            type="range"
            min={0}
            max={Math.max(1, duration)}
            step={0.1}
            value={Math.min(duration, time)}
            onChange={(e) => onSeek(Number(e.target.value))}
            className="flex-1 accent-[#f5b800]"
          />
          <span className="w-10 text-right font-mono-num text-xs text-slate-400">
            {fmtTime(duration)}
          </span>
        </div>

        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-2.5">
          {/* Speed */}
          <div className="flex items-center gap-1">
            <span className="mr-1 text-[10px] font-bold text-slate-400 uppercase">Velocidade:</span>
            {[0.5, 1, 2].map((sp) => (
              <button
                key={sp}
                type="button"
                onClick={() => {
                  setSpeed(sp);
                  onSpeed(sp);
                }}
                className={`cursor-pointer rounded px-2 py-1 font-mono-num text-[11px] font-extrabold ${
                  speed === sp ? 'bg-[#f5b800] text-[#081223]' : 'bg-white/8 text-slate-200 hover:bg-white/15'
                }`}
              >
                {sp}×
              </button>
            ))}
          </div>

          {/* Camera mode */}
          <div className="flex items-center gap-1">
            {(
              [
                ['follow', 'Seguir', Video],
                ['orbit360', 'Órbita 360°', Orbit],
                ['free', 'Livre', Eye],
              ] as const
            ).map(([id, label, Icon]) => (
              <button
                key={id}
                type="button"
                onClick={() => onCamMode(id)}
                className={`inline-flex cursor-pointer items-center gap-1 rounded px-2.5 py-1 text-[11px] font-extrabold uppercase ${
                  camMode === id
                    ? 'bg-sky-400 text-[#081223]'
                    : 'bg-white/8 text-slate-200 hover:bg-white/15'
                }`}
              >
                <Icon className="h-3.5 w-3.5" /> {label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// PHOTO MODE OVERLAY
// ============================================================================
type PhotoFilter = 'normal' | 'vivid' | 'cinema' | 'noir' | 'warm';

const FILTER_STYLES: Record<PhotoFilter, { label: string; overlayClass: string; style?: React.CSSProperties }> = {
  normal: { label: 'Normal', overlayClass: '' },
  vivid: {
    label: 'Vívido',
    overlayClass: 'mix-blend-soft-light',
    style: { background: 'linear-gradient(135deg, rgba(56,189,248,0.22), rgba(245,184,0,0.22))' },
  },
  cinema: {
    label: 'Cinema',
    overlayClass: '',
    style: {
      boxShadow: 'inset 0 64px 0 0 #000, inset 0 -64px 0 0 #000, inset 0 0 120px rgba(0,0,0,0.45)',
    },
  },
  noir: {
    label: 'Noir',
    overlayClass: 'mix-blend-color',
    style: { backgroundColor: '#64748b' },
  },
  warm: {
    label: 'Quente',
    overlayClass: 'mix-blend-overlay',
    style: { backgroundColor: 'rgba(249,115,22,0.28)' },
  },
};

type PhotoProps = {
  onChangeParams: (fov: number, tilt: number) => void;
  onCapture: () => string | null;
  onExit: () => void;
  onNotify: (msg: string) => void;
};

export function PhotoModeOverlay({ onChangeParams, onCapture, onExit, onNotify }: PhotoProps) {
  const [fov, setFov] = useState(55);
  const [tilt, setTilt] = useState(0);
  const [filter, setFilter] = useState<PhotoFilter>('normal');
  const [hideUi, setHideUi] = useState(false);

  const handleDownload = () => {
    const url = onCapture();
    if (!url) {
      onNotify('Não foi possível capturar a imagem.');
      return;
    }
    const a = document.createElement('a');
    a.href = url;
    a.download = `fortday-foto-${Date.now()}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    onNotify('Foto guardada em PNG!');
  };

  const fDef = FILTER_STYLES[filter];

  return (
    <div className="pointer-events-none fixed inset-0 z-50">
      {filter !== 'normal' && (
        <div className={`pointer-events-none absolute inset-0 ${fDef.overlayClass}`} style={fDef.style} />
      )}

      {hideUi ? (
        <button
          type="button"
          onClick={() => setHideUi(false)}
          className="pointer-events-auto fixed right-4 bottom-4 inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/25 bg-[#081223]/85 px-3 py-1.5 text-xs font-bold text-white"
        >
          <Eye className="h-3.5 w-3.5" /> Mostrar UI
        </button>
      ) : (
        <div className="flex h-full flex-col justify-between p-4">
          <div className="flex items-center justify-between">
            <div className="hud-panel pointer-events-auto flex items-center gap-2 rounded-lg px-3.5 py-2">
              <Camera className="h-4 w-4 text-sky-400" />
              <span className="font-display text-base font-black tracking-wider text-white uppercase">
                Modo Foto · Simulação em Pausa
              </span>
            </div>
            <button
              type="button"
              onClick={onExit}
              className="pointer-events-auto inline-flex cursor-pointer items-center gap-1 rounded-lg border border-white/20 bg-[#081223]/92 px-3 py-2 text-xs font-extrabold text-white uppercase hover:bg-white/15"
            >
              <X className="h-4 w-4" /> Sair [U]
            </button>
          </div>

          <div className="hud-panel pointer-events-auto mx-auto flex w-full max-w-2xl flex-wrap items-center justify-between gap-4 rounded-xl border border-white/18 bg-[#081223]/94 p-4">
            <div className="min-w-[140px] flex-1">
              <div className="flex justify-between text-[10px] font-bold text-slate-300 uppercase">
                <span>Lente (FOV)</span>
                <span className="font-mono-num text-[#f5b800]">{fov}°</span>
              </div>
              <input
                type="range"
                min={28}
                max={92}
                value={fov}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setFov(v);
                  onChangeParams(v, tilt);
                }}
                className="mt-1 w-full accent-[#f5b800]"
              />
            </div>

            <div className="min-w-[140px] flex-1">
              <div className="flex justify-between text-[10px] font-bold text-slate-300 uppercase">
                <span>Inclinação</span>
                <span className="font-mono-num text-sky-300">{Math.round(tilt * 57)}°</span>
              </div>
              <input
                type="range"
                min={-0.35}
                max={0.35}
                step={0.01}
                value={tilt}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setTilt(v);
                  onChangeParams(fov, v);
                }}
                className="mt-1 w-full accent-sky-400"
              />
            </div>

            <div className="flex w-full flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3">
              <div className="flex flex-wrap gap-1">
                {(Object.keys(FILTER_STYLES) as PhotoFilter[]).map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setFilter(k)}
                    className={`cursor-pointer rounded px-2.5 py-1 text-[10px] font-extrabold uppercase ${
                      filter === k
                        ? 'bg-sky-400 text-[#081223]'
                        : 'bg-white/8 text-slate-200 hover:bg-white/15'
                    }`}
                  >
                    {FILTER_STYLES[k].label}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setHideUi(true)}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-white/15 bg-white/8 px-3 py-1.5 text-xs font-bold text-white"
                >
                  <EyeOff className="h-3.5 w-3.5" /> Ocultar UI
                </button>
                <button
                  type="button"
                  onClick={handleDownload}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#f5b800] px-4 py-1.5 text-xs font-black text-[#081223] uppercase hover:bg-[#ffca28]"
                >
                  <Download className="h-3.5 w-3.5" /> Capturar PNG
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
