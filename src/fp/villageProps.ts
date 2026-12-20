// What's found in a village of any nation: somewhere to barter, and where the
// hunter works. Each is drawn at (x, z), facing +z.

import { beam, jar } from './homeShapes';
import type { Builder, Point } from './modelBuilder';

const WOOD = '#6f563c', CART = '#75583d', ROPE = '#d8cba6', HAY = ['#c2aa5e', '#b39a50', '#cdb86e'];

// The trader's blanket, with what there is to barter for. The trader sits behind it.
export function blanket(b: Builder, x: number, z: number, [edge, band]: [string, string]) {
  for (const [w, d, hex, y] of [[2.6, 1.8, edge, 0.04], [2.2, 1.4, band, 0.055], [2.0, 1.2, edge, 0.07]] as const) b.box(x, y, z, w, 0.02, d, hex, false);
  for (const [dx, dz, s] of [[-0.8, -0.35, 0.42], [-0.5, -0.4, 0.36]]) jar(b, x + dx, 0.08, z + dz, s, '#c98a5c');
  for (let i = 0; i < 4; i++) b.posed([x + 0.75, 0.13 + (i > 2 ? 0.1 : 0), z - 0.35 + (i % 3) * 0.14], [0, 0, Math.PI / 2], () => b.drum(0, -0.12, 0, 0.05, 0.05, 0.24, '#e0d5b8', 7)); // cartridges
  b.rock(x - 0.1, 0.16, z - 0.3, 0.2, 0.08, 0.14, '#8f4a3c', 0.15, 1).rock(x + 0.22, 0.15, z - 0.28, 0.16, 0.07, 0.12, '#9c5544', 0.15, 1); // meat
  for (const dx of [-0.75, -0.5]) b.limb([[x + dx, 0.08, z + 0.3], [x + dx, 0.36, z + 0.3]], [0.07, 0.08], '#5f4129', 7).rock(x + dx, 0.12, z + 0.38, 0.06, 0.05, 0.12, '#5f4129', 0, 0); // boots
  b.limb([[x, 0.08, z + 0.3], [x, 0.2, z + 0.3], [x, 0.26, z + 0.3]], [0.15, 0.14, 0.05], '#7d6047', 10); // a fur hat
  b.box(x + 0.55, 0.08, z + 0.3, 0.55, 0.12, 0.42, '#8a6a4a', false).box(x + 0.55, 0.2, z + 0.3, 0.5, 0.06, 0.4, '#a08562', false); // a folded coat
}

// A pen of woven withies, with a post at each corner given.
export function pen(b: Builder, corners: [number, number][]) {
  corners.forEach(([x0, z0], i) => {
    const [x1, z1] = corners[(i + 1) % corners.length], long = Math.hypot(x1 - x0, z1 - z0), n = Math.round(long / 0.7);
    for (let k = 0; k < n; k++) b.limb([[x0 + (x1 - x0) * k / n, 0, z0 + (z1 - z0) * k / n], [x0 + (x1 - x0) * k / n, 1.15, z0 + (z1 - z0) * k / n]], [0.045, 0.035], WOOD, 5);
    for (let r = 0; r < 6; r++) beam(b, [x0, 0.15 + r * 0.16, z0], [x1, 0.15 + r * 0.16 + b.random(-0.03, 0.03), z1], 0.025, r % 2 ? '#8a7350' : '#7a6444', 4);
    b.solid.push({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: long, d: 0.2, rot: Math.atan2(-(z1 - z0), x1 - x0), y0: -1, y1: 1.1 });
  });
}

// Rows of vines on poles, the first pole at (x, z), running along z.
export function vines(b: Builder, x0: number, z0: number, rows: number, poles: number) {
  for (let r = 0; r < rows; r++) for (let i = 0; i < poles; i++) {
    const x = x0 + r * 2.1, z = z0 + i * 1.9;
    b.limb([[x, 0, z], [x, 1.5, z]], [0.04, 0.03], WOOD, 5);
    for (let k = 0; k < 3; k++) b.blob(x + b.random(-0.2, 0.2), 0.75 + k * 0.3, z + b.random(-0.3, 0.3), b.random(0.25, 0.4), 0.22, ['#5f7a3a', '#6f8a42', '#4f6a34'][k]);
    if (i % 2) b.blob(x + 0.25, 0.75, z, 0.07, 0.13, '#5a2f52');
    if (i < poles - 1) beam(b, [x, 1.3, z], [x, 1.3, z + 1.9], 0.012, '#8a7350', 3);
  }
}

// A rope along x to tie horses to, with hay strewn under it. They stand on its -z side.
export function hitchingLine(b: Builder, x0: number, x1: number, z: number) {
  const n = Math.round((x1 - x0) / 3.2);
  for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n; b.limb([[x, -0.4, z], [x, 1.4, z]], [0.085, 0.065], CART, 6); b.wall(x, z, 0.2, 0.2, 1.4); }
  beam(b, [x0, 1.2, z], [x1, 1.2, z], 0.03, ROPE, 5);
  for (let x = x0 + 0.8; x < x1 - 0.4; x += 0.47) b.rock(x, 0.1, z + 0.35 + b.random(-0.2, 0.2), 0.42, b.random(0.14, 0.26), 0.35, HAY[Math.floor(b.random(0, 3))], 0.3, 0);
}

// Dyed felts hung out to dry, the first at x0 and the rest towards -x, two between each pair of posts.
export function feltLine(b: Builder, x0: number, z: number, hexes: string[]) {
  const spans = Math.ceil(hexes.length / 2);
  for (let i = 0; i <= spans; i++) b.limb([[x0 - i * 3.8, -0.4, z], [x0 - i * 3.8, 2.5, z]], [0.07, 0.05], CART, 6);
  for (let i = 0; i < spans; i++) b.limb(Array.from({ length: 5 }, (_, k): Point => [x0 - i * 3.8 - k * 0.95, 2.4 - Math.sin(k / 4 * Math.PI) * 0.1, z]), Array(5).fill(0.018), ROPE, 4);
  hexes.forEach((hex, i) => {
    const x = x0 - 0.95 - i * 1.9, low = 0.55 + b.random(0, 0.45);
    b.loft(Array.from({ length: 6 }, (_, v) => Array.from({ length: 6 }, (_, k): Point => [x + (k / 5 - 0.5) * 1.5, 2.33 - (2.33 - low) * v / 5, z + Math.sin(k * 1.4 + i) * 0.07 * v / 5 + Math.sin(v * 0.9 + i) * 0.05])), hex, 0.05);
    b.wall(x, z, 1.4, 0.15, 2.3);
  });
}

// Pelts stretched to dry and rabbits hung up, with a table before them to work at.
export function peltRack(b: Builder, x: number, z: number) {
  for (const dx of [-1.3, 0, 1.3]) b.limb([[x + dx, 0, z], [x + dx, 2.0, z]], [0.055, 0.045], WOOD, 6);
  beam(b, [x - 1.5, 1.95, z], [x + 1.5, 1.95, z], 0.045, WOOD);
  for (const [dx, hex] of [[-0.95, '#8a6a4a'], [-0.35, '#a08562']] as const) b.loft([[0.2, 1.85], [0.24, 1.55], [0.17, 1.2], [0.25, 0.85], [0.08, 0.65]].map(([w, y]): Point[] => [[x + dx - w, y, z + 0.04], [x + dx, y, z + 0.08], [x + dx + w, y, z + 0.04]]), hex, 0.12);
  for (const dx of [0.4, 0.75, 1.05]) b.limb([[x + dx, 1.9, z + 0.05], [x + dx, 1.6, z + 0.07], [x + dx, 1.38, z + 0.06]], [0.02, 0.07, 0.05], '#9a8468', 6);
  b.box(x + 0.2, 0.62, z + 1.55, 1.5, 0.1, 0.65, WOOD).box(x - 0.4, 0, z + 1.55, 0.14, 0.62, 0.5, WOOD, false).box(x + 0.8, 0, z + 1.55, 0.14, 0.62, 0.5, WOOD, false);
  b.rock(x + 0.1, 0.8, z + 1.55, 0.3, 0.1, 0.18, '#8f4a3c', 0.15, 1);
}
