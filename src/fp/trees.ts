// Ordinary trees: five species that gather in groves, each tree shaded a little
// differently. Landmark trees are in landmarkShapes.ts.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { type Biome } from '../biomes';
import { type Terrain } from './terrain';
import { createModelMaterial } from './environment';

const CELL = 16;         // tiles
const RADIUS = 7;        // cells in each direction
const PER_TILE: Partial<Record<Biome, number>> = { // trees per tile, at most MAX_PER_TILE
  forest: 1.2, swamp: 0.4, hills: 0.08, plains: 0.035, mountains: 0.06,
};
const MAX_PER_TILE = 1.2;
const NEAR_CELLS = 3;    // full detail within this many cells; simpler shapes beyond

function tinted(geo: THREE.BufferGeometry, hex: string): THREE.BufferGeometry {
  const c = new THREE.Color(hex), n = geo.getAttribute('position').count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(a, i * 3);
  geo.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return geo;
}

const merged = (...parts: THREE.BufferGeometry[]) => mergeGeometries(parts.map(g => {
  const flat = g.index ? g.toNonIndexed() : g;
  flat.deleteAttribute('uv');
  return flat;
}))!;
const trunk = (h: number, r: number, hex: string) => tinted(new THREE.CylinderGeometry(r * 0.55, r, h + 0.6, 5).translate(0, h / 2 - 0.3, 0), hex);
const cone = (y: number, r: number, h: number, hex: string) => tinted(new THREE.ConeGeometry(r, h, 7).translate(0, y, 0), hex);
const clump = (x: number, y: number, z: number, r: number, h: number, hex: string, detail = 0) =>
  tinted(new THREE.IcosahedronGeometry(1, detail).rotateY(x * 3 + y).scale(r, h, r).translate(x, y, z), hex);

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
type SpeciesId = keyof typeof SPECIES;

// The same trees for far off, at a tenth of the triangles.
const FAR_SPECIES: Record<SpeciesId, THREE.BufferGeometry> = {
  pine: merged(trunk(2.4, 0.28, '#6b5238'), cone(5.4, 2, 8.2, '#4f7c41')),
  spruce: merged(trunk(1.6, 0.24, '#57432f'), cone(5.6, 1.55, 9.6, '#3a644a')),
  oak: merged(trunk(3.4, 0.42, '#5f4a35'), clump(0, 4.9, 0, 3.1, 2.4, '#58793a')),
  birch: merged(trunk(4.6, 0.17, '#d6d2c6'), clump(0, 5.9, 0, 1.7, 3, '#8aa84a')),
  willow: merged(trunk(2.6, 0.45, '#5a5040'), clump(0, 3.9, 0, 3, 2.2, '#7d8f4e')),
};
const LEAFY: Partial<Record<Biome, number>> = { forest: 0.42, swamp: 0.95, hills: 0.5, plains: 0.85, mountains: 0.05 };

// Slow drifts from -1 to 1 across the land, so that kinds and colours gather in groves.
const drift = (x: number, y: number, size: number) =>
  Math.sin(x / size + 1.7 * Math.sin(y / size * 0.7)) * Math.cos(y / size * 1.1 + 1.3 * Math.sin(x / size * 0.6));

function speciesAt(biome: Biome, elev: number, x: number, y: number, r: number, r2: number): SpeciesId {
  const leafy = (LEAFY[biome] ?? 0.5) + drift(x, y, 23) * 0.4 - Math.max(0, elev - 0.55) * 2.5;
  if (r < leafy) return biome === 'swamp' && r2 < 0.7 ? 'willow' : r2 < 0.4 + drift(x + 200, y, 17) * 0.45 ? 'birch' : 'oak';
  return r2 < 0.4 + drift(x, y + 300, 19) * 0.4 + Math.max(0, elev - 0.5) * 1.5 ? 'spruce' : 'pine';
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

interface Cell { near: THREE.InstancedMesh[]; far: THREE.InstancedMesh[] }

export class Trees {
  readonly group = new THREE.Group();
  private cells = new Map<string, Cell>();
  private material = createModelMaterial();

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

  clear() {
    for (const cell of this.cells.values()) this.remove(cell);
    this.cells.clear();
  }

  private remove(cell: Cell) {
    for (const mesh of [...cell.near, ...cell.far]) {
      this.group.remove(mesh);
      mesh.dispose();
    }
  }

  // Two meshes, near and far, for each species growing in the cell.
  private build(cx: number, cy: number): Cell {
    const rand = rng(cx, cy);
    const stands = new Map<SpeciesId, { matrix: THREE.Matrix4; shade: THREE.Color }[]>();
    const inverse = new THREE.Matrix4().makeScale(1 / this.scale.x, 1 / this.scale.y, 1 / this.scale.z);
    for (let n = 0; n < CELL * CELL * MAX_PER_TILE; n++) {
      const x = rand() * CELL, y = rand() * CELL, keep = rand() * MAX_PER_TILE, size = 0.6 + rand() * 0.8, turn = rand() * 6.283;
      const [a, b, c, d] = [rand(), rand(), rand(), rand()], wx = cx * CELL + x, wy = cy * CELL + y;
      const s = this.terrain.sample(wx, wy);
      if (s.wet > -0.2 || s.elev > 0.75) continue;
      const biome = this.terrain.biomeOf(s);
      if (keep > (PER_TILE[biome] ?? 0)) continue;
      if (this.isCleared(wx, wy)) continue;
      const species = speciesAt(biome, s.elev, wx, wy, a, b);
      if (!stands.has(species)) stands.set(species, []);
      stands.get(species)!.push({
        shade: shadeAt(wx, wy, c, d),
        matrix: new THREE.Matrix4().makeTranslation(x, s.height, y).multiply(inverse)
          .multiply(new THREE.Matrix4().makeRotationY(turn))
          .multiply(new THREE.Matrix4().makeScale(size, size * (0.85 + c * 0.3), size)),
      });
    }
    const meshes = (shapes: Record<SpeciesId, THREE.BufferGeometry>) => [...stands].map(([species, trees]) => {
      const mesh = new THREE.InstancedMesh(shapes[species], this.material, trees.length);
      trees.forEach(({ matrix, shade }, i) => { mesh.setMatrixAt(i, matrix); mesh.setColorAt(i, shade); });
      mesh.position.set(cx * CELL, 0, cy * CELL);
      this.group.add(mesh);
      return mesh;
    });
    return { near: meshes(SPECIES), far: meshes(FAR_SPECIES) };
  }
}
