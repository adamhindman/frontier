// Canoe models: those lying on land, and your own, under you while paddling or
// over your head while carrying it. Visuals only; the rules are in expedition.ts.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { outOfDoors } from './environment';
import type { Canoe } from './expedition';
import { PULL } from './paddling';

const LENGTH = 4.8;     // metres
const BEAM   = 0.86;
const DEPTH  = 0.36;    // gunwale above the keel, amidships
const FREEBOARD = 0.2;  // gunwale above the water, loaded
const SEAT_BACK = 1.15; // how far behind the middle you sit, in the stern seat
const SEATED_EYE = 0.85; // eye above the water, sitting in it

// The hull's shape at u, from 0 at the stern to 1 at the bow: half its width
// and the height of its gunwale (the top edge) and keel. The ends sweep up and
// the keel rocks up to meet them.
function section(u: number) {
  const mid = Math.sin(Math.PI * u), end = (2 * u - 1) ** 4;
  return {
    z: (0.5 - u) * LENGTH,                     // bow towards -z
    half: BEAM / 2 * mid ** 0.6,
    top: 0.22 * end,                           // the sheer: ends higher than the middle
    keel: -DEPTH * mid ** 0.25 + 0.1 * end,
  };
}
const uAt = (z: number) => 0.5 - z / LENGTH;

// An open hull, gunwale at y = 0 amidships.
function hullGeometry(): THREE.BufferGeometry {
  const STATIONS = 28, ACROSS = 12;
  const pos: number[] = [], index: number[] = [];
  for (let i = 0; i <= STATIONS; i++) {
    const { z, half, top, keel } = section(i / STATIONS);
    for (let j = 0; j <= ACROSS; j++) {
      const a = Math.PI * j / ACROSS;          // left gunwale, keel, right gunwale
      pos.push(-half * Math.cos(a), top - (top - keel) * Math.sin(a) ** 0.8, z);
    }
  }
  for (let i = 0; i < STATIONS; i++) for (let j = 0; j < ACROSS; j++) {
    const a = i * (ACROSS + 1) + j, b = a + ACROSS + 1;
    index.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

// A surface across the top of the hull, from gunwale to gunwale.
function lidGeometry(): THREE.BufferGeometry {
  const STATIONS = 40, pos: number[] = [], index: number[] = [];
  for (let i = 0; i <= STATIONS; i++) {
    const { z, half, top } = section(i / STATIONS);
    pos.push(-half, top, z, half, top, z);
    if (i) index.push(2 * i - 2, 2 * i - 1, 2 * i, 2 * i - 1, 2 * i + 1, 2 * i);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(index);
  return g;
}

// Seats and a thwart across the hull, just inside it, and the rails that run
// along the gunwales from end to end.
function fittingsGeometry(): THREE.BufferGeometry {
  const across = (z: number, drop: number, depth: number) => {
    const { half, top } = section(uAt(z));
    return new THREE.BoxGeometry(half * 1.9, 0.03, depth).translate(0, top - drop, z);
  };
  const parts: THREE.BufferGeometry[] = [across(0, 0.03, 0.08), across(-1.35, 0.08, 0.24), across(SEAT_BACK, 0.08, 0.26)];
  for (const side of [-1, 1]) {
    const points: THREE.Vector3[] = [];
    for (let i = 1; i < 40; i++) {
      const { z, half, top } = section(i / 40);
      points.push(new THREE.Vector3(side * half, top + 0.01, z));
    }
    parts.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 60, 0.022, 5));
  }
  return mergeGeometries(parts.map(p => p.toNonIndexed()))!;
}

// Points over the outside of the hull, for finding how it lies.
const BOTTOM = (() => {
  const out: THREE.Vector3[] = [], STATIONS = 20, ACROSS = 6;
  for (let i = 0; i <= STATIONS; i++) {
    const { z, half, top, keel } = section(i / STATIONS);
    for (let j = 0; j <= ACROSS; j++) {
      const a = Math.PI * j / ACROSS;
      out.push(new THREE.Vector3(-half * Math.cos(a), top - (top - keel) * Math.sin(a) ** 0.8, z));
    }
  }
  return out;
})();
export const DRAUGHT = DEPTH - FREEBOARD; // how deep the keel lies in the water
const STEEPEST = 1.2; // rise over run that it may be tilted to

// The lowest point of a function that curves only upwards, between -STEEPEST and STEEPEST.
function lowest(f: (v: number) => number): number {
  let a = -STEEPEST, b = STEEPEST;
  for (let i = 0; i < 18; i++) {
    const third = (b - a) / 3;
    if (f(a + third) < f(b - third)) b -= third; else a += third;
  }
  return (a + b) / 2;
}

export interface Lie { y: number; rotation: THREE.Euler; points: THREE.Vector3[] } // points: BOTTOM's, as it lies, from its middle on the flat

// How a canoe with its middle at (x, z) metres comes to rest: tipped along and
// across to wherever its middle is lowest without any of the hull being under
// `support`, the height that holds it up at each spot (Canoes.update).
export function lieOf(support: (x: number, z: number) => number, x: number, z: number, heading: number): Lie {
  const cos = Math.cos(heading), sin = Math.sin(heading);
  const under = BOTTOM.map(p => support(x + p.x * cos + p.z * sin, z - p.x * sin + p.z * cos) - p.y);
  // The slope under it from end to end and side to side. Its bottom is round, so it would
  // lie as low rolled a little either way: of those, it lies as the ground does.
  const over = (dx: number, dz: number) => (support(x + dx, z + dz) - support(x - dx, z - dz)) / (2 * Math.hypot(dx, dz));
  const fore = over(sin * LENGTH * 0.4, cos * LENGTH * 0.4), side = over(cos * BEAM / 2, -sin * BEAM / 2);
  const height = (along: number, across: number) => {
    let most = -Infinity;
    for (let i = 0; i < BOTTOM.length; i++) most = Math.max(most, under[i] - BOTTOM[i].z * along - BOTTOM[i].x * across);
    return most + 0.05 * ((along - fore) ** 2 + (across - side) ** 2);
  };
  const along = lowest(a => height(a, lowest(c => height(a, c)))), across = lowest(c => height(along, c));
  const pitch = -Math.atan(along), rotation = new THREE.Euler(pitch, heading, Math.atan(across * Math.cos(pitch)), 'YXZ');
  // Turned, each point is over a slightly different spot than it was, so it's set down again there.
  const points = BOTTOM.map(p => p.clone().applyEuler(rotation));
  return { y: Math.max(...points.map(p => support(x + p.x, z + p.z) - p.y)), rotation, points };
}

const HULL = hullGeometry();
const LID = lidGeometry();
const FITTINGS = fittingsGeometry();
const PADDLE = mergeGeometries([
  new THREE.CylinderGeometry(0.018, 0.018, 1.35, 6),
  new THREE.BoxGeometry(0.17, 0.5, 0.02).translate(0, -0.85, 0),
])!;
// What canoes.ts needs of a stroke (paddling.ts's Paddling).
export interface Stroke { stroking: boolean; phase: number; side: 1 | -1; sweep: number; back: boolean }

const WATER = -FREEBOARD;  // the surface, in the canoe's own frame
const CATCH = SEAT_BACK - 1.05, RELEASE = SEAT_BACK + 0.1; // where the blade goes in and comes out
const BLADE = 0.85;        // from the paddle's middle to the blade's
const UP = new THREE.Vector3(0, 1, 0);

// The paddle's place in the canoe's frame (bow towards -z, right +x): the
// blade drawn back through the water from ahead of you to your hip, then
// lifted clear and carried forward, turned edge-on to the air.
function strokePose(s: Stroke) {
  const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
  const pulling = s.phase < PULL;
  const t = pulling ? s.phase / PULL : (s.phase - PULL) / (1 - PULL);
  const arc = Math.sin(Math.PI * t);
  let reach = s.back ? 1 - t : t; // a back stroke runs the other way
  if (!pulling) reach = 1 - reach;
  const z = lerp(CATCH, RELEASE, reach);
  const out = 0.55 + (pulling && s.sweep ? 0.4 * arc : 0); // a turning stroke sweeps wide
  const blade = new THREE.Vector3(s.side * out, pulling ? WATER - 0.32 * arc ** 0.6 : WATER + 0.34 * arc ** 0.5, z);
  // The top hand, high and a little outboard, ahead of the blade: the paddle
  // stands nearly upright at your side.
  const grip = new THREE.Vector3(s.side * 0.32, 0.95, z - 0.25);
  const along = grip.sub(blade).normalize();
  const quaternion = new THREE.Quaternion().setFromAxisAngle(along, pulling ? 0 : arc * Math.PI / 2)
    .multiply(new THREE.Quaternion().setFromUnitVectors(UP, along));
  return { position: blade.addScaledVector(along, BLADE), quaternion };
}
const REST = {
  position: new THREE.Vector3(0.1, 0.04, SEAT_BACK - 0.6),
  quaternion: new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0.15, Math.PI / 2)),
};

const TRESTLE = new THREE.CylinderGeometry(0.09, 0.09, 1.1, 7).rotateZ(Math.PI / 2);

export class Canoes {
  readonly group = new THREE.Group();
  private bark   = outOfDoors(new THREE.MeshLambertMaterial({ color: '#6b4630' }));
  private inside = outOfDoors(new THREE.MeshLambertMaterial({ color: '#b08a5e', side: THREE.BackSide }));
  private raw    = outOfDoors(new THREE.MeshLambertMaterial({ color: '#c9ab7f', side: THREE.DoubleSide }));
  private wood   = outOfDoors(new THREE.MeshLambertMaterial({ color: '#8a6a45' }));
  // Keeps the water out of the boat: the hull's floor is below the surface, so
  // the lid, drawn after the hull but invisibly, hides the water behind it.
  private dry    = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide });
  private models = new Map<Canoe, THREE.Group>();
  private own = this.model(true);
  private paddle = new THREE.Mesh(PADDLE, this.wood);
  private resting = 1; // 1 with the paddle laid across the gunwales, 0 mid-stroke

  constructor() {
    this.own.rotation.order = 'YXZ'; // turn, then pitch and roll about the canoe's own axes
    this.group.add(this.own);
    this.own.add(this.paddle);
  }

  // The eye height above the water while sitting in a canoe, in metres.
  static readonly seatedEye = SEATED_EYE;

  // The height a canoe floats at, in metres: on the water, or resting on the
  // bottom where it's too shallow to float.
  static waterline(water: number, bed: number): number {
    return Math.max(water, bed + DEPTH - FREEBOARD + 0.03);
  }

  // Whether the canoe you're in is what a ray meets, rather than the water beyond it.
  hides(ray: THREE.Raycaster): boolean {
    return this.own.visible && ray.intersectObject(this.own, true).length > 0;
  }

  private model(finished: boolean): THREE.Group {
    const g = new THREE.Group();
    if (finished) {
      const lid = new THREE.Mesh(LID, this.dry);
      lid.renderOrder = 1; // after the hull and fittings; the water is transparent, so later still
      g.add(new THREE.Mesh(HULL, this.bark), new THREE.Mesh(HULL, this.inside), new THREE.Mesh(FITTINGS, this.wood), lid);
    } else {
      // Bare, unfinished wood, up on two logs.
      g.add(new THREE.Mesh(HULL, this.raw));
      for (const z of [-1.2, 1.2]) g.add(new THREE.Mesh(TRESTLE, this.wood).translateZ(z).translateY(-DEPTH - 0.05));
    }
    return g;
  }

  // canoes: those on land, in tiles. support(x, z) gives the height that holds
  // one up at a spot, all in metres: the ground as drawn, or DRAUGHT under the
  // surface of water. mode says where your own canoe is; eye is the
  // camera, for placing it; yaw the way it points; stroke where the paddle is.
  update(canoes: Canoe[], metresPerTile: number, support: (x: number, z: number) => number,
    mode: 'none' | 'paddling' | 'carrying', eye: THREE.Vector3, yaw: number, waterHeight: number,
    stroke: Stroke, dt: number, clock: number) {
    for (const [c, m] of this.models) {
      if (!canoes.includes(c) || (m.userData.finished as boolean) !== (c.built >= 1)) {
        this.group.remove(m);
        this.models.delete(c);
      }
    }
    for (const c of canoes) {
      let m = this.models.get(c);
      if (!m) {
        m = this.model(c.built >= 1);
        m.userData.finished = c.built >= 1;
        this.models.set(c, m);
        this.group.add(m);
      }
      // Lying as the ground does, or up on the trestles while being built.
      // Worked out again only if it, or what's under it (as when ice comes or goes), has changed.
      const x = c.x * metresPerTile, z = c.y * metresPerTile;
      const key = [x, z, c.heading, ...[-0.5, 0, 0.5].map(d => support(x + Math.sin(c.heading) * d * LENGTH, z + Math.cos(c.heading) * d * LENGTH))].join();
      if (m.userData.key === key) continue;
      m.userData.key = key;
      const lie = lieOf(support, x, z, c.heading);
      m.position.set(x, lie.y + (c.built >= 1 ? 0.02 : 0.15), z);
      m.rotation.copy(lie.rotation);
    }

    this.own.visible = mode !== 'none';
    this.paddle.visible = mode === 'paddling';
    if (mode === 'paddling') {
      // You sit in the stern seat, so the canoe reaches out ahead of you.
      const sway = Math.sin(clock * 1.3) * 0.015;
      this.own.position.set(eye.x - Math.sin(yaw) * SEAT_BACK, waterHeight + FREEBOARD + sway, eye.z - Math.cos(yaw) * SEAT_BACK);
      this.own.rotation.set(Math.sin(clock * 0.8) * 0.01, yaw, Math.sin(clock * 1.1) * 0.02);
      // Mid-stroke, the paddle is where the stroke has it; between strokes
      // it settles across the gunwales in front of you.
      this.resting += ((stroke.stroking ? 0 : 1) - this.resting) * (1 - Math.exp(-dt * (stroke.stroking ? 12 : 3)));
      const pose = strokePose(stroke);
      this.paddle.position.copy(pose.position).lerp(REST.position, this.resting);
      this.paddle.quaternion.copy(pose.quaternion).slerp(REST.quaternion, this.resting);
    } else if (mode === 'carrying') {
      // Upside down on your shoulders, bow tipped up to see under: the hull
      // roofs the top of the view.
      this.own.position.set(eye.x, eye.y + 0.55, eye.z);
      this.own.rotation.set(0.22, yaw, Math.PI);
    }
  }

  clear() {
    for (const m of this.models.values()) this.group.remove(m);
    this.models.clear();
  }
}
