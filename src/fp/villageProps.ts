// What's found in a village of any nation: somewhere to barter, and where the
// hunter works. Each is drawn at (x, z), facing +z.

import { beam, jar } from './homeShapes';
import type { Builder, Point } from './modelBuilder';

const WOOD = '#6f563c';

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

// Pelts stretched to dry and rabbits hung up, with a table before them to work at.
export function peltRack(b: Builder, x: number, z: number) {
  for (const dx of [-1.3, 0, 1.3]) b.limb([[x + dx, 0, z], [x + dx, 2.0, z]], [0.055, 0.045], WOOD, 6);
  beam(b, [x - 1.5, 1.95, z], [x + 1.5, 1.95, z], 0.045, WOOD);
  for (const [dx, hex] of [[-0.95, '#8a6a4a'], [-0.35, '#a08562']] as const) b.loft([[0.2, 1.85], [0.24, 1.55], [0.17, 1.2], [0.25, 0.85], [0.08, 0.65]].map(([w, y]): Point[] => [[x + dx - w, y, z + 0.04], [x + dx, y, z + 0.08], [x + dx + w, y, z + 0.04]]), hex, 0.12);
  for (const dx of [0.4, 0.75, 1.05]) b.limb([[x + dx, 1.9, z + 0.05], [x + dx, 1.6, z + 0.07], [x + dx, 1.38, z + 0.06]], [0.02, 0.07, 0.05], '#9a8468', 6);
  b.box(x + 0.2, 0.62, z + 1.55, 1.5, 0.1, 0.65, WOOD).box(x - 0.4, 0, z + 1.55, 0.14, 0.62, 0.5, WOOD, false).box(x + 0.8, 0, z + 1.55, 0.14, 0.62, 0.5, WOOD, false);
  b.rock(x + 0.1, 0.8, z + 1.55, 0.3, 0.1, 0.18, '#8f4a3c', 0.15, 1);
}
