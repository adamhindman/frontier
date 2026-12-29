// What a ball strikes: the nearest animal in its path, and where on it. Tested
// against the animal's own model in the pose it's drawn in, so what looks like
// a hit is one. posed() here is the same as posed() in animalModels.ts's
// shader: change both together.

import * as THREE from 'three';
import { PART, buildHoofed, type Rig } from './animalShapes';
import { POSE_SIZE, pose } from './animalMotion';
import type { Animal, Herd, Zone } from './herds';
import type { Point } from './modelBuilder';

const DEEP = 0.7; // metres a ball goes into an animal

export interface Hit { herd: Herd; animal: Animal; zone: Zone; distance: number }

interface Body { points: Float32Array; part: Uint8Array; paint: Uint8Array; rig: Rig; reach: number }
const bodies = new Map<string, Body>();
function bodyOf(kind: string): Body {
  let body = bodies.get(kind);
  if (!body) {
    const { geometry, rig } = buildHoofed(kind);
    const points = geometry.getAttribute('position').array as Float32Array;
    let reach = 0;
    for (let i = 0; i < points.length; i += 3) reach = Math.max(reach, Math.hypot(points[i], points[i + 1], points[i + 2]));
    const bytes = (name: string) => Uint8Array.from(geometry.getAttribute(name).array, Math.round);
    bodies.set(kind, body = { points, part: bytes('part'), paint: bytes('paint'), rig, reach });
  }
  return body;
}

const pitch = (p: THREE.Vector3, [, oy, oz]: Point, a: number) => {
  const y = p.y - oy, z = p.z - oz, c = Math.cos(a), s = Math.sin(a);
  p.y = oy + y * c - z * s; p.z = oz + y * s + z * c;
};
const yaw = (p: THREE.Vector3, [ox, , oz]: Point, a: number) => {
  const x = p.x - ox, z = p.z - oz, c = Math.cos(a), s = Math.sin(a);
  p.x = ox + x * c + z * s; p.z = oz - x * s + z * c;
};
const roll = (p: THREE.Vector3, [ox, oy]: Point, a: number) => {
  const x = p.x - ox, y = p.y - oy, c = Math.cos(a), s = Math.sin(a);
  p.x = ox + x * c - y * s; p.y = oy + x * s + y * c;
};
const smoothstep = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

function posed(p: THREE.Vector3, k: number, rig: Rig, at: Float32Array): THREE.Vector3 {
  const { joints, reach } = rig;
  if (k >= PART.leg) {
    const leg = Math.floor((k - PART.leg) / 2);
    if ((k - PART.leg) % 2) pitch(p, joints[k], leg >= 2 ? -at[4 + leg] : at[4 + leg]);
    pitch(p, joints[PART.leg + leg * 2], -at[leg]);
  } else if (k === PART.neck || k === PART.head) {
    const o = joints[PART.neck];
    if (k === PART.head) { pitch(p, joints[PART.head], at[9]); yaw(p, joints[PART.head], at[15]); }
    const along = (p.x - o[0]) * reach[0] + (p.y - o[1]) * reach[1] + (p.z - o[2]) * reach[2];
    const w = k === PART.head ? 1 : smoothstep(-0.25, 1, along / rig.bend);
    yaw(p, o, at[10] * w);
    pitch(p, o, at[8] * w);
  } else if (k === PART.tail) {
    pitch(p, joints[PART.tail], at[11]);
    roll(p, joints[PART.tail], at[14]);
  }
  pitch(p, joints[PART.body], at[13]);
  p.y += at[12];
  return p;
}

const POSE = new Float32Array(POSE_SIZE);
const PLACE = new THREE.Matrix4(), TILT = new THREE.Euler();

const placeOf = (a: Animal) => PLACE.makeRotationFromEuler(TILT.set(a.pitch, a.heading, a.roll, 'YXZ')).setPosition(a.x, a.y, a.z);

// The middle of an animal's body, in metres, as it stands or lies.
export function middleOf(a: Animal): THREE.Vector3 {
  const at = posed(new THREE.Vector3(...a.rig.joints[PART.body]), PART.body, a.rig, pose(a.rig, a.m, POSE));
  return at.applyMatrix4(placeOf(a));
}

// Where an animal's eyes are, in metres, as it stands, and which way its head points (a unit vector).
export function eyesOf(a: Animal): { eyes: THREE.Vector3[]; way: THREE.Vector3 } {
  const at = pose(a.rig, a.m, POSE), place = placeOf(a), ahead = (out: number) =>
    a.rig.eyes.map(([x, y, z]) => posed(new THREE.Vector3(x, y, z + out), PART.head, a.rig, at).applyMatrix4(place));
  const eyes = ahead(0);
  return { eyes, way: ahead(1)[0].sub(eyes[0]).normalize() };
}

// Where on one animal a ball travelling along `ray` (dir a unit vector) strikes, if it does.
function strike(a: Animal, ray: THREE.Ray, far: number): { zone: Zone; distance: number } | null {
  const body = bodyOf(a.kind), { points, part, paint, rig } = body;
  const toward = new THREE.Vector3(a.x, a.y, a.z).sub(ray.origin), along = toward.dot(ray.direction);
  if (along < -body.reach || along > far + body.reach || toward.lengthSq() - along * along > body.reach ** 2) return null;

  const local = ray.clone().applyMatrix4(placeOf(a).clone().invert());
  pose(rig, a.m, POSE);
  const corners = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], at = new THREE.Vector3();
  let distance = far, struck = -1;
  for (let i = 0; i < part.length; i += 3) {
    const k = part[i];
    // Through antlers and horns, and the hair of the tail, it goes on.
    if (k === PART.tail || (k === PART.head && paint[i] === 0)) continue;
    corners.forEach((c, j) => posed(c.fromArray(points, (i + j) * 3), k, rig, POSE));
    if (!local.intersectTriangle(corners[0], corners[1], corners[2], false, at)) continue;
    const d = at.distanceTo(local.origin);
    if (d < distance) { distance = d; struck = k; }
  }
  if (struck < 0) return null;

  // What it passes through inside, whichever way it went in.
  const through = ({ at: [x, y, z], r }: Rig['heart']) => {
    const o = posed(at.set(x, y, z), PART.body, rig, POSE), middle = o.clone().sub(local.origin).dot(local.direction);
    return middle > distance - r && middle < distance + DEEP && local.distanceSqToPoint(o) < r * r;
  };
  const zone: Zone = struck === PART.head ? 'head' : through(rig.heart) ? 'heart' : struck === PART.neck ? 'neck'
    : through(rig.lungs) ? 'lungs' : struck >= PART.leg ? 'leg' : 'body';
  return { zone, distance };
}

// The first animal in the path of a ball, within `far` metres.
export function hitAnimal(herds: Iterable<Herd>, from: THREE.Vector3, dir: THREE.Vector3, far: number): Hit | null {
  const ray = new THREE.Ray(from, dir);
  let best: Hit | null = null;
  for (const herd of herds) for (const animal of herd.animals) {
    if (animal.under >= 0) continue;
    const hit = strike(animal, ray, best?.distance ?? far);
    if (hit) best = { herd, animal, ...hit };
  }
  return best;
}

// The dead animal you're looking at, within `far` metres, once it has come to
// rest. Near enough to its middle will do, or a rabbit would be hard to pick out.
const NEAR_ENOUGH = 0.3; // metres
export function fallenUnder(herds: Iterable<Pick<Herd, 'fallen'>>, from: THREE.Vector3, dir: THREE.Vector3, far: number): Animal | null {
  const ray = new THREE.Ray(from, dir);
  let best: Animal | null = null, nearest = far;
  for (const herd of herds) for (const a of herd.fallen) {
    if (a.m.limp < 1 || Math.hypot(a.x - from.x, a.z - from.z) > far + 3) continue;
    const middle = middleOf(a), along = middle.distanceTo(from);
    const d = strike(a, ray, nearest)?.distance ?? (along < nearest && ray.distanceToPoint(middle) < NEAR_ENOUGH ? along : Infinity);
    if (d < nearest) { best = a; nearest = d; }
  }
  return best;
}
