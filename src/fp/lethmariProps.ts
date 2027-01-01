// What's in a Lethmari village, each drawn in its own place from lethmariPlan.ts:
// facing +z, its middle at the origin, the water's surface at y = 0. What can be
// walked on comes back as planks, in the same frame, for the village to lay, and
// where smoke rises from, as Waterside's decks and smoke are kept in the village.

import * as THREE from 'three';
import { beam, gable, jar, canoe, roof } from './homeShapes';
import { hearth } from './humbleHomes';
import { RAFT, STREET, type Trade } from './lethmariPlan';
import { OLD_BUFF, OLD_PALE, fallenStones, masonry, oldStone, stack } from './masonry';
import { Builder, type Point } from './modelBuilder';
import type { Act } from './peopleMotion';
import { GLASS } from './peopleShapes';
import { drawTree } from './trees';
import { blanket, eels, net, peltRack, traps } from './villageProps';

export const CORAL = '#d9694a', TEAL = '#2f8a8c', CREAM = '#eadfc0', OCHRE = '#d9a441', PLUM = '#8f4a5c', BLUE = '#4a6fa0';
const POST = '#5d4c3a', BOARD = ['#8d8478', '#7d7468', '#9a9184'], REED = ['#b9a468', '#a9945c', '#c4b079', '#9a8652'];

// Something to stand on, from one point to another, w wide, rising from y0 to y1; and where smoke rises.
export interface Plank { from: [number, number]; to: [number, number]; w: number; y0: number; y1?: number }
export interface Drawn { planks: Plank[]; smoke: { at: Point; tall: number }[] }
export interface Hand { role: string; x: number; z: number; facing: number; act: Act; woman?: boolean; dye?: number }
const none = (): Drawn => ({ planks: [], smoke: [] });
const stone = oldStone;

// ── The raft ─────────────────────────────────────────────────────────────────

export const COVERS = { sail: sail, thatch: thatched, cloths: cloths };
// Where people are aboard, in the raft's own frame.
export const ABOARD = { trader: [0.3, 6.8], keeper: [0.4, -6.9], cook: [0, 5.4], eating: [[-1.4, 1, true], [-2.8, 1, false], [-3.5, -1, true], [-1.9, -1, false]] as const };
const MAST = 1, YARD = 4.8, AFT = -6.6;

// The great raft every village keeps, of the kind their forebears carried goods
// on, and which their legend says each village began with: whole trunks side by side,
// poles lashed across them, and a floor of split logs over those, the size of a
// hall. The street is to its -x, and its table is shaded by `cover`.
export function raft(b: Builder, cover: keyof typeof COVERS): Drawn {
  const { long, half, deck, off } = RAFT, bow = long / 2, stern = -long / 2, drawn = none();
  const LOGS = ['#6f5f4a', '#625442', '#7a6a52', '#685a46'], ROPE = '#8f8160';
  const GAPS = RAFT.gangways.map(z => [z - 0.95, z + 0.95]), open = (z: number, s: number) => s < 0 && GAPS.some(([a, c]) => z > a && z < c);
  // The trunks, their ends uneven, half in the water.
  const n = 9;
  for (let i = 0; i < n; i++) {
    const x = -half + 0.36 + i * (2 * half - 0.72) / (n - 1), r = b.random(0.33, 0.39), z0 = stern - b.random(-0.2, 0.6), z1 = bow + b.random(-0.2, 0.6);
    b.limb([[x, 0.02, z0], [x, 0.04, (z0 + z1) / 2], [x, 0.02, z1]], [r * 0.92, r, r * 0.9], LOGS[i % 4], 9);
    for (const z of [z0, z1]) b.posed([x, 0.02, z], [Math.PI / 2, 0, 0], () => b.drum(0, -0.01, 0, r * 0.88, r * 0.88, 0.02, '#a8946e', 9));
  }
  // Poles across, lashed to the outer trunks, and the floor laid over them.
  for (let z = stern + 0.5; z < bow - 0.2; z += 1.5) {
    b.limb([[-half - 0.3, 0.5, z], [half + 0.3, 0.5, z + b.random(-0.06, 0.06)]], [0.14, 0.13], LOGS[Math.floor(b.random(0, 4))], 7);
    for (const s of [1, -1]) b.rock(s * (half - 0.36), 0.48, z, 0.16, 0.14, 0.18, ROPE, 0, 1);
  }
  // The floor stops short of the outer trunks and their ends, which show beyond it.
  const edge = half - 0.5, aft = stern + 0.9, fore = bow - 0.7;
  for (let z = aft; z < fore; z += 0.34) b.box(b.random(-0.06, 0.06), deck - 0.08 + b.random(0, 0.02), z + 0.17, 2 * edge + 0.1 - b.random(0, 0.25), 0.08, 0.3, ['#94897a', '#887d6e', '#a0957f'][Math.floor(b.random(0, 3))], false);
  drawn.planks.push({ from: [0, aft + 0.1], to: [0, fore - 0.1], w: 2 * edge - 0.2, y0: deck });
  // A rail of poles round it, painted, but where you come aboard.
  const rail = (from: Point, to: Point, hex: string) => { beam(b, from, to, 0.045, hex, 6); };
  for (const s of [1, -1]) {
    const x = s * edge;
    for (let z = aft; z <= fore + 0.01; z += (fore - aft) / 12) if (!open(z, s)) b.limb([[x, deck - 0.05, z], [x, deck + 1.0, z]], [0.06, 0.05], POST, 6);
    let z0 = aft;
    for (const [a, c] of [...(s < 0 ? GAPS : []).sort((p, q) => p[0] - q[0]), [fore, bow]]) {
      for (const y of [0.55, 0.95]) rail([x, deck + y, z0], [x, deck + y, a], y > 0.9 ? (s > 0 ? TEAL : CORAL) : POST);
      b.solid.push({ x, z: (z0 + a) / 2, w: 0.25, d: a - z0, y0: -1, y1: deck + 1 });
      z0 = c;
    }
  }
  for (const z of [aft, fore]) {
    for (const y of [0.55, 0.95]) rail([-edge, deck + y, z], [edge, deck + y, z], y > 0.9 ? OCHRE : POST);
    b.solid.push({ x: 0, z, w: 2 * edge, d: 0.25, y0: -1, y1: deck + 1 });
  }
  // A plank from the street to each gap.
  for (const z of RAFT.gangways) {
    const from = -off + 1, to = -edge + 0.3;
    drawn.planks.push({ from: [from, z], to: [to, z], w: 1.3, y0: STREET, y1: deck });
    for (const s of [-0.43, 0, 0.43]) b.posed([(from + to) / 2, (STREET + deck) / 2 + 0.02, z + s], [0, 0, Math.atan2(deck - STREET, to - from)], () => b.box(0, -0.06, 0, to - from + 0.4, 0.07, 0.4, BOARD[s ? 0 : 2], false));
  }
  // The steering sweep, shipped on its crutch, blade up out of the water.
  const cr = aft + 0.4;
  for (const t of [1, -1]) b.limb([[t * 0.1, deck, cr], [t * 0.12, deck + 1.1, cr], [t * 0.25, deck + 1.4, cr]], [0.07, 0.06, 0.04], POST, 6);
  b.wall(0, cr, 0.35, 0.35, deck + 1.4);
  const grip: Point = [0.5, deck + 1.75, cr + 2], rest: Point = [0, deck + 1.2, cr], tip: Point = [-0.55, deck + 0.6, cr - 2.2];
  b.limb([grip, rest, tip], [0.06, 0.07, 0.06], '#8d8478', 7);
  b.posed(tip, [-Math.atan2(rest[1] - tip[1], rest[2] - tip[2]), Math.atan2(rest[0] - tip[0], rest[2] - tip[2]), 0], () => b.box(0, -0.03, -0.45, 0.45, 0.06, 1.3, '#8d8478', false));
  // A post carved as a goose's neck, for luck.
  const gx = -2.2, gz = stern + 1.2, gy = deck - 1.6;
  b.limb([[gx, gy + 1.6, gz + 0.5], [gx, gy + 3.4, gz - 0.2], [gx, gy + 5.1, gz - 0.5], [gx, gy + 6.3, gz - 0.1], [gx, gy + 6.5, gz + 0.35]], [0.3, 0.26, 0.2, 0.17, 0.21], '#b7ab92', 10);
  b.rock(gx, gy + 6.5, gz + 0.25, 0.21, 0.23, 0.38, '#b7ab92', 0, 1).posed([gx, gy + 6.4, gz + 0.55], [Math.PI / 2 + 0.3, 0, 0], () => b.limb([[0, 0, 0], [0, 0.35, 0], [0, 0.75, 0]], [0.16, 0.12, 0.04], '#c9a13e', 8));
  for (const y of [4.3, 4.6]) b.limb([[gx, gy + y, gz - 0.42], [gx, gy + y + 0.14, gz - 0.45]], [0.25, 0.23], '#c9a13e', 10);
  for (const s of [1, -1]) b.rock(gx + s * 0.19, gy + 6.6, gz + 0.4, 0.04, 0.06, 0.06, '#1b1814', 0, 0);
  b.wall(gx, gz + 0.3, 0.6, 0.6, gy + 6.6);

  // Where the beads are kept: a cabin of boards on the raft.
  const cz = -9.3, front = cz + 1.75;
  b.box(0, deck, cz, 3.4, 2.15, 3.3, '#3b7f83');
  for (let i = 0; i <= 10; i++) for (const s of [1, -1]) b.box(s * 1.72, deck, cz - 1.6 + i * 0.32, 0.06, 2.15, 0.28, ['#3f8f95', '#39848c', '#4a9a9c'][i % 3], false);
  for (const s of [1, -1]) b.box(s * 1.68, deck, front - 0.05, 0.2, 2.2, 0.2, CREAM, false);
  b.box(0, deck + 2.1, front - 0.02, 3.6, 0.22, 0.2, CREAM, false);
  for (let i = 0; i < 9; i++) { const a = (i / 8 - 0.5) * 1.5; b.posed([Math.sin(a) * 2.75, deck + 1.0 + Math.cos(a) * 1.75, cz + 0.1], [0, 0, -a * 0.75], () => b.box(0, 0, 0, 0.58, 0.09, 4.2, i % 2 ? CORAL : '#c25c40', false)); }
  b.add(new THREE.BoxGeometry(3.1, 1.95, 0.06).translate(0, deck + 1.05, front - 0.1), '#e0a052', 0.05, 0.55);
  b.light([0, deck + 1.5, front + 0.1], 2.4, '#ffb35a');
  for (let i = 0; i < 17; i++) { // their history: people, places, events, even instructions, in patterns only elders can read
    const bx = -1.5 + i * 0.1875, gap = Math.abs(i - 8) < 2, many = gap ? 6 : 20 - (i * 7) % 5;
    for (let k = 0; k < many; k++) b.rock(bx, deck + 2.02 - k * 0.088, front + 0.02 + (i % 2) * 0.05, 0.034, 0.038, 0.034, GLASS[(i * 3 + Math.floor(k / 2) * 2 + k) % 5], 0, 0);
  }

  // The mast's stump, and strings of glass floats from its head.
  b.limb([[0, deck, MAST], [0, 4, MAST], [0, 7.6, MAST]], [0.24, 0.2, 0.14], '#7d7468', 10); b.wall(0, MAST, 0.45, 0.45, 5);
  const string = (from: Point, to: Point, sag: number) => {
    const along = Math.hypot(...from.map((v, i) => to[i] - v)), m = Math.round(along / 0.55), p = (t: number) => from.map((v, i) => v + (to[i] - v) * t - (i === 1 ? Math.sin(t * Math.PI) * sag : 0)) as Point;
    b.limb(Array.from({ length: 9 }, (_, i) => p(i / 8)), Array(9).fill(0.012), '#c9bd9a', 3);
    for (let i = 1; i < m; i++) { const [px, py, pz] = p(i / m); b.blob(px, py - 0.1, pz, 0.09, 0.09, GLASS[(i * 2) % 5], 0.3); }
  };
  string([0, 7.4, MAST], [0, 3.6, bow + 0.3], 0.9); string([0, 7.4, MAST], [0, 5.1, stern - 0.9], 0.9);
  COVERS[cover](b);

  // A long table, and the fire, on a bed of clay.
  b.box(0, deck + 0.7, -2.6, 0.95, 0.08, 4.4, BOARD[0]);
  for (const z of [-4.2, -1]) b.box(0, deck, z, 0.7, 0.7, 0.14, POST, false);
  for (const s of [1, -1]) b.box(s * 1.0, deck + 0.4, -2.6, 0.36, 0.08, 4.2, BOARD[1]).box(s * 1.0, deck, -4.2, 0.3, 0.4, 0.12, POST, false).box(s * 1.0, deck, -1, 0.3, 0.4, 0.12, POST, false);
  for (let i = 0; i < 6; i++) b.drum(i % 2 ? 0.27 : -0.27, deck + 0.78, -4.3 + i * 0.68, 0.08, 0.13, 0.06, i % 3 ? '#c98a5c' : TEAL, 9);
  b.drum(0, deck + 0.78, -2.2, 0.22, 0.3, 0.08, '#a08450', 10); for (let i = 0; i < 4; i++) b.limb([[-0.2 + i * 0.12, deck + 0.89, -2.4], [-0.16 + i * 0.1, deck + 0.9, -2.2], [-0.2 + i * 0.12, deck + 0.89, -1.98]], [0.02, 0.04, 0.01], '#6b4c2e', 5);
  b.box(0, deck, 4.1, 1.7, 0.12, 1.6, '#a5765a');
  hearth(b, 0, 4.1, deck + 0.12);
  for (const s of [1, -1]) b.limb([[s * 0.95, deck, 4.1], [s * 0.95, deck + 1.35, 4.1]], [0.05, 0.04], POST, 6);
  beam(b, [-1.1, deck + 1.28, 4.1], [1.1, deck + 1.28, 4.1], 0.03, '#34302d');
  for (let i = 0; i < 6; i++) b.rock(-0.65 + i * 0.26, deck + 1.02, 4.1, 0.035, 0.2, 0.08, i % 2 ? '#b98a5a' : '#a3744a', 0.05, 1); // fish
  drawn.smoke.push({ at: [0, deck + 1.1, 4.1], tall: 15 });

  // The trader's pitch, in the bow, where you come aboard.
  b.posed([0, deck, 0], [0, 0, 0], () => blanket(b, 0.3, 8.5, [TEAL, CREAM]));
  b.box(0.3, deck, 6.65, 1.1, 0.46, 0.5, '#8b7453');
  for (const [dx, dz, s, hex] of [[2.1, 7.2, 1.2, '#b86b45'], [2.2, 6.4, 1.0, '#4a3a30'], [1.7, 6.6, 0.8, '#c98a5c']] as const) jar(b, dx, deck, dz, s, hex);
  b.box(2.35, deck, 5.3, 0.8, 0.6, 0.7, BOARD[1]).box(2.3, deck + 0.6, 5.35, 0.6, 0.45, 0.55, BOARD[2]);
  return drawn;
}

// An old sail on a yard across the mast, hung back to two poles over the table.
function sail(b: Builder) {
  const hung = (a: number, c: number): Point => [(a - 0.5) * 5.4, YARD - c * 1.35 - Math.sin(c * Math.PI) * 0.25 - Math.sin(a * Math.PI) * 0.22 * (0.3 + c * 0.7), MAST + c * (AFT - MAST)];
  b.limb([[-3, YARD + 0.02, MAST], [0, YARD + 0.08, MAST], [3, YARD + 0.02, MAST]], [0.07, 0.09, 0.07], POST, 7);
  const CLOTH = ['#e6dcc2', '#ddd1b3', '#e6dcc2', TEAL, '#ddd1b3', '#e6dcc2', CORAL, '#ddd1b3'];
  for (let i = 0; i < 6; i++) for (let k = 0; k < 4; k++) b.loft([0, 0.5, 1].map(c => [0, 0.5, 1].map(a => hung((i + a) / 6, (k + c) / 4))), CLOTH[(i * 3 + k * 5) % 8], 0.04);
  for (const a of [0, 1]) { const [px, py, pz] = hung(a, 1); b.limb([[px, RAFT.deck - 0.2, pz], [px, py + 0.25, pz]], [0.07, 0.055], POST, 6); }
}

// A roof of reed on four posts, like a hut's with no walls.
function thatched(b: Builder) {
  const { deck } = RAFT, y = deck + 2.3;
  for (const x of [-2.1, 2.1]) for (const z of [-6.3, 0.2]) { b.limb([[x, deck, z], [x * 0.98, y + 0.1, z]], [0.08, 0.065], POST, 6); b.wall(x, z, 0.2, 0.2, y); }
  for (const x of [-2.1, 2.1]) beam(b, [x, y + 0.05, -6.5], [x, y + 0.05, 0.4], 0.06, POST);
  roof(b, { w: 4.2, d: 6.6, y, rise: 1.25, over: 0.4, rows: 4, pieces: 8, hexes: REED, sag: 0.92, z: -3.05, thick: 0.28 });
  b.posed([0, y + 1.2, -3.05], [Math.PI / 2, 0, 0], () => b.drum(0, -3.6, 0, 0.2, 0.2, 7.2, '#86734a', 8));
  for (const s of [1, -1]) for (let i = 0; i < 19; i++) { const z = -6.6 + i * 0.4; b.limb([[s * 2.45, y - 0.05, z], [s * b.random(2.55, 2.7), y - b.random(0.28, 0.42), z]], [0.09, 0.015], REED[i % 4], 4); }
}

// Strips of dyed cloth, from a yard across the mast back to a pole at each corner, with sky between them.
function cloths(b: Builder) {
  const HUES = [CORAL, OCHRE, TEAL, CREAM, PLUM, BLUE, CORAL];
  const hung = (a: number, c: number): Point => [(a - 0.5) * 5.2, YARD - 0.1 - c * 1.5 - Math.sin(c * Math.PI) * 0.35, MAST + c * (AFT - MAST)];
  b.limb([[-2.9, YARD + 0.02, MAST], [0, YARD + 0.08, MAST], [2.9, YARD + 0.02, MAST]], [0.07, 0.09, 0.07], POST, 7);
  for (let i = 0; i < 7; i++) {
    const a0 = (i + 0.12) / 7, a1 = (i + 0.82) / 7;
    b.loft([0, 0.25, 0.5, 0.75, 1].map(c => [a0, a1].map(a => { const [x, y, z] = hung(a, c); return [x, y - Math.sin(c * Math.PI * 2 + i) * 0.04, z] as Point; })), HUES[i], 0.04);
  }
  beam(b, [-2.65, YARD - 1.6, AFT], [2.65, YARD - 1.6, AFT], 0.035, POST);
  for (const x of [-2.65, 2.65]) b.limb([[x, RAFT.deck - 0.2, AFT], [x, YARD - 1.4, AFT]], [0.07, 0.055], POST, 6);
}

// ── What they make ────────────────────────────────────────────────────────────

const deckOnPosts = (b: Builder, w: number, d: number, y: number) => {
  for (let i = 0, n = Math.round(d / 0.295); i < n; i++) b.box(b.random(-0.08, 0.08), y - 0.08 + b.random(0, 0.02), -d / 2 + (i + 0.5) * d / n, w, 0.075, d / n * 0.9, BOARD[i % 3], false);
  for (const px of [-w / 2 + 0.4, 0, w / 2 - 0.4]) for (const pz of [-d / 2 + 0.4, 0, d / 2 - 0.4]) b.limb([[px * 1.05, -3.6, pz], [px, y - 0.05, pz]], [0.14, 0.1], POST, 7, 0.1);
};

// Each trade: drawn in its place, the walk or the path at its front, and those who work there.
export const WORKPLACES: Record<Trade, { draw(b: Builder): Drawn; hands: Hand[] }> = {
  // Beads, from the ancients' windows: they can melt glass, but no longer make it. On a stone footing that was something of theirs.
  glass: {
    draw(b) {
      const y = STREET - 0.03, K = { x: -1, z: -1.1 };
      stack(b, { w: 5.2, d: 5.2, y0: -0.6, y1: y, deep: -4, stone: 1.3 });
      b.rock(K.x, y + 0.1, K.z, 1.1, 1.3, 1.15, '#b0805c', 0.06, 2).limb([[K.x - 0.3, y + 1.1, K.z], [K.x - 0.35, y + 2.1, K.z], [K.x - 0.35, y + 2.5, K.z]], [0.32, 0.22, 0.25], '#a5765a', 9, 0.06, { cap: -0.5 });
      b.add(new THREE.CylinderGeometry(0.34, 0.34, 0.3, 14).rotateZ(Math.PI / 2).translate(K.x + 0.95, y + 0.62, K.z), '#8d6248').add(new THREE.CylinderGeometry(0.24, 0.24, 0.32, 14).rotateZ(Math.PI / 2).translate(K.x + 0.96, y + 0.62, K.z), '#ff9a3c', 0.05, 1);
      b.light([K.x + 1.3, y + 0.65, K.z], 3, '#ff8a3a', true);
      b.wall(K.x, K.z, 1.9, 2, y + 1.4);
      // A bench with rods and bowls of beads, and crates of broken panes.
      b.box(-1.8, y + 0.72, 1.1, 0.7, 0.07, 1.9, BOARD[2]).box(-1.8, y, 1.8, 0.6, 0.72, 0.1, POST, false).box(-1.8, y, 0.4, 0.6, 0.72, 0.1, POST, false);
      GLASS.forEach((hex, i) => {
        b.drum(-1.65, y + 0.79, 1.8 - i * 0.3, 0.07, 0.11, 0.06, '#a08450', 9);
        for (let k = 0; k < 6; k++) b.rock(-1.65 + Math.sin(k * 1.05) * 0.055, y + 0.87, 1.8 - i * 0.3 + Math.cos(k * 1.05) * 0.055, 0.026, 0.026, 0.026, hex, 0, 0);
        beam(b, [-2.0, y + 0.81 + i * 0.012, 1.9 - i * 0.05], [-1.92, y + 0.81 + i * 0.012, 1.1 - i * 0.05], 0.012, hex, 4);
      });
      for (const [cx, cz, hexes] of [[1.9, -2.0, ['#9fc4b6', '#b7d3c4', '#86b3a8']], [0.9, -1.95, ['#c9b46a', '#a9c2c9', '#b98a9a']]] as const) {
        b.box(cx, y, cz, 0.7, 0.5, 0.8, BOARD[1]);
        for (let i = 0; i < 11; i++) b.posed([cx + b.random(-0.22, 0.22), y + 0.5 + b.random(0, 0.1), cz + b.random(-0.28, 0.28)], [b.random(-0.9, 0.9), b.random(0, 3), b.random(-0.6, 0.6)], () => b.box(0, 0, 0, b.random(0.15, 0.32), 0.015, b.random(0.12, 0.25), hexes[i % 3], false));
      }
      // Finished strings, hung up to sort.
      for (const z of [2.0, 0.1]) b.limb([[2.2, y, z], [2.2, y + 1.8, z]], [0.05, 0.04], POST, 6);
      beam(b, [2.2, y + 1.72, 2.1], [2.2, y + 1.72, 0], 0.03, POST);
      for (let i = 0; i < 9; i++) for (let k = 0; k < 11 - i % 3 * 2; k++) b.rock(2.2, y + 1.65 - k * 0.07, 1.8 - i * 0.2, 0.028, 0.03, 0.028, GLASS[(i + (k % 3 ? 0 : 2)) % 5], 0, 0);
      return { planks: [{ from: [0, -2.6], to: [0, 2.6], w: 5.2, y0: y }], smoke: [{ at: [K.x - 0.35, y + 2.5, K.z], tall: 11 }] };
    },
    hands: [{ role: 'a bead-maker', x: 0.95, z: -1.1, facing: -Math.PI / 2, act: 'work', woman: true, dye: 1 }, { role: 'a bead-sorter', x: -0.8, z: 1.2, facing: -Math.PI / 2, act: 'work' }],
  },
  // Eels, smoked in a tall dark house, and more hung out in the wind.
  smoke: {
    draw(b) {
      const y = STREET, hx = 1.4, hz = -0.9, SOOT = ['#4a3f35', '#54483c', '#403730'];
      deckOnPosts(b, 6.4, 5.6, y);
      b.box(hx, y, hz, 2.5, 3.2, 2.5, '#2b241e');
      for (const [turned, gap] of [[0, true], [Math.PI / 2, false], [Math.PI, false], [-Math.PI / 2, false]] as const) b.posed([hx, y, hz], [0, turned, 0], () => {
        for (let i = 0; i < 9; i++) { if (gap && i > 2 && i < 6) continue; b.box(-1.12 + i * 0.28, 0, 1.28, 0.25, 3.2, 0.06, SOOT[i % 3], false); }
        if (gap) b.box(0, 2.1, 1.28, 0.85, 1.1, 0.06, SOOT[0], false);
      });
      b.add(new THREE.BoxGeometry(0.8, 0.5, 0.04).translate(hx, y + 0.28, hz + 1.27), '#c9552a', 0.1, 0.6);
      for (const dy of [1.95, 1.2]) eels(b, [hx - 0.4, y + dy, hz + 1.33], [hx + 0.4, y + dy, hz + 1.33], 5);
      b.posed([hx, 0, hz], [0, 0, 0], () => {
        roof(b, { w: 2.5, d: 2.5, y: y + 3.0, rise: 1.8, over: 0.35, rows: 4, pieces: 5, hexes: ['#8a7a55', '#7c6c49', '#968560'], thick: 0.2 });
        for (const s of [1, -1]) gable(b, 2.56, y + 3.15, 1.45, s * 1.24, 0.08, SOOT[1]);
      });
      for (const rx of [-2.4, -1.3]) { for (const s of [-1, 1]) b.limb([[rx, y, hz + s * 1.2], [rx, y + 1.75, hz + s * 1.2]], [0.06, 0.05], POST, 6); eels(b, [rx, y + 1.65, hz - 1.2], [rx, y + 1.65, hz + 1.2], 11); b.wall(rx, hz, 0.2, 2.4, y + 1.7); }
      for (let i = 0; i < 3; i++) b.drum(2.5, y, 1.4 + i * 0.5, 0.2, 0.28, 0.34, '#a08450', 9);
      return { planks: [{ from: [0, -2.8], to: [0, 2.8], w: 6.4, y0: y }], smoke: [{ at: [hx, y + 4.7, hz], tall: 14 }, { at: [hx - 0.2, y + 4.3, hz + 1], tall: 9 }] };
    },
    hands: [{ role: 'the smoker of eels', x: 1.4, z: 1.7, facing: Math.PI, act: 'work', dye: 2 }],
  },
  // Nets hung to dry and mend, and traps for eels stacked up.
  nets: {
    draw(b) {
      const y = STREET;
      deckOnPosts(b, 5.2, 4, y);
      net(b, [-2.3, -1.6], [2.3, -1.6], y); net(b, [2.35, -0.9], [2.35, 1.4], y);
      traps(b, -1.6, y, 1.3);
      b.drum(1.2, y, 1.3, 0.3, 0.38, 0.4, '#a08450', 9);
      for (let i = 0; i < 9; i++) b.rock(1.2 + Math.sin(i * 2.4) * 0.2, y + 0.42 + (i % 3) * 0.05, 1.3 + Math.cos(i * 2.4) * 0.2, 0.08, 0.08, 0.08, [CORAL, CREAM, '#39a6a3'][i % 3], 0, 1);
      return { planks: [{ from: [0, -2], to: [0, 2], w: 5.2, y0: y }], smoke: [] };
    },
    hands: [{ role: 'a net-mender', x: -0.3, z: -0.5, facing: Math.PI, act: 'work' }, { role: 'a net-mender', x: 1.5, z: 0.2, facing: Math.PI / 2, act: 'work', woman: true }],
  },
  // Ashore: a dugout bottom up on trestles, only its band painted yet, and the
  // next still a log, being hollowed by burning embers along it and adzing out the char.
  boats: {
    draw(b) {
      b.posed([1.15, 0.95, 0], [0, 0.35, Math.PI], () => canoe(b, 0, 0, 5.4, '#a98a60', CORAL));
      for (const s of [1, -1]) b.posed([1.15, 0, 0], [0, 0.35, 0], () => { b.box(0, 0.62, s * 1.5, 1.4, 0.1, 0.12, POST, false); for (const t of [1, -1]) beam(b, [t * 0.5, 0.66, s * 1.5], [t * 0.65, -0.2, s * 1.5 + 0.1], 0.05, POST); });
      b.solid.push({ x: 1.15, z: 0, w: 1.2, d: 5.4, rot: 0.35, y0: -1, y1: 1.3 });
      b.posed([-3.85, 0.35, 0.8], [0, -0.2, 0], () => {
        b.limb([[0, 0.1, -2.5], [0, 0.12, 0], [0, 0.1, 2.5]], [0.37, 0.4, 0.35], '#7a6448', 10);
        for (const z of [-2.5, 2.5]) b.posed([0, 0.1, z], [Math.PI / 2, 0, 0], () => b.drum(0, -0.01, 0, 0.35, 0.35, 0.02, '#b89a66', 10)); // the sawn ends
        b.box(0, 0.47, 0.5, 0.44, 0.05, 3.4, '#2e2620', false); // charred
        b.box(0, 0.48, -1.6, 0.42, 0.05, 1.3, '#c4a575', false); // adzed clean
        for (let i = 0; i < 9; i++) b.rock(b.random(-0.12, 0.12), 0.53, 0.9 + i * 0.25, 0.06, 0.04, 0.06, i % 3 ? '#e0703a' : '#3a2e26', 0, 1);
        for (const z of [-1.5, 1.5]) b.box(0, -0.5, z, 1.2, 0.36, 0.25, POST, false);
        for (let i = 0; i < 26; i++) b.box(b.random(-1.4, 1.4), -0.34, b.random(-2.6, 2.6), b.random(0.06, 0.14), 0.02, b.random(0.05, 0.1), '#c4a575', false); // chips
      });
      b.light([-4, 0.95, 1.6], 1.4, '#ff8a3a');
      b.solid.push({ x: -3.85, z: 0.8, w: 1.2, d: 5.2, rot: -0.2, y0: -1, y1: 0.9 });
      hearth(b, 3.95, -1.4);
      b.limb([[3.95, 0.42, -1.4], [3.95, 0.55, -1.4], [3.95, 0.85, -1.4]], [0.16, 0.3, 0.27], '#2b2622', 10, 0, { cap: -0.3 }); // paint, warming
      return { planks: [], smoke: [{ at: [3.95, 0.9, -1.4], tall: 8 }, { at: [-4, 0.95, 1.6], tall: 4 }] };
    },
    hands: [{ role: 'the boatwright', x: 2.75, z: -0.6, facing: -1.3, act: 'work' }, { role: 'a boatwright', x: -2.65, z: 1.1, facing: -1.7, act: 'work', woman: true }],
  },
  // Ashore: reed cut for roofs, stood up in stooks to dry, and the dry bundled and stacked.
  reeds: {
    draw(b) {
      for (const [cx, cz] of [[-2.4, -1.2], [0.2, -1.5], [2.6, -0.8]]) {
        for (let i = 0; i < 13; i++) { const a = i / 13 * Math.PI * 2 + b.random(-0.1, 0.1); b.limb([[cx + Math.cos(a) * 0.6, 0, cz + Math.sin(a) * 0.6], [cx + Math.cos(a) * 0.3, 1.1, cz + Math.sin(a) * 0.3], [cx + Math.cos(a) * 0.06, 2.0, cz + Math.sin(a) * 0.06]], [0.12, 0.09, 0.05], REED[i % 4], 5); }
        b.drum(cx, 1.45, cz, 0.2, 0.17, 0.08, '#6f5f3c', 8);
        b.wall(cx, cz, 1.2, 1.2, 2);
      }
      for (let i = 0; i < 9; i++) { const x = -2.9 + (i % 5) * 0.48 + (i > 4 ? 0.24 : 0), y = 0.17 + (i > 4 ? 0.3 : 0); b.posed([x, y, 1.6], [Math.PI / 2, 0, 0], () => b.limb([[0, -1.1, 0], [0, 0, 0], [0, 1.1, 0]], [0.15, 0.12, 0.17], REED[i % 4], 7)); }
      b.wall(-1.9, 1.6, 2.6, 2.3, 0.7);
      return none();
    },
    hands: [{ role: 'a reed-cutter', x: 0.9, z: 0.5, facing: Math.PI, act: 'work' }, { role: 'someone bundling reed', x: 0.2, z: 1.9, facing: -Math.PI / 2, act: 'work', woman: true }],
  },
};

// The hunter's: pelts drying, and a table to work at.
export function rack(b: Builder) { peltRack(b, 0, -0.8); }
export const HUNTER_AT = [0.2, 1.65];

// ── What the ancients left ────────────────────────────────────────────────────

// A pier of a bridge, across x, pointed against the current on the sides given.
export function pier(b: Builder, z: number, top: number, sides: number[]) {
  stack(b, { z, w: 6, d: 3, y0: -0.5, y1: top, deep: -4, stone: 1.4 });
  for (const s of sides) for (let y = -0.5; y + 0.6 < Math.min(top, 3); y += 0.65) b.posed([s * 3, y, z], [0, Math.PI / 4, 0], () => b.add(new THREE.BoxGeometry(2.1, 0.63, 2.1).translate(0, 0.325, 0), stone(b), 0.08));
}
export const PIER_TOP: Plank = { from: [0, -1.5], to: [0, 1.5], w: 6, y0: STREET - 0.03 };

// Old stone left to the weather: earth blown into it, moss, and weeds in the joints, on a top w by d about z.
function weathered(b: Builder, w: number, d: number, z: number, y: number, many: number) {
  const GREENS = ['#6d7a40', '#5f6e3a', '#7f8a4a'], EARTH = ['#8a7350', '#7a6648', '#94805c'];
  for (let i = 0; i < many; i++) {
    const x = b.random(-w / 2 + 0.3, w / 2 - 0.3), at = z + b.random(-d / 2 + 0.3, d / 2 - 0.3), r = b.random(0.25, 0.9);
    if (i % 3 === 0) b.add(new THREE.CylinderGeometry(r, r * 1.15, 0.025, 7).scale(1, 1, b.random(0.5, 1)).rotateY(b.random(0, 3)).translate(x, y + 0.012, at), EARTH[i % 3], 0.12);
    else if (i % 3 === 1) b.add(new THREE.CylinderGeometry(r * 0.7, r * 0.8, 0.03, 6).scale(1, 1, b.random(0.4, 1)).rotateY(b.random(0, 3)).translate(x, y + 0.015, at), GREENS[i % 3], 0.15);
    else for (let k = 0; k < 5; k++) b.limb([[x + b.random(-0.12, 0.12), y, at + b.random(-0.12, 0.12)], [x + b.random(-0.2, 0.2), y + b.random(0.15, 0.35), at + b.random(-0.2, 0.2)]], [0.03, 0.004], GREENS[k % 3], 3);
  }
}

// What the street comes ashore on, w by d, its land end at +z, `reach` from there
// to the water's edge. `ground` is how high the land is, in the same frame.
type Shore = (b: Builder, w: number, d: number, reach: number, ground: (x: number, z: number) => number) => Drawn;
export const SHORES: Record<'bridge' | 'quay' | 'landing', Shore> = {
  // The bridge's end, its walls, and the pillars that carried its lamps.
  bridge(b, _w, d) {
    const y = STREET - 0.04;
    stack(b, { w: 6.4, d, y0: -0.5, y1: y, deep: -4, stone: 1.5 });
    for (const s of [1, -1]) {
      b.posed([s * 3, 0, 0.3], [0, Math.PI / 2, 0], () => masonry(b, { long: d - 1.6, thick: 0.45, base: 0.9, top: u => 1.75 + 0.35 * Math.sin(u * 1.3 + s) - Math.max(0, u * s) * 0.1, mossy: 0.5 }));
      b.wall(s * 3, 0.3, 0.45, d - 1.6, 1.8);
      const lamp = d / 2 - 0.4, drums = s > 0 ? 4 : 2;
      stack(b, { x: s * 3, z: lamp, w: 1.1, d: 1.1, y0: -0.2, y1: 1.5, stone: 1.1 });
      for (let k = 0; k < drums; k++) b.drum(s * 3, 1.5 + k * 0.8, lamp, 0.4 - k * 0.01, 0.39 - k * 0.01, 0.78, k === 1 ? OLD_BUFF : OLD_PALE, 14);
      b.wall(s * 3, lamp, 1.1, 1.1, 3);
      if (s > 0) b.box(3, 4.7, lamp, 1.0, 0.3, 1.0, OLD_PALE, false);
    }
    fallenStones(b, -5, d / 2 - 4, 12, 1.6, 1.3); fallenStones(b, 5.4, -d / 2 + 2, 9, 1.6, 1.4);
    weathered(b, 5.4, d, 0, y, 18);
    return { planks: [{ from: [0, -d / 2], to: [0, d / 2], w: 6.3, y0: y + 0.01 }], smoke: [] };
  },
  // A quay of the ancients' along the shore, with its bollards, and boats tied up to it.
  quay(b, w, d, reach) {
    const y = STREET - 0.04, z0 = d / 2 - reach - 2.5, long = w - 1.6;
    stack(b, { z: (z0 + d / 2) / 2, w: long, d: d / 2 - z0, y0: -0.5, y1: y, deep: -4, stone: 1.6 });
    for (let x = -long / 2 + 1.2; x < long / 2 - 0.8; x += b.random(2.8, 4.2)) {
      if (Math.abs(x) < 2.2) continue;
      if (b.random() < 0.2) { fallenStones(b, x, z0 + 0.8, 3, 0.5, 0.8); continue; }
      b.drum(x, y, z0 + 0.6, 0.3, 0.26, 0.5, OLD_PALE, 10).drum(x, y + 0.5, z0 + 0.6, 0.36, 0.36, 0.12, OLD_BUFF, 10);
      b.wall(x, z0 + 0.6, 0.6, 0.6, y + 0.6);
    }
    // Steps down to the water at one end, and a column that fell across it long ago.
    for (let i = 0; i < 4; i++) b.box(long / 2 - 2, y - 0.32 * (i + 1), z0 - 0.5 - i * 0.45, 2.4, 0.32, 0.45, stone(b), false);
    for (let k = 0; k < 4; k++) b.posed([-long / 2 + 3.5 + k * 0.84, y + 0.45, d / 2 - 2.6 - k * 0.15], [0, 0, Math.PI / 2], () => b.drum(0, -0.41, 0, 0.45, 0.45, 0.82, k === 2 ? OLD_BUFF : OLD_PALE, 14));
    b.wall(-long / 2 + 4.8, d / 2 - 2.8, 3.6, 1.2, y + 0.9);
    for (const [x, hex, turned] of [[-6.5, OCHRE, 0.05], [5.8, BLUE, -0.04]] as const) b.posed([x, 0, z0 - 1.2], [0, Math.PI / 2 + turned, 0], () => canoe(b, 0, 0, 4.8, hex, CREAM));
    fallenStones(b, long / 2 + 1.2, d / 2 - 2, 10, 1.4, 1.2);
    weathered(b, long, d / 2 - z0, (z0 + d / 2) / 2, y, 70);
    return { planks: [{ from: [0, z0], to: [0, d / 2], w: long, y0: y + 0.01 }], smoke: [] };
  },
  // Driftwood: two tall poles strung with floats where the planks leave the land,
  // boats pulled up, and a stone the ancients tied their own boats to.
  landing(b, w, d, reach, ground) {
    const gate = d / 2 - 1, edge = d / 2 - reach;
    for (const s of [1, -1]) {
      b.limb([[s * 1.75, ground(s * 1.75, gate) - 0.4, gate], [s * 1.7, 2.6, gate], [s * 1.65 + 0.05, 4.4, gate]], [0.12, 0.1, 0.07], BOARD[1], 7, 0.1);
      b.wall(s * 1.7, gate, 0.3, 0.3, 4.4);
    }
    const sag = (t: number): Point => [-1.65 + t * 3.3, 4.2 - Math.sin(t * Math.PI) * 0.6, gate];
    b.limb(Array.from({ length: 9 }, (_, i) => sag(i / 8)), Array(9).fill(0.015), '#c9bd9a', 3);
    for (let i = 1; i < 8; i++) { const [x, y, z] = sag(i / 8); b.blob(x, y - 0.14, z, 0.12, 0.12, GLASS[i % 5], 0.3); }
    const [lx, ly] = sag(0.5); b.limb([[lx, ly, gate], [lx, ly - 0.4, gate]], [0.01, 0.01], '#c9bd9a', 3);
    b.blob(lx, ly - 0.55, gate, 0.15, 0.15, '#ffcf7a', 0.75); b.light([lx, ly - 0.55, gate], 2.4, '#ffb35a');
    const sx = w / 2 - 1, sz = edge;
    stack(b, { x: sx, z: sz, w: 1.5, d: 1.5, y0: -0.4, y1: 0.95, stone: 1.5 });
    b.drum(sx, 0.95, sz, 0.42, 0.38, 0.75, OLD_PALE, 14).drum(sx, 1.7, sz, 0.55, 0.5, 0.25, OLD_PALE, 14).wall(sx, sz, 1.5, 1.5, 1.9);
    fallenStones(b, sx - 1, sz + 1.6, 6, 1, 1.1);
    for (const [x, z, hex, turned] of [[-w / 2 + 1.4, edge + 2.2, CORAL, 0.25], [-w / 2 + 2.9, edge + 3.4, TEAL, 0.12]] as const) {
      b.posed([x, ground(x, z) + 0.05, z], [0.04, turned, 0.05], () => canoe(b, 0, 0, 4.6, hex, CREAM));
      b.solid.push({ x, z, w: 1, d: 4.6, rot: turned, y0: -1, y1: 0.6 + ground(x, z) });
    }
    traps(b, w / 2 - 2.6, ground(w / 2 - 2.6, gate - 1.4), gate - 1.4);
    return none();
  },
};

// One whole arch of the bridge, still standing out in the lake, and the start of the next.
export function arch(b: Builder) {
  const near = 11, far = 0, last = -11, SPRING = 4.4, TOP = 9.6, r = 4, WIDE = 5;
  for (const z of [near, far, last]) { pier(b, z, SPRING, [1, -1]); b.box(0, SPRING, z, 6.3, 0.45, 3.4, OLD_PALE, false); }
  const columns = (from: number, to: number, ragged: number) => {
    for (let z = from; z > to; z -= 0.9) {
      const u = [near, far].map(p => z - (p - 5.5)).find(v => Math.abs(v) < r), low = u === undefined ? SPRING + 0.45 : SPRING + 0.45 + Math.sqrt(r * r - u * u);
      const high = TOP - Math.max(0, ragged - (z - to)) * b.random(0.7, 1.5), courses = Math.round((high - low) / 0.8);
      for (let i = 0; i < courses; i++) for (const [x, w] of i % 2 ? [[-1.25, 2.5], [1.25, 2.5]] : [[-1.7, 1.6], [0, 1.8], [1.7, 1.6]]) b.box(x, low + i * (high - low) / courses, z, w - 0.015, (high - low) / courses - 0.015, 0.885 + b.random(0, 0.04), stone(b, [x, low + i * (high - low) / courses, z]), false);
      if (high === TOP) for (const s of [1, -1]) if (b.random() < 0.8) b.box(s * (WIDE / 2 - 0.2), TOP, z, 0.4, 0.8 + b.random(-0.15, 0.1), 0.88, OLD_PALE, false);
    }
  };
  columns(near + 1.3, far - 1.6, 0); columns(far - 1.6, far - 4.2, 3); columns(last + 1.6, last - 1.6, 1.6);
  b.posed([1, TOP - 0.1, near - 0.4], [0, 1, 0.05], () => drawTree(b, 'birch', 0.5));
  for (let i = 0; i < 26; i++) b.blob(b.random(-2.6, 2.6), TOP + b.random(-0.1, 0.1), b.random(far - 1, near + 1), b.random(0.2, 0.5), 0.12, i % 2 ? '#5c6b3f' : '#6b7a48');
  for (const s of [1, -1]) for (let i = 0; i < 9; i++) { const z = b.random(far - 1, near + 1), drop = b.random(0.8, 2.6); b.limb([[s * 2.6, TOP, z], [s * 2.66, TOP - drop * 0.6, z + 0.1], [s * 2.62, TOP - drop, z]], [0.22, 0.16, 0.03], i % 2 ? '#5f7a3a' : '#4f6a34', 5, 0.4); }
}

// Wicker for the boats' loads.
export const LOADS = {
  crates: (b: Builder) => { b.box(0.05, 0.08, 0.1, 0.6, 0.42, 0.5, BOARD[1], false).box(-0.05, 0.08, 1.35, 0.62, 0.36, 0.55, BOARD[2], false); jar(b, 0.2, 0.08, -0.55, 0.8, '#b86b45'); },
  sheaves: (b: Builder) => { for (let i = 0; i < 7; i++) b.posed([(i % 4 - 1.5) * 0.23 + (i > 3 ? 0.11 : 0), 0.3 + (i > 3 ? 0.24 : 0), 0.55], [Math.PI / 2, 0, 0], () => b.limb([[0, -1.4, 0], [0, 0, 0], [0, 1.5, 0]], [0.13, 0.1, 0.17], i % 2 ? '#b9a468' : '#a39a5c', 7)); },
  jar: (b: Builder) => jar(b, 0.2, 0.08, 0, 0.8, '#b86b45'),
};
