import { useRef, useState } from 'react';
import { Crosshair, Hammer, Hand, RotateCcw } from 'lucide-react';
import type { BuildPieceType, DropPhase } from '../game/types';
import { BuildPieceIcon } from './FortdayLogo';

type MobileControlsProps = {
  scale: number;
  dropPhase: DropPhase;
  buildMode: boolean;
  buildPiece: BuildPieceType;
  zeroBuild: boolean;
  hasInteract: boolean;
  canEditBuild: boolean;
  onMove: (nx: number, ny: number) => void;
  onLook: (dx: number, dy: number) => void;
  onFire: (active: boolean) => void;
  onAim: (active: boolean) => void;
  onJump: () => void;
  onCrouch: () => void;
  onReload: () => void;
  onInteract: () => void;
  onToggleBuild: () => void;
  onSelectPiece: (piece: BuildPieceType) => void;
  onEditBuild: () => void;
};

export function MobileControls({
  scale,
  dropPhase,
  buildMode,
  buildPiece,
  zeroBuild,
  hasInteract,
  canEditBuild,
  onMove,
  onLook,
  onFire,
  onAim,
  onJump,
  onCrouch,
  onReload,
  onInteract,
  onToggleBuild,
  onSelectPiece,
  onEditBuild,
}: MobileControlsProps) {
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const joyIdRef = useRef<number | null>(null);
  const joyOriginRef = useRef({ x: 0, y: 0 });
  const lookIdRef = useRef<number | null>(null);
  const lookLastRef = useRef({ x: 0, y: 0 });
  const [aiming, setAiming] = useState(false);

  const maxR = 42;

  const handleJoyStart = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    const rect = e.currentTarget.getBoundingClientRect();
    joyIdRef.current = e.pointerId;
    joyOriginRef.current = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    updateJoy(e.clientX, e.clientY);
  };

  const updateJoy = (cx: number, cy: number) => {
    const dx = cx - joyOriginRef.current.x;
    const dy = cy - joyOriginRef.current.y;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(maxR, dist);
    const ang = Math.atan2(dy, dx);
    const kx = Math.cos(ang) * clamped;
    const ky = Math.sin(ang) * clamped;
    setKnob({ x: kx, y: ky });
    onMove(kx / maxR, -ky / maxR);
  };

  const handleJoyMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyIdRef.current !== e.pointerId) return;
    updateJoy(e.clientX, e.clientY);
  };

  const handleJoyEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyIdRef.current !== e.pointerId) return;
    joyIdRef.current = null;
    setKnob({ x: 0, y: 0 });
    onMove(0, 0);
  };

  const handleLookStart = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookIdRef.current !== null) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    lookIdRef.current = e.pointerId;
    lookLastRef.current = { x: e.clientX, y: e.clientY };
  };

  const handleLookMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookIdRef.current !== e.pointerId) return;
    const dx = e.clientX - lookLastRef.current.x;
    const dy = e.clientY - lookLastRef.current.y;
    lookLastRef.current = { x: e.clientX, y: e.clientY };
    onLook(dx, dy);
  };

  const handleLookEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookIdRef.current !== e.pointerId) return;
    lookIdRef.current = null;
  };

  return (
    <div className="fixed inset-0 z-20 pointer-events-none select-none">
      {/* Invisible right-side drag-to-aim touch surface */}
      <div
        className="pointer-events-auto fixed top-20 right-0 bottom-32 left-1/2 touch-none"
        onPointerDown={handleLookStart}
        onPointerMove={handleLookMove}
        onPointerUp={handleLookEnd}
        onPointerCancel={handleLookEnd}
        aria-hidden="true"
      />

      {/* Left Virtual Movement Joystick */}
      <div
        style={{ transform: `scale(${scale})`, transformOrigin: 'bottom left' }}
        className="pointer-events-auto fixed left-3 bottom-[74px] w-24 h-24 rounded-full bg-[#091526]/72 border-2 border-white/32 flex items-center justify-center touch-none"
        onPointerDown={handleJoyStart}
        onPointerMove={handleJoyMove}
        onPointerUp={handleJoyEnd}
        onPointerCancel={handleJoyEnd}
        role="group"
        aria-label="Joystick de movimento"
      >
        <div
          style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }}
          className="w-10 h-10 rounded-full bg-white/88 border-2 border-[#091526] shadow-lg"
        />
      </div>

      {/* Right Action Cluster */}
      <div
        style={{ transform: `scale(${scale})`, transformOrigin: 'bottom right' }}
        className="pointer-events-none fixed right-3 bottom-[74px] flex flex-col items-end gap-2"
      >
        {/* Contextual Build piece strip */}
        {buildMode && !zeroBuild && (
          <div className="pointer-events-auto flex items-center gap-1 bg-[#091526]/88 p-1 rounded-lg border border-sky-400/50">
            {(['wall', 'floor', 'ramp', 'roof'] as BuildPieceType[]).map((pc) => (
              <button
                key={pc}
                type="button"
                onClick={() => onSelectPiece(pc)}
                aria-label={`Peça ${pc}`}
                className={`w-10 h-10 rounded flex items-center justify-center ${
                  buildPiece === pc ? 'bg-sky-500 text-[#071324]' : 'bg-white/10 text-white'
                }`}
              >
                <BuildPieceIcon piece={pc} className="w-5 h-5" />
              </button>
            ))}
          </div>
        )}

        <div className="flex items-center gap-2">
          {hasInteract && (
            <button
              type="button"
              onClick={onInteract}
              aria-label="Interagir"
              className="pointer-events-auto h-12 px-4 rounded-full bg-[#f5b800] text-[#091426] font-bold text-xs flex items-center gap-1.5 shadow-lg active:scale-95"
            >
              <Hand className="w-4 h-4" /> Usar
            </button>
          )}
          {canEditBuild && !zeroBuild && (
            <button
              type="button"
              onClick={onEditBuild}
              aria-label="Editar estrutura"
              className="pointer-events-auto h-11 px-3 rounded-full bg-sky-600 text-white font-bold text-xs shadow-lg active:scale-95"
            >
              Editar
            </button>
          )}
          {!zeroBuild && dropPhase === 'ground' && (
            <button
              type="button"
              onClick={onToggleBuild}
              aria-label="Modo construção"
              className={`pointer-events-auto w-12 h-12 rounded-full border flex items-center justify-center shadow-lg ${
                buildMode
                  ? 'bg-sky-500 border-white text-[#071324]'
                  : 'bg-[#091526]/80 border-white/30 text-white'
              }`}
            >
              <Hammer className="w-5 h-5" />
            </button>
          )}
          {dropPhase === 'ground' && (
            <button
              type="button"
              onClick={onReload}
              aria-label="Recarregar"
              className="pointer-events-auto w-12 h-12 rounded-full bg-[#091526]/80 border border-white/30 text-white flex items-center justify-center shadow-lg active:scale-95"
            >
              <RotateCcw className="w-5 h-5" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-2.5">
          {dropPhase === 'ground' && (
            <>
              <button
                type="button"
                onClick={onCrouch}
                aria-label="Agachar ou deslizar"
                className="pointer-events-auto w-12 h-12 rounded-full bg-[#091526]/80 border border-white/30 text-white text-[11px] font-bold shadow-lg active:scale-95"
              >
                AGAC
              </button>
              <button
                type="button"
                onClick={() => {
                  const next = !aiming;
                  setAiming(next);
                  onAim(next);
                }}
                aria-label="Apontar mira"
                className={`pointer-events-auto w-12 h-12 rounded-full border flex items-center justify-center shadow-lg ${
                  aiming ? 'bg-amber-400 border-white text-[#091426]' : 'bg-[#091526]/80 border-white/30 text-white'
                }`}
              >
                <Crosshair className="w-5 h-5" />
              </button>
            </>
          )}
          <button
            type="button"
            onClick={onJump}
            aria-label={dropPhase === 'carrier' ? 'Saltar da Aero-Arca' : dropPhase === 'skydive' ? 'Abrir planador' : 'Saltar'}
            className="pointer-events-auto w-14 h-14 rounded-full bg-white/90 text-[#091426] font-display font-extrabold text-sm uppercase shadow-lg active:scale-95"
          >
            {dropPhase === 'carrier' ? 'SALTAR' : dropPhase === 'skydive' ? 'PLANAR' : 'SALTO'}
          </button>
          {dropPhase === 'ground' && (
            <button
              type="button"
              onPointerDown={(e) => { e.stopPropagation(); onFire(true); }}
              onPointerUp={() => onFire(false)}
              onPointerCancel={() => onFire(false)}
              onPointerLeave={() => onFire(false)}
              aria-label={buildMode ? 'Colocar estrutura' : 'Disparar'}
              className="pointer-events-auto w-16 h-16 rounded-full bg-[#f5b800] border-2 border-white text-[#091426] font-display font-extrabold text-sm uppercase shadow-xl active:scale-95 touch-none"
            >
              {buildMode ? 'POR' : 'FOGO'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
