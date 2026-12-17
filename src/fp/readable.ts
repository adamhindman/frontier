// Makes sure carvings can be found: walks all over a site, as a player could,
// and tells which spots can be stood before and read. Metres throughout.

import { Solids, turn, type Block } from './solids';
import type { Spot } from './ruinSites';

type Ground = (x: number, z: number) => number;

const STEP = 0.5;       // the walk's grid
const CELL = 4;         // squares the blocks are sorted into, so few are looked at each step
const PACES = [0.25, 0.5, 0.75, 1], WAYS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const EYE = 1.7;
const NEAR_ENOUGH = 3;  // from your eye to the carving: well within reach of a click

// The blocks by square, each square holding all that come within a metre or so of it.
function sortBlocks(blocks: Block[], x0: number, z0: number, size: number) {
  const across = Math.ceil(size / CELL) + 2, squares: { solids: Solids; blocks: Block[] }[] = [];
  return (x: number, z: number) => {
    const i = Math.floor((x - x0) / CELL) + 1, j = Math.floor((z - z0) / CELL) + 1, key = j * across + i;
    let s = squares[key];
    if (!s) {
      const cx = x0 + (i - 0.5) * CELL, cz = z0 + (j - 0.5) * CELL;
      const here = blocks.filter(b => Math.hypot(b.x - cx, b.z - cz) < CELL + (b.w + b.d) / 2);
      s = { solids: new Solids(), blocks: here };
      s.solids.add('here', cx, cz, here);
      squares[key] = s;
    }
    return s;
  };
}

// Those of the spots that can be read by someone who has walked in from outside.
export function readableSpots(spots: Spot[], blocks: Block[], ground: Ground, cx: number, cz: number): Spot[] {
  const R = Math.ceil(Math.max(0, ...blocks.map(b => Math.hypot(b.x - cx, b.z - cz) + (b.w + b.d) / 2))) + 2;
  const n = Math.round(2 * R / STEP) + 1, X = (i: number) => cx - R + i * STEP, Z = (j: number) => cz - R + j * STEP;
  const at = sortBlocks(blocks, cx - R, cz - R, 2 * R);

  // Everywhere you can get to, climbing steps and dropping off ledges: the
  // heights your feet could be at on each square of the grid.
  const soil = new Float64Array(n * n).fill(NaN);
  // Worked out at every other point each way, which is most of the cost, and
  // halfway between its neighbours for the rest. n is odd, so the edges are worked out.
  const soilAt = (k: number): number => {
    if (!Number.isNaN(soil[k])) return soil[k];
    const i = k % n, j = (k - i) / n;
    return soil[k] = i % 2 ? (soilAt(k - 1) + soilAt(k + 1)) / 2 : j % 2 ? (soilAt(k - n) + soilAt(k + n)) / 2 : ground(X(i), Z(j));
  };
  const reached = new Map<number, number[]>([[0, [soilAt(0)]]]), queue: [number, number][] = [[0, soilAt(0)]];
  while (queue.length) {
    const [c, feet] = queue.pop()!, i = c % n, j = Math.floor(c / n);
    for (const [di, dj] of WAYS) {
      const a = i + di, b = j + dj, k = b * n + a;
      if (a < 0 || b < 0 || a >= n || b >= n) continue;
      let next: number | null = feet;
      for (const t of PACES) { // in short paces, to climb one stair at a time
        const x = X(i + di * t), z = Z(j + dj * t), { solids, blocks: here } = at(x, z);
        if (!here.length) { next = soilAt(c) + (soilAt(k) - soilAt(c)) * t; continue; }
        if (solids.blocked(x, z, next!)) { next = null; break; }
        const bare: number = soilAt(c) + (soilAt(k) - soilAt(c)) * t;
        next = Math.max(bare, solids.floorAt(x, z, next!) ?? -Infinity);
      }
      if (next === null) continue;
      const known = reached.get(k);
      if (known?.some(h => Math.abs(h - next!) < 0.3)) continue;
      if (known) known.push(next); else reached.set(k, [next]);
      queue.push([k, next]);
    }
  }

  // The ground between the grid's points: far quicker than working it out afresh.
  const between = (x: number, z: number) => {
    const gx = (x - cx + R) / STEP, gz = (z - cz + R) / STEP, i = Math.floor(gx), j = Math.floor(gz), u = gx - i, v = gz - j, k = j * n + i;
    return (soilAt(k) * (1 - u) + soilAt(k + 1) * u) * (1 - v) + (soilAt(k + n) * (1 - u) + soilAt(k + n + 1) * u) * v;
  };
  const hidden = (x: number, y: number, z: number) => between(x, z) > y || at(x, z).blocks.some(b => {
    if (y < b.y0 || y > b.y1) return false;
    if (b.round) return Math.hypot(x - b.x, z - b.z) < b.w / 2;
    const [lx, lz] = turn(x - b.x, z - b.z, -b.rot);
    return Math.abs(lx) < b.w / 2 && Math.abs(lz) < b.d / 2;
  });

  return spots.filter(s => {
    const sin = Math.sin(s.facing), cos = Math.cos(s.facing);
    // The panel's middle and corners, just proud of the stone.
    const points = [[0, 0], [-0.45, -0.3], [0.45, -0.3], [-0.45, 0.3], [0.45, 0.3]].map(([a, b]) => s.flat
      ? [s.x + cos * a + sin * b, s.y + 0.03, s.z - sin * a + cos * b]
      : [s.x + cos * a + sin * 0.03, s.y + b, s.z - sin * a + cos * 0.03]);
    const i0 = Math.round((s.x - cx + R) / STEP), j0 = Math.round((s.z - cz + R) / STEP), reach = Math.ceil(NEAR_ENOUGH / STEP);
    for (let j = Math.max(0, j0 - reach); j <= Math.min(n - 1, j0 + reach); j++) for (let i = Math.max(0, i0 - reach); i <= Math.min(n - 1, i0 + reach); i++) {
      for (const feet of reached.get(j * n + i) ?? []) {
        const ex = X(i), ey = feet + EYE, ez = Z(j), dx = ex - s.x, dy = ey - s.y, dz = ez - s.z, d = Math.hypot(dx, dy, dz);
        // Near enough, and well in front rather than looking along the wall.
        if (d > NEAR_ENOUGH || (s.flat ? dy : dx * sin + dz * cos) < d * 0.45) continue;
        if (points.every(([px, py, pz]) => {
          for (let t = 0; t < 1; t += 0.06) if (hidden(px + (ex - px) * t, py + (ey - py) * t, pz + (ez - pz) * t)) return false;
          return true;
        })) return true;
      }
    }
    return false;
  });
}
