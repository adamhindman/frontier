// Natural stops for the directions: a lone peak, the highest for miles, a large
// lake, or one of the rare sights of wonders.ts. Found in the land rather than
// placed, so they're only offered where the land has them, and only when there's
// nothing nearby to mistake them for. A peak the directions use is crowned with a
// `summit` landmark, which route.ts places. No Three.js or DOM.

import { METRES_PER_TILE, type Terrain } from './terrain';
import { CANOPY, heightOf, kindOf, randomFrom } from './landmarks';
import { COLUMNS, FALLS, OPEN_SEA, WONDERS, type Wonder } from './wonders';

export interface NaturalStop {
  id: string;            // a rare sight's is the wonder's own, so that it's one find however you come by it
  natural: 'peak' | 'lake' | 'bridge' | 'wonder'; // a bridge, from roadStops.ts, is there already just the same
  x: number; y: number;  // tiles: the summit, the middle of the lake or bridge, or where you'd stand to look at a wonder
  wonder?: Wonder;       // which rare sight it is
  crossing?: string;     // a bridge's crossing, as roadWater.ts has it
  marker?: string;       // a peak's: the variant of `summit` landmark the Ancients raised on it
  words: string;         // how the directions describe it
  look?: string;         // a peak's look, without whatever the Ancients raised on it
  height: number;        // metres above the ground or water there, for sight lines
  reach: number;         // tiles from x, y within which you're at it: on the summit, or on the shore of the lake or by the sea stacks
}

export const isNatural = (stop: object): stop is NaturalStop => 'natural' in stop;

const PEAK_RISE = 30;        // metres above everything 40 tiles away
const PEAK_RING = 40;        // tiles
const RIVAL = 2;             // metres: a summit nearly as high nearby would be mistaken for it
const PEAK_REIGN = 60;       // tiles within which it's the highest, a bit over a mile
const LAKE_AREA = 300;       // tiles² of water, at least
export const LAKE_CELL = 2;  // tiles: the grid lakes are measured on
const LAKE_MOST = 4000;      // cells to measure before giving up: a lake that big is the sea
const LAKE_ALONE = 200;      // tiles: no other sizeable lake this close

const ABOUT_WONDER = 5;      // tiles beyond the ground a rare sight takes up within which you've come to it
const CLIMBABLE = 0.7;       // the steepest way up to a cliff's foot: 35°, short of where you'd lose your footing (footing.ts)
const WAY_UP = 10;           // tiles before it that must be no steeper

// A rare sight as a stop, or null if it wouldn't do: lower than the trees it stands in, or with no way up to its foot.
export function wonderStop(terrain: Terrain, w: Wonder): NaturalStop | null {
  const { words, radius, height } = WONDERS[w.kind];
  const out = (tiles: number) => ({ x: w.x + Math.sin(w.rot) * tiles, y: w.y + Math.cos(w.rot) * tiles });
  const stop = (at: { x: number; y: number }, tall: number): NaturalStop => ({ id: w.id, natural: 'wonder', wonder: w, x: at.x, y: at.y, words, height: tall, reach: radius + ABOUT_WONDER });
  if (w.kind !== 'giants' && height <= CANOPY && terrain.biomeOf(terrain.sample(w.x, w.y)) === 'forest') return null;
  // A cliff is let into the hill behind it, so it's seen, and come to, from its foot.
  if (w.kind === 'falls') return stop(out((FALLS.radius + FALLS.reach) / METRES_PER_TILE), FALLS.heights[w.variant]);
  const foot = COLUMNS.front / METRES_PER_TILE, up = (d: number) => { const at = out(foot + d); return terrain.sample(at.x, at.y).height; };
  if (w.kind === 'columns' && Array.from({ length: WAY_UP }, (_, d) => Math.abs(up(d + 1) - up(d))).some(rise => rise > CLIMBABLE * METRES_PER_TILE)) return null;
  if (w.kind === 'columns') return stop(out(foot), COLUMNS.heights[w.variant]);
  if (w.kind !== 'stacks') return stop(w, height);
  // Sea stacks are looked at from the shore they face, which may be lower than they are but not by much.
  for (let d = 3; d <= OPEN_SEA.shore + 3; d += 0.5) { const at = out(d); if (terrain.sample(at.x, at.y).wet < 0) return stop(at, height * 0.7); }
  return null;
}

const ring = (x: number, y: number, r: number, n: number) =>
  Array.from({ length: n }, (_, i) => ({ x: x + Math.cos(i / n * Math.PI * 2) * r, y: y + Math.sin(i / n * Math.PI * 2) * r }));

// Climbs from (x, y) to the top of whatever hill it's on.
function summit(terrain: Terrain, x: number, y: number): { x: number; y: number } {
  const h = (px: number, py: number) => terrain.sample(px, py).height;
  for (const step of [4, 1, 0.25]) {
    for (let i = 0; i < 300; i++) {
      let best = h(x, y), bx = x, by = y;
      for (const p of ring(x, y, step, 8)) { const v = h(p.x, p.y); if (v > best) { best = v; bx = p.x; by = p.y; } }
      if (bx === x && by === y) break;
      x = bx; y = by;
    }
  }
  return { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 };
}

// A lone peak near (x, y), or null. Climbs that end on a summit already in `climbed`
// give null too, so that looking from many spots judges each summit only once.
export function peakNear(terrain: Terrain, x: number, y: number, id: string, climbed?: Set<string>): NaturalStop | null {
  const top = summit(terrain, x, y), key = `${top.x},${top.y}`;
  if (climbed?.has(key)) return null;
  climbed?.add(key);
  const s = terrain.sample(top.x, top.y);
  if (s.wet > -0.3) return null;
  const h = (p: { x: number; y: number }) => terrain.sample(p.x, p.y).height;
  if (ring(top.x, top.y, PEAK_RING, 16).some(p => h(p) > s.height - PEAK_RISE)) return null;
  // The highest for miles around, or anyone could make for the wrong one.
  for (let r = 2; r <= PEAK_REIGN; r += 2) {
    if (ring(top.x, top.y, r, Math.ceil(r * 3)).some(p => h(p) >= s.height - RIVAL)) return null;
  }
  const look = terrain.biomeOf(s) === 'snow' ? 'a snow-capped peak' : 'a lone peak';
  // Crowned with something of the Ancients', the same for the same peak.
  const markers = Object.keys(kindOf('summit').variants), marker = markers[Math.floor(randomFrom(`summit:${top.x},${top.y}`)() * markers.length)];
  return {
    id, natural: 'peak', ...top, marker, height: heightOf({ kind: 'summit', variant: marker }), reach: 5, look,
    words: `${look} crowned with ${kindOf('summit').variants[marker]}, the highest for miles around`,
  };
}

function isLakeWater(terrain: Terrain, x: number, y: number): boolean {
  if (terrain.surelyDry(x, y)) return false;
  const s = terrain.sample(x, y);
  if (s.wet <= 0 || s.waterLevel < 1) return false; // dry, or the sea
  const f = terrain.flow(x, y);
  return f.x === 0 && f.y === 0;                    // not a river
}

// The cells of the lake at (x, y), or null if it's no lake or too big to be one.
export function lakeCells(terrain: Terrain, x: number, y: number): Set<string> | null {
  const start = [Math.round(x / LAKE_CELL), Math.round(y / LAKE_CELL)];
  if (!isLakeWater(terrain, start[0] * LAKE_CELL, start[1] * LAKE_CELL)) return null;
  const cells = new Set([start.join()]), queue = [start];
  while (queue.length) {
    const [i, j] = queue.pop()!;
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const key = `${i + a},${j + b}`;
      if (cells.has(key) || !isLakeWater(terrain, (i + a) * LAKE_CELL, (j + b) * LAKE_CELL)) continue;
      cells.add(key);
      if (cells.size > LAKE_MOST) return null;
      queue.push([i + a, j + b]);
    }
  }
  return cells;
}

// A large lake at (x, y), alone in its country, or null.
export function lakeAt(terrain: Terrain, x: number, y: number, id: string): NaturalStop | null {
  const cells = lakeCells(terrain, x, y);
  if (!cells || cells.size * LAKE_CELL ** 2 < LAKE_AREA) return null;
  const points = [...cells].map(c => c.split(',').map(v => Number(v) * LAKE_CELL));
  const cx = points.reduce((a, p) => a + p[0], 0) / points.length, cy = points.reduce((a, p) => a + p[1], 0) / points.length;
  // Its middle should be water, and no other big lake near enough to confuse.
  const middle = points.reduce((best, p) => Math.hypot(p[0] - cx, p[1] - cy) < Math.hypot(best[0] - cx, best[1] - cy) ? p : best);
  let others = 0;
  for (let gy = -LAKE_ALONE; gy <= LAKE_ALONE; gy += 8) for (let gx = -LAKE_ALONE; gx <= LAKE_ALONE; gx += 8) {
    const px = middle[0] + gx, py = middle[1] + gy;
    if (Math.hypot(gx, gy) > LAKE_ALONE || cells.has(`${Math.round(px / LAKE_CELL)},${Math.round(py / LAKE_CELL)}`)) continue;
    if (isLakeWater(terrain, px, py)) others++;
  }
  if (others * 64 > cells.size * LAKE_CELL ** 2 * 0.3) return null;
  // Long and narrow, or roughly round: the spread along its widest axis.
  let sxx = 0, syy = 0, sxy = 0;
  for (const [px, py] of points) { sxx += (px - cx) ** 2; syy += (py - cy) ** 2; sxy += (px - cx) * (py - cy); }
  const t = (sxx + syy) / 2, d = Math.sqrt(((sxx - syy) / 2) ** 2 + sxy ** 2), long = Math.sqrt((t + d) / Math.max(1e-6, t - d));
  const reach = Math.max(...points.map(p => Math.hypot(p[0] - middle[0], p[1] - middle[1]))) + 4;
  return { id, natural: 'lake', x: middle[0], y: middle[1], height: 1, reach, words: long > 2.5 ? 'a long, narrow lake' : 'a broad lake' };
}
