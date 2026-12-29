// Signs of a grizzly about: about each bear's home (herds.ts), patches of turf
// it has torn up digging for roots, and trails of its broad, clawed prints
// across dry ground. They're there whether the bear is or not, the same each
// time, and drawn only near you. Nothing here is saved.

import * as THREE from 'three';
import { createModelMaterial } from './environment';
import { CELL, herdIn, type HerdTerrain, type Raider } from './herds';
import { randomFrom } from './landmarks';
import { Builder } from './modelBuilder';

const SEEN = 220;   // metres within which they're drawn
const SPREAD = 35;  // metres from a bear's home they're found
const DIGGINGS = [6, 10], TRAILS = [2, 4], STEPS = [8, 14];
const STRIDE = 1.25; // metres between one print and the next

// Where something stands at (x, z) metres, `lift` above the ground, in the model's own frame.
type At = (x: number, z: number, lift: number) => [number, number, number];

// One print, at (x, z) metres.
function print(b: Builder, x: number, z: number, heading: number, at: At) {
  const fx = Math.sin(heading), fz = Math.cos(heading);
  const spot = (along: number, across: number, r: number, h: number, hex: string) =>
    b.blob(...at(x + fx * along + fz * across, z + fz * along - fx * across, 0.02), r, h, hex);
  spot(-0.06, 0, 0.085, 0.014, '#1f1610');
  spot(0.04, 0, 0.09, 0.014, '#1f1610');
  for (let toe = -2; toe <= 2; toe++) {
    const across = toe * 0.045, along = 0.15 - Math.abs(toe) * 0.014;
    spot(along, across, 0.026, 0.012, '#1c140e');
    spot(along + 0.07, across * 1.1, 0.011, 0.008, '#18110c');
  }
}

// And a wolf's: smaller and narrower, with four toes.
export function pawPrint(b: Builder, x: number, z: number, heading: number, at: At) {
  const fx = Math.sin(heading), fz = Math.cos(heading);
  const spot = (along: number, across: number, r: number, hex: string) => b.blob(...at(x + fx * along + fz * across, z + fz * along - fx * across, 0.02), r, 0.012, hex);
  spot(0, 0, 0.042, '#1f1610');
  for (const [along, across] of [[0.045, -0.045], [0.08, -0.018], [0.08, 0.018], [0.045, 0.045]]) spot(along, across, 0.02, '#1c140e');
}

// The tracks of a bear, or a few wolves, that came to a smoking rack or a trap at (x, z) metres:
// in from one side, once round it and off again. Its middle at the origin.
export function raidTracks(x: number, z: number, surface: (x: number, z: number) => number, by: Raider = 'bear'): THREE.BufferGeometry {
  const b = new Builder(`raid:${Math.round(x)},${Math.round(z)}`), base = surface(x, z), first = b.random(0, Math.PI * 2);
  const at: At = (px, pz, lift) => [px - x, surface(px, pz) - base + lift, pz - z];
  const OUT = 11, wolves = by === 'wolves', stride = wolves ? 0.7 : STRIDE, apart = wolves ? 0.09 : 0.22; // metres
  for (let n = 0; n < (wolves ? 3 : 1); n++) {
    const path: [number, number][] = [], from = first + n * 0.35, round = 2.1 + n * 0.45;
    for (let d = OUT; d > round; d -= stride) path.push([x + Math.cos(from) * d, z + Math.sin(from) * d]);
    const turns = Math.PI * 2.3, steps = Math.round(turns * round / stride);
    for (let i = 0; i <= steps; i++) { const t = from + turns * i / steps; path.push([x + Math.cos(t) * round, z + Math.sin(t) * round]); }
    for (let d = round + stride; d < OUT; d += stride) path.push([x + Math.cos(from + turns) * d, z + Math.sin(from + turns) * d]);
    for (let i = 0; i + 1 < path.length; i++) {
      const [px, pz] = path[i], heading = Math.atan2(path[i + 1][0] - px, path[i + 1][1] - pz), side = i % 2 ? apart : -apart;
      (wolves ? pawPrint : print)(b, px + Math.cos(heading) * side, pz - Math.sin(heading) * side, heading, at);
    }
  }
  return b.build().geometry;
}

export class BearSigns {
  readonly group = new THREE.Group();
  private material = createModelMaterial(2.2);
  private sites = new Map<string, THREE.Mesh | null>(); // by cell; null where there's no bear
  private lookedAt = -Infinity;

  constructor(private terrain: HerdTerrain, private seed: string) {}

  // You're at (px, pz) metres; m metres to a tile; surface the height of the
  // ground as drawn. Looks again every few seconds.
  update(clock: number, px: number, pz: number, m: number, surface: (x: number, z: number) => number) {
    if (clock - this.lookedAt < 2) return;
    this.lookedAt = clock;
    const span = Math.ceil((SEEN + SPREAD) / m / CELL), pcx = Math.floor(px / m / CELL), pcy = Math.floor(pz / m / CELL);
    const near = new Set<string>();
    for (let cy = pcy - span; cy <= pcy + span; cy++) for (let cx = pcx - span; cx <= pcx + span; cx++) {
      const key = `${cx},${cy}`;
      near.add(key);
      if (this.sites.has(key)) continue;
      const plan = herdIn(this.terrain, this.seed, cx, cy);
      const mesh = plan?.kind === 'bear' ? this.build(key, plan.x * m, plan.y * m, m, surface) : null;
      if (mesh) this.group.add(mesh);
      this.sites.set(key, mesh);
    }
    for (const [key, mesh] of this.sites) {
      if (mesh) mesh.visible = Math.hypot(mesh.position.x - px, mesh.position.z - pz) < SEEN + SPREAD;
      if (near.has(key)) continue;
      if (mesh) { this.group.remove(mesh); mesh.geometry.dispose(); }
      this.sites.delete(key);
    }
  }

  clear() {
    for (const mesh of this.sites.values()) if (mesh) { this.group.remove(mesh); mesh.geometry.dispose(); }
    this.sites.clear();
    this.lookedAt = -Infinity;
  }

  private build(key: string, hx: number, hz: number, m: number, surface: (x: number, z: number) => number): THREE.Mesh | null {
    const rand = randomFrom(`bear-signs:${this.seed}:${key}`), b = new Builder(`bear-signs:${key}`);
    const between = ([a, c]: number[]) => a + Math.floor(rand() * (c - a + 1));
    const base = surface(hx, hz);
    const dry = (x: number, z: number) => this.terrain.sample(x / m, z / m).wet < -0.15;
    // Where something stands at (x, z) metres, from the home.
    const at = (x: number, z: number, lift: number): [number, number, number] => [x - hx, surface(x, z) - base + lift, z - hz];

    // Diggings: a shallow scrape of bare earth, the torn sod and clods thrown out round it.
    for (let i = between(DIGGINGS); i > 0; i--) {
      const t = rand() * Math.PI * 2, d = SPREAD * Math.sqrt(rand()), x = hx + Math.cos(t) * d, z = hz + Math.sin(t) * d;
      if (!dry(x, z)) continue;
      const size = 0.8 + rand() * 0.8;
      b.blob(...at(x, z, 0), size, 0.04, '#3d2c1e');
      b.blob(...at(x + size * 0.3, z - size * 0.2, 0.01), size * 0.6, 0.04, '#4a3624');
      for (let c = between([7, 12]); c > 0; c--) {
        const a = rand() * Math.PI * 2, r = size * (0.8 + rand() * 0.8), cx = x + Math.cos(a) * r, cz = z + Math.sin(a) * r;
        b.blob(...at(cx, cz, 0.06), 0.18 + rand() * 0.25, 0.1 + rand() * 0.12, rand() < 0.35 ? '#4b5a2c' : rand() < 0.5 ? '#3b2b1d' : '#4d3a28');
      }
    }

    // Trails of prints, the left and right feet in turn: a broad pad, a row
    // of five toes, and claw marks beyond them.
    for (let i = between(TRAILS); i > 0; i--) {
      const t = rand() * Math.PI * 2, d = SPREAD * Math.sqrt(rand());
      let x = hx + Math.cos(t) * d, z = hz + Math.sin(t) * d, heading = rand() * Math.PI * 2;
      for (let s = between(STEPS); s > 0; s--) {
        heading += (rand() - 0.5) * 0.25;
        const fx = Math.sin(heading), fz = Math.cos(heading), side = s % 2 ? 1 : -1;
        x += fx * STRIDE; z += fz * STRIDE;
        const px = x + fz * side * 0.22, pz = z - fx * side * 0.22;
        if (dry(px, pz)) print(b, px, pz, heading, at);
      }
    }
    const geometry = b.build().geometry as THREE.BufferGeometry | null; // none, if it was all water
    if (!geometry) return null;
    const mesh = new THREE.Mesh(geometry, this.material);
    mesh.position.set(hx, base, hz);
    return mesh;
  }
}
