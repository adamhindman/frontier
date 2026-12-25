// The machines the ancients left in the City: the automata, the telescope, the
// orrery, the coil, the ship that flew, the tram and the engines at the gates
// (whole at the north, blown apart at the south). Bronze gone green, glass, and here and there something still lit, though
// nothing says by what. Each drawn at the origin, its front at +z.

import * as THREE from 'three';
import { BRONZE, COPPER, DARK, GLASS, IRON, VERDIGRIS, VERDIGRIS_DARK, type CityBuilder } from './cityKit';
import type { Point } from './modelBuilder';
import { stack } from './masonry';

const COLD = '#9fd8ff', CLOTH = '#8d8166';
export const METALS = [BRONZE, VERDIGRIS, VERDIGRIS_DARK, VERDIGRIS];

export const ring = (b: CityBuilder, at: Point, r: number, thick: number, hex: string, tilt: Point = [Math.PI / 2, 0, 0], arc = Math.PI * 2, sides = 5, round = 22) =>
  b.posed(at, tilt, () => b.add(new THREE.TorusGeometry(r, thick, sides, Math.max(4, Math.round(round * arc / (Math.PI * 2))), arc), hex, 0.12));
export const ball = (b: CityBuilder, [x, y, z]: Point, r: number, hex: string, glow = 0, fine = false) =>
  b.add(new THREE.SphereGeometry(r, fine ? 16 : 9, fine ? 12 : 7).translate(x, y, z), hex, 0.1, glow);
// A round bar between two points.
export function bar(b: CityBuilder, from: Point, to: Point, r0: number, r1: number, hex: string, sides = 8, glow = 0) {
  const p = new THREE.Vector3(...from), q = new THREE.Vector3(...to), along = q.clone().sub(p);
  b.add(new THREE.CylinderGeometry(r1, r0, along.length(), sides).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), along.normalize())).translate(...p.add(q).multiplyScalar(0.5).toArray()), hex, 0.12, glow);
}
// A gear lying flat, its middle at the origin.
export function gear(b: CityBuilder, r: number, thick: number, teeth: number, hex: string) {
  ring(b, [0, 0, 0], r * 0.88, thick * 0.6, hex, undefined, undefined, 4, 28);
  for (let i = 0; i < teeth; i++) b.posed([0, 0, 0], [0, i / teeth * Math.PI * 2, 0], () => b.box(0, -thick / 2, r * 0.97, r * 2.4 / teeth, thick, r * 0.14, hex, false));
  for (let i = 0; i < 3; i++) b.posed([0, 0, 0], [0, i * Math.PI / 3, 0], () => b.box(0, -thick / 3, 0, r * 0.14, thick * 0.66, r * 1.76, hex, false));
  b.drum(0, -thick * 0.8, 0, r * 0.2, r * 0.2, thick * 1.6, BRONZE, 10);
}

// ── The automata ──────────────────────────────────────────────────────────────

// A joint of a limb: a ball, then a plated length to the next.
function limb(b: CityBuilder, points: Point[], radii: number[], hexes: string[]) {
  points.forEach((p, i) => {
    ball(b, p, radii[i] * 1.12, i % 2 ? BRONZE : IRON);
    if (!i) return;
    const q = points[i - 1], at = (t: number): Point => [q[0] + (p[0] - q[0]) * t, q[1] + (p[1] - q[1]) * t, q[2] + (p[2] - q[2]) * t];
    bar(b, at(0.1), at(0.9), radii[i - 1] * 0.62, radii[i] * 0.62, IRON);
    bar(b, at(0.2), at(0.8), radii[i - 1] * 1.05, radii[i], hexes[i % hexes.length], 9);
  });
}
// An open hand, palm down on y, its fingers reaching towards +z.
function openHand(b: CityBuilder, [x, y, z]: Point, facing: number, k = 1) {
  b.posed([x, y, z], [0, facing, 0], () => {
    b.box(0, 0.06 * k, 0, 0.42 * k, 0.16 * k, 0.4 * k, VERDIGRIS_DARK, false);
    for (let i = 0; i < 4; i++) limb(b, [[(i - 1.5) * 0.125 * k, 0.15 * k, 0.2 * k], [(i - 1.5) * 0.16 * k, 0.21 * k, 0.42 * k], [(i - 1.5) * 0.18 * k, 0.05 * k, (0.62 - Math.abs(i - 1.4) * 0.05) * k]], [0.055 * k, 0.05 * k, 0.04 * k], [BRONZE]);
    limb(b, [[0.2 * k, 0.14 * k, 0], [0.4 * k, 0.1 * k, 0.16 * k], [0.46 * k, 0.05 * k, 0.32 * k]], [0.06 * k, 0.055 * k, 0.045 * k], [BRONZE]);
  });
}
// A head like a diver's helmet, its one eye at +z, long dark.
function head(b: CityBuilder) {
  b.add(new THREE.SphereGeometry(0.44, 14, 10).scale(0.95, 1.1, 1), VERDIGRIS, 0.14);
  b.drum(0, -0.5, 0, 0.36, 0.4, 0.16, BRONZE, 14);
  ring(b, [0, 0.04, 0.36], 0.2, 0.06, BRONZE, [0, 0, 0], undefined, 6, 16);
  b.add(new THREE.SphereGeometry(0.18, 12, 8).scale(1, 1, 0.5).translate(0, 0.04, 0.42), '#2b3335', 0.06);
  b.box(0, 0.36, 0, 0.09, 0.16, 0.7, BRONZE, false); // a crest
  for (const s of [-1, 1]) b.posed([s * 0.42, 0, 0], [0, 0, Math.PI / 2], () => b.drum(0, -0.05, 0, 0.13, 0.13, 0.1, IRON, 9));
}
// The trunk, its neck at +y, with a plate gone from its chest and the works showing.
function trunk(b: CityBuilder) {
  b.drum(0, 0, 0, 0.5, 0.78, 0.75, VERDIGRIS, 12).drum(0, 0.75, 0, 0.8, 0.86, 0.55, VERDIGRIS_DARK, 12).drum(0, 1.3, 0, 0.86, 0.34, 0.3, VERDIGRIS, 12);
  ring(b, [0, 0.76, 0], 0.8, 0.05, BRONZE);
  b.box(0.08, 0.5, 0.62, 0.72, 0.62, 0.25, DARK, false);
  for (const [x, y, r] of [[-0.06, 0.95, 0.17], [0.2, 0.74, 0.12], [0.24, 1.0, 0.08]]) b.posed([x, y, 0.77], [Math.PI / 2, 0, 0], () => gear(b, r, 0.05, 9, BRONZE));
  for (let i = 0; i < 6; i++) { const a = i / 6 * 6.28 + 0.4; ball(b, [Math.sin(a) * 0.86, 1.22, Math.cos(a) * 0.86], 0.045, BRONZE); }
}

// One standing in its alcove, 4 m tall, its arms at its sides.
export function standing(b: CityBuilder) {
  for (const s of [-1, 1]) {
    b.box(s * 0.36, 0, 0.12, 0.42, 0.22, 0.8, VERDIGRIS_DARK, false);
    limb(b, [[s * 0.36, 0.25, 0], [s * 0.37, 1, 0.04], [s * 0.34, 1.75, 0]], [0.17, 0.19, 0.23], [VERDIGRIS, VERDIGRIS_DARK]);
    limb(b, [[s * 1, 3.05, 0], [s * 1.12, 2.3, 0], [s * 1.08, 1.6, 0.2]], [0.27, 0.18, 0.16], [VERDIGRIS, VERDIGRIS_DARK]);
    b.box(s * 1.08, 1.18, 0.24, 0.16, 0.36, 0.34, BRONZE, false);
  }
  b.drum(0, 1.6, 0, 0.42, 0.5, 0.3, IRON, 10);
  b.posed([0, 1.85, 0], [0, 0, 0], () => trunk(b));
  b.posed([0.02, 3.88, 0.1], [0.32, 0.12, 0.08], () => head(b)); // bowed
  b.block(0, 0, 2, 1.2, -1, 4.2);
}

// One lying where the house came down on it, crawling out towards +z: one arm
// stretched ahead, the other under it, its legs somewhere beneath the stones, and
// its head off and rolled out in front of it, on its side.
export function trapped(b: CityBuilder) {
  b.posed([0, 0.62, -0.9], [1.2, 0, 0.1], () => {
    trunk(b);
    // The neck, snapped short, with what ran up it hanging out.
    b.drum(0, 1.55, 0, 0.24, 0.22, 0.16, IRON, 10).drum(0, 1.7, 0, 0.17, 0.17, 0.03, DARK, 10);
    for (const [x, z, long, hex] of [[-0.1, 0.05, 0.42, COPPER], [0.02, 0.1, 0.55, IRON], [0.1, 0.02, 0.3, COPPER], [0.03, -0.09, 0.2, BRONZE]] as const) b.limb([[x, 1.66, z], [x * 1.5, 1.72 + long * 0.35, z + 0.05], [x * 2.2, 1.72 + long * 0.5, z + long * 0.75]], [0.03, 0.028, 0.02], hex, 5);
  });
  b.posed([0.1, 0.41, 3.2], [0.12, 0.45, 1.15], () => { head(b); b.drum(0, -0.53, 0, 0.24, 0.24, 0.04, DARK, 12); });
  b.block(0.1, 3.2, 0.8, 0.8, -1, 0.8, true);
  limb(b, [[0.95, 1.12, 0.25], [1.5, 0.85, 1.15], [1.35, 0.3, 2.2]], [0.28, 0.2, 0.17], [VERDIGRIS, VERDIGRIS_DARK]);
  openHand(b, [1.32, 0.06, 2.45], -0.12, 1.25);
  limb(b, [[-0.92, 0.9, 0.2], [-1.45, 0.5, 0.75], [-0.85, 0.22, 1.35]], [0.28, 0.2, 0.17], [VERDIGRIS, VERDIGRIS_DARK]);
  openHand(b, [-0.6, 0.05, 1.5], 0.7, 1.25);
  // A bird has nested on its shoulder, and moss got into the joints.
  b.add(new THREE.TorusGeometry(0.2, 0.08, 5, 12).rotateX(Math.PI / 2).translate(-0.62, 1.58, 0.22), '#7a6547', 0.3);
  for (const [x, z] of [[-0.68, 0.2], [-0.56, 0.26], [-0.62, 0.14]]) b.add(new THREE.SphereGeometry(0.05, 6, 5).scale(0.8, 1, 0.8).translate(x, 1.6, z), '#bcd0cf', 0.05);
  for (const [x, y, z, r] of [[0.6, 1.3, -0.1, 0.2], [-0.2, 1.42, 0.1, 0.24], [1.45, 0.98, 1.1, 0.13]]) b.rock(x, y, z, r, r * 0.35, r, '#5c6b3f', 0.3, 1);
  b.block(0, 0, 2.2, 2.6, -1, 1.75).block(1.4, 1.5, 0.5, 2, -1, 0.9);
}

// ── The telescope ─────────────────────────────────────────────────────────────

// On its mount in the middle of the observatory, on the floor at y = 0, pointing
// up towards +z at `up` radians. The tube has broken: its far end lies below.
export function telescope(b: CityBuilder, up: number) {
  stack(b, { w: 6.4, d: 6.4, y0: -0.4, y1: 0.9, stone: 1.6 }); b.block(0, 0, 6.4, 6.4, -1, 0.9);
  b.drum(0, 0.9, 0, 2.3, 2, 1.7, IRON, 18).drum(0, 2.6, 0, 2.5, 2.5, 0.35, BRONZE, 24).block(0, 0, 4.6, 4.6, 0, 2.95, true);
  b.posed([0, 1.25, 0], [0, 0.1, 0], () => gear(b, 3, 0.3, 36, VERDIGRIS));
  const PIVOT = 7.2, LENGTH = 17.4, wide = (y: number) => y < -1 ? 1.15 : y < 7 ? 1.45 : 1.75; // it steps out towards its far end
  for (const s of [-1, 1]) { // the fork that holds it
    b.loft([[1.4, 2.9], [1.05, 5], [0.8, 7.2], [0.5, 8]].map(([w, y]): Point[] => [[s * 1.95, y, -w], [s * 1.95, y, w], [s * 2.5, y, w * 0.9], [s * 2.5, y, -w * 0.9], [s * 1.95, y, -w]]), VERDIGRIS_DARK);
    b.posed([s * 2.35, PIVOT, 0], [0, 0, Math.PI / 2], () => { b.drum(0, -0.45, 0, 0.6, 0.6, 0.9, BRONZE, 14); gear(b, 1.5, 0.16, 26, BRONZE); });
  }
  // The tube along local +y: the eyepiece below, then bands of plate as far as the break.
  b.posed([0, PIVOT, 0], [Math.PI / 2 - up, 0, 0], () => {
    b.drum(0, -7.4, 0, 0.2, 0.24, 1.3, BRONZE, 12).drum(0, -6.1, 0, 0.42, 0.42, 1, IRON, 14).drum(0, -5.1, 0, 0.42, 1.15, 0.9, BRONZE, 18);
    const PLATE = 2.7;
    for (let y = -4.2, i = 0; y < LENGTH - 0.1; y += PLATE, i++) {
      const r = wide(y), from = wide(y - PLATE);
      b.drum(0, y, 0, r, r, Math.min(PLATE, LENGTH - y), i % 3 === 1 ? BRONZE : METALS[1 + i % 3], 20);
      ring(b, [0, y, 0], r + 0.03, r > from ? 0.22 : 0.09, BRONZE, undefined, undefined, 5, 20);
      for (let k = 0; k < 3; k++) b.posed([0, y, 0], [0, k * 2.094 + 0.5, 0], () => b.box(0, 0, r + 0.03, 0.12, Math.min(PLATE, LENGTH - y), 0.1, BRONZE, false));
    }
    // The break: torn plates bent out, and the dark inside.
    b.drum(0, LENGTH, 0, 1.6, 1.6, 0.1, DARK, 18);
    for (let i = 0; i < 12; i++) b.posed([0, LENGTH, 0], [0, i * 0.5236, 0], () => b.posed([0, 0, 1.72], [b.random(0.1, 0.8), 0, 0], () => b.box(0, 0, 0, b.random(0.4, 0.85), b.random(0.4, 1.7), 0.05, METALS[i % 4], false)));
    b.drum(1.05, -3.4, 1.05, 0.2, 0.2, 5, BRONZE, 9); // the finder
    b.box(0, -2.4, -1.75, 1.1, 1.8, 0.8, IRON, false); // a counterweight
  });
  // An iron ladder and a seat, where the watcher sat.
  for (const s of [-1, 1]) bar(b, [s * 0.4, 0.9, -7], [s * 0.4, 3.2, -5.9], 0.05, 0.05, IRON, 5);
  for (let i = 0; i < 6; i++) b.box(0, 1.2 + i * 0.36, -6.86 + i * 0.17, 0.8, 0.05, 0.08, IRON, false);
  // What fell: the last of the tube, on its side, and the great lens rolled out of it, cracked across.
  b.set(-6.6, 0, 4.6, 0.75, () => {
    b.posed([0, 1.35, 0], [Math.PI / 2 + 0.1, 0, 0], () => {
      for (let i = 0; i < 3; i++) { b.drum(0, -2.8 + i * 1.75, 0, 1.55, 1.55, 1.7, METALS[(i + 2) % 4], 20); ring(b, [0, -2.8 + i * 1.75, 0], 1.58, 0.1, BRONZE, undefined, undefined, 5, 20); }
      b.drum(0, 2.45, 0, 1.55, 1.8, 0.7, BRONZE, 20).drum(0, 3.16, 0, 1.6, 1.6, 0.03, DARK, 18).drum(0, -2.86, 0, 1.45, 1.45, 0.05, DARK, 18);
    });
    b.block(0, 0, 3, 6.4, -1, 2.8);
  });
  b.set(4.6, 0, -10.4, 2.7, () => {
    b.posed([0, 0.95, 0], [-1.05, 0, 0], () => {
      ring(b, [0, 0, 0], 1.62, 0.13, BRONZE, [0, 0, 0], undefined, 6, 26);
      // In pieces, still held in the rim, but for one.
      for (const [from, to] of [[0, 1.5], [1.56, 3.3], [3.36, 4.4], [5.4, 6.22]]) b.add(new THREE.CylinderGeometry(1.55, 1.55, 0.16, 8, 1, false, from, to - from).rotateX(Math.PI / 2), GLASS, 0.18, 0.12);
    });
    b.block(0, 0, 2.6, 1.5, -1, 1.2);
  });
  for (let i = 0; i < 16; i++) b.posed([b.random(2.6, 7), 0.06, b.random(-12.4, -8.6)], [b.random(-0.3, 0.3), b.random(0, 3), 0], () => b.add(new THREE.TetrahedronGeometry(b.random(0.1, 0.26)).scale(1, 0.25, 1), GLASS, 0.2, 0.15));
}

// ── The orrery ────────────────────────────────────────────────────────────────

const WORLDS: [r: number, size: number, at: number, hex: string][] = [
  [1.7, 0.16, 0.6, '#8d8166'], [2.5, 0.26, 3.9, '#b98a54'], [3.4, 0.28, 5.4, '#4f7c86'], [4.3, 0.22, 2.3, '#9a5a44'],
  [5.6, 0.62, 1.2, '#a8845a'], [6.8, 0.5, 4.6, '#b9a26a'], [7.8, 0.36, 3.0, '#6f9a94'], [8.7, 0.34, 0.1, '#4a6a86'],
  [9.7, 0.44, 5.9, '#15120f'], // the one there shouldn't be
];
export function orrery(b: CityBuilder) {
  stack(b, { w: 4.4, d: 4.4, y0: -0.4, y1: 0.6, stone: 1.5 }); b.block(0, 0, 4.4, 4.4, -1, 0.6);
  b.drum(0, 0.6, 0, 1.1, 0.8, 0.5, IRON, 14).drum(0, 1.1, 0, 0.2, 0.16, 2.6, BRONZE, 10).block(0, 0, 1.8, 1.8, 0, 3, true);
  b.posed([0, 0.95, 0], [0, 0, 0], () => gear(b, 1.7, 0.16, 30, VERDIGRIS));
  ball(b, [0, 4, 0], 0.8, '#d9a441', 0.35, true);
  WORLDS.forEach(([r, size, at, hex], i) => {
    const x = Math.sin(at) * r, z = Math.cos(at) * r, y = 3.05 - i * 0.2, down = i === 4 || i === 6;
    if (down) { // its arm has given way, and it's down among the ferns
      bar(b, [0, y, 0], [x, 0.3, z], 0.06, 0.05, VERDIGRIS_DARK, 6);
      ball(b, [x * 1.08, size * 0.7, z * 1.08], size, hex, 0, true);
      b.block(x * 1.08, z * 1.08, size * 2, size * 2, -1, size * 1.6, true);
      return;
    }
    bar(b, [0, y, 0], [x, y, z], 0.06, 0.05, i % 2 ? VERDIGRIS_DARK : BRONZE, 6);
    bar(b, [x, y, z], [x, y + 0.5, z], 0.05, 0.03, BRONZE, 6);
    ball(b, [x, y + 0.5 + size * 0.8, z], size, hex, 0, true);
    if (i === 5) ring(b, [x, y + 0.5 + size * 0.8, z], size * 1.7, 0.05, BRONZE, [1.2, 0.2, 0], undefined, 4, 20);
    if (i === 8) ring(b, [x, y + 0.5 + size * 0.8, z], size * 1.15, 0.03, '#d9a441', [0.3, 0, 0], undefined, 4, 20);
  });
}

// ── The coil ──────────────────────────────────────────────────────────────────

export const COIL_TOP = 31;
export function coil(b: CityBuilder) {
  stack(b, { w: 9, d: 9, y0: -0.6, y1: 1.6, stone: 2, course: [0.7, 0.9] }); stack(b, { w: 7, d: 7, y0: 1.6, y1: 3.4, stone: 1.8 });
  b.block(0, 0, 9, 9, -2, 1.6).block(0, 0, 7, 7, 0, 3.4);
  // It leans, a little.
  b.posed([0, 3.3, 0], [0.07, 0, -0.09], () => {
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.6; for (let k = 0; k < 3; k++) b.drum(Math.cos(a) * 2.3, k * 0.4, Math.sin(a) * 2.3, 0.38, 0.38, 0.22, '#c4bfae', 10); bar(b, [Math.cos(a) * 2.3, 0, Math.sin(a) * 2.3], [Math.cos(a) * 1.5, 24, Math.sin(a) * 1.5], 0.16, 0.12, VERDIGRIS_DARK, 6); }
    b.drum(0, 0, 0, 0.9, 0.6, 24, IRON, 10);
    for (let i = 0; i < 30; i++) {
      if (i > 17 && i < 21) continue; // burst
      ring(b, [b.random(-0.04, 0.04), 1.4 + i * 0.74, 0], 2.75 - i * 0.034, 0.2, i % 5 === 3 ? VERDIGRIS : COPPER, [Math.PI / 2 + b.random(-0.015, 0.015), 0, 0], undefined, 5, 24);
    }
    // Where it burst, the winding sprung out.
    b.limb([[2.2, 14.8, 0.5], [3.7, 15.3, 1.5], [4.6, 14.2, 2.8], [4.9, 11.6, 3.4], [4.6, 9.2, 3.2]], [0.17, 0.17, 0.16, 0.15, 0.1], COPPER, 6);
    // The crown.
    b.drum(0, 24, 0, 1.4, 2.2, 0.8, BRONZE, 16);
    ring(b, [0, 25.8, 0], 3.3, 1.05, VERDIGRIS, undefined, undefined, 9, 28);
    ball(b, [0, 26.6, 0], 1.5, BRONZE, 0, true);
    b.light([0, 26.4, 0], 5, COLD);
  });
  for (let i = 0; i < 4; i++) { const a = i * 1.57 + 0.6; ball(b, [Math.cos(a) * 2.7, 4.6, Math.sin(a) * 2.7], 0.24, COLD, 0.8); }
  // Cables, thick as your waist, that ran out under the streets, and a turn of the winding thrown clear.
  for (const [x, z, bx, bz] of [[-14, 6, -7, 1], [-3, 15, 0.6, 8], [-8, -14, -5, -6]]) b.limb([[x, 0.12, z], [bx, 0.3, bz], [bx * 0.55, 0.9, bz * 0.55], [bx * 0.3, 2.2, bz * 0.3]], [0.34, 0.34, 0.34, 0.34], IRON, 7);
  b.posed([8.4, 0.5, 5.4], [1.35, 0.3, 0], () => b.add(new THREE.TorusGeometry(2.4, 0.2, 5, 18, 4.6), COPPER));
}

// ── The ship ──────────────────────────────────────────────────────────────────

// The frame of a ship that flew, `long` metres from its stern at the origin to its
// bow at +z, crushed under its own weight, most of its skin gone.
export function skyship(b: CityBuilder, long: number, most: number) {
  const N = 15, SIDES = 12;
  const girth = (t: number) => most * Math.sqrt(Math.max(0.02, Math.sin(Math.PI * (0.06 + t * 0.86)))) * (t > 0.86 ? 0.85 : 1);
  const sag = (t: number) => 0.72 + 0.12 * Math.sin(t * 9); // how far it's been flattened
  const at = (t: number, k: number): Point => {
    const a = (k + 0.5) / SIDES * Math.PI * 2, r = girth(t), y = r * sag(t) * (1 - Math.cos(a)) - 0.4;
    return [Math.sin(a) * r * 1.08 + Math.sin(t * 5) * 0.8, Math.max(-0.2, y), t * long];
  };
  const gone = (i: number, k: number) => (i > 8 && i < 11 && k > 3 && k < 9) || (i + k * 5) % 11 === 3; // its back is broken amidships
  for (let i = 0; i <= N; i++) for (let k = 0; k < SIDES; k++) {
    const t = i / N, p = at(t, k), q = at(t, k + 1);
    if (!gone(i, k)) bar(b, p, q, 0.17, 0.17, i % 3 ? VERDIGRIS_DARK : BRONZE, 5);
    if (i < N && !gone(i, k) && !gone(i + 1, k)) {
      const n = at((i + 1) / N, k);
      bar(b, p, n, 0.09, 0.09, VERDIGRIS, 4);
      // Skin, in rags.
      if ((k > 6 && k < 12 ? 0.3 : 0.16) > b.random()) {
        const m = at((i + 1) / N, k + 1), torn = b.random(0.45, 1), mix = (u: Point, v: Point): Point => [u[0] + (v[0] - u[0]) * torn, u[1] + (v[1] - u[1]) * torn, u[2] + (v[2] - u[2]) * torn];
        b.loft([[p, mix(p, q)], [n, mix(n, m)]], b.random() < 0.5 ? CLOTH : VERDIGRIS, 0.2);
      }
    }
    // You bump into the ribs near the ground.
    if (!gone(i, k) && Math.min(p[1], q[1]) < 1.9) b.block((p[0] + q[0]) / 2, p[2], Math.max(0.4, Math.abs(p[0] - q[0]) * (Math.min(p[1], q[1]) < 0.5 ? 0 : 1)), 0.4, Math.min(p[1], q[1]) - 0.5, Math.max(p[1], q[1]));
  }
  // The keel, and the car that hung below, now flat under it.
  for (let z = 6; z < long * 0.55; z += 2.4) b.posed([b.random(-0.3, 0.3) + Math.sin(z / long * 5) * 0.8, 0.3, z], [b.random(-0.08, 0.08), b.random(-0.1, 0.1), b.random(-0.15, 0.15)], () => b.box(0, 0, 0, 2.2, 0.16, 2.2, '#5d4a36', false));
  // Its engines, one still on its boom, and one thrown clear with a blade in the paving.
  for (const [x, y, z, tilt] of [[most * 1.35, 1.5, long * 0.3, 0.2], [-most * 1.6, 0.75, long * 0.5, -0.5]]) {
    b.posed([x, y, z], [0.1, tilt, tilt], () => {
      b.posed([0, 0, 0], [Math.PI / 2, 0, 0], () => b.drum(0, -1.3, 0, 0.5, 0.75, 2.6, VERDIGRIS_DARK, 12).drum(0, 1.3, 0, 0.75, 0.4, 0.5, BRONZE, 12));
      for (let i = 0; i < 4; i++) b.posed([0, 0, 1.9], [0, 0, i * Math.PI / 2 + 0.4], () => b.posed([0, 1.15, 0], [0, 0.5, 0], () => b.box(0, -1.1, 0, 0.34, i === 1 ? 1 : 2.2, 0.07, BRONZE, false)));
    });
    b.block(x, z, 1.6, 2.8, -1, y + 0.8);
  }
  bar(b, [most * 0.9, 2.2, long * 0.3], [most * 1.35, 1.5, long * 0.3], 0.12, 0.12, IRON, 6);
  // The tail's fins, at the stern.
  for (const [a, h] of [[0.2, 5.5], [1.5, 4.2], [-1.35, 3.2]]) b.posed([0, 3, 1.5], [0, 0, a], () => {
    b.loft([[[0, 1.4, -2], [0, h, -2.6]], [[0, 1.6, 2.6], [0, h * 0.8, 0.8]]], VERDIGRIS, 0.18);
    bar(b, [0, 1.4, -2], [0, h, -2.6], 0.1, 0.07, BRONZE, 5); bar(b, [0, h, -2.6], [0, h * 0.8, 0.8], 0.07, 0.07, BRONZE, 5);
  });
}

// ── The tram ──────────────────────────────────────────────────────────────────

// Off its rails and canted over, seats and all.
export function tram(b: CityBuilder) {
  b.posed([0, 0.25, 0], [0.03, 0, -0.16], () => {
    b.box(0, 0.4, 0, 2.3, 0.2, 7.4, IRON, false).box(0, 2.95, 0, 2.5, 0.16, 7.8, VERDIGRIS, false).box(0, 3.1, 0, 1.5, 0.22, 6.4, VERDIGRIS_DARK, false);
    for (const s of [-1, 1]) {
      b.box(s * 1.12, 0.6, 0, 0.08, 0.85, 7.3, VERDIGRIS, false);
      for (let z = -3.6; z <= 3.6; z += 1.2) b.box(s * 1.12, 1.4, z, 0.1, 1.56, 0.12, BRONZE, false);
      for (const z of [-2.3, 2.3]) b.posed([s * 0.85, 0.3, z], [0, 0, Math.PI / 2], () => b.drum(0, -0.07, 0, 0.42, 0.42, 0.14, IRON, 14));
      b.box(0, 0.6, s * 3.65, 2.2, 0.8, 0.08, VERDIGRIS_DARK, false);
    }
    for (let z = -2.6; z < 3; z += 1.3) b.box(-0.55, 0.6, z, 0.9, 0.42, 0.45, '#6b5238', false).box(-0.55, 1.0, z - 0.2, 0.9, 0.5, 0.07, '#6b5238', false);
    ball(b, [0, 1.15, 3.74], 0.2, GLASS);
  });
  for (let i = 0; i < 6; i++) b.creeper(b.random(-1.1, 1.3), 2.9, b.random(-3.4, 3.4), b.random(0.8, 2));
  b.block(0.1, 0, 2.6, 7.6, -1, 3.2);
}

// Two rails let into the street, from z0 to z1.
export function rails(b: CityBuilder, x: number, z0: number, z1: number) {
  for (const s of [-1, 1]) for (let z = z0; z < z1; z += 4) b.box(x + s * 0.7, -0.1, z + 2, 0.1, 0.19, 3.96, IRON, false);
}

// ── Lamps ─────────────────────────────────────────────────────────────────────

// A street lamp with nowhere for oil. Some lean, some are down, and now and then one still burns.
export function lamp(b: CityBuilder, state: 'lit' | 'dark' | 'leaning' | 'fallen') {
  const lit = state === 'lit', draw = () => {
    b.drum(0, 0, 0, 0.34, 0.2, 0.5, VERDIGRIS_DARK, 9).drum(0, 0.5, 0, 0.1, 0.07, 3.9, VERDIGRIS_DARK, 8);
    ring(b, [0, 3.2, 0], 0.13, 0.05, BRONZE, undefined, undefined, 5, 10);
    b.drum(0, 4.35, 0, 0.12, 0.26, 0.2, BRONZE, 9);
    if (state === 'fallen') return;
    ball(b, [0, 4.85, 0], 0.36, lit ? '#ffe2a6' : GLASS, lit ? 1 : 0, true);
    b.drum(0, 5.16, 0, 0.2, 0.02, 0.3, BRONZE, 8);
  };
  if (state === 'fallen') { b.posed([0, 0.2, 0], [Math.PI / 2 - 0.04, 0, 0], draw); b.block(0, 2.3, 0.5, 4.6, -1, 0.45); return; }
  b.posed([0, 0, 0], [state === 'leaning' ? 0.16 : 0, 0, state === 'leaning' ? 0.1 : 0], draw);
  if (lit) b.light([0, 4.85, 0], 2.4, '#ffd48a');
  b.block(0, 0, 0.5, 0.5, -1, 4.5, true);
}

// ── At the north gate ─────────────────────────────────────────────────────────

// An engine on a turning base, pointing towards +z: whatever it threw, it wasn't a ball.
export function engine(b: CityBuilder) {
  stack(b, { w: 3.6, d: 3.6, y0: -0.3, y1: 0.7, stone: 1.3 }); b.block(0, 0, 3.6, 3.6, -1, 0.7).block(0, 0, 2, 3, 0, 2.9);
  b.drum(0, 0.7, 0, 1.3, 1.1, 0.5, IRON, 16);
  for (const s of [-1, 1]) b.box(s * 0.72, 1.2, 0, 0.22, 1.5, 0.9, VERDIGRIS_DARK, false);
  b.posed([0, 2.35, 0], [Math.PI / 2 - 0.14, 0, 0], () => {
    b.drum(0, -1.5, 0, 0.62, 0.5, 2.2, VERDIGRIS, 14).drum(0, 0.7, 0, 0.3, 0.24, 3.1, IRON, 10);
    for (let i = 0; i < 6; i++) ring(b, [0, 0.9 + i * 0.42, 0], 0.42 - i * 0.015, 0.07, COPPER, undefined, undefined, 5, 14);
    ball(b, [0, 3.95, 0], 0.3, GLASS, 0.1);
  });
  b.posed([0, 1.9, -1.9], [0.3, 0, 0], () => b.box(0, 0, 0, 1.6, 1.3, 0.1, VERDIGRIS_DARK, false)); // a shield for whoever worked it
}

// What's left of another, blown apart: its base at the origin, and the rest flung out towards +x.
export function wreckedEngine(b: CityBuilder) {
  // The base, split, its upper course thrown off it, and the turntable tipped up on what's left.
  stack(b, { w: 3.6, d: 3.6, y0: -0.3, y1: 0.3, stone: 1.3 }); b.block(0, 0, 3.6, 3.6, -1, 0.3);
  for (const [x, y, z, turned, tip] of [[-1.2, 0.5, -1.1, 0.2, 0.05], [-1.3, 0.5, 0.3, -0.1, 0.03], [2.4, 0.2, 1.5, 0.7, 0.3], [2.1, 0.2, -2.3, 1.9, -0.25], [-0.4, 0.2, -2.7, 0.5, 0.35]]) b.posed([x, y, z], [tip, turned, tip * 0.7], () => b.add(new THREE.BoxGeometry(1.1, 0.45, 0.95), '#77746e', 0.12));
  b.block(-1.25, -0.4, 1.1, 2.4, -1, 0.72);
  b.posed([0.55, 0.62, 0.2], [0.12, 0, -0.42], () => { b.drum(0, -0.2, 0, 1.3, 1.1, 0.4, IRON, 16); torn(b, 0.2, 0.8, 7, 0.5); });
  b.block(0.5, 0.2, 1.9, 1.9, -1, 1.05, true);
  b.posed([-0.3, 0.6, 0.9], [0.2, 0.3, 0.5], () => b.box(0, 0, 0, 0.22, 1.2, 0.9, VERDIGRIS_DARK, false)); // one cheek of the mount, bent over
  b.posed([5.2, 0.1, 1.9], [0, 0.7, Math.PI / 2 - 0.06], () => b.box(0, -0.75, 0, 0.22, 1.5, 0.9, VERDIGRIS_DARK, false)); // and the other
  // The breech, burst open.
  b.set(3.6, 0, 0.1, 1.15, () => {
    b.posed([0, 0.6, 0], [Math.PI / 2, 0, 0], () => { b.drum(0, -1.1, 0, 0.62, 0.54, 1.7, VERDIGRIS, 14).drum(0, 0.6, 0, 0.42, 0.42, 0.03, DARK, 12); torn(b, 0.6, 0.5, 9, 0.7); });
    b.block(0, 0, 1.2, 2.4, -1, 1.1);
  });
  // The barrel, in two, a few turns of its winding still on it and the others gone rolling.
  for (const [x, z, facing, long, bent] of [[8.2, 1.7, 1.9, 1.9, 0.05], [13.6, -0.6, 0.5, 1.2, -0.12]]) b.set(x, 0, z, facing, () => {
    b.posed([0, 0.3, 0], [Math.PI / 2 + bent, 0, 0], () => {
      b.drum(0, -long / 2, 0, 0.29, 0.26, long, IRON, 10); torn(b, long / 2, 0.24, 5, 0.3); torn(b, -long / 2, 0.24, 4, -0.25);
      for (const y of [-0.3, 0.12]) ring(b, [0, y, 0], 0.38, 0.07, COPPER, [Math.PI / 2 + y * 0.6, 0, 0], undefined, 5, 14);
    });
    b.block(0, 0, 0.6, long, -1, 0.55);
  });
  for (const [x, y, z, tilt, turned] of [[6.4, 0.08, 2.6, 1.5, 0], [10.7, 0.1, 2.3, 1.42, 0.5], [11.4, 0.09, -1.9, 1.62, 1]]) ring(b, [x, y, z], 0.4, 0.07, COPPER, [tilt, turned, 0], undefined, 5, 14);
  b.limb([[8.6, 0.08, -0.6], [9.3, 0.12, -0.2], [9.8, 0.42, -0.7], [9.5, 0.3, -1.4], [10.3, 0.07, -1.8], [11, 0.08, -1.2]], [0.07, 0.07, 0.07, 0.07, 0.06, 0.05], COPPER, 5); // one pulled out straight
  // The shield, blown back against the gate tower.
  b.posed([-1.2, 0.62, 3.45], [-0.42, 0, 0.25], () => b.box(0, -0.65, 0, 1.6, 1.3, 0.1, VERDIGRIS_DARK, false));
  // The glass from its muzzle, and scraps of plate, thinning out the further they flew.
  b.posed([12.3, 0.03, 0.9], [-0.3, 0.4, 0.2], () => b.add(new THREE.SphereGeometry(0.3, 9, 4, 0, 5, 0, Math.PI / 2), GLASS, 0.15));
  for (let i = 0; i < 16; i++) b.posed([12.3 + b.random(-1.4, 1.4), 0.07, 0.9 + b.random(-1.3, 1.3)], [b.random(-0.3, 0.3), b.random(0, 3), 0], () => b.add(new THREE.TetrahedronGeometry(b.random(0.06, 0.16)).scale(1, 0.3, 1), GLASS, 0.2));
  for (let i = 0; i < 38; i++) {
    const far = 2.2 + 13 * b.random() ** 1.5, a = b.random(-0.42, 0.2), x = Math.cos(a) * far, z = Math.min(3.2, Math.sin(a) * far);
    b.posed([x, 0.1, z], [b.random(-0.35, 0.35), b.random(0, 6), b.random(-0.35, 0.35)], () => b.box(0, 0, 0, b.random(0.12, 0.5), 0.04, b.random(0.1, 0.34), b.pick([VERDIGRIS, VERDIGRIS_DARK, IRON, COPPER]), false));
  }
}
// Plate torn open round the end of a tube along y, at height y, bent outwards. long < 0: at its lower end.
function torn(b: CityBuilder, y: number, r: number, n: number, long: number) {
  for (let i = 0; i < n; i++) b.posed([0, y, 0], [0, i / n * Math.PI * 2, 0], () => b.posed([0, 0, r], [Math.sign(long) * b.random(0.2, 1), 0, 0], () => {
    const h = Math.abs(long) * b.random(0.4, 1), wide = r * 4 / n;
    b.add(new THREE.ConeGeometry(wide / 2 * 1.4, h, 4).scale(1, 1, 0.18).rotateX(long < 0 ? Math.PI : 0).translate(0, Math.sign(long) * h / 2, 0), i % 3 ? VERDIGRIS_DARK : IRON, 0.12);
  }));
}
