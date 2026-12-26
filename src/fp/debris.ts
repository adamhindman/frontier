// What lies about on the ground: boulders, stones and scree, fallen logs and
// limbs, stumps, mushrooms, driftwood. The same each time you pass. Boulders,
// logs and stumps are solid; you can step onto the lower ones. All of it stays
// well under two metres, so nobody takes it for a landmark in the directions.

import * as THREE from 'three';
import { createNoise2D } from 'simplex-noise';
import type { Biome } from '../biomes';
import { createModelMaterial } from './environment';
import { randomFrom } from './landmarks';
import { Builder } from './modelBuilder';
import { snowless } from './snowfall';
import { turn, type Block, type Solids } from './solids';
import { drawnHeight, smoothstep, type Terrain, type TerrainSample } from './terrain';

const CELL = 12;          // tiles
const FAR = 220, CLOSE = 95; // metres within which big and little things are drawn; the ground is at its finest to about 260
const BANK = -0.3;        // solid things keep this far (in `wet`) from water, off the ends of stepping stones

/** Adjustable in the tuning panel; clear after a change. */
export const debrisTuning = { amount: 1 };

const ROCK = '#736f65', BARK = '#5d4a37', CUT = '#b39a70', MOSS = '#5f7440', GREY_WOOD = '#a39a8a';

const build = (seed: string, draw: (b: Builder) => void) => { const b = new Builder(`debris:${seed}`); draw(b); return b.build().geometry; };

// A length of wood lying along x, its middle at the origin. Its thick end is cut or broken off flat.
function lying(b: Builder, long: number, r0: number, r1: number, bark: string, heart: string, y = r0 * 0.8, sides = 7) {
  b.posed([0, y, 0], [0, 0, -Math.PI / 2], () => {
    const bow = r0 * 0.3;
    b.limb([[0, -long / 2, 0], [bow, 0, bow], [0, long / 2, 0]], [r0, (r0 + r1) / 2, r1], bark, sides, 0.15);
    b.drum(0, -long / 2 - 0.02, 0, r0 * 0.86, r0 * 0.86, 0.03, heart, sides);
  });
}
const rocks = (seed: string, n: number, spread: number, small: number, big: number, flat: number) => build(seed, b => {
  for (let i = 0; i < n; i++) {
    const a = i * 2.4, d = spread * Math.sqrt(b.random()), r = b.random(small, big);
    b.rock(Math.cos(a) * d, r * flat * 0.3, Math.sin(a) * d, r * b.random(0.8, 1.3), r * flat, r * b.random(0.7, 1.1), ROCK, 0.22, 0);
  }
});
/** How many brown caps grow in a patch: they're good to eat, and can be picked. */
export const CAPS_IN_PATCH = 8;
function mushrooms(seed: string, cap: string, n: number) {
  return build(seed, b => {
    for (let i = 0; i < n; i++) {
      const a = i * 2.4, d = 0.22 * Math.sqrt(b.random()), x = Math.cos(a) * d, z = Math.sin(a) * d, h = b.random(0.08, 0.17), r = h * b.random(0.4, 0.6);
      b.drum(x, -0.03, z, 0.016, 0.013, h + 0.03, '#d9cfb8', 5);
      b.drum(x, h, z, r, r * 0.35, r * 0.6, cap, 7);
    }
  });
}

interface Kind {
  shape: THREE.BufferGeometry;
  size: [number, number];      // the least and most it's scaled by
  far?: boolean;               // worth drawing from far off
  long?: number;               // metres from end to end, for what lies along the ground
  solid?: { w: number; d: number; top: number };
  stone?: boolean;             // takes on some of the ground's colour
}
const KINDS = {
  boulder: {
    shape: build('boulder', b => b.rock(0, 0.3, 0, 1, 0.75, 0.82, ROCK, 0.17)),
    size: [0.35, 1.3], far: true, stone: true, solid: { w: 1.6, d: 1.3, top: 0.95 },
  },
  slab: {
    shape: build('slab', b => {
      b.posed([0, 0.2, 0], [0.2, 0, 0.35], () => b.rock(0, 0, 0, 1.15, 0.42, 0.85, ROCK, 0.16));
      b.rock(0.95, 0.05, 0.5, 0.35, 0.28, 0.3, ROCK, 0.2, 0);
    }),
    size: [0.4, 1.3], far: true, stone: true, solid: { w: 1.8, d: 1.2, top: 0.5 },
  },
  stones: { shape: rocks('stones', 5, 0.7, 0.07, 0.22, 0.7), size: [0.6, 1.3], stone: true },
  scree: { shape: rocks('scree', 11, 1.5, 0.08, 0.32, 0.5), size: [0.7, 1.5], stone: true },
  log: {
    shape: build('log', b => {
      lying(b, 4.4, 0.3, 0.2, BARK, CUT);
      b.limb([[0.7, 0.35, 0.1], [0.95, 0.8, 0.3]], [0.09, 0.05], BARK, 5);
      b.limb([[-0.5, 0.25, -0.2], [-0.4, 0.4, -0.65]], [0.08, 0.05], BARK, 5);
      for (const x of [-1.5, -0.2, 1.2]) b.blob(x + b.random(-0.3, 0.3), 0.42, b.random(-0.06, 0.06), 0.3, 0.11, MOSS);
    }),
    size: [0.7, 1.25], far: true, long: 4.4, solid: { w: 4.4, d: 0.5, top: 0.48 },
  },
  stump: {
    shape: build('stump', b => {
      b.limb([[0, -0.3, 0], [0, 0.08, 0], [0, 0.5, 0]], [0.52, 0.36, 0.3], BARK, 8, 0.14, { cap: 0 });
      b.drum(0, 0.5, 0, 0.27, 0.27, 0.025, CUT, 8);
      for (let i = 0; i < 4; i++) {
        const a = i * 1.6 + b.random(0, 0.5), c = Math.cos(a), s = Math.sin(a);
        b.limb([[c * 0.25, 0.14, s * 0.25], [c * 0.75, -0.08, s * 0.75]], [0.12, 0.05], BARK, 5);
      }
      b.blob(0.22, 0.28, 0.2, 0.16, 0.13, MOSS);
    }),
    size: [0.7, 1.5], far: true, solid: { w: 0.6, d: 0.6, top: 0.52 },
  },
  limb: {
    shape: build('limb', b => {
      lying(b, 2.2, 0.07, 0.025, BARK, CUT, 0.06, 5);
      for (const [x, z, long] of [[-0.2, 1, 0.7], [0.3, -1, 0.6], [0.65, 1, 0.4]]) {
        b.limb([[x, 0.06, 0], [x + long * 0.7, 0.16, z * long * 0.6]], [0.035, 0.012], BARK, 4);
      }
    }),
    size: [0.6, 1.5], long: 2.2,
  },
  driftwood: {
    shape: build('driftwood', b => {
      lying(b, 2.8, 0.14, 0.05, GREY_WOOD, '#8d8473', 0.1, 6);
      b.limb([[-0.4, 0.12, 0], [0.1, 0.5, 0.35]], [0.07, 0.025], GREY_WOOD, 5);
      b.limb([[0.5, 0.1, 0], [1, 0.28, -0.45]], [0.05, 0.02], GREY_WOOD, 5);
    }),
    size: [0.6, 1.4], long: 2.8,
  },
  brown_caps: { shape: mushrooms('brown', '#a5713f', CAPS_IN_PATCH), size: [0.7, 1.3] },
  red_caps: { shape: mushrooms('red', '#b8392a', 5), size: [0.8, 1.5] },
} satisfies Record<string, Kind>;
export type DebrisId = keyof typeof KINDS;
const kindOf = (id: DebrisId): Kind => KINDS[id];

// How many to a tile (36 square metres), where they're neither thick nor thin.
const COVER: Partial<Record<Biome, Partial<Record<DebrisId, number>>>> = {
  plains:    { boulder: 0.006, stones: 0.025, limb: 0.006 },
  forest:    { boulder: 0.01, stones: 0.025, log: 0.045, stump: 0.045, limb: 0.14, brown_caps: 0.06, red_caps: 0.035 },
  swamp:     { log: 0.02, stump: 0.02, limb: 0.06, brown_caps: 0.03 },
  hills:     { boulder: 0.03, slab: 0.015, stones: 0.09, limb: 0.01 },
  mountains: { boulder: 0.07, slab: 0.06, stones: 0.12, scree: 0.14 },
  desert:    { boulder: 0.008, slab: 0.012, stones: 0.05, scree: 0.02 },
  beach:     { stones: 0.06, driftwood: 0.035 },
  snow:      { boulder: 0.025, slab: 0.015 },
};
// The share still to be seen when snow lies. What you can bump into always is.
const ABOVE_SNOW: Partial<Record<DebrisId, number>> = { stones: 0.25, scree: 0.5, limb: 0.5, brown_caps: 0, red_caps: 0 };
const STONY = new Set<DebrisId>(['boulder', 'slab', 'stones', 'scree']);
const noise = createNoise2D(randomFrom('debris'));

// How many of each lie to a tile at a spot. slope is rise over run.
export function debrisAt(terrain: Terrain, s: TerrainSample, x: number, y: number, slope: number): Partial<Record<DebrisId, number>> {
  if (s.wet > -0.04) return {};
  // Rocks gather in fields, and below steep ground; wood lies more evenly.
  const rocky = 2.6 * smoothstep(0.1, 0.75, noise(x / 22, y / 22)) + 0.25 + 1.5 * smoothstep(0.25, 0.6, slope);
  const woody = 1 + 0.7 * noise(x / 15 + 60, y / 15);
  const out: Partial<Record<DebrisId, number>> = {};
  for (const [id, n] of Object.entries(COVER[terrain.biomeOf(s)] ?? {}) as [DebrisId, number][]) {
    if (kindOf(id).solid && s.wet > BANK) continue;
    out[id] = n * (STONY.has(id) ? rocky : woody) * debrisTuning.amount;
  }
  return out;
}

interface Cell { meshes: { mesh: THREE.InstancedMesh; far: boolean; tiles: string[] }[] } // tiles: the one each thing in the mesh lies in
/** A patch of brown caps: which it is of those in its mesh, and the tile it grows in. */
export interface Patch { mesh: THREE.InstancedMesh; tiles: string[]; index: number }

export class Debris {
  readonly group = new THREE.Group();
  private cells = new Map<string, Cell>();
  private material = createModelMaterial(2.2, false, false, 0, false, { from: 0.45, full: 0.8, most: 0.95 });
  private desertMaterial = createModelMaterial(2.2); // where no snow lies
  snowy = false; // whether snow lies: what's already laid out keeps as it was till cleared
  isPicked: (tile: string) => boolean = () => false; // whether the brown caps in a tile have been picked, and not grown back

  // isClear says whether a circle, in tiles, is free for something to lie in.
  constructor(
    private terrain: Terrain,
    private solids: Solids,
    private groundColor: (s: TerrainSample) => THREE.Color,
    private isClear: (x: number, y: number, radius: number) => boolean,
  ) {}

  // (px, py) in tiles.
  update(px: number, py: number, metresPerTile: number, verticalScale: number, budgetMs: number) {
    const deadline = performance.now() + budgetMs, far = FAR / metresPerTile, close = CLOSE / metresPerTile;
    const away = (cx: number, cy: number) =>
      Math.hypot(Math.max(cx * CELL - px, 0, px - (cx + 1) * CELL), Math.max(cy * CELL - py, 0, py - (cy + 1) * CELL));
    for (const [key, cell] of this.cells) {
      const [cx, cy] = key.split(',').map(Number), d = away(cx, cy);
      if (d > far + CELL) { this.remove(key, cell); continue; }
      for (const m of cell.meshes) m.mesh.visible = d < (m.far ? far : close);
    }
    const span = Math.ceil(far / CELL), pcx = Math.floor(px / CELL), pcy = Math.floor(py / CELL);
    const missing: { cx: number; cy: number; d: number }[] = [];
    for (let cy = pcy - span; cy <= pcy + span; cy++) for (let cx = pcx - span; cx <= pcx + span; cx++) {
      const d = away(cx, cy);
      if (d < far && !this.cells.has(`${cx},${cy}`)) missing.push({ cx, cy, d });
    }
    missing.sort((a, b) => a.d - b.d);
    for (const { cx, cy, d } of missing) {
      const cell = this.scatter(cx, cy, metresPerTile, verticalScale);
      for (const m of cell.meshes) m.mesh.visible = d < (m.far ? far : close);
      this.cells.set(`${cx},${cy}`, cell);
      if (performance.now() > deadline) return;
    }
  }

  // Lays out afresh what's within a radius of a spot, in tiles, when something
  // has been put down there that it should keep clear of.
  relay(x: number, y: number, radius: number) {
    for (const [key, cell] of this.cells) {
      const [cx, cy] = key.split(',').map(Number);
      if (x + radius > cx * CELL && x - radius < (cx + 1) * CELL && y + radius > cy * CELL && y - radius < (cy + 1) * CELL) this.remove(key, cell);
    }
  }

  clear() { for (const [key, cell] of this.cells) this.remove(key, cell); }

  // The nearest patch of brown caps along a ray, within `far` metres.
  patchUnder(ray: THREE.Ray, far: number): Patch | null {
    const matrix = new THREE.Matrix4(), round = new THREE.Sphere(), hit = new THREE.Vector3();
    let found: Patch | null = null, nearest = far;
    for (const { meshes } of this.cells.values()) for (const { mesh, tiles } of meshes) {
      if (mesh.name !== 'brown_caps' || !mesh.visible) continue;
      for (let index = 0; index < mesh.count; index++) {
        mesh.getMatrixAt(index, matrix);
        const scale = matrix.getMaxScaleOnAxis();
        round.center.setFromMatrixPosition(matrix).add(mesh.position).y += 0.08 * scale;
        round.radius = 0.28 * scale;
        if (!ray.intersectSphere(round, hit)) continue;
        const d = hit.distanceTo(ray.origin);
        if (d < nearest) { nearest = d; found = { mesh, tiles, index }; }
      }
    }
    return found;
  }

  // Takes a patch away, and says which tile it grew in. The last in its mesh takes its place there.
  pick({ mesh, tiles, index }: Patch): string {
    const tile = tiles[index], last = mesh.count - 1, matrix = new THREE.Matrix4(), tint = new THREE.Color();
    mesh.getMatrixAt(last, matrix); mesh.setMatrixAt(index, matrix);
    mesh.getColorAt(last, tint); mesh.setColorAt(index, tint);
    mesh.instanceMatrix.needsUpdate = mesh.instanceColor!.needsUpdate = true;
    tiles[index] = tiles[last];
    tiles.pop();
    mesh.count = last;
    return tile;
  }

  private remove(key: string, cell: Cell) {
    for (const { mesh } of cell.meshes) { this.group.remove(mesh); mesh.dispose(); }
    this.solids.remove(`debris:${key}`);
    this.cells.delete(key);
  }

  private scatter(cx: number, cy: number, m: number, vs: number): Cell {
    const rand = randomFrom(`debris:${cx}:${cy}`), x0 = cx * CELL, y0 = cy * CELL;
    const placed = new Map<string, { id: DebrisId; bare: boolean; matrices: THREE.Matrix4[]; tints: THREE.Color[]; tiles: string[] }>(), blocks: Block[] = [];
    const drawn = drawnHeight(this.terrain), height = (x: number, y: number) => drawn(x, y) * vs;
    const up = new THREE.Vector3(0, 1, 0), normal = new THREE.Vector3(), tilt = new THREE.Quaternion(), spin = new THREE.Quaternion();
    for (let j = 0; j < CELL; j++) for (let i = 0; i < CELL; i++) {
      const x = x0 + i + rand(), y = y0 + j + rand(), rot = rand() * Math.PI * 2, big = rand() ** 2, light = rand();
      let left = rand();
      const s = this.terrain.sample(x, y);
      if (s.wet > -0.04) continue;
      const dx = (height(x + 0.2, y) - height(x - 0.2, y)) / (0.4 * m), dy = (height(x, y + 0.2) - height(x, y - 0.2)) / (0.4 * m);
      const slope = Math.hypot(dx, dy);
      let id: DebrisId | null = null;
      for (const [kind, n] of Object.entries(debrisAt(this.terrain, s, x, y, slope)) as [DebrisId, number][]) {
        if ((left -= n) < 0) { id = kind; break; }
      }
      if (!id || slope > 1.1) continue;
      const tile = `${x0 + i},${y0 + j}`;
      if (id === 'brown_caps' && this.isPicked(tile)) continue;
      const bare = snowless(this.terrain, s) > 0.5;
      if (this.snowy && !bare && light >= (ABOVE_SNOW[id] ?? 1)) continue; // buried
      const { size: [least, most], long = 0, solid, stone } = kindOf(id), scale = least + (most - least) * big;
      const half = long * scale / 2;
      if (!this.isClear(x, y, Math.max(half, 0.5 * scale) / m)) continue;

      // Long things lie from end to end along the ground; the rest lean with it a little.
      let at = height(x, y);
      if (long) {
        const [ex, ez] = turn(half, 0, rot), a = height(x - ex / m, y - ez / m), b = height(x + ex / m, y + ez / m);
        if (Math.abs(at - (a + b) / 2) > 0.18) continue; // over a hump or a hollow it would hang in the air
        at = (a + b) / 2;
        const pitch = Math.atan2(b - a, half * 2);
        spin.setFromAxisAngle(up, rot).multiply(tilt.setFromAxisAngle(new THREE.Vector3(0, 0, 1), pitch));
      } else {
        normal.set(-dx, 1 / 0.6, -dy).normalize();
        spin.setFromAxisAngle(up, rot).premultiply(tilt.setFromUnitVectors(up, normal));
      }
      const key = `${id}:${bare}`;
      if (!placed.has(key)) placed.set(key, { id, bare, matrices: [], tints: [], tiles: [] });
      const { matrices, tints, tiles } = placed.get(key)!;
      tiles.push(tile);
      matrices.push(new THREE.Matrix4().compose(new THREE.Vector3((x - x0) * m, at, (y - y0) * m), spin, new THREE.Vector3(scale, scale, scale)));
      const tint = new THREE.Color().setScalar(0.8 + light * 0.4);
      if (stone) {
        // Dusted with what's around it: sand, earth or snow.
        const g = this.groundColor(s), most = Math.max(g.r, g.g, g.b, 0.01);
        tint.lerp(new THREE.Color(g.r / most, g.g / most, g.b / most), 0.3);
        if (this.terrain.biomeOf(s) === 'snow') tint.multiplyScalar(1.7);
      }
      tints.push(tint);

      if (solid) {
        // Logs in three lengths, so that they follow a slope.
        const parts = long ? 3 : 1, w = solid.w * scale / parts;
        for (let k = 0; k < parts; k++) {
          const [ox, oz] = turn((k - (parts - 1) / 2) * w, 0, rot), px = x * m + ox, pz = y * m + oz, ground = long ? height(px / m, pz / m) : at;
          blocks.push({ x: px, z: pz, rot, w, d: solid.d * scale, y0: ground - 1, y1: ground + solid.top * scale });
        }
      }
    }
    if (blocks.length) this.solids.add(`debris:${cx},${cy}`, (x0 + CELL / 2) * m, (y0 + CELL / 2) * m, blocks);
    return {
      meshes: [...placed.values()].map(({ id, bare, matrices, tints, tiles }) => {
        const mesh = new THREE.InstancedMesh(kindOf(id).shape, bare ? this.desertMaterial : this.material, matrices.length);
        matrices.forEach((matrix, i) => { mesh.setMatrixAt(i, matrix); mesh.setColorAt(i, tints[i]); });
        mesh.name = id;
        mesh.position.set(x0 * m, 0, y0 * m);
        mesh.computeBoundingSphere();
        this.group.add(mesh);
        return { mesh, far: !!kindOf(id).far, tiles };
      }),
    };
  }
}
