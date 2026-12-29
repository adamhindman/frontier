// The bones of enormous beasts, and what somebody long ago made of them: pieces
// of the whale and the mammoths' graveyard in wonders.ts. Metres, base at the
// origin and going on down below it, heads towards +z. Nothing on screen says
// what they are, or who lived there.

import * as THREE from 'three';
import { SEASON, type Builder, type Point } from './modelBuilder';

const BONE = ['#cbc0a6', '#c2b698', '#d3cab4'], WORN = '#a99c80', HOLLOW = '#2f2921', IVORY = ['#d2c19a', '#bda981'];
const FIELDSTONE = ['#8d8172', '#7f7568', '#998c7a'], EARTH = '#6f5d45', POLE = ['#6d6257', '#5e5349'], THATCH = ['#7a6b4c', '#6a5d42', '#857655'], HIDE = '#5b4938', SOOT = '#26221e', CLAY = '#93583b';

// ── Bones. ──

const curve = (line: Point[]) => new THREE.CatmullRomCurve3(line.map(p => new THREE.Vector3(...p)));

// A bone or pole along a smooth line through some points, with a radius at each; `wide` times as broad `across` as it's thick.
function tube(b: Builder, line: Point[], radii: number[], hex: string, { sides = 7, steps = 4, across = [0, 0, 1] as Point, wide = 1, rough = 0.08 } = {}) {
  const along = curve(line), n = (line.length - 1) * steps, wish = new THREE.Vector3(...across), u = new THREE.Vector3(1, 0, 0), v = new THREE.Vector3();
  const rings: Point[][] = [], point = (p: THREE.Vector3): Point[] => Array.from({ length: sides + 1 }, () => [p.x, p.y, p.z]);
  for (let i = 0; i <= n; i++) {
    const p = along.getPoint(i / n), t = along.getTangent(i / n), at = i / steps, k = Math.min(radii.length - 2, Math.floor(at)), r = radii[k] + (radii[k + 1] - radii[k]) * (at - k);
    const side = wish.clone().addScaledVector(t, -wish.dot(t));
    if (side.length() < 0.05) side.copy(u).addScaledVector(t, -u.dot(t));
    u.copy(side.normalize()); v.crossVectors(t, u);
    const ring = Array.from({ length: sides }, (_, s): Point => {
      const a = s / sides * Math.PI * 2, q = r * (1 + (b.random() - 0.5) * 2 * rough), c = Math.cos(a) * q * wide, d = Math.sin(a) * q;
      return [p.x + u.x * c + v.x * d, p.y + u.y * c + v.y * d, p.z + u.z * c + v.z * d];
    });
    if (i === 0) rings.push(point(p));
    rings.push([...ring, ring[0]]);
    if (i === n) rings.push(point(p));
  }
  b.loft(rings, hex, 0.1);
}

// One bone of a back, its axis along z, r across, with a blade standing up from it and one to either side.
function vertebra(b: Builder, r: number, long: number, blade: number, wings: number, hex: string) {
  b.add(new THREE.CylinderGeometry(r, r * 1.06, long, 9).rotateX(Math.PI / 2), hex, 0.1);
  if (blade) tube(b, [[0, r * 0.6, 0], [0, r + blade * 0.5, -blade * 0.1], [0, r + blade, -blade * 0.28]], [r * 0.3, r * 0.2, r * 0.22], hex, { wide: 2, steps: 2, sides: 6 });
  if (wings) for (const s of [-1, 1]) tube(b, [[s * r * 0.6, 0, 0], [s * (r + wings * 0.5), -wings * 0.06, 0], [s * (r + wings), -wings * 0.16, 0]], [r * 0.26, r * 0.16, r * 0.18], hex, { wide: 2.2, steps: 2, sides: 6 });
}

const hollow = (b: Builder, x: number, y: number, z: number, rx: number, ry: number, rz: number) => b.add(new THREE.IcosahedronGeometry(1, 1).scale(rx, ry, rz).translate(x, y, z), HOLLOW, 0.05);

// ── The whale. ──

// Its chest: pairs of ribs hanging from the backbone to the ground, highest towards the front.
const PAIRS = 10, PITCH = 2.3;
export const ribZ = (i: number) => ((PAIRS - 1) / 2 - i) * PITCH;
const ribSize = (i: number) => { const t = i / (PAIRS - 1), swell = Math.sin(Math.PI * (0.22 + 0.68 * t)); return { high: 8.9 - 3.1 * t ** 1.4 - (i ? 0 : 0.4), wide: 2.7 + 2.1 * swell }; };
const ribLine = (i: number, side: number): Point[] => {
  const { high: h, wide: w } = ribSize(i), z = ribZ(i), s = side;
  return [[s * 0.3, h - 0.1, z], [s * w * 0.7, h * 0.94, z - 0.15], [s * w, h * 0.63, z - 0.35], [s * w * 0.99, h * 0.3, z - 0.4], [s * w * 0.84, 0, z - 0.3], [s * w * 0.6, -3, z - 0.1]];
};
const GROUND = 0.8; // how far along that line it comes to the ground
// The spot on a rib at a height, on its way down.
function ribAt(i: number, side: number, y: number): THREE.Vector3 {
  const along = curve(ribLine(i, side));
  let t = 0.2;
  while (t < 1 && along.getPoint(t).y > y) t += 0.01;
  return along.getPoint(t);
}

const HOUSE = { from: 6, to: 9, wall: 1.75, door: 0.72 }; // the ribs it's built in, and in metres its walls' height and half its doorway
export const FLOOR = 0.32; // how high a house's floor stands, so that the ground doesn't come up through it
// Everything on a floor, drawn as though that were at 0.12.
function indoors(b: Builder, draw: () => void) {
  const before = b.solid.length, up = FLOOR - 0.12;
  b.during(SEASON.swept, () => b.posed([0, up, 0], [0, 0, 0], draw));
  for (const s of b.solid.slice(before)) { s.y0 += up; s.y1 += up; }
}

export function whaleChest(b: Builder, variant: number) {
  const isHome = variant === 1;
  for (let i = 0; i < PAIRS; i++) {
    const { high } = ribSize(i), z = ribZ(i);
    b.posed([0, high, z], [0.03 * (i - 3), 0, b.random(-0.05, 0.05)], () => vertebra(b, 0.62, PITCH * 0.88, 1.5 - 0.06 * i, 0, BONE[i % 3]));
    b.solid.push({ x: 0, z, w: 1.2, d: PITCH, y0: high - 0.6, y1: high + 0.7 });
    for (const s of [-1, 1]) {
      const line = ribLine(i, s), thick = [0.3, 0.27, 0.25, 0.23, 0.22, 0.16], hex = BONE[(i + (s > 0 ? 1 : 0)) % 3];
      // Two have snapped: what's left hangs from the back, and stands up out of the ground.
      if ((i === 2 && s > 0) || (i === 4 && s < 0)) {
        tube(b, line.slice(0, 3), [0.3, 0.26, 0.12], hex, { wide: 1.6 });
        const stump = ribAt(i, s, high * 0.22);
        tube(b, [[stump.x, stump.y, stump.z], line[4], line[5]], [0.12, 0.23, 0.16], hex, { wide: 1.6 });
      } else tube(b, line, thick, hex, { wide: 1.6 });
      for (const y of [0, 1.1, 2.2]) { const p = ribAt(i, s, y + 0.5); b.solid.push({ x: p.x, z: p.z, w: 0.55, d: 0.8, y0: y ? y : -3, y1: y + 1.1 }); }
    }
  }
  if (isHome) house(b);
}

// Somebody's house, in the last few ribs: stone between their feet, poles lashed from rib to rib,
// and thatch over those, most of it gone from one side.
function house(b: Builder) {
  const { from, to, wall, door } = HOUSE, front = ribZ(from) - 0.35, back = ribZ(to) - 0.35, inside = (i: number, s: number) => ribAt(i, s, 0.8);
  // A floor of trodden earth, level whatever the ground does.
  const half = Math.min(...[from, to].map(i => Math.abs(inside(i, 1).x))) - 0.1, mid = (front + back) / 2, deep = front - back;
  b.box(0, -2, mid, half * 2, 2 + FLOOR, deep, EARTH);
  for (const s of [-1, 1]) {
    for (let i = from; i < to; i++) {
      const p = inside(i, s), q = inside(i + 1, s);
      stones(b, [p.x, p.z], [q.x, q.z], s > 0 && i === to - 1 ? 0.8 : wall); // fallen in at one corner
    }
    // Poles, from before the door to beyond the back wall.
    [0.1, 0.2, 0.3, 0.41, 0.52].forEach((t, k) => {
      if (s > 0 && k === 3) return; // rotted away
      const at = (i: number): Point => { const p = curve(ribLine(i, s)).getPoint(t); return [p.x * 1.05 + s * 0.12, p.y + 0.18, p.z]; };
      const line = Array.from({ length: to - from + 1 }, (_, i) => at(from + i));
      const [a, z] = [line[0], line[line.length - 1]];
      a[2] += b.random(0.3, 0.8); z[2] -= b.random(0.2, 0.6);
      tube(b, line, line.map((_, i) => 0.085 - i * 0.008), POLE[k % 2], { sides: 5, steps: 2, rough: 0.15 });
    });
    // Thatch, in what's left of its courses, each lapping the one below.
    for (let i = from; i < to; i++) for (let c = 0; c < 4; c++) {
      const kept = s < 0 ? !(i === from + 1 && c === 0) : (c === 3 && i !== to - 1) || (c === 2 && i === from);
      if (kept) thatch(b, i, s, 0.05 + c * 0.145, 0.05 + (c + 1) * 0.145 + 0.03, THATCH[(i + c) % 3]);
    }
  }
  // The way in, with a rib for a lintel, and the wall behind.
  const L = ribAt(from, -1, 0.8).x, R = ribAt(from, 1, 0.8).x, B = ribAt(to, 1, 0.8).x;
  stones(b, [L, front], [-door, front], 2.4);
  stones(b, [door, front], [R, front], 2.4);
  stones(b, [-B, back], [B, back], 2.2, 1.2);
  tube(b, [[-door - 0.7, 2.44, front], [0, 2.6, front], [door + 0.75, 2.42, front]], [0.16, 0.19, 0.14], BONE[2], { wide: 1.4 });
  b.solid.push({ x: 0, z: front, w: door * 2, d: 0.5, y0: 2.4, y1: 2.8 });
  // Above it, uprights, with a hide still hanging from two of them.
  const over = (x: number) => { const line = curve(ribLine(from, Math.sign(x) || 1)); let t = 0.04; while (t < 0.6 && Math.abs(line.getPoint(t).x) < Math.abs(x)) t += 0.01; return line.getPoint(t).y; };
  for (const x of [-2.1, -1.1, 0.15, 1.3]) tube(b, [[x, Math.abs(x) < door ? 2.5 : 2, front], [x + 0.05, 3.3, front - 0.05], [x + 0.1, over(x), front]], [0.07, 0.06, 0.05], POLE[0], { sides: 5, steps: 2 });
  b.loft([[[-2.05, 4.2, front + 0.09], [-1.55, 4.05, front + 0.16], [-1.02, 4.25, front + 0.09]], [[-2.1, 3.3, front + 0.1], [-1.5, 3.15, front + 0.24], [-1.08, 3.3, front + 0.1]], [[-2, 2.7, front + 0.1], [-1.65, 2.2, front + 0.3], [-1.12, 2.85, front + 0.12]]], HIDE, 0.12);
  // The door, off its hinges and leaning by the way in.
  b.posed([door + 0.95, 0, front + 0.62], [-0.2, 0.08, 0], () => { for (let k = 0; k < 4; k++) b.box(-0.45 + k * 0.29, -0.15, 0, 0.27, 1.95 - (k === 2 ? 0.45 : 0), 0.06, POLE[k % 2], false); for (const y of [0.35, 1.3]) b.box(0, y, 0.05, 1.15, 0.12, 0.05, POLE[1], false); });
  indoors(b, () => {
    hearth(b, 0.1,0.12, mid + 0.3, 0.62);
    // A bed's frame along the whole side, a backbone's joint to sit on, and what stood on the shelf.
    const x = -half + 0.75;
    b.box(x, 0.1, mid - 0.9, 1, 0.3, 2.1, POLE[1]);
    for (let k = 0; k < 6; k++) b.box(x, 0.4, mid - 1.75 + k * 0.34, 0.96, 0.05, 0.24, POLE[k % 2], false);
    b.drum(1.25, 0.1, mid + 0.55, 0.3, 0.27, 0.42, BONE[1], 9);
    b.solid.push({ x: 1.25, z: mid + 0.55, w: 0.6, d: 0.6, y0: 0, y1: 0.52, round: true });
    pot(b, half - 0.7, 0.12, mid + 1.7, 0.24);
    b.posed([half - 0.95, 0.28, mid + 1.1], [1.35, 0, 0.5], () => pot(b, 0, -0.15, 0, 0.18));
    for (let k = 0; k < 7; k++) b.posed([half - 0.75 + b.random(-0.15, 0.15), 0.17 + (k > 3 ? 0.13 : 0), back + 1.1 + (k % 4) * 0.16], [0, b.random(-0.15, 0.15), 0], () => b.add(new THREE.CylinderGeometry(0.075, 0.075, 0.85, 5).rotateZ(Math.PI / 2), POLE[k % 2], 0.15)); // firewood
  });
}

// A sheet of old thatch between a rib and the next, from t0 to t1 along them.
function thatch(b: Builder, i: number, side: number, t0: number, t1: number, hex: string) {
  const [p, q] = [curve(ribLine(i, side)), curve(ribLine(i + 1, side))], N = 7;
  const row = (t: number, ragged: number, lift: number): Point[] => Array.from({ length: N + 1 }, (_, k) => {
    const f = -0.06 + 1.12 * k / N, at = Math.min(GROUND, t + b.random(0, ragged)), [a, c] = [p.getPoint(at), q.getPoint(at)];
    const sag = 0.13 * Math.sin(Math.PI * THREE.MathUtils.clamp(f, 0, 1));
    return [(a.x + (c.x - a.x) * f) * 1.09 + side * (0.17 + lift - sag), a.y + (c.y - a.y) * f + 0.3 + lift - sag, a.z + (c.z - a.z) * f];
  });
  b.loft([row(t0, 0, 0), row((t0 + t1) / 2, 0, 0.05), row(t1 - 0.02, 0.045, 0.1)], hex, 0.22);
}

// A dry stone wall from one spot to another, less a gap in its top at one end.
function stones(b: Builder, [x0, z0]: [number, number], [x1, z1]: [number, number], high: number, broken = 0) {
  const long = Math.hypot(x1 - x0, z1 - z0), rot = Math.atan2(z0 - z1, x1 - x0), COURSE = 0.31, n = Math.max(1, Math.round(long / 0.6)), wide = long / n;
  for (let c = -2; c * COURSE < high - 0.1; c++) for (let k = 0; k < n; k++) {
    const f = Math.min(1, Math.max(0, (k + 0.5 + (c % 2 ? 0.22 : -0.22)) / n));
    if (c * COURSE > high - 0.4 && b.random() < 0.35) continue; // a few have come off the top
    if (broken && c * COURSE > broken + 2 * Math.abs(f - 0.75)) continue;
    b.posed([x0 + (x1 - x0) * f, (c + 0.5) * COURSE, z0 + (z1 - z0) * f], [0, rot + b.random(-0.12, 0.12), b.random(-0.05, 0.05)], () => b.rock(0, 0, 0, wide * 0.62, COURSE * 0.66, b.random(0.27, 0.36), FIELDSTONE[Math.floor(b.random(0, 3))], 0.14));
  }
  b.solid.push({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, rot, w: long, d: 0.6, y0: -2, y1: broken || high });
}

function hearth(b: Builder, x: number, y: number, z: number, r: number) {
  b.drum(x, y - 0.1, z, r, r * 0.9, 0.13, SOOT, 10);
  for (let k = 0; k < 9; k++) { const a = k / 9 * Math.PI * 2; b.rock(x + Math.cos(a) * r, y + 0.06, z + Math.sin(a) * r, 0.2, 0.15, 0.17, k % 3 ? FIELDSTONE[k % 3] : '#4a443d', 0.2, 0); }
  for (const a of [0.4, 1.9, 3.4]) b.posed([x + Math.cos(a) * 0.16, y + 0.07, z + Math.sin(a) * 0.16], [0, -a, 0.08], () => b.add(new THREE.CylinderGeometry(0.05, 0.035, r * 0.8, 5).rotateZ(Math.PI / 2), SOOT, 0.2));
}

const pot = (b: Builder, x: number, y: number, z: number, r: number) => b.drum(x, y, z, r * 0.6, r, r * 0.9, CLAY, 9).drum(x, y + r * 0.9, z, r, r * 0.62, r * 0.6, CLAY, 9).drum(x, y + r * 1.42, z, r * 0.52, r * 0.5, 0.1, HOLLOW, 9);

export function whaleSkull(b: Builder) {
  // The back of the head, and a long beak of bone arching down from it.
  b.rock(0, 1.9, -4.4, 2.7, 2.5, 1.9, BONE[1], 0.08, 2);
  for (const s of [-1, 1]) {
    tube(b, [[s * 1.4, 2.7, -4.2], [s * 2.9, 2.4, -3.1], [s * 3.5, 1.3, -2.4]], [0.95, 0.72, 0.5], BONE[0], { across: [0, 1, 0], wide: 0.8 }); // the brow
    hollow(b, s * 2.75, 1.55, -3.05, 0.62, 0.6, 0.75);
    // The jaws, bowed out and sunk a little in the ground.
    tube(b, [[s * 2.9, 0.7, -5], [s * 4.3, 0.75, -1.5], [s * 4.3, 0.6, 2.5], [s * 2.6, 0.5, 6.2], [s * 0.7, 0.3, 8.2]], [0.5, 0.62, 0.56, 0.46, 0.3], BONE[s > 0 ? 2 : 0], { across: [0, 1, 0], wide: 1.35 });
    for (const [x, z, d] of [[3.8, -3.2, 3.6], [4.3, 0.5, 4], [3.5, 4.4, 3.8], [1.6, 7.1, 2.4]]) b.solid.push({ x: s * x, z, w: 1.4, d, y0: -2, y1: 1.3 });
  }
  const rings = Array.from({ length: 9 }, (_, i): Point[] => {
    const t = i / 8, z = -3.4 + 11 * t, w = 2.35 * (1 - t) ** 0.75 + 0.28, y = 3.4 - 0.5 * t - 2.2 * t ** 2.6, deep = 0.95 * (1 - t) + 0.3;
    return [[-w, y - deep, z], [-w * 0.75, y - deep * 0.35, z], [-w * 0.24, y, z], [-w * 0.12, y - 0.16, z], [w * 0.12, y - 0.16, z], [w * 0.24, y, z], [w * 0.75, y - deep * 0.35, z], [w, y - deep, z], [0, y - deep * 0.7, z], [-w, y - deep, z]];
  });
  b.loft(rings, BONE[2], 0.09);
  b.rock(0, 0.5, 7.55, 0.5, 0.8, 0.5, WORN, 0.12); // its tip, on the ground
  for (const s of [-1, 1]) hollow(b, s * 0.3, 3.36, -1.9, 0.17, 0.12, 0.75);
  b.solid.push({ x: 0, z: -4.4, w: 5.2, d: 3.8, y0: -3, y1: 4.2 }, { x: 0, z: -1, w: 3.8, d: 3.2, y0: 1.9, y1: 3.4 }, { x: 0, z: 2.2, w: 2.6, d: 3.2, y0: 1.8, y1: 3 }, { x: 0, z: 5.6, w: 1.4, d: 4, y0: 0, y1: 2 });
}

// A flipper, half sunk where it came to rest: a shoulder blade, one stout bone and two more, and, `HAND` metres
// on, on its own ground, four long fingers.
export const HAND = 4.9;
export function whaleFin(b: Builder, variant: number) {
  if (variant === 1) {
    for (let f = 0; f < 4; f++) {
      const a = (f - 1.5) * 0.2, n = [5, 7, 6, 4][f];
      for (let k = 0; k < n; k++) { const d = 2.7 + k * 0.74, long = 0.33, x = Math.sin(a) * d + (f - 1.5) * 0.2, z = Math.cos(a) * d - HAND, r = 0.21 - k * 0.012; tube(b, [[x - Math.sin(a) * long, -0.04, z - long], [x, 0, z], [x + Math.sin(a) * long, -0.04, z + long]], [r, r * 0.7, r * 0.95], BONE[(f + k) % 3], { steps: 2, sides: 6 }); }
    }
    return;
  }
  b.posed([0, 0.05, -2.9], [0.08, 0, 0.06], () => b.rock(0, 0, 0, 1.7, 0.2, 1.25, BONE[1], 0.1));
  tube(b, [[0, 0.1, -1.7], [0.05, 0.15, -0.9], [0.1, 0.1, -0.1]], [0.5, 0.33, 0.45], BONE[0]);
  for (const s of [-1, 1]) tube(b, [[s * 0.34, 0.08, 0.2], [s * 0.5, 0.12, 1.2], [s * 0.55, 0.06, 2.1]], [0.3, 0.2, 0.27], BONE[2]);
  b.solid.push({ x: 0, z: -2.9, w: 3, d: 2.2, y0: -1, y1: 0.24 }, { x: 0, z: -0.9, w: 0.9, d: 1.7, y0: -1, y1: 0.5 });
}

// A joint of the tail, as it came to rest: upright, leaning and on its side.
export function whaleJoint(b: Builder, variant: number) {
  b.posed([0, [0.5, 0.4, 0.42][variant], 0], [[0.05, 0.12, -0.1][variant], 0, [0.06, -0.5, 1.45][variant]], () => vertebra(b, 0.8, 1.5, 1.7, 1.5, BONE[variant]));
  b.rock(0, -0.35, 0, 0.9, 0.7, 0.9, WORN, 0.15); // where it's sunk
  b.solid.push({ x: 0, z: 0, w: 1.6, d: 1.5, y0: -2, y1: 1.3 });
}

// ── The mammoths. ──

function tusk(b: Builder, s: number, hex: string, whole = 1) {
  const line: Point[] = [[s * 0.36, 1.05, 0.7], [s * 0.72, 0.5, 1.8], [s * 1.4, 0.35, 3.1], [s * 1.85, 0.95, 4.3], [s * 1.6, 2, 5], [s * 0.95, 2.8, 4.9]], radii = [0.25, 0.25, 0.23, 0.19, 0.13, 0.04], n = Math.max(3, Math.round(line.length * whole));
  tube(b, line.slice(0, n), radii.slice(0, n), hex, { steps: 5, sides: 8, rough: 0.03 });
}

// A skull resting on its jaw: a high dome, a face going down into the sockets of its tusks. left and right are
// how much of each tusk is left. A pose doesn't move collision, so one that's posed far off has none here.
function skull(b: Builder, left: number, right: number, hex: string, solid = true) {
  b.rock(0, 2.05, -0.15, 0.92, 1.12, 0.85, hex, 0.06, 2);
  b.rock(0, 1.25, 0.1, 0.8, 0.75, 0.75, hex, 0.08, 2);
  b.rock(0, 0.35, -0.1, 0.72, 0.75, 0.85, WORN, 0.12); // the jaw, sunk in the turf
  hollow(b, 0, 2.12, 0.6, 0.27, 0.12, 0.12); // where the trunk was
  for (const s of [-1, 1]) {
    tube(b, [[s * 0.28, 1.9, 0.45], [s * 0.33, 1.4, 0.72], [s * 0.42, 0.88, 1.05]], [0.27, 0.32, 0.31], hex, { steps: 3 });
    tube(b, [[s * 0.68, 1.75, 0.35], [s * 0.98, 1.4, 0.05], [s * 0.75, 1.1, -0.45]], [0.15, 0.14, 0.15], hex, { steps: 3, sides: 6 }); // the cheek
    hollow(b, s * 0.65, 1.5, 0.36, 0.17, 0.2, 0.2);
    const whole = s < 0 ? left : right;
    if (whole) tusk(b, s, IVORY[s < 0 ? 0 : 1], whole);
    else hollow(b, s * 0.42, 0.88, 1.03, 0.22, 0.2, 0.1);
    if (solid && whole > 0.4) b.solid.push({ x: s * 1, z: 2.4, w: 1.1, d: 2.6, y0: -1, y1: 0.8 });
    if (solid && whole > 0.8) b.solid.push({ x: s * 1.7, z: 4.4, w: 0.6, d: 1.5, y0: 0.5, y1: 2.8 });
  }
  if (solid) b.solid.push({ x: 0, z: 0.1, w: 1.9, d: 1.9, y0: -2, y1: 3 });
}
export const loneSkull = (b: Builder, variant: number) => { b.posed([0, -0.15, 0], [[0.05, -0.12][variant], 0, [0.1, -0.16][variant]], () => skull(b, variant ? 0.55 : 1, variant ? 0 : 1, BONE[variant])); };

export function mammoth(b: Builder, variant: number) {
  const N = 11, STEP = 0.46, hex = BONE[variant % 3];
  if (variant === 2) {
    // Fallen on its side: the backbone along the ground, sunk in it, and the ribs curving up over where it lay.
    tube(b, [[-1, -0.65, 3.6], [-1.45, -0.6, 2.4], [-1.5, -0.55, 0], [-1.45, -0.6, -3]], [0.75, 0.65, 0.75, 0.55], WORN, { rough: 0.1 });
    for (let i = 0; i < N; i++) {
      const z = 2 - i * STEP, big = Math.sin(Math.PI * (0.3 + 0.6 * i / N));
      b.posed([-1.5, 0.12, z], [0, 0, 1.35], () => vertebra(b, 0.24, STEP * 0.85, 0.75 - i * 0.04, 0.2, hex));
      if (i > 0 && i < 9 && i !== 5) tube(b, [[-1.4, 0.2, z], [-1.1, 1.3 * big, z - 0.05], [0, 2.1 * big, z - 0.15], [1.05, 1.5 * big, z - 0.2], [1.5 + (i % 3) * 0.1, -0.8, z - 0.1]], [0.1, 0.1, 0.09, 0.08, 0.05], BONE[i % 3], { wide: 1.4, sides: 6 });
      if (i < 9) tube(b, [[-1.3, 0, z], [0, -0.06, z - 0.1], [1, -0.1, z - 0.1]], [0.09, 0.08, 0.05], WORN, { sides: 5, steps: 2 });
    }
    b.solid.push({ x: 0, z: 0.1, w: 3, d: 3.8, y0: -1, y1: 1.6 });
    b.posed([-0.9, -0.1, 3.4], [0.1, -0.3, 0.55], () => skull(b, 1, 0.55, hex, false));
    b.solid.push({ x: -1.4, z: 3.5, w: 2.2, d: 2.2, y0: -2, y1: 2.3 });
  } else {
    // Sunk where it knelt, its back arching up from the hips to a high ridge over the shoulders.
    const at = (i: number): Point => { const t = i / (N - 1); return [variant ? 0.25 * Math.sin(t * 3) : 0, 3.15 - 1.5 * t ** 1.5 - 0.5 * (1 - t) ** 4, 2 - i * STEP]; };
    for (let i = 0; i < N; i++) {
      const [x, y, z] = at(i), wide = 0.85 + 0.65 * Math.sin(Math.PI * (0.2 + 0.65 * i / N));
      b.posed([x, y, z], [0.12, 0, 0], () => vertebra(b, 0.24, STEP * 0.95, 1.05 * Math.exp(-(((i - 2) / 3.2) ** 2)) + 0.3, 0.22, BONE[i % 3]));
      if (i < 9) for (const s of [-1, 1]) if (!(variant && s > 0 && (i === 3 || i === 6))) tube(b, [[x + s * 0.15, y, z], [x + s * wide * 0.8, y * 0.88, z - 0.05], [x + s * wide, y * 0.5, z - 0.15], [x + s * wide * 0.85, 0, z - 0.1], [x + s * wide * 0.6, -1, z]], [0.1, 0.1, 0.095, 0.08, 0.05], BONE[(i + 1) % 3], { wide: 1.4, sides: 6 });
    }
    b.solid.push({ x: 0, z: 0, w: 2.7, d: 4.4, y0: -2, y1: 2.9 });
    // The hips, and the long bones of the legs folded under.
    const [hx, hy, hz] = at(N - 1);
    for (const s of [-1, 1]) {
      b.posed([hx + s * 0.6, hy - 0.25, hz - 0.15], [0.35, s * 0.5, s * -0.6], () => b.rock(0, 0, 0, 0.72, 0.62, 0.17, hex, 0.1));
      tube(b, [[hx + s * 0.75, hy - 0.5, hz], [s * 1.25, 0.75, hz + 0.6], [s * 1.35, -0.3, hz + 1.1]], [0.2, 0.13, 0.2], BONE[2]);
      tube(b, [[s * 0.8, 2.2, 2], [s * 1.35, 1.1, 2.3], [s * 1.3, -0.4, 1.8]], [0.17, 0.14, 0.2], BONE[0]);
      b.posed([s * 0.85, 2.3, 1.75], [0.15, 0, s * 0.35], () => b.rock(0, 0, 0, 0.12, 0.85, 0.55, hex, 0.1)); // the shoulder blade
    }
    tube(b, [[at(0)[0], at(0)[1], 2.1], [0, 2.4, 2.6], [variant ? 0.5 : 0, 1.7, 3]], [0.24, 0.25, 0.26], hex, { rough: 0.2 }); // the neck
    b.posed([variant ? 0.7 : 0, -0.1, 3.4], [0.08, variant ? 0.35 : 0, variant ? 0.14 : 0], () => skull(b, 1, variant ? 0.55 : 1, hex, false));
    b.solid.push({ x: variant ? 0.7 : 0, z: 3.5, w: 2, d: 2, y0: -2, y1: 2.9 }, { x: variant ? 1.9 : 0, z: 6, w: 3, d: 2.8, y0: -1, y1: 0.9 });
  }
}

// A tusk on its own, curving up out of the ground.
export function loneTusk(b: Builder, variant: number) {
  if (variant) tube(b, [[-1.2, -0.9, 0], [-0.9, 0.5, 0], [-0.1, 1.7, 0.15], [1.1, 2.1, 0.3], [2, 1.6, 0.35]], [0.26, 0.24, 0.21, 0.14, 0.04], IVORY[1], { steps: 5, sides: 8, rough: 0.03 });
  else tube(b, [[-1.6, -0.35, 0], [-0.8, 0.02, 0.3], [0.4, 0.1, 0.5], [1.5, 0.5, 0.2], [2, 1.3, -0.3], [1.8, 2, -0.7]], [0.26, 0.25, 0.23, 0.18, 0.12, 0.04], IVORY[0], { steps: 5, sides: 8, rough: 0.03 });
  b.solid.push(variant ? { x: -0.7, z: 0.1, w: 1.2, d: 0.6, y0: -1, y1: 1.6 } : { x: 0, z: 0.3, w: 3, d: 0.8, y0: -1, y1: 0.4 });
}

// Loose bones: one from a leg, a shoulder blade and a jaw.
export function looseBone(b: Builder, variant: number) {
  if (variant === 0) tube(b, [[-0.75, 0, 0], [-0.55, 0.04, 0], [0, 0.05, 0.06], [0.5, 0.04, 0], [0.72, 0, 0]], [0.22, 0.17, 0.11, 0.16, 0.2], BONE[0]);
  else if (variant === 1) b.posed([0, 0.06, 0], [0.12, 0, 0.1], () => b.rock(0, 0, 0, 0.62, 0.12, 0.8, BONE[1], 0.14));
  else jaw(b, 1, BONE[2]);
}
function jaw(b: Builder, k: number, hex: string) {
  for (const s of [-1, 1]) tube(b, [[s * 0.62 * k, 0.55 * k, -0.6 * k], [s * 0.6 * k, 0.08 * k, -0.35 * k], [s * 0.35 * k, 0, 0.25 * k], [0, 0.04 * k, 0.65 * k]], [0.12 * k, 0.17 * k, 0.17 * k, 0.13 * k], hex, { steps: 3, sides: 6 });
}

// A round hut among them: jaws stacked for its wall, ribs and tusks bent over it, and the last of its hides and turf.
export const HUT = { r: 2.75, high: 3.1, door: 0.34 }; // door: half its angle, about +z
export function boneHut(b: Builder) {
  const { r, high, door } = HUT, FRAMES = 13, spot = (a: number, q: number, y: number): Point => [Math.sin(a) * q, y, Math.cos(a) * q];
  b.drum(0, -1.5, 0, r, r - 0.1, 1.5 + FLOOR, EARTH, 16);
  b.solid.push({ x: 0, z: 0, w: r * 2 - 0.2, d: r * 2 - 0.2, y0: -1.5, y1: FLOOR, round: true });
  const angleOf = (k: number) => door + 0.12 + (Math.PI * 2 - 2 * door - 0.24) * k / (FRAMES - 1), stands = (k: number) => k !== 8 && k !== 9; // it has fallen in there
  const over = (a: number, t: number, out = 0): Point => { const c = t * Math.PI / 2; return spot(a, (r + out) * Math.cos(c) ** 0.8 + 0.12 * t, 0.2 + (high + out - 0.2) * Math.sin(c)); };
  for (let k = 0; k < FRAMES; k++) {
    const a = angleOf(k);
    if (stands(k)) tube(b, [spot(a, r * 0.95, -0.8), over(a, 0.05), over(a, 0.35), over(a, 0.65), over(a, 0.97)], [0.13, 0.13, 0.12, 0.1, 0.06], k % 3 ? BONE[k % 3] : IVORY[0], { across: spot(a + Math.PI / 2, 1, 0), wide: 1.3, sides: 6 });
    // The wall, jaw on jaw, each the other way up from the last.
    const rows = stands(k) ? 5 : 2;
    for (let c = 0; c < rows; c++) b.posed(spot(a, r + 0.12 - c * 0.04, 0.02 + c * 0.27), [0, a + (c % 2 ? 0.1 : -0.1), c % 2 ? Math.PI : 0], () => jaw(b, 0.78, BONE[(k + c) % 3]));
    const [x, , z] = spot(a, r + 0.05, 0);
    b.solid.push({ x, z, rot: a, w: 1.35, d: 0.7, y0: -1.5, y1: stands(k) ? 2 : 0.8 });
  }
  // What covers it: panels from frame to frame, sagging and torn.
  for (let k = 0; k + 1 < FRAMES; k++) {
    if (!stands(k) || !stands(k + 1) || k === 4) continue;
    const [a, c] = [angleOf(k), angleOf(k + 1)], from = k % 3 === 1 ? 0.52 : 0.3;
    const rows = [from, 0.55, 0.75, 0.93].map((t, i) => Array.from({ length: 5 }, (_, j) => over(a + (c - a) * j / 4, i ? t : t + b.random(0, 0.12), 0.16 - 0.1 * Math.sin(Math.PI * j / 4))));
    b.loft(rows, k % 2 ? HIDE : THATCH[1], 0.18);
  }
  // Two great tusks meet over the way in.
  for (const s of [-1, 1]) tube(b, [[s * 0.85, -0.9, r + 0.1], [s * 1.12, 0.6, r + 0.25], [s * 0.95, 1.7, r + 0.15], [s * 0.35, 2.4, r - 0.2], [s * -0.12, 2.6, r - 0.5]], [0.23, 0.22, 0.18, 0.11, 0.05], IVORY[s < 0 ? 0 : 1], { steps: 5, sides: 8, rough: 0.03 });
  indoors(b, () => {
    hearth(b, 0,0.12, 0, 0.5);
    pot(b, -1.5, 0.12, 0.7, 0.2);
    b.drum(1.15, 0.05, 0.5, 0.26, 0.24, 0.4, BONE[1], 8);
    b.posed([-0.6, 0.16, -1.6], [0, 0.15, 0], () => b.rock(0, 0, 0, 0.95, 0.12, 0.45, HIDE, 0.12)); // a bed of skins
  });
  // Where it fell in, ribs lie on what's left of the wall.
  const gap = angleOf(8.5);
  for (const o of [-0.16, 0.02, 0.2]) tube(b, [spot(gap + o, r + 0.9, -0.15), spot(gap + o * 0.8, r, 0.75), spot(gap + o * 2, r - 1.4, 0.2)], [0.08, 0.1, 0.06], BONE[1], { sides: 6 });
}
