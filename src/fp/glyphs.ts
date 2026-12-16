// Carved inscriptions in a script nobody can read: rows of made-up glyphs in
// a sunk frame, cut into whatever stone they're laid over (the canvas is
// clear but for the grooves). Each text gives
// its own glyphs, the same every time. No canvas (as in tests), no texture.

import * as THREE from 'three';
import { randomFrom } from './landmarks';

const W = 256, H = 176;

// One glyph: a few strokes between points of a small grid, sometimes a ring
// or a dot, in a cell `size` across.
function glyph(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, rand: () => number) {
  const at = () => [x + Math.floor(rand() * 4) / 3 * size, y + Math.floor(rand() * 4) / 3 * size] as const;
  const strokes = 2 + Math.floor(rand() * 3);
  for (let i = 0; i < strokes; i++) {
    const [ax, ay] = at(), [bx, by] = at();
    ctx.moveTo(ax, ay);
    if (rand() < 0.3) ctx.quadraticCurveTo(x + size / 2, y + size / 2, bx, by);
    else ctx.lineTo(bx, by);
  }
  if (rand() < 0.35) { const [cx, cy] = at(); ctx.moveTo(cx + size * 0.18, cy); ctx.arc(cx, cy, size * 0.18, 0, Math.PI * 2); }
  if (rand() < 0.3) { const [cx, cy] = at(); ctx.moveTo(cx + 2, cy); ctx.arc(cx, cy, 2.5, 0, Math.PI * 2); }
}

export function glyphTexture(text: string): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = Object.assign(document.createElement('canvas'), { width: W, height: H });
  const ctx = canvas.getContext('2d')!, rand = randomFrom(text);
  const cut = (draw: () => void) => {
    // A groove: the lit lower edge, then the shadowed cut itself, worn
    // unevenly by the weather.
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.save(); ctx.translate(2, 2); ctx.strokeStyle = 'rgba(240,232,210,0.45)'; ctx.lineWidth = 5; draw(); ctx.stroke(); ctx.restore();
    ctx.strokeStyle = `rgba(62,57,47,${0.5 + rand() * 0.15})`; ctx.lineWidth = 5; draw(); ctx.stroke();
  };
  cut(() => { ctx.beginPath(); ctx.rect(10, 10, W - 20, H - 20); });
  // Rows of glyphs, some rows short, as if the text ran on.
  const size = 30, rows = 3, gap = 14;
  for (let r = 0; r < rows; r++) {
    const count = r === rows - 1 ? 3 + Math.floor(rand() * 3) : 5;
    for (let c = 0; c < count; c++) {
      const x = 26 + c * (size + gap - 2), y = 24 + r * (size + gap + 2);
      const seed = rand();
      cut(() => { ctx.beginPath(); glyph(ctx, x, y, size, randomFrom(`${text}:${r}:${c}:${seed}`)); });
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}
