import {
  EDITORIAL_FOREWORD,
  MAGAZINE_CONFIG,
  MagazineBookData,
  MagazinePageData,
} from '../data/magazineBooks';

export const PAGE_CANVAS_WIDTH = 1024;
export const PAGE_CANVAS_HEIGHT = 1400;

/**
 * Deterministic hash for subtle paper fibers so every page has organic tactile warmth.
 */
function seededNoise(n: number): number {
  const x = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

/**
 * Word-wraps a paragraph for HTML5 Canvas 2D typography, supporting an optional
 * indented top-left region for editorial drop caps.
 */
function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  indentWidth = 0,
  indentLines = 0,
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const lineLimit = lines.length < indentLines ? maxWidth - indentWidth : maxWidth;
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= lineLimit || !current) {
      current = candidate;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

const pageCanvasCache = new Map<string, HTMLCanvasElement>();

/**
 * Renders a crisp 1024×1400 editorial magazine page onto an HTML5 Canvas.
 * Left pages (`side === 'left'`) receive warm spine gutter shading on the right
 * edge; right pages (`side === 'right'`) receive spine shading on the left edge.
 */
export function renderMagazinePageCanvas(
  bookId: string,
  page: MagazinePageData,
  side: 'left' | 'right',
): HTMLCanvasElement {
  const cacheKey = `${bookId}:${page.pageNumber}:${side}`;
  const cached = pageCanvasCache.get(cacheKey);
  if (cached) return cached;

  const w = PAGE_CANVAS_WIDTH;
  const h = PAGE_CANVAS_HEIGHT;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  // 1. Warm cream archival uncoated book paper base
  ctx.fillStyle = '#f4efe6';
  ctx.fillRect(0, 0, w, h);

  // Subtle organic paper grain specks
  for (let i = 0; i < 360; i++) {
    const px = seededNoise(i * 3 + page.pageNumber * 17) * w;
    const py = seededNoise(i * 5 + page.pageNumber * 31) * h;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(110, 96, 78, 0.045)' : 'rgba(255, 255, 255, 0.1)';
    ctx.fillRect(px, py, 2.2, 2.2);
  }

  // Asymmetric book margins (slightly wider inner binding gutter + outer thumb margin)
  const marginLeft = side === 'right' ? 122 : 94;
  const marginRight = side === 'left' ? 122 : 94;
  const contentW = w - marginLeft - marginRight;

  // 2. Crisp running magazine header & hairline divider
  ctx.fillStyle = '#474038';
  ctx.font = '600 22px "DM Sans", system-ui, sans-serif';
  ctx.textBaseline = 'alphabetic';
  if (side === 'left') {
    ctx.textAlign = 'left';
    ctx.fillText(page.runningHeader.toUpperCase(), marginLeft, 92);
  } else {
    ctx.textAlign = 'right';
    ctx.fillText(
      `${page.runningHeader.toUpperCase()} · ${MAGAZINE_CONFIG.academicYear}`,
      w - marginRight,
      92,
    );
  }

  ctx.strokeStyle = '#bcb2a2';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(marginLeft, 114);
  ctx.lineTo(w - marginRight, 114);
  ctx.stroke();

  ctx.textAlign = 'left';
  let cursorY = 186;

  // 3. Optional opening title, subtitle, and student author byline
  if (page.title) {
    ctx.fillStyle = '#0d0d0d';
    ctx.font = '700 64px "Cormorant Garamond", Georgia, serif';
    const titleLines = wrapTextLines(ctx, page.title, contentW);
    for (const line of titleLines) {
      ctx.fillText(line, marginLeft, cursorY);
      cursorY += 72;
    }

    if (page.subtitle) {
      cursorY += 4;
      ctx.fillStyle = '#2d2823';
      ctx.font = 'italic 500 31px Georgia, serif';
      const subLines = wrapTextLines(ctx, page.subtitle, contentW);
      for (const line of subLines) {
        ctx.fillText(line, marginLeft, cursorY);
        cursorY += 41;
      }
    }

    if (page.author) {
      cursorY += 16;
      ctx.fillStyle = '#3e3831';
      ctx.font = '600 24px "DM Sans", system-ui, sans-serif';
      ctx.fillText(page.author, marginLeft, cursorY);
      cursorY += 28;
    }

    // Crisp editorial rule separating header from prose
    ctx.strokeStyle = '#998f7f';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(marginLeft, cursorY);
    ctx.lineTo(marginLeft + 118, cursorY);
    ctx.stroke();
    cursorY += 54;
  }

  // 4. Optional pull quote (if placed on continuation page)
  const renderPullQuote = (quote: string) => {
    cursorY += 8;
    ctx.strokeStyle = '#bab09f';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(marginLeft, cursorY - 26);
    ctx.lineTo(w - marginRight, cursorY - 26);
    ctx.stroke();

    ctx.fillStyle = '#0d0d0d';
    ctx.font = 'italic 600 36px Georgia, serif';
    const qLines = wrapTextLines(ctx, quote, contentW - 24);
    for (const line of qLines) {
      ctx.fillText(line, marginLeft + 12, cursorY + 12);
      cursorY += 48;
    }

    ctx.strokeStyle = '#bab09f';
    ctx.beginPath();
    ctx.moveTo(marginLeft, cursorY + 8);
    ctx.lineTo(w - marginRight, cursorY + 8);
    ctx.stroke();
    cursorY += 52;
  };

  // 5. Editorial body paragraphs in crisp high-contrast dark ink (#181818)
  const bodyFont = '400 30px Georgia, "Times New Roman", serif';
  const bodyLineHeight = 46;
  const maxBodyY = h - 126;

  const drawBodyLine = (line: string, x: number, y: number) => {
    ctx.strokeStyle = 'rgba(24, 24, 24, 0.45)';
    ctx.lineWidth = 0.65;
    ctx.strokeText(line, x, y);
    ctx.fillText(line, x, y);
  };

  page.paragraphs.forEach((paragraph, pIdx) => {
    if (cursorY > maxBodyY) return;

    // Place pull quote harmoniously after the first paragraph on continuation pages
    if (page.pullQuote && pIdx === 1) {
      renderPullQuote(page.pullQuote);
    }

    ctx.font = bodyFont;
    ctx.fillStyle = '#181818';

    if (pIdx === 0 && page.dropCap && paragraph.length > 1) {
      const firstChar = paragraph[0];
      const rest = paragraph.slice(1);

      ctx.save();
      ctx.fillStyle = '#0d0d0d';
      ctx.font = '700 126px "Cormorant Garamond", Georgia, serif';
      const capWidth = Math.ceil(ctx.measureText(firstChar).width) + 20;
      ctx.fillText(firstChar, marginLeft, cursorY + 76);
      ctx.restore();

      ctx.font = bodyFont;
      ctx.fillStyle = '#181818';
      const lines = wrapTextLines(ctx, rest, contentW, capWidth, 3);
      lines.forEach((line, lIdx) => {
        if (cursorY > maxBodyY) return;
        const xOffset = lIdx < 3 ? marginLeft + capWidth : marginLeft;
        drawBodyLine(line, xOffset, cursorY);
        cursorY += bodyLineHeight;
      });
    } else {
      const lines = wrapTextLines(ctx, paragraph, contentW);
      for (const line of lines) {
        if (cursorY > maxBodyY) break;
        drawBodyLine(line, marginLeft, cursorY);
        cursorY += bodyLineHeight;
      }
    }

    cursorY += 24;
  });

  if (page.pullQuote && page.paragraphs.length <= 1 && cursorY < maxBodyY - 120) {
    renderPullQuote(page.pullQuote);
  }

  // 6. Subtle bottom folio page number
  ctx.fillStyle = '#474038';
  ctx.font = '600 23px "DM Sans", system-ui, sans-serif';
  ctx.textAlign = side === 'left' ? 'left' : 'right';
  const folio = String(page.pageNumber).padStart(2, '0');
  ctx.fillText(folio, side === 'left' ? marginLeft : w - marginRight, h - 66);

  // 7. Soft inner spine binding crease shadow (makes open spread look genuinely 3D)
  const spineGrad =
    side === 'left'
      ? ctx.createLinearGradient(w - 125, 0, w, 0)
      : ctx.createLinearGradient(0, 0, 125, 0);

  if (side === 'left') {
    spineGrad.addColorStop(0, 'rgba(34, 28, 22, 0)');
    spineGrad.addColorStop(0.62, 'rgba(34, 28, 22, 0.08)');
    spineGrad.addColorStop(0.9, 'rgba(24, 18, 13, 0.22)');
    spineGrad.addColorStop(1, 'rgba(18, 14, 10, 0.38)');
    ctx.fillStyle = spineGrad;
    ctx.fillRect(w - 125, 0, 125, h);
  } else {
    spineGrad.addColorStop(0, 'rgba(18, 14, 10, 0.38)');
    spineGrad.addColorStop(0.1, 'rgba(24, 18, 13, 0.22)');
    spineGrad.addColorStop(0.38, 'rgba(34, 28, 22, 0.08)');
    spineGrad.addColorStop(1, 'rgba(34, 28, 22, 0)');
    ctx.fillStyle = spineGrad;
    ctx.fillRect(0, 0, 125, h);
  }

  // Delicate outer paper edge bevel
  ctx.strokeStyle = 'rgba(155, 142, 122, 0.42)';
  ctx.lineWidth = 3;
  ctx.strokeRect(1.5, 1.5, w - 3, h - 3);

  pageCanvasCache.set(cacheKey, canvas);
  return canvas;
}

/**
 * Renders the crisp minimalist front plaque mounted on each reading pedestal.
 */
export function renderPedestalPlaqueCanvas(book: MagazineBookData): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 192;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  ctx.fillStyle = '#ece6db';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = '#c4baa9';
  ctx.lineWidth = 4;
  ctx.strokeRect(6, 6, canvas.width - 12, canvas.height - 12);

  ctx.fillStyle = '#1c1814';
  ctx.font = '500 28px "DM Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(book.plaqueLabel, canvas.width / 2, 82);

  ctx.strokeStyle = '#c9bfb0';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(canvas.width / 2 - 70, 104);
  ctx.lineTo(canvas.width / 2 + 70, 104);
  ctx.stroke();

  ctx.fillStyle = '#5c534a';
  ctx.font = 'italic 400 28px "Cormorant Garamond", Georgia, serif';
  ctx.fillText(book.plaqueSubtitle, canvas.width / 2, 146);

  return canvas;
}

/**
 * Renders the framed Editorial Foreword gallery panel hung in Section IV (Editorial).
 */
export function renderEditorialPanelCanvas(): HTMLCanvasElement {
  const w = 1024;
  const h = 1280;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  ctx.fillStyle = '#f6f2e9';
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = '#d7cfc1';
  ctx.lineWidth = 3;
  ctx.strokeRect(48, 48, w - 96, h - 96);

  const marginX = 112;
  const contentW = w - marginX * 2;

  ctx.fillStyle = '#7c7368';
  ctx.font = '500 22px "DM Sans", system-ui, sans-serif';
  ctx.fillText(EDITORIAL_FOREWORD.kicker, marginX, 152);

  ctx.fillStyle = '#181512';
  ctx.font = '600 68px "Cormorant Garamond", Georgia, serif';
  let y = 246;
  for (const line of wrapTextLines(ctx, EDITORIAL_FOREWORD.title, contentW)) {
    ctx.fillText(line, marginX, y);
    y += 78;
  }

  ctx.fillStyle = '#5e554c';
  ctx.font = 'italic 400 32px "Cormorant Garamond", Georgia, serif';
  ctx.fillText(EDITORIAL_FOREWORD.author, marginX, y + 18);

  ctx.strokeStyle = '#c8bfb0';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(marginX, y + 54);
  ctx.lineTo(marginX + 120, y + 54);
  ctx.stroke();

  y += 126;
  ctx.fillStyle = '#25211d';
  ctx.font = '400 35px "Cormorant Garamond", Georgia, serif';
  for (const para of EDITORIAL_FOREWORD.paragraphs) {
    for (const line of wrapTextLines(ctx, para, contentW)) {
      ctx.fillText(line, marginX, y);
      y += 54;
    }
    y += 34;
  }

  ctx.fillStyle = '#8b8277';
  ctx.font = '500 20px "DM Sans", system-ui, sans-serif';
  ctx.fillText(
    `${MAGAZINE_CONFIG.title} — ${MAGAZINE_CONFIG.edition} · ${MAGAZINE_CONFIG.academicYear}`,
    marginX,
    h - 102,
  );

  return canvas;
}
