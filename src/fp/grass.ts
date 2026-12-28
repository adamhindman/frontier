// What grows on the ground: grass, flowers, ferns, reeds and the like, only
// close around you. Planted in cells as you go, the same each time you pass.
// It stands on the finest ground mesh and takes the ground's own colour, so
// where it thins out to nothing you hardly see it stop. Looks only: it doesn't
// slow you or hide anything from the game. Everything here is in world metres,
// apart from cells, which are in tiles.

import * as THREE from 'three';
import { createNoise2D } from 'simplex-noise';
import type { Biome } from '../biomes';
import { createPlantMaterial, plantUniforms, FADED, FADES, MOST_BARE, PLANTS_THIN } from './environment';
import { LITTER_REACH, litterAt, type Broadleaf, type Leaves } from './foliage';
import { randomFrom } from './landmarks';
import { snowless } from './snowfall';
import { MESH_CELL, smoothstep, type Terrain, type TerrainSample } from './terrain';

const CELL = 4;             // tiles
const N = CELL / MESH_CELL; // of them along a cell
const MOST = 5;         // plants to a square metre, at the thickest
const DRY = -0.015;         // `wet` below which plants stand

/** Adjustable in the tuning panel; replant after changing the density. */
export const grassTuning = { density: 1, reach: 100 }; // reach: metres

// ── The plants. Bases at the origin, upright, in metres. ──

type V3 = [number, number, number];
type Tone = THREE.Color | [number, number, number]; // an array multiplies the ground's colour

class Plant {
  private pos: number[] = [];
  private col: number[] = [];
  private tri(points: V3[], tones: Tone[]) {
    points.forEach((p, i) => { this.pos.push(...p); const t = tones[i]; this.col.push(...(t instanceof THREE.Color ? t.toArray() as V3 : t)); });
  }
  // A blade from its foot at (x, z), leaning out along `way` by `lean` at the tip.
  blade(x: number, z: number, way: number, height: number, width: number, lean: number, foot: Tone, tip: Tone) {
    const c = Math.cos(way), s = Math.sin(way), w = width / 2;
    this.tri([[x - s * w, -0.04, z + c * w], [x + s * w, -0.04, z - c * w], [x + c * lean, height, z + s * lean]], [foot, foot, tip]);
    return this;
  }
  // A pointed leaf from one point to another, widest in the middle.
  leaf(from: V3, to: V3, width: number, foot: Tone, tip: Tone) {
    const dx = to[0] - from[0], dz = to[2] - from[2], d = Math.hypot(dx, dz) || 1;
    const mid = (s: number): V3 => [(from[0] + to[0]) / 2 - dz / d * width / 2 * s, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2 + dx / d * width / 2 * s];
    this.tri([from, mid(1), to], [foot, foot, tip]);
    this.tri([from, to, mid(-1)], [foot, tip, foot]);
    return this;
  }
  // A flower on a stem: petals round a middle, its face tipped towards `way`.
  flower(x: number, z: number, height: number, way: number, petals: number, size: number, petal: string, heart: string) {
    const stem = new THREE.Color('#4c6b2c'), p = new THREE.Color(petal), h = new THREE.Color(heart);
    this.blade(x, z, way + 1.5, height, 0.018, 0, stem, stem);
    const tilt = 0.35, at = (a: number, r: number, up = 0): V3 =>
      [x + Math.cos(a) * r, height + up - Math.cos(a - way) * r * tilt, z + Math.sin(a) * r];
    for (let i = 0; i < petals; i++) {
      const a = way + i * Math.PI * 2 / petals, half = Math.PI / petals, deep = p.clone().multiplyScalar(0.7), tip = at(a, size, size * 0.12);
      this.tri([at(0, 0), at(a - half, size * 0.72), tip], [deep, p, p]);
      this.tri([at(0, 0), tip, at(a + half, size * 0.72)], [deep, p, p]);
    }
    for (let i = 0; i < 3; i++) this.tri([at(0, 0, 0.012), at(i * 2.1, size * 0.34, 0.008), at(i * 2.1 + 2.1, size * 0.34, 0.008)], [h, h, h]);
    return this;
  }
  build(): THREE.BufferGeometry {
    const geo = new THREE.BufferGeometry(), up = new Float32Array(this.pos.length);
    for (let i = 1; i < up.length; i += 3) up[i] = 1; // lit as the ground is, so it doesn't stand out from it
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(up, 3));
    return geo;
  }
}

const around = (n: number, each: (i: number, a: number, r: () => number) => void, seed = 'a') => {
  const r = randomFrom(`plant:${seed}`);
  for (let i = 0; i < n; i++) each(i, i * 2.4 + r() * 0.8, r);
};
const FOOT: Tone = [0.6, 0.62, 0.55], TIP: Tone = [1.5, 1.45, 1.1];

function tuft(blades: number, height: number, width: number, spread: number, lean: number, foot: Tone, tip: Tone, seed: string) {
  const p = new Plant();
  around(blades, (_, a, r) => {
    const d = spread * Math.sqrt(r()), h = height * (0.6 + r() * 0.5);
    p.blade(Math.cos(a) * d, Math.sin(a) * d, a + r() - 0.5, h, width, lean * h * (0.4 + r()), foot, tip);
  }, seed);
  return p;
}

const flowers = (n: number, height: number, petals: number, size: number, petal: string, heart: string, seed: string) => {
  const p = tuft(4, height * 0.5, 0.03, 0.12, 0.5, new THREE.Color('#38511f'), new THREE.Color('#638339'), seed);
  around(n, (_, a, r) => {
    const d = 0.06 + r() * 0.16;
    p.flower(Math.cos(a) * d, Math.sin(a) * d, height * (0.65 + r() * 0.45), a, petals, size * (0.85 + r() * 0.3), petal, heart);
  }, seed);
  return p.build();
};

const PLANTS = {
  grass: tuft(13, 0.34, 0.05, 0.28, 0.5, FOOT, TIP, 'grass').build(),
  // Gone to seed: a few long stalks with heavy heads.
  tall: (() => {
    const p = tuft(4, 0.42, 0.04, 0.12, 0.5, FOOT, TIP, 'tall'), straw = new THREE.Color('#a8935a'), head = new THREE.Color('#8f7442');
    around(4, (_, a, r) => {
      const h = 0.55 + r() * 0.3, x = Math.cos(a) * 0.09, z = Math.sin(a) * 0.09, lean = 0.1 + r() * 0.1;
      p.blade(x, z, a, h, 0.016, lean, FOOT, straw);
      p.leaf([x + Math.cos(a) * lean * 0.8, h * 0.85, z + Math.sin(a) * lean * 0.8], [x + Math.cos(a) * (lean + 0.05), h + 0.1, z + Math.sin(a) * (lean + 0.05)], 0.035, straw, head);
    }, 'tall');
    return p.build();
  })(),
  // Broad leaves flat to the ground, like dock or plantain.
  weed: (() => {
    const p = new Plant(), dark = new THREE.Color('#3d5a27'), light = new THREE.Color('#6d8d42');
    around(8, (i, a, r) => {
      const d = 0.16 + r() * 0.12;
      p.leaf([0, 0.01, 0], [Math.cos(a) * d, 0.05 + (i % 3) * 0.05, Math.sin(a) * d], 0.09, dark, light);
    }, 'weed');
    return p.build();
  })(),
  fern: (() => {
    const p = new Plant(), dark = new THREE.Color('#27441f'), light = new THREE.Color('#55803a');
    // Arching fronds, each a stem with leaflets in pairs, shorter towards the tip.
    around(9, (_, a, r) => {
      const long = 0.42 + r() * 0.2, high = 0.26 + r() * 0.16, c = Math.cos(a), s = Math.sin(a);
      const along = (t: number): V3 => [c * long * t, high * (1 - (1 - t * 1.35) ** 2), s * long * t];
      for (const t of [0.3, 0.48, 0.66, 0.84]) {
        const [x, y, z] = along(t), w = 0.17 * (1.1 - t), out = 0.05;
        for (const side of [-1, 1]) p.leaf([x, y, z], [x - s * w * side + c * out, y - 0.03, z + c * w * side + s * out], 0.06, dark, light);
      }
      p.leaf([0, 0, 0], along(0.5), 0.015, dark, dark);
      p.leaf(along(0.5), along(1), 0.04, dark, light);
    }, 'fern');
    return p.build();
  })(),
  reed: (() => {
    const p = tuft(9, 1.25, 0.05, 0.2, 0.18, new THREE.Color('#47542c'), new THREE.Color('#93a05a'), 'reed'), brown = new THREE.Color('#5a3a22');
    around(2, (_, a, r) => {
      const h = 1.1 + r() * 0.3, x = Math.cos(a) * 0.12, z = Math.sin(a) * 0.12;
      p.blade(x, z, a, h, 0.02, 0, new THREE.Color('#47542c'), brown);
      for (const k of [0, Math.PI / 2]) {
        const w = Math.cos(k) * 0.005, d = Math.sin(k) * 0.005;
        p.leaf([x - w, h - 0.22, z - d], [x + w, h, z + d], 0.032, brown, brown);
      }
    }, 'cattail');
    return p.build();
  })(),
  heather: (() => {
    const p = tuft(8, 0.2, 0.035, 0.16, 0.5, new THREE.Color('#3f3f27'), new THREE.Color('#5d6038'), 'heather');
    around(10, (_, a, r) => {
      const d = 0.2 * Math.sqrt(r());
      p.blade(Math.cos(a) * d, Math.sin(a) * d, a, 0.2 + r() * 0.1, 0.05, 0.05, new THREE.Color('#4b4a2e'), new THREE.Color('#96608f'));
    }, 'heather2');
    return p.build();
  })(),
  scrub: tuft(16, 0.5, 0.03, 0.1, 1, new THREE.Color('#5f4c33'), new THREE.Color('#a08f62'), 'scrub').build(),
  // Fallen leaves.
  litter: (() => {
    const p = new Plant(), shades = ['#6f4a26', '#8a5f2c', '#5b3d22', '#9a7437'].map(h => new THREE.Color(h));
    around(8, (i, a, r) => {
      const d = 0.4 * Math.sqrt(r()), x = Math.cos(a) * d, z = Math.sin(a) * d, b = r() * 6.3, long = 0.09 + r() * 0.05;
      p.leaf([x, 0.02, z], [x + Math.cos(b) * long, 0.025 + r() * 0.03, z + Math.sin(b) * long], 0.06, shades[i % 4], shades[(i + 1) % 4]);
    }, 'litter');
    return p.build();
  })(),
  // Tall spikes of blue and violet.
  lupine: (() => {
    const p = tuft(7, 0.3, 0.05, 0.2, 0.5, new THREE.Color('#3f5a2a'), new THREE.Color('#7d9a4c'), 'lupine'), stem = new THREE.Color('#5d7a3c');
    around(4, (i, a, r) => {
      const h = 0.5 + r() * 0.22, d = 0.05 + r() * 0.12, x = Math.cos(a) * d, z = Math.sin(a) * d, lean = r() * 0.05;
      const low = new THREE.Color(['#5a4fb0', '#6d5cc4', '#8a63bd', '#5560b8'][i]), high = low.clone().lerp(new THREE.Color('#cfc4ee'), 0.45);
      p.blade(x, z, a, h, 0.018, lean, stem, stem);
      for (const k of [0, Math.PI / 2]) { const w = Math.cos(k) * 0.01, e = Math.sin(k) * 0.01; p.leaf([x - w, h * 0.42, z - e], [x + w, h + 0.03, z + e], 0.085, low, high); }
    }, 'lupines');
    return p.build();
  })(),
  paintbrush: flowers(6, 0.36, 6, 0.06, '#d9572b', '#e9963d', 'paintbrush'),
  daisy: flowers(5, 0.3, 7, 0.055, '#f1eee2', '#e0ad2c', 'daisy'),
  buttercup: flowers(5, 0.34, 5, 0.045, '#eec52f', '#c98f16', 'buttercup'),
  poppy: flowers(3, 0.44, 4, 0.075, '#c93a24', '#2b1a18', 'poppy'),
  bluebell: flowers(5, 0.32, 5, 0.05, '#6d74c9', '#4a4fa0', 'bluebell'),
  // This fall's leaves, just down, each clump of them coloured by the tree it's from (FALLEN).
  fallen: (() => {
    const p = new Plant(), shades = [1, 0.7, 1.15, 0.85].map(v => new THREE.Color(v, v, v));
    around(12, (i, a, r) => {
      const d = 0.5 * Math.sqrt(r()), x = Math.cos(a) * d, z = Math.sin(a) * d, b = r() * 6.3, long = 0.13 + r() * 0.08;
      p.leaf([x, 0.02 + r() * 0.03, z], [x + Math.cos(b) * long, 0.025 + r() * 0.05, z + Math.sin(b) * long], 0.11, shades[i % 4], shades[(i + 1) % 4]);
    }, 'fallen');
    return p.build();
  })(),
};
const FALLEN: Record<Broadleaf['species'], THREE.Color[]> = {
  oak: ['#a63a1c', '#8f4a1f', '#bb6322', '#7d3517'].map(h => new THREE.Color(h)),
  birch: ['#d9a326', '#c9871e', '#e2b840'].map(h => new THREE.Color(h)),
  willow: ['#b29a3b', '#938634'].map(h => new THREE.Color(h)),
};
const FALLEN_THICK = { green: 0, turned: 0.35, bare: 3.2 }; // clumps to a square metre right under a tree
export type PlantId = keyof typeof PLANTS;
export const PLANT_IDS = Object.keys(PLANTS) as PlantId[];

// Plants to a square metre where they're neither thick nor thin. Flowers and
// heather come in drifts (DRIFTS): this is how thick they are in one.
const COVER: Partial<Record<Biome, Partial<Record<PlantId, number>>>> = {
  plains:    { grass: 3.6, tall: 0.14, weed: 0.1, daisy: 0.6, buttercup: 0.55, poppy: 0.45 },
  forest:    { grass: 1, fern: 0.2, weed: 0.1, litter: 0.6, bluebell: 0.8 },
  swamp:     { grass: 1.8, reed: 0.3, fern: 0.12, weed: 0.12, buttercup: 0.2 },
  hills:     { grass: 1.9, tall: 0.12, weed: 0.05, heather: 0.9, daisy: 0.12 },
  mountains: { grass: 0.22, heather: 0.1 },
  beach:     { grass: 0.06, tall: 0.05 },
  desert:    { scrub: 0.035, grass: 0.03 },
};
// How far across a drift is, in tiles, and how much of the land they cover: lower is more.
const DRIFTS: Partial<Record<PlantId, { size: number; over: number }>> = {
  daisy: { size: 7, over: 0.25 }, buttercup: { size: 9, over: 0.35 }, poppy: { size: 6, over: 0.5 },
  bluebell: { size: 8, over: 0.35 }, heather: { size: 11, over: 0.1 },
};
// The share of each still standing clear when snow lies, all of it withered.
const ABOVE_SNOW: Partial<Record<PlantId, number>> = { grass: 0.04, tall: 0.7, reed: 0.8, heather: 0.35, scrub: 1 };
const STRAW = new THREE.Color(0.3, 0.24, 0.13), WITHERED = new THREE.Color(1.25, 0.95, 0.7); // the ground's colour for TINTED ones, and what turns the others
const FLOWERS: PlantId[] = ['lupine', 'paintbrush', 'daisy', 'buttercup', 'poppy', 'bluebell']; // gone once the leaves turn
// Everywhere but the desert, down to the water's edge, though no snow lies just there.
const withers = (terrain: Terrain, s: TerrainSample) => snowless(terrain, { ...s, wet: -1 }) <= 0.5;
const TINTED = new Set<PlantId>(['grass', 'tall']); // coloured by the ground they're on

const noise = createNoise2D(randomFrom('grass'));
const EDGE_MOIST = 0.04, EDGE_ELEV = 0.012; // how raggedly one country's plants give way to the next's

// How thick each plant grows at a spot, per square metre. way (-1 to 1) is the
// plant's own luck at the edges of things. snowy: whether snow lies. leaves:
// how the trees' are, by which the flowers go too. (Fallen leaves aren't in it: they go by the trees.)
export function coverAt(terrain: Terrain, s: TerrainSample, x: number, y: number, way: number, snowy = false, leaves: Leaves = 'green'): Partial<Record<PlantId, number>> {
  if (s.wet > DRY) return {};
  const biome = terrain.biomeOf({ ...s, moist: s.moist + way * EDGE_MOIST, elev: s.elev + way * EDGE_ELEV });
  const base = COVER[biome];
  if (!base) return {};
  const patch = 0.8 + 0.45 * noise(x / 2.5, y / 2.5) + 0.2 * noise(x / 14 + 40, y / 14);
  const out: Partial<Record<PlantId, number>> = {};
  for (const [id, n] of Object.entries(base) as [PlantId, number][]) {
    const drift = DRIFTS[id], row = PLANT_IDS.indexOf(id) * 37;
    out[id] = n * (drift ? smoothstep(drift.over, drift.over + 0.3, noise(x / drift.size + row, y / drift.size - row)) : Math.max(0.1, patch));
  }
  // Reeds in beds along the water's edge.
  if (s.wet > -0.14 && biome !== 'mountains') out.reed = (out.reed ?? 0) + 1.1 * smoothstep(0, 0.4, noise(x / 5 + 11, y / 5 + 70));
  if (snowy && withers(terrain, s)) for (const id of Object.keys(out) as PlantId[]) out[id]! *= ABOVE_SNOW[id] ?? 0;
  if (leaves !== 'green') for (const id of FLOWERS) delete out[id];
  return out;
}

interface Cell { meshes: THREE.InstancedMesh[]; stale?: boolean } // stale: to be planted afresh

// Leaves out the plants that the shader would have shrunk to nothing anyway, in a cell whose nearest
// edge is `metres` off: the last ones in each mesh, as they're in order of luck.
function thin(cell: Cell, metres: number) {
  const SWAY = 1; // metres your head may be from where you stand
  const luck = Math.min(1, Math.max(0, ((metres - SWAY) / grassTuning.reach - PLANTS_THIN) / (1 - PLANTS_THIN)));
  for (const mesh of cell.meshes) {
    mesh.count = Math.ceil(mesh.instanceMatrix.count * (1 - luck));
    mesh.visible = mesh.count > 0;
  }
}

export class Grass {
  readonly group = new THREE.Group();
  private cells = new Map<string, Cell>();
  private material = createPlantMaterial();
  snowy = false; // whether snow lies: what's already planted keeps as it was till replanted
  leaves: Leaves = 'green'; // how the trees' leaves are, likewise
  dressing: (x: number, y: number, radius: number, leaves: Leaves) => ((x: number, y: number, cover: Partial<Record<PlantId, number>>) => void) | null = () => null; // what else changes the plants near a spot in tiles, if anything (wonderModels.ts)
  broadleaves: (x: number, y: number, radius: number) => Broadleaf[] = () => []; // the trees that shed them, near a spot in tiles

  // groundColor gives the ground's colour; growth, how much may grow at a spot
  // in tiles, its ground at `height` in world metres, whatever the land is like:
  // 0 for none, as under a wall, to 1.
  constructor(
    private terrain: Terrain,
    private groundColor: (s: TerrainSample) => THREE.Color,
    private growth: (x: number, y: number, height: number) => number,
    private raised: (x: number, y: number) => number = () => 0, // by how many metres, as on a burial mound
  ) {}

  get planted() { return this.cells.size; }

  // (px, py) in tiles. feet: where you stand, pushing plants aside. bare: where
  // things lie on the ground that nothing should poke through. wind from 0 to 1.
  update(px: number, py: number, metresPerTile: number, verticalScale: number, budgetMs: number,
    feet: THREE.Vector3, bare: { x: number; z: number; r: number }[], wind: number) {
    plantUniforms.uReach.value = grassTuning.reach;
    const homeX = Math.round(feet.x), homeZ = Math.round(feet.z);
    plantUniforms.uHome.value.set(homeX, homeZ);
    plantUniforms.uFeet.value.set(feet.x - homeX, feet.y, feet.z - homeZ);
    plantUniforms.uWind.value += (wind - plantUniforms.uWind.value) * 0.02;
    const nearest = bare.length > MOST_BARE
      ? [...bare].sort((a, b) => Math.hypot(a.x - feet.x, a.z - feet.z) - Math.hypot(b.x - feet.x, b.z - feet.z)) : bare;
    plantUniforms.uBare.value.forEach((v, i) => { const b = nearest[i]; if (b) v.set(b.x - homeX, b.z - homeZ, b.r); else v.set(0, 0, 0); });

    const deadline = performance.now() + budgetMs, reach = grassTuning.reach / metresPerTile;
    const away = (cx: number, cy: number) =>
      Math.hypot(Math.max(cx * CELL - px, 0, px - (cx + 1) * CELL), Math.max(cy * CELL - py, 0, py - (cy + 1) * CELL));
    for (const [key, cell] of this.cells) {
      const [cx, cy] = key.split(',').map(Number);
      const d = away(cx, cy);
      if (d > reach + CELL) { this.remove(cell); this.cells.delete(key); } else thin(cell, d * metresPerTile);
    }
    const span = Math.ceil(reach / CELL), pcx = Math.floor(px / CELL), pcy = Math.floor(py / CELL);
    const missing: { cx: number; cy: number; d: number }[] = [];
    for (let cy = pcy - span; cy <= pcy + span; cy++) for (let cx = pcx - span; cx <= pcx + span; cx++) {
      const d = away(cx, cy), cell = this.cells.get(`${cx},${cy}`);
      if (d < reach && (!cell || cell.stale)) missing.push({ cx, cy, d });
    }
    missing.sort((a, b) => a.d - b.d);
    for (const { cx, cy, d } of missing) {
      const old = this.cells.get(`${cx},${cy}`), cell = this.plant(cx, cy, metresPerTile, verticalScale);
      if (old) this.remove(old);
      thin(cell, d * metresPerTile);
      this.cells.set(`${cx},${cy}`, cell);
      if (performance.now() > deadline) return;
    }
  }

  // Plants afresh within radius tiles of a spot, where something has changed
  // what can grow. What's there stays until its turn comes.
  replant(x: number, y: number, radius: number) {
    for (const [key, cell] of this.cells) {
      const [cx, cy] = key.split(',').map(Number);
      if (Math.hypot((cx + 0.5) * CELL - x, (cy + 0.5) * CELL - y) < radius + CELL) cell.stale = true;
    }
  }

  clear() {
    for (const cell of this.cells.values()) this.remove(cell);
    this.cells.clear();
  }

  private remove(cell: Cell) {
    for (const mesh of cell.meshes) { this.group.remove(mesh); mesh.dispose(); }
  }

  private plant(cx: number, cy: number, m: number, vs: number): Cell {
    const rand = randomFrom(`grass:${cx}:${cy}`), x0 = cx * CELL, y0 = cy * CELL;
    // The land at the corners of the ground mesh's triangles; between them, as the mesh is.
    const samples: TerrainSample[] = [], colors: THREE.Color[] = [];
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
      const s = this.terrain.sample(x0 + i * MESH_CELL, y0 + j * MESH_CELL);
      samples.push(s); colors.push(this.groundColor(s).clone());
    }
    if (samples.every(s => s.wet > 0)) return { meshes: [] };

    const planted = new Map<PlantId, { matrices: number[]; tints: number[] }>();
    const up = new THREE.Vector3(0, 1, 0), normal = new THREE.Vector3(), tilt = new THREE.Quaternion(), spin = new THREE.Quaternion();
    const matrix = new THREE.Matrix4(), at = new THREE.Vector3(), size = new THREE.Vector3(), tint = new THREE.Color();
    const middle = new THREE.Vector3(CELL * m / 2, samples[(N + 1) * (N / 2) + N / 2].height * vs, CELL * m / 2);
    const shed = this.snowy ? 0 : FALLEN_THICK[this.leaves], fades = { green: 0, turned: 1, bare: 2 }[this.leaves] * FADES;
    const shedding = shed ? this.broadleaves(x0 + CELL / 2, y0 + CELL / 2, CELL * 0.71 + LITTER_REACH / m) : [];
    const dress = this.snowy ? null : this.dressing(x0 + CELL / 2, y0 + CELL / 2, CELL * 0.71, this.leaves);
    let reach = 0;
    const most = MOST * Math.max(0.05, grassTuning.density), tries = Math.round((CELL * m) ** 2 * most);
    for (let n = 0; n < tries; n++) {
      const u = rand() * N, v = rand() * N, roll = rand() * MOST, way = rand() * 2 - 1, big = rand(), shade = rand(), turn = rand() * 6.283;
      const i = Math.floor(u), j = Math.floor(v), fu = u - i, fv = v - j, k = j * (N + 1) + i;
      // Which of the square's two triangles, and how near each of its corners.
      const [c0, w0, c1, w1, c2, w2] = fu + fv < 1
        ? [k, 1 - fu - fv, k + 1, fu, k + N + 1, fv]
        : [k + N + 2, fu + fv - 1, k + N + 1, 1 - fu, k + 1, 1 - fv];
      const a = samples[c0], b = samples[c1], c = samples[c2];
      const mix = (key: keyof TerrainSample) => a[key] * w0 + b[key] * w1 + c[key] * w2;
      const s: TerrainSample = { height: mix('height'), waterLevel: mix('waterLevel'), wet: mix('wet'), elev: mix('elev'), moist: mix('moist'), lake: mix('lake') };
      if (s.wet > DRY) continue;
      const x = x0 + u * MESH_CELL, y = y0 + v * MESH_CELL;

      let left = roll, id: PlantId | null = null;
      const cover = coverAt(this.terrain, s, x, y, way, this.snowy, this.leaves), litter = shedding.length ? litterAt(shedding, x, y, m) : null;
      dress?.(x, y, cover);
      if (litter?.thick) cover.fallen = shed * litter.thick * (1 + 0.5 * noise(x * 1.3, y * 1.3 + 20)); // drifted into heaps
      // Grass last, so it makes way for the rest where they'd crowd each other out.
      for (const [plant, thick] of (Object.entries(cover) as [PlantId, number][]).reverse()) {
        if ((left -= thick) < 0) { id = plant; break; }
      }
      if (!id) continue;
      // The slope of the triangle. Bare rock shows where it's steep.
      const dx = fu + fv < 1 ? b.height - a.height : a.height - b.height, dz = fu + fv < 1 ? c.height - a.height : a.height - c.height;
      normal.set(-dx * vs / (MESH_CELL * m), 1, -dz * vs / (MESH_CELL * m)).normalize();
      if (normal.y < 0.74 + big * 0.1) continue;
      const soil = s.height * vs + this.raised(x, y), growth = this.growth(x, y, soil);
      if (shade > growth) continue;

      const { matrices, tints } = planted.get(id) ?? { matrices: [], tints: [] };
      planted.set(id, { matrices, tints });
      const lush = 1 + 0.3 * noise(x / 6 - 30, y / 6 + 12);
      const scale = (0.7 + big * 0.6) * lush * (0.55 + 0.45 * growth); // low among the cobbles
      at.set((x - x0) * m, soil, (y - y0) * m);
      reach = Math.max(reach, at.distanceTo(middle));
      tilt.setFromUnitVectors(up, normal);
      matrix.compose(at, tilt.multiply(spin.setFromAxisAngle(up, turn)), size.set(scale, scale * (0.85 + shade * 0.3), scale));
      matrices.push(...matrix.elements);
      const light = 0.86 + ((big * 7.3) % 1) * 0.28;
      if (this.snowy && withers(this.terrain, s)) tint.copy(TINTED.has(id) ? STRAW : WITHERED).multiplyScalar(light);
      else if (TINTED.has(id)) {
        tint.setRGB(0, 0, 0);
        for (const [corner, w] of [[c0, w0], [c1, w1], [c2, w2]]) { const g = colors[corner]; tint.r += g.r * w; tint.g += g.g * w; tint.b += g.b * w; }
        // Fading with the ground (environment.ts), which goes by how green it is.
        const faded = fades * smoothstep(0, 0.35, (tint.g - tint.r) / Math.max(tint.g, 0.001));
        tint.setRGB(tint.r * (1 + (FADED[0] - 1) * faded), tint.g * (1 + (FADED[1] - 1) * faded), tint.b * (1 + (FADED[2] - 1) * faded)).multiplyScalar(light);
      } else if (id === 'fallen') {
        const colors = FALLEN[litter!.from!.species];
        tint.copy(colors[Math.floor((big * 13.7) % 1 * colors.length)]).multiplyScalar(light);
      } else {
        tint.setScalar(light);
        if (fades && id !== 'litter' && withers(this.terrain, s)) tint.setRGB(light * (1 + (FADED[0] - 1) * fades), light, light * (1 + (FADED[2] - 1) * fades));
      }
      tints.push(tint.r, tint.g, tint.b);
    }

    const bounds = new THREE.Sphere(middle, reach + 2);
    return {
      meshes: [...planted].map(([id, { matrices, tints }]) => {
        const mesh = new THREE.InstancedMesh(PLANTS[id], this.material, matrices.length / 16);
        // Each plant's luck, from 1 down to 0: the less it has, the nearer you it shrinks away (createPlantMaterial).
        // They were scattered at random, so those without it are spread evenly. It goes where a matrix has only a 0.
        for (let i = 0, n = matrices.length / 16; i < n; i++) matrices[i * 16 + 3] = 1 - (i + 0.5) / n;
        mesh.instanceMatrix.array.set(matrices);
        mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(tints), 3);
        mesh.boundingSphere = bounds;
        mesh.name = id;
        mesh.position.set(x0 * m, 0, y0 * m);
        this.group.add(mesh);
        return mesh;
      }),
    };
  }
}
