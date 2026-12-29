// Rabbit traps as you see them: a sapling bent over in an arch, a cord from its
// tip to a peg, and a noose. Sprung, it stands half straight with the cord taut
// to the rabbit (which main.ts lays there, a dead rabbit like any other);
// broken, the sapling is snapped off; raided, it's all torn up and strewn
// about, with what's left of the rabbit. The rules are in traps.ts.

import * as THREE from 'three';
import { raidTracks } from './bearSigns';
import { createModelMaterial } from './environment';
import { randomFrom } from './landmarks';
import { Builder, type Point } from './modelBuilder';
import { createBloodMaterial, pool } from './remains';
import { turn } from './solids';
import type { Trap } from './traps';

const BARK = '#6b5138', PALE = '#c9ab78', CORD = '#c2ad80', FUR = '#86705a', BELLY = '#d8ccb8', FLESH = '#7c2a22', BONE = '#d8ccb0';
const SEEN = 160; // metres
const ROOT = -0.8; // the sapling's foot, metres to the left of the noose

// Where the rabbit lies, metres from the trap's middle in its own frame, and how it's turned.
export const RABBIT_AT = { x: 0.2, z: 0.1, turned: 0.9 };

// Something straight between two points.
function stick(b: Builder, from: Point, to: Point, r0: number, r1: number, hex: string, sides = 6) {
  const a = new THREE.Vector3(...from), along = new THREE.Vector3(...to).sub(a), long = along.length();
  const g = new THREE.CylinderGeometry(r1, r0, long, sides).translate(0, long / 2, 0);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), along.normalize()));
  b.add(g.translate(a.x, a.y, a.z), hex);
}

// Something bent through several, tapering.
function bent(b: Builder, points: Point[], r0: number, r1: number, hex: string, steps = 12, sides = 6) {
  const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));
  const at = (i: number) => curve.getPoint(i / steps).toArray() as Point, r = (i: number) => r0 + (r1 - r0) * i / steps;
  for (let i = 0; i < steps; i++) stick(b, at(i), at(i + 1), r(i), r(i + 1), hex, sides);
}

const cord = (b: Builder, points: Point[]) => bent(b, points, 0.007, 0.007, CORD, 8, 4);
const noose = (b: Builder, at: Point, tilt: Point, r = 0.1) => b.posed(at, tilt, () => b.add(new THREE.TorusGeometry(r, 0.007, 4, 14), CORD));

// The two forked pegs that hold the noose down till something pulls at it.
function pegs(b: Builder) {
  for (const x of [-0.15, 0.15]) {
    stick(b, [x, -0.15, 0], [x, 0.3, 0], 0.016, 0.013, BARK);
    stick(b, [x, 0.22, 0], [x + Math.sign(x) * 0.05, 0.34, 0], 0.01, 0.007, BARK);
  }
}

// at gives the height of the ground at (x, z) in the trap's own frame, above its middle.
function build(trap: Trap, at: (x: number, z: number) => number): THREE.BufferGeometry {
  const b = new Builder(`trap:${trap.x},${trap.y}`), foot = at(ROOT, 0);
  const splinters = (x: number, y: number, z: number) => {
    for (let i = 0; i < 5; i++) stick(b, [x, y - 0.03, z], [x + b.random(-0.04, 0.04), y + b.random(0.04, 0.12), z + b.random(-0.04, 0.04)], 0.012, 0.002, PALE, 4);
  };
  if (trap.state === 'set') {
    bent(b, [[ROOT, foot - 0.25, 0], [ROOT, foot + 0.45, 0], [-0.7, 0.92, 0], [-0.4, 1.14, 0], [-0.12, 1.02, 0], [0, 0.84, 0]], 0.03, 0.01, BARK, 16);
    for (const [x, y, z] of [[-0.62, 1.12, 0.1], [-0.3, 1.24, -0.09]] as Point[]) stick(b, [x - 0.05, y - 0.1, 0], [x, y, z], 0.008, 0.004, BARK, 5);
    cord(b, [[0, 0.85, 0], [0, 0.56, 0], [0, 0.27, 0]]);
    pegs(b);
    stick(b, [-0.19, 0.27, 0], [0.19, 0.27, 0], 0.011, 0.011, PALE);
    noose(b, [0, 0.15, 0], [0, 0, 0]);
    // Twigs stood either side, so that the way through is the noose.
    for (let i = 0; i < 8; i++) {
      const side = i % 2 ? 1 : -1, x = side * (0.24 + Math.floor(i / 2) * 0.09), y = at(x, 0);
      stick(b, [x, y - 0.05, b.random(-0.04, 0.04)], [x, y + b.random(0.2, 0.32), b.random(-0.08, 0.08)], 0.008, 0.005, BARK, 5);
    }
  } else if (trap.state === 'caught') {
    bent(b, [[ROOT, foot - 0.25, 0], [ROOT, foot + 0.5, 0], [-0.72, 1.05, 0], [-0.52, 1.42, 0.02], [-0.3, 1.55, 0.04]], 0.03, 0.01, BARK);
    const low = at(RABBIT_AT.x, RABBIT_AT.z);
    cord(b, [[-0.3, 1.55, 0.04], [-0.05, 0.8, 0.07], [RABBIT_AT.x, low + 0.1, RABBIT_AT.z]]);
    pegs(b);
    stick(b, [0.3, at(0.3, -0.25) + 0.015, -0.3], [0.45, at(0.45, 0) + 0.015, -0.02], 0.011, 0.011, PALE);
  } else {
    // Snapped off, whether by the rabbit that got away or whatever came after it.
    const high = foot + 0.42, strewn = trap.state === 'raided';
    stick(b, [ROOT, foot - 0.25, 0], [ROOT + 0.03, high, 0], 0.03, 0.025, BARK);
    splinters(ROOT + 0.03, high, 0);
    const lie = (x: number, z: number, heading: number, long: number, r: number, hex = BARK) => {
      const dx = Math.cos(heading) * long / 2, dz = Math.sin(heading) * long / 2;
      stick(b, [x - dx, at(x - dx, z - dz) + r, z - dz], [x + dx, at(x + dx, z + dz) + r, z + dz], r, r * 0.5, hex);
    };
    if (!strewn) {
      stick(b, [ROOT + 0.04, high - 0.02, 0.02], [0.1, at(0.1, 0.25) + 0.02, 0.25], 0.024, 0.008, BARK);
      cord(b, [[0.1, at(0.1, 0.25) + 0.02, 0.25], [0.3, at(0.3, 0.1) + 0.01, 0.1], [0.36, at(0.36, -0.12) + 0.01, -0.12]]);
      stick(b, [0, -0.15, -0.15], [0, 0.3, -0.15], 0.016, 0.013, BARK);
      lie(0.2, -0.3, 0.6, 0.35, 0.013);
    } else {
      // The sapling in pieces, the pegs pulled out and flung, the cord dragged off.
      lie(0.5, -0.9, 0.4, 0.8, 0.022);
      lie(-0.7, 1.2, 2.2, 0.55, 0.014);
      for (let i = 0; i < 7; i++) lie(b.random(-1.6, 1.6), b.random(-1.6, 1.6), b.random(0, 6), b.random(0.15, 0.4), 0.011, i % 3 ? BARK : PALE);
      cord(b, [[0.1, at(0.1, 0.1) + 0.01, 0.1], [0.5, at(0.5, 0.5) + 0.01, 0.5], [0.4, at(0.4, 0.9) + 0.01, 0.9], [0.9, at(0.9, 1.3) + 0.01, 1.3]]);
      // What's left of the rabbit: a torn skin, bones, a foot or two, and fur everywhere.
      const bit = (x: number, z: number, rx: number, ry: number, hex: string) => b.blob(x, at(x, z) + ry * 0.6, z, rx, ry, hex);
      bit(0.25, 0.2, 0.1, 0.035, FUR); bit(0.33, 0.13, 0.07, 0.03, BELLY); bit(0.2, 0.12, 0.06, 0.035, FLESH);
      bit(-0.5, -0.6, 0.055, 0.03, FUR); bit(1.1, 0.7, 0.045, 0.025, FLESH);
      lie(0.35, 0.32, 0.8, 0.11, 0.008, BONE); lie(0.05, 0.24, 2.3, 0.09, 0.007, BONE); lie(1.0, 0.62, 1.2, 0.12, 0.014, FUR); lie(-0.42, -0.66, 0.2, 0.11, 0.013, FUR);
      for (let i = 0; i < 26; i++) {
        const a = b.random(0, Math.PI * 2), d = 1.7 * b.random() ** 0.7, r = b.random(0.012, 0.032);
        bit(0.2 + Math.cos(a) * d, 0.1 + Math.sin(a) * d, r, r * 0.45, i % 3 ? BELLY : FUR);
      }
    }
  }
  return b.build().geometry;
}

interface Shown { state: Trap['state']; parts: THREE.Mesh[] }

export class TrapModels {
  readonly group = new THREE.Group();
  private material = createModelMaterial(2.2, true);
  private blood = createBloodMaterial();
  private shown = new Map<Trap, Shown>();

  // height is the ground's, in metres at a spot in metres. You're at (px, pz) metres.
  update(traps: Trap[], metresPerTile: number, height: (x: number, z: number) => number, px: number, pz: number) {
    const near = new Set(traps.filter(t => Math.hypot(t.x * metresPerTile - px, t.y * metresPerTile - pz) < SEEN));
    for (const [trap, s] of this.shown) if (!near.has(trap) || s.state !== trap.state) { this.remove(s); this.shown.delete(trap); }
    for (const trap of near) {
      if (this.shown.has(trap)) continue;
      const x = trap.x * metresPerTile, z = trap.y * metresPerTile, y = height(x, z);
      const own = (lx: number, lz: number) => { const [dx, dz] = turn(lx, lz, trap.heading); return height(x + dx, z + dz) - y; };
      const mesh = new THREE.Mesh(build(trap, own), this.material), parts = [mesh];
      mesh.rotation.y = trap.heading;
      if (trap.state === 'raided') {
        const [dx, dz] = turn(0.25, 0.15, trap.heading);
        const blood = new THREE.Mesh(pool(0.35, randomFrom(`trap-blood:${trap.x},${trap.y}`), (bx, bz) => height(x + dx + bx, z + dz + bz) - y), this.blood);
        blood.position.set(dx, 0, dz);
        parts.push(blood, new THREE.Mesh(raidTracks(x, z, height, trap.raider), this.material));
      }
      for (const p of parts) p.position.add(new THREE.Vector3(x, y, z));
      this.group.add(...parts);
      this.shown.set(trap, { state: trap.state, parts });
    }
  }

  // The nearest trap still set along a ray, if any: anywhere about its arch and noose.
  pick(ray: THREE.Raycaster): Trap | null {
    let nearest = ray.far, found: Trap | null = null;
    const box = new THREE.Box3(new THREE.Vector3(ROOT - 0.1, -0.1, -0.2), new THREE.Vector3(0.55, 1.25, 0.2));
    for (const [trap, { state, parts: [mesh] }] of this.shown) {
      if (state !== 'set') continue;
      const local = ray.ray.clone().applyMatrix4(mesh.matrixWorld.clone().invert());
      const at = box.containsPoint(local.origin) ? local.origin : local.intersectBox(box, new THREE.Vector3());
      const d = at ? at.distanceTo(local.origin) : Infinity;
      if (d < nearest) { nearest = d; found = trap; }
    }
    return found;
  }

  clear() {
    for (const s of this.shown.values()) this.remove(s);
    this.shown.clear();
  }

  private remove({ parts }: Shown) {
    this.group.remove(...parts);
    for (const p of parts) p.geometry.dispose();
  }
}
