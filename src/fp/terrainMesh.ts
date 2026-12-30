// Streams the terrain as a quadtree of fixed-resolution patches: small detailed
// ones near the camera, large coarse ones towards the horizon. A patch is only
// replaced by its four children once all of them are built, so there are never
// holes. Patch edges carry skirts to hide cracks between detail levels.
//
// Geometry is in tile units horizontally and metres vertically; the parent
// group's scale converts to world metres, which lets the scale be tuned live.

import * as THREE from 'three';
import { BIOMES } from '../biomes';
import { iceAt, snowless } from './snowfall';
import { thinnessAt } from './thinIce';
import { smoothstep, type Terrain, type TerrainSample } from './terrain';

// Offsets in moisture and elevation whose biome colours are averaged for the ground.
const EDGE_BLEND = [[0, 0], [0.05, 0], [-0.05, 0], [0, 0.018], [0, -0.018], [0.025, 0.009], [-0.025, -0.009]];

const CELLS     = 32;    // grid cells per patch side
const LEAF_SIZE = 16;    // tiles; leaf cells are LEAF_SIZE / CELLS = half a tile
const ROOT_SIZE = 1024;  // tiles
const SPLIT     = 1.4;   // split when closer than SPLIT * patch size
const EVICT_FRAMES = 240;
const FLOW_CELL = 8;     // tiles: patches coarser than this show no current (it's faded out by then)
const THIN_CELL = 2;     // tiles: and coarser than this, none of the ice's thin patches, which are too small for them
// tiles: patches this big or bigger take their ground from `far`. They're drawn only from SPLIT times this off, further
// than villages are built; smaller ones reach no further than settlements are worked out ahead (SMOKE in settlementModels.ts).
const FAR_PATCH = 128;

const BIOME_COLORS = Object.fromEntries(
  Object.entries(BIOMES).map(([k, v]) => {
    // The map colours are garish as lit 3D ground, so mute them.
    const c = new THREE.Color(v.color);
    const grey = c.r * 0.3 + c.g * 0.6 + c.b * 0.1;
    return [k, c.lerp(new THREE.Color(grey, grey * 0.92, grey * 0.7), 0.4)];
  }),
) as Record<keyof typeof BIOMES, THREE.Color>;
const BED_COLOR  = new THREE.Color('#5d563f');
const BANK_COLOR = new THREE.Color('#b09a6c');

const V = CELLS + 1;

// Grid triangles plus a skirt ring; shared by every ground patch.
const GROUND_INDEX = (() => {
  const idx: number[] = [];
  for (let j = 0; j < CELLS; j++) for (let i = 0; i < CELLS; i++) {
    const a = j * V + i;
    idx.push(a, a + V, a + 1, a + 1, a + V, a + V + 1);
  }
  const ring = edgeVertices();
  for (let k = 0; k < ring.length; k++) {
    const n = (k + 1) % ring.length;
    const a = ring[k], b = ring[n], c = V * V + k, d = V * V + n;
    idx.push(a, b, c, b, d, c);
  }
  return new THREE.BufferAttribute(new Uint16Array(idx), 1);
})();

// Perimeter vertex indices, clockwise seen from above.
function edgeVertices(): number[] {
  const r: number[] = [];
  for (let i = 0; i < CELLS; i++) r.push(i);
  for (let j = 0; j < CELLS; j++) r.push(j * V + CELLS);
  for (let i = CELLS; i > 0; i--) r.push(CELLS * V + i);
  for (let j = CELLS; j > 0; j--) r.push(j * V);
  return r;
}
const EDGE = edgeVertices();

interface Patch {
  key: string;
  x: number; y: number; size: number;
  group: THREE.Group | null;
  lastUsed: number;
}

export class TerrainMesh {
  readonly group = new THREE.Group();
  viewTiles = 800;
  /** What colours the ground in a square `size` tiles across from (x, y), besides the land itself, if anything: a meadow's flowers, say. `far`: only by what's already known. */
  tinting: (x: number, y: number, size: number, far: boolean) => ((x: number, y: number, color: THREE.Color) => void) | null = () => null;

  private patches = new Map<string, Patch>();
  private queue: Patch[] = [];
  private frame = 0;
  private color = new THREE.Color();
  private blend = new THREE.Color();

  constructor(
    private terrain: Terrain,
    private groundMat: THREE.Material,
    private waterMat: THREE.Material,
    // The ground as seen from afar, where it may be cheaper and less exact (main.ts: settlements' terraces only once known).
    private far: Pick<Terrain, 'sample'> = terrain,
  ) {}

  get material() { return this.groundMat; }
  get pending() { return this.queue.length; }
  get patchCount() { return this.patches.size; }

  // Select patches around (px, py) in tile space and build missing ones for up
  // to budgetMs (Infinity blocks until everything needed is ready).
  update(px: number, py: number, budgetMs: number) {
    const deadline = performance.now() + budgetMs;
    do {
      this.select(px, py);
      // Coarse first (their children wait on them), then nearest.
      this.queue.sort((a, b) => b.size - a.size || distTo(a, px, py) - distTo(b, px, py));
      for (const p of this.queue) {
        this.build(p);
        if (performance.now() > deadline) break;
      }
    } while (budgetMs === Infinity && this.queue.length > 0);

    for (const [key, p] of this.patches) {
      if (this.frame - p.lastUsed > EVICT_FRAMES) {
        this.dispose(p);
        this.patches.delete(key);
      }
    }
  }

  private select(px: number, py: number) {
    this.frame++;
    this.queue = [];
    for (const p of this.patches.values()) if (p.group) p.group.visible = false;

    const r = this.viewTiles;
    for (let y = Math.floor((py - r) / ROOT_SIZE); y <= Math.floor((py + r) / ROOT_SIZE); y++) {
      for (let x = Math.floor((px - r) / ROOT_SIZE); x <= Math.floor((px + r) / ROOT_SIZE); x++) {
        this.visit(this.get(x * ROOT_SIZE, y * ROOT_SIZE, ROOT_SIZE), px, py);
      }
    }
  }

  private visit(p: Patch, px: number, py: number) {
    const d = distTo(p, px, py);
    if (d > this.viewTiles) return;
    if (!p.group) return;
    if (p.size > LEAF_SIZE && d < p.size * SPLIT) {
      const h = p.size / 2;
      const kids = [
        this.get(p.x, p.y, h), this.get(p.x + h, p.y, h),
        this.get(p.x, p.y + h, h), this.get(p.x + h, p.y + h, h),
      ];
      if (kids.every(k => k.group)) {
        for (const k of kids) this.visit(k, px, py);
        return;
      }
    }
    p.group.visible = true;
  }

  private get(x: number, y: number, size: number): Patch {
    const key = `${size}:${x}:${y}`;
    let p = this.patches.get(key);
    if (!p) this.patches.set(key, p = { key, x, y, size, group: null, lastUsed: 0 });
    p.lastUsed = this.frame;
    if (!p.group) this.queue.push(p);
    return p;
  }

  private build(p: Patch) {
    const cell = p.size / CELLS;
    // One extra sample on every side so normals match across patch borders.
    const S = V + 2;
    const samples: TerrainSample[] = new Array(S * S), ground = p.size >= FAR_PATCH ? this.far : this.terrain;
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
      samples[j * S + i] = ground.sample(p.x + (i - 1) * cell, p.y + (j - 1) * cell);
    }

    const tint = this.tinting(p.x, p.y, p.size, p.size >= FAR_PATCH);
    const total  = V * V + EDGE.length;
    const pos    = new Float32Array(total * 3);
    const normal = new Float32Array(total * 3);
    const color  = new Float32Array(total * 3);
    const bare   = new Float32Array(total); // of snow, in winter
    const waterPos = new Float32Array(V * V * 3);
    // The river's way and strength, and its fall per tile, for the water to
    // run downstream. Far off, where you couldn't see it move, none.
    const waterFlow = new Float32Array(V * V * 3);
    const waterIce = new Float32Array(V * V * 2); // over 0 where it freezes in winter, and how thin the ice is there
    const flowing = cell <= FLOW_CELL;
    const near   = new Uint8Array(V * V);

    for (let j = 0; j < V; j++) for (let i = 0; i < V; i++) {
      const v = j * V + i, o = v * 3, si = (j + 1) * S + i + 1;
      const s = samples[si];
      pos[o] = i * cell; pos[o + 1] = s.height; pos[o + 2] = j * cell;

      const nx = (samples[si - 1].height - samples[si + 1].height) / (2 * cell);
      const nz = (samples[si - S].height - samples[si + S].height) / (2 * cell);
      const len = Math.hypot(nx, 1, nz);
      normal[o] = nx / len; normal[o + 1] = 1 / len; normal[o + 2] = nz / len;

      const shade = this.groundColor(s);
      if (s.wet <= 0) tint?.(p.x + i * cell, p.y + j * cell, shade);
      shade.toArray(color, o);
      bare[v] = snowless(this.terrain, s);

      near[v] = s.wet > -0.3 ? 1 : 0;
      // Away from the channel, tuck the surface under the ground so coarse
      // cells that straddle a bank don't show floating water.
      const y = near[v] ? s.waterLevel : Math.min(s.waterLevel, s.height - 2);
      waterPos[o] = i * cell; waterPos[o + 1] = y; waterPos[o + 2] = j * cell;
      waterIce[v * 2] = Math.max(-1, Math.min(1, iceAt(this.terrain, s)));
      // Out in a river too, though it never freezes, or the ice would seem to thicken towards its edge.
      if (near[v] && cell <= THIN_CELL) waterIce[v * 2 + 1] = thinnessAt(s, p.x + i * cell, p.y + j * cell);
      if (flowing && s.wet > -0.3) {
        const f = this.terrain.flow(p.x + i * cell, p.y + j * cell);
        waterFlow[o] = f.x; waterFlow[o + 1] = f.y; waterFlow[o + 2] = f.fall;
      }
    }

    EDGE.forEach((v, k) => {
      const o = (V * V + k) * 3;
      for (let c = 0; c < 3; c++) {
        pos[o + c] = pos[v * 3 + c];
        normal[o + c] = normal[v * 3 + c];
        color[o + c] = color[v * 3 + c];
      }
      bare[V * V + k] = bare[v];
      pos[o + 1] -= 2 + cell * 4;
    });

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(color, 3));
    geo.setAttribute('snowless', new THREE.BufferAttribute(bare, 1));
    geo.setIndex(GROUND_INDEX);

    const group = new THREE.Group();
    group.position.set(p.x, 0, p.y);
    group.visible = false;
    group.add(new THREE.Mesh(geo, this.groundMat));

    const waterIdx: number[] = [];
    for (let j = 0; j < CELLS; j++) for (let i = 0; i < CELLS; i++) {
      const a = j * V + i;
      if (near[a] || near[a + 1] || near[a + V] || near[a + V + 1]) {
        waterIdx.push(a, a + V, a + 1, a + 1, a + V, a + V + 1);
      }
    }
    if (waterIdx.length) {
      const wgeo = new THREE.BufferGeometry();
      wgeo.setAttribute('position', new THREE.BufferAttribute(waterPos, 3));
      wgeo.setAttribute('flow', new THREE.BufferAttribute(waterFlow, 3));
      wgeo.setAttribute('ice', new THREE.BufferAttribute(waterIce, 2));
      wgeo.setIndex(waterIdx);
      wgeo.computeVertexNormals();
      group.add(new THREE.Mesh(wgeo, this.waterMat));
    }

    p.group = group;
    this.group.add(group);
  }

  // The ground's colour, before light and fine detail. The same object each time: copy it to keep it.
  groundColor(s: TerrainSample): THREE.Color {
    const c = this.color;
    if (s.wet > 0) return c.copy(BED_COLOR);
    // The colour of the land a little either side, in moisture and height,
    // averaged, so one biome's ground blends into the next.
    c.setRGB(0, 0, 0);
    for (const [dm, de] of EDGE_BLEND) {
      const b = this.terrain.biomeOf({ ...s, moist: s.moist + dm, elev: s.elev + de });
      const { elevMin, elevMax } = BIOMES[b];
      const t = Math.max(0, Math.min(1, (s.elev - elevMin) / (elevMax - elevMin)));
      this.blend.copy(BIOME_COLORS[b]).multiplyScalar((0.85 + t * 0.3) / EDGE_BLEND.length);
      c.add(this.blend);
    }
    return c.lerp(BANK_COLOR, smoothstep(-0.25, 0, s.wet) * 0.8);
  }

  // Builds what's already built about a spot afresh, at once, where its colours have changed.
  recolor(x: number, y: number, radius: number) {
    for (const p of this.patches.values()) if (p.group && distTo(p, x, y) < radius) { const { visible } = p.group; this.dispose(p); this.build(p); p.group!.visible = visible; }
  }

  private dispose(p: Patch) {
    if (!p.group) return;
    this.group.remove(p.group);
    // Detach the shared index first: disposing a geometry frees its index buffer.
    for (const m of p.group.children as THREE.Mesh[]) {
      if (m.geometry.index === GROUND_INDEX) m.geometry.setIndex(null);
      m.geometry.dispose();
    }
    p.group = null;
  }
}

// Distance from a point to the nearest edge of a patch (0 when inside).
function distTo(p: { x: number; y: number; size: number }, px: number, py: number): number {
  const dx = Math.max(p.x - px, 0, px - p.x - p.size);
  const dy = Math.max(p.y - py, 0, py - p.y - p.size);
  return Math.hypot(dx, dy);
}
