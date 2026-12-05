import * as THREE from 'three';

export type TexturePack = {
  woodMap: THREE.CanvasTexture;
  woodBump: THREE.CanvasTexture;
  stoneMap: THREE.CanvasTexture;
  stoneBump: THREE.CanvasTexture;
  metalMap: THREE.CanvasTexture;
  metalBump: THREE.CanvasTexture;
  concreteMap: THREE.CanvasTexture;
  concreteBump: THREE.CanvasTexture;
  barkMap: THREE.CanvasTexture;
  grassBump: THREE.CanvasTexture;
  terrainDetailMap: THREE.CanvasTexture;
  pedestalMap: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  runwayMap: THREE.CanvasTexture;
  setAnisotropy: (level: number) => void;
  dispose: () => void;
};

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  anisotropy: number,
  isColor: boolean,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = Math.min(16, Math.max(1, anisotropy));
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createTexturePack(maxAnisotropy: number): TexturePack {
  // 1. High-resolution stylized warm pine wood planks + matching bump map (512x512)
  const [wc, wctx] = makeCanvas(512, 512);
  const [wbc, wbctx] = makeCanvas(512, 512);
  wctx.fillStyle = '#c08443';
  wctx.fillRect(0, 0, 512, 512);
  wbctx.fillStyle = '#888888';
  wbctx.fillRect(0, 0, 512, 512);
  const plankH = 64;
  for (let i = 0; i < 8; i++) {
    const shade = ((i * 5) % 3 - 1) * 12;
    const grad = wctx.createLinearGradient(0, i * plankH, 0, (i + 1) * plankH);
    grad.addColorStop(0, `rgb(${208 + shade}, ${150 + shade}, ${84 + shade})`);
    grad.addColorStop(0.5, `rgb(${194 + shade}, ${136 + shade}, ${72 + shade})`);
    grad.addColorStop(1, `rgb(${176 + shade}, ${118 + shade}, ${60 + shade})`);
    wctx.fillStyle = grad;
    wctx.fillRect(0, i * plankH + 2, 512, plankH - 4);

    // Subtle organic grain waves
    for (let g = 0; g < 12; g++) {
      const gy = i * plankH + 6 + g * 4.6;
      wctx.strokeStyle = g % 3 === 0 ? 'rgba(90, 52, 16, 0.2)' : 'rgba(255, 224, 178, 0.1)';
      wctx.lineWidth = g % 4 === 0 ? 2 : 1;
      wctx.beginPath();
      wctx.moveTo(0, gy);
      wctx.bezierCurveTo(170, gy + Math.sin(i + g) * 3, 340, gy - Math.cos(i + g) * 3, 512, gy);
      wctx.stroke();

      wbctx.strokeStyle = g % 2 === 0 ? 'rgba(60,60,60,0.3)' : 'rgba(200,200,200,0.22)';
      wbctx.beginPath();
      wbctx.moveTo(0, gy);
      wbctx.lineTo(512, gy);
      wbctx.stroke();
    }

    // Wood knot detail
    const kx = ((i * 157 + 70) % 380) + 60;
    const ky = i * plankH + 30 + ((i % 2) * 8 - 4);
    wctx.strokeStyle = 'rgba(84, 46, 14, 0.34)';
    wctx.lineWidth = 2;
    wctx.beginPath();
    wctx.ellipse(kx, ky, 14, 5, 0.08, 0, Math.PI * 2);
    wctx.stroke();

    // Seam + deep groove in bump map
    wctx.fillStyle = '#5c3612';
    wctx.fillRect(0, i * plankH, 512, 3);
    wbctx.fillStyle = '#181818';
    wbctx.fillRect(0, i * plankH, 512, 4);

    // Highlight bevel along top of plank
    wctx.fillStyle = 'rgba(255, 232, 194, 0.22)';
    wctx.fillRect(0, i * plankH + 3, 512, 2);
    wbctx.fillStyle = '#dedede';
    wbctx.fillRect(0, i * plankH + 4, 512, 2);

    // Vertical joint + dual steel nail heads
    const jx = ((i * 167 + 44) % 380) + 64;
    wctx.fillStyle = '#5c3612';
    wctx.fillRect(jx, i * plankH, 3, plankH);
    wbctx.fillStyle = '#202020';
    wbctx.fillRect(jx, i * plankH, 4, plankH);
    for (const [nx, ny] of [
      [jx - 11, i * plankH + 16],
      [jx - 11, i * plankH + plankH - 16],
      [jx + 13, i * plankH + 16],
      [jx + 13, i * plankH + plankH - 16],
    ]) {
      wctx.fillStyle = '#3b2410';
      wctx.beginPath();
      wctx.arc(nx, ny, 3.2, 0, Math.PI * 2);
      wctx.fill();
      wctx.fillStyle = 'rgba(255,255,255,0.22)';
      wctx.beginPath();
      wctx.arc(nx - 0.8, ny - 0.8, 1.1, 0, Math.PI * 2);
      wctx.fill();
    }
  }
  const woodMap = finalizeTexture(wc, maxAnisotropy, true, 1, 1);
  const woodBump = finalizeTexture(wbc, maxAnisotropy, false, 1, 1);

  // 2. High-resolution sculpted stone masonry + bump map (512x512)
  const [sc, sctx] = makeCanvas(512, 512);
  const [sbc, sbctx] = makeCanvas(512, 512);
  sctx.fillStyle = '#535e6b';
  sctx.fillRect(0, 0, 512, 512);
  sbctx.fillStyle = '#242424';
  sbctx.fillRect(0, 0, 512, 512);
  const rows = 8;
  const cols = 4;
  const rh = 512 / rows;
  const cw = 512 / cols;
  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (cw * 0.5);
    for (let c = -1; c <= cols; c++) {
      const seed = (r * 23 + c * 41 + 99) & 15;
      const tone = 128 + (seed - 7) * 5;
      const bx = c * cw + offset + 4;
      const by = r * rh + 4;
      const bw = cw - 8;
      const bh = rh - 8;
      const bGrad = sctx.createLinearGradient(bx, by, bx, by + bh);
      bGrad.addColorStop(0, `rgb(${tone + 14}, ${tone + 19}, ${tone + 26})`);
      bGrad.addColorStop(1, `rgb(${tone - 8}, ${tone - 3}, ${tone + 4})`);
      sctx.fillStyle = bGrad;
      sctx.fillRect(bx, by, bw, bh);

      // Subtle stone pitting
      for (let p = 0; p < 18; p++) {
        const px = bx + ((seed * 19 + p * 37) % Math.max(8, bw - 6));
        const py = by + ((seed * 11 + p * 29) % Math.max(8, bh - 6));
        sctx.fillStyle = p % 2 === 0 ? 'rgba(20,28,38,0.09)' : 'rgba(255,255,255,0.08)';
        sctx.fillRect(px, py, 6, 4);
      }
      // Top bevel highlight
      sctx.fillStyle = 'rgba(255,255,255,0.20)';
      sctx.fillRect(bx, by, bw, 4);
      sctx.fillStyle = 'rgba(0,0,0,0.22)';
      sctx.fillRect(bx, by + bh - 4, bw, 4);

      const bv = 172 + (seed - 7) * 5;
      sbctx.fillStyle = `rgb(${bv},${bv},${bv})`;
      sbctx.fillRect(bx, by, bw, bh);
    }
  }
  const stoneMap = finalizeTexture(sc, maxAnisotropy, true, 1, 1);
  const stoneBump = finalizeTexture(sbc, maxAnisotropy, false, 1, 1);

  // 3. Brushed & riveted tactical steel plate + bump map (512x512)
  const [mc, mctx] = makeCanvas(512, 512);
  const [mbc, mbctx] = makeCanvas(512, 512);
  mctx.fillStyle = '#475c73';
  mctx.fillRect(0, 0, 512, 512);
  mbctx.fillStyle = '#303030';
  mbctx.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 128) {
    for (let x = 0; x < 512; x += 128) {
      const grad = mctx.createLinearGradient(x, y, x + 128, y + 128);
      grad.addColorStop(0, '#7c98b5');
      grad.addColorStop(0.5, '#607a96');
      grad.addColorStop(1, '#4b627a');
      mctx.fillStyle = grad;
      mctx.fillRect(x + 3, y + 3, 122, 122);
      mbctx.fillStyle = '#b8b8b8';
      mbctx.fillRect(x + 3, y + 3, 122, 122);

      // Brushed sheen streaks
      mctx.fillStyle = 'rgba(255,255,255,0.045)';
      for (let s = 0; s < 14; s++) {
        mctx.fillRect(x + 6, y + 8 + s * 8, 116, 2);
      }
      // Subtle diagonal weld rib
      mctx.strokeStyle = 'rgba(255,255,255,0.12)';
      mctx.lineWidth = 3;
      mctx.strokeRect(x + 5, y + 5, 118, 118);

      // Rivets
      for (const [rx, ry] of [
        [x + 14, y + 14],
        [x + 114, y + 14],
        [x + 14, y + 114],
        [x + 114, y + 114],
        [x + 64, y + 14],
        [x + 64, y + 114],
      ]) {
        mctx.fillStyle = '#2d3f52';
        mctx.beginPath();
        mctx.arc(rx + 1, ry + 1, 4.2, 0, Math.PI * 2);
        mctx.fill();
        mctx.fillStyle = '#c9dcf0';
        mctx.beginPath();
        mctx.arc(rx, ry, 3.6, 0, Math.PI * 2);
        mctx.fill();
        mbctx.fillStyle = '#f5f5f5';
        mbctx.beginPath();
        mbctx.arc(rx, ry, 4, 0, Math.PI * 2);
        mbctx.fill();
      }
    }
  }
  const metalMap = finalizeTexture(mc, maxAnisotropy, true, 1, 1);
  const metalBump = finalizeTexture(mbc, maxAnisotropy, false, 1, 1);

  // 4. Crisp architectural concrete panel + bump map (512x512)
  const [cc, cctx] = makeCanvas(512, 512);
  const [cbc, cbctx] = makeCanvas(512, 512);
  cctx.fillStyle = '#dde3ea';
  cctx.fillRect(0, 0, 512, 512);
  cbctx.fillStyle = '#909090';
  cbctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 1600; i++) {
    const x = (i * 131) % 512;
    const y = (i * 257) % 512;
    const w = 6 + (i % 14);
    const h = 4 + ((i * 3) % 8);
    cctx.fillStyle = i % 2 === 0 ? 'rgba(15,23,42,0.03)' : 'rgba(255,255,255,0.045)';
    cctx.fillRect(x, y, w, h);
    const bv = 132 + (i % 24);
    cbctx.fillStyle = `rgb(${bv},${bv},${bv})`;
    cbctx.fillRect(x, y, 5, 5);
  }
  cctx.strokeStyle = 'rgba(71, 85, 105, 0.25)';
  cctx.lineWidth = 3;
  cbctx.strokeStyle = '#383838';
  cbctx.lineWidth = 4;
  for (let y = 0; y < 512; y += 128) {
    cctx.beginPath();
    cctx.moveTo(0, y);
    cctx.lineTo(512, y);
    cctx.stroke();
    cbctx.beginPath();
    cbctx.moveTo(0, y);
    cbctx.lineTo(512, y);
    cbctx.stroke();
  }
  for (let x = 0; x < 512; x += 256) {
    cctx.beginPath();
    cctx.moveTo(x, 0);
    cctx.lineTo(x, 512);
    cctx.stroke();
  }
  const concreteMap = finalizeTexture(cc, maxAnisotropy, true, 2, 2);
  const concreteBump = finalizeTexture(cbc, maxAnisotropy, false, 2, 2);

  // 5. Stylized fluted tree bark texture (256x256)
  const [bc, bctx] = makeCanvas(256, 256);
  bctx.fillStyle = '#6c4627';
  bctx.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 12) {
    const dark = (x * 7) % 3 === 0;
    bctx.fillStyle = dark ? '#4d2f18' : '#7e5430';
    bctx.fillRect(x, 0, dark ? 4 : 7, 256);
    bctx.fillStyle = 'rgba(255, 224, 185, 0.08)';
    bctx.fillRect(x + 4, 0, 2, 256);
  }
  for (let i = 0; i < 65; i++) {
    const rx = (i * 61) % 256;
    const ry = (i * 97) % 256;
    bctx.fillStyle = 'rgba(35, 19, 8, 0.28)';
    bctx.fillRect(rx, ry, 4, 22 + (i % 24));
  }
  const barkMap = finalizeTexture(bc, maxAnisotropy, true, 1, 2);

  // 6. High-detail terrain micro-relief bump + subtle painterly luminance detail map (512x512)
  const [gc, gctx] = makeCanvas(256, 256);
  const [tdc, tdctx] = makeCanvas(256, 256);
  gctx.fillStyle = '#808080';
  gctx.fillRect(0, 0, 256, 256);
  tdctx.fillStyle = '#f3f5f6';
  tdctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2400; i++) {
    const x = (i * 71 + (i >> 3) * 19) % 256;
    const y = (i * 113 + (i >> 4) * 29) % 256;
    const v = 96 + ((i * 37) % 64);
    gctx.fillStyle = `rgb(${v},${v},${v})`;
    gctx.fillRect(x, y, 4, 3);
    // Very gentle luminance variation so vertex-colored biomes stay vibrant & crisp!
    const tv = 232 + ((i * 23) % 23);
    tdctx.fillStyle = `rgb(${tv},${tv + 1},${tv})`;
    tdctx.fillRect(x, y, 6 + (i % 6), 3);
  }
  const grassBump = finalizeTexture(gc, maxAnisotropy, false, 34, 34);
  const terrainDetailMap = finalizeTexture(tdc, maxAnisotropy, true, 26, 26);

  // 7. AAA Lobby Hero Platform Deck texture (512x512 radial brushed titanium + tactical chevron ring)
  const [pc, pctx] = makeCanvas(512, 512);
  const pGrad = pctx.createRadialGradient(256, 256, 16, 256, 256, 252);
  pGrad.addColorStop(0, '#30435b');
  pGrad.addColorStop(0.55, '#1e2c40');
  pGrad.addColorStop(0.86, '#152031');
  pGrad.addColorStop(1, '#0e1726');
  pctx.fillStyle = pGrad;
  pctx.fillRect(0, 0, 512, 512);

  // Concentric brushed grooves
  pctx.strokeStyle = 'rgba(148, 197, 255, 0.14)';
  pctx.lineWidth = 2;
  for (const r of [58, 112, 168, 206, 232]) {
    pctx.beginPath();
    pctx.arc(256, 256, r, 0, Math.PI * 2);
    pctx.stroke();
  }
  // Radial panel seams
  pctx.strokeStyle = 'rgba(10, 18, 32, 0.55)';
  pctx.lineWidth = 3;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    pctx.beginPath();
    pctx.moveTo(256 + Math.cos(a) * 58, 256 + Math.sin(a) * 58);
    pctx.lineTo(256 + Math.cos(a) * 246, 256 + Math.sin(a) * 246);
    pctx.stroke();
  }
  // Gold & cyan tactical ticks around inner circle
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    pctx.strokeStyle = i % 6 === 0 ? 'rgba(245, 184, 0, 0.72)' : 'rgba(56, 189, 248, 0.38)';
    pctx.lineWidth = i % 6 === 0 ? 5 : 2;
    pctx.beginPath();
    pctx.moveTo(256 + Math.cos(a) * 184, 256 + Math.sin(a) * 184);
    pctx.lineTo(256 + Math.cos(a) * 200, 256 + Math.sin(a) * 200);
    pctx.stroke();
  }
  const pedestalMap = finalizeTexture(pc, maxAnisotropy, true, 1, 1);
  pedestalMap.wrapS = THREE.ClampToEdgeWrapping;
  pedestalMap.wrapT = THREE.ClampToEdgeWrapping;

  // 8. Radial soft contact shadow disc
  const [shc, shctx] = makeCanvas(128, 128);
  const sgrad = shctx.createRadialGradient(64, 64, 6, 64, 64, 62);
  sgrad.addColorStop(0, 'rgba(5, 10, 22, 0.68)');
  sgrad.addColorStop(0.5, 'rgba(5, 10, 22, 0.32)');
  sgrad.addColorStop(1, 'rgba(5, 10, 22, 0)');
  shctx.fillStyle = sgrad;
  shctx.fillRect(0, 0, 128, 128);
  const contactShadow = new THREE.CanvasTexture(shc);
  contactShadow.colorSpace = THREE.SRGBColorSpace;
  contactShadow.needsUpdate = true;

  // 9. Runway asphalt with crisp markings & subtle tire streaks (256x512)
  const [rc, rctx] = makeCanvas(256, 512);
  rctx.fillStyle = '#28303b';
  rctx.fillRect(0, 0, 256, 512);
  for (let i = 0; i < 700; i++) {
    rctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.06)';
    rctx.fillRect((i * 53) % 256, (i * 97) % 512, 3, 5);
  }
  rctx.fillStyle = '#e8eef5';
  for (let i = 0; i < 6; i++) {
    const bx = 26 + i * 36;
    rctx.fillRect(bx, 18, 22, 52);
    rctx.fillRect(bx, 442, 22, 52);
  }
  for (let y = 100; y < 410; y += 54) {
    rctx.fillRect(122, y, 12, 32);
  }
  rctx.fillStyle = '#f5b800';
  rctx.fillRect(10, 0, 6, 512);
  rctx.fillRect(240, 0, 6, 512);
  const runwayMap = finalizeTexture(rc, maxAnisotropy, true, 1, 1);
  runwayMap.wrapS = THREE.ClampToEdgeWrapping;
  runwayMap.wrapT = THREE.ClampToEdgeWrapping;

  const allTex = [
    woodMap,
    woodBump,
    stoneMap,
    stoneBump,
    metalMap,
    metalBump,
    concreteMap,
    concreteBump,
    barkMap,
    grassBump,
    terrainDetailMap,
    pedestalMap,
    runwayMap,
  ];

  return {
    woodMap,
    woodBump,
    stoneMap,
    stoneBump,
    metalMap,
    metalBump,
    concreteMap,
    concreteBump,
    barkMap,
    grassBump,
    terrainDetailMap,
    pedestalMap,
    contactShadow,
    runwayMap,
    setAnisotropy: (level: number) => {
      const clamped = Math.max(1, Math.min(maxAnisotropy, level));
      for (const t of allTex) {
        t.anisotropy = clamped;
        t.needsUpdate = true;
      }
    },
    dispose: () => {
      for (const t of allTex) t.dispose();
      contactShadow.dispose();
    },
  };
}
