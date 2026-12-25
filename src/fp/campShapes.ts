// What stands about the Royal Survey Expedition's camp, and the ships that
// brought it. Metres. The commodore's tent is in commodoresTent.ts.

import * as THREE from 'three';
import { CREAM, CRIMSON, GOLD, NAVY, between, flag } from './meridianShapes';
import { Builder, type Model, type Point } from './modelBuilder';

const CANVAS = '#ddd2b6', WOOD = '#7d5a39', DARK = '#4a3222', ROPE = '#cbbd98', IRON = '#3d3d3f', BLACK = '#26211f';

// A soldiers' tent, its ridge along z, one flap turned back at the front (+z).
export function ridgeTent(b: Builder, x: number, z: number, facing: number, hex = CANVAS) {
  const w = 1.25, d = 1.7, h = 1.95;
  b.posed([x, 0, z], [0, facing, 0], () => {
    for (const s of [1, -1]) {
      const rows = [0, 0.5, 1].map((t): Point[] => Array.from({ length: 9 }, (_, i): Point => { const k = i / 8; return [s * (w * (1 - t) - Math.sin(t * Math.PI) * 0.09), h * t - Math.sin(k * Math.PI) * 0.07 * t, (k * 2 - 1) * d]; }));
      b.loft(rows, between(hex, '#8d8064', s > 0 ? 0 : 0.1), 0.06);
      b.loft([[[0, h, -d], [0, h, -d]], [[s * w, 0, -d], [0, 0, -d]]], hex, 0.05);
      if (s > 0) b.loft([[[0, h, d], [0, h, d]], [[w, 0, d], [0.1, 0, d]]], hex, 0.05);
      else b.loft([[[0, h, d], [0, h, d]], [[-w, 0, d], [-w * 0.75, 0, d + 0.4]]], hex, 0.05);
      for (const oz of [-d, d]) b.limb([[s * 0.4, h * 0.66, oz], [s * 2, 0, oz * 1.1]], [0.01, 0.01], ROPE, 4).limb([[s * 2, 0.12, oz * 1.1], [s * 1.97, -0.1, oz * 1.1]], [0.025, 0.015], WOOD, 4);
    }
    for (const oz of [-d, d]) b.limb([[0, 0, oz], [0, h + 0.15, oz]], [0.03, 0.025], WOOD, 6);
    b.box(-0.45, 0.02, -0.2, 0.62, 0.09, 1.8, '#7a7f86', false).box(0.45, 0.02, -0.2, 0.62, 0.09, 1.8, '#6f5f4a', false);
  });
  b.solid.push({ x, z, w: w * 1.7, d: d * 2, y0: -1, y1: 1.8, rot: facing });
}

// A round tent with one pole, for officers and stores. Its door to +z.
export function bellTent(b: Builder, x: number, z: number, facing: number, trim = NAVY) {
  const r = 2.3, sides = 16, ring = (rad: number, y: number, gap: number): Point[] => Array.from({ length: sides + 1 }, (_, i) => { const a = Math.PI / 2 + gap + i / sides * (Math.PI * 2 - gap * 2); return [Math.cos(a) * rad, y, Math.sin(a) * rad]; });
  b.posed([x, 0, z], [0, facing, 0], () => {
    b.loft([ring(r, 0, 0.24), ring(r, 0.75, 0.18), ring(r * 0.52, 1.85, 0.08), ring(0.07, 3.1, 0)], CANVAS, 0.07);
    b.loft([ring(r + 0.02, 0.6, 0.18), ring(r + 0.03, 0.8, 0.18)], trim, 0.05);
    b.limb([[0, 0, 0], [0, 3.35, 0]], [0.045, 0.035], WOOD, 7).rock(0, 3.42, 0, 0.08, 0.08, 0.08, GOLD, 0, 1);
    for (let i = 0; i < 8; i++) { const a = (i + 0.5) / 8 * Math.PI * 2; b.limb([[Math.cos(a) * r, 0.75, Math.sin(a) * r], [Math.cos(a) * 3.3, 0, Math.sin(a) * 3.3]], [0.01, 0.01], ROPE, 4); }
  });
  b.solid.push({ x, z, w: r * 2, d: r * 2, y0: -1, y1: 2.4, round: true });
}

export function crate(b: Builder, x: number, z: number, y: number, s: number, turned: number, hex = WOOD) {
  b.posed([x, y, z], [0, turned, 0], () => {
    b.box(0, 0, 0, s, s * 0.8, s, hex, false);
    for (const o of [1, -1]) for (const h of [0, 0.68]) b.box(0, s * h, o * s * 0.505, s * 1.03, s * 0.13, 0.03, DARK, false).box(o * s * 0.505, s * h, 0, 0.03, s * 0.13, s * 1.03, DARK, false);
  });
  b.solid.push({ x, z, w: s, d: s, y0: y - 0.2, y1: y + s * 0.8, rot: turned });
}

export function barrel(b: Builder, x: number, z: number, y = 0) {
  b.limb([[x, y, z], [x, y + 0.22, z], [x, y + 0.45, z], [x, y + 0.68, z], [x, y + 0.9, z]], [0.26, 0.315, 0.33, 0.315, 0.26], WOOD, 12, 0, { cap: 0 });
  for (const [h, r] of [[0.1, 0.295], [0.3, 0.332], [0.6, 0.332], [0.8, 0.295]]) b.limb([[x, y + h - 0.025, z], [x, y + h + 0.025, z]], [r, r], IRON, 12, 0, { cap: 0 });
  b.solid.push({ x, z, w: 0.66, d: 0.66, y0: y - 0.2, y1: y + 0.9, round: true });
}

// A supply wagon, covered, its shafts to +z.
export function wagon(b: Builder, x: number, z: number, facing: number) {
  b.posed([x, 0, z], [0, facing, 0], () => {
    b.box(0, 0.85, 0, 1.5, 0.1, 3.2, WOOD, false);
    for (const s of [1, -1]) {
      b.box(s * 0.75, 0.95, 0, 0.06, 0.5, 3.2, NAVY, false).box(s * 0.79, 1.18, 0, 0.02, 0.05, 3.2, GOLD, false).box(0, 0.95, s * 1.58, 1.5, 0.5, 0.06, NAVY, false);
      for (const [oz, r] of [[-1.05, 0.72], [1.1, 0.58]]) {
        b.add(new THREE.TorusGeometry(r, 0.05, 5, 20).rotateY(Math.PI / 2).translate(s * 0.93, r + 0.04, oz), DARK, 0.06);
        for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; b.limb([[s * 0.93, r + 0.04, oz], [s * 0.93, r + 0.04 + Math.cos(a) * r, oz + Math.sin(a) * r]], [0.028, 0.022], WOOD, 4); }
        b.posed([s * 0.98, r + 0.04, oz], [0, 0, Math.PI / 2], () => b.drum(0, -0.1, 0, 0.09, 0.09, 0.2, DARK, 8));
      }
      b.limb([[s * 0.4, 0.8, 1.6], [s * 0.45, 0.35, 3.9]], [0.045, 0.035], WOOD, 6);
    }
    b.loft([-1.65, -0.8, 0, 0.8, 1.65].map(oz => Array.from({ length: 13 }, (_, i): Point => { const a = i / 12 * Math.PI; return [Math.cos(a) * 0.82, 1.42 + Math.sin(a) * (1.0 - (Math.abs(oz) === 0.8 ? 0.06 : 0)), oz]; })), CANVAS, 0.06);
  });
  b.solid.push({ x, z, w: 2, d: 3.4, y0: -1, y1: 2.3, rot: facing });
}

// A ship's boat, about 6 m long, its bow to +z.
export function longboat(b: Builder, x: number, y: number, z: number, facing: number, hex = CREAM) {
  b.posed([x, y, z], [0, facing, 0.06], () => {
    const at = [-3, -2.2, -1, 0.4, 1.7, 2.7, 3.2], half = [0.55, 0.78, 0.92, 0.9, 0.7, 0.32, 0.02];
    const section = (k: number, inset: number): Point[] => Array.from({ length: 9 }, (_, i) => { const a = i / 8 * Math.PI, sheer = 0.72 + at[k] ** 2 * 0.03; return [Math.cos(a) * (half[k] - inset), sheer * (1 - Math.sin(a) ** 0.7) + inset, at[k]]; });
    b.loft(at.map((_, k) => section(k, 0)), hex, 0.05).loft(at.slice(0, 6).map((_, k) => section(k, 0.04)), WOOD, 0.08);
    for (const s of [1, -1]) b.limb(at.map((oz, k): Point => [s * half[k], 0.73 + oz * oz * 0.03, oz]), at.map(() => 0.035), NAVY, 5);
    b.loft([section(0, 0), section(0, 0).map(([, , oz]): Point => [0, 0.5, oz])], hex, 0.05);
    for (const oz of [-1.8, -0.5, 0.9]) b.box(0, 0.48, oz, 1.55, 0.05, 0.26, WOOD, false);
    for (const s of [1, -1]) b.limb([[s * 0.35, 0.56, -2.4], [s * 0.3, 0.62, 1.6]], [0.03, 0.022], '#b89a66', 5);
  });
  const [ox, oz] = [Math.sin(facing), Math.cos(facing)];
  for (const k of [-1.6, 0, 1.6]) b.solid.push({ x: x + ox * k, z: z + oz * k, w: 1.6, d: 1.6, y0: y - 1, y1: y + 0.75, rot: facing });
}

export function flagpole(b: Builder, x: number, z: number, tall: number) {
  b.drum(x, 0, z, 0.7, 0.55, 0.35, '#8b8a84', 10).limb([[x, 0, z], [x, tall, z]], [0.1, 0.055], '#e9e2cf', 8).rock(x, tall + 0.12, z, 0.14, 0.14, 0.14, GOLD, 0, 1);
  b.posed([x, tall - 2.4, z], [0, 0.35, 0], () => flag(b, 3.4, 2.2));
  b.solid.push({ x, z, w: 0.6, d: 0.6, y0: -1, y1: 3 });
}

// A cook fire, with a pot over it and logs round it to sit on.
export function cookFire(b: Builder, x: number, z: number) {
  for (let i = 0; i < 11; i++) { const a = i / 11 * Math.PI * 2; b.rock(x + Math.cos(a) * 0.75, 0.06, z + Math.sin(a) * 0.75, 0.17, 0.13, 0.15, '#77746c', 0.25); }
  for (let i = 0; i < 5; i++) { const a = i * 1.26; b.limb([[x + Math.cos(a) * 0.5, 0.05, z + Math.sin(a) * 0.5], [x - Math.cos(a) * 0.1, 0.3, z - Math.sin(a) * 0.1]], [0.06, 0.05], '#33261d', 6); }
  for (let i = 0; i < 5; i++) { const a = i * 1.26 + 0.5; b.limb([[x + Math.cos(a) * 0.15, 0.1, z + Math.sin(a) * 0.15], [x + Math.cos(a) * 0.12, 0.35, z + Math.sin(a) * 0.12], [x, 0.62, z]], [0.12, 0.09, 0.01], i % 2 ? '#ff9a3c' : '#ffcc55', 5, 0.2, { glow: 1 }); }
  for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2 + 0.3; b.limb([[x + Math.cos(a) * 0.95, 0, z + Math.sin(a) * 0.95], [x - Math.cos(a) * 0.05, 1.75, z - Math.sin(a) * 0.05]], [0.03, 0.025], WOOD, 6); }
  b.limb([[x, 1.65, z], [x, 1.1, z]], [0.01, 0.01], IRON, 4).limb([[x, 0.72, z], [x, 0.78, z], [x, 0.95, z], [x, 1.1, z]], [0.14, 0.24, 0.27, 0.23], IRON, 12, 0, { cap: 0 });
  b.light([x, 0.45, z], 1.6, '#ff9a4a');
  b.solid.push({ x, z, w: 1.3, d: 1.3, y0: -1, y1: 1.2, round: true });
}

// A sawn log lying along x, the cut wood showing at each end, inside the bark's edge, with a ring in it.
function log(b: Builder, at: Point, facing: number, r0: number, r1: number, long: number, hex: string) {
  b.posed(at, [0, facing, Math.PI / 2], () => {
    b.drum(0, -long / 2, 0, r0, r1, long, hex, 11);
    for (const s of [-1, 1]) {
      const r = s < 0 ? r0 : r1, end = (g: THREE.BufferGeometry, out: number) => g.rotateX(-s * Math.PI / 2).translate(0, s * (long / 2 + out), 0);
      b.add(end(new THREE.CircleGeometry(r * 0.87, 11), 0.003), '#c29a68', 0.05);
      b.add(end(new THREE.RingGeometry(r * 0.42, r * 0.5, 11), 0.006), '#a67f50', 0.05);
    }
  });
}

export function logSeat(b: Builder, x: number, z: number, facing: number, long = 1.7) {
  log(b, [x, 0.2, z], facing, 0.22, 0.2, long, '#6b523a');
}

// A surveyor's instrument, on three legs.
export function theodolite(b: Builder, x: number, z: number, facing: number) {
  b.posed([x, 0, z], [0, facing, 0], () => {
    for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2 + Math.PI / 2; b.limb([[Math.cos(a) * 0.5, 0, Math.sin(a) * 0.5], [0, 1.25, 0]], [0.022, 0.028], WOOD, 6); }
    b.drum(0, 1.22, 0, 0.12, 0.12, 0.04, GOLD, 14).drum(0, 1.26, 0, 0.04, 0.04, 0.12, GOLD, 8);
    b.posed([0, 1.45, 0], [Math.PI / 2 - 0.05, 0, 0], () => b.limb([[0, -0.2, 0], [0, 0.22, 0]], [0.028, 0.038], GOLD, 10));
    b.add(new THREE.TorusGeometry(0.1, 0.01, 5, 18).rotateY(Math.PI / 2).translate(0.05, 1.45, 0), '#e0bd62', 0.05);
  });
  b.solid.push({ x, z, w: 0.7, d: 0.7, y0: -1, y1: 1.4, round: true });
}

// Stakes in a line, with a cord between them: something is going to be built here.
export function stakes(b: Builder, points: [number, number][]) {
  points.forEach(([x, z], i) => {
    b.limb([[x, -0.2, z], [x, 0.85, z]], [0.028, 0.024], '#e4d3a6', 5).box(x + 0.09, 0.7, z, 0.16, 0.11, 0.008, CRIMSON, false);
    const next = points[i + 1];
    if (next) b.limb([[x, 0.6, z], [(x + next[0]) / 2, 0.52, (z + next[1]) / 2], [next[0], 0.6, next[1]]], [0.007, 0.007, 0.007], CREAM, 4);
  });
}

export function sawhorse(b: Builder, x: number, z: number, facing: number) {
  b.posed([x, 0, z], [0, facing, 0], () => {
    for (const s of [1, -1]) for (const o of [1, -1]) b.limb([[s * 0.6, 0, o * 0.35], [s * 0.6, 0.85, -o * 0.1]], [0.04, 0.04], WOOD, 5);
    log(b, [0, 0.86, 0], 0, 0.14, 0.12, 2.6, '#a5825a');
  });
  for (let i = 0; i < 5; i++) log(b, [x - 1.7, 0.1 + (i > 2 ? 0.2 : 0), z + (i > 2 ? i - 3.5 : i - 1) * 0.24], 0.05 * i, 0.12, 0.11, 2.4, '#6b523a');
  b.solid.push({ x, z, w: 2.6, d: 0.7, y0: -1, y1: 1.1, rot: facing });
}

// Muskets stacked by their muzzles.
export function stackOfArms(b: Builder, x: number, z: number, draw: (b: Builder) => void) {
  for (let i = 0; i < 4; i++) b.posed([x, 0, z], [0, i * Math.PI / 2, 0], () => b.posed([0, 0.8, 0.22], [-0.27, 0, 0], () => draw(b)));
}

/** A three-masted ship at anchor, her sails furled: 34 m along x, her bow to +x, the water at y = 0. */
export function buildShip(name: number): Model {
  const b = new Builder(`ship${name}`), band = [CREAM, '#c98f3a', '#a9463a'][name % 3];
  const at = [-17, -14, -8, 0, 8, 13, 16, 17.6], half = [2.7, 3.5, 4.1, 4.3, 4.0, 2.9, 1.3, 0.1];
  const deck = (x: number) => 3.6 + (x / 17) ** 2 * 1.5;
  const side = (share: number, out = 0) => at.map((x, k): [Point, Point] => { const w = half[k] * (share < 0.35 ? 0.72 + share * 0.8 : 1) + (half[k] > 0.2 ? out : 0), y = -2.6 + (deck(x) + 2.6) * share; return [[x, y, w], [x, y, -w]]; });
  const strake = (a: number, c: number, hex: string, out = 0) => {
    const lo = side(a, out), hi = side(c, out);
    for (const s of [0, 1]) b.loft([lo.map(p => p[s]), hi.map(p => p[s])], hex, 0.05);
    b.loft([[lo[0][0], lo[0][1]], [hi[0][0], hi[0][1]]], hex, 0.05);
  };
  strake(0, 0.35, '#5c3d2c'); strake(0.35, 0.62, BLACK); strake(0.62, 0.8, band); strake(0.8, 1, BLACK); strake(0.985, 1.02, GOLD, 0.05);
  const planks = side(0.86);
  b.loft([planks.map(p => p[0]), planks.map(p => p[1])], '#b0925f', 0.08);
  for (let i = 0; i < 9; i++) { const x = -12 + i * 2.7, w = x > 7 ? 4.08 - (x - 8) * 0.22 : x < -8 ? 3.55 + (x + 14) * 0.09 : 4.12 + (x < 0 ? (x + 8) * 0.02 : 0.18 - x * 0.035); for (const s of [1, -1]) b.box(x, 1.75 + (x / 17) ** 2 * 0.9, s * (w + 0.02), 0.75, 0.7, 0.14, BLACK, false); }
  // The after cabin, its windows lit.
  b.box(-14, 4.2, 0, 5.4, 1.7, 5.4, BLACK, false).box(-14, 5.9, 0, 5.8, 0.16, 5.8, GOLD, false);
  for (let i = 0; i < 5; i++) b.add(new THREE.BoxGeometry(0.1, 0.9, 0.7).translate(-17.03, 3.6, -1.9 + i * 0.95), '#e8c77a', 0.05, 0.35).box(-17.02, 3.05, -1.9 + i * 0.95, 0.12, 0.08, 0.85, GOLD, false);
  // Bowsprit.
  b.limb([[13, 4.4, 0], [24, 8.2, 0]], [0.3, 0.12], WOOD, 7);
  const masts: [number, number][] = [[-10, 22], [0, 28], [9.5, 25]];
  for (const [x, tall] of masts) {
    b.limb([[x, 2, 0], [x, tall * 0.55, 0], [x, tall, 0]], [0.36, 0.26, 0.08], '#a5804f', 8);
    b.drum(x, tall * 0.5, 0, 0.75, 0.95, 0.22, DARK, 10);
    for (const [share, long] of [[0.42, 7.6], [0.64, 6], [0.83, 4.2]]) {
      const y = tall * share;
      b.limb([[x + 0.3, y, -long], [x + 0.3, y, 0], [x + 0.3, y, long]], [0.07, 0.15, 0.07], WOOD, 6);
      // The sail, rolled up along its yard and tied.
      b.limb(Array.from({ length: 9 }, (_, i): Point => [x + 0.32, y + 0.18, (i / 4 - 1) * long * 0.9]), Array.from({ length: 9 }, (_, i) => i % 2 ? 0.3 : 0.2), CANVAS, 7);
    }
    for (const s of [1, -1]) {
      for (const o of [-1.6, -0.5, 0.6]) b.limb([[x + o, deck(x) - 0.1, s * 4], [x, tall * 0.52, s * 0.3]], [0.035, 0.03], BLACK, 3);
      for (let k = 1; k < 8; k++) { const t = k / 9; b.limb([[x - 1.6 * (1 - t), deck(x) + (tall * 0.52 - deck(x)) * t, s * (4 - 3.7 * t)], [x + 0.6 * (1 - t), deck(x) + (tall * 0.52 - deck(x)) * t, s * (4 - 3.7 * t)]], [0.018, 0.018], BLACK, 3); } // ratlines
    }
  }
  const stay = (a: Point, c: Point) => b.limb([a, c], [0.03, 0.03], BLACK, 3);
  stay([24, 8.2, 0], [9.5, 24, 0]); stay([18, 6.2, 0], [9.5, 14, 0]); stay([9.5, 12, 0], [0, 26, 0]); stay([0, 14, 0], [-10, 21, 0]); stay([-16.5, 6, 0], [-10, 20, 0]);
  b.limb([[16.6, 3.4, 1], [20.5, -1.5, 1.6]], [0.06, 0.06], IRON, 4); // her cable
  b.posed([0.1, 26.2, 0], [0, 2.4, 0], () => b.loft([[[0, 1.6, 0], [0, 0.9, 0]], [[2.2, 1.35, 0.3], [2.2, 1.0, 0.3]], [[4.6, 1.1, -0.2], [4.6, 1.05, -0.2]]], CRIMSON, 0.05));
  b.limb([[-17, 5, 0], [-19.4, 9.4, 0]], [0.1, 0.06], '#e9e2cf', 6);
  b.posed([-19.2, 6.4, 0], [0, 2.9, 0], () => flag(b, 4.2, 2.7));
  return b.build();
}
