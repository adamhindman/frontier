// Stepping stones the old people set across rivers and lakes. Found from the
// land, one at most every mile or so, the same in
// every visit. You walk across them dry-shod: they're blocks in `solids`, like
// ruins, so standing, collision and footsteps all come from there.

import * as THREE from 'three';
import type { Terrain } from './terrain';
import { createModelMaterial } from './environment';
import { randomFrom } from './landmarks';
import { meshOf } from './ruinSites';
import type { Block, Solids } from './solids';

export interface Crossing {
  id: string;
  a: { x: number; y: number }; // tiles: the two banks, just beyond the water
  b: { x: number; y: number };
}

const CELL = 60;           // tiles, a bit over a mile: at most one crossing in each
const MARGIN = 8;          // tiles kept clear of a cell's edges, so neighbours' crossings aren't side by side
const COMB = 3;            // tiles between looks for water
const RIVER_WIDEST = 12;   // tiles of water the stones span across a river
const LAKE_WIDEST = 16;    // and across a lake
const STEP = 0.5;          // tiles, measuring across
const ESTUARY = 1;         // metres: water this near sea level is a river mouth, left alone
const RISE = 0.5;          // metres, the most one stone stands above the next

const isSea = (terrain: Terrain, x: number, y: number) => terrain.sample(x, y).elev < 0.28;

// Water across (x, y) along (dx, dy): how far to dry ground each way. Null if it runs out to sea or is too wide.
function chord(terrain: Terrain, x: number, y: number, dx: number, dy: number, widest: number) {
  const reach = [0, 0];
  for (const [k, way] of [[0, 1], [1, -1]] as const) {
    let d = 0;
    for (;;) {
      d += STEP;
      if (d > widest) return null;
      const px = x + dx * d * way, py = y + dy * d * way, s = terrain.sample(px, py);
      if (s.elev < 0.28 || s.waterLevel < ESTUARY) return null;
      if (s.wet <= 0) break;
    }
    reach[k] = d;
  }
  if (reach[0] + reach[1] > widest) return null;
  // Both ends on dry ground, not a sandbar with more water beyond.
  const a = { x: x - dx * (reach[1] + 0.6), y: y - dy * (reach[1] + 0.6) }, b = { x: x + dx * (reach[0] + 0.6), y: y + dy * (reach[0] + 0.6) };
  if (terrain.sample(a.x, a.y).wet > 0 || terrain.sample(b.x, b.y).wet > 0) return null;
  return { width: reach[0] + reach[1], a, b };
}

// The crossing in a cell, if there's water worth crossing: the narrowest
// place across a river, or else across a lake.
export function crossingIn(terrain: Terrain, cx: number, cy: number): Crossing | null {
  let best: { width: number; river: boolean; a: Crossing['a']; b: Crossing['b'] } | null = null;
  for (let y = cy * CELL + MARGIN; y <= (cy + 1) * CELL - MARGIN; y += COMB) {
    for (let x = cx * CELL + MARGIN; x <= (cx + 1) * CELL - MARGIN; x += COMB) {
      const s = terrain.sample(x, y);
      if (s.wet <= 0 || isSea(terrain, x, y)) continue;
      const f = terrain.flow(x, y), len = Math.hypot(f.x, f.y);
      const river = len > 0;
      // Straight across a river; a lake, whichever way is shortest.
      const ways = river ? [[-f.y / len, f.x / len]] : [0, 1, 2, 3].map(i => [Math.cos(i * Math.PI / 4), Math.sin(i * Math.PI / 4)]);
      for (const [dx, dy] of ways) {
        const c = chord(terrain, x, y, dx, dy, river ? RIVER_WIDEST : LAKE_WIDEST);
        if (!c) continue;
        // Rivers first: a lake is crossed only where no river is.
        if (!best || (river && !best.river) || (river === best.river && c.width < best.width)) best = { ...c, river };
      }
    }
  }
  return best && { id: `crossing_${cx}_${cy}`, a: best.a, b: best.b };
}

// Every crossing in cells touching a circle, in tiles.
export function crossingsNear(terrain: Terrain, x: number, y: number, radius: number): Crossing[] {
  const found: Crossing[] = [];
  for (let cy = Math.floor((y - radius) / CELL); cy <= Math.floor((y + radius) / CELL); cy++) {
    for (let cx = Math.floor((x - radius) / CELL); cx <= Math.floor((x + radius) / CELL); cx++) {
      const c = crossingIn(terrain, cx, cy);
      if (c) found.push(c);
    }
  }
  return found;
}

// Steps down from the end of a crossing where the ground beyond lies too low
// to step off onto. `beyond(k)` is the k-th spot past the end.
export function stepsDown(top: number, beyond: (k: number) => { x: number; z: number }, ground: (x: number, z: number) => number): { x: number; z: number; top: number }[] {
  const steps: { x: number; z: number; top: number }[] = [];
  for (let k = 1; k < 20; k++) {
    const p = beyond(k), low = ground(p.x, p.z);
    if (top <= low + RISE) break;
    top = Math.max(top - RISE, low + 0.05);
    steps.push({ ...p, top });
  }
  return steps;
}

// A crossing in world metres: `solid`, an unseen walkway you stand on, and
// `stones`, what you see of it: a few stones left of an old path, staggered
// and some gone. `surface` is the water's surface where there's water, else
// the ground; `ground` is the ground or riverbed.
export function crossingBlocks(c: Crossing, metresPerTile: number, surface: (x: number, z: number) => number, ground: (x: number, z: number) => number): { solid: Block[]; stones: Block[] } {
  const rand = randomFrom(c.id), jitter = (n: number) => (rand() - 0.5) * 2 * n;
  const ax = c.a.x * metresPerTile, az = c.a.y * metresPerTile;
  const len = Math.hypot(c.b.x - c.a.x, c.b.y - c.a.y) * metresPerTile;
  const dx = (c.b.x - c.a.x) * metresPerTile / len, dz = (c.b.y - c.a.y) * metresPerTile / len;
  const rot = Math.atan2(dx, dz); // a block's depth runs along the crossing
  // No stone stands more than RISE above its neighbour, so a steep bank is
  // climbed in steps, either way.
  const even = (tops: number[]) => {
    for (let i = 1; i < tops.length; i++) tops[i] = Math.max(tops[i], tops[i - 1] - RISE);
    for (let i = tops.length - 2; i >= 0; i--) tops[i] = Math.max(tops[i], tops[i + 1] - RISE);
    return tops;
  };
  // The walkway: a strip of segments a metre long, end to end.
  const WIDE = 1.6, n = Math.ceil(len / 1);
  const at = [...Array(n)].map((_, i) => ({ x: ax + dx * (i + 0.5) * len / n, z: az + dz * (i + 0.5) * len / n }));
  const tops = even(at.map(p => surface(p.x, p.z) + 0.22));
  const solid: Block[] = at.map(({ x, z }, i) => ({ x, z, rot, w: WIDE, d: len / n + 0.05, y0: ground(x, z) - 1, y1: tops[i] })); // overlapping, so there's no seam to drop through
  // The stones: one every couple of strides, either side of the line in
  // turn, set askew, with a quarter of them gone. Never the first or last,
  // so the path still shows where it starts.
  const stones: Block[] = [];
  const GAP = 1.8, m = Math.max(2, Math.round(len / GAP));
  for (let i = 0; i < m; i++) {
    if (i > 0 && i < m - 1 && rand() < 0.25) continue;
    const along = (i + 0.5) * len / m + jitter(0.25), side = (i % 2 ? 1 : -1) * 0.4 + jitter(0.12);
    const x = ax + dx * along - dz * side, z = az + dz * along + dx * side;
    const top = tops[Math.min(n - 1, Math.max(0, Math.floor(along / (len / n))))] + jitter(0.04);
    const size = 0.75 + rand() * 0.35;
    stones.push({ x, z, rot: rot + jitter(0.6), w: size, d: size * (0.75 + rand() * 0.3), y0: ground(x, z) - 1, y1: top, round: rand() < 0.6 });
  }
  for (const [end, way] of [[0, -1], [n - 1, 1]]) {
    const beyond = (k: number) => ({ x: at[end].x + dx * way * k * len / n, z: at[end].z + dz * way * k * len / n });
    for (const { x, z, top } of stepsDown(tops[end], beyond, ground)) {
      const step = { x, z, rot, w: WIDE, d: len / n + 0.05, y0: ground(x, z) - 1, y1: top };
      solid.push(step);
      stones.push({ ...step, w: 1.1 });
    }
  }
  return { solid, stones };
}

const NEAR_TILES = 360;   // crossings are built within this many tiles
const KEEP_OFF = 40;      // tiles between stones and another way across
const BUILD_PER_FRAME = 4; // cells looked at per update, nearest first

// The crossings around you, built as you go.
export class Crossings {
  readonly group = new THREE.Group();
  private cells = new Map<string, { crossing: Crossing | null; mesh: THREE.Mesh | null }>();
  private material = createModelMaterial(2.2);

  // `taken` gives places crossed some other way, such as by an old road; no
  // stones are laid near those.
  constructor(private terrain: Terrain, private solids: Solids, private taken: () => { x: number; y: number }[] = () => []) {}

  update(x: number, y: number, metresPerTile: number, surface: (x: number, z: number) => number, ground: (x: number, z: number) => number) {
    const r = Math.ceil(NEAR_TILES / CELL), cx0 = Math.floor(x / CELL), cy0 = Math.floor(y / CELL);
    const wanted: [number, number, number][] = [];
    for (let cy = cy0 - r; cy <= cy0 + r; cy++) for (let cx = cx0 - r; cx <= cx0 + r; cx++) {
      const d = Math.hypot((cx + 0.5) * CELL - x, (cy + 0.5) * CELL - y);
      if (d <= NEAR_TILES + CELL && !this.cells.has(`${cx},${cy}`)) wanted.push([d, cx, cy]);
    }
    wanted.sort((p, q) => p[0] - q[0]);
    for (const [, cx, cy] of wanted.slice(0, BUILD_PER_FRAME)) {
      const crossing = crossingIn(this.terrain, cx, cy);
      let mesh: THREE.Mesh | null = null;
      if (crossing) {
        const { solid, stones } = crossingBlocks(crossing, metresPerTile, surface, ground);
        mesh = meshOf(stones, randomFrom(crossing.id), this.material);
        this.group.add(mesh);
        const mx = (crossing.a.x + crossing.b.x) / 2 * metresPerTile, mz = (crossing.a.y + crossing.b.y) / 2 * metresPerTile;
        this.solids.add(crossing.id, mx, mz, solid, stones);
      }
      this.cells.set(`${cx},${cy}`, { crossing, mesh });
    }
    const taken = this.taken();
    for (const [key, cell] of this.cells) {
      const c = cell.crossing;
      if (!c || !taken.some(t => Math.hypot((c.a.x + c.b.x) / 2 - t.x, (c.a.y + c.b.y) / 2 - t.y) < KEEP_OFF)) continue;
      this.drop(key, cell);
      this.cells.set(key, { crossing: null, mesh: null });
    }
    // Drop what's well behind you.
    for (const [key, cell] of this.cells) {
      const [cx, cy] = key.split(',').map(Number);
      if (Math.hypot((cx + 0.5) * CELL - x, (cy + 0.5) * CELL - y) > NEAR_TILES + CELL * 3) this.drop(key, cell);
    }
  }

  // Crossings built so far, for the map.
  get known(): Crossing[] { return [...this.cells.values()].flatMap(c => c.crossing ? [c.crossing] : []); }

  clear() { for (const [key, cell] of this.cells) this.drop(key, cell); }

  private drop(key: string, cell: { crossing: Crossing | null; mesh: THREE.Mesh | null }) {
    if (cell.mesh) { this.group.remove(cell.mesh); cell.mesh.geometry.dispose(); }
    if (cell.crossing) this.solids.remove(cell.crossing.id);
    this.cells.delete(key);
  }
}
