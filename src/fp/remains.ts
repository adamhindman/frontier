// What's left of an animal you've harvested: its bones, lying as it lay, in a
// pool of blood spread over the ground. They stay for as long as you play, up
// to MOST of them, but like the animals they aren't saved.

import * as THREE from 'three';
import { addHorizonFog, createModelMaterial } from './environment';
import { Builder, type Point } from './modelBuilder';
import { randomFrom } from './landmarks';

const MOST = 60; // the oldest go first
const BONE = '#d8ccb0', MARROW = '#a8705c', SOCKET = '#2a1d18', GRISTLE = '#7c2a22';

// The bones of an animal a metre high at the shoulder, lying on its side with
// its legs towards +x and its head towards +z.
function skeleton(): THREE.BufferGeometry {
  const b = new Builder('skeleton');
  const bone = (points: Point[], radius: number, hex = BONE) =>
    b.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p))), points.length * 3, radius, 5), hex, 0.1);
  const knob = ([x, y, z]: Point, r: number, hex = BONE) => b.rock(x, y, z, r, r * 0.8, r, hex, 0.15, 0);

  // The backbone, curving up into the neck, with a knob to each joint.
  const back: Point[] = [[-0.06, 0.05, -0.72], [-0.15, 0.07, -0.45], [-0.17, 0.08, -0.1], [-0.15, 0.08, 0.25], [-0.2, 0.06, 0.5], [-0.14, 0.05, 0.68]];
  bone(back, 0.022, MARROW);
  const line = new THREE.CatmullRomCurve3(back.map(p => new THREE.Vector3(...p)));
  for (let i = 0; i <= 22; i++) { const p = line.getPoint(i / 22); knob([p.x, p.y, p.z], 0.02 + 0.018 * Math.sin(Math.PI * i / 22)); }

  // Ribs: the upper side still arching over, the under side flat on the ground.
  for (let i = 0; i < 8; i++) {
    const z = -0.2 + i * 0.068, wide = 0.34 - 0.012 * (i - 3) ** 2 * 0.8, high = wide * 0.85, slant = -0.06;
    bone([[-0.16, 0.09, z], [-0.1, high * 0.85, z + slant * 0.3], [0.06, high, z + slant * 0.7], [-0.14 + wide, high * 0.6, z + slant]], 0.011);
    bone([[-0.16, 0.07, z], [-0.04, 0.02, z + slant * 0.4], [-0.1 + wide, 0.025, z + slant]], 0.011);
  }
  // Hips and shoulder blades.
  b.posed([-0.1, 0.1, -0.47], [0.3, 0.2, -0.5], () => b.rock(0, 0, 0, 0.12, 0.035, 0.09, BONE, 0.25));
  b.posed([-0.06, 0.2, 0.3], [0.2, 0.3, -0.4], () => b.rock(0, 0, 0, 0.12, 0.018, 0.065, BONE, 0.2));

  // Leg bones, pulled about a little: thigh and shin, or the two of a foreleg.
  const legs: [Point, Point, Point][] = [
    [[0, 0.08, -0.45], [0.28, 0.04, -0.36], [0.56, 0.03, -0.52]],
    [[0.02, 0.04, -0.56], [0.24, 0.03, -0.66], [0.5, 0.03, -0.74]],
    [[0.1, 0.1, 0.34], [0.33, 0.04, 0.42], [0.62, 0.03, 0.36]],
    [[0.06, 0.04, 0.4], [0.28, 0.03, 0.56], [0.52, 0.03, 0.62]],
  ];
  for (const [top, knee, foot] of legs) {
    const gap = (p: Point, q: Point, t: number) => p.map((v, i) => v + (q[i] - v) * t) as Point;
    bone([top, gap(top, knee, 0.95)], 0.02);
    bone([gap(knee, foot, 0.06), foot], 0.015);
    knob(top, 0.034); knob(knee, 0.034, GRISTLE); knob(foot, 0.026);
  }
  // The skull, on its side at the end of the neck.
  b.posed([-0.08, 0.075, 0.78], [0.12, 0.5, 0.3], () => {
    b.rock(0, 0, 0, 0.075, 0.07, 0.1, BONE, 0.08);
    b.add(new THREE.CylinderGeometry(0.028, 0.06, 0.24, 6).rotateX(Math.PI / 2).translate(0.01, -0.01, 0.17), BONE);
    b.rock(0.03, 0.055, 0.06, 0.026, 0.018, 0.026, SOCKET, 0.1);
    b.rock(0.012, 0.012, 0.285, 0.014, 0.014, 0.012, SOCKET, 0.1);
  });
  bone([[0.02, 0.025, 0.74], [0.08, 0.02, 0.86], [0.1, 0.02, 1.0]], 0.014); // the jaw
  for (const p of [[0.05, 0.03, 0.05], [0.16, 0.03, -0.2], [-0.02, 0.03, -0.3]] as Point[]) b.rock(...p, 0.045, 0.02, 0.06, GRISTLE, 0.3);
  return b.build().geometry;
}

export function createBloodMaterial(): THREE.Material {
  const mat = new THREE.MeshLambertMaterial({
    vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -6,
  });
  mat.onBeforeCompile = addHorizonFog;
  mat.customProgramCacheKey = () => 'blood';
  return mat;
}

// A pool about `radius` metres across from the middle, ragged at the edge and
// with a few splashes about it, following the ground: at(dx, dz) is its height
// there above the middle's.
export function pool(radius: number, rand: () => number, at: (dx: number, dz: number) => number): THREE.BufferGeometry {
  const positions: number[] = [], colors: number[] = [];
  const spill = (cx: number, cz: number, r: number, sides: number) => {
    const waves = [2, 3, 5].map(n => ({ n, by: (0.05 + rand() * 0.13) / Math.sqrt(n / 2), from: rand() * Math.PI * 2 }));
    const edge = (a: number) => r * (1 + waves.reduce((sum, w) => sum + w.by * Math.sin(w.n * a + w.from), 0));
    // Dark and deep in the middle, thinning over the last of it.
    const rings = [[0, 0.95, 0.5], [0.45, 0.95, 0.6], [0.88, 0.9, 1], [1, 0, 1.1]];
    const corner = (ring: number, k: number) => {
      const [out, alpha, light] = rings[ring], a = k / sides * Math.PI * 2, d = out * edge(a);
      const x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
      positions.push(x, at(x, z) + 0.015, z);
      colors.push(0.16 * light, 0.008 * light, 0.006 * light, alpha);
    };
    for (let ring = 0; ring + 1 < rings.length; ring++) for (let k = 0; k < sides; k++) {
      corner(ring, k); corner(ring + 1, k + 1); corner(ring + 1, k);
      if (ring) { corner(ring, k); corner(ring, k + 1); corner(ring + 1, k + 1); }
    }
  };
  spill(0, 0, radius, 28);
  for (let i = 0; i < 7; i++) {
    const a = rand() * Math.PI * 2, d = radius * (1.1 + rand() * 0.45);
    spill(Math.cos(a) * d, Math.sin(a) * d, radius * (0.04 + rand() * 0.09), 9);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 4));
  g.computeVertexNormals();
  return g;
}

export interface Lying {
  x: number; z: number; // metres, the middle of it
  heading: number;      // the way it faced, radians, 0 facing +z
  side: number;         // 1 if it lay on its right, -1 on its left
  size: number;         // metres high at the shoulder, when it stood
  kind: string;         // what it was (herds.ts)
  day: number;          // when it was left, in days
  picked?: boolean;     // whether there's nothing left on it for a bear or wolves, as when they ate it themselves
}
const SMELLS = 1; // days the bones and blood draw them
export type Left = { kind: string; x: number; z: number; day: number; picked: boolean };

export class Remains {
  readonly group = new THREE.Group();
  private bones = skeleton();
  private bone = createModelMaterial(2.2, true);
  private blood = createBloodMaterial();
  private lying: (Left & { r: number; parts: THREE.Mesh[] })[] = [];

  // surface is the height of the ground as drawn. In water there's no pool.
  add({ x, z, heading, side, size, kind, day, picked = false }: Lying, surface: (x: number, z: number) => number, inWater: boolean) {
    const y = surface(x, z), r = 0.12 + size * 0.75, parts: THREE.Mesh[] = [];
    const bones = new THREE.Mesh(this.bones, this.bone), reach = Math.max(0.3, size * 0.5);
    const normal = new THREE.Vector3(surface(x - reach, z) - surface(x + reach, z), reach * 2, surface(x, z - reach) - surface(x, z + reach)).normalize();
    bones.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), normal).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), heading));
    bones.scale.set(size * side, size, size);
    bones.position.set(x, y + 0.02, z); // clear of the blood, which would drown a rabbit's
    parts.push(bones);
    if (!inWater) {
      const blood = new THREE.Mesh(pool(r, randomFrom(`blood:${x}:${z}`), (dx, dz) => surface(x + dx, z + dz) - y), this.blood);
      blood.position.set(x, y, z);
      parts.push(blood);
    }
    this.group.add(...parts);
    this.lying.push({ x, z, r, parts, kind, day, picked });
    if (this.lying.length > MOST) this.drop(this.lying.shift()!);
  }

  // Where grass shouldn't hide them.
  get bare(): { x: number; z: number; r: number }[] { return this.lying.map(({ x, z, r }) => ({ x, z, r: r * 0.85 })); }

  // Those that bears and wolves still smell. Once they've been at one, set its `picked`.
  smelly(today: number): Left[] { return this.lying.filter(l => !l.picked && today - l.day < SMELLS); }

  clear() { this.lying.forEach(l => this.drop(l)); this.lying = []; }

  private drop({ parts }: { parts: THREE.Mesh[] }) {
    this.group.remove(...parts);
    for (const p of parts) if (p.geometry !== this.bones) p.geometry.dispose();
  }
}
