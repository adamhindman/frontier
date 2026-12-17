// Where the old roads meet water. Mostly nothing is left and the road just
// stops at one bank and picks up on the other; now and then there are stepping
// stones, a causeway, or a bridge, usually with some of its arches down. What
// you see of a causeway or bridge is also what you stand on and bump into.

import * as THREE from 'three';
import { crossingBlocks, stepsDown } from './crossings';
import { createModelMaterial } from './environment';
import { randomFrom } from './landmarks';
import { WASHED, spotAlong, type Road, type Roads, type Spot } from './roads';
import { meshOf } from './ruinSites';
import type { Block, Solids } from './solids';
import type { Terrain } from './terrain';

export type CrossingKind = 'nothing' | 'stones' | 'causeway' | 'bridge';

// A road's way over water, from one dry bank to the other.
export interface RoadCrossing { id: string; kind: CrossingKind; a: Spot; b: Spot }

type Height = (x: number, z: number) => number; // at a world position, metres

const STONES = 0.09, CAUSEWAY = 0.06, BRIDGE = 0.07; // how often each is left; otherwise nothing
const LOOK = 0.25;        // tiles between looks for water along a road
const WIDEST = 16;        // tiles from bank to bank: nothing was built over more
const RISE = 0.5;         // metres, the most one step stands above the next

// Everywhere a road crosses water, and what's left there.
export function crossingsOn(terrain: Terrain, roads: Roads, road: Road, seed: string): RoadCrossing[] {
  const found: RoadCrossing[] = [], length = road.along[road.along.length - 1];
  let dry = 0, water = 0, still = 0; // the last dry ground, and looks at water since
  for (let s = 0; s <= length; s += LOOK) {
    const p = spotAlong(road, s), { wet, waterLevel, elev } = terrain.sample(p.x, p.y);
    if (wet > WASHED) {
      if (wet > 0) {
        water++;
        const f = terrain.flow(p.x, p.y);
        if (!f.x && !f.y) still++;
        if (waterLevel < 1 || elev < 0.28) water = -Infinity; // the sea, or a river mouth
      }
      continue;
    }
    if (water * LOOK >= 0.75 && s - dry <= WIDEST) {
      const a = spotAlong(road, dry), id = `${road.id}:water${Math.round(dry)}`;
      // Two roads sharing the ground share the crossing.
      if (!roads.isPavedBy(road, a.x, a.y)) {
        const r = randomFrom(`${seed}:${id}`)();
        let kind: CrossingKind = r < STONES ? 'stones' : r < STONES + CAUSEWAY ? 'causeway' : r < STONES + CAUSEWAY + BRIDGE ? 'bridge' : 'nothing';
        if (kind === 'bridge' && (still > water / 2 || water * LOOK < 1.2)) kind = 'causeway'; // not over lakes or brooks
        found.push({ id, kind, a: { x: a.x, y: a.y }, b: { x: p.x, y: p.y } });
      }
    }
    dry = s; water = 0; still = 0;
  }
  return found;
}

// The line of a crossing in world metres: spots so far along and to the side,
// and where its water begins and ends.
function lineOf(c: RoadCrossing, m: number, surface: Height, ground: Height) {
  const len = Math.hypot(c.b.x - c.a.x, c.b.y - c.a.y) * m;
  const dx = (c.b.x - c.a.x) * m / len, dz = (c.b.y - c.a.y) * m / len;
  const at = (d: number, side = 0) => ({ x: c.a.x * m + dx * d - dz * side, z: c.a.y * m + dz * d + dx * side });
  let w0 = len, w1 = 0, level = -Infinity;
  for (let d = 0; d <= len; d += 0.25) {
    const { x, z } = at(d), top = surface(x, z);
    if (top <= ground(x, z)) continue;
    w0 = Math.min(w0, d); w1 = d; level = Math.max(level, top);
  }
  return { len, rot: Math.atan2(dx, dz), at, w0, w1, level };
}

// A causeway: slabs on a bank of stone, a step above the water, often with a
// breach the water runs through. The slabs either side of it have slumped, so
// you can wade or swim across and climb out.
export function causewayBlocks(c: RoadCrossing, m: number, surface: Height, ground: Height): Block[] {
  const rand = randomFrom(c.id), between = (a: number, b: number) => a + rand() * (b - a);
  const { len, rot, at, w0, w1 } = lineOf(c, m, surface, ground), blocks: Block[] = [];
  const breached = w1 - w0 > 9 && rand() < 0.6;
  const middle = between(w0 + (w1 - w0) * 0.3, w0 + (w1 - w0) * 0.7), gap = between(1, 1.8); // half the breach
  const n = Math.ceil(len), depth = len / n;
  const tops = [...Array(n)].map((_, i) => { const { x, z } = at((i + 0.5) * depth); return surface(x, z) + (surface(x, z) > ground(x, z) ? 0.4 : 0.1); });
  // Down to low ground at either end in steps.
  for (let i = 1; i < n; i++) tops[i] = Math.max(tops[i], tops[i - 1] - RISE);
  for (let i = n - 2; i >= 0; i--) tops[i] = Math.max(tops[i], tops[i + 1] - RISE);
  const past = (i: number) => Math.abs((i + 0.5) * depth - middle) - gap; // metres beyond the breach's edge
  if (breached) {
    // From the breach outwards, up by steps you can climb from the water.
    for (const way of [-1, 1]) {
      let last = NaN;
      for (let i = Math.floor(middle / depth); i >= 0 && i < n; i += way) {
        if (past(i) < 0) continue;
        const { x, z } = at((i + 0.5) * depth);
        tops[i] = Math.min(tops[i], Number.isNaN(last) ? surface(x, z) - 0.7 : Math.max(last + RISE, ground(x, z) + 0.05));
        last = tops[i];
      }
    }
  }
  tops.forEach((top, i) => {
    if (breached && past(i) < 0) return;
    const d = (i + 0.5) * depth, { x, z } = at(d, between(-0.1, 0.1)), y1 = top + between(-0.03, 0.03);
    blocks.push({ x, z, rot, w: 3.2 + between(-0.2, 0.2), d: depth + 0.05, y0: Math.min(ground(x, z), y1) - 1, y1 });
  });
  for (const [end, way] of [[0, -1], [n - 1, 1]]) {
    for (const { x, z, top } of stepsDown(tops[end], k => at((end + 0.5 + way * k) * depth), ground)) {
      blocks.push({ x, z, rot, w: 3.2, d: depth + 0.05, y0: ground(x, z) - 1, y1: top });
    }
  }
  return blocks;
}

// A stone bridge of round arches: ramps up to it, piers with cutwaters, and
// broken parapets. Most have arches down, leaving stubs on the piers and the
// stones of the arch in the river. One in four can still be crossed.
export function bridgeBlocks(c: RoadCrossing, m: number, surface: Height, ground: Height): { blocks: Block[]; whole: boolean } {
  const rand = randomFrom(c.id), between = (a: number, b: number) => a + rand() * (b - a);
  const { len, rot, at, w0, w1, level } = lineOf(c, m, surface, ground), blocks: Block[] = [];
  const WIDE = 4.4, PIER = 0.9, SLICE = 0.5; // PIER: half a pier's thickness
  const height = ({ x, z }: { x: number; z: number }) => ground(x, z);
  const deck = Math.max(level + 3, height(at(0)) + 0.3, height(at(len)) + 0.3), spring = level + 0.4, crown = deck - 0.55;
  const put = (d: number, side: number, w: number, depth: number, y0: number, y1: number, turned = 0) => blocks.push({ ...at(d, side), rot: rot + turned, w, d: depth, y0, y1 });

  const n = Math.max(1, Math.round((w1 - w0) / 8)), span = (w1 - w0) / n, half = span / 2 - PIER;
  const whole = rand() < 0.25, down = Array(n).fill(false);
  if (!whole) {
    const first = Math.floor(rand() * n), count = 1 + Math.floor(rand() * Math.ceil(n / 2));
    for (let i = first; i < Math.min(n, first + count); i++) down[i] = true;
  }
  // Piers in the water. One with the arches down on both sides has crumbled too.
  const crumbled = [...Array(n + 1)].map((_, i) => i > 0 && i < n && down[i - 1] && down[i]);
  for (let i = 1; i < n; i++) {
    const d = w0 + i * span, base = height(at(d)) - 2;
    put(d, 0, WIDE, PIER * 2, base, crumbled[i] ? level + between(0.3, 1.8) : deck - 0.02);
    for (const side of [-1, 1]) put(d, side * WIDE / 2, PIER * 1.4, PIER * 1.4, base, level + between(0.5, 1.2), Math.PI / 4);
  }
  // Arches, in slices across the bridge, each as deep as the arch leaves.
  const standing: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const middle = w0 + (i + 0.5) * span, slices = Math.ceil(half * 2 / SLICE), depth = half * 2 / slices;
    const stubs = [crumbled[i] ? 0 : between(0.2, half * 0.6), crumbled[i + 1] ? 0 : between(0.2, half * 0.6)]; // what's left of a fallen one, each end
    for (let k = 0; k < slices; k++) {
      const t = -half + (k + 0.5) * depth;
      if (down[i] && t + half > stubs[0] && half - t > stubs[1]) continue;
      put(middle + t, 0, WIDE + between(-0.06, 0.06), depth + 0.03, spring + (crown - spring) * Math.sqrt(1 - (t / half) ** 2), deck + between(-0.02, 0.02));
    }
    if (!down[i]) standing.push([middle - span / 2, middle + span / 2]);
    else for (let k = 0; k < 5 + half; k++) {
      const d = middle + between(-half, half), side = between(-WIDE * 0.7, WIDE * 0.7), bed = height(at(d, side));
      put(d, side, between(0.7, 1.7), between(0.6, 1.1), bed - 0.5, Math.max(bed + 0.3, level + between(-0.8, 0.5)), between(0, Math.PI));
    }
  }
  // Ramps from the ends of the deck down to the road.
  const RUN = 0.8, FALL = 0.24;
  for (const [end, way] of [[w0, -1], [w1, 1]]) {
    for (let k = 0; k < 40; k++) {
      const d = end + way * (k * RUN + RUN / 2 - PIER), top = deck - Math.max(0, k - 1) * FALL, base = height(at(d));
      if (k > 1 && top < base + 0.1) break;
      put(d, 0, WIDE, RUN + 0.03, base - 2, top);
      if (rand() < 0.45) for (const side of [-1, 1]) if (rand() < 0.7) put(d, side * (WIDE / 2 - 0.18), 0.36, RUN, top, top + between(0.3, 0.8));
    }
  }
  for (const [from, to] of standing) for (let d = from + PIER + 0.8; d < to - PIER; d += 1.6) for (const side of [-1, 1]) {
    if (rand() < 0.6) put(d, side * (WIDE / 2 - 0.18), 0.36, 1.6, deck, deck + between(0.3, 0.8));
  }
  return { blocks, whole };
}

const SHOWN_WITHIN = 230; // tiles
const REFRESH = 8;        // tiles you walk before looking again

// What's left at the roads' crossings around you.
export class RoadCrossings {
  readonly group = new THREE.Group();
  private built = new Map<string, { crossing: RoadCrossing; mesh: THREE.Mesh }>();
  private onRoad = new Map<string, RoadCrossing[]>();
  private looked: { x: number; y: number } | null = null;
  private material = createModelMaterial(2.2);

  constructor(private terrain: Terrain, private roads: Roads, private solids: Solids, private seed: string) {}

  // Crossings on a road, worked out once.
  on(road: Road): RoadCrossing[] {
    let found = this.onRoad.get(road.id);
    if (!found) this.onRoad.set(road.id, found = crossingsOn(this.terrain, this.roads, road, this.seed));
    return found;
  }

  update(x: number, y: number, metresPerTile: number, surface: Height, ground: Height) {
    if (this.looked && Math.hypot(x - this.looked.x, y - this.looked.y) < REFRESH) return;
    if (!this.roads.prepare(x, y, SHOWN_WITHIN)) return; // still planning
    this.looked = { x, y };
    const away = (c: RoadCrossing) => Math.hypot((c.a.x + c.b.x) / 2 - x, (c.a.y + c.b.y) / 2 - y);
    for (const [id, { crossing, mesh }] of this.built) if (away(crossing) > SHOWN_WITHIN * 1.2) this.drop(id, mesh);
    for (const road of this.roads.near(x, y, SHOWN_WITHIN)) for (const c of this.on(road)) {
      if (c.kind === 'nothing' || this.built.has(c.id) || away(c) > SHOWN_WITHIN) continue;
      const { solid, stones } = c.kind === 'stones' ? crossingBlocks(c, metresPerTile, surface, ground)
        : (blocks => ({ solid: blocks, stones: blocks }))(c.kind === 'bridge' ? bridgeBlocks(c, metresPerTile, surface, ground).blocks : causewayBlocks(c, metresPerTile, surface, ground));
      const mesh = meshOf(stones, randomFrom(`${c.id}:look`), this.material);
      this.group.add(mesh);
      this.solids.add(c.id, (c.a.x + c.b.x) / 2 * metresPerTile, (c.a.y + c.b.y) / 2 * metresPerTile, solid);
      this.built.set(c.id, { crossing: c, mesh });
    }
  }

  // Where something still stands, in tiles.
  get standing(): Spot[] { return [...this.built.values()].map(({ crossing: { a, b } }) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })); }

  clear() {
    for (const [id, { mesh }] of this.built) this.drop(id, mesh);
    this.looked = null;
  }

  private drop(id: string, mesh: THREE.Mesh) {
    this.group.remove(mesh);
    mesh.geometry.dispose();
    this.solids.remove(id);
    this.built.delete(id);
  }
}
