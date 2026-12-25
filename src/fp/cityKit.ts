// What the City is put together from (cityWonders.ts, cityHouses.ts): the
// ancients' masonry, broken where it fell, with collision to match, and what has
// grown over it since.

import * as THREE from 'three';
import { createModelMaterial } from './environment';
import type { Broadleaf } from './foliage';
import { beam } from './homeShapes';
import { OLD_BUFF, OLD_PALE, fallenStones, masonry, stack, type Wall } from './masonry';
import { Builder, SEASON, type Model, type Point } from './modelBuilder';
import { turn } from './solids';
import { drawTree, type SpeciesId } from './trees';

export const TILES = ['#8f4e3b', '#84452f', '#9a5a44', '#7a4433', '#955339']; // the Aurenni's red tiles, long out in the weather
export const TIMBER = '#5d4a36';
export const BRONZE = '#8a6b3c', VERDIGRIS = '#71917f', VERDIGRIS_DARK = '#52695c', IRON = '#3b3835', COPPER = '#9c5f3c';
export const LEAVES = ['#4f6a34', '#5c7a3a', '#456030', '#6b8542'];
export const DARK = '#24211d', CUT = '#5f5f5a', GLASS = '#86a9ad';

export type Heights = (u: number) => number;

// What it's all drawn with.
export const standing = createModelMaterial(2.2, true, false, 0, false, { from: 0.35, full: 0.7, most: 0.95 });
// Paving and what's burned into the ground lie all but flush with it, and are drawn over it.
export const flat = createModelMaterial(2.2, true, false, 0, false, { from: 0.35, full: 0.7, most: 0.8 });
Object.assign(flat, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -6 });

// Drops what only animals need, and keeps the rest in as few bytes as it'll go in: there's a lot of it.
export function pack({ geometry }: Model) {
  geometry.deleteAttribute('part');
  geometry.deleteAttribute('paint');
  const small = (name: string, scale: number, make: (n: number) => Int8Array | Uint8Array) => {
    const from = geometry.getAttribute(name), a = from.array, to = make(a.length);
    for (let i = 0; i < a.length; i++) to[i] = Math.round(Math.max(-1, Math.min(1, a[i])) * scale); // some colours are shaded past full
    geometry.setAttribute(name, new THREE.BufferAttribute(to, from.itemSize, true));
  };
  small('normal', 127, n => new Int8Array(n));
  small('color', 255, n => new Uint8Array(n));
  if (!geometry.getAttribute('season')) geometry.setAttribute('season', new THREE.BufferAttribute(new Float32Array(geometry.getAttribute('position').count), 1));
  geometry.computeBoundingSphere();
}

export class CityBuilder extends Builder {
  readonly shedding: { x: number; z: number; species: Broadleaf['species'] }[] = []; // trees on the ground whose leaves fall
  soil = 0; // about how high the ground is, for which trees those are
  // species, from the first most likely: what grows in this country.
  constructor(seed: string, private species: SpeciesId[] = ['oak', 'birch']) { super(seed); }

  pick<T>(from: readonly T[]): T { return from[Math.min(from.length - 1, Math.floor(this.random(0, from.length)))]; }

  // Draws something at a spot, turned to face `facing`, with its collision and lights moved along with it.
  set(x: number, y: number, z: number, facing: number, draw: () => void, scale = 1): this {
    const before = this.pose, from = this.solid.length;
    this.pose = before.clone().multiply(new THREE.Matrix4().makeRotationY(facing).scale(new THREE.Vector3(scale, scale, scale)).setPosition(x, y, z));
    this.posing++;
    try { draw(); } finally { this.posing--; this.pose = before; }
    for (const b of this.solid.slice(from)) {
      const [ox, oz] = turn(b.x * scale, b.z * scale, facing);
      Object.assign(b, { x: x + ox, z: z + oz, rot: (b.rot ?? 0) + facing, w: b.w * scale, d: b.d * scale, y0: y + b.y0 * scale, y1: y + b.y1 * scale });
    }
    return this;
  }

  override light(at: Point, size: number, color: string): this {
    const p = new THREE.Vector3(...at).applyMatrix4(this.pose);
    return super.light([p.x, p.y, p.z], size, color);
  }

  // Collision only, between two heights.
  block(x: number, z: number, w: number, d: number, y0: number, y1: number, round = false): this { this.solid.push({ x, z, w, d, y0, y1, round }); return this; }

  // A wall from (x0, z0) to (x1, z1), with collision that follows its broken top and its openings.
  run(x0: number, z0: number, x1: number, z1: number, wall: Omit<Wall, 'long'> & { ivy?: number }): this {
    const long = Math.hypot(x1 - x0, z1 - z0), at = typeof wall.top === 'number' ? () => wall.top as number : wall.top, { holes = [], thick, ivy = 0 } = wall;
    return this.set((x0 + x1) / 2, 0, (z0 + z1) / 2, Math.atan2(-(z1 - z0), x1 - x0), () => {
      masonry(this, { mossy: 0.35, ...wall, long });
      const n = Math.max(1, Math.round(long / 1.2)), cuts = [...Array.from({ length: n + 1 }, (_, i) => -long / 2 + long * i / n), ...holes.flatMap(h => [h[0], h[1]])]
        .filter(u => Math.abs(u) <= long / 2 + 0.001).sort((p, q) => p - q);
      for (let i = 0; i + 1 < cuts.length; i++) {
        const w = cuts[i + 1] - cuts[i], u = (cuts[i] + cuts[i + 1]) / 2, top = at(u);
        if (w < 0.02 || top < 0.1) continue;
        let from = -3;
        for (const h of holes.filter(h => u > h[0] && u < h[1]).sort((p, q) => p[2] - q[2])) {
          if (h[2] > from + 0.05 && Math.min(h[2], top) > 0.05) this.block(u, 0, w + 0.02, thick, from, Math.min(h[2], top));
          from = h[3];
        }
        if (top > from + 0.05) this.block(u, 0, w + 0.02, thick, from, top);
      }
      // Ivy up its faces, in patches.
      for (let u = -long / 2 + 1; ivy && u < long / 2 - 1; u += 2.2) for (const s of [-1, 1]) {
        const high = Math.min(at(u), 9) * this.random(0.45, 1);
        if (high > 1 && this.random() < ivy) this.ivy(u, s * (thick / 2 + 0.06), this.random(1.6, 3), high, s);
      }
    });
  }

  // Ivy on a wall along x whose face is at z, looking towards s: thickest at the foot.
  ivy(x: number, z: number, wide: number, high: number, s = 1): this {
    const n = Math.round(wide * high * 9), sets = LEAVES.map((): number[] => []);
    for (let i = 0; i < n; i++) {
      const t = this.random() ** 1.35, y = t * high, half = wide / 2 * (1 - t * 0.65) * (0.8 + 0.2 * Math.sin(y * 3 + x));
      leaf(this, sets[i % sets.length], x + this.random(-half, half), y, z + s * this.random(0, 0.12), this.random(0.12, 0.24), s);
    }
    return this.leaves(sets);
  }

  // A creeper hanging down from (x, y, z), `long` metres.
  creeper(x: number, y: number, z: number, long: number): this {
    const sway = this.random(-0.3, 0.3), sets = LEAVES.map((): number[] => []);
    this.during(SEASON.always, () => this.limb(Array.from({ length: 4 }, (_, i): Point => [x + sway * Math.sin(i * 1.1), y - long * (1 - i / 3), z]), [0.02, 0.03, 0.03, 0.03], '#4a4a30', 3));
    for (let i = 0; i < long * 7; i++) leaf(this, sets[i % sets.length], x + sway * Math.sin(this.random(0, 3.3)) + this.random(-0.2, 0.2), y - this.random(0, long), z + this.random(-0.15, 0.15), this.random(0.12, 0.22), this.random() < 0.5 ? 1 : -1);
    return this.leaves(sets);
  }

  private leaves(sets: number[][]): this {
    return this.during(SEASON.always, () => sets.forEach((p, i) => {
      if (!p.length) return;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
      g.computeVertexNormals();
      this.add(g, LEAVES[i], 0.2);
    }));
  }

  tree(x: number, z: number, size: number, kind = this.random(), y = 0): this {
    const species = kind < 0.6 ? this.species[0] : this.species[this.species.length - 1];
    const at = new THREE.Vector3(x, y, z).applyMatrix4(this.pose);
    if (at.y < this.soil + 1 && (species === 'oak' || species === 'birch' || species === 'willow')) this.shedding.push({ x: at.x, z: at.z, species });
    this.posed([x, y - 0.15, z], [this.random(-0.06, 0.06), this.random(0, 6), this.random(-0.06, 0.06)], () => drawTree(this, species, size));
    return this.block(x, z, 0.8 * size, 0.8 * size, y - 3, y + 5, true);
  }

  // A low bush, or a sapling's worth of scrub.
  scrub(x: number, z: number, size: number, y = 0): this {
    for (let i = 0; i < 4; i++) this.during(SEASON.always, () => this.blob(x + this.random(-0.5, 0.5) * size, y + size * this.random(0.25, 0.5), z + this.random(-0.5, 0.5) * size, size * this.random(0.35, 0.6), size * this.random(0.3, 0.5), this.pick(LEAVES)));
    return this;
  }

  // A column of drums standing on y, `h` tall, or broken off at `left`, with its capital if it's whole.
  column(x: number, z: number, h: number, { r = 0.5, left = h, y = 0 }: { r?: number; left?: number; y?: number } = {}): this {
    stack(this, { x, z, w: r * 2.6, d: r * 2.6, y0: y - 0.3, y1: y + 0.35, stone: 2, course: [0.6, 0.7] });
    const drum = r * 2.4;
    for (let k = 0; 0.35 + k * drum < left - 0.1; k++) {
      const from = 0.35 + k * drum, t = from / h;
      this.drum(x + this.random(-0.04, 0.04) * r, y + from, z, r * (1 - t * 0.14), r * (0.99 - t * 0.14), Math.min(drum - 0.015, left - from), k % 3 === 1 ? OLD_BUFF : OLD_PALE, 12);
    }
    if (left >= h) this.box(x, y + h, z, r * 2.5, r * 0.7, r * 2.5, OLD_PALE, false);
    return this.block(x, z, r * 2.2, r * 2.2, y - 3, y + left + (left >= h ? r * 0.7 : 0), true);
  }

  // A column lying where it fell, from (x, z) along `facing`, its drums come apart.
  fallenColumn(x: number, z: number, facing: number, h: number, r = 0.5): this {
    return this.set(x, 0, z, facing, () => {
      const drum = r * 2.4;
      for (let k = 0, at = 0; at < h; k++, at += drum + this.random(0.02, 0.35)) {
        this.posed([this.random(-0.15, 0.15), r * 0.82, at + drum / 2], [Math.PI / 2, 0, this.random(-0.12, 0.12)], () => this.drum(0, -drum / 2, 0, r, r * 0.97, drum, k % 3 === 1 ? OLD_BUFF : OLD_PALE, 11));
      }
      this.block(0, h / 2, r * 1.9, h, -2, r * 1.6);
    });
  }

  // Stones in a heap, with collision enough that you walk round or over it.
  heap(x: number, z: number, r: number, high = 0.6): this {
    fallenStones(this, x, z, Math.round(r * r * 2.6) + 4, r, 1.5);
    for (let i = 0; i < r * 2; i++) this.rock(x + this.random(-0.4, 0.4) * r, high * 0.3, z + this.random(-0.4, 0.4) * r, r * this.random(0.25, 0.45), high * this.random(0.6, 1), r * this.random(0.25, 0.4), this.pick([OLD_BUFF, OLD_PALE, '#77746e']), 0.3, 1);
    if (this.random() < 0.5) this.scrub(x + this.random(-0.5, 0.5) * r, z + this.random(-0.5, 0.5) * r, this.random(0.5, 0.9));
    return this.block(x, z, r * 1.1, r * 1.1, -2, high * 0.9, true);
  }

  // Broken tiles scattered over a floor.
  tiles(x: number, z: number, w: number, d: number, count: number, y = 0): this {
    for (let i = 0; i < count; i++) this.posed([x + this.random(-w / 2, w / 2), y + 0.05, z + this.random(-d / 2, d / 2)], [this.random(-0.25, 0.25), this.random(0, 3), this.random(-0.25, 0.25)],
      () => this.add(new THREE.BoxGeometry(this.random(0.3, 0.8), 0.07, this.random(0.25, 0.5)), this.pick(TILES), 0.1));
    return this;
  }

  timber(from: Point, to: Point, thick = 0.11): this { beam(this, from, to, thick, TIMBER, 4); return this; }
}

// One leaf, a kite hanging point down on a face looking towards s along z.
function leaf(b: Builder, into: number[], x: number, y: number, z: number, size: number, s: number) {
  const a = b.random(-0.7, 0.7), c = Math.cos(a) * size, n = Math.sin(a) * size, out = s * size * b.random(0.1, 0.55);
  const top = [x + n * 0.5, y + c * 0.5, z], tip = [x - n, y - c, z + out], left = [x - c * 0.6, y + n * 0.6, z + out * 0.4], right = [x + c * 0.6, y - n * 0.6, z + out * 0.4];
  into.push(...top, ...left, ...tip, ...top, ...tip, ...right);
}

// How high something still stands along its length, given how high it was: down
// to `low` about each of `gaps`, [where, how far either side], and ragged elsewhere.
export function broken(b: Builder, long: number, full: number, low: number, gaps: [number, number][] = [], ragged = 0.25): Heights {
  const n = Math.max(2, Math.ceil(long / 2.2)), knots = Array.from({ length: n + 1 }, () => b.random(1 - ragged, 1));
  return u => {
    const t = Math.min(n - 0.001, Math.max(0, (u / long + 0.5) * n)), i = Math.floor(t);
    let h = full * (knots[i] + (knots[i + 1] - knots[i]) * (t - i));
    for (const [at, half] of gaps) {
      const near = Math.min(1, Math.max(0, (Math.abs(u - at) - half * 0.4) / half));
      h = Math.min(h, low + (h - low) * near);
    }
    return h;
  };
}
