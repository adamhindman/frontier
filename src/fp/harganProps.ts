// What's in a Hargan village, each piece drawn at the origin facing +z (its
// front, where you'd go to it), for harganVillage.ts to set down wherever
// harganPlan.ts says. Collision is drawn with each piece.

import * as THREE from 'three';
import { GATE_HALF } from './harganPlan';
import { beam, jar } from './homeShapes';
import { hearth } from './humbleHomes';
import type { Builder, Point } from './modelBuilder';
import type { Act } from './peopleMotion';
import type { Who } from './village';
import { blanket, feltLine, hitchingLine, peltRack } from './villageProps';

export const TIMBER = '#75583d', DARK = '#4d3826', ROPE = '#d8cba6', RED = '#8e3b2c', BLUE = '#3c5878', CREAM = '#d8cdb4', OCHRE = '#c08a3a', GILT = '#c9a13e', IRON = '#34302d';
const STONE = '#8f887a', LEATHER = '#5f4129';

// A bale of felt, lying on its side.
function bale(b: Builder, x: number, z: number, turn: number, hex: string) {
  b.posed([x, 0.25, z], [0, turn, Math.PI / 2], () => { b.drum(0, -0.6, 0, 0.25, 0.25, 1.2, hex, 10); for (const y of [-0.35, 0.35]) b.drum(0, y, 0, 0.262, 0.262, 0.05, RED, 10); });
}

// A lance as tall as a tree with a long banner, flying towards +x, or -x if x is
// below 0: bands of colour, a wheel sewn on both faces, the foot cut to two points or in rags.
export function standard(b: Builder, x: number, z: number, h: number, hexes: string[], torn = 0) {
  const side = Math.sign(x) || 1, w = torn ? 1.7 : 1.05, long = h * 0.56, top = h - 0.9, y = (v: number) => top - 0.06 - v * long;
  b.limb([[x, -0.6, z], [x, h * 0.5, z], [x, h, z]], [0.1, 0.08, 0.05], DARK, 7);
  b.limb([[x, h, z], [x, h + 0.2, z], [x, h + 0.95, z]], [0.05, 0.13, 0.01], GILT, 4);
  for (const k of [0.3, 0.36]) b.drum(x, h * k, z, 0.13, 0.13, 0.12, GILT, 8);
  beam(b, [x - side * 0.15, top, z], [x + side * (w + 0.2), top, z], 0.04, DARK);
  const foot = (u: number) => torn ? 0.72 + 0.28 * Math.abs(Math.sin(u * 17 + 1) * Math.cos(u * 7)) : 1 - 0.14 * (1 - Math.abs(u - 0.5) * 2);
  const at = (u: number, v: number, out = 0): Point => [x + side * (0.1 + u * w), y(v * foot(u)), z + Math.sin(v * 5 + u) * 0.12 * v + out];
  const n = 10;
  for (let i = 0; i < n; i++) b.loft([i / n, (i + 1) / n].map(v => Array.from({ length: 9 }, (_, k) => at(k / 8, v))), hexes[[0, 0, 1, 0, 0, 0, 2, 0, 0, 0][i]], 0.05);
  for (const face of [0.03, -0.03]) for (const [v, r, hex] of [[0.4, 0.3, hexes[1]], [0.4, 0.17, hexes[2]]] as const) {
    const ring = Array.from({ length: 13 }, (_, k): Point => { const a = k / 12 * Math.PI * 2, q = at(0.5, v, face * (r < 0.2 ? 1.6 : 1)); return [q[0] + Math.cos(a) * r * (w / 1.05), q[1] + Math.sin(a) * r * (w / 1.05), q[2]]; });
    b.loft([ring, ring.map(() => at(0.5, v, face * (r < 0.2 ? 1.6 : 1)))], hex, 0.04);
  }
  b.wall(x, z, 0.3, 0.3, 4);
}

// The one the old army carried, kept by the hall: faded, in rags, in a ring of stones.
export function oldStandard(b: Builder) {
  standard(b, 0, 0, 9.4, ['#48506b', '#a08c58', '#8b8168'], 1);
  for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2; b.rock(Math.cos(a) * 0.45, 0.12, Math.sin(a) * 0.45, 0.24, 0.22, 0.22, STONE, 0.25, 0); }
}

// ── The horn ──────────────────────────────────────────────────────────────────
// A horn of the kind that sounded the charge, longer than a person, on whatever
// each village keeps it on. `keeper` is where the horn-keeper stands: x, z, facing.

const HORN = '#d9cba8';
function horn(b: Builder, points: Point[]) {
  b.limb(points, [0.035, 0.07, 0.13, 0.22, 0.36], HORN, 12, 0, { cap: -0.5 });
  for (const [i, r] of [[1, 0.09], [2, 0.15], [3, 0.24]] as const) b.rock(...points[i], r, r, r * 0.9, GILT, 0, 1);
}

export const STANDS: Record<'trestle' | 'tripod' | 'cart', { draw: (b: Builder) => void; keeper: [number, number, number] }> = {
  // Laid across two crossed trestles.
  trestle: {
    draw(b) {
      horn(b, [[-1, 1.5, 0.9], [-0.6, 1.22, 0.6], [0, 1.08, 0], [0.65, 1.22, -0.55], [1.05, 1.75, -0.8]]);
      for (const [x, z, y] of [[-0.45, 0.45, 1.1], [0.5, -0.42, 1.0]]) for (const s of [1, -1]) beam(b, [x + s * 0.4, 0, z + s * 0.4], [x - s * 0.09, y + 0.1, z - s * 0.09], 0.05, DARK);
      b.wall(0, 0, 1.2, 1.2, 1.4);
    },
    keeper: [-1.3, 1.9, 0.1],
  },
  // Slung from three lances lashed together.
  tripod: {
    draw(b) {
      const apex: Point = [0, 3.4, -0.1];
      for (const a of [0, 2.09, 4.19]) {
        const foot: Point = [Math.sin(a) * 1.45, -0.2, -0.1 + Math.cos(a) * 1.45];
        b.limb([foot, apex, [apex[0] - foot[0] * 0.25, apex[1] + 0.9, apex[2] - (foot[2] - apex[2]) * 0.25]], [0.06, 0.05, 0.03], DARK, 6);
      }
      b.limb([[0, 3.15, -0.1], [0, 3.35, -0.1], [0, 3.55, -0.1]], [0.1, 0.12, 0.1], ROPE, 6); // the lashing
      const points: Point[] = [[-1.05, 1.5, 0.15], [-0.55, 1.32, 0.08], [0.05, 1.24, 0], [0.62, 1.34, -0.05], [1.0, 1.82, -0.1]];
      horn(b, points);
      for (const i of [1, 3]) beam(b, [points[i][0], points[i][1] + 0.1, points[i][2]], apex, 0.012, ROPE, 3);
      for (let k = 0; k < 2; k++) b.loft(Array.from({ length: 6 }, (_, i): Point[] => { const t = i / 5, sway = Math.sin(t * 5 + k) * 0.08; return [[t * 0.9 * (k ? 1 : -1), 3.35 - t * 1.3, -0.1 + sway], [t * 0.9 * (k ? 1 : -1) + 0.12, 3.35 - t * 1.3, -0.1 + sway]]; }), [RED, OCHRE][k], 0.05);
      b.solid.push({ x: 0, z: -0.1, w: 1.9, d: 1.9, y0: -1, y1: 1.9, round: true });
    },
    keeper: [-1.25, 1.65, 0.3],
  },
  // On a little cart of its own, painted, that goes before the rest on the march.
  cart: {
    draw(b) {
      for (const s of [1, -1]) b.posed([s * 0.78, 0.55, 0], [0, 0, Math.PI / 2], () => {
        b.drum(0, -0.06, 0, 0.55, 0.55, 0.12, TIMBER, 14).drum(0, -0.15, 0, 0.12, 0.12, 0.3, DARK, 8);
        for (const x of [-0.2, 0.2]) b.box(x, -0.09, 0, 0.07, 0.18, 0.8, DARK, false);
      });
      beam(b, [-0.85, 0.55, 0], [0.85, 0.55, 0], 0.06, DARK, 6);
      b.box(0, 0.7, 0, 1.25, 0.1, 2.4, TIMBER, false);
      for (const s of [1, -1]) { b.box(s * 0.6, 0.8, 0, 0.06, 0.22, 2.4, RED, false); for (let i = 0; i < 4; i++) b.box(s * 0.64, 0.84, -0.9 + i * 0.6, 0.03, 0.12, 0.3, i % 2 ? CREAM : OCHRE, false); }
      for (const z of [-0.6, 0.55]) b.box(0, 0.8, z, 0.9, 0.25, 0.14, DARK, false); // cradles
      horn(b, [[0, 1.02, -1.3], [0.05, 1.0, -0.8], [0, 1.02, -0.1], [-0.05, 1.12, 0.55], [0, 1.38, 1.1]]);
      for (const s of [1, -1]) beam(b, [s * 0.4, 0.7, -1.1], [s * 0.3, 0.08, -2.9], 0.05, TIMBER, 6);
      b.wall(0, 0, 1.5, 2.6, 1.3);
    },
    keeper: [1.35, 0.45, -Math.PI / 2],
  },
};

// ── The common fire ───────────────────────────────────────────────────────────

export const FIRE_SEATS = 3.1; // how far from the fire its seats are
// Where they might sit, as angles from +z, and whether on a chest or a bale.
export const SEATS = [{ a: 0.75, chest: true }, { a: 1.65, chest: false }, { a: 2.5, chest: true }, { a: -0.75, chest: false }, { a: -1.6, chest: true }, { a: -2.5, chest: false }];

// A bar on two forked posts, a cauldron and a joint over the flames, and round it the seats asked for.
export function commonFire(b: Builder, seats: typeof SEATS) {
  hearth(b, 0, 0); hearth(b, 0.75, 0); hearth(b, -0.75, 0);
  for (const s of [1, -1]) { b.limb([[s * 1.75, -0.3, 0], [s * 1.7, 1.75, 0]], [0.075, 0.06], TIMBER, 6); for (const t of [1, -1]) beam(b, [s * 1.7, 1.68, 0], [s * 1.7, 1.98, t * 0.16], 0.045, TIMBER); }
  beam(b, [-2, 1.82, 0], [2, 1.82, 0], 0.05, DARK, 6);
  beam(b, [0.7, 1.8, 0], [0.7, 1.1, 0], 0.014, IRON, 3);
  b.limb([[0.7, 0.62, 0], [0.7, 0.76, 0], [0.7, 1.1, 0]], [0.18, 0.36, 0.32], IRON, 11, 0, { cap: 0 });
  b.rock(-0.7, 1.02, 0, 0.4, 0.19, 0.2, '#7d4630', 0.12, 1);
  for (const x of [-1.05, -0.35]) beam(b, [x, 1.8, 0], [x, 1.05, 0], 0.012, IRON, 3);
  seats.forEach(({ a, chest }, i) => {
    const x = Math.sin(a) * FIRE_SEATS, z = Math.cos(a) * FIRE_SEATS;
    if (chest) b.posed([x, 0, z], [0, a, 0], () => b.box(0, 0, 0, 1.15, 0.43, 0.5, TIMBER, false).box(0, 0.43, 0, 1.2, 0.06, 0.56, [RED, BLUE, OCHRE][i % 3], false));
    else bale(b, x, z, a, [CREAM, '#998e77'][i % 2]);
    b.solid.push({ x, z, w: 1.2, d: 0.5, rot: a, y0: -1, y1: 0.5 });
  });
}

// ── Barter and the hunt ───────────────────────────────────────────────────────

// The trader's blanket, with a bale behind it to lean on; the trader sits between.
export function traderPlace(b: Builder) {
  blanket(b, 0, 0, [BLUE, CREAM]);
  bale(b, 0.1, -2.05, Math.PI / 2, CREAM);
}
export const TRADER_AT: [number, number] = [0, -1.4];

export { peltRack };

// ── Horses ────────────────────────────────────────────────────────────────────

// The rope they're tied to, and a trough hollowed from a trunk. Horses stand on its -z side.
export function horseLine(b: Builder) {
  hitchingLine(b, -6, 4, 0.9);
  b.posed([5.3, 0.32, -1.1], [Math.PI / 2, 0, 0.2], () => b.drum(0, -1.3, 0, 0.36, 0.36, 2.6, TIMBER, 9));
  b.posed([5.3, 0.62, -1.1], [0, -0.2, 0], () => b.box(0, 0, 0, 0.5, 0.075, 2.3, '#4f7c94', false));
  b.wall(5.3, -1.1, 0.8, 2.6, 0.7);
}
// Where each tied horse stands and faces, and the colour of its saddle-cloth if it's saddled; and the groom.
export const TIED: [number, number, number, string | undefined][] = [[-4.75, -0.85, -0.12, RED], [-2.25, -0.85, 0.12, undefined], [0.25, -0.85, -0.12, OCHRE], [2.75, -0.85, 0.12, undefined]];
export const GROOM: [number, number, number] = [-3.05, -1, Math.PI / 2];

// ── The way in ────────────────────────────────────────────────────────────────
// What stands either side of the ruts where they come in, GATE_HALF from the middle.

export const GATES: Record<'standards' | 'arch' | 'cairns', (b: Builder) => void> = {
  // Two of the tallest standards.
  standards(b) { for (const s of [1, -1]) standard(b, s * GATE_HALF, 0, 9.4, [RED, OCHRE, CREAM]); },
  // Two carts' shafts stood up and lashed where they cross, hung with felt, a carved head at the top.
  arch(b) {
    for (const s of [1, -1]) {
      b.limb([[s * GATE_HALF, -0.4, 0], [s * 0.9, 3.9, 0], [-s * 0.35, 6.1, 0]], [0.12, 0.1, 0.08], TIMBER, 7);
      b.wall(s * GATE_HALF, 0, 0.35, 0.35, 3);
    }
    beam(b, [-1.9, 2.8, 0], [1.9, 2.8, 0], 0.07, DARK, 6);
    b.limb([[0, 5.35, 0], [0, 5.55, 0], [0, 5.75, 0]], [0.16, 0.19, 0.16], ROPE, 7);
    b.limb([[0, 5.6, 0], [0, 6.0, 0.3], [0, 6.45, 0.35]], [0.13, 0.13, 0.11], DARK, 7);
    b.limb([[0, 6.42, 0.25], [0, 6.45, 0.55], [0, 6.3, 0.85]], [0.13, 0.12, 0.06], DARK, 7); // a horse's head, looking out
    for (const e of [1, -1]) b.limb([[e * 0.06, 6.52, 0.3], [e * 0.08, 6.78, 0.28]], [0.045, 0.01], OCHRE, 5);
    [RED, CREAM, BLUE, OCHRE, RED].forEach((hex, i) => {
      const x = -1.5 + i * 0.75, low = 1.95 + Math.sin(i * 2.3) * 0.25;
      b.loft(Array.from({ length: 5 }, (_, v) => [-0.14, 0.14].map((u): Point => [x + u, 2.78 - (2.78 - low) * v / 4, Math.sin(v + i) * 0.05])), hex, 0.05);
    });
  },
  // Cairns of field stones, each with a lance in it and streamers.
  cairns(b) {
    for (const s of [1, -1]) {
      const x = s * GATE_HALF;
      for (let i = 0; i < 14; i++) { const k = i < 8 ? 0 : i < 12 ? 1 : 2, a = i * 2.4, r = [0.62, 0.38, 0.12][k]; b.rock(x + Math.cos(a) * r, 0.18 + k * 0.38, Math.sin(a) * r, 0.32 - k * 0.04, 0.26, 0.3 - k * 0.04, i % 3 ? STONE : '#9d9686', 0.3, 0); }
      b.limb([[x, 0.6, 0], [x, 3.4, 0], [x, 5.6, 0]], [0.06, 0.05, 0.035], DARK, 6).limb([[x, 5.6, 0], [x, 5.8, 0], [x, 6.3, 0]], [0.035, 0.08, 0.005], GILT, 4);
      for (let k = 0; k < 3; k++) b.loft(Array.from({ length: 7 }, (_, i): Point[] => { const t = i / 6, y = 5.45 - k * 0.25, sway = Math.sin(t * 6 + k + s) * 0.1; return [[x + s * t * 1.4, y - t * t * 0.6 + sway, sway], [x + s * t * 1.4, y - 0.16 - t * t * 0.55 + sway, sway]]; }), [RED, CREAM, OCHRE][k], 0.05);
      b.solid.push({ x, z: 0, w: 1.6, d: 1.6, y0: -1, y1: 1.1, round: true });
    }
  },
};

// ── Trades ────────────────────────────────────────────────────────────────────

export interface Hand extends Who { role: string; x: number; z: number; facing: number; act: Act }
export interface Workplace {
  draw: (b: Builder) => void;
  hands: Hand[];
  smoke?: { at: Point; tall: number };
  school?: { r: number; speed: number }; // a horse kept going round on a long rein
}

const WHEEL = (b: Builder, r: number) => { b.drum(0, -0.08, 0, r, r, 0.16, TIMBER, 14).drum(0, -0.17, 0, 0.14, 0.14, 0.34, DARK, 8); for (const q of [-0.24, 0.24]) b.box(q, -0.11, 0, 0.09, 0.22, r * 1.45, DARK, false); };

// A saddle over a rail whose top is at y, at x, z.
function saddle(b: Builder, x: number, y: number, z: number, hex: string) {
  const dy = y - 0.95;
  b.loft([-0.3, 0.3].map(u => [[-0.22, 0.5], [-0.16, 0.95], [0, 1.06], [0.16, 0.95], [0.22, 0.5]].map(([w, h]): Point => [x + u, h + dy, z + w])), hex, 0.05);
  b.rock(x, 1.1 + dy, z, 0.24, 0.06, 0.17, LEATHER, 0, 1).rock(x + 0.25, 1.18 + dy, z, 0.05, 0.1, 0.1, DARK, 0, 1);
}

export const WORKPLACES: Record<'school' | 'felt' | 'dyer' | 'wright' | 'saddler' | 'smith', Workplace> = {
  // A ring where horses are schooled, its gap at the front, rags tied along it.
  school: {
    draw(b) {
      const n = 18, fence = 7.8, post = (i: number): [number, number] => { const a = (i + 0.5) / n * Math.PI * 2; return [Math.sin(a) * fence, Math.cos(a) * fence]; };
      for (let i = 0; i < n; i++) {
        const [x0, z0] = post(i), [x1, z1] = post(i + 1);
        b.limb([[x0, -0.3, z0], [x0, 1.45, z0]], [0.07, 0.055], TIMBER, 6).rock(x0, 1.5, z0, 0.07, 0.08, 0.07, i % 2 ? RED : CREAM, 0, 0);
        if (i === n - 1) continue;
        for (const y of [0.6, 1.15]) b.limb([[x0, y, z0], [(x0 + x1) / 2, y - 0.07, (z0 + z1) / 2], [x1, y, z1]], [0.02, 0.02, 0.02], ROPE, 4);
        for (const t of [0.35, 0.7]) { const px = x0 + (x1 - x0) * t, pz = z0 + (z1 - z0) * t; b.loft([0, 1].map(v => [-0.09, 0.09].map((u): Point => [px + (x1 - x0) / 3 * u, 1.1 - v * 0.32, pz + (z1 - z0) / 3 * u + v * 0.04])), [RED, BLUE, OCHRE][(i + (t > 0.5 ? 1 : 0)) % 3], 0.05); }
        b.solid.push({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: Math.hypot(x1 - x0, z1 - z0), d: 0.15, rot: Math.atan2(-(z1 - z0), x1 - x0), y0: -1, y1: 1.2 });
      }
    },
    hands: [{ role: 'someone watching', x: 2.7, z: 7.9, facing: Math.PI + 0.3, act: 'talk' }, { role: 'a child', x: 3.8, z: 7.4, facing: Math.PI + 0.4, act: 'stand', child: true }],
    school: { r: 5.6, speed: 3.7 },
  },
  // Felt, which everything's made of, rolled hard on a long table.
  felt: {
    draw(b) {
      b.box(0, 0.68, 0, 1.7, 0.1, 5.4, TIMBER);
      for (const z of [-2.3, 0, 2.3]) for (const s of [1, -1]) b.box(s * 0.65, 0, z, 0.14, 0.68, 0.14, DARK, false);
      b.box(0, 0.78, -0.7, 1.45, 0.05, 3.6, CREAM, false);
      for (let i = 0; i < 5; i++) b.posed([0, 0.835, -2.1 + i * 0.62], [0, Math.PI / 4, 0], () => b.box(0, 0, 0, 0.36, 0.012, 0.36, i % 2 ? RED : BLUE, false)); // a pattern laid in
      b.posed([0, 1.02, 1.15], [0, 0, Math.PI / 2], () => b.drum(0, -0.85, 0, 0.24, 0.24, 1.7, CREAM, 12).drum(0, -1.1, 0, 0.05, 0.05, 2.2, DARK, 6));
      for (let i = 0; i < 9; i++) b.blob(-1.9 + (i % 3) * 0.4, 0.2 + Math.floor(i / 6) * 0.25, -1.6 + Math.floor(i / 3) * 0.35, 0.3, 0.22, i % 4 ? '#d9d0bb' : '#a3957e'); // wool
    },
    hands: [
      { role: 'a felt-maker', x: 1.6, z: 0.7, facing: -Math.PI / 2, act: 'work', woman: true }, { role: 'a felt-maker', x: 1.6, z: 1.7, facing: -Math.PI / 2, act: 'work' },
      { role: 'a felt-maker', x: -1.6, z: 1.1, facing: Math.PI / 2, act: 'work', woman: true },
    ],
  },
  // Three vats of dye, each over its own embers, and what came out of them hung up behind.
  dyer: {
    draw(b) {
      ([BLUE, OCHRE, RED] as const).forEach((hex, i) => {
        const x = 2.1 - i * 2.1, z = 0.9;
        b.drum(x, 0.12, z, 0.6, 0.68, 0.72, TIMBER, 14).drum(x, 0.3, z, 0.66, 0.67, 0.06, IRON, 14).drum(x, 0.66, z, 0.685, 0.69, 0.06, IRON, 14).drum(x, 0.79, z, 0.6, 0.6, 0.06, hex, 14);
        beam(b, [x + 0.3, 0.6, z], [x - 0.35, 1.6, z + 0.2], 0.025, DARK);
        b.wall(x, z, 1.1, 1.1, 0.9);
        for (let k = 0; k < 8; k++) b.rock(x + Math.cos(k * 0.8) * 0.72, 0.06, z + Math.sin(k * 0.8) * 0.72, 0.16, 0.12, 0.16, '#7f7a70', 0.25, 0);
      });
      feltLine(b, 3.8, -2.1, [BLUE, OCHRE, RED, CREAM]);
    },
    hands: [{ role: 'the dyer', x: 0, z: 1.95, facing: Math.PI, act: 'work' }],
    smoke: { at: [0, 0.6, 0.9], tall: 6 },
  },
  // A cart with its wheel off, and the wheel being mended on a stump.
  wright: {
    draw(b) {
      const x = -1.6, z = 0.6;
      b.posed([x, 0, z], [0, -0.3, 0], () => {
        for (let i = 0; i < 9; i++) b.box(0, 0.85, -1.75 + i * 0.43, 2.4, 0.1, 0.4, i % 3 ? TIMBER : '#68503a', false);
        for (const q of [-1.2, 1.2]) beam(b, [-1.4, 0.6, q], [1.4, 0.6, q], 0.08, DARK, 6);
        for (const [wx, wz] of [[-1.35, -1.2], [-1.35, 1.2], [1.35, -1.2]]) b.posed([wx, 0.62, wz], [0, 0, Math.PI / 2], () => WHEEL(b, 0.62));
        b.box(1.0, 0, 1.2, 0.5, 0.24, 0.5, DARK, false).box(1.0, 0.24, 1.2, 0.42, 0.24, 0.44, TIMBER, false); // propped on blocks
        for (const s of [1, -1]) { b.box(s * 1.17, 0.95, 0, 0.07, 0.4, 3.8, DARK, false); beam(b, [s * 0.8, 0.8, -2], [s * 0.35, 0.1, -3.8], 0.07, TIMBER, 6); }
        for (const h of [-1.4, 0, 1.4]) b.limb(Array.from({ length: 9 }, (_, i): Point => { const a = i / 8 * Math.PI; return [Math.cos(a) * 1.15, 1.3 + Math.sin(a) * 1.15, h]; }), Array(9).fill(0.035), TIMBER, 5); // its bare hoops
      });
      b.solid.push({ x, z, w: 2.9, d: 4, rot: -0.3, y0: -1, y1: 1.3 });
      b.drum(1.6, 0, 1.2, 0.4, 0.36, 0.62, DARK, 10);
      b.posed([1.6, 0.71, 1.2], [0, 0.6, 0], () => WHEEL(b, 0.62));
      b.wall(1.6, 1.2, 1.1, 1.1, 0.85);
      b.posed([1.1, 0.58, -1.5], [0.12, 0.8, Math.PI / 2], () => WHEEL(b, 0.62));
      for (let i = 0; i < 6; i++) b.posed([2.9 + (i % 3) * 0.2, 0.1 + Math.floor(i / 3) * 0.16, -0.6], [0, 0.05 * i, 0], () => b.box(0, -0.06, 0, 0.16, 0.12, 2.4, i % 2 ? '#a98a60' : '#947650', false)); // planks
      jar(b, 0.3, 0, 2.3, 0.5, '#4a3a30');
    },
    hands: [{ role: 'the wheelwright', x: 1.6, z: 2.15, facing: Math.PI, act: 'work' }],
  },
  // Spare saddles over a rail, one being stitched on a trestle, and a hide stretched to dry.
  saddler: {
    draw(b) {
      beam(b, [-1.0, 0.95, -0.9], [2.2, 0.95, -0.9], 0.06, TIMBER, 6);
      for (const px of [-0.9, 2.1]) for (const s of [1, -1]) beam(b, [px, 0.97, -0.9], [px, 0, -0.9 + s * 0.35], 0.045, DARK);
      [RED, OCHRE, BLUE].forEach((hex, i) => saddle(b, -0.3 + i, 0.95, -0.9, hex));
      beam(b, [0, 0.75, 0.55], [1.0, 0.75, 0.55], 0.06, TIMBER, 6);
      for (const px of [0.05, 0.95]) for (const s of [1, -1]) beam(b, [px, 0.77, 0.55], [px + s * 0.12, 0, 0.55 + s * 0.3], 0.04, DARK);
      saddle(b, 0.5, 0.75, 0.55, '#6d2f3c');
      b.wall(0.6, -0.9, 3.2, 0.6, 1).wall(0.5, 0.55, 1.1, 0.5, 0.8);
      for (const z of [-0.6, 0.8]) b.limb([[-2.1, -0.2, z], [-2.1, 1.75, z]], [0.05, 0.04], TIMBER, 6);
      for (const y of [0.45, 1.6]) beam(b, [-2.1, y, -0.65], [-2.1, y, 0.85], 0.03, TIMBER);
      b.box(-2.1, 0.5, 0.1, 0.05, 1.05, 1.25, '#9a7a56', false);
      for (let i = 0; i < 8; i++) beam(b, [-2.1, 0.5 + (i % 4) * 0.35, i < 4 ? -0.6 : 0.8], [-2.1, 0.52 + (i % 4) * 0.35, i < 4 ? -0.45 : 0.68], 0.008, ROPE, 3); // lacing
      b.wall(-2.1, 0.1, 0.3, 1.6, 1.8);
    },
    hands: [{ role: 'the saddler', x: 0.5, z: 1.45, facing: Math.PI, act: 'work', woman: true }],
  },
  // A small forge for shoes and bits: a hearth built up waist-high, bellows, an anvil on a stump, a tub, and shoes hung up.
  smith: {
    draw(b) {
      b.box(-1.2, 0, -0.5, 1.3, 0.75, 1.0, '#7d776c');
      for (let i = 0; i < 10; i++) b.rock(-1.2 + (i % 5 - 2) * 0.28, 0.1 + Math.floor(i / 5) * 0.32, -0.5 + (i % 2 ? 0.52 : -0.52), 0.18, 0.16, 0.08, STONE, 0.3, 0);
      hearth(b, -1.2, -0.5, 0.75);
      b.posed([-2.15, 0.85, -0.5], [0, 0, 0.25], () => { b.box(0, 0.12, 0, 0.5, 0.04, 0.42, TIMBER, false).box(0, -0.12, 0, 0.5, 0.04, 0.42, TIMBER, false); b.rock(0, 0, 0, 0.24, 0.1, 0.2, LEATHER, 0.1, 1); });
      beam(b, [-1.95, 0.88, -0.5], [-1.6, 0.85, -0.5], 0.03, IRON);
      b.drum(0.4, 0, 0.3, 0.32, 0.3, 0.55, DARK, 10).box(0.4, 0.55, 0.3, 0.22, 0.2, 0.5, IRON, false).rock(0.4, 0.68, 0.62, 0.06, 0.05, 0.14, IRON, 0, 1);
      b.wall(0.4, 0.3, 0.6, 0.6, 0.75);
      b.drum(1.35, 0, -0.7, 0.36, 0.33, 0.5, TIMBER, 12).drum(1.35, 0.44, -0.7, 0.32, 0.32, 0.03, '#4f7c94', 12).wall(1.35, -0.7, 0.7, 0.7, 0.55);
      beam(b, [-0.9, 1.5, -1.45], [0.7, 1.5, -1.45], 0.05, TIMBER);
      for (const x of [-0.8, 0.6]) b.limb([[x, -0.2, -1.45], [x, 1.6, -1.45]], [0.05, 0.04], TIMBER, 6);
      for (let i = 0; i < 5; i++) b.add(new THREE.TorusGeometry(0.09, 0.022, 4, 9, Math.PI * 1.55).rotateZ(-Math.PI * 0.275).translate(-0.5 + i * 0.27, 1.3, -1.4), IRON, 0.05); // hung open end down
      b.wall(-0.1, -1.45, 1.6, 0.2, 1.6);
      b.wall(-1.2, -0.5, 1.3, 1.0, 1.0);
    },
    hands: [{ role: 'the smith', x: 0.4, z: 1.1, facing: Math.PI, act: 'work' }],
    smoke: { at: [-1.2, 1.2, -0.5], tall: 10 },
  },
};
