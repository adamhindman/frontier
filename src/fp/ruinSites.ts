// Ruins as climbable geometry. Each site is a list of blocks that serves as
// both the model and the collision, so what you see is what you can stand on.
// Everything here is in world metres.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Tile } from '../ruins';
import { createModelMaterial } from './environment';
import { randomFrom } from './landmarks';
import { Solids, turn, type Block } from './solids';

const TREAD_RISE = 0.5, TREAD_DEPTH = 0.6;

interface Site { mesh: THREE.Mesh; centre: THREE.Vector3; radius: number; top: number }

export interface SiteSpec { id: string; tile: Tile; isCapital: boolean }
type Ground = (x: number, z: number) => number; // terrain height at a world position

function layOut(cx: number, cz: number, isCapital: boolean, rand: () => number, ground: Ground): Block[] {
  const blocks: Block[] = [];
  const between = (a: number, b: number) => a + rand() * (b - a);

  // A stepped pyramid with one stairway and the remains of a temple on top.
  function pyramid(px: number, pz: number, rot: number, tiers: number, tierHeight: number, topHalf: number, inset: number) {
    const datum = ground(px, pz);
    const put = (x: number, z: number, w: number, d: number, y0: number, y1: number, round = false) => {
      const [wx, wz] = turn(x, z, rot);
      blocks.push({ x: px + wx, z: pz + wz, rot, w, d, y0: datum + y0, y1: datum + y1, round });
    };
    for (let t = 0; t < tiers; t++) {
      const half = topHalf + (tiers - 1 - t) * inset;
      put(0, 0, half * 2, half * 2, t === 0 ? -8 : t * tierHeight - 0.1, (t + 1) * tierHeight);
    }
    const height = tiers * tierHeight, treads = Math.round(height / TREAD_RISE);
    // Treads continue below the base so the stairs meet sloping ground.
    for (let i = -10; i < treads; i++) {
      put(0, topHalf + (treads - 1 - i + 0.5) * TREAD_DEPTH, 4.5, TREAD_DEPTH, (i + 1) * TREAD_RISE - 6, (i + 1) * TREAD_RISE);
    }
    const c = topHalf - 1.1;
    for (const [x, z] of [[-c, -c], [c, -c], [-c, 0], [c, 0], [-c, c], [c, c]]) {
      const standing = rand() < 0.65;
      put(x, z, 0.9, 0.9, height, height + (standing ? 4 : between(0.6, 2.6)), true);
    }
    put(0, -c, c * 2 + 1.2, 1.1, height + 4, height + 4.7); // lintel across the back
    put(0, -c + 1.6, 1.8, 1, height, height + 0.95);        // altar
  }

  function tower(x: number, z: number, height: number, width: number) {
    const base = ground(x, z), rot = between(0, 3);
    for (let i = 0; i < 4; i++) {
      const w = width * (1 - i * 0.13);
      blocks.push({ x, z, rot, w, d: w, y0: base + (i ? height * i / 4 : -5), y1: base + height * (i + 1) / 4 });
    }
    const [ox, oz] = turn(width * 0.18, 0, rot); // one broken corner still reaching up
    blocks.push({ x: x + ox, z: z + oz, rot, w: width * 0.24, d: width * 0.5, y0: base + height, y1: base + height * 1.16 });
  }

  function column(x: number, z: number) {
    const base = ground(x, z), w = between(0.8, 1.2);
    blocks.push({ x, z, rot: 0, w, d: w, y0: base - 2, y1: base + between(0.8, 6), round: true });
  }

  function wall(x: number, z: number, rot: number) {
    const length = between(4, 11), pieces = Math.ceil(length / 2);
    for (let i = 0; i < pieces; i++) {
      const [ox, oz] = turn((i + 0.5 - pieces / 2) * 2, 0, rot);
      const base = ground(x + ox, z + oz);
      blocks.push({ x: x + ox, z: z + oz, rot, w: 2.02, d: 0.9, y0: base - 2, y1: base + between(0.4, 3.6) });
    }
  }

  function gateway(x: number, z: number, rot: number) {
    const base = ground(x, z), h = between(4, 5.5);
    for (const side of [-1, 1]) {
      const [ox, oz] = turn(side * 2, 0, rot);
      blocks.push({ x: x + ox, z: z + oz, rot, w: 1.2, d: 1.2, y0: base - 3, y1: base + h });
    }
    blocks.push({ x, z, rot, w: 5.8, d: 1.3, y0: base + h, y1: base + h + 0.9 });
  }

  const facing = between(0, Math.PI * 2);
  const scale = isCapital ? 4.5 : 1;
  const heart = isCapital ? { tiers: 8, h: 3, top: 6, inset: 3.6 } : { tiers: 4 + Math.floor(rand() * 2), h: 2.5, top: 4, inset: 3 };
  pyramid(cx, cz, facing, heart.tiers, heart.h, heart.top, heart.inset);
  const clear = heart.top + heart.tiers * heart.inset * 1.45 + 5; // keep the rest off the pyramid and its stairs

  // Rolls a spot around the pyramid that isn't straight in front of the stairs.
  const spot = (min: number, max: number) => {
    for (;;) {
      const a = between(0, Math.PI * 2), r = between(min, max);
      const x = Math.sin(a) * r, z = Math.cos(a) * r;
      if (Math.abs(x) < 5 && z > 0) continue;
      const [wx, wz] = turn(x, z, facing);
      return [cx + wx, cz + wz] as const;
    }
  };
  const spread = clear + 16 * scale;
  for (let i = 0; i < (isCapital ? 5 : 1); i++) tower(...spot(clear + 4, spread), between(16, 24) * (isCapital ? 1.3 : 1), between(5, 6.5));
  if (isCapital) {
    for (let i = 0; i < 5; i++) {
      const a = facing + (i + 1) * Math.PI / 3, r = clear + 34;
      pyramid(cx + Math.sin(a) * r, cz + Math.cos(a) * r, a + Math.PI, 3 + Math.floor(rand() * 2), 2.5, 3.5, 2.6);
    }
  }
  for (let i = 0; i < 12 * scale; i++) column(...spot(clear, spread));
  for (let i = 0; i < 9 * scale; i++) wall(...spot(clear, spread), facing + Math.round(rand() * 3) * Math.PI / 2);
  // A processional way up to the stairs.
  for (let i = 0; i < (isCapital ? 12 : 4); i++) for (const side of [-1, 1]) {
    const [x, z] = turn(side * 5, clear + i * 6, facing);
    column(cx + x, cz + z);
  }
  const [gx, gz] = turn(0, clear + (isCapital ? 75 : 25), facing);
  gateway(cx + gx, cz + gz, facing);
  return blocks;
}

export function meshOf(blocks: Block[], rand: () => number, material: THREE.Material): THREE.Mesh {
  const stone = new THREE.Color('#a3977c'), moss = new THREE.Color('#6d7350'), c = new THREE.Color();
  const parts = blocks.map(b => {
    const h = b.y1 - b.y0;
    const geo = b.round
      ? new THREE.CylinderGeometry(b.w * 0.46, b.w * 0.54, h, 9).toNonIndexed()
      : new THREE.BoxGeometry(b.w, h, b.d).toNonIndexed();
    geo.rotateY(b.rot).translate(b.x, b.y0 + h / 2, b.z);
    const shade = 0.82 + rand() * 0.3, mossy = rand() * 0.45, n = geo.getAttribute('position').count;
    c.copy(stone).lerp(moss, mossy).multiplyScalar(shade);
    const colors = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.toArray(colors, i * 3);
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return geo;
  });
  const mesh = new THREE.Mesh(mergeGeometries(parts)!, material);
  parts.forEach(g => g.dispose());
  return mesh;
}

export class RuinSites {
  readonly group = new THREE.Group();
  private sites = new Map<string, Site>();
  private material = createModelMaterial(2.2); // or big shaded walls go nearly black

  constructor(private seed: string, private solids: Solids) {}

  // Builds any sites that don't exist yet.
  sync(specs: SiteSpec[], metresPerTile: number, ground: Ground) {
    for (const { id, tile, isCapital } of specs) {
      if (this.sites.has(id)) continue;
      const rand = randomFrom(`${this.seed}:${id}`);
      const x = tile.tileX * metresPerTile, z = tile.tileY * metresPerTile;
      const blocks = layOut(x, z, isCapital, rand, ground);
      const mesh = meshOf(blocks, rand, this.material);
      this.group.add(mesh);
      this.solids.add(id, x, z, blocks);
      this.sites.set(id, {
        mesh, centre: new THREE.Vector3(x, ground(x, z), z),
        radius: Math.max(...blocks.map(b => Math.hypot(b.x - x, b.z - z) + Math.max(b.w, b.d))),
        top: Math.max(...blocks.map(b => b.y1)),
      });
    }
  }

  clear() {
    for (const [id, s] of this.sites) { this.group.remove(s.mesh); s.mesh.geometry.dispose(); this.solids.remove(id); }
    this.sites.clear();
  }

  // The top of a site, for labels and sight lines.
  peak(id: string): THREE.Vector3 | null {
    const s = this.sites.get(id);
    return s ? new THREE.Vector3(s.centre.x, s.top, s.centre.z) : null;
  }

  covers(x: number, z: number, margin = 0): boolean {
    for (const s of this.sites.values()) if (Math.hypot(x - s.centre.x, z - s.centre.z) < s.radius + margin) return true;
    return false;
  }
}
