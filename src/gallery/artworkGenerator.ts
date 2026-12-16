import {
  ArtworkData,
  getArtworkCanvasDimensions,
} from '../data/artworks';

function createRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function applyCanvasWeave(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  rng: () => number,
  strength = 0.045,
) {
  ctx.save();
  ctx.globalAlpha = strength;
  ctx.fillStyle = '#2b2520';
  const step = Math.max(3, Math.round(w / 240));
  for (let y = 0; y < h; y += step * 2) {
    ctx.fillRect(0, y, w, 1);
  }
  ctx.globalAlpha = strength * 0.7;
  for (let x = 0; x < w; x += step * 2) {
    ctx.fillRect(x, 0, 1, h);
  }
  ctx.globalAlpha = strength * 0.65;
  for (let i = 0; i < 650; i++) {
    const px = rng() * w;
    const py = rng() * h;
    const r = 0.6 + rng() * 1.4;
    ctx.fillStyle = rng() > 0.5 ? '#ffffff' : '#1f1a16';
    ctx.fillRect(px, py, r, r);
  }
  ctx.restore();
}

function drawBauhausVermilion(ctx: CanvasRenderingContext2D, w: number, h: number, rng: () => number) {
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#f4ede0');
  bg.addColorStop(1, '#e8dcc8');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = '#d49a3a';
  ctx.fillRect(w * 0.14, h * 0.54, w * 0.44, h * 0.34);

  ctx.fillStyle = '#c83e2b';
  ctx.beginPath();
  ctx.arc(w * 0.57, h * 0.39, w * 0.25, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#24303c';
  ctx.beginPath();
  ctx.arc(w * 0.34, h * 0.38, w * 0.17, Math.PI * 0.5, Math.PI * 1.5);
  ctx.closePath();
  ctx.fill();

  ctx.save();
  ctx.translate(w * 0.5, h * 0.52);
  ctx.rotate(-0.56);
  ctx.fillStyle = '#191817';
  ctx.fillRect(-w * 0.42, -h * 0.022, w * 0.84, h * 0.044);
  ctx.restore();

  ctx.strokeStyle = '#191817';
  ctx.lineWidth = Math.max(3, w * 0.005);
  ctx.beginPath();
  ctx.moveTo(w * 0.22, h * 0.12);
  ctx.lineTo(w * 0.22, h * 0.88);
  ctx.moveTo(w * 0.12, h * 0.72);
  ctx.lineTo(w * 0.88, h * 0.72);
  ctx.stroke();

  ctx.fillStyle = '#2a537a';
  ctx.beginPath();
  ctx.arc(w * 0.73, h * 0.67, w * 0.075, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#f6f1e6';
  ctx.beginPath();
  ctx.arc(w * 0.57, h * 0.39, w * 0.065, 0, Math.PI * 2);
  ctx.fill();

  applyCanvasWeave(ctx, w, h, rng, 0.045);
}

function drawColorFieldCobalt(ctx: CanvasRenderingContext2D, w: number, h: number, rng: () => number) {
  const base = ctx.createLinearGradient(0, 0, 0, h);
  base.addColorStop(0, '#141c2c');
  base.addColorStop(0.55, '#19263d');
  base.addColorStop(1, '#111622');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, w, h);

  const drawFeatheredBand = (
    x: number,
    y: number,
    bw: number,
    bh: number,
    color: string,
    layers: number,
  ) => {
    for (let i = 0; i < layers; i++) {
      const spread = (layers - i) * (w * 0.014);
      ctx.save();
      ctx.fillStyle = color;
      ctx.globalAlpha = 0.07 + (i / layers) * 0.13;
      ctx.beginPath();
      ctx.roundRect(
        x - spread + (rng() - 0.5) * 14,
        y - spread * 0.7 + (rng() - 0.5) * 12,
        bw + spread * 2,
        bh + spread * 1.4,
        24,
      );
      ctx.fill();
      ctx.restore();
    }
  };

  drawFeatheredBand(w * 0.09, h * 0.08, w * 0.82, h * 0.39, '#2b4d85', 14);
  drawFeatheredBand(w * 0.12, h * 0.11, w * 0.76, h * 0.31, '#3b67a8', 9);
  drawFeatheredBand(w * 0.09, h * 0.5, w * 0.82, h * 0.15, '#b8763e', 12);
  drawFeatheredBand(w * 0.14, h * 0.52, w * 0.72, h * 0.1, '#d6995a', 8);
  drawFeatheredBand(w * 0.09, h * 0.68, w * 0.82, h * 0.24, '#1b2838', 12);
  drawFeatheredBand(w * 0.13, h * 0.72, w * 0.74, h * 0.16, '#27384d', 8);

  for (let i = 0; i < 180; i++) {
    ctx.save();
    ctx.globalAlpha = 0.03 + rng() * 0.04;
    ctx.fillStyle = rng() > 0.4 ? '#8eb0de' : '#0b0f18';
    const y = rng() * h;
    ctx.fillRect(w * 0.05 + rng() * w * 0.2, y, w * (0.35 + rng() * 0.5), 2 + rng() * 6);
    ctx.restore();
  }

  applyCanvasWeave(ctx, w, h, rng, 0.05);
}

function drawDeStijlGrid(ctx: CanvasRenderingContext2D, w: number, h: number, rng: () => number) {
  ctx.fillStyle = '#f5f2ea';
  ctx.fillRect(0, 0, w, h);

  const blocks: Array<[number, number, number, number, string]> = [
    [0.0, 0.0, 0.34, 0.42, '#ebe5d8'],
    [0.34, 0.0, 0.66, 0.42, '#b93b29'],
    [0.0, 0.42, 0.34, 0.28, '#f7f5ef'],
    [0.34, 0.42, 0.42, 0.28, '#f2eee4'],
    [0.76, 0.42, 0.24, 0.28, '#d9a738'],
    [0.0, 0.7, 0.34, 0.3, '#22416d'],
    [0.34, 0.7, 0.42, 0.3, '#f7f5ef'],
    [0.76, 0.7, 0.24, 0.14, '#e5dfd2'],
    [0.76, 0.84, 0.24, 0.16, '#1f1e1c'],
  ];

  for (const [bx, by, bw, bh, color] of blocks) {
    ctx.fillStyle = color;
    ctx.fillRect(bx * w, by * h, bw * w, bh * h);
  }

  for (let i = 0; i < 160; i++) {
    ctx.fillStyle = rng() > 0.5 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.025)';
    ctx.fillRect(rng() * w, rng() * h, 40 + rng() * 140, 2 + rng() * 3);
  }

  const bar = Math.max(10, Math.round(w * 0.022));
  ctx.fillStyle = '#1b1a18';
  ctx.fillRect(w * 0.34 - bar / 2, 0, bar, h);
  ctx.fillRect(w * 0.76 - bar / 2, h * 0.42, bar, h * 0.58);
  ctx.fillRect(0, h * 0.42 - bar / 2, w, bar);
  ctx.fillRect(0, h * 0.7 - bar / 2, w, bar);
  ctx.fillRect(w * 0.76, h * 0.84 - bar / 2, w * 0.24, bar);

  applyCanvasWeave(ctx, w, h, rng, 0.038);
}

function drawImpressionistSeine(ctx: CanvasRenderingContext2D, w: number, h: number, rng: () => number) {
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#c8d6dc');
  grad.addColorStop(0.36, '#e9dfd0');
  grad.addColorStop(0.52, '#f0d4bc');
  grad.addColorStop(0.62, '#c5ccd0');
  grad.addColorStop(1, '#798b96');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  const horizon = h * 0.53;
  const horizonColors = ['#93a19b', '#7b8d8b', '#a8b0a4', '#6d7c80'];
  for (let i = 0; i < 140; i++) {
    const x = rng() * w;
    const distFromCenter = Math.abs(x / w - 0.5);
    const treeH = (0.04 + distFromCenter * 0.16 + rng() * 0.07) * h;
    ctx.fillStyle = horizonColors[Math.floor(rng() * horizonColors.length)];
    ctx.globalAlpha = 0.28 + rng() * 0.32;
    ctx.beginPath();
    ctx.ellipse(x, horizon - treeH * 0.45, 18 + rng() * 44, treeH * 0.65, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  const sun = ctx.createRadialGradient(w * 0.54, h * 0.36, 8, w * 0.54, h * 0.36, w * 0.28);
  sun.addColorStop(0, 'rgba(255, 241, 214, 0.88)');
  sun.addColorStop(0.4, 'rgba(247, 214, 178, 0.35)');
  sun.addColorStop(1, 'rgba(247, 214, 178, 0)');
  ctx.globalAlpha = 1;
  ctx.fillStyle = sun;
  ctx.fillRect(0, 0, w, h);

  const skyPalette = ['#f7efe1', '#e8d7c5', '#c8d7dd', '#d9e0df', '#f1ccb0'];
  const waterPalette = ['#8799a3', '#a9b8be', '#e5ccb2', '#647682', '#d7e0df', '#f2dec2'];

  for (let i = 0; i < 1600; i++) {
    const x = rng() * w;
    const y = rng() * h;
    const isWater = y > horizon;
    const palette = isWater ? waterPalette : skyPalette;
    let color = palette[Math.floor(rng() * palette.length)];

    if (isWater && Math.abs(x - w * 0.54) < w * (0.06 + ((y - horizon) / h) * 0.16) && rng() > 0.48) {
      color = rng() > 0.5 ? '#f8e6c8' : '#efc39b';
    }

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate((rng() - 0.5) * (isWater ? 0.12 : 0.35));
    ctx.fillStyle = color;
    ctx.globalAlpha = isWater ? 0.45 + rng() * 0.4 : 0.26 + rng() * 0.32;
    const strokeW = isWater ? 18 + rng() * 44 : 16 + rng() * 34;
    const strokeH = isWater ? 4 + rng() * 8 : 6 + rng() * 14;
    ctx.beginPath();
    ctx.roundRect(-strokeW / 2, -strokeH / 2, strokeW, strokeH, strokeH / 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.globalAlpha = 1;
  applyCanvasWeave(ctx, w, h, rng, 0.045);
}

function drawBrutalistArc(ctx: CanvasRenderingContext2D, w: number, h: number, rng: () => number) {
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#e8e2d6');
  bg.addColorStop(1, '#d9d0c1');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  for (let i = 0; i < 240; i++) {
    ctx.fillStyle = rng() > 0.5 ? 'rgba(255,252,246,0.12)' : 'rgba(110,96,82,0.08)';
    ctx.beginPath();
    ctx.arc(rng() * w, rng() * h, 14 + rng() * 68, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = '#4e443a';
  ctx.fillRect(w * 0.15, h * 0.16, w * 0.38, h * 0.68);

  ctx.fillStyle = '#ebe5da';
  ctx.beginPath();
  ctx.arc(w * 0.34, h * 0.52, w * 0.13, Math.PI, 0);
  ctx.lineTo(w * 0.47, h * 0.84);
  ctx.lineTo(w * 0.21, h * 0.84);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = '#1e1c1a';
  ctx.lineWidth = w * 0.11;
  ctx.lineCap = 'butt';
  ctx.beginPath();
  ctx.arc(w * 0.64, h * 0.48, w * 0.25, -Math.PI * 0.68, Math.PI * 0.52);
  ctx.stroke();

  ctx.fillStyle = '#a35638';
  ctx.fillRect(w * 0.56, h * 0.72, w * 0.26, h * 0.12);

  applyCanvasWeave(ctx, w, h, rng, 0.055);
}

function drawOrphicDiscs(ctx: CanvasRenderingContext2D, w: number, h: number, rng: () => number) {
  ctx.fillStyle = '#f3eee4';
  ctx.fillRect(0, 0, w, h);

  const cx = w * 0.5;
  const cy = h * 0.5;
  const rings: Array<{ r: number; left: string; right: string }> = [
    { r: w * 0.43, left: '#233b5d', right: '#d99b38' },
    { r: w * 0.34, left: '#c44b32', right: '#4f7363' },
    { r: w * 0.25, left: '#e3c068', right: '#294e78' },
    { r: w * 0.16, left: '#345e53', right: '#b93f2a' },
    { r: w * 0.08, left: '#1d1c1a', right: '#f3eee4' },
  ];

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-0.35);

  for (const ring of rings) {
    ctx.fillStyle = ring.left;
    ctx.beginPath();
    ctx.arc(0, 0, ring.r, Math.PI * 0.5, Math.PI * 1.5);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = ring.right;
    ctx.beginPath();
    ctx.arc(0, 0, ring.r, -Math.PI * 0.5, Math.PI * 0.5);
    ctx.closePath();
    ctx.fill();
  }

  ctx.globalCompositeOperation = 'multiply';
  ctx.fillStyle = 'rgba(216, 154, 62, 0.42)';
  ctx.beginPath();
  ctx.arc(w * 0.18, -h * 0.16, w * 0.22, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = 'rgba(42, 78, 118, 0.38)';
  ctx.beginPath();
  ctx.arc(-w * 0.19, h * 0.18, w * 0.18, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
  applyCanvasWeave(ctx, w, h, rng, 0.045);
}

function drawInkGoldSlate(ctx: CanvasRenderingContext2D, w: number, h: number, rng: () => number) {
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#ebe9e4');
  bg.addColorStop(1, '#dcd8cf');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  for (let i = 0; i < 24; i++) {
    const gx = w * (0.2 + rng() * 0.6);
    const gy = h * (0.15 + rng() * 0.7);
    const gr = w * (0.14 + rng() * 0.25);
    const g = ctx.createRadialGradient(gx, gy, 0, gx, gy, gr);
    g.addColorStop(0, 'rgba(62, 72, 82, 0.14)');
    g.addColorStop(1, 'rgba(62, 72, 82, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }

  ctx.save();
  for (let i = 0; i < 16; i++) {
    const y = h * (0.24 + i * 0.032 + (rng() - 0.5) * 0.015);
    const x = w * (0.34 + Math.sin(i * 0.45) * 0.08);
    const gw = w * (0.06 + rng() * 0.14);
    const gh = h * (0.014 + rng() * 0.022);
    const gold = ctx.createLinearGradient(x, y, x + gw, y + gh);
    gold.addColorStop(0, '#c89e47');
    gold.addColorStop(0.5, '#e7c976');
    gold.addColorStop(1, '#a98031');
    ctx.fillStyle = gold;
    ctx.globalAlpha = 0.85;
    ctx.fillRect(x, y, gw, gh);
  }
  ctx.restore();

  ctx.save();
  ctx.strokeStyle = '#1b1c1e';
  ctx.lineCap = 'round';
  for (let bristle = 0; bristle < 26; bristle++) {
    ctx.globalAlpha = 0.22 + rng() * 0.5;
    ctx.lineWidth = 4 + rng() * 16;
    const offset = (bristle - 13) * 2.8;
    ctx.beginPath();
    ctx.moveTo(w * 0.22 + offset, h * 0.24 + rng() * 20);
    ctx.bezierCurveTo(
      w * 0.74 + offset,
      h * 0.18,
      w * 0.78 + offset,
      h * 0.72,
      w * 0.26 + offset,
      h * 0.78,
    );
    ctx.stroke();
  }
  ctx.restore();

  applyCanvasWeave(ctx, w, h, rng, 0.045);
}

function drawOrganicTerrazzo(ctx: CanvasRenderingContext2D, w: number, h: number, rng: () => number) {
  ctx.fillStyle = '#f2ece1';
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = '#e5dac7';
  ctx.fillRect(0, h * 0.58, w, h * 0.42);

  const drawOrganicPebble = (
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    rot: number,
    color: string,
  ) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, -ry);
    ctx.bezierCurveTo(rx * 1.15, -ry * 0.9, rx * 1.1, ry * 0.85, 0, ry);
    ctx.bezierCurveTo(-rx * 1.05, ry * 0.92, -rx * 1.18, -ry * 0.78, 0, -ry);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };

  drawOrganicPebble(w * 0.31, h * 0.48, w * 0.2, h * 0.25, -0.22, '#b95c3f');
  drawOrganicPebble(w * 0.65, h * 0.43, w * 0.19, h * 0.29, 0.28, '#2d473d');
  drawOrganicPebble(w * 0.5, h * 0.67, w * 0.14, h * 0.16, -0.45, '#d7a549');
  drawOrganicPebble(w * 0.79, h * 0.68, w * 0.08, h * 0.11, 0.15, '#22211f');

  ctx.strokeStyle = '#22211f';
  ctx.lineWidth = Math.max(2, w * 0.003);
  ctx.beginPath();
  ctx.moveTo(w * 0.1, h * 0.58);
  ctx.lineTo(w * 0.9, h * 0.58);
  ctx.stroke();

  applyCanvasWeave(ctx, w, h, rng, 0.04);
}

function drawConstructivistStair(ctx: CanvasRenderingContext2D, w: number, h: number, rng: () => number) {
  const wall = ctx.createLinearGradient(0, 0, w, h);
  wall.addColorStop(0, '#f3efe8');
  wall.addColorStop(1, '#dfd8cc');
  ctx.fillStyle = wall;
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = '#333538';
  ctx.beginPath();
  ctx.moveTo(w * 0.55, 0);
  ctx.lineTo(w, 0);
  ctx.lineTo(w, h);
  ctx.lineTo(w * 0.24, h);
  ctx.closePath();
  ctx.fill();

  const steps = 8;
  const startX = w * 0.16;
  const startY = h * 0.84;
  const stepW = (w * 0.68) / steps;
  const stepH = (h * 0.66) / steps;

  for (let i = 0; i < steps; i++) {
    const x = startX + i * stepW;
    const y = startY - i * stepH;

    ctx.fillStyle = '#f8f5ee';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + stepW, y);
    ctx.lineTo(x + stepW * 1.45, y - stepH * 0.35);
    ctx.lineTo(x + stepW * 0.45, y - stepH * 0.35);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#b9b2a7';
    ctx.fillRect(x, y, stepW, stepH);

    ctx.fillStyle = '#6e6a64';
    ctx.beginPath();
    ctx.moveTo(x + stepW, y);
    ctx.lineTo(x + stepW * 1.45, y - stepH * 0.35);
    ctx.lineTo(x + stepW * 1.45, y + stepH * 0.65);
    ctx.lineTo(x + stepW, y + stepH);
    ctx.closePath();
    ctx.fill();
  }

  ctx.fillStyle = 'rgba(218, 162, 74, 0.78)';
  ctx.beginPath();
  ctx.moveTo(w * 0.12, h * 0.12);
  ctx.lineTo(w * 0.44, h * 0.12);
  ctx.lineTo(w * 0.12, h * 0.46);
  ctx.closePath();
  ctx.fill();

  applyCanvasWeave(ctx, w, h, rng, 0.042);
}

function drawBotanicalCutout(ctx: CanvasRenderingContext2D, w: number, h: number, rng: () => number) {
  ctx.fillStyle = '#f6f2ea';
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = '#ebe2d3';
  ctx.fillRect(w * 0.1, h * 0.09, w * 0.8, h * 0.82);

  const drawFrond = (
    baseX: number,
    baseY: number,
    angle: number,
    scale: number,
    color: string,
    leaves: number,
  ) => {
    ctx.save();
    ctx.translate(baseX, baseY);
    ctx.rotate(angle);
    ctx.scale(scale, scale);
    ctx.fillStyle = color;
    ctx.strokeStyle = color;
    ctx.lineWidth = 10;
    ctx.lineCap = 'round';

    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(18, -220, -10, -440);
    ctx.stroke();

    for (let i = 0; i < leaves; i++) {
      const t = (i + 1) / (leaves + 0.5);
      const ly = -t * 420;
      const side = i % 2 === 0 ? 1 : -1;
      const len = (1 - t * 0.35) * 145;
      ctx.save();
      ctx.translate(Math.sin(t * 2.5) * 10, ly);
      ctx.rotate(side * (0.65 - t * 0.15));
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.bezierCurveTo(side * len * 0.4, -42, side * len * 0.85, -24, side * len, 0);
      ctx.bezierCurveTo(side * len * 0.78, 34, side * len * 0.35, 38, 0, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  };

  drawFrond(w * 0.44, h * 0.86, -0.18, w / 920, '#1e3f66', 7);
  drawFrond(w * 0.62, h * 0.88, 0.22, w / 1040, '#4f6d5a', 6);
  drawFrond(w * 0.33, h * 0.84, -0.45, w / 1280, '#b25838', 5);

  applyCanvasWeave(ctx, w, h, rng, 0.042);
}

function drawSolsticeHorizon(ctx: CanvasRenderingContext2D, w: number, h: number, rng: () => number) {
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#cfd8e3');
  grad.addColorStop(0.28, '#e3d8da');
  grad.addColorStop(0.52, '#f2d9cb');
  grad.addColorStop(0.68, '#ebd4be');
  grad.addColorStop(1, '#d6cfc4');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  const glow = ctx.createRadialGradient(w * 0.5, h * 0.52, w * 0.04, w * 0.5, h * 0.52, w * 0.55);
  glow.addColorStop(0, 'rgba(255, 249, 238, 0.72)');
  glow.addColorStop(0.5, 'rgba(247, 224, 206, 0.25)');
  glow.addColorStop(1, 'rgba(247, 224, 206, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = 'rgba(72, 66, 62, 0.24)';
  ctx.lineWidth = 1.2;
  const rows = 42;
  const margin = h * 0.09;
  const usable = h - margin * 2;
  for (let i = 0; i <= rows; i++) {
    const y = margin + (i / rows) * usable;
    ctx.beginPath();
    ctx.moveTo(w * 0.08, y);
    for (let x = w * 0.08; x <= w * 0.92; x += w * 0.07) {
      ctx.lineTo(x, y + (rng() - 0.5) * 1.4);
    }
    ctx.stroke();
  }

  applyCanvasWeave(ctx, w, h, rng, 0.036);
}

function drawTectonicImpasto(ctx: CanvasRenderingContext2D, w: number, h: number, rng: () => number) {
  ctx.fillStyle = '#e7dfd3';
  ctx.fillRect(0, 0, w, h);

  const bands: Array<{ y: number; height: number; colors: string[] }> = [
    { y: 0.0, height: 0.24, colors: ['#ede6da', '#dfd5c5', '#f5f0e7'] },
    { y: 0.22, height: 0.2, colors: ['#c29c74', '#b08458', '#d3b28e'] },
    { y: 0.4, height: 0.16, colors: ['#8a553a', '#a36545', '#73442d'] },
    { y: 0.54, height: 0.18, colors: ['#3b3835', '#4c4743', '#2a2826'] },
    { y: 0.7, height: 0.16, colors: ['#8b8378', '#a39a8e', '#706960'] },
    { y: 0.84, height: 0.16, colors: ['#dfd6c7', '#cfc4b2', '#ebe4d8'] },
  ];

  for (const band of bands) {
    const yStart = band.y * h;
    const bandH = band.height * h;
    for (let i = 0; i < 120; i++) {
      const px = rng() * w - 60;
      const py = yStart + (rng() - 0.15) * bandH * 1.25;
      const pw = 80 + rng() * 240;
      const ph = 8 + rng() * 28;
      const tilt = (rng() - 0.5) * 0.08;
      ctx.save();
      ctx.translate(px + pw / 2, py + ph / 2);
      ctx.rotate(tilt);
      ctx.fillStyle = band.colors[Math.floor(rng() * band.colors.length)];
      ctx.globalAlpha = 0.72 + rng() * 0.28;
      ctx.fillRect(-pw / 2, -ph / 2, pw, ph);
      ctx.fillStyle = 'rgba(255,250,242,0.18)';
      ctx.fillRect(-pw / 2, -ph / 2, pw, 2);
      ctx.restore();
    }
  }

  ctx.globalAlpha = 1;
  applyCanvasWeave(ctx, w, h, rng, 0.05);
}

const canvasCache = new Map<string, HTMLCanvasElement>();

export function renderProceduralArtworkCanvas(
  artwork: ArtworkData,
  scale = 1,
): HTMLCanvasElement {
  const key = `${artwork.id}@${scale}`;
  const cached = canvasCache.get(key);
  if (cached) return cached;

  const { width, height } = getArtworkCanvasDimensions(artwork.aspectRatio, scale);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    const rng = createRng(artwork.seed);
    switch (artwork.proceduralStyle) {
      case 'bauhaus_vermilion':
        drawBauhausVermilion(ctx, width, height, rng);
        break;
      case 'color_field_cobalt':
        drawColorFieldCobalt(ctx, width, height, rng);
        break;
      case 'de_stijl_grid':
        drawDeStijlGrid(ctx, width, height, rng);
        break;
      case 'impressionist_seine':
        drawImpressionistSeine(ctx, width, height, rng);
        break;
      case 'brutalist_arc':
        drawBrutalistArc(ctx, width, height, rng);
        break;
      case 'orphic_discs':
        drawOrphicDiscs(ctx, width, height, rng);
        break;
      case 'ink_gold_slate':
        drawInkGoldSlate(ctx, width, height, rng);
        break;
      case 'organic_terrazzo':
        drawOrganicTerrazzo(ctx, width, height, rng);
        break;
      case 'constructivist_stair':
        drawConstructivistStair(ctx, width, height, rng);
        break;
      case 'botanical_cutout':
        drawBotanicalCutout(ctx, width, height, rng);
        break;
      case 'solstice_horizon':
        drawSolsticeHorizon(ctx, width, height, rng);
        break;
      case 'tectonic_impasto':
        drawTectonicImpasto(ctx, width, height, rng);
        break;
    }
  }

  canvasCache.set(key, canvas);
  return canvas;
}

const dataUrlCache = new Map<string, string>();

export function getArtworkPreviewUrl(artwork: ArtworkData): string {
  if (artwork.imageUrl) {
    return artwork.imageUrl;
  }
  const existing = dataUrlCache.get(artwork.id);
  if (existing) return existing;
  const canvas = renderProceduralArtworkCanvas(artwork, 1);
  const url = canvas.toDataURL('image/jpeg', 0.92);
  dataUrlCache.set(artwork.id, url);
  return url;
}

export function renderPlaqueCanvas(artwork: ArtworkData): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 176;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  ctx.fillStyle = '#ece6db';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = '#c2b9aa';
  ctx.lineWidth = 4;
  ctx.strokeRect(5, 5, canvas.width - 10, canvas.height - 10);

  ctx.fillStyle = '#6f675d';
  ctx.font = '500 19px "DM Sans", sans-serif';
  ctx.fillText(artwork.catalogueNo, 30, 42);

  ctx.fillStyle = '#181512';
  ctx.font = '600 29px "Cormorant Garamond", Georgia, serif';
  ctx.fillText(artwork.title, 30, 86, 452);

  ctx.fillStyle = '#474039';
  ctx.font = '400 21px "DM Sans", sans-serif';
  ctx.fillText(`${artwork.artist}, ${artwork.year}`, 30, 124, 452);

  ctx.fillStyle = '#746c62';
  ctx.font = '400 17px "DM Sans", sans-serif';
  ctx.fillText(artwork.dimensions, 30, 152, 452);

  return canvas;
}

export function createPlasterTextures(): {
  albedo: HTMLCanvasElement;
  bump: HTMLCanvasElement;
} {
  const size = 512;
  const albedo = document.createElement('canvas');
  albedo.width = size;
  albedo.height = size;
  const aCtx = albedo.getContext('2d');

  const bump = document.createElement('canvas');
  bump.width = size;
  bump.height = size;
  const bCtx = bump.getContext('2d');

  const rng = createRng(4041);

  if (aCtx && bCtx) {
    aCtx.fillStyle = '#f6f3ed';
    aCtx.fillRect(0, 0, size, size);

    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, size, size);

    // Subtle, feathered mineral lime-plaster trowel variation (zero hard circles)
    for (let i = 0; i < 140; i++) {
      const x = rng() * size;
      const y = rng() * size;
      const r = 42 + rng() * 96;
      const light = rng() > 0.5;
      const grad = aCtx.createRadialGradient(x, y, 0, x, y, r);
      grad.addColorStop(
        0,
        light ? 'rgba(255, 254, 250, 0.045)' : 'rgba(226, 220, 210, 0.042)',
      );
      grad.addColorStop(1, 'rgba(246, 243, 237, 0)');
      aCtx.fillStyle = grad;
      aCtx.fillRect(x - r, y - r, r * 2, r * 2);

      const bGrad = bCtx.createRadialGradient(x, y, 0, x, y, r * 0.85);
      bGrad.addColorStop(
        0,
        light ? 'rgba(146, 146, 146, 0.09)' : 'rgba(112, 112, 112, 0.09)',
      );
      bGrad.addColorStop(1, 'rgba(128, 128, 128, 0)');
      bCtx.fillStyle = bGrad;
      bCtx.fillRect(x - r, y - r, r * 2, r * 2);
    }

    // Fine architectural plaster micro-grain
    for (let i = 0; i < 2800; i++) {
      const x = rng() * size;
      const y = rng() * size;
      const v = rng() > 0.5 ? 142 : 116;
      bCtx.fillStyle = `rgba(${v},${v},${v},0.22)`;
      bCtx.fillRect(x, y, 2, 2);
    }
  }

  return { albedo, bump };
}

export function createLightOakFloorTextures(): {
  albedo: HTMLCanvasElement;
  roughness: HTMLCanvasElement;
  bump: HTMLCanvasElement;
} {
  const size = 1024;
  const albedo = document.createElement('canvas');
  albedo.width = size;
  albedo.height = size;
  const aCtx = albedo.getContext('2d');

  const roughness = document.createElement('canvas');
  roughness.width = size;
  roughness.height = size;
  const rCtx = roughness.getContext('2d');

  const bump = document.createElement('canvas');
  bump.width = size;
  bump.height = size;
  const bCtx = bump.getContext('2d');

  const rng = createRng(8821);

  if (aCtx && rCtx && bCtx) {
    aCtx.fillStyle = '#d8c7ae';
    aCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#585858';
    rCtx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#828282';
    bCtx.fillRect(0, 0, size, size);

    const cols = 8;
    const plankW = size / cols;
    const tones = ['#dfd0b8', '#d7c5aa', '#d1bd9f', '#dccab1', '#cdb899'];

    for (let c = 0; c < cols; c++) {
      const x = c * plankW;
      const rowOffset = (c * 317) % 512;
      const plankL = 512;

      for (let row = -1; row <= 2; row++) {
        const y = row * plankL + rowOffset;
        const tone = tones[Math.floor(rng() * tones.length)];
        aCtx.fillStyle = tone;
        aCtx.fillRect(x, y, plankW, plankL);

        const rVal = 72 + Math.floor(rng() * 34);
        rCtx.fillStyle = `rgb(${rVal},${rVal},${rVal})`;
        rCtx.fillRect(x, y, plankW, plankL);

        for (let g = 0; g < 38; g++) {
          const gx = x + 3 + rng() * (plankW - 6);
          aCtx.strokeStyle = rng() > 0.5 ? 'rgba(150, 124, 92, 0.14)' : 'rgba(248, 240, 226, 0.13)';
          aCtx.lineWidth = 1 + rng() * 1.8;
          aCtx.beginPath();
          aCtx.moveTo(gx, y);
          aCtx.bezierCurveTo(
            gx + (rng() - 0.5) * 6,
            y + plankL * 0.33,
            gx + (rng() - 0.5) * 6,
            y + plankL * 0.66,
            gx + (rng() - 0.5) * 3,
            y + plankL,
          );
          aCtx.stroke();

          bCtx.strokeStyle = 'rgba(110, 110, 110, 0.2)';
          bCtx.lineWidth = 1;
          bCtx.beginPath();
          bCtx.moveTo(gx, y);
          bCtx.lineTo(gx, y + plankL);
          bCtx.stroke();
        }

        aCtx.fillStyle = 'rgba(116, 98, 78, 0.34)';
        aCtx.fillRect(x, y, plankW, 2);
        bCtx.fillStyle = '#383838';
        bCtx.fillRect(x, y, plankW, 3);
        rCtx.fillStyle = '#c8c8c8';
        rCtx.fillRect(x, y, plankW, 3);
      }

      aCtx.fillStyle = 'rgba(122, 104, 84, 0.32)';
      aCtx.fillRect(x, 0, 2, size);
      bCtx.fillStyle = '#3c3c3c';
      bCtx.fillRect(x, 0, 2, size);
      rCtx.fillStyle = '#c8c8c8';
      rCtx.fillRect(x, 0, 2, size);
    }
  }

  return { albedo, roughness, bump };
}

export function createSpotlightHaloCanvas(): HTMLCanvasElement {
  const w = 512;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  ctx.clearRect(0, 0, w, h);

  // Soft museum gallery wash strictly feathered to zero well inside canvas edges
  const cone = ctx.createRadialGradient(
    w * 0.5,
    h * 0.46,
    w * 0.02,
    w * 0.5,
    h * 0.48,
    w * 0.46,
  );
  cone.addColorStop(0, 'rgba(255, 245, 224, 0.38)');
  cone.addColorStop(0.38, 'rgba(255, 242, 214, 0.18)');
  cone.addColorStop(0.72, 'rgba(255, 239, 208, 0.04)');
  cone.addColorStop(0.92, 'rgba(255, 238, 206, 0)');
  cone.addColorStop(1, 'rgba(255, 238, 206, 0)');
  ctx.fillStyle = cone;
  ctx.fillRect(0, 0, w, h);

  return canvas;
}

/**
 * Generates a high-resolution (512x512) warm amber-gold Gaussian backlit halo
 * texture meant to sit behind a 3D frame on a 1.35x oversized backing plane.
 * Radiates `rgba(255, 206, 132, 0.95)` behind the frame perimeter and decays
 * via a smooth Gaussian curve to exact 0 alpha well before all four edges
 * so zero rectangular borders ever appear.
 */
export function createBacklitGlowCanvas(): HTMLCanvasElement {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const img = ctx.createImageData(size, size);
  const data = img.data;
  const invHalf = 2 / (size - 1);
  // Frame covers ~1/1.35 (0.74) of the oversized backing plane;
  // keep full warm amber radiance right up to the frame silhouette, then Gaussian falloff
  const innerHalfExtent = 0.66;
  const sigma = 0.165;

  for (let y = 0; y < size; y++) {
    const ny = Math.abs(y * invHalf - 1);
    const dy = Math.max(0, ny - innerHalfExtent);
    for (let x = 0; x < size; x++) {
      const nx = Math.abs(x * invHalf - 1);
      const dx = Math.max(0, nx - innerHalfExtent);
      const dist = Math.hypot(dx, dy);

      // Pure Gaussian falloff from frame edges outward
      const gaussian = Math.exp(-((dist / sigma) * (dist / sigma)));

      // Smooth cubic border window guaranteeing exact zero alpha before texture edges
      const edgeCoord = Math.max(nx, ny);
      let borderFade = 1;
      if (edgeCoord >= 0.985) {
        borderFade = 0;
      } else if (edgeCoord > 0.86) {
        const u = (0.985 - edgeCoord) / (0.985 - 0.86);
        borderFade = u * u * (3 - 2 * u);
      }

      // Rich golden-yellow tungsten stop ramp:
      // rgba(255, 195, 85, 0.95) -> rgba(255, 175, 55, 0.45) -> rgba(255, 165, 40, 0)
      const falloffPos = 1 - gaussian;
      let gCol: number;
      let bCol: number;
      if (falloffPos <= 0.52) {
        const s = falloffPos / 0.52;
        gCol = 195 + (175 - 195) * s;
        bCol = 85 + (55 - 85) * s;
      } else {
        const s = (falloffPos - 0.52) / 0.48;
        gCol = 175 + (165 - 175) * s;
        bCol = 55 + (40 - 55) * s;
      }

      const alpha = Math.max(0, Math.min(1, 0.95 * gaussian * borderFade));
      const idx = (y * size + x) * 4;
      data[idx] = 255;
      data[idx + 1] = Math.round(gCol);
      data[idx + 2] = Math.round(bCol);
      data[idx + 3] = Math.round(alpha * 255);
    }
  }

  ctx.putImageData(img, 0, 0);
  return canvas;
}

export function createFrameShadowCanvas(): HTMLCanvasElement {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  ctx.clearRect(0, 0, size, size);
  ctx.save();
  ctx.shadowColor = 'rgba(24, 20, 16, 0.42)';
  ctx.shadowBlur = 28;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 10;
  ctx.fillStyle = 'rgba(24, 20, 16, 0.36)';
  ctx.fillRect(36, 30, size - 72, size - 72);
  ctx.restore();

  return canvas;
}

export function createDustMoteCanvas(): HTMLCanvasElement {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 30);
  g.addColorStop(0, 'rgba(255, 248, 232, 0.95)');
  g.addColorStop(0.4, 'rgba(255, 244, 220, 0.45)');
  g.addColorStop(1, 'rgba(255, 244, 220, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  return canvas;
}

/**
 * Generates a smooth vertical alpha-feathered gradient for recessed warm
 * ceiling-cove grazing light (`fromTop = true`) or subtle baseboard wash (`fromTop = false`).
 */
export function createArchitecturalWashCanvas(fromTop: boolean): HTMLCanvasElement {
  const w = 64;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  ctx.clearRect(0, 0, w, h);
  const grad = fromTop
    ? ctx.createLinearGradient(0, 0, 0, h)
    : ctx.createLinearGradient(0, h, 0, 0);

  grad.addColorStop(0, 'rgba(255, 224, 178, 0.42)');
  grad.addColorStop(0.24, 'rgba(255, 218, 166, 0.22)');
  grad.addColorStop(0.62, 'rgba(255, 212, 158, 0.06)');
  grad.addColorStop(1, 'rgba(255, 212, 158, 0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
  return canvas;
}

