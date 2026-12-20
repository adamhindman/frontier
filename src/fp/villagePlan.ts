// What every planned village shares (brennoiPlan.ts, harganPlan.ts): places
// with room of their own, and paths trodden between them, which run together
// where it's easier to. DOM-free. Metres.

import { turn } from './solids';
import { fromPath } from './village';

export interface At { x: number; z: number }
// Something with a place of its own: `r` is how much room it needs, and nobody
// walking by comes within `walk`. Its front, on +z before it's turned, is where you'd go to.
export interface Spot extends At { facing: number; mirror: boolean; r: number; walk: number }

export const far = (a: At, b: At) => Math.hypot(a.x - b.x, a.z - b.z);
export const towards = (from: At, to: At) => Math.atan2(to.x - from.x, to.z - from.z);

// A point given from a spot's own middle, in the village.
export function within(s: Spot, x: number, z: number): At {
  const [dx, dz] = turn(s.mirror ? -x : x, z, s.facing);
  return { x: s.x + dx, z: s.z + dz };
}
export const front = (s: Spot) => within(s, 0, s.walk + 0.3);

// The grid, what ground already trodden costs to cross, and how much more room than `walk` the grid leaves, as smoothing cuts corners.
const STEP = 0.8, SIZE = 140, BEATEN = 0.4, SLACK = 0.35;

// Ways are found inside `edge` (how far out from the middle you may go, at an angle from +z) less `margin`.
export class Ways {
  private open = new Uint8Array(SIZE * SIZE);
  private cost = new Float32Array(SIZE * SIZE);

  constructor(things: Spot[], edge: (angle: number) => number, wander: number, margin = 2.6) {
    for (let i = 0; i < SIZE * SIZE; i++) {
      const p = this.at(i);
      this.open[i] = Math.hypot(p.x, p.z) < edge(Math.atan2(p.x, p.z)) - margin && things.every(s => far(p, s) >= s.walk + SLACK) ? 1 : 0;
      this.cost[i] = 1.4 + Math.sin(p.x * 0.37 + wander) * Math.sin(p.z * 0.31 - wander * 2) * 0.4; // so that ways wander a little
    }
  }

  private at = (i: number): At => ({ x: (i % SIZE - SIZE / 2) * STEP, z: (Math.floor(i / SIZE) - SIZE / 2) * STEP });
  private cell = ({ x, z }: At) => Math.round(z / STEP + SIZE / 2) * SIZE + Math.round(x / STEP + SIZE / 2);

  tread(path: At[]) {
    for (let i = 0; i + 1 < path.length; i++) for (let t = 0; t < 1; t += 0.1) {
      const c = this.cell({ x: path[i].x + (path[i + 1].x - path[i].x) * t, z: path[i].z + (path[i + 1].z - path[i].z) * t });
      this.cost[c] = BEATEN;
    }
  }

  // The easiest way from a point to anywhere that will do, which is then easier for the next.
  find(from: At, there: (p: At) => boolean): At[] | null {
    const total = new Float64Array(SIZE * SIZE).fill(Infinity), back = new Int32Array(SIZE * SIZE).fill(-1), heap = new Heap(), start = this.cell(from);
    total[start] = 0; heap.push(start, 0);
    for (let c = heap.pop(); c !== undefined; c = heap.pop()) {
      const p = this.at(c.cell);
      if (c.cost > total[c.cell]) continue;
      if (c.cell !== start && there(p)) {
        const cells: At[] = [];
        for (let i = c.cell; i !== start; i = back[i]) cells.push(this.at(i));
        const path = smooth([from, ...cells.reverse()]);
        this.tread([from, ...cells]);
        return path;
      }
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        const n = c.cell + dz * SIZE + dx;
        if (!this.open[n] || n === c.cell || (dx && dz && !(this.open[c.cell + dx] && this.open[c.cell + dz * SIZE]))) continue;
        const cost = c.cost + this.cost[n] * Math.hypot(dx, dz);
        if (cost < total[n]) { total[n] = cost; back[n] = c.cell; heap.push(n, cost); }
      }
    }
    return null;
  }
}

// Straightens the grid's little steps, then rounds off the corners.
function smooth(path: At[]): At[] {
  const thin = (p: At[]): At[] => {
    let worst = 0, at = 0;
    for (let i = 1; i < p.length - 1; i++) { const d = fromPath(p[i].x, p[i].z, [p[0], p[p.length - 1]]); if (d > worst) { worst = d; at = i; } }
    return worst < 0.45 ? [p[0], p[p.length - 1]] : [...thin(p.slice(0, at + 1)), ...thin(p.slice(at)).slice(1)];
  };
  const kept = thin(path), mix = (a: At, b: At, t: number): At => ({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t });
  return [kept[0], ...kept.slice(1, -1).flatMap((p, i) => [mix(p, kept[i], 0.22), mix(p, kept[i + 2], 0.22)]), kept[kept.length - 1]];
}

class Heap {
  private all: { cell: number; cost: number }[] = [];
  push(cell: number, cost: number) {
    const { all } = this;
    let i = all.push({ cell, cost }) - 1;
    for (let up = (i - 1) >> 1; i > 0 && all[up].cost > all[i].cost; i = up, up = (i - 1) >> 1) [all[up], all[i]] = [all[i], all[up]];
  }
  pop() {
    const { all } = this, top = all[0], last = all.pop();
    if (!all.length || !last) return top;
    all[0] = last;
    for (let i = 0; ;) {
      let least = i;
      for (const k of [i * 2 + 1, i * 2 + 2]) if (k < all.length && all[k].cost < all[least].cost) least = k;
      if (least === i) return top;
      [all[least], all[i]] = [all[i], all[least]]; i = least;
    }
  }
}
