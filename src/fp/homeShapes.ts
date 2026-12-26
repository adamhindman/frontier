// The chief's house in a village of each nation in peoples.ts; everyone else
// lives in those in humbleHomes.ts. Metres, base at the origin, door facing
// +z; the Lethmari's stands in water, with its origin at the surface.

import * as THREE from 'three';
import { OLD_BASE, OLD_BUFF, OLD_PALE, OLD_STONES, fallenStones, masonry } from './masonry';
import { Builder, type Model, type Point } from './modelBuilder';
import type { NationId } from './peoples';

export interface Home {
  model: Model;
  chimneys: Point[];            // where smoke comes out
  size: { width: number; height: number };
  water?: boolean;
  deck?: { z: number; w: number; d: number; y: number }; // what it stands on over the water: its middle, size and height
  stand: { at: Point; facing: number }[]; // places for a man and a woman
  seat: { at: Point; facing: number };    // the ground in front of a seat, for someone sitting
  way: Point[];                 // the way in: from the ground outside to just inside the door
}

const SHADOW = '#1b1814';
export const LIT = '#ffb55e';

// A pitched roof with its ridge along z, laid in rows from eave to ridge, every
// piece a slightly different shade. sag hollows the slope, for a swept eave.
interface Roof { w: number; d: number; y: number; rise: number; over: number; rows: number; pieces: number; hexes: string[]; sag?: number; z?: number; thick?: number }
export function roof(b: Builder, { w, d, y, rise, over, rows, pieces, hexes, sag = 1, z = 0, thick = 0.09 }: Roof) {
  const half = w / 2 + over, at = (t: number): [number, number] => [half * (1 - t), y + rise * t ** sag];
  for (const s of [-1, 1]) for (let i = 0; i < rows; i++) {
    const [x0, y0] = at(Math.max(0, (i - 0.25) / rows)), [x1, y1] = at((i + 1) / rows);
    const long = Math.hypot(x1 - x0, y1 - y0), tilt = Math.atan2(y1 - y0, x0 - x1), piece = (d + over * 1.2) / pieces;
    for (let k = 0; k < pieces; k++) {
      const hex = hexes[Math.floor(b.random(0, hexes.length))];
      b.add(new THREE.BoxGeometry(long, thick, piece * 0.985).translate(0, thick / 2 + b.random(0, thick * 0.3), 0).rotateZ(-s * tilt)
        .translate(s * (x0 + x1) / 2, (y0 + y1) / 2, z - (d + over * 1.2) / 2 + piece * (k + 0.5)), hex, 0.07);
    }
  }
  return at;
}

// A gable end under such a roof, its face at z.
export function gable(b: Builder, w: number, y: number, rise: number, z: number, thick: number, hex: string, sag = 1) {
  const edge = Array.from({ length: 9 }, (_, i) => { const t = i / 8; return new THREE.Vector2(w / 2 * (1 - t), y + rise * t ** sag); });
  const shape = new THREE.Shape([...edge, ...edge.slice(0, -1).reverse().map(p => new THREE.Vector2(-p.x, p.y))]);
  b.add(new THREE.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: false }).translate(0, 0, z - thick / 2), hex, 0.08);
}

// A timber between two points.
export const beam = (b: Builder, a: Point, c: Point, thick: number, hex: string, sides = 5) => {
  const from = new THREE.Vector3(...a), to = new THREE.Vector3(...c), along = to.clone().sub(from);
  const g = new THREE.CylinderGeometry(thick, thick, along.length(), sides);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), along.normalize())).translate(...from.add(to).multiplyScalar(0.5).toArray());
  b.add(g, hex, 0.1);
};

// A lit window in a wall facing +z (or turned), with a frame.
function pane(b: Builder, x: number, y: number, z: number, w: number, h: number, frame: string, turn = 0) {
  b.posed([x, y, z], [0, turn, 0], () => {
    b.box(0, -0.1, 0, w + 0.24, h + 0.2, 0.1, frame, false);
    b.add(new THREE.BoxGeometry(w, h, 0.06).translate(0, h / 2, 0.04), LIT, 0.05, 0.9);
    b.box(0, 0, 0.07, 0.05, h, 0.04, frame, false).box(0, h / 2, 0.07, w, 0.05, 0.04, frame, false);
  });
}

// An arched doorway: the frame, then the door in it.
function doorway(b: Builder, x: number, y: number, z: number, w: number, h: number, frame: string, door: string) {
  const arch = (w: number, h: number, depth: number) => {
    const s = new THREE.Shape();
    s.moveTo(-w / 2, 0); s.lineTo(-w / 2, h - w / 2); s.absarc(0, h - w / 2, w / 2, Math.PI, 0, true); s.lineTo(w / 2, 0);
    return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 8 }).translate(x, y, z);
  };
  b.add(arch(w + 0.4, h + 0.2, 0.12), frame, 0.08).add(arch(w, h, 0.16), door, 0.1);
  for (let i = -1; i <= 1; i++) b.box(x + i * w / 4, y, z + 0.16, 0.03, h - w / 2, 0.02, SHADOW, false);
}

export const jar = (b: Builder, x: number, y: number, z: number, s: number, hex: string) =>
  b.limb([[x, y, z], [x, y + 0.3 * s, z], [x, y + 0.62 * s, z], [x, y + 0.8 * s, z], [x, y + 0.9 * s, z]], [0.1 * s, 0.24 * s, 0.22 * s, 0.09 * s, 0.13 * s], hex, 10);

// A lamp in an old glass net-float, knotted into cord.
export function floatLamp(b: Builder, x: number, y: number, z: number, r: number) {
  b.blob(x, y, z, r, r, '#ffcf7a', 0.75).drum(x, y + r * 0.85, z, r * 0.45, r * 0.3, r * 0.4, '#2f8a8c', 7);
  for (const turned of [0, 1, 2]) b.add(new THREE.TorusGeometry(r * 1.03, 0.009, 3, 12).rotateY(turned * Math.PI / 3).translate(x, y, z), '#8a7a55', 0.05);
  b.add(new THREE.TorusGeometry(r * 1.03, 0.009, 3, 12).rotateX(Math.PI / 2).translate(x, y, z), '#8a7a55', 0.05);
}

// A dugout: one log, hollowed with fire and adze, round-bottomed, its ends left
// solid and the bow carved up into a beak. Painted outside, with a band of `trim`
// under the rim. Its middle at (x, z), its bow towards +z. y = 0 is the waterline.
export const CANOE_FLOOR = 0, CANOE_SEAT = 0.28;
export function canoe(b: Builder, x: number, z: number, long: number, hex: string, trim: string) {
  const WOOD = '#8a6f4e', INSIDE = '#9a8260', wide = 0.1 * long + 0.32;
  const e = (t: number) => Math.abs(2 * t - 1), half = (t: number) => wide / 2 * Math.sqrt(Math.max(0.03, 1 - e(t) ** 3));
  const top = (t: number) => 0.3 + 0.1 * e(t) ** 4, low = (t: number) => -0.25 + 0.32 * e(t) ** 4;
  const along = (t: number) => z - long / 2 + t * long, N = 16;
  const ring = (t: number, inset = 0, k0 = -1, k1 = 1): Point[] => Array.from({ length: 9 }, (_, i) => {
    const a = (k0 + (k1 - k0) * i / 8) * Math.PI / 2;
    return [x + Math.sin(a) * half(t) * (1 - inset), top(t) - (top(t) - low(t) - inset * 0.25) * Math.cos(a), along(t)];
  });
  const every = (f: (t: number) => Point[], t0 = 0, t1 = 1) => Array.from({ length: N + 1 }, (_, i) => f(t0 + (t1 - t0) * i / N));
  b.loft(every(t => ring(t)), hex, 0.06);
  b.loft(every(t => ring(t, 0.14), 0.1, 0.9), INSIDE, 0.1);
  // The rim, the log's thickness, and the band under it.
  for (const s of [1, -1]) {
    b.limb(Array.from({ length: N + 1 }, (_, i): Point => { const t = 0.02 + 0.96 * i / N; return [x + s * half(t) * 0.94, top(t), along(t)]; }), Array(N + 1).fill(0.045), WOOD, 5);
    b.loft(every(t => ring(t, -0.01, s * 0.86, s * 0.72), 0.06, 0.94), trim, 0.04);
  }
  // The ends left solid, a laid-in floor, and two ridges left in the log to sit on.
  for (const [t0, t1] of [[0, 0.1], [0.9, 1]]) b.loft(every(t => [-0.94, 0, 0.94].map((s): Point => [x + s * half(t), top(t) + 0.01, along(t)]), t0, t1), WOOD, 0.08);
  b.loft(every(t => [-0.7, 0, 0.7].map((s): Point => [x + s * half(t), CANOE_FLOOR - 0.02, along(t)]), 0.16, 0.84), INSIDE, 0.12);
  for (const u of [0.33, 0.67]) b.box(x, CANOE_SEAT - 0.06, along(u), half(u) * 1.8, 0.06, 0.22, WOOD, false);
  // The beak at the bow.
  b.limb([[x, top(1) - 0.04, along(0.985)], [x, top(1) + 0.08, along(1) + 0.1], [x, top(1) + 0.24, along(1) + 0.16]], [0.07, 0.05, 0.035], WOOD, 6);
}

// ── Aurenni ───────────────────────────────────────────────────────────────────
// A whole house of the ancients, the best kept in the village and mended with thatch.
function aurenni(b: Builder): Omit<Home, 'model'> {
  const STONES = OLD_STONES, WALL = OLD_BASE, PALE = OLD_PALE, CUT = '#6b665c';
  const TILES = ['#b0553a', '#a24a33', '#bd6443', '#98452f', '#b85c3a'];
  b.box(0, -1, 0, 8, 4, 6, WALL);
  b.box(-1.6, 3, -0.3, 4.8, 2.7, 5.2, WALL);
  // The ancients' own walls, stone by stone.
  const face = (x: number, y: number, z: number, turn: number, long: number, high: number) =>
    b.posed([x, y, z], [0, turn, 0], () => masonry(b, { long, thick: 0.2, base: 0, top: high }));
  for (const s of [1, -1]) {
    face(0, 0, s * 3, 0, 8.1, 3); face(s * 4, 0, 0, Math.PI / 2, 6.1, 3);
    face(-1.6, 3, -0.3 + s * 2.6, 0, 4.9, 2.6); face(-1.6 + s * 2.4, 3, -0.3, Math.PI / 2, 5.3, 2.6);
  }
  b.posed([-1.6, 0, -0.3], [0, 0, 0], () => {
    roof(b, { w: 4.8, d: 5.2, y: 5.55, rise: 1.45, over: 0.45, rows: 7, pieces: 12, hexes: TILES });
    // Thatch, where the tiles ran out.
    for (const [u, z, w, d] of [[1.55, 1.1, 1.3, 1.5], [0.85, -1.5, 1.0, 1.1], [2.2, -0.4, 0.8, 1.0]]) b.posed([u, 5.55 + 1.45 * (1 - u / 2.85) + 0.2, z], [0, 0, -Math.atan2(1.45, 2.85)], () => { for (let i = 0; i < 4; i++) b.box(0, i % 2 * 0.02, -d / 2 + d / 4 * (i + 0.5), w + b.random(-0.12, 0.12), 0.1, d / 4 + 0.02, ['#b79f63', '#a68f58', '#c2aa6e'][i % 3], false); });
    for (const s of [1, -1]) {
      gable(b, 4.7, 5.6, 1.4, s * 2.5, 0.25, WALL);
      b.posed([0, 5.6, s * 2.6], [0, 0, 0], () => masonry(b, { long: 4.6, thick: 0.14, base: 0, top: u => 1.22 * (1 - Math.abs(u) / 2.3), course: [0.22, 0.3], stone: [0.3, 0.6] }));
    }
    for (let i = 0; i < 10; i++) b.posed([0, 7.06, -2.6 + i * 0.58], [Math.PI / 2, 0, 0], () => b.drum(0, -0.3, 0, 0.14, 0.12, 0.6, TILES[i % 3], 7));
  });
  // The terrace on the lower roof, with a low wall, a vine over it, and jars.
  b.posed([2.45, 3, 2.9], [0, 0, 0], () => masonry(b, { long: 3.2, thick: 0.28, base: 0, top: u => 0.75 - Math.max(0, u) * 0.3, mossy: 0.5 }));
  b.posed([3.9, 3, 0], [0, Math.PI / 2, 0], () => masonry(b, { long: 6, thick: 0.28, base: 0, top: u => 0.5 + 0.35 * Math.sin(u * 1.4), mossy: 0.5 }));
  fallenStones(b, 5.0, 1.6, 7, 0.8);
  for (const [x, z] of [[1.1, 2.5], [3.6, 2.5], [1.1, -2.4], [3.6, -2.4]]) b.drum(x, 3, z, 0.07, 0.06, 2.2, '#7d6244', 6);
  for (const x of [1.1, 1.95, 2.8, 3.6]) beam(b, [x, 5.2, -2.8], [x, 5.2, 2.9], 0.045, '#7d6244');
  for (let i = 0; i < 34; i++) b.blob(b.random(0.9, 3.8), 5.28 + b.random(-0.06, 0.12), b.random(-2.8, 2.9), b.random(0.22, 0.42), 0.15, ['#5f7a3a', '#6f8a42', '#4f6a34'][i % 3]);
  for (let i = 0; i < 9; i++) b.blob(b.random(1.1, 3.7), 4.98, b.random(-1, 2.8), 0.08, 0.16, '#5a2f52');
  // The door, between two columns from some grander place that don't match.
  doorway(b, 0.9, 0, 3.05, 1.15, 2.25, PALE, '#4d6b62');
  for (const [x, h, r] of [[-0.35, 2.6, 0.24], [2.15, 2.6, 0.3]]) {
    b.box(x, -0.5, 3.95, r * 3, 0.66, r * 3, PALE, false);
    for (let i = 0; i < 3; i++) b.drum(x + b.random(-0.02, 0.02), 0.16 + i * (h - 0.3) / 3, 3.95, r * (1 - i * 0.04), r * (0.96 - i * 0.04), (h - 0.3) / 3 - 0.015, i === 1 ? OLD_BUFF : PALE, 12);
    b.box(x, h - 0.14, 3.95, r * 3, 0.2, r * 3, PALE, false);
  }
  b.box(0.9, 2.66, 3.6, 3.6, 0.28, 1.3, OLD_STONES[1], false);
  b.posed([0.9, 2.94, 3.6], [0.2, 0, 0], () => { for (let i = 0; i < 9; i++) b.box(-1.6 + i * 0.4, 0, 0, 0.38, 0.1, 1.5, TILES[i % 5], false); });
  // A statue's face and half an inscription, built into the wall.
  b.posed([-2.6, 1.55, 3.1], [0, 0, 0.12], () => {
    b.box(0, -0.55, 0, 1.0, 1.15, 0.14, PALE, false).rock(0, 0.02, 0.1, 0.33, 0.44, 0.2, PALE, 0.02, 2);
    b.box(0, -0.06, 0.28, 0.09, 0.26, 0.1, PALE, false).box(0, -0.2, 0.27, 0.2, 0.04, 0.04, CUT, false);
    for (const s of [1, -1]) b.box(s * 0.13, 0.1, 0.27, 0.12, 0.05, 0.04, CUT, false);
    for (let i = 0; i < 9; i++) { const a = Math.PI * (0.02 + i / 8 * 0.96); b.rock(Math.cos(a) * 0.34, 0.08 + Math.sin(a) * 0.36, 0.1, 0.09, 0.09, 0.1, PALE, 0.08, 1); }
  });
  b.box(3.15, 1.0, 3.09, 1.2, 0.9, 0.14, PALE, false);
  for (let r = 0; r < 4; r++) for (let i = 0; i < 6 - (r === 3 ? 3 : 0); i++) b.box(2.68 + i * 0.17, 1.68 - r * 0.2, 3.17, b.random(0.05, 0.12), 0.1, 0.015, CUT, false);
  pane(b, -2.7, 3.9, 2.42, 0.7, 1.0, PALE);
  pane(b, -0.6, 3.9, 2.42, 0.7, 1.0, PALE);
  pane(b, 4.06, 1.3, 0.6, 0.8, 0.9, PALE, Math.PI / 2);
  b.box(-3.1, 5.4, -1.6, 0.8, 2.6, 0.8, OLD_STONES[3], false).box(-3.1, 8, -1.6, 1.0, 0.18, 1.0, PALE, false);
  // A bench, and jars of wine and oil by the door.
  b.box(-2.5, 0.3, 4.1, 2.2, 0.15, 0.55, PALE).box(-3.3, 0, 4.1, 0.3, 0.3, 0.5, OLD_STONES[1], false).box(-1.7, 0, 4.1, 0.3, 0.3, 0.5, OLD_STONES[1], false);
  jar(b, 3.0, 0, 3.8, 1.1, '#b86b45'); jar(b, 3.65, 0, 3.6, 1.3, '#a55b3c'); jar(b, 3.5, 0, 4.3, 0.8, '#c98a5c');
  // Their tops clear of a village's turf, and of each other where they overlap.
  for (let i = 0; i < 9; i++) b.box(b.random(-3.4, 4.4), -0.2, 4.2 + b.random(0, 2.6), b.random(0.7, 1.3), 0.26 + i * 0.008, b.random(0.6, 1.1), STONES[i % STONES.length], false);
  return { chimneys: [[-3.1, 8.2, -1.6]], size: { width: 9, height: 8 }, stand: [{ at: [0.5, 0.04, 5.9], facing: 0.35 }, { at: [1.75, 0.04, 6.1], facing: -0.5 }], seat: { at: [-2.6, 0, 4.35], facing: 0.15 }, way: [[0.9, 0, 4.8], [0.9, 0, 2.8]] };
}

// ── Hargan ────────────────────────────────────────────────────────────────────
// A whole hall on wheels, walled in felt, its ridge swept up at both ends.
function hargan(b: Builder): Omit<Home, 'model'> {
  const TIMBER = '#6e5138', DARK = '#4d3826', OCHRE = '#c08a3a', RED = '#8e3b2c', BLUE = '#2f4f7d', CREAM = '#d8cdb4';
  const FELT = ['#5c6470', '#545c68', '#666d77'];
  const deck = 1.45, W = 3.7, D = 8, z0 = -0.8, H = 1.9;
  // Solid wheels, bossed and bound.
  for (const s of [1, -1]) for (const z of [-3.7, -0.8, 2.1]) b.posed([s * 2.15, 0.9, z], [0, 0, Math.PI / 2], () => {
    b.drum(0, -0.12, 0, 0.95, 0.95, 0.24, TIMBER, 18).drum(0, -0.14, 0, 0.8, 0.8, 0.28, '#7d5f42', 18).drum(0, -0.28, 0, 0.2, 0.2, 0.56, DARK, 8);
    for (const x of [-0.38, 0.38]) b.box(x, -0.17, 0, 0.12, 0.34, 1.35, DARK, false);
  });
  for (const z of [-3.7, -0.8, 2.1]) beam(b, [-2.2, 0.9, z], [2.2, 0.9, z], 0.11, DARK, 6);
  for (const s of [1, -1]) beam(b, [s * 1.2, 1.25, -5.1], [s * 1.2, 1.25, 4.6], 0.15, TIMBER, 6);
  b.box(0, deck - 0.12, z0 + 0.7, 4.1, 0.16, D + 1.9, '#7d5f42');
  for (let i = 0; i < 14; i++) b.box(0, deck + 0.03, 3.1 + i * 0.1 - 0.0, 4.0, 0.02, 0.085, i % 2 ? '#7d5f42' : TIMBER, false);
  // Felt walls, hung between posts, with a running pattern sewn on.
  b.box(0, deck, z0, W, H, D, OCHRE);
  const side = (x: number, z: number, long: number, turn: number) => b.posed([x, deck, z], [0, turn, 0], () => {
    b.box(0, 0, 0, long, 0.28, 0.06, RED, false).box(0, H - 0.25, 0, long, 0.25, 0.06, RED, false);
    const n = Math.round(long / 0.62), step = long / n;
    for (let i = 0; i < n; i++) {
      const u = -long / 2 + step * (i + 0.5);
      b.posed([u, 0.98, 0.02], [0, 0, Math.PI / 4], () => b.box(0, -0.19, 0, 0.38, 0.38, 0.05, i % 2 ? BLUE : CREAM, false).box(0, -0.09, 0.01, 0.18, 0.18, 0.06, i % 2 ? CREAM : RED, false));
    }
    for (let i = 0; i <= 4; i++) b.box(-long / 2 + long * i / 4, 0, 0.03, 0.13, H, 0.13, DARK, false);
  });
  side(W / 2, z0, D, Math.PI / 2); side(-W / 2, z0, D, -Math.PI / 2); side(0, z0 - D / 2, W, Math.PI);
  // Front: a way in, hung with a woven curtain.
  const front = z0 + D / 2;
  b.box(0, deck, front + 0.03, W, 0.28, 0.06, RED, false).box(0, deck + H - 0.25, front + 0.03, W, 0.25, 0.06, RED, false);
  for (const x of [-W / 2, -0.75, 0.75, W / 2]) b.box(x, deck, front + 0.06, 0.16, H, 0.16, DARK, false);
  b.add(new THREE.BoxGeometry(1.35, H - 0.1, 0.06).translate(0, deck + H / 2, front + 0.04), LIT, 0.05, 0.75);
  for (let i = 0; i < 6; i++) b.box(-0.36, deck + 0.02 + i * 0.3, front + 0.1, 0.68, 0.28, 0.05, [RED, CREAM, BLUE][i % 3], false);
  // The roof, a deep hollow sweep of dark felt, roped down, carved beasts at its ends.
  const top = deck + H, rise = 2.5, sag = 1.55, long = D + 1.9, rz = z0 + 0.65;
  const at = roof(b, { w: W, d: long, y: top - 0.12, rise, over: 0.62, rows: 8, pieces: 7, hexes: FELT, sag, z: rz, thick: 0.1 });
  for (const z of [z0 - D / 2 + 0.05, front - 0.05]) gable(b, W, top - 0.02, rise - 0.35, z, 0.12, RED, sag);
  for (const s of [1, -1]) for (const k of [-0.5, -0.17, 0.17, 0.5]) for (let i = 0; i < 6; i++) {
    const [xa, ya] = at(i / 6), [xb, yb] = at((i + 1) / 6), z = rz + k * long;
    beam(b, [s * xa, ya + 0.16, z], [s * xb, yb + 0.16, z], 0.04, CREAM, 4);
  }
  const ridge = top - 0.12 + rise;
  beam(b, [0, ridge, rz - long / 2 - 0.4], [0, ridge, rz + long / 2 + 0.4], 0.14, DARK, 6);
  for (const s of [1, -1]) {
    const z = rz + s * (long / 2 + 0.3);
    b.limb([[0, ridge - 0.1, z - s * 0.2], [0, ridge + 0.3, z + s * 0.55], [0, ridge + 1.0, z + s * 0.85], [0, ridge + 1.45, z + s * 0.75]], [0.2, 0.19, 0.15, 0.13], DARK, 7);
    b.limb([[0, ridge + 1.42, z + s * 0.65], [0, ridge + 1.45, z + s * 1.0], [0, ridge + 1.3, z + s * 1.4]], [0.17, 0.15, 0.08], DARK, 7); // a horse's head
    for (const e of [1, -1]) b.limb([[e * 0.08, ridge + 1.5, z + s * 0.7], [e * 0.11, ridge + 1.85, z + s * 0.66]], [0.06, 0.01], OCHRE, 5);
  }
  // A raised vent over the hearth.
  b.box(0, ridge + 0.2, z0, 0.9, 0.12, 1.3, DARK, false);
  for (const [x, z] of [[-0.35, -0.5], [0.35, -0.5], [-0.35, 0.5], [0.35, 0.5]]) b.box(x, ridge - 0.35, z0 + z, 0.08, 0.6, 0.08, DARK, false);
  // Steps down, the shafts let down on the grass, and tall poles with streamers.
  for (let i = 0; i < 4; i++) b.box(0, 0.22 + i * 0.32, 5.6 - i * 0.28, 1.5, 0.08, 0.34, '#7d5f42', false);
  for (const s of [1, -1]) beam(b, [s * 0.78, 0, 5.75], [s * 0.78, 1.4, 4.5], 0.07, DARK);
  for (const s of [1, -1]) beam(b, [s * 1.2, 1.15, -5], [s * 0.5, 0.12, -9], 0.1, TIMBER, 6);
  beam(b, [-1.3, 0.2, -8.9], [1.3, 0.2, -8.9], 0.09, DARK, 6);
  for (const [x, z, h, hue] of [[3.6, 4.6, 7.6, RED], [-3.7, 4.1, 6.8, BLUE]] as const) {
    b.limb([[x, -0.5, z], [x, h * 0.5, z], [x, h, z]], [0.11, 0.09, 0.06], TIMBER, 7);
    for (const [k, y] of [0.3, 0.45, 0.6].entries()) b.drum(x, h * y, z, 0.16, 0.16, 0.14, [OCHRE, RED, CREAM][k], 8);
    b.rock(x, h + 0.12, z, 0.15, 0.2, 0.15, OCHRE, 0.05, 1);
    for (let k = 0; k < 4; k++) {
      const y = h - 0.15 - k * 0.3;
      b.loft(Array.from({ length: 8 }, (_, i): Point[] => { const t = i / 7, sway = Math.sin(t * 6 + k) * 0.13; return [[x + t * 1.9, y - t * t * 0.75 + sway, z + sway * 1.4], [x + t * 1.9, y - 0.2 + t * 0.1 - t * t * 0.75 + sway, z + sway * 1.4]]; }), [hue, CREAM, OCHRE, hue][k], 0.05);
    }
  }
  // Rolls of felt and a saddle chest to sit on.
  b.box(-2.9, 0, 5.9, 1.2, 0.45, 0.6, TIMBER).box(-2.9, 0.42, 5.9, 1.26, 0.06, 0.66, RED, false);
  for (const [x, y, h] of [[3.1, 0.2, CREAM], [3.5, 0.2, BLUE], [3.3, 0.54, OCHRE]] as const) b.posed([x, y, 2.6], [Math.PI / 2, 0, 0], () => b.drum(0, -0.6, 0, 0.2, 0.2, 1.2, h, 9));
  return { chimneys: [[0, ridge + 0.4, z0]], size: { width: 9, height: 7.6 }, stand: [{ at: [1.5, 0, 6.9], facing: -0.1 }, { at: [2.7, 0, 6.7], facing: -0.7 }], seat: { at: [-2.9, 0, 6.2], facing: 0.3 }, way: [[0, 0, 6.3], [0, deck + 0.05, 4.7], [0, deck + 0.05, front - 0.3]] };
}

// ── Lethmari ──────────────────────────────────────────────────────────────────
// A tall, narrow, painted house on stilts, over the water.
function lethmari(b: Builder): Omit<Home, 'model'> {
  const PLANKS = ['#3f8f95', '#39848c', '#4a9a9c', '#347a83'], TRIM = '#f0e4c4', CORAL = '#d9694a', POST = '#5d4c3a', BOARD = '#9a8260', REED = ['#b9a06a', '#a9915d', '#c4ac77', '#9c8554'];
  const deck = 1.7, W = 3.8, D = 5.2, z0 = -1.2, H = 3.9;
  for (const x of [-2.6, 0, 2.6]) for (const z of [-4, -1.4, 1.2, 3.6]) b.limb([[x * 1.06, -4, z], [x, deck, z]], [0.15, 0.12], POST, 7);
  for (const z of [-4, 1.2, 3.6]) { beam(b, [-2.7, 0.2, z], [0, deck - 0.1, z], 0.06, POST); beam(b, [2.7, 0.2, z], [0, deck - 0.1, z], 0.06, POST); }
  for (let i = 0; i < 27; i++) b.box(b.random(-0.06, 0.06), deck - 0.06, -4.2 + i * 0.31, 5.9, 0.09, 0.28, i % 3 ? BOARD : '#8b7453', false);
  b.box(0, deck, z0, W, H, D, PLANKS[0]);
  // Upright boards, each painted from a slightly different pot.
  const boards = (long: number, x: number, z: number, turn: number) => b.posed([x, deck, z], [0, turn, 0], () => {
    const n = Math.round(long / 0.3);
    for (let i = 0; i < n; i++) b.box(-long / 2 + long / n * (i + 0.5), 0, 0.02, long / n - 0.03, H, 0.07, PLANKS[Math.floor(b.random(0, 4))], false);
  });
  boards(W, 0, z0 + D / 2, 0); boards(W, 0, z0 - D / 2, Math.PI); boards(D, W / 2, z0, Math.PI / 2); boards(D, -W / 2, z0, -Math.PI / 2);
  for (const x of [1, -1]) for (const z of [1, -1]) b.box(x * W / 2, deck, z0 + z * D / 2, 0.22, H, 0.22, TRIM, false);
  const front = z0 + D / 2;
  // Thick reed thatch, steep, the ridge bound with darker reed.
  const rise = 3.3, top = deck + H;
  roof(b, { w: W, d: D, y: top - 0.45, rise: rise + 0.45, over: 0.55, rows: 6, pieces: 8, hexes: REED, sag: 1.12, z: z0, thick: 0.26 });
  for (const s of [1, -1]) gable(b, W, top, rise - 0.2, z0 + s * (D / 2 - 0.04), 0.14, CORAL, 1.12);
  b.posed([0, top + rise + 0.12, z0], [Math.PI / 2, 0, 0], () => b.drum(0, -3.3, 0, 0.27, 0.27, 6.6, '#7c6840', 8));
  for (let i = 0; i < 6; i++) { beam(b, [-0.5, top + rise - 0.35, z0 - 2.8 + i * 1.12], [0.16, top + rise + 0.62, z0 - 2.8 + i * 1.12], 0.045, POST); beam(b, [0.5, top + rise - 0.35, z0 - 2.8 + i * 1.12], [-0.16, top + rise + 0.62, z0 - 2.8 + i * 1.12], 0.045, POST); }
  // Painted fish on the gable.
  b.posed([0, top + 0.95, front + 0.1], [0, 0, 0], () => {
    b.rock(0, 0, 0, 0.5, 0.2, 0.05, TRIM, 0, 1).add(new THREE.ConeGeometry(0.22, 0.34, 3).rotateZ(-Math.PI / 2).translate(-0.6, 0, 0), TRIM).rock(0.3, 0.05, 0.05, 0.04, 0.04, 0.02, SHADOW, 0, 0);
  });
  b.box(-0.85, deck, front + 0.07, 1.25, 2.15, 0.1, TRIM, false).box(-0.85, deck, front + 0.11, 0.98, 2.0, 0.08, CORAL, false);
  pane(b, 0.9, deck + 0.95, front + 0.07, 0.75, 0.8, TRIM);
  pane(b, 0, deck + 2.75, front + 0.07, 0.8, 0.75, TRIM);
  for (const z of [-2.4, 0]) pane(b, W / 2 + 0.07, deck + 1.0, z, 0.7, 0.8, TRIM, Math.PI / 2);
  // A rail, a ladder to the water, and lanterns on poles.
  for (const s of [1, -1]) {
    for (const z of [1.6, 2.8, 4.0]) b.box(s * 2.8, deck, z, 0.09, 0.95, 0.09, POST, false);
    beam(b, [s * 2.8, deck + 0.92, 1.5], [s * 2.8, deck + 0.92, 4.1], 0.045, POST); beam(b, [s * 2.8, deck + 0.5, 1.5], [s * 2.8, deck + 0.5, 4.1], 0.03, POST);
    b.limb([[s * 2.8, deck, 4.05], [s * 2.8, deck + 2.3, 4.05], [s * 2.55, deck + 2.6, 4.1]], [0.07, 0.06, 0.05], POST, 6);
    floatLamp(b, s * 2.5, deck + 2.27, 4.1, 0.16);
    beam(b, [s * 2.5, deck + 2.4, 4.1], [s * 2.54, deck + 2.6, 4.1], 0.01, '#c9bd9a', 3);
    b.light([s * 2.5, deck + 2.27, 4.1], 2.4, '#ffb35a');
  }
  for (const s of [0.28, -0.28]) beam(b, [3.35, -1.2, 0.9 + s], [2.95, deck + 0.7, 0.9 + s], 0.045, POST);
  for (let i = 0; i < 8; i++) beam(b, [3.29 - i * 0.045, -0.8 + i * 0.34, 0.62], [3.29 - i * 0.045, -0.8 + i * 0.34, 1.18], 0.03, POST);
  // A net hung to dry along one side, with floats, and fish on a rack.
  for (let i = 0; i <= 12; i++) beam(b, [-2.86, deck + 0.9 - Math.sin(i / 12 * Math.PI) * 0.12, 1.5 + i * 0.21], [-2.95, 0.5, 1.45 + i * 0.22], 0.01, '#c9bd9a', 3);
  for (let i = 0; i < 6; i++) beam(b, [-2.9, 0.7 + i * 0.29, 1.5], [-2.9, 0.7 + i * 0.29, 4.05], 0.01, '#c9bd9a', 3);
  for (let i = 0; i < 6; i++) b.rock(-2.93, 0.48, 1.6 + i * 0.48, 0.08, 0.08, 0.08, CORAL, 0, 1);
  beam(b, [2.3, deck + 1.75, -0.9], [2.3, deck + 1.75, 1.9], 0.035, POST);
  for (const z of [-0.9, 1.9]) beam(b, [2.3, deck, z], [2.3, deck + 1.8, z], 0.04, POST);
  for (let i = 0; i < 8; i++) b.rock(2.3, deck + 1.48, -0.65 + i * 0.32, 0.03, 0.25, 0.075, '#8f7a5e', 0.05, 1);
  // A boat tied up beneath, long and low.
  canoe(b, 4.0, 0, 6, CORAL, TRIM);
  beam(b, [2.75, 1.1, 1.2], [3.5, 0.4, 1.3], 0.02, '#c9bd9a', 3);
  // A bench by the door, and a stove pipe.
  b.box(1.55, deck + 0.38, front + 0.42, 1.5, 0.08, 0.42, BOARD).box(0.95, deck, front + 0.42, 0.1, 0.38, 0.36, POST, false).box(2.15, deck, front + 0.42, 0.1, 0.38, 0.36, POST, false);
  b.drum(-1.25, top + 0.4, -2.4, 0.15, 0.15, 2.5, '#6a5a50', 8).drum(-1.25, top + 2.95, -2.4, 0.26, 0.04, 0.2, '#6a5a50', 8);
  return { water: true, deck: { z: -0.17, w: 5.8, d: 8.2, y: deck + 0.03 }, chimneys: [[-1.25, top + 2.95, -2.4]], size: { width: 9, height: 9.2 }, stand: [{ at: [-1.5, deck + 0.04, 3.1], facing: 0.4 }, { at: [-0.3, deck + 0.04, 3.3], facing: -0.5 }], seat: { at: [1.6, deck + 0.04, front + 0.66], facing: 0 }, way: [[-0.85, deck + 0.04, front + 1.1], [-0.85, deck + 0.04, front - 0.3]] };
}

// ── Brennoi ───────────────────────────────────────────────────────────────────
// Nearly all roof: steep and dark, with carved beasts crossing at the gable.
function brennoi(b: Builder): Omit<Home, 'model'> {
  const LOG = '#6b4f36', DARK = '#3f2f22', CARVED = '#a0713f', SHINGLE = ['#4d4034', '#443a30', '#574838', '#4b4a35', '#3e352c'], MOSS = '#56693a';
  const W = 6.4, D = 7.5, H = 1.3, rise = 7.4, sag = 1.14;
  b.box(0, -0.8, 0, W + 0.2, 1.1, D + 0.2, '#7d786c');
  b.box(0, 0.3, 0, W - 0.2, H - 0.3, D - 0.3, LOG);
  const at = roof(b, { w: W, d: D, y: H - 0.65, rise: rise + 0.65, over: 0.7, rows: 17, pieces: 13, hexes: SHINGLE, sag, thick: 0.1 });
  for (let i = 0; i < 26; i++) {
    const t = b.random(0, 0.6), [x, y] = at(t), s = i % 3 ? -1 : 1;
    b.posed([s * x, y + 0.14, b.random(-3.8, 3.8)], [0, 0, -s * 1.15], () => b.blob(0, 0, 0, b.random(0.25, 0.6), 0.06, MOSS));
  }
  b.wall(0, 0, W + 1, D, 6); // the roof comes down further than the walls
  // The gable ends, upright planks under the roof, the front set back in its shade.
  for (const s of [1, -1]) {
    const z = s * (D / 2 - 0.35);
    gable(b, W - 0.1, H - 0.1, rise - 0.05, z, 0.2, LOG, sag);
    for (let i = -9; i <= 9; i++) {
      const x = i * 0.32, tall = H + (rise - 0.2) * (1 - Math.abs(x) / (W / 2)) ** sag;
      b.box(x, 0.3, z + s * 0.12, 0.26, tall - 0.45, 0.08, i % 2 ? '#77583c' : LOG, false);
    }
    // Bargeboards that run past the ridge and cross, each ending in a beast's head.
    for (const e of [1, -1]) {
      const zz = s * (D / 2 + 0.42) + e * 0.07;
      const pts: Point[] = [0, 0.2, 0.4, 0.6, 0.8, 1].map(t => { const [x, y] = at(t); return [e * x, y + 0.2, zz]; });
      pts.push([-e * 0.5, H + rise + 1.05, zz], [-e * 0.75, H + rise + 1.75, zz]);
      b.limb(pts, [0.17, 0.17, 0.17, 0.17, 0.17, 0.18, 0.2, 0.2], CARVED, 6);
      b.limb([[-e * 0.72, H + rise + 1.85, zz], [-e * 1.1, H + rise + 2.0, zz], [-e * 1.6, H + rise + 1.78, zz]], [0.25, 0.22, 0.09], CARVED, 6);
      b.limb([[-e * 0.85, H + rise + 1.72, zz], [-e * 1.4, H + rise + 1.48, zz]], [0.12, 0.06], CARVED, 5);
      b.limb([[-e * 0.7, H + rise + 2.0, zz], [-e * 0.45, H + rise + 2.5, zz]], [0.09, 0.015], CARVED, 5);
      b.rock(-e * 1.0, H + rise + 2.08, zz + s * 0.18, 0.06, 0.06, 0.05, '#e8d9b0', 0, 0);
    }
  }
  const front = D / 2 - 0.15;
  doorway(b, 0, 0.3, front, 1.2, 2.2, CARVED, DARK);
  b.box(0, 0, front + 0.6, 1.9, 0.3, 1.0, '#7d786c', false).box(0, -0.1, front + 1.35, 1.5, 0.25, 0.5, '#88826f', false);
  pane(b, -1.85, 1.15, front + 0.02, 0.6, 0.6, CARVED); pane(b, 1.85, 1.15, front + 0.02, 0.6, 0.6, CARVED); pane(b, 0, 3.8, front + 0.02, 0.75, 0.95, CARVED);
  // A coiled beast carved over the door.
  for (let i = 0; i < 30; i++) { const a = i * 0.42, r = 0.1 + i * 0.016; b.rock(Math.cos(a) * r, 3.0 + Math.sin(a) * r * 0.8, front + 0.08, 0.055, 0.055, 0.05, CARVED, 0.05, 0); }
  b.box(-1.7, 4.6, -1.9, 0.95, 4.9, 0.95, '#7d786c', false).box(-1.7, 9.4, -1.9, 1.15, 0.18, 1.15, '#8d887a', false);
  for (let i = 0; i < 22; i++) { const a = Math.floor(b.random(0, 4)) * Math.PI / 2, u = b.random(-0.3, 0.3), y = b.random(5.4, 9.2); b.rock(-1.7 + Math.cos(a) * 0.48 + Math.sin(a) * u, y, -1.9 + Math.sin(a) * 0.48 + Math.cos(a) * u, 0.18, 0.13, 0.18, ['#8d887a', '#6c685d', '#9a9484'][i % 3], 0.2, 0); }
  // Posts hung with bells, to keep ghosts off: the sound carries through the trees.
  for (const [x, z, h, s] of [[3.9, 5.6, 3.1, -1], [-4.3, 5.1, 2.8, 1]]) {
    b.limb([[x, -0.5, z], [x, h, z]], [0.13, 0.1], LOG, 6);
    beam(b, [x - s * 0.15, h - 0.12, z], [x + s * 1.05, h + 0.18, z], 0.07, LOG);
    beam(b, [x, h - 0.75, z], [x + s * 0.6, h + 0.02, z], 0.05, DARK);
    for (const [u, drop, r] of [[0.5, 0.45, 0.1], [0.75, 0.75, 0.13], [0.98, 0.38, 0.09]]) {
      const y = h + u * 0.25;
      beam(b, [x + s * u, y - 0.1, z], [x + s * u, y - drop, z], 0.012, DARK, 3);
      b.limb([[x + s * u, y - drop - r * 2, z], [x + s * u, y - drop - r, z], [x + s * u, y - drop, z]], [r, r * 0.7, r * 0.45], '#8a7a4a', 8);
    }
  }
  // Firewood under the eave, hives in a row, a log to sit on.
  for (let r = 0; r < 4; r++) for (let i = 0; i < 9 - r; i++) b.posed([-4.6, 0.13 + r * 0.21, 2.6 - i * 0.26 - r * 0.13], [0, 0, Math.PI / 2], () => b.drum(0, -0.4, 0, 0.12, 0.12, 0.8, i % 2 ? '#7a5a3c' : '#8b6a48', 7));
  for (const [i, z] of [0.4, 1.5, 2.6].entries()) { b.box(4.9, 0, z, 0.7, 0.35, 0.7, LOG, false); for (let k = 0; k < 4; k++) b.drum(4.9, 0.35 + k * 0.17, z, 0.34 - k * 0.06 * (k > 1 ? 1.2 : 0.4), 0.33 - (k + 1) * 0.06 * (k > 0 ? 1.2 : 0.4), 0.18, i % 2 ? '#c7a55c' : '#bb974e', 9); }
  b.posed([-2.5, 0.24, 5.9], [0, 0.2, Math.PI / 2], () => b.drum(0, -1.1, 0, 0.24, 0.23, 2.2, LOG, 9));
  return { chimneys: [[-1.7, 9.6, -1.9]], size: { width: 10, height: 11 }, stand: [{ at: [0.9, 0, 6.6], facing: 0.1 }, { at: [2.1, 0, 6.5], facing: -0.6 }], seat: { at: [-2.45, 0, 6.2], facing: 0.25 }, way: [[0, 0, front + 2], [0, 0.3, front + 1], [0, 0.3, front - 0.3]] };
}

const HOMES: Record<NationId, (b: Builder) => Omit<Home, 'model'>> = { aurenni, hargan, lethmari, brennoi };

export function buildHome(nation: NationId): Home {
  const b = new Builder(`home-${nation}`), rest = HOMES[nation](b);
  return { ...rest, model: b.build() };
}
