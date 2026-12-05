import { useEffect, useRef } from 'react';
import { POIS } from '../game/catalog';
import { getBiomeAt, getBiomeColorRgb, groundHeightAt } from '../game/terrain';
import type { MinimapActor, StormSnapshot } from '../game/types';

const MAP_EXTENT = 210; // world -210..+210
let cachedBaseMap: HTMLCanvasElement | null = null;

function getIslandBaseBitmap(): HTMLCanvasElement {
  if (cachedBaseMap) return cachedBaseMap;
  const size = 240;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const data = img.data;
  for (let py = 0; py < size; py++) {
    const wz = ((py / (size - 1)) * 2 - 1) * MAP_EXTENT;
    for (let px = 0; px < size; px++) {
      const wx = ((px / (size - 1)) * 2 - 1) * MAP_EXTENT;
      const h = groundHeightAt(wx, wz);
      const b = getBiomeAt(wx, wz, h);
      const [r, g, bl] = getBiomeColorRgb(b, wx, wz, h);
      // Slight elevation hillshade for crisp cartographic legibility
      const shade = h > 0 ? 0.88 + Math.min(0.24, h * 0.008) : 0.92;
      const idx = (py * size + px) * 4;
      data[idx] = Math.min(255, Math.round(r * 255 * shade));
      data[idx + 1] = Math.min(255, Math.round(g * 255 * shade));
      data[idx + 2] = Math.min(255, Math.round(bl * 255 * shade));
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  cachedBaseMap = c;
  return c;
}

type MinimapProps = {
  size: number;
  fullMap?: boolean;
  playerX: number;
  playerZ: number;
  playerYaw: number;
  storm: StormSnapshot;
  actors: MinimapActor[];
  carrierX?: number;
  carrierZ?: number;
  showCarrier?: boolean;
  onMapClick?: (worldX: number, worldZ: number) => void;
};

export function MinimapCanvas({
  size,
  fullMap = false,
  playerX,
  playerZ,
  playerYaw,
  storm,
  actors,
  carrierX,
  carrierZ,
  showCarrier = false,
  onMapClick,
}: MinimapProps) {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const base = getIslandBaseBitmap();
    ctx.clearRect(0, 0, size, size);

    const w2c = (wx: number, wz: number): [number, number] => [
      ((wx + MAP_EXTENT) / (MAP_EXTENT * 2)) * size,
      ((wz + MAP_EXTENT) / (MAP_EXTENT * 2)) * size,
    ];
    const scaleR = (wr: number) => (wr / (MAP_EXTENT * 2)) * size;

    ctx.drawImage(base, 0, 0, size, size);

    // Grid lines on full map
    if (fullMap) {
      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.lineWidth = 1;
      for (let i = 1; i < 6; i++) {
        const p = (i / 6) * size;
        ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p, size); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, p); ctx.lineTo(size, p); ctx.stroke();
      }
    }

    // Storm shaded violet exterior ring
    const [sx, sz] = w2c(storm.currentX, storm.currentZ);
    const sr = Math.max(0, scaleR(storm.currentRadius));
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, size, size);
    ctx.arc(sx, sz, sr, 0, Math.PI * 2, true);
    ctx.fillStyle = 'rgba(147, 51, 234, 0.38)';
    ctx.fill();
    ctx.restore();

    // Current storm border
    ctx.beginPath();
    ctx.arc(sx, sz, sr, 0, Math.PI * 2);
    ctx.strokeStyle = '#d8b4fe';
    ctx.lineWidth = fullMap ? 2.5 : 1.8;
    ctx.stroke();

    // Next safe zone white circle
    if (storm.nextRadius > 1) {
      const [nx, nz] = w2c(storm.nextX, storm.nextZ);
      const nr = scaleR(storm.nextRadius);
      ctx.beginPath();
      ctx.arc(nx, nz, nr, 0, Math.PI * 2);
      ctx.setLineDash(fullMap ? [6, 4] : [3, 3]);
      ctx.strokeStyle = 'rgba(255,255,255,0.92)';
      ctx.lineWidth = fullMap ? 2 : 1.2;
      ctx.stroke();
      ctx.setLineDash([]);

      // Subtle line from player to next safe zone if outside it
      if (Math.hypot(playerX - storm.nextX, playerZ - storm.nextZ) > storm.nextRadius) {
        const [px, pz] = w2c(playerX, playerZ);
        ctx.beginPath();
        ctx.moveTo(px, pz);
        ctx.lineTo(nx, nz);
        ctx.strokeStyle = 'rgba(255,255,255,0.45)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }

    // POI Labels on full map
    if (fullMap) {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '700 11px "Barlow Condensed", sans-serif';
      for (const poi of POIS) {
        const [bx, bz] = w2c(poi.x, poi.z);
        ctx.lineWidth = 3.2;
        ctx.strokeStyle = 'rgba(6, 12, 24, 0.92)';
        ctx.strokeText(poi.name.toUpperCase(), bx, bz);
        ctx.fillStyle = '#ffffff';
        ctx.fillText(poi.name.toUpperCase(), bx, bz);
      }
    }

    // Reboot Vans, Supply Drops, Allies, Peers, Ping
    for (const a of actors) {
      const [ax, az] = w2c(a.x, a.z);
      if (a.kind === 'reboot') {
        ctx.fillStyle = '#06b6d4';
        ctx.strokeStyle = '#082f49';
        ctx.lineWidth = 1.2;
        ctx.fillRect(ax - 3.5, az - 3.5, 7, 7);
        ctx.strokeRect(ax - 3.5, az - 3.5, 7, 7);
      } else if (a.kind === 'drop') {
        ctx.beginPath();
        ctx.arc(ax, az, fullMap ? 5.5 : 3.8, 0, Math.PI * 2);
        ctx.fillStyle = '#38bdf8';
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.4;
        ctx.stroke();
      } else if (a.kind === 'ally') {
        ctx.beginPath();
        ctx.arc(ax, az, fullMap ? 5 : 3.6, 0, Math.PI * 2);
        ctx.fillStyle = '#22d3ee';
        ctx.fill();
        ctx.strokeStyle = '#04121f';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      } else if (a.kind === 'peer') {
        ctx.beginPath();
        ctx.arc(ax, az, fullMap ? 5 : 3.5, 0, Math.PI * 2);
        ctx.fillStyle = '#f59e0b';
        ctx.fill();
      } else if (a.kind === 'ping') {
        ctx.beginPath();
        ctx.arc(ax, az, fullMap ? 7 : 4.5, 0, Math.PI * 2);
        ctx.fillStyle = '#fbbf24';
        ctx.fill();
        ctx.strokeStyle = '#0b1526';
        ctx.lineWidth = 1.6;
        ctx.stroke();
      } else if (a.kind === 'vehicle') {
        ctx.fillStyle = '#e2e8f0';
        ctx.strokeStyle = '#0b1526';
        ctx.lineWidth = 1;
        const r = fullMap ? 3.5 : 2.3;
        ctx.fillRect(ax - r, az - r, r * 2, r * 2);
        ctx.strokeRect(ax - r, az - r, r * 2, r * 2);
      } else if (a.kind === 'train') {
        ctx.fillStyle = '#f5b800';
        ctx.strokeStyle = '#081223';
        ctx.lineWidth = 1.4;
        const w = fullMap ? 12 : 8;
        const h = fullMap ? 5.5 : 4;
        ctx.fillRect(ax - w / 2, az - h / 2, w, h);
        ctx.strokeRect(ax - w / 2, az - h / 2, w, h);
      } else if (a.kind === 'npc') {
        ctx.beginPath();
        ctx.arc(ax, az, fullMap ? 4.8 : 3, 0, Math.PI * 2);
        ctx.fillStyle = '#fde047';
        ctx.fill();
        ctx.strokeStyle = '#091426';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      } else if (a.kind === 'vault') {
        const d = fullMap ? 6 : 4;
        ctx.beginPath();
        ctx.moveTo(ax, az - d);
        ctx.lineTo(ax + d, az);
        ctx.lineTo(ax, az + d);
        ctx.lineTo(ax - d, az);
        ctx.closePath();
        ctx.fillStyle = '#f59e0b';
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      } else if (a.kind === 'upgrade') {
        const u = fullMap ? 4 : 2.6;
        ctx.fillStyle = '#c084fc';
        ctx.strokeStyle = '#091426';
        ctx.lineWidth = 1;
        ctx.fillRect(ax - u, az - u, u * 2, u * 2);
        ctx.strokeRect(ax - u, az - u, u * 2, u * 2);
      } else if (a.kind === 'flag_blue' || a.kind === 'flag_red') {
        ctx.beginPath();
        ctx.arc(ax, az, fullMap ? 6 : 4.2, 0, Math.PI * 2);
        ctx.fillStyle = a.kind === 'flag_blue' ? '#38bdf8' : '#ef4444';
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }

    // Sky-Carrier marker while riding
    if (showCarrier && carrierX !== undefined && carrierZ !== undefined) {
      const [cx, cz] = w2c(carrierX, carrierZ);
      ctx.beginPath();
      ctx.arc(cx, cz, fullMap ? 7 : 5, 0, Math.PI * 2);
      ctx.fillStyle = '#f5b800';
      ctx.fill();
      ctx.strokeStyle = '#0b1526';
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    // Player directional arrow
    const [px, pz] = w2c(playerX, playerZ);
    ctx.save();
    ctx.translate(px, pz);
    // In Three.js forward is (-sin(yaw), -cos(yaw)); on 2D canvas up is (0, -1)
    ctx.rotate(-playerYaw);
    const s = fullMap ? 8.5 : 6;
    ctx.beginPath();
    ctx.moveTo(0, -s);
    ctx.lineTo(s * 0.72, s * 0.72);
    ctx.lineTo(0, s * 0.35);
    ctx.lineTo(-s * 0.72, s * 0.72);
    ctx.closePath();
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.strokeStyle = '#071121';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.restore();
  }, [size, fullMap, playerX, playerZ, playerYaw, storm, actors, carrierX, carrierZ, showCarrier]);

  const handleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!onMapClick || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const nz = ((e.clientY - rect.top) / rect.height) * 2 - 1;
    onMapClick(nx * MAP_EXTENT, nz * MAP_EXTENT);
  };

  return (
    <canvas
      ref={ref}
      width={size}
      height={size}
      onClick={handleClick}
      className={`block w-full h-full ${onMapClick ? 'cursor-crosshair' : ''}`}
      aria-label={fullMap ? 'Mapa completo da Ilha Aurora' : 'Minimapa da Ilha Aurora'}
    />
  );
}
