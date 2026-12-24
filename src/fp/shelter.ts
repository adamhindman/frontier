// What of a model stands under something else of it, so that snow lies on a
// house's roof but not on its floor, nor on a hearth. Seen from straight above
// on a fine grid: whatever is well below the topmost there is sheltered.

import * as THREE from 'three';
import { SEASON, type Model } from './modelBuilder';

const CELL = 0.25;  // metres
const CLEAR = 0.4;  // metres below what's over it that something is sheltered, so that one layer of a roof doesn't shelter the next
const MELTED = 0.9; // metres round a fire or a lamp

export interface Roof {
  reach: number;                     // metres from the model's origin beyond which there's nothing of it
  top(x: number, z: number): number; // how high the topmost thing over (x, z) is, in the model's own frame, or -Infinity
}

// Marks what's sheltered in a model, as an attribute `sheltered` for its
// material (environment.ts), and gives what's over it all. Trees (modelBuilder.ts
// `season`) neither shelter anything nor are sheltered.
export function shelter({ geometry, lights }: Pick<Model, 'geometry' | 'lights'>): Roof {
  const p = geometry.getAttribute('position').array, seasons = geometry.getAttribute('season')?.array, n = p.length / 3;
  const isTree = (i: number) => seasons !== undefined && seasons[i] > 0 && seasons[i] !== SEASON.swept;
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (let i = 0; i < n; i++) {
    if (isTree(i)) continue;
    const x = p[i * 3], z = p[i * 3 + 2];
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (z < z0) z0 = z;
    if (z > z1) z1 = z;
  }
  const sheltered = new Float32Array(n);
  geometry.setAttribute('sheltered', new THREE.BufferAttribute(sheltered, 1));
  if (x0 > x1) return { reach: 0, top: () => -Infinity };
  const nx = Math.ceil((x1 - x0) / CELL) + 1, nz = Math.ceil((z1 - z0) / CELL) + 1, tops = new Float32Array(nx * nz).fill(-Infinity);
  const top = (x: number, z: number) => {
    const i = Math.floor((x - x0) / CELL), j = Math.floor((z - z0) / CELL);
    return i < 0 || j < 0 || i >= nx || j >= nz ? -Infinity : tops[j * nx + i];
  };
  for (let t = 0; t < n; t += 3) {
    if (isTree(t)) continue;
    const a = t * 3, ax = p[a] - x0, ay = p[a + 1], az = p[a + 2] - z0, bx = p[a + 3] - x0, by = p[a + 4], bz = p[a + 5] - z0, cx = p[a + 6] - x0, cy = p[a + 7], cz = p[a + 8] - z0;
    const area = (bx - ax) * (cz - az) - (cx - ax) * (bz - az);
    if (Math.abs(area) < 1e-5) continue; // upright
    // The squares whose middles it covers.
    const i0 = Math.max(0, Math.ceil(Math.min(ax, bx, cx) / CELL - 0.5)), i1 = Math.min(nx - 1, Math.floor(Math.max(ax, bx, cx) / CELL - 0.5));
    const j0 = Math.max(0, Math.ceil(Math.min(az, bz, cz) / CELL - 0.5)), j1 = Math.min(nz - 1, Math.floor(Math.max(az, bz, cz) / CELL - 0.5));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = (i + 0.5) * CELL, z = (j + 0.5) * CELL;
      const v = ((x - ax) * (cz - az) - (cx - ax) * (z - az)) / area, w = ((bx - ax) * (z - az) - (x - ax) * (bz - az)) / area;
      if (v < 0 || w < 0 || v + w > 1) continue;
      const y = ay + (by - ay) * v + (cy - ay) * w, k = j * nx + i;
      if (y > tops[k]) tops[k] = y;
    }
  }
  // Each face goes by its middle.
  for (let t = 0; t < n; t += 3) {
    if (isTree(t)) continue;
    const a = t * 3, x = (p[a] + p[a + 3] + p[a + 6]) / 3, y = (p[a + 1] + p[a + 4] + p[a + 7]) / 3, z = (p[a + 2] + p[a + 5] + p[a + 8]) / 3;
    if (top(x, z) > y + CLEAR || lights.some(({ at }) => Math.hypot(at[0] - x, at[1] - y, at[2] - z) < MELTED)) sheltered[t] = sheltered[t + 1] = sheltered[t + 2] = 1;
  }
  return { reach: Math.hypot(Math.max(-x0, x1), Math.max(-z0, z1)), top };
}

// For a model in the desert, where no snow lies: nothing of it takes any, and its trees keep their leaves.
export function neverSnowed(geometry: THREE.BufferGeometry) {
  const p = geometry.getAttribute('position').array, season = geometry.getAttribute('season')?.array;
  geometry.setAttribute('sheltered', new THREE.BufferAttribute(new Float32Array(p.length / 3).fill(1), 1));
  if (season) for (let i = 0; i < season.length; i++) {
    if (season[i] === SEASON.leafy) season[i] = SEASON.always;
    else if (season[i] === SEASON.bare) p[i * 3] = p[i * 3 + 1] = p[i * 3 + 2] = 0; // never shown
  }
}
