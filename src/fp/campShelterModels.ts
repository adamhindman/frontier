// The shelters of your camp as you see them (campShelter.ts has the rules): the
// lean-to, a frame of poles thatched with boughs, and the tent, sewn hides over
// a ridge pole, its front propped up as an awning. Also what you bump into, and
// picking a lean-to.

import * as THREE from 'three';
import { eyesUnder, LEAN_TO_HIGH as HIGH, leanToRoof as slope, SIZE, type Side } from './campShelter';
import { createModelMaterial } from './environment';
import { Builder, type Point } from './modelBuilder';
import { shelter } from './shelter';
import { turn, type Solids } from './solids';

// Metres. The open side is towards +x, and the bed lies along z at the origin.
const { back, front, long } = SIZE, HALF = long / 2, SUNK = 0.45; // how far it all goes on down into the ground, for where that slopes
const WOOD = '#6b5138', CUT = '#b08d5f', CORD = '#a08a62';
const BOUGHS = ['#3f5a34', '#4a6338', '#566b3b', '#465a39', '#5f6a3c'], UNDER = '#4a4a2e';
const HIDES = ['#94714d', '#a27f59', '#876544', '#9a774f'], THREAD = '#4c3524';
const BESIDE = 1; // metres from one that count as beside it
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

const pole = (b: Builder, from: Point, to: Point, r = 0.035, hex = WOOD) => {
  const way = new THREE.Vector3(...to).sub(new THREE.Vector3(...from)), g = new THREE.CylinderGeometry(r * 0.75, r, way.length(), 7);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.clone().normalize()));
  b.add(g.translate((from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2), hex, 0.12);
};

export function drawLeanTo(b: Builder, done = true) {
  // Two forked posts, and the ridge laid in their forks.
  for (const s of [-1, 1]) {
    const z = s * (HALF - 0.08);
    pole(b, [front - 0.1, -SUNK, z], [front - 0.12, HIGH - 0.12, z], 0.05);
    for (const f of [-1, 1]) pole(b, [front - 0.12, HIGH - 0.16, z], [front - 0.12 + f * 0.1, HIGH + 0.08, z + f * 0.02], 0.03);
    b.drum(front - 0.12, HIGH - 0.12, z, 0.06, 0.06, 0.06, CORD, 8);
  }
  pole(b, [front - 0.12, HIGH - 0.04, -HALF - 0.15], [front - 0.12, HIGH - 0.03, HALF + 0.15], 0.045);
  // The rafters, down to the ground behind.
  const rafters = done ? 7 : 3;
  for (let i = 0; i < rafters; i++) {
    const z = lerp(-HALF + 0.06, HALF - 0.06, i / (rafters - 1)) + b.random(-0.03, 0.03), low = -back - SUNK * (front + back) / HIGH;
    pole(b, [low, slope(low) - 0.05, z], [front + b.random(0, 0.1), slope(front) - 0.02, z + b.random(-0.04, 0.04)], 0.032);
  }
  if (!done) {
    // The rest of the poles and boughs, cut and lying ready.
    for (let i = 0; i < 5; i++) pole(b, [-0.75 + i * 0.09, 0.05, -HALF - 0.5 + b.random(-0.1, 0.1)], [-0.6 + i * 0.09, 0.05, HALF - 0.9], 0.03, i % 2 ? CUT : WOOD);
    for (let i = 0; i < 9; i++) bough(b, [b.random(-0.7, -0.2), 0.08 + i * 0.015, HALF + b.random(0.25, 0.6)], [b.random(-0.3, 0.3), 0, 1], 0.6, i);
    return;
  }
  for (const t of [0.25, 0.5, 0.75]) { const x = lerp(-back, front, t); pole(b, [x, slope(x) - 0.01, -HALF - 0.05], [x, slope(x) - 0.01, HALF + 0.05], 0.022); }
  // A dark layer to keep out the light, then boughs from the bottom up, each row over the last, their tips down the slope.
  const at = (x: number, z: number, up: number): Point => [x - up * 0.74, slope(x) + up * 0.67, z];
  b.loft([-back - 0.18, -0.4, 0.2, front - 0.02].map(x => Array.from({ length: 9 }, (_, k) => at(x, lerp(-HALF, HALF, k / 8), 0.05))), UNDER, 0.2);
  const ROWS = 9, ACROSS = 15;
  for (let r = 0; r < ROWS; r++) for (let k = 0; k < ACROSS; k++) {
    const x = lerp(-back + 0.12, front + 0.08, r / (ROWS - 1)), z = lerp(-HALF, HALF, (k + (r % 2) * 0.5) / ACROSS) + b.random(-0.06, 0.06);
    bough(b, at(x, z, 0.09 + b.random(0, 0.05)), [-0.67, -0.74, b.random(-0.3, 0.3)], b.random(0.42, 0.58), r * 3 + k);
  }
  // A few leaned against the ends, to stop the draught.
  for (const s of [-1, 1]) for (let i = 0; i < 9; i++) {
    const x = lerp(-back + 0.1, 0.42, i / 8), top = slope(x);
    b.loft([[[x - 0.17, -SUNK, s * (HALF + 0.12)], [x + 0.17, -SUNK, s * (HALF + 0.12)]], [[x - 0.13, top * 0.55, s * (HALF + 0.05)], [x + 0.13, top * 0.6, s * (HALF + 0.05)]], [[x - 0.05, top + 0.05, s * HALF], [x + 0.05, top + 0.09, s * HALF]]], BOUGHS[i % BOUGHS.length], 0.22);
  }
}

// A leafy bough: a flat spray either side of its stem, from its cut end `at`, pointing `way`.
function bough(b: Builder, at: Point, way: Point, size: number, i: number) {
  const run = new THREE.Vector3(...way).normalize(), side = new THREE.Vector3(0, 1, 0).cross(run).normalize(), up = run.clone().cross(side);
  const spot = (along: number, across: number, lift: number): Point => {
    const p = new THREE.Vector3(...at).addScaledVector(run, along * size).addScaledVector(side, across * size).addScaledVector(up, lift);
    return [p.x, p.y, p.z];
  };
  const hex = BOUGHS[i % BOUGHS.length], droop = b.random(0.01, 0.05);
  for (const s of [-1, 1]) {
    b.loft([[spot(0, 0, 0.02), spot(0, 0, 0.02)], [spot(0.3, 0, 0.03), spot(0.22, s * 0.24, -droop)], [spot(0.65, 0, 0.02), spot(0.62, s * 0.28, -droop)], [spot(1, 0, -0.01), spot(0.98, s * 0.06, -droop)]], hex, 0.25);
  }
}

export function drawTent(b: Builder) {
  const RIDGE = 1.72, over = 0.05, flap = 2; // metres: the ridge, how far to the back of the bed's middle it is, and the awning's edge
  const ridge = -over, z0 = -HALF, z1 = HALF;
  // Poles: a pair crossed at each end, the ridge in the crook of them, and two props.
  for (const z of [z0 + 0.05, z1 - 0.05]) {
    pole(b, [-back + 0.02, -SUNK * 0.5, z], [ridge + 0.1, RIDGE + 0.22, z], 0.032);
    pole(b, [0.55, -SUNK * 0.5, z], [ridge - 0.09, RIDGE + 0.22, z], 0.032);
    b.drum(ridge, RIDGE - 0.03, z, 0.055, 0.055, 0.07, CORD, 8);
    pole(b, [front, -SUNK, z], [front - 0.03, flap + 0.08, z], 0.028);
  }
  pole(b, [ridge, RIDGE + 0.02, z0 - 0.18], [ridge, RIDGE + 0.03, z1 + 0.18], 0.034);
  // The hides, in two rows of panels down the back and one out over the front, sagging a little between the poles.
  const sag = (k: number, by: number) => Math.sin(k * Math.PI) * by;
  const sheet = (from: [number, number], to: [number, number], by: number, first: number, belly = 0) => {
    const spot = (t: number, k: number): Point => [lerp(from[0], to[0], t), lerp(from[1], to[1], t) - sag(k, by) * Math.sin(Math.min(1, t * 1.4) * Math.PI / 2 + 0.3) - Math.sin(t * Math.PI) * belly, lerp(z0 - 0.04, z1 + 0.04, k)];
    for (let p = 0; p < 4; p++) {
      const cols = [0, 1, 2, 3].map(i => (p + i / 3) / 4);
      b.loft([0, 0.25, 0.5, 0.75, 1].map(t => cols.map(k => spot(t, k))), HIDES[(p + first) % HIDES.length], 0.05);
      if (p) for (let i = 0; i < 12; i++) { // the seam, laced
        const [x, y, z] = spot((i + 0.5) / 12, p / 4);
        b.add(new THREE.BoxGeometry(0.008, 0.012, 0.04).rotateX(i % 2 ? 0.2 : -0.2).translate(x, y + 0.012, z), THREAD, 0.1);
      }
    }
  };
  // The back is one straight slope, or snow would lie along a kink in it.
  const low: [number, number] = [-back - 0.12, -SUNK], half: [number, number] = [lerp(ridge, low[0], 0.52), lerp(RIDGE + 0.06, low[1], 0.52)];
  sheet([ridge, RIDGE + 0.06], half, 0.02, 0);
  sheet([half[0], half[1] + 0.01], low, 0.02, 2);
  sheet([ridge, RIDGE + 0.06], [front, flap], 0.09, 1, 0.05);
  // The ends, closed from the back round to the front of the bed.
  for (const [z, s] of [[z0, -1], [z1, 1]]) {
    b.loft([[[ridge, RIDGE + 0.04, z], [ridge, RIDGE + 0.04, z], [ridge, RIDGE + 0.04, z]], [[half[0], half[1], z], [-0.1, 0.72, z + s * 0.03], [0.38, 0.72, z]], [[low[0], -SUNK, z], [-0.1, -SUNK, z + s * 0.05], [0.6, -SUNK, z]]], HIDES[s > 0 ? 1 : 2], 0.05);
    // Guys, from the awning's corners.
    const peg: Point = [front + 0.75, 0, z + s * 0.45];
    pole(b, [front, flap + 0.03, z], peg, 0.008, CORD);
    pole(b, [peg[0] - 0.02, 0.1, peg[2]], [peg[0] + 0.05, -SUNK, peg[2] + s * 0.03], 0.02, CUT);
  }
}

/** What you're to see. In tiles, with heading as the bed's. */
export interface Standing { x: number; y: number; heading: number; open: Side; kind: 'leanTo' | 'tent'; built: number }
interface Shown { look: string; kind: Standing['kind']; mesh: THREE.Mesh; solid: string | null }
let made = 0; // for the ids of what you bump into

export class CampShelters<T extends object> {
  readonly group = new THREE.Group();
  private material = createModelMaterial(2.2, true, false, 0, false, { from: 0.35, full: 0.7, most: 0.95 });
  private shapes = new Map<string, THREE.BufferGeometry>();
  private shown = new Map<T, Shown>();
  /** Told where one stood that's gone, in world metres, so that grass can grow there. */
  onGone: (x: number, z: number) => void = () => {};

  constructor(private solids: Solids) {}

  // Which a ray meets first within its reach, if any, and how many metres away.
  pick(ray: THREE.Raycaster): { of: T; distance: number } | null {
    let found: { of: T; distance: number } | null = null;
    for (const [of, { mesh }] of this.shown) {
      const hit = ray.intersectObject(mesh)[0];
      if (hit && hit.distance <= ray.far && hit.distance < (found?.distance ?? Infinity)) found = { of, distance: hit.distance };
    }
    return found;
  }

  // The same, or the one whose floor it meets.
  pickInside(ray: THREE.Raycaster): T | null {
    const hit = this.pick(ray);
    if (hit) return hit.of;
    const { origin, direction } = ray.ray;
    for (const [of, { mesh }] of this.shown) {
      const far = (mesh.position.y - origin.y) / direction.y;
      if (!(far > 0 && far < ray.far)) continue;
      const p = mesh.worldToLocal(origin.clone().addScaledVector(direction, far));
      if (p.x > -back && p.x < front && Math.abs(p.z) < HALF) return of;
    }
    return null;
  }

  // The highest your eyes can be at a spot, in world metres, or null if you're beside none. You can walk
  // through the frame of an unfinished one, so its roof counts only if you're getting into the bed or seat there.
  eyesAt(p: THREE.Vector3, gettingIn: boolean): number | null {
    let most: number | null = null;
    for (const { kind, mesh, solid } of this.shown.values()) {
      const { x, z } = mesh.worldToLocal(p.clone());
      if (x < -back - BESIDE || x > front + BESIDE || Math.abs(z) > HALF + BESIDE) continue;
      most = Math.min(most ?? Infinity, solid || gettingIn ? mesh.position.y + eyesUnder(kind, x, z) : Infinity);
    }
    return most;
  }

  // height is the ground's, in metres at a spot in metres. Each is known by the object it's drawn for.
  update(all: Map<T, Standing>, metresPerTile: number, height: (x: number, z: number) => number) {
    for (const [of, s] of this.shown) if (!all.has(of)) { this.remove(s); this.shown.delete(of); }
    for (const [of, at] of all) {
      const done = at.built >= 1, look = `${at.kind}|${done}|${at.x}|${at.y}|${at.heading}|${at.open}`;
      const before = this.shown.get(of);
      if (before?.look === look) continue;
      if (before) this.remove(before);
      const x = at.x * metresPerTile, z = at.y * metresPerTile, y = height(x, z), rot = at.heading + (at.open > 0 ? 0 : Math.PI);
      const mesh = new THREE.Mesh(this.shape(at.kind, done), this.material);
      mesh.position.set(x, y, z);
      mesh.rotation.y = rot;
      mesh.updateMatrixWorld();
      this.group.add(mesh);
      let solid: string | null = null;
      if (done) {
        // As far out as the roof is too low to stand under. Its foot is off the ground, or you'd climb onto it.
        solid = `shelter-${made++}`;
        const middle = (0.42 - back) / 2, [dx, dz] = turn(middle, 0, rot);
        this.solids.add(solid, x, z, [{ x: x + dx, z: z + dz, rot, w: 0.42 + back, d: long, y0: y + 0.1, y1: y + 1.9 }]);
      }
      this.shown.set(of, { look, kind: at.kind, mesh, solid });
    }
  }

  private shape(kind: Standing['kind'], done: boolean): THREE.BufferGeometry {
    const key = `${kind}|${done}`;
    let g = this.shapes.get(key);
    if (!g) {
      const b = new Builder(kind);
      if (kind === 'tent') drawTent(b); else drawLeanTo(b, done);
      const model = b.build();
      shelter(model); // so no snow lies inside
      this.shapes.set(key, g = model.geometry);
    }
    return g;
  }

  private remove({ mesh, solid }: Shown) {
    this.group.remove(mesh);
    if (!solid) return;
    this.solids.remove(solid);
    this.onGone(mesh.position.x, mesh.position.z);
  }
}
