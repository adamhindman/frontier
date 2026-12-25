// The colossus in the City's forum: a robed figure that held up a globe, all one
// statue, in three pieces. Its feet are still on their plinth, one hand lies
// by them, and the rest is on its back across the forum. Everything is in units
// of K metres, as if it still stood, soles at y = 0 and facing +z, so that the
// pieces would fit together again. Every part is closed at both ends, as it's
// solid stone.

import * as THREE from 'three';
import type { CityBuilder } from './cityKit';
import { WRIST, foot, hand, legAt } from './landmarkShapes';
import { OLD_BASE, OLD_BUFF, OLD_DEEP, OLD_PALE } from './masonry';
import type { Point } from './modelBuilder';

const K = 0.24, HAND = 0.34 / K; // it stands 22 m; and how much bigger its hands are drawn than hand() has them
const APART = 5;                 // how far each foot is from the middle
const SHINS = [[-1, 9], [1, 15]] as const; // which side, and how high up that leg broke
const LOW = 7;                   // how far its middle is off the ground, lying down

interface Ring { at: Point; w: number; d: number; fold?: number } // half its width and depth, and how deep the folds of cloth are

// A rough break: how far it's out of flat at an angle, k of the way out from the middle.
const jagged = (a: number, k: number) => k * (0.55 * Math.sin(a + 1) + 0.35 * Math.sin(a * 3) + 0.2 * Math.sin(a * 5 + 2)) + (1 - k) * 0.3;

// A solid shape through rings set square to the way it runs, either end closed flat or `broken`.
function solid(b: CityBuilder, rings: Ring[], hex: string, { sides = 16, broken = [0, 0] }: { sides?: number; broken?: [number, number] } = {}) {
  const at = rings.map(r => new THREE.Vector3(...r.at)), last = rings.length - 1;
  const ring = (i: number, k: number, rough: number): Point[] => {
    const along = at[Math.min(last, i + 1)].clone().sub(at[Math.max(0, i - 1)]).normalize();
    const side = new THREE.Vector3().crossVectors(along, new THREE.Vector3(0, 0, 1)).normalize(), front = new THREE.Vector3().crossVectors(side, along);
    const { w, d, fold = 0 } = rings[i];
    return Array.from({ length: sides + 1 }, (_, n) => {
      const a = n % sides / sides * Math.PI * 2, out = k * (1 + fold * (n % 2 ? -1 : 1));
      return at[i].clone().addScaledVector(side, Math.cos(a) * w * out).addScaledVector(front, Math.sin(a) * d * out).addScaledVector(along, rough * jagged(a, k)).toArray() as Point;
    });
  };
  b.loft(rings.map((_, i) => ring(i, 1, i === 0 ? broken[0] : i === last ? broken[1] : 0)), hex, 0.07);
  for (const [i, rough] of [[0, broken[0]], [last, broken[1]]]) b.loft([1, 0.6, 0.25, 0].map(k => ring(i, k, rough)), rough ? OLD_BASE : hex, rough ? 0.16 : 0.07);
}

// Its feet, where they stood, and the stumps of its shins.
export function colossusFeet(b: CityBuilder, x: number, y: number, z: number) {
  b.set(x, y, z, 0, () => {
    for (const [s, shin] of SHINS) b.posed([s * APART, 0, 0], [0, 0, 0], () => {
      foot(b, s, shin - 1.5, false);
      solid(b, [shin - 3, shin - 1.5, shin].map((h): Ring => { const [r, back] = legAt(h); return { at: [0, h, back], w: r * 1.03, d: r * 1.03 }; }), OLD_PALE, { broken: [0, 1] });
    });
  }, K);
}

// The hand that held the globe, palm up on the ground.
export function colossusHand(b: CityBuilder, x: number, z: number, facing: number) {
  b.set(x, 0, z, facing, () => {
    b.posed([0, 1, 0], [-Math.PI / 2 + 0.03, 0, 0], () => {
      hand(b, { wrist: true });
      solid(b, [{ at: [0, WRIST - 0.5, 0], w: 1.6, d: 1.1 }, { at: [0, WRIST + 0.4, 0], w: 1.56, d: 1.06 }], OLD_PALE, { broken: [0.5, 0] });
    });
    b.block(0, -6.5, 4.4, 10, -3, 2.4);
  }, K * HAND);
}

const SHOULDER = 73, ELBOWS: Record<-1 | 1, Point> = { [-1]: [-26, 64, -3.8], 1: [17.5, 57, -2.5] };
const STUMP: Point = [-33, 71, -4.4], RESTING: Point = [10.5, 52, 8.2]; // where one arm is broken off, and the other's wrist

// All the rest of it, on its back, broken ankles at (x, z) and its head in the direction `way` turns -z.
export function colossusBody(b: CityBuilder, x: number, z: number, way: number) {
  b.set(x, 0, z, way, () => {
    const START = SHINS[0][1];
    b.posed([0, LOW, START], [-Math.PI / 2, 0, 0], () => body(b));
    // Collision, along it from its ankles.
    const lying = (from: number, to: number, w: number, high: number, off = 0) => b.block(off, START - (from + to) / 2, w, to - from + 0.2, -4, high);
    lying(START - 0.6, 26, 16.5, 7);
    lying(26, 50, 23, 14.5); lying(50, 66, 22, 14.5); lying(66, 78, 31, 13.5);
    lying(78, 92, 10, 10);
    const arm = (p: Point, q: Point, w: number, high: number) => {
      b.block((p[0] + q[0]) / 2, START - (p[1] + q[1]) / 2, w, Math.hypot(q[0] - p[0], q[1] - p[1]) + 1, -4, high);
      Object.assign(b.solid[b.solid.length - 1], { rot: Math.atan2(q[0] - p[0], -(q[1] - p[1])) });
    };
    arm([-13, SHOULDER, 0], ELBOWS[-1], 7, 7.5); arm(ELBOWS[-1], STUMP, 6, 6);
    arm([13, SHOULDER, 0], ELBOWS[1], 7.5, 9); arm(ELBOWS[1], RESTING, 6, 13);
  }, K);
}

function body(b: CityBuilder) {
  // Its legs, from where they broke up into the robe.
  for (const [s, shin] of SHINS) {
    const at = (h: number): Ring => { const [r, back] = legAt(Math.min(h, 24)); return { at: [s * APART, h, back], w: r * 1.03, d: r * 1.03 }; };
    solid(b, [...[shin, shin + 1.5, 12, 16, 20, 24].filter((h, i) => i < 2 || h > shin + 2).map(at), { at: [s * APART, 32, -2.5], w: 4, d: 4 }], OLD_PALE, { broken: [1, 0] });
  }
  // The robe, in folds that deepen towards its hem, and the chest and shoulders.
  const robe = ([y, w, d, fold]: number[]): Ring => ({ at: [0, y, 0], w, d, fold });
  solid(b, [[26, 12, 8.6, 0.06], [27, 12.1, 8.6, 0.06], [35, 11.4, 8.3, 0.05], [43, 10.8, 7.9, 0.035], [49, 10.2, 7.4, 0.025], [54, 9.2, 6.7, 0.012], [60, 10.2, 7.1, 0.01], [67, 12, 7.6, 0.006], [72, 13, 7.2, 0], [75.5, 12, 6, 0], [78, 7.5, 4.8, 0], [80, 3.8, 3.9, 0]].map(robe), OLD_PALE, { sides: 44 });
  solid(b, [[52.4, 9.9, 7.4], [52.6, 10.2, 7.7], [55.2, 10.1, 7.6], [55.4, 9.8, 7.3]].map(robe), OLD_BUFF, { sides: 24 }); // a belt
  b.rock(0, 53.9, 7.6, 1.9, 1.9, 0.8, OLD_BUFF, 0.02, 2);
  // A fold of the robe over one shoulder and across to the hip.
  solid(b, ([[-10.5, 76, 1.5], [-7.5, 72, 6], [-1, 65, 7.4], [5, 59, 6.8], [9.5, 54.5, 3]] as Point[]).map(at => ({ at, w: 2.3, d: 1.1 })), OLD_BUFF, { sides: 10 });
  // Arms: sleeves to above the elbow, then bare.
  for (const s of [-1, 1] as const) {
    const from: Point = [s * 12.5, SHOULDER, -0.6], elbow = ELBOWS[s], to = s < 0 ? STUMP : RESTING;
    const between = (p: Point, q: Point, t: number): Point => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t];
    b.rock(...from, 4.5, 4.4, 4.7, OLD_PALE, 0.015, 2);
    solid(b, [[0, 4.2, 0], [0.35, 4.1, 0.02], [0.72, 4.3, 0.06]].map(([t, r, fold]) => ({ at: between(from, elbow, t), w: r, d: r, fold })), OLD_PALE, { sides: 24 });
    solid(b, [[0.5, 3.2], [0.8, 3], [1, 2.9]].map(([t, r]) => ({ at: between(from, elbow, t), w: r, d: r })), OLD_PALE);
    b.rock(...elbow, 3.05, 3.05, 3.05, OLD_PALE, 0.02, 2);
    solid(b, [[0, 2.9], [0.3, 3], [0.7, 2.6], [1, 2.25]].map(([t, r]) => ({ at: between(elbow, to, t), w: r, d: r })), OLD_PALE, { broken: s < 0 ? [0, 0.9] : [0, 0] });
  }
  // The hand it still has, laid on its belly.
  b.rock(...RESTING, 2.4, 2.4, 2.2, OLD_PALE, 0.02, 2);
  const { x, y, z } = new THREE.Euler().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0.28, -0.96, 0), new THREE.Vector3(-0.96, -0.28, 0), new THREE.Vector3(0, 0, -1)));
  b.posed([RESTING[0] + 0.96 * WRIST * HAND, RESTING[1] + 0.28 * WRIST * HAND, RESTING[2] + 0.3], [x, y, z], () => b.set(0, 0, 0, 0, () => { hand(b, { s: -1, whole: true, wrist: true }); }, HAND));
  // Its neck and head, the hair bound with a band, the face plain.
  solid(b, [[76, 3.9], [80, 3.4], [84, 3.4]].map(([y, r]) => ({ at: [0, y, -0.6] as Point, w: r, d: r })), OLD_PALE);
  const head = new THREE.IcosahedronGeometry(1, 3).scale(4.5, 6, 5), p = head.getAttribute('position');
  const flat = 3.1;
  for (let i = 0; i < p.count; i++) if (p.getZ(i) > flat) p.setZ(i, flat);
  head.computeVertexNormals();
  b.add(head.translate(0, 85.6, -1.2), OLD_PALE, 0.07);
  b.rock(0, 87, -2, 4.95, 5.2, 4.7, OLD_BUFF, 0.035, 2);
  for (const s of [-1, 1]) b.rock(s * 4.6, 85, -0.6, 0.6, 1.4, 0.9, OLD_PALE, 0.05);
  b.add(new THREE.TorusGeometry(4.75, 0.45, 6, 28).rotateX(Math.PI / 2 - 0.15).translate(0, 88.4, -1.7), OLD_PALE, 0.05);
  b.rock(0, 84.9, flat - 1.3, 3.2, 4.4, 0.55, OLD_DEEP, 0.09, 2);
}
