// Ordinary trees: five species growing in stands that suit the ground, each
// tree shaded a little differently. Landmark trees are in landmarkShapes.ts.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { type Biome } from '../biomes';
import { createNoise2D } from 'simplex-noise';
import { type Terrain, type TerrainSample, METRES_PER_TILE } from './terrain';
import { createModelMaterial } from './environment';

const CELL = 16;         // tiles
const RADIUS = 7;        // cells in each direction
const PER_TILE: Partial<Record<Biome, number>> = { // average trees per tile, before density varies it
  forest: 1.2, swamp: 0.4, hills: 0.08, plains: 0.035, mountains: 0.06,
};
const MOST_PER_TILE = Math.max(...Object.values(PER_TILE));
const EDGE_MOIST = 0.07, EDGE_ELEV = 0.025; // how far past a biome's edge its trees straggle
const STEEPEST = 0.78;   // rise per metre beyond which no tree grows: about 38°
const NEAR_CELLS = 3;    // full detail within this many cells; simpler shapes beyond

function tinted(geo: THREE.BufferGeometry, hex: string): THREE.BufferGeometry {
  const c = new THREE.Color(hex), n = geo.getAttribute('position').count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(a, i * 3);
  geo.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return geo;
}

// The trunk comes first, and how many of the vertices are its is kept, so the
// shader can thicken it.
const merged = (...parts: THREE.BufferGeometry[]) => {
  const flat = parts.map(g => {
    const f = g.index ? g.toNonIndexed() : g;
    f.deleteAttribute('uv');
    return f;
  });
  const geo = mergeGeometries(flat)!;
  geo.userData.bark = flat[0].getAttribute('position').count;
  return geo;
};
const trunk = (h: number, r: number, hex: string) => tinted(new THREE.CylinderGeometry(r * 0.55, r, h + 0.6, 5).translate(0, h / 2 - 0.3, 0), hex);
const cone = (y: number, r: number, h: number, hex: string) => tinted(new THREE.ConeGeometry(r, h, 7).translate(0, y, 0), hex);
const clump = (x: number, y: number, z: number, r: number, h: number, hex: string, detail = 0) =>
  tinted(new THREE.IcosahedronGeometry(1, detail).rotateY(x * 3 + y).scale(r, h, r).translate(x, y, z), hex);

// Trunk radius at the base, metres, before each tree's own size.
const TRUNK: Record<string, number> = { pine: 0.28, spruce: 0.24, oak: 0.42, birch: 0.17, willow: 0.45 };
// Most bare trunk a grown tree adds below its crown, metres before its own
// size: pines are bare far up, spruces keep their low branches, willows droop.
// Only trees crowded in a wood shed their low branches: in the open they keep them.
const LIFT: Record<string, number> = { pine: 7, spruce: 3.5, oak: 2.5, birch: 3, willow: 1.5 };
const MOST_LIFT = Math.max(...Object.values(LIFT));
const CROWDED = { from: 0.15, to: 0.9 }; // trees per tile: from bare-trunked not at all, to fully
// How much thicker a trunk grows for each metre of lift, so tall ones aren't poles.
export const THICKEN = 0.05;
const YOUNG = 0.17; // share of trees still young, crowns low
// A tree is either young (0.5 to 0.8 of the model's size, no extra trunk) or
// grown (0.85 to 1.35, and from 40% to all of its species' lift, as crowded
// as it stands, 0 to 1).
const growth = (species: string, young: number, grow: number, tall: number, crowded: number) => young < YOUNG
  ? { size: 0.5 + grow * 0.3, lift: 0 }
  : { size: 0.85 + grow * 0.5, lift: LIFT[species] * (0.4 + 0.6 * tall) * crowded };

// Bases at the origin, 6 to 11 m tall before each tree's own size.
const SPECIES = {
  pine: merged(trunk(2.4, 0.28, '#6b5238'),
    cone(3.8, 2.1, 4.2, '#46703a'), cone(5.8, 1.6, 3.6, '#4f7c41'), cone(7.8, 1.0, 2.8, '#5a8a4a')),
  spruce: merged(trunk(1.6, 0.24, '#57432f'),
    cone(2.9, 1.6, 3.4, '#33593f'), cone(4.9, 1.3, 3.2, '#386146'), cone(6.8, 0.95, 3, '#3e6a4c'), cone(8.9, 0.6, 3, '#457453')),
  oak: merged(trunk(3.4, 0.42, '#5f4a35'),
    clump(0, 5.3, 0, 2.9, 2.3, '#5b8038', 1), clump(1.9, 4.4, 0.8, 1.7, 1.4, '#517532'), clump(-1.7, 4.6, 1, 1.8, 1.4, '#64893e'), clump(0.1, 4.5, -1.9, 1.8, 1.4, '#4d7030')),
  birch: merged(trunk(4.6, 0.17, '#d6d2c6'),
    clump(0, 6.3, 0, 1.6, 2.7, '#8aa84a', 1), clump(0.7, 4.7, 0.4, 1.1, 1.3, '#7e9c42'), clump(-0.6, 5.1, -0.5, 1.1, 1.4, '#95b254')),
  willow: merged(trunk(2.6, 0.45, '#5a5040'),
    clump(0, 4.4, 0, 2.6, 1.6, '#7d8f4e', 1),
    ...[0, 1, 2, 3, 4].map(i => clump(Math.cos(i * 1.257) * 2.1, 2.9, Math.sin(i * 1.257) * 2.1, 0.95, 2.1, i % 2 ? '#72854a' : '#879a58'))),
};
export type SpeciesId = keyof typeof SPECIES;
// A tree of a species, base at the origin, for things like landmarks that grow one.
export const treeShape = (species: SpeciesId) => SPECIES[species].clone();

// The same trees for far off, at a tenth of the triangles.
const FAR_SPECIES: Record<SpeciesId, THREE.BufferGeometry> = {
  pine: merged(trunk(2.4, 0.28, '#6b5238'), cone(5.4, 2, 8.2, '#4f7c41')),
  spruce: merged(trunk(1.6, 0.24, '#57432f'), cone(5.6, 1.55, 9.6, '#3a644a')),
  oak: merged(trunk(3.4, 0.42, '#5f4a35'), clump(0, 4.9, 0, 3.1, 2.4, '#58793a')),
  birch: merged(trunk(4.6, 0.17, '#d6d2c6'), clump(0, 5.9, 0, 1.7, 3, '#8aa84a')),
  willow: merged(trunk(2.6, 0.45, '#5a5040'), clump(0, 3.9, 0, 3, 2.2, '#7d8f4e')),
};
const SPECIES_IDS = Object.keys(SPECIES) as SpeciesId[];

/** Adjustable in the tuning panel; trees must be rebuilt after a change. */
export const treeTuning = {
  standSize: 200,     // tiles across a typical stand
  standStrength: 0.6, // how much the stand outweighs the ground; low gives neat bands by height and wetness
  strayRate: 0.1,     // share of trees that are the runner-up species instead
  densityRange: 0.7,  // 0: even cover; 0.7: from 0.3× to 1.7× the biome's average
  densitySize: 80,    // tiles across a thick or thin patch
};

// Slow drifts from -1 to 1 across the land, so that colours gather in groves.
const drift = (x: number, y: number, size: number) =>
  Math.sin(x / size + 1.7 * Math.sin(y / size * 0.7)) * Math.cos(y / size * 1.1 + 1.3 * Math.sin(x / size * 0.6));

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (a: number, b: number, v: number) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };

// How well each species suits a biome, on top of the ground itself.
const BIOME_BONUS: Partial<Record<Biome, Partial<Record<SpeciesId, number>>>> = {
  swamp: { willow: 1.1, oak: -0.2 },
  plains: { oak: 0.4, birch: 0.2 },
  hills: { pine: 0.2, birch: 0.1 },
  mountains: { spruce: 0.5, pine: 0.3, oak: -0.6, willow: -1 },
};

// How well each species suits the ground: willows by water, spruce high and
// cold, pine on dry ground, oak in moist lowland, birch on cool middle ground.
function groundScores(biome: Biome, elev: number, moist: number, wet: number): Record<SpeciesId, number> {
  const high = smooth(0.52, 0.68, elev), low = 1 - high;
  const damp = clamp01((moist - 0.45) / 0.4);
  const nearWater = clamp01(1 + wet / 0.8); // 1 at the water's edge, 0 a little way off
  const bonus = BIOME_BONUS[biome] ?? {};
  return {
    willow: 1.8 * nearWater * low + 0.2 * damp - 0.5 + (bonus.willow ?? 0),
    spruce: 1.1 * high + 0.15 * damp + (bonus.spruce ?? 0),
    pine: 0.55 * (1 - damp) + 0.3 * high + (bonus.pine ?? 0),
    oak: 0.5 * damp * low + 0.35 * low - 0.4 * high + (bonus.oak ?? 0),
    birch: 0.35 + 0.15 * clamp01(1 - Math.abs(elev - 0.56) / 0.1) + (bonus.birch ?? 0),
  };
}

// One slow noise field per species: where a species' field is highest, its stand grows.
const STAND_NOISE = SPECIES_IDS.map((_, i) => createNoise2D(rng(i + 1, 7919)));

// Thick and thin woods: a multiple of the biome's trees per tile, averaging 1.
const DENSITY_NOISE = createNoise2D(rng(0, 4241));
export function densityAt(x: number, y: number): number {
  const size = Math.max(1, treeTuning.densitySize);
  const n = DENSITY_NOISE(x / size, y / size) * 0.8 + DENSITY_NOISE(x / size * 3.3 + 50, y / size * 3.3) * 0.2;
  return Math.max(0, 1 + treeTuning.densityRange * n);
}

/**
 * The ground says which species can grow here, the stand field which of those
 * wins, and `stray` (0–1) lets a few trees be the runner-up. `jitter` (0–1)
 * blurs the edges between stands.
 */
export function speciesAt(biome: Biome, s: TerrainSample, x: number, y: number, stray: number, jitter: number): SpeciesId {
  const ground = groundScores(biome, s.elev, s.moist, s.wet);
  const size = Math.max(1, treeTuning.standSize);
  let best: SpeciesId = 'pine', second: SpeciesId = 'pine', bestScore = -Infinity, secondScore = -Infinity;
  SPECIES_IDS.forEach((id, i) => {
    const stand = STAND_NOISE[i](x / size, y / size) * 0.85 + STAND_NOISE[i](x / size * 3.1, y / size * 3.1) * 0.15;
    const own = (jitter * (i + 1) * 7.31) % 1; // a different blur for each species
    const score = ground[id] + treeTuning.standStrength * stand + (own - 0.5) * 0.15;
    if (score > bestScore) { second = best; secondScore = bestScore; best = id; bestScore = score; }
    else if (score > secondScore) { second = id; secondScore = score; }
  });
  return stray < treeTuning.strayRate && secondScore > -Infinity ? second : best;
}

// Each tree's own shade: lighter or darker, yellower or bluer.
function shadeAt(x: number, y: number, r: number, r2: number): THREE.Color {
  const light = 0.72 + r * 0.55 + drift(x, y, 31) * 0.12, warm = (r2 - 0.4) * 0.8 + drift(x + 90, y - 40, 27) * 0.35;
  return new THREE.Color(light * (1 + warm * 0.45), light * (1 + warm * 0.12), light * (1 - warm * 0.35));
}

function rng(cx: number, cy: number) {
  let s = (Math.imul(cx, 374761393) ^ Math.imul(cy, 668265263)) | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// A species' shape for one cell's trees, each with its own extra trunk: the
// shape's buffers are shared, only the lifts are the cell's own.
function lifted(shape: THREE.BufferGeometry, lifts: number[]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  if (!shape.userData.barkAttribute) {
    const bark = new Float32Array(shape.getAttribute('position').count);
    bark.fill(1, 0, shape.userData.bark);
    shape.userData.barkAttribute = new THREE.BufferAttribute(bark, 1);
  }
  for (const [name, attribute] of Object.entries(shape.attributes)) g.setAttribute(name, attribute);
  g.setAttribute('bark', shape.userData.barkAttribute);
  g.setAttribute('lift', new THREE.InstancedBufferAttribute(Float32Array.from(lifts), 1));
  if (!shape.boundingSphere) shape.computeBoundingSphere();
  g.boundingSphere = shape.boundingSphere!.clone();
  g.boundingSphere.center.y += MOST_LIFT / 2;
  g.boundingSphere.radius += MOST_LIFT / 2;
  return g;
}

interface Cell {
  near: THREE.InstancedMesh[]; far: THREE.InstancedMesh[];
  trunks: { x: number; y: number; r: number }[]; // tiles, and radius in metres
}

export class Trees {
  readonly group = new THREE.Group();
  private cells = new Map<string, Cell>();
  private material = createModelMaterial(1, false, true, THICKEN);

  // scale is the parent group's scale, undone per instance so trees keep their
  // real-world size whatever the terrain scale is.
  // isCleared marks ground to keep free of trees.
  constructor(private terrain: Terrain, private scale: THREE.Vector3, private isCleared: (x: number, y: number) => boolean) {}

  update(px: number, py: number, budgetMs: number) {
    const deadline = performance.now() + budgetMs;
    const pcx = Math.floor(px / CELL), pcy = Math.floor(py / CELL);
    for (const [key, cell] of this.cells) {
      const [cx, cy] = key.split(',').map(Number), d = Math.hypot(cx - pcx, cy - pcy);
      if (d > RADIUS + 1.5) {
        this.remove(cell);
        this.cells.delete(key);
        continue;
      }
      cell.near.forEach(m => { m.visible = d <= NEAR_CELLS; });
      cell.far.forEach(m => { m.visible = d > NEAR_CELLS; });
    }
    for (let r = 0; r <= RADIUS; r++) {
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r || Math.hypot(dx, dy) > RADIUS) continue;
        const key = `${pcx + dx},${pcy + dy}`;
        if (this.cells.has(key)) continue;
        const cell = this.build(pcx + dx, pcy + dy);
        cell.near.forEach(m => { m.visible = r <= NEAR_CELLS; });
        cell.far.forEach(m => { m.visible = r > NEAR_CELLS; });
        this.cells.set(key, cell);
        if (performance.now() > deadline) return;
      }
    }
  }

  // Whether a body of radius `body` metres at (x, y) in tiles would be inside
  // a trunk. Only trees already grown around the player count.
  blocks(x: number, y: number, body: number, metresPerTile: number): boolean {
    const cx = Math.floor(x / CELL), cy = Math.floor(y / CELL);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const cell = this.cells.get(`${cx + dx},${cy + dy}`);
      if (!cell) continue;
      for (const t of cell.trunks) {
        const reach = (t.r + body) / metresPerTile;
        if (Math.abs(t.x - x) < reach && Math.abs(t.y - y) < reach && Math.hypot(t.x - x, t.y - y) < reach) return true;
      }
    }
    return false;
  }

  // The trunks that would hide something `body` metres round at (x, y) from
  // (fromX, fromY), in tiles: how far each is from (x, y), in metres.
  between(x: number, y: number, fromX: number, fromY: number, body: number, metresPerTile: number): number[] {
    const dx = fromX - x, dy = fromY - y, length = Math.hypot(dx, dy) || 1e-6, found: number[] = [];
    const cell = (a: number, b: number) => [Math.floor((Math.min(a, b) - 0.5) / CELL), Math.floor((Math.max(a, b) + 0.5) / CELL)];
    const [x0, x1] = cell(x, fromX), [y0, y1] = cell(y, fromY);
    for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++) {
      for (const t of this.cells.get(`${cx},${cy}`)?.trunks ?? []) {
        const along = ((t.x - x) * dx + (t.y - y) * dy) / length;
        if (along <= 0 || along >= length) continue;
        if (Math.abs((t.x - x) * dy - (t.y - y) * dx) / length < (t.r + body) / metresPerTile) found.push(along * metresPerTile);
      }
    }
    return found;
  }

  // How many trees stand within `radius` tiles of (x, y). Only trees already
  // grown around the player count.
  countNear(x: number, y: number, radius: number): number {
    let count = 0;
    const span = Math.ceil(radius / CELL);
    const cx = Math.floor(x / CELL), cy = Math.floor(y / CELL);
    for (let dy = -span; dy <= span; dy++) for (let dx = -span; dx <= span; dx++) {
      const cell = this.cells.get(`${cx + dx},${cy + dy}`);
      if (cell) for (const t of cell.trunks) if (Math.hypot(t.x - x, t.y - y) < radius) count++;
    }
    return count;
  }

  clear() {
    for (const cell of this.cells.values()) this.remove(cell);
    this.cells.clear();
  }

  private remove(cell: Cell) {
    for (const mesh of [...cell.near, ...cell.far]) {
      this.group.remove(mesh);
      mesh.dispose();
      mesh.geometry.dispose(); // the cell's own, for its trees' lift; the shapes are shared
    }
  }

  // Two meshes, near and far, for each species growing in the cell.
  private build(cx: number, cy: number): Cell {
    const rand = rng(cx, cy), ages = rng(cx + 7331, cy - 2741); // how grown each tree is, drawn apart so where they stand stays as it was
    const stands = new Map<SpeciesId, { matrix: THREE.Matrix4; shade: THREE.Color; lift: number }[]>();
    const trunks: Cell['trunks'] = [];
    const inverse = new THREE.Matrix4().makeScale(1 / this.scale.x, 1 / this.scale.y, 1 / this.scale.z);
    const most = MOST_PER_TILE * (1 + treeTuning.densityRange);
    for (let n = 0; n < CELL * CELL * most; n++) {
      const x = rand() * CELL, y = rand() * CELL, keep = rand() * most, grow = rand(), turn = rand() * 6.283;
      const [a, b, c, d] = [rand(), rand(), rand(), rand()], wx = cx * CELL + x, wy = cy * CELL + y;
      const [young, tall] = [ages(), ages()];
      const density = densityAt(wx, wy);
      if (keep > MOST_PER_TILE * density) continue; // too thin here for any biome; skips sampling the ground
      const s = this.terrain.sample(wx, wy);
      if (s.wet > -0.2 || s.elev > 0.75) continue;
      // Nothing takes root on ground too steep to stand on.
      const rise = Math.hypot(this.terrain.sample(wx + 0.3, wy).height - s.height, this.terrain.sample(wx, wy + 0.3).height - s.height);
      if (rise > STEEPEST * 0.3 * METRES_PER_TILE) continue;
      // Each tree judges the ground with a little shift in moisture and
      // height, so woods thin out over a few hundred metres at their edge
      // rather than stopping at a line.
      const edge = rand(), shift = (edge - 0.5) * 2;
      const biome = this.terrain.biomeOf({ ...s, moist: s.moist + shift * EDGE_MOIST, elev: s.elev + shift * EDGE_ELEV });
      if (keep > (PER_TILE[biome] ?? 0) * density) continue;
      if (this.isCleared(wx, wy)) continue;
      const species = speciesAt(biome, s, wx, wy, a, b);
      if (!stands.has(species)) stands.set(species, []);
      // How crowded it stands: by the ground it's on, so stragglers past a wood's edge stand in the open.
      const crowding = (PER_TILE[this.terrain.biomeOf(s)] ?? 0) * density;
      const crowded = THREE.MathUtils.smoothstep(crowding, CROWDED.from, CROWDED.to);
      const { size, lift } = growth(species, young, grow, tall, crowded);
      trunks.push({ x: wx, y: wy, r: TRUNK[species] * size * (1 + lift * THICKEN) });
      stands.get(species)!.push({
        shade: shadeAt(wx, wy, c, d), lift,
        matrix: new THREE.Matrix4().makeTranslation(x, s.height, y).multiply(inverse)
          .multiply(new THREE.Matrix4().makeRotationY(turn))
          .multiply(new THREE.Matrix4().makeScale(size, size * (0.85 + c * 0.3), size)),
      });
    }
    const meshes = (shapes: Record<SpeciesId, THREE.BufferGeometry>) => [...stands].map(([species, trees]) => {
      const mesh = new THREE.InstancedMesh(lifted(shapes[species], trees.map(t => t.lift)), this.material, trees.length);
      trees.forEach(({ matrix, shade }, i) => { mesh.setMatrixAt(i, matrix); mesh.setColorAt(i, shade); });
      mesh.position.set(cx * CELL, 0, cy * CELL);
      this.group.add(mesh);
      return mesh;
    });
    return { near: meshes(SPECIES), far: meshes(FAR_SPECIES), trunks };
  }
}
