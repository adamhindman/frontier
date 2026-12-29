// How most people in a village live, in each nation in peoples.ts; only the chief
// has a house like those in homeShapes.ts. They live in what the empire left, and
// are too few to keep quarries, kilns and glassworks going: anything
// grand is ancient, and anything new is timber, reed, felt, turf and cloth.

import * as THREE from 'three';
import { LIT, beam, gable, jar, canoe, roof, type Home } from './homeShapes';
import { OLD_PALE, OLD_STONES, fallenStones, masonry } from './masonry';
import { Builder, type Point } from './modelBuilder';
import type { NationId } from './peoples';
import { shield, type Army } from './villageProps';

type Plan = Omit<Home, 'model'>;
const pickFrom = (b: Builder, list: string[]) => list[Math.floor(b.random(0, list.length))];

// A window with oiled cloth over it, dimly lit, its shutter propped open above.
function shutter(b: Builder, x: number, y: number, z: number, w: number, h: number, wood: string, turn = 0) {
  b.posed([x, y, z], [0, turn, 0], () => {
    b.add(new THREE.BoxGeometry(w, h, 0.05).translate(0, h / 2, 0.02), '#d99a4e', 0.06, 0.6);
    for (const s of [1, -1]) b.box(s * w / 2, -0.06, 0.03, 0.08, h + 0.12, 0.09, wood, false);
    b.box(0, -0.08, 0.03, w + 0.16, 0.08, 0.1, wood, false);
    b.posed([0, h + 0.03, 0.06], [-1.05, 0, 0], () => b.box(0, -h, 0, w + 0.1, h, 0.05, wood, false));
    beam(b, [w / 2, 0.05, 0.06], [w / 2, h * 0.5, h * 0.85], 0.018, wood, 4);
  });
}

// Cloth or a hide hung across a doorway, pulled a little to one side, with the light showing.
function curtain(b: Builder, x: number, y: number, z: number, w: number, h: number, hexes: string[]) {
  b.add(new THREE.BoxGeometry(w, h, 0.04).translate(x, y + h / 2, z), LIT, 0.05, 0.7);
  const strip = (u0: number, u1: number, hex: string) => b.loft([0, 0.5, 1].map(t => Array.from({ length: 7 }, (_, k): Point => {
    const u = u0 + (u1 - u0) * k / 6;
    return [x - w / 2 + u * w * (1 - t * 0.12), y + h * (1 - t * 0.97), z + 0.07 + (k % 2) * 0.05];
  })), hex, 0.05);
  hexes.forEach((hex, i) => strip(i / hexes.length * 0.8, (i + 1) / hexes.length * 0.8, hex));
}

// A sloping roof from (x0, y0) up or down to (x1, y1), between z0 and z1, laid
// in a patchwork: hex is asked for each piece by how far across and along it is.
function lean(b: Builder, [x0, y0]: [number, number], [x1, y1]: [number, number], z0: number, z1: number, cols: number, rows: number, piece: (u: number, v: number) => { hex: string; thick: number }) {
  const long = Math.hypot(x1 - x0, y1 - y0) / cols, tilt = Math.atan2(y1 - y0, x1 - x0), deep = (z1 - z0) / rows;
  for (let i = 0; i < cols; i++) for (let k = 0; k < rows; k++) {
    const u = (i + 0.5) / cols, v = (k + 0.5) / rows, { hex, thick } = piece(u, v);
    b.add(new THREE.BoxGeometry(long * 1.2, thick, deep * 1.02).rotateZ(tilt + Math.sign(y1 - y0) * -0.06 + b.random(-0.02, 0.02))
      .translate(x0 + (x1 - x0) * u, y0 + (y1 - y0) * u + thick / 2 + b.random(0, 0.04), z0 + deep * (k + 0.5)), hex, 0.1);
  }
}

// A cooking fire in a ring of stones, on the ground or whatever's at height y.
export function hearth(b: Builder, x: number, z: number, y = 0) {
  b.posed([0, y, 0], [0, 0, 0], () => {
    for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2; b.rock(x + Math.cos(a) * 0.42, 0.05, z + Math.sin(a) * 0.42, 0.13, 0.11, 0.12, '#7f7a70', 0.2, 0); }
    for (let i = 0; i < 5; i++) { const a = i * 1.26; beam(b, [x + Math.cos(a) * 0.3, 0.05, z + Math.sin(a) * 0.3], [x - Math.cos(a) * 0.05, 0.26, z - Math.sin(a) * 0.05], 0.04, '#2f251d'); }
    for (let i = 0; i < 4; i++) b.limb([[x + b.random(-0.1, 0.1), 0.1, z + b.random(-0.1, 0.1)], [x, 0.4 + i * 0.06, z]], [0.09, 0.01], i % 2 ? '#ff9a3c' : '#ffc65a', 5, 0, { glow: 1 });
  });
  b.light([x, y + 0.45, z], 2.6, '#ff9a45', true);
}

// How one house differs from its neighbours. cloth is three colours; then a
// line for each nation's. The Lethmari's paint is for the door and the boat, and
// steep how high the roof goes. The Brennoi's army is the one whoever built it
// deserted, whose shield hangs by the door, and bloom is what flowers on the roof.
export interface Variation {
  seed?: string; cloth?: string[];
  tallest?: number; column?: boolean; face?: boolean; garden?: boolean; tiles?: number;
  felt?: string[]; awning?: boolean;
  reed?: string[]; paint?: [string, string]; steep?: number; net?: boolean; fish?: boolean;
  army?: Army; turf?: string[]; bloom?: string; hives?: boolean;
}

// ── Aurenni ───────────────────────────────────────────────────────────────────
// Camped in the corner of something great: two ancient walls, the rest closed
// in with wattle, and roofed with whatever tiles were left, then thatch.
function aurenni(b: Builder, { tallest = 5.6, column = true, face = true, garden = true, tiles = 0.34, cloth = ['#d8c9a8', '#a3302a', '#b98a54'] }: Variation = {}): Plan {
  const OLD = OLD_STONES, PALE = OLD_PALE, CUT = '#6b665c', WOOD = '#6f563c', MUD = ['#a98f68', '#a0865f', '#b2986f'];
  const THATCH = ['#b79f63', '#a68f58', '#c2aa6e', '#97824f'], TILES = ['#b0553a', '#a24a33', '#bd6443'], CLOTH = cloth;
  // The old walls, broken off unevenly.
  const tall = (t: number) => tallest - t * 2.4 * (tallest - 2.9) / 2.7 + Math.sin(t * 13) * 0.55, big = { thick: 0.8, mossy: 0.45, course: [0.42, 0.66], stone: [0.7, 1.5] } as const;
  b.posed([0.7, 0, -2.9], [0, 0, 0], () => masonry(b, { ...big, course: [...big.course], stone: [...big.stone], long: 8.6, top: u => tall((u + 4.3) / 8.6) }));
  b.posed([-3.7, 0, 0.6], [0, -Math.PI / 2, 0], () => masonry(b, { ...big, course: [...big.course], stone: [...big.stone], long: 6.4, top: u => tall((u + 3.2) / 6.4) }));
  fallenStones(b, 5.6, -3.0, 9, 1.1);
  b.wall(0.7, -2.9, 8.6, 0.8, 4).wall(-3.7, 0.6, 0.8, 6.4, 4);
  // A pilaster and moulding on the great wall, and the statue's face.
  b.box(4.3, 0, -2.45, 0.7, 3.1, 0.3, PALE, false).box(4.3, 0, -2.4, 0.95, 0.35, 0.45, PALE, false);
  if (face) b.posed([-3.25, 2.55, 2.75], [0, Math.PI / 2, 0.1], () => {
    b.box(0, -0.55, 0, 1.0, 1.15, 0.14, PALE, false).rock(0, 0.02, 0.1, 0.33, 0.44, 0.2, PALE, 0.02, 2);
    b.box(0, -0.06, 0.28, 0.09, 0.26, 0.1, PALE, false).box(0, -0.2, 0.27, 0.2, 0.04, 0.04, CUT, false);
    for (const s of [1, -1]) b.box(s * 0.13, 0.1, 0.27, 0.12, 0.05, 0.04, CUT, false);
    for (let i = 0; i < 9; i++) { const a = Math.PI * (0.02 + i / 8 * 0.96); b.rock(Math.cos(a) * 0.34, 0.08 + Math.sin(a) * 0.36, 0.1, 0.09, 0.09, 0.1, PALE, 0.08, 1); }
  });
  // One great column still up, taller than the house it holds.
  b.box(2.9, -0.4, 1.9, 1.15, 0.6, 1.15, PALE);
  if (!column) b.limb([[2.9, 0.1, 1.95], [2.85, 2.4, 1.95]], [0.12, 0.1], WOOD, 7);
  else for (let i = 0; i < 6; i++) b.drum(2.9 + b.random(-0.03, 0.03), 0.2 + i * 0.78, 1.9, 0.42 - i * 0.012, 0.41 - i * 0.012, 0.76, i % 3 === 1 ? '#c4bba6' : PALE, 14);
  if (column) for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2; b.box(2.9 + Math.cos(a) * 0.4, 0.25, 1.9 + Math.sin(a) * 0.4, 0.035, 4.4, 0.035, '#b3aa96', false); }
  // New walls: posts, woven withies and mud.
  b.box(-0.35, 0, 1.9, 5.6, 2.25, 0.16, MUD[0]);
  b.box(2.75, 0, -0.5, 0.16, 2.1, 4.4, MUD[1]);
  for (let i = 0; i < 9; i++) b.limb([[-3.1 + i * 0.7, 0, 2.02], [-3.1 + i * 0.7 + b.random(-0.06, 0.06), 2.35, 2.02]], [0.07, 0.055], WOOD, 6);
  for (let r = 0; r < 12; r++) b.limb(Array.from({ length: 9 }, (_, i): Point => [-3.1 + i * 0.7, 0.15 + r * 0.17 + b.random(-0.02, 0.02), 2.03 + ((i + r) % 2 ? 0.07 : -0.03)]), Array(9).fill(0.026), r % 3 ? '#8a7350' : '#7a6444', 4);
  for (let i = 0; i < 6; i++) b.limb([[2.86, 0, -2.4 + i * 0.75], [2.86, 2.2, -2.4 + i * 0.75]], [0.065, 0.05], WOOD, 6);
  curtain(b, 0.35, 0, 2.12, 1.05, 1.95, ['#a3302a', '#d8c9a8', '#a3302a']);
  for (const x of [-0.25, 0.95]) beam(b, [x, 0, 2.14], [x, 2.15, 2.14], 0.07, WOOD);
  shutter(b, -1.9, 1.05, 2.12, 0.65, 0.6, WOOD);
  // The roof slopes away from the old wall: tiles by the wall, then thatch, and a patch of cloth.
  for (let i = 0; i < 5; i++) beam(b, [-3.4, 3.45, -2.4 + i * 1.2], [3.5, 2.12, -2.4 + i * 1.2], 0.07, WOOD);
  lean(b, [-3.35, 3.5], [3.6, 2.15], -2.6, 2.65, 11, 9, (u, v) =>
    u < tiles + Math.sin(v * 9) * 0.1 ? { hex: pickFrom(b, TILES), thick: 0.08 } : u > 0.55 && u < 0.78 && v > 0.55 && v < 0.85 ? { hex: CLOTH[0], thick: 0.16 } : { hex: pickFrom(b, THATCH), thick: 0.2 });
  for (const [x, z] of [[1.0, 0.6], [1.9, 0.9], [1.1, 1.75], [2.0, 1.95], [-0.6, -1.2], [2.9, -1.6]]) b.rock(x, 3.5 - (x + 3.35) * 0.194 + 0.27, z, 0.17, 0.12, 0.15, '#8f887a', 0.2, 0);
  // An awning of patched cloth before the door, its poles not quite straight.
  const hang = (u: number, v: number): Point => [-1.0 + u * 2.9, 2.35 - v * 0.35 - Math.sin(u * Math.PI) * 0.16 * v - Math.sin(v * Math.PI) * 0.18, 2.1 + v * 2.0];
  for (let i = 0; i < 4; i++) b.loft(Array.from({ length: 6 }, (_, v) => [0, 1, 2].map(k => hang((i + k / 2) / 4, v / 5))), CLOTH[[0, 2, 0, 1][i]], 0.06);
  for (const u of [0, 1]) { const [x, y, z] = hang(u, 1); b.limb([[x + (u ? 0.12 : -0.1), 0, z + 0.1], [x, y + 0.12, z]], [0.06, 0.045], WOOD, 6); beam(b, [x, y, z], [x + (u ? 0.5 : -0.5), 0, z + 1.0], 0.015, '#c9bd9a', 3); }
  // Old paving, a fallen column drum for a seat, a kitchen garden and jars.
  // Their tops clear of a village's turf, and of each other where they overlap.
  for (let i = 0; i < 10; i++) b.box(b.random(-3, 2.6), -0.2, 2.6 + b.random(0, 2.6), b.random(0.8, 1.3), 0.26 + i * 0.008, b.random(0.7, 1.1), pickFrom(b, OLD), false);
  b.posed([-2.5, 0.28, 3.75], [0, 0.35, Math.PI / 2], () => b.drum(0, -0.75, 0, 0.42, 0.42, 1.5, PALE, 14));
  if (garden) for (let r = 0; r < 4; r++) { b.box(4.2 + r * 0.55, -0.1, 0.5, 0.36, 0.18, 4.4, '#5b4632', false); for (let i = 0; i < 9; i++) b.blob(4.2 + r * 0.55, 0.17, -1.4 + i * 0.48, 0.17, r % 2 ? 0.22 : 0.13, r % 2 ? '#6c8a3c' : '#4f7a3e'); }
  jar(b, 1.5, 0, 2.75, 1.0, '#b86b45'); jar(b, 1.95, 0, 2.95, 0.75, '#c98a5c');
  hearth(b, 0.9, 5.4);
  return { chimneys: [[-0.6, 3.1, -0.8]], size: { width: 10, height: 5.8 }, stand: [{ at: [-0.6, 0.04, 4.7], facing: 0.5 }, { at: [1.9, 0, 4.7], facing: -0.5 }], seat: { at: [-2.35, 0, 4.2], facing: 0.4 }, way: [[0.35, 0, 3.6], [0.35, 0, 1.8]] };
}

// ── Hargan ────────────────────────────────────────────────────────────────────
// A ridged felt tent on a cart, and an awning to live under when it stops.
function hargan(b: Builder, { felt = ['#a59a82', '#998e77', '#b0a58d', '#8d836e'], cloth = ['#8e3b2c', '#cbbfa4', '#3c5878'], awning = true }: Variation = {}): Plan {
  const TIMBER = '#75583d', DARK = '#4d3826', FELT = felt, [RED, CREAM, BLUE] = cloth, ROPE = '#d8cba6';
  const deck = 0.95, W = 2.3, D = 3.9, H = 0.85;
  for (const s of [1, -1]) for (const z of [-1.35, 1.35]) b.posed([s * 1.35, 0.6, z], [0, 0, Math.PI / 2], () => {
    b.drum(0, -0.08, 0, 0.62, 0.62, 0.16, TIMBER, 14).drum(0, -0.2, 0, 0.14, 0.14, 0.4, DARK, 8);
    for (const x of [-0.24, 0.24]) b.box(x, -0.11, 0, 0.09, 0.22, 0.9, DARK, false);
  });
  for (const z of [-1.35, 1.35]) beam(b, [-1.4, 0.6, z], [1.4, 0.6, z], 0.08, DARK, 6);
  for (let i = 0; i < 12; i++) b.box(b.random(-0.05, 0.05), deck - 0.1, -2.15 + i * 0.43, 2.5, 0.1, 0.4, i % 3 ? TIMBER : '#68503a', false);
  b.box(0, deck, -0.15, W, H, D - 0.3, FELT[0]);
  // One band of sewn pattern, and patches.
  for (const s of [1, -1]) {
    b.box(s * (W / 2 + 0.02), deck + H * 0.3, -0.15, 0.04, 0.2, D - 0.3, RED, false);
    for (let i = 0; i < 6; i++) b.posed([s * (W / 2 + 0.05), deck + H * 0.3 + 0.1, -1.7 + i * 0.62], [Math.PI / 4, 0, 0], () => b.box(0, -0.06, 0, 0.03, 0.12, 0.12, CREAM, false));
    b.box(s * (W / 2 + 0.03), deck + 0.45, s * 0.7, 0.03, 0.34, 0.5, '#7d7460', false);
  }
  const top = deck + H, rise = 1.75, sag = 1.4, front = D / 2 - 0.3;
  const at = roof(b, { w: W, d: D + 0.5, y: top - 0.08, rise, over: 0.35, rows: 5, pieces: 4, hexes: FELT, sag, thick: 0.09, z: -0.05 });
  for (const z of [-D / 2 + 0.02, front]) gable(b, W, top, rise - 0.25, z, 0.06, FELT[2], sag);
  for (const s of [1, -1]) for (const z of [-1.7, -0.5, 0.7, 1.9]) {
    for (let i = 0; i < 5; i++) { const [xa, ya] = at(i / 5), [xb, yb] = at((i + 1) / 5); beam(b, [s * xa, ya + 0.15, z], [s * xb, yb + 0.15, z], 0.025, ROPE, 4); }
    const [x, y] = at(0); beam(b, [s * x, y + 0.1, z], [s * 1.28, deck - 0.05, z], 0.018, ROPE, 3);
  }
  const ridge = top - 0.08 + rise;
  b.limb([[0, ridge, -2.7], [0, ridge + 0.04, 0], [0, ridge, 2.5]].map(p => p as Point), [0.07, 0.08, 0.08], DARK, 6);
  // One horse's head, at the front, where the ridge pole ends.
  b.limb([[0, ridge - 0.05, 2.35], [0, ridge + 0.25, 2.75], [0, ridge + 0.62, 2.8]], [0.1, 0.11, 0.09], DARK, 7);
  b.limb([[0, ridge + 0.6, 2.72], [0, ridge + 0.63, 2.92], [0, ridge + 0.5, 3.2]], [0.11, 0.1, 0.05], DARK, 7);
  for (const e of [1, -1]) b.limb([[e * 0.05, ridge + 0.66, 2.74], [e * 0.07, ridge + 0.86, 2.72]], [0.04, 0.01], DARK, 5);
  curtain(b, 0, deck, front + 0.05, 1.1, H + 0.55, [RED, CREAM, BLUE]);
  for (let i = 0; i < 3; i++) b.box(0, 0.2 + i * 0.27, 2.95 - i * 0.24, 0.85, 0.06, 0.24, TIMBER, false);
  for (const s of [1, -1]) beam(b, [s * 0.42, 0, 3.05], [s * 0.42, 0.95, 2.2], 0.045, DARK);
  for (const s of [1, -1]) beam(b, [s * 0.8, 0.85, -2.1], [s * 0.35, 0.1, -4.9], 0.07, TIMBER, 6);
  beam(b, [-0.9, 0.15, -4.8], [0.9, 0.15, -4.8], 0.06, DARK, 6);
  // The awning, off one side on two poles, with rugs, a saddle and rolled felt beneath.
  const hang = (u: number, v: number): Point => [1.55 + v * 2.6, 2.0 + 0.12 * v - Math.sin(v * Math.PI) * 0.28, -1.9 + u * 3.8];
  if (awning) for (let i = 0; i < 4; i++) b.loft(Array.from({ length: 6 }, (_, v) => [0, 1, 2].map(k => hang((i + k / 2) / 4, v / 5))), FELT[(i * 3) % 4], 0.07);
  if (awning) b.loft([0, 0.5, 1].map(v => [0, 0.5, 1].map(u => { const [x, y, z] = hang(0.32 + u * 0.2, 0.3 + v * 0.3); return [x, y + 0.02, z] as Point; })), BLUE, 0.05); // a patch
  if (awning) for (const u of [0, 1]) { const [x, y, z] = hang(u, 1); b.limb([[x + 0.1, 0, z], [x, y + 0.55, z]], [0.05, 0.035], TIMBER, 6); b.rock(x, y + 0.6, z, 0.06, 0.09, 0.06, RED, 0, 0); beam(b, [x, y, z], [x + 1.1, 0, z + (u ? 0.4 : -0.4)], 0.014, ROPE, 3); }
  for (const [x, z, w, d, hex] of [[2.6, 0.3, 1.5, 2.3, RED], [3.0, -1.1, 1.3, 1.1, '#8a7a5a']] as const) { b.box(x, 0, z, w, 0.04, d, hex, false); b.box(x, 0.02, z, w * 0.7, 0.04, d * 0.75, CREAM, false).box(x, 0.04, z, w * 0.5, 0.04, d * 0.55, hex, false); }
  for (const [x, y, z, hex] of [[2.0, 0.2, -1.4, CREAM], [2.0, 0.2, -1.0, BLUE], [2.0, 0.52, -1.2, FELT[3]]] as const) b.posed([x, y, z], [0, 0, Math.PI / 2], () => b.drum(0, -0.45, 0, 0.19, 0.19, 0.9, hex, 9));
  b.box(-2.6, 0, 3.6, 1.0, 0.42, 0.55, TIMBER).box(-2.6, 0.4, 3.6, 1.05, 0.06, 0.6, RED, false);
  // One pole with two streamers, and the fire.
  b.limb([[-2.2, -0.4, 1.2], [-2.2, 2.6, 1.2], [-2.2, 5.0, 1.2]], [0.08, 0.06, 0.04], TIMBER, 7);
  for (let k = 0; k < 2; k++) b.loft(Array.from({ length: 8 }, (_, i): Point[] => { const t = i / 7, y = 4.9 - k * 0.28, sway = Math.sin(t * 6 + k) * 0.1; return [[-2.2 + t * 1.5, y - t * t * 0.6 + sway, 1.2 + sway], [-2.2 + t * 1.5, y - 0.17 - t * t * 0.55 + sway, 1.2 + sway]]; }), [RED, CREAM][k], 0.05);
  hearth(b, -0.9, 5.0);
  return { chimneys: [[-0.9, 0.5, 5.0]], size: { width: 8, height: 5 }, stand: [{ at: [0.9, 0, 4.6], facing: -0.2 }, { at: [2.1, 0, 4.4], facing: -0.7 }], seat: { at: [-2.6, 0, 3.88], facing: 0.5 }, way: [[0, 0, 3.4], [0, deck, 2.2], [0, deck, front - 0.3]] };
}

// ── Lethmari ──────────────────────────────────────────────────────────────────
// A low hut of bundled reed on a driftwood deck, with paint only where it counts.
function lethmari(b: Builder, { reed: REED = ['#b9a468', '#a9945c', '#c4b079', '#9a8652'], paint: [CORAL, TEAL] = ['#d9694a', '#2f8a8c'], steep = 1.7, net = true, fish = true }: Variation = {}): Plan {
  const DRIFT = ['#8d8478', '#7d7468', '#9a9184'], TRIM = '#eadfc0', NET = '#c9bd9a';
  const deck = 1.0, W = 3.0, D = 3.4, z0 = -1.1, H = 1.55;
  // Posts that are just the trunks that washed up, none straight.
  for (const x of [-2.1, 0, 2.1]) for (const z of [-2.8, -0.4, 2.4]) {
    const lx = b.random(-0.22, 0.22), lz = b.random(-0.18, 0.18), up = b.random() < 0.35 ? 0.5 : 0.04;
    b.limb([[x + lx * 2, -4, z + lz * 2], [x - lx * 0.6, 0.1, z + lz], [x, deck + up, z]], [0.15, 0.12, 0.1], pickFrom(b, DRIFT), 7, 0.15);
  }
  for (let i = 0; i < 21; i++) b.box(b.random(-0.18, 0.18), deck - 0.08 + b.random(0, 0.03), -2.95 + i * 0.28, b.random(4.4, 4.95), 0.08, 0.24, pickFrom(b, DRIFT), false);
  // Walls of reeds in upright bundles, tied in two places.
  b.box(0, deck, z0, W - 0.1, H, D - 0.1, REED[3]);
  const reeds = (long: number, x: number, z: number, turn: number, gap?: [number, number]) => b.posed([x, deck, z], [0, turn, 0], () => {
    const n = Math.round(long / 0.2);
    for (let i = 0; i <= n; i++) {
      const u = -long / 2 + long * i / n;
      if (gap && u > gap[0] && u < gap[1]) continue;
      b.limb([[u, 0, 0], [u, H * 0.5, 0.02], [u + b.random(-0.02, 0.02), H + 0.1, 0]], [0.1, 0.11, 0.1], pickFrom(b, REED), 5);
    }
    for (const y of [0.4, 1.15]) for (const [p, q] of gap ? [[-long / 2, gap[0]], [gap[1], long / 2]] : [[-long / 2, long / 2]]) beam(b, [p, y, 0.11], [q, y, 0.11], 0.022, '#6f5f3c', 4);
  });
  const front = z0 + D / 2;
  reeds(W, 0, front, 0, [-1.05, 0.0]); reeds(W, 0, z0 - D / 2, Math.PI); reeds(D, W / 2, z0, Math.PI / 2); reeds(D, -W / 2, z0, -Math.PI / 2);
  // Their one good door.
  b.box(-0.52, deck, front + 0.06, 0.94, 1.6, 0.08, TRIM, false).box(-0.52, deck, front + 0.1, 0.76, 1.5, 0.07, CORAL, false);
  b.rock(-0.52, deck + 1.0, front + 0.15, 0.22, 0.09, 0.025, TRIM, 0, 1).add(new THREE.ConeGeometry(0.1, 0.16, 3).rotateZ(-Math.PI / 2).translate(-0.8, deck + 1.0, front + 0.15), TRIM);
  shutter(b, 0.78, deck + 0.6, front + 0.12, 0.6, 0.45, DRIFT[1]);
  // Deep shaggy thatch, drooping at the eaves.
  const top = deck + H, rise = steep;
  roof(b, { w: W, d: D, y: top - 0.22, rise, over: 0.5, rows: 4, pieces: 7, hexes: REED, sag: 0.92, z: z0, thick: 0.3 });
  for (const s of [1, -1]) gable(b, W, top, rise - 0.32, z0 + s * (D / 2 - 0.03), 0.1, REED[1], 0.92);
  b.posed([0, top + rise - 0.06, z0], [Math.PI / 2, 0, 0], () => b.drum(0, -2.15, 0, 0.23, 0.23, 4.3, '#86734a', 8));
  for (const s of [1, -1]) for (let i = 0; i < 15; i++) { const z = z0 - 2.0 + i * 0.29; b.limb([[s * 1.95, top - 0.12, z], [s * b.random(2.1, 2.25), top - b.random(0.32, 0.48), z]], [0.1, 0.015], pickFrom(b, REED), 4); }
  // A crooked pole with a clay lamp, a ladder, and the net.
  b.limb([[2.1, deck, 2.3], [2.2, deck + 1.1, 2.3], [2.0, deck + 1.85, 2.35], [1.7, deck + 1.95, 2.4]], [0.07, 0.06, 0.045, 0.03], DRIFT[0], 6);
  beam(b, [1.72, deck + 1.95, 2.4], [1.72, deck + 1.7, 2.4], 0.01, NET, 3);
  b.drum(1.72, deck + 1.48, 2.4, 0.07, 0.11, 0.14, '#a55b3c', 8).rock(1.72, deck + 1.67, 2.4, 0.045, 0.08, 0.045, '#ffcf7a', 0, 0);
  b.light([1.72, deck + 1.68, 2.4], 2, '#ffb35a');
  for (const s of [0.22, -0.22]) beam(b, [2.68, -1.2, 0.2 + s], [2.46, deck + 0.35, 0.2 + s], 0.04, DRIFT[1]);
  for (let i = 0; i < 5; i++) beam(b, [2.64 - i * 0.032, -0.6 + i * 0.34, -0.04], [2.64 - i * 0.032, -0.6 + i * 0.34, 0.44], 0.028, DRIFT[2]);
  if (net) for (const z of [0.6, 2.4]) b.limb([[-2.3, deck - 0.1, z], [-2.34, deck + 1.3, z]], [0.06, 0.045], DRIFT[1], 6);
  if (net) beam(b, [-2.34, deck + 1.25, 0.5], [-2.34, deck + 1.25, 2.5], 0.03, DRIFT[2]);
  if (net) for (let i = 0; i <= 9; i++) beam(b, [-2.35, deck + 1.22, 0.6 + i * 0.2], [-2.5, 0.35 + Math.sin(i) * 0.06, 0.55 + i * 0.21], 0.01, NET, 3);
  if (net) for (let i = 0; i < 7; i++) beam(b, [-2.48 + i * 0.02, 0.5 + i * 0.27, 0.58], [-2.48 + i * 0.02, 0.5 + i * 0.27, 2.42], 0.01, NET, 3);
  if (net) for (let i = 0; i < 5; i++) b.rock(-2.5, 0.33, 0.65 + i * 0.42, 0.07, 0.07, 0.07, '#b98d4e', 0, 1);
  // Fish drying on a line, and a basket.
  if (fish) beam(b, [1.75, deck + 1.3, 1.0], [2.15, deck + 1.35, 2.25], 0.012, NET, 3);
  if (fish) for (let i = 0; i < 5; i++) b.rock(1.82 + i * 0.07, deck + 1.1, 1.2 + i * 0.22, 0.025, 0.2, 0.06, '#8f7a5e', 0.05, 1);
  b.drum(-1.6, deck, 1.1, 0.2, 0.28, 0.32, '#a08450', 9);
  // The boat, the best-kept thing they own.
  canoe(b, 3.25, -0.3, 4.8, TEAL, TRIM);
  beam(b, [2.15, 0.9, 1.0], [2.8, 0.36, 1.1], 0.018, NET, 3);
  b.posed([0.95, deck, front + 0.45], [0, 0, 0], () => { b.box(0, 0.34, 0, 1.1, 0.08, 0.36, DRIFT[0]); for (const s of [1, -1]) b.rock(s * 0.42, 0.16, 0, 0.12, 0.18, 0.15, DRIFT[1], 0.15, 0); });
  return { water: true, deck: { z: -0.15, w: 4.7, d: 5.7, y: deck + 0.02 }, chimneys: [[0, top + rise + 0.1, z0 - 1.6]], size: { width: 7, height: 4.6 }, stand: [{ at: [-1.3, deck + 0.02, 2.0], facing: 0.4 }, { at: [-0.1, deck + 0.02, 2.15], facing: -0.5 }], seat: { at: [0.95, deck + 0.02, front + 0.66], facing: 0 }, way: [[-0.52, deck + 0.02, front + 1.1], [-0.52, deck + 0.02, front - 0.3]] };
}

// ── Brennoi ───────────────────────────────────────────────────────────────────
// Low, of rough logs, under a roof of living turf, with one carved gable.
function brennoi(b: Builder, { army = 'empire', turf: TURF = ['#5f7a38', '#6d8540', '#56703a', '#7a8a48', '#66713f'], bloom = '#e6d9a0', hives = true }: Variation = {}): Plan {
  const LOG = ['#6b4f36', '#5f4630', '#755a3e'], DARK = '#3f2f22', CARVED = '#a0713f', EARTH = '#4f4030';
  const W = 4.6, D = 5.4, H = 1.15, rise = 2.9, sag = 1.06;
  b.box(0, -0.3, 0, W - 0.2, H + 0.3, D - 0.2, DARK);
  const r = 0.16;
  for (let i = 0; i < 4; i++) {
    const y = 0.14 + i * r * 1.85;
    for (const s of [1, -1]) {
      b.limb([[s * W / 2, y, -D / 2 - 0.3], [s * W / 2, y, 0], [s * W / 2, y, D / 2 + b.random(0.2, 0.4)]].map(p => p as Point), [r, r * 1.05, r * 0.95], pickFrom(b, LOG), 7, 0.08);
      b.posed([0, y + r * 0.9, s * D / 2], [0, 0, Math.PI / 2], () => b.drum(0, -W / 2 - 0.3, 0, r, r, W + 0.6, pickFrom(b, LOG), 7));
    }
  }
  // The turf, thick and uneven, on a lip of bark, with grass growing out of it.
  const at = roof(b, { w: W, d: D, y: H - 0.3, rise: rise + 0.3, over: 0.55, rows: 7, pieces: 8, hexes: TURF, sag, thick: 0.24 });
  roof(b, { w: W, d: D, y: H - 0.42, rise: rise + 0.3, over: 0.62, rows: 3, pieces: 3, hexes: [EARTH, DARK], sag, thick: 0.1 });
  for (let i = 0; i < 150; i++) {
    const s = i % 2 ? 1 : -1, t = b.random(0, 0.98), [x, y] = at(t), z = b.random(-D / 2 - 0.3, D / 2 + 0.3), lean = s * b.random(0.02, 0.14), tall = b.random(0.14, 0.36);
    b.limb([[s * x, y + 0.2, z], [s * x + lean, y + 0.26 + tall, z + b.random(-0.06, 0.06)]], [0.035, 0.004], pickFrom(b, TURF), 3);
    if (i % 6 === 0) b.rock(s * x + lean, y + 0.28 + tall, z, 0.055, 0.04, 0.055, bloom, 0, 0);
  }
  b.wall(0, 0, W + 0.7, D + 0.2, 3); // the roof comes down further than the walls
  for (const s of [1, -1]) {
    const z = s * (D / 2 - 0.08);
    gable(b, W - 0.1, H, rise - 0.15, z, 0.14, LOG[1], sag);
    for (let i = -6; i <= 6; i++) { const x = i * 0.34, tall = (rise - 0.3) * (1 - Math.abs(x) / (W / 2)) ** sag; if (tall > 0.15) b.box(x, H, z + s * 0.09, 0.3, tall, 0.07, pickFrom(b, LOG), false); }
  }
  // The one carved gable, over the door.
  for (const e of [1, -1]) {
    const z = D / 2 + 0.42 + e * 0.05;
    const pts = [0, 0.33, 0.66, 1].map((t): Point => { const [x, y] = at(t); return [e * x, y + 0.12, z]; });
    pts.push([-e * 0.28, H + rise + 0.55, z], [-e * 0.42, H + rise + 0.92, z]);
    b.limb(pts, [0.11, 0.11, 0.11, 0.12, 0.12, 0.12], CARVED, 6);
    b.limb([[-e * 0.4, H + rise + 0.97, z], [-e * 0.62, H + rise + 1.05, z], [-e * 0.9, H + rise + 0.9, z]], [0.15, 0.13, 0.05], CARVED, 6);
    b.limb([[-e * 0.4, H + rise + 1.05, z], [-e * 0.26, H + rise + 1.32, z]], [0.055, 0.01], CARVED, 5);
  }
  const front = D / 2 + 0.16;
  b.box(0, 0, front, 1.2, 1.85, 0.12, CARVED, false).box(0, 0, front + 0.05, 0.96, 1.72, 0.1, DARK, false);
  for (let i = -1; i <= 1; i++) b.box(i * 0.3, 0.02, front + 0.11, 0.27, 1.66, 0.03, pickFrom(b, LOG), false);
  for (let i = 0; i < 20; i++) { const a = i * 0.45, q = 0.06 + i * 0.013; b.rock(Math.cos(a) * q, 2.3 + Math.sin(a) * q * 0.85, front - 0.02, 0.04, 0.04, 0.05, CARVED, 0.05, 0); }
  shutter(b, 1.35, 0.62, front, 0.48, 0.4, LOG[2]);
  shield(b, [-1.3, 1.2, front + 0.06], 0, army, 0.85, army === 'empire' ? 0.2 : 0.12);
  b.box(0, H + rise + 0.02, -0.9, 0.7, 0.3, 0.8, DARK, false).box(0, H + rise + 0.42, -0.9, 1.0, 0.08, 1.1, LOG[1], false); // the smoke hole, under a board
  // A leaning post hung with bells, firewood, hives and a log to sit on.
  b.limb([[3.3, -0.5, 4.2], [3.2, 2.4, 4.2]], [0.11, 0.08], LOG[0], 6);
  beam(b, [3.35, 2.25, 4.2], [2.2, 2.5, 4.2], 0.055, LOG[0]);
  for (const [x, drop, q] of [[2.8, 0.42, 0.09], [2.5, 0.68, 0.11], [2.28, 0.36, 0.08]]) { beam(b, [x, 2.4, 4.2], [x, 2.45 - drop, 4.2], 0.01, DARK, 3); b.limb([[x, 2.45 - drop - q * 2, 4.2], [x, 2.45 - drop - q, 4.2], [x, 2.45 - drop, 4.2]], [q, q * 0.7, q * 0.45], '#8a7a4a', 8); }
  for (let k = 0; k < 4; k++) for (let i = 0; i < 8 - k; i++) b.posed([-3.05, 0.12 + k * 0.2, 1.9 - i * 0.25 - k * 0.12], [0, 0, Math.PI / 2], () => b.drum(0, -0.32, 0, 0.12, 0.12, 0.64, pickFrom(b, ['#7a5a3c', '#8b6a48']), 7));
  b.wall(-3.05, 1, 0.7, 2.2, 0.9).wall(3.3, 4.2, 0.2, 0.2, 2.4);
  if (hives) b.wall(3.5, 0.5, 0.7, 1.7, 0.9);
  if (hives) for (const z of [0, 1.0]) { b.drum(3.5, 0, z, 0.3, 0.3, 0.3, LOG[1], 8); for (let k = 0; k < 4; k++) b.drum(3.5, 0.3 + k * 0.15, z, [0.29, 0.29, 0.24, 0.15][k], [0.29, 0.24, 0.15, 0.03][k], 0.16, k % 2 ? '#c7a55c' : '#bb974e', 9); }
  b.posed([-2.0, 0.23, 4.3], [0, 0.25, Math.PI / 2], () => b.drum(0, -0.95, 0, 0.23, 0.21, 1.9, LOG[0], 9));
  return { chimneys: [[0, H + rise + 0.35, -0.9]], size: { width: 8, height: 5.2 }, stand: [{ at: [0.4, 0, 4.7], facing: 0.1 }, { at: [1.6, 0, 4.8], facing: -0.6 }], seat: { at: [-1.95, 0, 4.6], facing: 0.3 }, way: [[0, 0, 4], [0, 0, front - 0.3]] };
}

const HOMES: Record<NationId, (b: Builder, v?: Variation) => Plan> = { aurenni, hargan, lethmari, brennoi };

export function buildHumbleHome(nation: NationId, v: Variation = {}): Home {
  const b = new Builder(`humble-${nation}${v.seed ?? ''}`), plan = HOMES[nation](b, v);
  return { ...plan, model: b.build() };
}
