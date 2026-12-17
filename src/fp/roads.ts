// The old roads: where they run. A network of ends (crossroads, road's ends)
// joined to their neighbours along the easiest ground, the same on every
// visit, worked out only near where you are. Rare: an old-country field puts
// roads in some districts and none in the wide country between. No Three.js
// or DOM.

import { createNoise2D } from 'simplex-noise';
import { randomFrom } from './landmarks';
import { METRES_PER_TILE, smoothstep, type Terrain } from './terrain';

export interface Spot { x: number; y: number }

// Where roads meet or end.
export interface RoadEnd extends Spot { id: string }

// A road between two ends: its line, a point every few tiles, from `from` to `to`.
export interface Road { id: string; from: RoadEnd; to: RoadEnd; points: Spot[] }

export const REGION = 120;       // tiles, six miles: at most one end in each
const MARGIN = 20;               // tiles kept clear of a region's edges
const DISTRICT = 1 / 2400;       // the old-country field's frequency, per tile
const END_CHANCE = 0.85;         // of an end in a region deep in old country
const LINK_CHANCE = 0.55;        // of a road to a neighbour alongside
const DIAGONAL_CHANCE = 0.3;     // and to one at a corner
const GRID = 4;                  // tiles, the grid roads are planned on
const WINDOW = 50;               // tiles beyond the ends a road may stray
const STEEP = 0.08;              // the grade that doubles the cost of going
const CLIFF = 0.3;               // a grade no road takes if it can help it
const FORD = 30;                 // tiles' worth of going, the cost of crossing a river
const STILL_WATER = 60;          // times the cost of going through a lake or the sea
const NARROWS = 12;              // tiles: the most open water a road crosses
const PITCH = 0.2;               // a steep pitch on a road
const MOST_PITCHES = 0.04;       // share of a road that may be steep pitches
const SCRAMBLE = 0.4;            // a grade no road has anywhere

const isSea = (terrain: Terrain, x: number, y: number) => terrain.sample(x, y).elev < 0.28;

export class Roads {
  private ends = new Map<string, RoadEnd | null>();
  private roads = new Map<string, Road | null>();
  private district: (x: number, y: number) => number;

  constructor(private terrain: Terrain, private seed: string) {
    const noise = createNoise2D(randomFrom(`${seed}:old-country`));
    this.district = (x, y) => (noise(x * DISTRICT, y * DISTRICT) + 0.5 * noise(x * DISTRICT * 2.3 + 17, y * DISTRICT * 2.3)) / 1.5;
  }

  // Every road with some of its line within radius tiles of (x, y).
  near(x: number, y: number, radius: number): Road[] {
    const found: Road[] = [];
    const r = Math.ceil(radius / REGION) + 1, rx0 = Math.floor(x / REGION), ry0 = Math.floor(y / REGION);
    for (let ry = ry0 - r; ry <= ry0 + r; ry++) for (let rx = rx0 - r; rx <= rx0 + r; rx++) {
      // Each link once, from the region to its west, north-west, north or north-east.
      for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [-1, 1]]) {
        const road = this.road(rx, ry, rx + dx, ry + dy);
        if (road && road.points.some(p => Math.hypot(p.x - x, p.y - y) <= radius)) found.push(road);
      }
    }
    return found;
  }

  // How much a region is old country: 0 none, 1 thick with roads.
  oldCountry(x: number, y: number): number { return smoothstep(0.05, 0.45, this.district(x, y)); }

  // The end in a region, if it has one.
  end(rx: number, ry: number): RoadEnd | null {
    const id = `road_end_${rx}_${ry}`;
    let end = this.ends.get(id);
    if (end !== undefined) return end;
    end = null;
    const rand = randomFrom(`${this.seed}:${id}`);
    const cx = (rx + 0.5) * REGION, cy = (ry + 0.5) * REGION;
    if (rand() < END_CHANCE * this.oldCountry(cx, cy)) {
      for (let i = 0; i < 12 && !end; i++) {
        const x = rx * REGION + MARGIN + rand() * (REGION - 2 * MARGIN), y = ry * REGION + MARGIN + rand() * (REGION - 2 * MARGIN);
        if (this.isGoodGround(x, y)) end = { id, x: Math.round(x), y: Math.round(y) };
      }
    }
    this.ends.set(id, end);
    return end;
  }

  // Dry, not too steep, below the mountains.
  private isGoodGround(x: number, y: number): boolean {
    const t = this.terrain, s = t.sample(x, y);
    if (s.wet > -0.02 || isSea(t, x, y)) return false;
    const grade = Math.max(...[[3, 0], [0, 3], [-3, 0], [0, -3]].map(([dx, dy]) =>
      Math.abs(t.sample(x + dx, y + dy).height - s.height) / (3 * METRES_PER_TILE)));
    return grade < STEEP * 1.5 && s.elev < 0.7;
  }

  private road(ax: number, ay: number, bx: number, by: number): Road | null {
    const id = `road_${ax}_${ay}_${bx}_${by}`;
    let road = this.roads.get(id);
    if (road !== undefined) return road;
    road = null;
    const from = this.end(ax, ay), to = from && this.end(bx, by);
    const chance = ax !== bx && ay !== by ? DIAGONAL_CHANCE : LINK_CHANCE;
    if (from && to && randomFrom(`${this.seed}:${id}`)() < chance) {
      const points = plan(this.terrain, from, to);
      if (points) road = { id, from, to, points };
    }
    this.roads.set(id, road);
    return road;
  }
}

// The easiest way from a to b on a grid: least effort, counting slopes,
// rivers and still water. Smoothed so it doesn't zigzag. Null if there's no
// way short of swimming the sea.
export function plan(terrain: Terrain, a: Spot, b: Spot): Spot[] | null {
  const x0 = Math.min(a.x, b.x) - WINDOW, y0 = Math.min(a.y, b.y) - WINDOW;
  const w = Math.ceil((Math.max(a.x, b.x) + WINDOW - x0) / GRID) + 1, h = Math.ceil((Math.max(a.y, b.y) + WINDOW - y0) / GRID) + 1;
  const n = w * h, at = (i: number) => ({ x: x0 + (i % w) * GRID, y: y0 + Math.floor(i / w) * GRID });
  // What each cell is: its height, and whether it's river, still water or land.
  const height = new Float32Array(n), water = new Uint8Array(n); // 0 land, 1 river, 2 lake or sea
  for (let i = 0; i < n; i++) {
    const { x, y } = at(i), s = terrain.sample(x, y);
    height[i] = s.height;
    if (s.wet > 0 || isSea(terrain, x, y)) {
      const f = terrain.flow(x, y);
      water[i] = f.x || f.y ? 1 : 2;
    }
  }
  const cell = (p: Spot) => Math.round((p.y - y0) / GRID) * w + Math.round((p.x - x0) / GRID);
  const start = cell(a), goal = cell(b), gx = goal % w, gy = Math.floor(goal / w);
  const cost = new Float64Array(n).fill(Infinity), came = new Int32Array(n).fill(-1);
  const heap = new Heap();
  cost[start] = 0;
  heap.push(start, 0);
  while (heap.size) {
    const i = heap.pop();
    if (i === goal) break;
    const ix = i % w, iy = Math.floor(i / w);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const jx = ix + dx, jy = iy + dy;
      if (jx < 0 || jy < 0 || jx >= w || jy >= h) continue;
      const j = jy * w + jx, d = Math.hypot(dx, dy) * GRID;
      const grade = Math.abs(height[j] - height[i]) / (d * METRES_PER_TILE);
      let step = d * (1 + (grade / STEEP) ** 2);
      if (grade > CLIFF) step *= 20;
      if (water[j] === 2) step *= STILL_WATER;
      else if (water[j] === 1) step += water[i] === 1 ? d * 2 : FORD; // into a river, and on through it
      const c = cost[i] + step;
      if (c < cost[j]) {
        cost[j] = c;
        came[j] = i;
        heap.push(j, c + Math.hypot(jx - gx, jy - gy) * GRID);
      }
    }
  }
  if (!Number.isFinite(cost[goal]) || cost[goal] > Math.hypot(b.x - a.x, b.y - a.y) * STILL_WATER) return null;
  const cells: number[] = [];
  for (let i = goal; i !== -1; i = came[i]) cells.push(i);
  // No road across open water wider than a narrow neck of a lake, nor any
  // longer stretch of water at all, where a river broadens into a lake.
  let still = 0, wet = 0;
  for (const i of cells) {
    still = water[i] === 2 ? still + 1 : 0;
    wet = water[i] ? wet + 1 : 0;
    if (still * GRID > NARROWS || wet * GRID > NARROWS * 1.7) return null;
  }
  const line = cells.reverse().map(at);
  line[0] = { x: a.x, y: a.y };
  line[line.length - 1] = { x: b.x, y: b.y };
  const road = smooth(line);
  // Nobody built a road where every way is a scramble.
  let pitches = 0;
  for (let k = 1; k < road.length; k++) {
    const p = road[k - 1], q = road[k];
    const grade = Math.abs(terrain.sample(q.x, q.y).height - terrain.sample(p.x, p.y).height) / (Math.hypot(q.x - p.x, q.y - p.y) * METRES_PER_TILE);
    if (grade > SCRAMBLE) return null;
    if (grade > PITCH) pitches++;
  }
  return pitches > road.length * MOST_PITCHES ? null : road;
}

// Eases the corners of a grid path: each point drawn towards its neighbours,
// a few times over, the ends left where they are.
function smooth(line: Spot[]): Spot[] {
  let pts = line;
  for (let pass = 0; pass < 4; pass++) {
    pts = pts.map((p, i) => i === 0 || i === pts.length - 1 ? p
      : { x: (pts[i - 1].x + 2 * p.x + pts[i + 1].x) / 4, y: (pts[i - 1].y + 2 * p.y + pts[i + 1].y) / 4 });
  }
  return pts;
}

// A binary heap of indices by priority, least first.
class Heap {
  private items: number[] = [];
  private keys: number[] = [];
  get size() { return this.items.length; }
  push(item: number, key: number) {
    const { items, keys } = this;
    let i = items.length;
    items.push(item); keys.push(key);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (keys[p] <= key) break;
      items[i] = items[p]; keys[i] = keys[p];
      i = p;
    }
    items[i] = item; keys[i] = key;
  }
  pop(): number {
    const { items, keys } = this;
    const top = items[0], item = items.pop()!, key = keys.pop()!;
    if (items.length) {
      let i = 0;
      for (;;) {
        let c = 2 * i + 1;
        if (c >= items.length) break;
        if (c + 1 < items.length && keys[c + 1] < keys[c]) c++;
        if (keys[c] >= key) break;
        items[i] = items[c]; keys[i] = keys[c];
        i = c;
      }
      items[i] = item; keys[i] = key;
    }
    return top;
  }
}
