// Puts a model together from coloured parts, in metres with the base at the
// origin and the front facing +z. Models are drawn double-sided.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { randomFrom } from './landmarks';
import type { Block } from './solids';

export type Point = [number, number, number];
export type LocalBlock = Omit<Block, 'rot'> & { rot?: number };
export interface Light { at: Point; size: number; color: string; warms?: boolean } // a halo, brightest after dark; `warms` if it's a fire you can warm yourself by
export interface Model {
  geometry: THREE.BufferGeometry;
  solid: LocalBlock[];
  lights: Light[];
  plume: 'smoke' | 'steam' | null;
  loose?: Loose[];
}
// A piece that only lies on the ground (Builder.loose): its corners in the
// geometry, its blocks, and its middle. A long one leans as the ground does over `reach` metres
// either way.
export interface Loose { from: number; to: number; blocks: LocalBlock[]; x: number; z: number; reach: number }

// A model with its loose pieces lying on the ground as it is there: ground(x, z)
// is its height above that under the model's middle, in the model's own frame.
export function settled(model: Model, ground: (x: number, z: number) => number): Model {
  if (!model.loose?.length) return model;
  const geometry = model.geometry.clone(), at = geometry.getAttribute('position'), moved = new Map<LocalBlock, LocalBlock>();
  for (const { from, to, blocks, x, z, reach: r } of model.loose) {
    const h = ground(x, z), east = r && (ground(x + r, z) - ground(x - r, z)) / (2 * r), south = r && (ground(x, z + r) - ground(x, z - r)) / (2 * r);
    const drop = (px: number, pz: number) => h + east * (px - x) + south * (pz - z);
    for (let i = from; i < to; i++) at.setY(i, at.getY(i) + drop(at.getX(i), at.getZ(i)));
    for (const b of blocks) { const d = r ? drop(b.x, b.z) : ground(b.x, b.z); moved.set(b, { ...b, y0: b.y0 + d, y1: b.y1 + d }); }
  }
  geometry.boundingBox = geometry.boundingSphere = null;
  return { ...model, geometry, solid: model.solid.map(b => moved.get(b) ?? b) };
}

export class Builder {
  plume: Model['plume'] = null;
  part = 0; // which moving part what's added next belongs to, for animals (animalModels.ts); 0 for anything rigid
  paint = 0; // for animals, 1 if what's added next is coat, 2 if mane, tail or lower legs, recoloured per animal; 0 kept as is
  readonly solid: LocalBlock[] = [];
  private parts: THREE.BufferGeometry[] = [];
  private season = 0;
  private seasonal = new Map<number, number>(); // the SEASON of each part that has one
  private lights: Light[] = [];
  private lying: { parts: [number, number]; blocks: LocalBlock[]; reach: number }[] = [];
  protected pose = new THREE.Matrix4();
  protected posing = 0; // how deep inside posed(): at 0, the pose is the identity and needn't be applied
  private rand: () => number;
  constructor(seed: string) { this.rand = randomFrom(seed); }

  get isEmpty() { return this.parts.length === 0; }

  random(a = 0, b = 1) { return a + this.rand() * (b - a); }

  // glow is how strongly it shines by its own light, 0 to 1.
  add(geo: THREE.BufferGeometry, hex: string, varied = 0.12, glow = 0): this {
    const g = geo.index ? geo.toNonIndexed() : geo;
    g.deleteAttribute('uv');
    const { r, g: green, b } = shared(hex), n = g.getAttribute('position').count;
    const colors = new Float32Array(n * 3);
    // Shade each face a little differently, so large shapes don't look like plastic.
    for (let i = 0; i < n; i += 3) {
      const k = 1 + (this.rand() - 0.5) * 2 * varied;
      for (let j = i * 3, end = Math.min(n, i + 3) * 3; j < end; j += 3) { colors[j] = r * k; colors[j + 1] = green * k; colors[j + 2] = b * k; }
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    g.setAttribute('glow', new THREE.BufferAttribute(new Float32Array(n).fill(glow), 1));
    g.setAttribute('part', new THREE.BufferAttribute(new Float32Array(n).fill(this.part), 1));
    g.setAttribute('paint', new THREE.BufferAttribute(new Float32Array(n).fill(this.paint), 1));
    if (this.season) this.seasonal.set(this.parts.length, this.season);
    this.parts.push(this.posing ? g.applyMatrix4(this.pose) : g);
    return this;
  }

  // A shape already coloured, such as one of the ordinary trees, kept as it is.
  addColored(geo: THREE.BufferGeometry): this {
    const g = geo.index ? geo.toNonIndexed() : geo;
    if (g.getAttribute('uv')) g.deleteAttribute('uv');
    if (this.season) this.seasonal.set(this.parts.length, this.season);
    g.setAttribute('glow', new THREE.BufferAttribute(new Float32Array(g.getAttribute('position').count), 1));
    g.setAttribute('part', new THREE.BufferAttribute(new Float32Array(g.getAttribute('position').count).fill(this.part), 1));
    g.setAttribute('paint', new THREE.BufferAttribute(new Float32Array(g.getAttribute('position').count).fill(this.paint), 1));
    this.parts.push(this.posing ? g.applyMatrix4(this.pose) : g);
    return this;
  }

  // Gives everything drawn inside a SEASON.
  during(season: number, draw: () => void): this {
    const before = this.season;
    this.season = season;
    try { draw(); } finally { this.season = before; }
    return this;
  }

  // Everything drawn inside only lies on the ground, so where that slopes each
  // part of it settles by itself (`settled`), and its blocks too. With `reach`,
  // it's all one long piece instead, lying along the slope.
  loose(draw: () => void, reach = 0): this {
    const part = this.parts.length, block = this.solid.length;
    draw();
    const blocks = this.solid.slice(block);
    if (reach) this.lying.push({ parts: [part, this.parts.length], blocks, reach });
    else for (let i = part; i < this.parts.length; i++) this.lying.push({ parts: [i, i + 1], blocks: i === part ? blocks : [], reach });
    return this;
  }

  // Moves and tilts (radians) everything drawn inside. Not for collision blocks.
  posed(at: Point, tilt: Point, draw: () => void): this {
    const before = this.pose;
    this.pose = before.clone().multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...tilt)).setPosition(...at));
    this.posing++;
    try { draw(); } finally { this.posing--; this.pose = before; }
    return this;
  }

  // A tapering, irregular trunk or pillar following points, with a radius at each.
  limb(points: [number, number, number][], radii: number[], hex: string, sides = 7, rough = 0, { cap = 0.5, glow = 0 } = {}): this {
    const positions: number[] = [];
    const rings = points.map(([x, y, z], i) => Array.from({ length: sides }, (_, k) => {
      const a = k / sides * Math.PI * 2, r = radii[i] * (1 + (this.rand() - 0.5) * rough);
      return [x + Math.cos(a) * r, y + (this.rand() - 0.5) * rough * radii[i] * 0.6, z + Math.sin(a) * r];
    }));
    for (let i = 0; i + 1 < rings.length; i++) for (let k = 0; k < sides; k++) {
      const a = rings[i][k], b = rings[i][(k + 1) % sides], c = rings[i + 1][k], d = rings[i + 1][(k + 1) % sides];
      positions.push(...a, ...c, ...b, ...b, ...c, ...d);
    }
    const top = rings[rings.length - 1], tip = points[points.length - 1];
    for (let k = 0; k < sides; k++) positions.push(...top[k], tip[0], tip[1] + radii[radii.length - 1] * cap, tip[2], ...top[(k + 1) % sides]);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    g.computeVertexNormals();
    return this.add(g, hex, 0.12, glow);
  }

  box(x: number, y0: number, z: number, w: number, h: number, d: number, hex: string, solid = true): this {
    if (solid) this.solid.push({ x, z, w, d, y0, y1: y0 + h });
    return this.add(new THREE.BoxGeometry(w, h, d).translate(x, y0 + h / 2, z), hex);
  }

  // An upright cylinder, or a cone or prism.
  drum(x: number, y0: number, z: number, r0: number, r1: number, h: number, hex: string, sides = 12, glow = 0): this {
    return this.add(new THREE.CylinderGeometry(r1, r0, h, sides).translate(x, y0 + h / 2, z), hex, 0.14, glow);
  }

  // Smooth and round, for foliage.
  blob(x: number, y: number, z: number, rx: number, ry: number, hex: string, glow = 0): this {
    return this.add(new THREE.IcosahedronGeometry(1, 1).scale(rx, ry, rx).translate(x, y, z), hex, 0.18, glow);
  }

  // Lumpy, for boulders.
  rock(x: number, y: number, z: number, rx: number, ry: number, rz: number, hex: string, rough = 0.2, detail = 1): this {
    const { geometry, corner, corners } = ball(detail), g = geometry.clone(), p = g.getAttribute('position'), a = p.array as Float32Array;
    // Pushed in or out the same for every face that shares a corner, in the order the corners first come.
    const push = new Float64Array(corners);
    for (let c = 0; c < corners; c++) push[c] = 1 + (this.rand() - 0.5) * 2 * rough;
    for (let i = 0; i < p.count; i++) {
      const k = push[corner[i]];
      a[i * 3] *= k; a[i * 3 + 1] *= k; a[i * 3 + 2] *= k;
    }
    return this.add(g.scale(rx, ry, rz).translate(x, y, z), hex, 0.16);
  }

  // A skin stretched over a series of outlines with the same number of points.
  loft(rings: Point[][], hex: string, varied = 0.15, glow = 0): this {
    const positions: number[] = [];
    for (let i = 0; i + 1 < rings.length; i++) for (let k = 0; k + 1 < rings[i].length; k++) {
      const a = rings[i][k], b = rings[i][k + 1], c = rings[i + 1][k], d = rings[i + 1][k + 1];
      positions.push(...a, ...c, ...b, ...b, ...c, ...d);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    g.computeVertexNormals();
    return this.add(g, hex, varied, glow);
  }

  // Collision only.
  wall(x: number, z: number, w: number, d: number, y1: number) { this.solid.push({ x, z, w, d, y0: -8, y1 }); return this; }

  light(at: Point, size: number, color: string, warms = false) { this.lights.push({ at, size, color, warms }); return this; }

  build(): Model {
    const geometry = mergeGeometries(this.parts)!;
    if (this.seasonal.size) {
      const season = new Float32Array(geometry.getAttribute('position').count);
      let at = 0;
      this.parts.forEach((g, i) => { const n = g.getAttribute('position').count; season.fill(this.seasonal.get(i) ?? 0, at, at += n); });
      geometry.setAttribute('season', new THREE.BufferAttribute(season, 1));
    }
    return { geometry, solid: this.solid, lights: this.lights, plume: this.plume, ...(this.lying.length ? { loose: this.settling() } : {}) };
  }

  private settling(): Loose[] {
    const starts = [0];
    for (const g of this.parts) starts.push(starts[starts.length - 1] + g.getAttribute('position').count);
    return this.lying.map(({ parts: [first, end], blocks, reach }) => {
      const box = new THREE.Box3();
      for (const g of this.parts.slice(first, end)) { g.computeBoundingBox(); box.union(g.boundingBox!); }
      const middle = box.getCenter(new THREE.Vector3());
      return { from: starts[first], to: starts[end], blocks, x: middle.x, z: middle.z, reach };
    });
  }
}

// What the seasons make of a part of a model, as an attribute `season` that only
// materials with `leaves` heed (environment.ts). Trees show till their leaves
// fall (leafy, turning first), once they have (bare), or always, and shelter
// nothing. Snow is kept off what's swept.
export const SEASON = { leafy: 1, bare: 2, always: 3, swept: 4 };

// Each colour, worked out once. Not to be changed.
const COLORS = new Map<string, THREE.Color>();
function shared(hex: string): THREE.Color {
  let c = COLORS.get(hex);
  if (!c) COLORS.set(hex, c = new THREE.Color(hex));
  return c;
}

// A unit ball for rock(), and which of its corners each vertex is at, numbered as they first come.
const BALLS = new Map<number, { geometry: THREE.BufferGeometry; corner: Uint16Array; corners: number }>();
function ball(detail: number) {
  let b = BALLS.get(detail);
  if (!b) {
    const geometry = new THREE.IcosahedronGeometry(1, detail), p = geometry.getAttribute('position');
    const seen = new Map<string, number>(), corner = new Uint16Array(p.count);
    for (let i = 0; i < p.count; i++) {
      const key = [p.getX(i), p.getY(i), p.getZ(i)].map(v => v.toFixed(2)).join();
      if (!seen.has(key)) seen.set(key, seen.size);
      corner[i] = seen.get(key)!;
    }
    BALLS.set(detail, b = { geometry, corner, corners: seen.size });
  }
  return b;
}
