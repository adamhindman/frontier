// Canoe models: those lying on land, and your own, under you while paddling or
// over your head while carrying it. Visuals only; the rules are in expedition.ts.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Canoe } from './expedition';

const LENGTH = 4.8;     // metres
const BEAM   = 0.86;
const DEPTH  = 0.36;    // gunwale above the keel, amidships
const FREEBOARD = 0.2;  // gunwale above the water, loaded
const SEAT_BACK = 1.15; // how far behind the middle you sit, in the stern seat
const SEATED_EYE = 0.85; // eye above the water, sitting in it

// An open hull, bow towards -z, gunwale at y = 0 amidships. The ends sweep up
// and the keel rocks up to meet them.
function hullGeometry(): THREE.BufferGeometry {
  const STATIONS = 28, ACROSS = 12;
  const pos: number[] = [], index: number[] = [];
  for (let i = 0; i <= STATIONS; i++) {
    const u = i / STATIONS, mid = Math.sin(Math.PI * u), end = (2 * u - 1) ** 4;
    const z = (u - 0.5) * LENGTH;
    const half = BEAM / 2 * mid ** 0.6;
    const top = 0.22 * end;                    // the sheer: ends higher than the middle
    const keel = -DEPTH * mid ** 0.25 + 0.1 * end;
    for (let j = 0; j <= ACROSS; j++) {
      const a = Math.PI * j / ACROSS;          // left gunwale, keel, right gunwale
      pos.push(-half * Math.cos(a), top - (top - keel) * Math.sin(a) ** 0.8, z);
    }
  }
  for (let i = 0; i < STATIONS; i++) for (let j = 0; j < ACROSS; j++) {
    const a = i * (ACROSS + 1) + j, b = a + ACROSS + 1;
    index.push(a, a + 1, b, b, a + 1, b + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

// Thwarts and seats across the gunwales, and the rails along them.
function fittingsGeometry(): THREE.BufferGeometry {
  const parts = [
    new THREE.BoxGeometry(BEAM * 0.92, 0.03, 0.08).translate(0, -0.02, 0),          // centre thwart
    new THREE.BoxGeometry(BEAM * 0.78, 0.03, 0.24).translate(0, -0.08, -1.35),      // bow seat
    new THREE.BoxGeometry(BEAM * 0.8, 0.03, 0.26).translate(0, -0.08, SEAT_BACK),   // stern seat
  ];
  for (const side of [-1, 1]) {
    parts.push(new THREE.BoxGeometry(0.035, 0.035, LENGTH * 0.8).translate(side * BEAM * 0.47, 0, 0));
  }
  return mergeGeometries(parts)!;
}

const HULL = hullGeometry();
const FITTINGS = fittingsGeometry();
const PADDLE = mergeGeometries([
  new THREE.CylinderGeometry(0.018, 0.018, 1.35, 6),
  new THREE.BoxGeometry(0.17, 0.5, 0.02).translate(0, -0.85, 0),
])!;
const TRESTLE = new THREE.CylinderGeometry(0.09, 0.09, 1.1, 7).rotateZ(Math.PI / 2);

export class Canoes {
  readonly group = new THREE.Group();
  private bark   = new THREE.MeshLambertMaterial({ color: '#6b4630' });
  private inside = new THREE.MeshLambertMaterial({ color: '#b08a5e', side: THREE.BackSide });
  private raw    = new THREE.MeshLambertMaterial({ color: '#c9ab7f', side: THREE.DoubleSide });
  private wood   = new THREE.MeshLambertMaterial({ color: '#8a6a45' });
  private models = new Map<Canoe, THREE.Group>();
  private own = this.model(true);
  private paddle = new THREE.Mesh(PADDLE, this.wood);
  private stroke = 0;

  constructor() {
    this.own.rotation.order = 'YXZ'; // turn, then pitch and roll about the canoe's own axes
    this.group.add(this.own);
    this.own.add(this.paddle);
  }

  // The eye height above the water while sitting in a canoe, in metres.
  static readonly seatedEye = SEATED_EYE;

  private model(finished: boolean): THREE.Group {
    const g = new THREE.Group();
    if (finished) {
      g.add(new THREE.Mesh(HULL, this.bark), new THREE.Mesh(HULL, this.inside), new THREE.Mesh(FITTINGS, this.wood));
    } else {
      // Bare, unfinished wood, up on two logs.
      g.add(new THREE.Mesh(HULL, this.raw));
      for (const z of [-1.2, 1.2]) g.add(new THREE.Mesh(TRESTLE, this.wood).translateZ(z).translateY(-DEPTH - 0.05));
    }
    return g;
  }

  // canoes: those on land, in tiles. ground(x, y) gives the height in metres
  // at a point in tiles. mode says where your own canoe is; eye is the
  // camera, for placing it, and paddling how hard you're paddling (0 to 1).
  update(canoes: Canoe[], metresPerTile: number, ground: (x: number, y: number) => number,
    mode: 'none' | 'paddling' | 'carrying', eye: THREE.Vector3, yaw: number, waterHeight: number,
    paddling: number, dt: number, clock: number) {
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
      // Resting on its keel, or on the trestles while being built.
      const lift = c.built >= 1 ? DEPTH - 0.05 : DEPTH + 0.1;
      m.position.set(c.x * metresPerTile, ground(c.x, c.y) + lift, c.y * metresPerTile);
      m.rotation.set(0, c.heading, 0);
    }

    this.own.visible = mode !== 'none';
    this.paddle.visible = mode === 'paddling';
    if (mode === 'paddling') {
      // You sit in the stern seat, so the canoe reaches out ahead of you.
      const sway = Math.sin(clock * 1.3) * 0.015;
      this.own.position.set(eye.x - Math.sin(yaw) * SEAT_BACK, waterHeight + FREEBOARD + sway, eye.z - Math.cos(yaw) * SEAT_BACK);
      this.own.rotation.set(Math.sin(clock * 0.8) * 0.01, yaw, Math.sin(clock * 1.1) * 0.02);
      // A stroke on alternate sides while moving; otherwise the paddle lies in the bottom.
      this.stroke += dt * paddling * 3.2;
      if (paddling > 0.05) {
        const phase = this.stroke % (2 * Math.PI), side = this.stroke % (4 * Math.PI) < 2 * Math.PI ? 1 : -1;
        this.paddle.position.set(side * 0.45, 0.35, SEAT_BACK - 0.75 + Math.cos(phase) * 0.45);
        this.paddle.rotation.set(-0.5 + Math.sin(phase) * 0.35, 0, side * 0.35);
      } else {
        this.paddle.position.set(0.18, -DEPTH + 0.06, SEAT_BACK - 1.1);
        this.paddle.rotation.set(Math.PI / 2, 0, 0);
      }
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
