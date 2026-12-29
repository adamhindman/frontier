// Shows the rare sights of wonders.ts that are in view, with their collision.
// Their shapes are in wonderShapes.ts.

import * as THREE from 'three';
import type { PlantId } from './grass';
import { createChurnMaterial, createFallMaterial, createModelMaterial, createSprayMaterial } from './environment';
import type { Leaves } from './foliage';
import type { Casters } from './shade';
import { turn, type Block, type Hill, type Solids } from './solids';
import { METRES_PER_TILE, smoothstep, type Terrain, type TerrainSample } from './terrain';
import type { Headlands } from './waterfall';
import { buildFall } from './waterfallShapes';
import { MEADOWS, WONDERS, piecesOf, sway, type Piece, type ShapeId, type Wonder, type Wonders } from './wonders';
import { footOf, wonderModel } from './wonderShapes';

type Surface = (x: number, z: number, onWater: boolean) => number;
const REFRESH_TILES = 4;    // how far you walk before checking what's around
const MARGIN = 40;          // tiles: more than any reaches from its middle
const SPRAY = 40;           // puffs
const GROWN = new Set<ShapeId>(['giant', 'hollow']); // trees, lit as trees are
const TRUNK = 2.7;          // metres from a giant's middle to the bark round the room in a hollow one
const ON_WATER = new Set<ShapeId>(['stack', 'falls']);

export const sprayGeometry = (() => {
  const quad = new THREE.PlaneGeometry(2, 2), g = new THREE.InstancedBufferGeometry();
  g.index = quad.index;
  g.setAttribute('position', quad.getAttribute('position'));
  g.setAttribute('puff', new THREE.InstancedBufferAttribute(Float32Array.from({ length: SPRAY }, (_, i) => i / SPRAY), 1));
  g.instanceCount = SPRAY;
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 4, 0), 16);
  return g;
})();

interface Footprint { x: number; z: number; r: number } // metres
interface Shown { wonder: Wonder; group: THREE.Group; ids: string[]; feet: Footprint[]; trees: { x: number; z: number; size: number; height: number }[]; own?: THREE.BufferGeometry[] } // own: shapes no other shares

export class WonderModels {
  readonly group = new THREE.Group();
  /** Goes up whenever what's shown changes. */
  version = 0;
  private shown = new Map<string, Shown>();
  private rock = createModelMaterial(2.2, true, false, 0, false, { from: 0.35, full: 0.8, most: 0.85 }, true);
  private tree = createModelMaterial(1.3, true, false, 0, true, { from: 0.25, full: 0.75, most: 0.85 }, true);
  private water = createFallMaterial();
  private spray = createSprayMaterial();
  private churn = createChurnMaterial();
  private at: { x: number; y: number; viewTiles: number } | null = null;

  // turf: the ground's own material and colour, for the tops of headlands.
  constructor(private wonders: Wonders, private terrain: Terrain, private solids: Solids, private headlands: Headlands, private turf: { material: THREE.Material; color: (s: TerrainSample) => THREE.Color }) {}

  get shownNow(): Wonder[] { return [...this.shown.values()].map(s => s.wonder); }

  // Shows everything in view of (x, y), in tiles, and drops the rest.
  update(x: number, y: number, viewTiles: number, metresPerTile: number, surface: Surface) {
    if (this.at && this.at.viewTiles === viewTiles && Math.hypot(x - this.at.x, y - this.at.y) < REFRESH_TILES) return;
    this.at = { x, y, viewTiles };
    const visible = this.wonders.near(x, y, viewTiles + MARGIN).filter(w => w.kind !== 'meadow'), ids = new Set(visible.map(w => w.id));
    for (const id of [...this.shown.keys()]) if (!ids.has(id)) this.hide(id);
    for (const w of visible) if (!this.shown.has(w.id)) this.show(w, metresPerTile, surface);
  }

  clear() {
    for (const id of [...this.shown.keys()]) this.hide(id);
    this.at = null;
  }

  // The wonder a ray meets first, if any, and how far along.
  pick(ray: THREE.Raycaster): { wonder: Wonder; distance: number } | null {
    const hit = ray.intersectObjects(this.group.children, true)[0];
    let o: THREE.Object3D | null = hit?.object ?? null;
    while (o && !o.userData.wonderId) o = o.parent;
    const s = o && this.shown.get(o.userData.wonderId as string);
    return s ? { wonder: s.wonder, distance: hit.distance } : null;
  }

  // Whether something of a wonder's stands within `body` metres of a spot, for animals, trees and what lies on the ground.
  covers(x: number, z: number, body: number): boolean {
    for (const s of this.shown.values()) {
      for (const f of s.feet) if (Math.hypot(f.x - x, f.z - z) < f.r + body) return true;
      if (s.wonder.kind === 'falls' && [[0, 0], [body, 0], [-body, 0], [0, body], [0, -body]].some(([dx, dz]) => this.headlands.raises(s.wonder, (x + dx) / METRES_PER_TILE, (z + dz) / METRES_PER_TILE))) return true;
    }
    return false;
  }

  // How far off the foot of the nearest waterfall is, in metres.
  fallAway(x: number, z: number): number {
    let nearest = Infinity;
    for (const { wonder, feet } of this.shown.values()) if (wonder.kind === 'falls') nearest = Math.min(nearest, Math.max(0, Math.hypot(feet[0].x - x, feet[0].z - z) - feet[0].r));
    return nearest;
  }

  // The shadows of the giants within `reach` metres of (x, z).
  cast(out: Casters, x: number, z: number, reach: number) {
    const level = { x: 0, z: 0 };
    for (const s of this.shown.values()) for (const t of s.trees) {
      if (Math.hypot(t.x - x, t.z - z) > reach + 30) continue;
      out.add({ x: t.x, y: 0, z: t.z, r: 2.6 * t.size }, { x: t.x, y: t.height * 0.5, z: t.z, r: 1.6 * t.size }, level, 0.95);
      out.add({ x: t.x, y: t.height * 0.45, z: t.z, r: 5.5 * t.size }, { x: t.x, y: t.height * 0.95, z: t.z, r: 1.6 * t.size }, level, 0.75, 2.5);
    }
  }

  private hide(id: string) {
    const s = this.shown.get(id);
    if (!s) return;
    this.group.remove(s.group);
    s.group.traverse(o => { if (o instanceof THREE.InstancedMesh) o.dispose(); });
    for (const g of s.own ?? []) g.dispose();
    for (const solid of s.ids) this.solids.remove(solid);
    this.shown.delete(id);
    this.version++;
  }

  private show(w: Wonder, m: number, surface: Surface) {
    const shown: Shown = { wonder: w, group: new THREE.Group(), ids: [], feet: [], trees: [] };
    const cx = w.x * m, cz = w.y * m, alike = new Map<string, { piece: Piece; matrix: THREE.Matrix4 }[]>();
    shown.group.position.set(cx, 0, cz);
    shown.group.userData.wonderId = w.id;
    piecesOf(this.terrain, w).forEach((p, i) => {
      const x = p.x * m, z = p.y * m, k = p.size;
      // Its height goes by the ground or water at its foot: a waterfall's cliff stands back from the water it falls into.
      const [fx, fz] = footOf(p);
      const y = surface(x + fx, z + fz, ON_WATER.has(p.shape));
      const matrix = new THREE.Matrix4().makeRotationY(p.rot).scale(new THREE.Vector3(k, k, k)).setPosition(x - cx, y, z - cz);
      if (p.shape === 'falls') { this.showFall(shown, i, matrix, x, y, z, [x + fx, z + fz]); return; }
      const model = wonderModel(p.shape, p.variant), key = `${p.shape}:${p.variant}`;
      if (!alike.has(key)) alike.set(key, []);
      alike.get(key)!.push({ piece: p, matrix });
      const blocks = model.solid.map((b): Block => {
        const [ox, oz] = turn(b.x * k, b.z * k, p.rot);
        return { ...b, x: x + ox, z: z + oz, w: b.w * k, d: b.d * k, rot: (b.rot ?? 0) + p.rot, y0: y + b.y0 * k, y1: y + b.y1 * k };
      });
      const { hill } = model;
      const risen: Hill | undefined = hill && { x, z, radius: hill.radius * k, top: (wx, wz) => {
        if (Math.abs(wx - x) > hill.radius * k || Math.abs(wz - z) > hill.radius * k) return null;
        const [lx, lz] = turn(wx - x, wz - z, -p.rot), top = hill.top(lx / k, lz / k);
        return top === null ? null : y + top * k;
      } };
      const id = `${w.id}:${i}`;
      this.solids.add(id, x, z, blocks, [], risen);
      shown.ids.push(id);
      if (hill) shown.feet.push({ x, z, r: hill.radius * k * 0.8 });
      else if (GROWN.has(p.shape)) { shown.feet.push({ x, z, r: 3 * k }); shown.trees.push({ x, z, size: k, height: 58 * k }); }
      else for (const b of blocks) if (b.y0 < y + 2) shown.feet.push({ x: b.x, z: b.z, r: Math.max(b.w, b.d) / 2 });
    });
    for (const [key, all] of alike) {
      const { shape, variant } = all[0].piece, { geometry } = wonderModel(shape, variant), material = GROWN.has(shape) ? this.tree : this.rock;
      const mesh = new THREE.InstancedMesh(geometry, material, all.length);
      all.forEach(({ matrix }, i) => mesh.setMatrixAt(i, matrix));
      mesh.name = key;
      if (GROWN.has(shape)) mesh.userData.trunk = TRUNK; // for overhead.ts
      mesh.computeBoundingSphere();
      shown.group.add(mesh);
    }
    this.group.add(shown.group);
    this.shown.set(w.id, shown);
    this.version++;
  }

  // A waterfall, whose cliff is shaped to its own hillside (waterfall.ts), so none is drawn twice.
  private showFall(shown: Shown, i: number, matrix: THREE.Matrix4, x: number, y: number, z: number, lands: [number, number]) {
    const { wonder: w, group } = shown, h = this.headlands.of(w), fall = buildFall(h, w.id, this.turf.color);
    const mesh = (geometry: THREE.BufferGeometry, material: THREE.Material, solid: boolean, at = matrix) => {
      const m = new THREE.Mesh(geometry, material);
      m.applyMatrix4(at);
      if (!solid) m.raycast = () => {}; // you click the rock behind it
      group.add(m);
      return m;
    };
    mesh(fall.rock, this.rock, true);
    mesh(fall.turf, this.turf.material, true);
    mesh(fall.water, this.water, false).renderOrder = 2;
    mesh(fall.foam, this.churn, false).renderOrder = 1;
    shown.own = [fall.rock, fall.turf, fall.water, fall.foam];
    fall.lands.forEach(([u, up, v], k) => {
      const size = k === fall.lands.length - 1 ? 1.15 : 0.5; // less off a ledge
      mesh(sprayGeometry, this.spray, false, matrix.clone().multiply(new THREE.Matrix4().makeTranslation(u, up, v).scale(new THREE.Vector3(size, size, size)))).renderOrder = 3;
    });
    const blocks = fall.solid.map((b): Block => {
      const [ox, oz] = turn(b.x, b.z, w.rot);
      return { ...b, x: x + ox, z: z + oz, rot: (b.rot ?? 0) + w.rot, y0: y + b.y0, y1: y + b.y1 };
    });
    const top = (wx: number, wz: number) => {
      const [u, v] = turn(wx - x, wz - z, -w.rot), found = h.top(u, v);
      return found && y + found.y;
    };
    const id = `${w.id}:${i}`;
    this.solids.add(id, x, z, blocks, [], { x, z, radius: 72, top });
    shown.ids.push(id);
    shown.feet.push({ x: lands[0], z: lands[1], r: 8 });
    for (const b of blocks) shown.feet.push({ x: b.x, z: b.z, r: b.w / 2 });
  }

  // How far a waterfall's headland has raised the ground at a spot in tiles, in metres, where that's turf. Only of those shown.
  raised(x: number, y: number): number {
    for (const { wonder } of this.shown.values()) {
      const r = wonder.kind === 'falls' && this.headlands.raises(wonder, x, y);
      if (r && r.turf) return r.by;
    }
    return 0;
  }
}

// ── The ground of meadows and groves: what grows there, and its colour. ──

export type Cover = Partial<Record<PlantId, number>>;
const LITTER = new THREE.Color('#6a4c35'), DUST = new THREE.Color('#b08356');
const DUSTY = new Set<Wonder['kind']>(['mesas', 'hoodoos', 'arch', 'whale']); // on bare ground, worn down from the same red rock
const TINTS = MEADOWS.map(m => new THREE.Color(m.tint));

// What changes the plants within `radius` tiles of (x, y), if anything does.
export function dressing(wonders: Wonders, x: number, y: number, radius: number, leaves: Leaves): ((x: number, y: number, cover: Cover) => void) | null {
  const about = wonders.near(x, y, radius + MARGIN).filter(w => (w.kind === 'meadow' ? leaves === 'green' : w.kind === 'giants' || DUSTY.has(w.kind)) && Math.hypot(w.x - x, w.y - y) < WONDERS[w.kind].radius + radius);
  if (!about.length) return null;
  return (px, py, cover) => {
    for (const w of about) {
      const much = sway(w, px, py);
      if (much <= 0) continue;
      if (w.kind === 'giants') {
        for (const id of Object.keys(cover) as PlantId[]) cover[id]! *= 1 - 0.88 * much;
        cover.fern = (cover.fern ?? 0) + 0.42 * much * (0.6 + 0.5 * Math.sin(px * 0.9 + 2 * Math.sin(py * 0.6)));
        cover.litter = (cover.litter ?? 0) + 1.5 * much;
      } else if (DUSTY.has(w.kind)) {
        for (const id of Object.keys(cover) as PlantId[]) cover[id]! *= 1 - 0.8 * much;
        cover.scrub = (cover.scrub ?? 0) + 0.09 * much;
      } else {
        const { lead, with: other } = MEADOWS[w.variant % MEADOWS.length], drift = 0.75 + 0.35 * Math.sin(px * 0.55 + 2 * Math.sin(py * 0.4 + w.rot));
        cover[lead] = (cover[lead] ?? 0) + 2.3 * much * drift;
        cover[other] = (cover[other] ?? 0) + 0.8 * much * (1.5 - drift);
      }
    }
  };
}

// What colours the ground in the square `size` tiles across from (x, y), if anything does.
// `settle` false goes only by the wonders already worked out.
export function tinting(wonders: Wonders, x: number, y: number, size: number, leaves: Leaves, settle: boolean): ((x: number, y: number, color: THREE.Color) => void) | null {
  const half = size / 2, about = wonders.near(x + half, y + half, half * Math.SQRT2 + MARGIN, settle).filter(w => w.kind === 'giants' || DUSTY.has(w.kind) || (w.kind === 'meadow' && leaves === 'green'));
  if (!about.length) return null;
  return (px, py, color) => {
    for (const w of about) {
      const much = sway(w, px, py);
      if (much > 0) color.lerp(w.kind === 'giants' ? LITTER : DUSTY.has(w.kind) ? DUST : TINTS[w.variant % TINTS.length], much * (w.kind === 'meadow' ? 0.42 : 0.72));
    }
  };
}

// How loud a waterfall is from `metres` off, 0 to 1.
export const roarAt = (metres: number) => smoothstep(320, 12, metres) ** 2;
