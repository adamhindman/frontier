// What every place hidden in deep forest has, on top of village.ts: the trees
// close about it, what grows under them, bees, and things that hang and sway.

import * as THREE from 'three';
import { createModelObject } from './landmarkModels';
import { Builder, type Point } from './modelBuilder';
import type { Person } from './peopleModels';
import { drawTree, type SpeciesId } from './trees';
import { Village, type Clock, type Who } from './village';
import { beam } from './homeShapes';

const FERN = ['#5d7d38', '#6b8a40', '#4f6e33', '#7a8f45'], BRAMBLE = ['#3f5f2e', '#4a6b35', '#395428', '#55753a'];
// Each kind's trunk in trees.ts: how thick at the foot, in metres, and its colour.
const TRUNKS: Record<SpeciesId, [number, string]> = { pine: [0.28, '#6b5238'], spruce: [0.24, '#57432f'], oak: [0.42, '#5f4a35'], birch: [0.17, '#d6d2c6'], willow: [0.45, '#5a5040'] };
const SEAT = 0.5; // how far a grown sitter's feet are below what they sit on

interface Hung { object: THREE.Object3D; far: number; pace: number; person?: Person }

// A tapering branch or root through points, round whichever way it runs.
export function bough(b: Builder, points: Point[], radii: number[], hex: string, sides = 8) {
  for (let i = 0; i + 1 < points.length; i++) {
    const from = new THREE.Vector3(...points[i]), to = new THREE.Vector3(...points[i + 1]), along = to.clone().sub(from);
    b.add(new THREE.CylinderGeometry(radii[i + 1], radii[i], along.length() * 1.04, sides)
      .applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), along.normalize())).translate(...from.add(to).multiplyScalar(0.5).toArray()), hex, 0.14);
    if (i > 0) b.rock(...points[i], radii[i] * 1.02, radii[i] * 1.02, radii[i] * 1.02, hex, 0.06, 1);
  }
}

export abstract class Woodland extends Village {
  private hung: Hung[] = [];
  private bees: { points: THREE.Points; homes: Point[] } | null = null;

  // ── What grows ──────────────────────────────────────────────────────────────

  // One tree, its crown raised on `lift` metres of bare trunk as they are when crowded.
  protected tree(b: Builder, kind: SpeciesId, x: number, z: number, s: number, lift = 0) {
    const [r, bark] = TRUNKS[kind];
    b.posed([x, 0, z], [0, x * 3 + z, 0], () => {
      b.posed([0, lift - 0.1, 0], [0, 0, 0], () => drawTree(b, kind, s));
      if (lift) b.add(new THREE.CylinderGeometry(r * s, r * s * 1.25, lift + 0.6, 5).translate(0, lift / 2 - 0.3, 0), bark, 0.04);
    });
    b.solid.push({ x, z, w: 0.9 * s, d: 0.9 * s, y0: -1, y1: 5 });
  }

  // Forest out to `reach` metres, but not where `open` says (true for no tree
  // there), and ferns, mossy stones and toadstools beneath it.
  protected wood(reach: number, open: (x: number, z: number) => boolean) { this.later(this.planted(reach, open)); }

  private *planted(reach: number, open: (x: number, z: number) => boolean) {
    const b = new Builder(`${this.nation}-wood-${reach}${this.seed}`), step = 4.6;
    for (let gx = -reach; gx < reach; gx += step) {
      for (let gz = -reach; gz < reach; gz += step) {
        const x = gx + b.random(0, step * 0.8), z = gz + b.random(0, step * 0.8), far = Math.hypot(x, z);
        if (far > reach || open(x, z)) continue;
        const kind = (['oak', 'pine', 'oak', 'spruce', 'birch', 'pine'] as const)[Math.floor(b.random(0, 6))], s = b.random(1.15, 1.75);
        this.tree(b, kind, x, z, s, b.random(1.2, 4));
        if (b.random() < 0.65) this.fern(b, x + b.random(-1.6, 1.6), z + b.random(-1.6, 1.6), b.random(0.5, 1));
        if (b.random() < 0.14) { const r = b.random(0.35, 0.8); b.rock(x + 1.3, r * 0.3, z - 1, r, r * 0.7, r * 0.9, '#7d7b6c', 0.25).blob(x + 1.3, r * 0.75, z - 1, r * 0.7, r * 0.3, '#5c7036'); }
        if (b.random() < 0.12) this.toadstools(b, x - 0.9 * s, z + 0.6);
      }
      yield;
    }
    this.put(b.build(), 0, 0, 0);
  }

  // A thicket taller than you are, all round at `edge` metres from the middle at
  // each angle from +z, but not where `open` says: what hides the place from
  // anyone going by.
  protected thicket(edge: (angle: number) => number, open: (x: number, z: number) => boolean) { this.later(this.grown(edge, open)); }

  private *grown(edge: (angle: number) => number, open: (x: number, z: number) => boolean) {
    const b = new Builder(`${this.nation}-thicket-${edge(0).toFixed(1)}${this.seed}`);
    for (let a = 0, i = 0; a < Math.PI * 2 - 0.02; a += 1.9 / edge(a), i++) {
      if (i % 8 === 7) yield;
      const out = edge(a) * (1 + b.random(-0.035, 0.035)), x = Math.sin(a) * out, z = Math.cos(a) * out;
      if (open(x, z)) continue;
      const r = b.random(1.1, 1.7), h = b.random(1.1, 1.6);
      b.rock(x, h * 0.65, z, r, h, r, BRAMBLE[i % 4], 0.16, 1).rock(x + b.random(-1, 1), h * 0.45, z + b.random(-1, 1), r * 0.7, h * 0.7, r * 0.7, BRAMBLE[(i + 1) % 4], 0.2, 1);
      for (let k = 0; k < 5; k++) { const t = b.random(0, 6.28); b.rock(x + Math.cos(t) * r * 0.85, b.random(0.6, 1.3), z + Math.sin(t) * r * 0.85, 0.06, 0.06, 0.06, i % 3 ? '#8e2f3c' : '#e8e4d6', 0, 0); }
      b.wall(x, z, r * 1.6, r * 1.6, 2);
    }
    this.put(b.build(), 0, 0, 0);
  }

  protected fern(b: Builder, x: number, z: number, s: number) {
    for (let i = 0; i < 7; i++) {
      const a = i * 0.9 + x, c = Math.cos(a), d = Math.sin(a);
      b.loft([[0, 0, 0.02], [0.35, 0.5, 0.13], [0.75, 0.62, 0.1], [1.1, 0.4, 0.01]].map(([out, y, w]): Point[] =>
        [[x + (c * out - d * w) * s, y * s, z + (d * out + c * w) * s], [x + (c * out + d * w) * s, y * s, z + (d * out - c * w) * s]]), FERN[i % 4], 0.12);
    }
  }

  protected toadstools(b: Builder, x: number, z: number, y = 0) {
    for (let i = 0; i < 4; i++) {
      const px = x + Math.cos(i * 2.1) * 0.16 * i, pz = z + Math.sin(i * 2.1) * 0.16 * i, h = 0.2 - i * 0.03;
      b.drum(px, y - 0.05, pz, 0.025, 0.022, h + 0.05, '#e6dcc2', 6).drum(px, y + h - 0.02, pz, 0.1, 0.02, 0.07, i % 2 ? '#c58a45' : '#b05a35', 9);
    }
  }

  // ── What moves ──────────────────────────────────────────────────────────────

  // Hangs a model by its origin, to sway `far` radians either way. The longer it is the slower it goes.
  protected hang(draw: (b: Builder) => void, [x, y, z]: Point, long: number, far: number, facing = 0): THREE.Object3D {
    const b = new Builder(`hung-${this.hung.length}`), turned = new THREE.Group(), object = new THREE.Group();
    draw(b);
    object.add(createModelObject(b.build(), this.material));
    turned.position.set(x, y, z); turned.rotation.y = facing;
    turned.add(object);
    this.group.add(turned);
    this.hung.push({ object, far, pace: Math.sqrt(9.8 / long) });
    return object;
  }

  // Someone on a swing, its ropes tied at (x, y, z).
  protected swing(at: Point, long: number, facing: number, who: Who) {
    const object = this.hang(b => {
      for (const s of [1, -1]) beam(b, [s * 0.27, 0.1, 0], [s * 0.27, -long, 0], 0.018, '#c9b98f', 4);
      b.box(0, -long - 0.05, 0, 0.68, 0.06, 0.3, '#8b6a48', false);
    }, at, long, 0.3, facing);
    const person = this.someone('sit', who);
    person.position.set(0, -long - SEAT * person.who.height, 0.06);
    object.add(person);
    this.hung[this.hung.length - 1].person = person;
  }

  // Bees going in and out of hives, each hive given by where its way in is.
  protected hum(homes: Point[], each = 9) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(homes.length * each * 3), 3));
    const points = new THREE.Points(g, new THREE.PointsMaterial({ color: '#4a3410', size: 0.035 }));
    points.frustumCulled = false;
    this.group.add(points);
    this.bees = { points, homes };
  }

  override update(dt: number, time: number, daylight: number, eye: THREE.Vector3 | null, clock: Clock | null = null) {
    super.update(dt, time, daylight, eye, clock);
    this.hung.forEach(({ object, far, pace, person }, i) => {
      if (person && clock) person.visible = !this.goneIn(!person.visible, clock.hour, object.parent!.position, eye);
      const isEmpty = person?.visible === false; // a swing with nobody on it only stirs
      object.rotation.x = far * (isEmpty ? 0.12 : 1) * Math.sin(time * pace + i * 1.7);
      if (!isEmpty) person?.update(dt);
    });
    if (!this.bees) return;
    const { points, homes } = this.bees, at = points.geometry.getAttribute('position') as THREE.BufferAttribute, each = at.count / homes.length;
    points.visible = daylight > 0.35; // they're abed at night
    for (let i = 0; i < at.count; i++) {
      const [x, y, z] = homes[Math.floor(i / each)], p = i * 2.4, out = (0.5 - 0.5 * Math.cos(time * (0.5 + (i % 5) * 0.11) + p)) * 1.5;
      at.setXYZ(i, x + Math.sin(time * 1.9 + p) * out * 0.8, y + Math.sin(time * 2.7 + p * 1.3) * 0.3 * out + out * 0.35, z + (0.6 + Math.cos(time * 2.3 + p) * 0.7) * out);
    }
    at.needsUpdate = true;
  }
}
