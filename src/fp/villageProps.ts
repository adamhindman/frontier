// What's found in a village of any nation: somewhere to barter, and where the
// hunter works. Each is drawn at (x, z), facing +z.

import * as THREE from 'three';
import type { ArtifactId } from './artifacts';
import { drawArtifact, SIZE } from './artifactShapes';
import { beam, jar } from './homeShapes';
import { ITEMS, type Item } from './inventory';
import { SEASON, type Builder, type Point } from './modelBuilder';

const WOOD = '#6f563c', CART = '#75583d', ROPE = '#d8cba6', HAY = ['#c2aa5e', '#b39a50', '#cdb86e'];

// The trader's blanket. The trader sits behind it. What's on it to barter for
// is drawn on its own (WARES, Village.spread), since it goes as it's bought.
export function blanket(b: Builder, x: number, z: number, [edge, band]: [string, string]) {
  b.during(SEASON.swept, () => {
    for (const [w, d, hex, y] of [[2.6, 1.8, edge, 0.04], [2.2, 1.4, band, 0.055], [2.0, 1.2, edge, 0.07]] as const) b.box(x, y, z, w, 0.02, d, hex, false);
    for (const [dx, dz, s] of [[-0.8, -0.35, 0.42], [-0.5, -0.4, 0.36]]) jar(b, x + dx, 0.08, z + dz, s, '#c98a5c');
  });
}

// One lot on a trader's blanket: `count` of `item`, drawn on a blanket at the
// origin, and found by a box about it (centre x, y, z; width, height, depth).
export interface Ware { item: Item; count: number; called: string; box: [number, number, number, number, number, number]; draw: (b: Builder) => void }

const bundle = (z: number, top: boolean): Ware => ({
  item: 'cartridges', count: 10, called: 'a bundle of ten cartridges', box: [0.75, top ? 0.23 : 0.13, z, 0.28, 0.12, 0.14],
  draw: b => b.posed([0.75, top ? 0.23 : 0.13, z], [0, 0, Math.PI / 2], () => b.drum(0, -0.12, 0, 0.05, 0.05, 0.24, '#e0d5b8', 7)),
});
const haunch = (x: number, z: number, s: number, hex: string): Ware => ({
  item: 'smoked', count: 3, called: 'a smoked haunch', box: [x, 0.15, z, 0.44 * s, 0.18 * s, 0.3 * s],
  draw: b => b.rock(x, 0.15, z, 0.2 * s, 0.08 * s, 0.14 * s, hex, 0.15, 1),
});

// What a trader may have laid out, each lot where it's drawn. Lots of the same
// item are bought from the end of the list first, the top of a pile before the bottom.
export const WARES: Ware[] = [
  bundle(-0.35, false), bundle(-0.21, false), bundle(-0.07, false), bundle(-0.35, true),
  haunch(-0.1, -0.3, 1, '#8f4a3c'), haunch(0.22, -0.28, 0.8, '#9c5544'),
  { item: 'boots', count: 1, called: 'the fur-lined boots', box: [-0.625, 0.22, 0.34, 0.42, 0.3, 0.26],
    draw: b => { for (const dx of [-0.75, -0.5]) b.limb([[dx, 0.08, 0.3], [dx, 0.36, 0.3]], [0.07, 0.08], '#5f4129', 7).rock(dx, 0.12, 0.38, 0.06, 0.05, 0.12, '#5f4129', 0, 0); } },
  { item: 'hat', count: 1, called: 'the fur hat', box: [0, 0.17, 0.3, 0.32, 0.2, 0.32],
    draw: b => b.limb([[0, 0.08, 0.3], [0, 0.2, 0.3], [0, 0.26, 0.3]], [0.15, 0.14, 0.05], '#7d6047', 10) },
  { item: 'coat', count: 1, called: 'the fur coat', box: [0.55, 0.17, 0.3, 0.55, 0.2, 0.42],
    draw: b => b.box(0.55, 0.08, 0.3, 0.55, 0.12, 0.42, '#8a6a4a', false).box(0.55, 0.2, 0.3, 0.5, 0.06, 0.4, '#a08562', false) },
  // Line on a winder, and hooks stuck in a cork.
  { item: 'fishing', count: 1, called: 'the fishing line and hooks', box: [-0.22, 0.13, 0.02, 0.46, 0.1, 0.18],
    draw: b => {
      b.posed([-0.29, 0.08, 0.02], [0, Math.PI / 2 + 0.15, 0], () => {
        b.box(0, 0, 0, 0.09, 0.022, 0.26, WOOD, false);
        for (const s of [1, -1]) for (const z of [0.145, -0.145]) b.box(s * 0.032, 0, z, 0.026, 0.022, 0.04, WOOD, false);
        for (let i = 0; i < 11; i++) b.box(0, 0, -0.085 + i * 0.017, 0.102, 0.03, 0.013, i % 2 ? '#d9cfae' : '#c6b98f', false);
      });
      b.drum(-0.05, 0.08, 0.02, 0.034, 0.03, 0.055, '#b98a58', 10);
      for (let i = 0; i < 6; i++) b.posed([-0.05, 0.13, 0.02], [0, i * 1.05, 0], () => b.limb([[0.018, 0, 0], [0.022, 0.03, 0], [0.036, 0.036, 0], [0.042, 0.024, 0]], [0.0022, 0.0022, 0.0022, 0.001], '#aab0b5', 4));
    } },
];

// An artifact, at the front between the hat and the boots, all of it on the
// blanket's raised middle, or it would hang over the edge of that.
export function artifactWare(id: ArtifactId): Ware {
  const [w, h, d] = SIZE[id], x = -0.28, y = 0.09, z = 0.475;
  return {
    item: id, count: 1, called: `the ${ITEMS[id].name.toLowerCase()}`, box: [x, y + h / 2, z, w + 0.04, h, d],
    draw: b => { b.posed([x, y, z], [0, 0, 0], () => drawArtifact(b, id)); },
  };
}

// A pen of woven withies, with a post at each corner given.
export function pen(b: Builder, corners: [number, number][]) {
  corners.forEach(([x0, z0], i) => {
    const [x1, z1] = corners[(i + 1) % corners.length], long = Math.hypot(x1 - x0, z1 - z0), n = Math.round(long / 0.7);
    for (let k = 0; k < n; k++) b.limb([[x0 + (x1 - x0) * k / n, 0, z0 + (z1 - z0) * k / n], [x0 + (x1 - x0) * k / n, 1.15, z0 + (z1 - z0) * k / n]], [0.045, 0.035], WOOD, 5);
    for (let r = 0; r < 6; r++) beam(b, [x0, 0.15 + r * 0.16, z0], [x1, 0.15 + r * 0.16 + b.random(-0.03, 0.03), z1], 0.025, r % 2 ? '#8a7350' : '#7a6444', 4);
    b.solid.push({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: long, d: 0.2, rot: Math.atan2(-(z1 - z0), x1 - x0), y0: -1, y1: 1.1 });
  });
}

// Rows of vines on poles, the first pole at (x, z), running along z.
export function vines(b: Builder, x0: number, z0: number, rows: number, poles: number) {
  for (let r = 0; r < rows; r++) for (let i = 0; i < poles; i++) {
    const x = x0 + r * 2.1, z = z0 + i * 1.9;
    b.limb([[x, 0, z], [x, 1.5, z]], [0.04, 0.03], WOOD, 5);
    for (let k = 0; k < 3; k++) b.blob(x + b.random(-0.2, 0.2), 0.75 + k * 0.3, z + b.random(-0.3, 0.3), b.random(0.25, 0.4), 0.22, ['#5f7a3a', '#6f8a42', '#4f6a34'][k]);
    if (i % 2) b.blob(x + 0.25, 0.75, z, 0.07, 0.13, '#5a2f52');
    if (i < poles - 1) beam(b, [x, 1.3, z], [x, 1.3, z + 1.9], 0.012, '#8a7350', 3);
  }
}

// A rope along x to tie horses to, with hay strewn under it. They stand on its -z side.
export function hitchingLine(b: Builder, x0: number, x1: number, z: number) {
  const n = Math.round((x1 - x0) / 3.2);
  for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n; b.limb([[x, -0.4, z], [x, 1.4, z]], [0.085, 0.065], CART, 6); b.wall(x, z, 0.2, 0.2, 1.4); }
  beam(b, [x0, 1.2, z], [x1, 1.2, z], 0.03, ROPE, 5);
  for (let x = x0 + 0.8; x < x1 - 0.4; x += 0.47) b.rock(x, 0.1, z + 0.35 + b.random(-0.2, 0.2), 0.42, b.random(0.14, 0.26), 0.35, HAY[Math.floor(b.random(0, 3))], 0.3, 0);
}

// Dyed felts hung out to dry, the first at x0 and the rest towards -x, two between each pair of posts.
export function feltLine(b: Builder, x0: number, z: number, hexes: string[]) {
  const spans = Math.ceil(hexes.length / 2);
  for (let i = 0; i <= spans; i++) b.limb([[x0 - i * 3.8, -0.4, z], [x0 - i * 3.8, 2.5, z]], [0.07, 0.05], CART, 6);
  for (let i = 0; i < spans; i++) b.limb(Array.from({ length: 5 }, (_, k): Point => [x0 - i * 3.8 - k * 0.95, 2.4 - Math.sin(k / 4 * Math.PI) * 0.1, z]), Array(5).fill(0.018), ROPE, 4);
  hexes.forEach((hex, i) => {
    const x = x0 - 0.95 - i * 1.9, low = 0.55 + b.random(0, 0.45);
    b.loft(Array.from({ length: 6 }, (_, v) => Array.from({ length: 6 }, (_, k): Point => [x + (k / 5 - 0.5) * 1.5, 2.33 - (2.33 - low) * v / 5, z + Math.sin(k * 1.4 + i) * 0.07 * v / 5 + Math.sin(v * 0.9 + i) * 0.05])), hex, 0.05);
    b.wall(x, z, 1.4, 0.15, 2.3);
  });
}

// A net hung to dry over a rail between two posts, its foot at height y, with floats along it.
export function net(b: Builder, [x0, z0]: [number, number], [x1, z1]: [number, number], y: number) {
  const CORD = '#c9bd9a', top = y + 1.75, long = Math.hypot(x1 - x0, z1 - z0), n = Math.round(long / 0.28), at = (u: number, v: number): Point => [x0 + (x1 - x0) * u, top - v * (1.45 + Math.sin(u * 9) * 0.12) - Math.sin(u * Math.PI) * 0.12, z0 + (z1 - z0) * u + Math.sin(u * 14) * 0.06 * v];
  for (const u of [0, 1]) b.limb([[x0 + (x1 - x0) * u, -3, z0 + (z1 - z0) * u], [x0 + (x1 - x0) * u, top + 0.2, z0 + (z1 - z0) * u]], [0.09, 0.06], '#857a68', 6);
  b.limb(Array.from({ length: 5 }, (_, i) => at(i / 4, 0)), Array(5).fill(0.025), CORD, 4);
  for (let i = 0; i <= n; i++) beam(b, at(i / n, 0), at(i / n, 1), 0.008, CORD, 3);
  for (let r = 1; r <= 5; r++) b.limb(Array.from({ length: 9 }, (_, i) => at(i / 8, r / 5)), Array(9).fill(0.008), CORD, 3);
  for (let i = 0; i <= n; i += 2) b.rock(...at(i / n, 1), 0.07, 0.07, 0.07, ['#d9694a', '#eadfc0', '#39a6a3'][i / 2 % 3], 0, 1);
}

// Eels hung in a row from a pole between two points.
export function eels(b: Builder, from: Point, to: Point, count: number) {
  beam(b, from, to, 0.03, '#5d4c3a');
  for (let i = 0; i < count; i++) {
    const u = (i + 0.5) / count, [x, y, z] = from.map((v, k) => v + (to[k] - v) * u), long = b.random(0.6, 0.85), s = b.random(-0.04, 0.04);
    b.limb([[x, y, z], [x + s, y - long * 0.35, z - s], [x - s, y - long * 0.7, z + s], [x + s, y - long, z]], [0.035, 0.042, 0.034, 0.008], i % 3 ? '#4d3c2c' : '#6b4c2e', 6);
  }
}

// Wicker traps for eels, stacked on their sides, their mouths to +z.
export function traps(b: Builder, x: number, y: number, z: number) {
  for (const [dx, dy] of [[-0.42, 0], [0, 0], [0.42, 0], [-0.21, 0.36], [0.21, 0.36]]) b.posed([x + dx, y + 0.2 + dy, z - 0.6], [Math.PI / 2, 0, 0], () => {
    b.limb([[0, 0, 0], [0, 0.25, 0], [0, 0.8, 0], [0, 1.1, 0], [0, 1.25, 0]], [0.06, 0.16, 0.19, 0.12, 0.2], '#a08450', 9, 0, { cap: -1.5 });
    for (const t of [0.3, 0.55, 0.8]) b.drum(0, t, 0, 0.195, 0.195, 0.03, '#6f5f3c', 9);
  });
}

// The shield of a soldier in one of the armies the Brennoi walked away from: the
// empire's own foot's, round and red, or the Hargan riders', long and blue, whom
// the second capital had hired (brennoiVillage.ts).
// Drawn lying against a wall at `at`, facing +z unless turned.
export type Army = 'empire' | 'riders';
export function shield(b: Builder, at: Point, facing: number, army: Army, s = 1, roll = 0) {
  const disc = (rx: number, ry: number, deep: number, hex: string, z: number, sides = 18) => b.add(new THREE.CylinderGeometry(1, 1, deep, sides).rotateX(Math.PI / 2).scale(rx * s, ry * s, 1).translate(0, 0, z), hex, 0.14);
  b.posed(at, [0, facing, 0], () => b.posed([0, 0, 0], [0, 0, roll], () => {
    if (army === 'empire') {
      disc(0.5, 0.5, 0.08, '#b39a5e', 0.03); disc(0.43, 0.43, 0.09, '#96382c', 0.04); disc(0.2, 0.2, 0.1, '#cfc2a0', 0.045);
      for (let i = 0; i < 4; i++) b.posed([0, 0, 0.085], [0, 0, i * Math.PI / 4], () => b.box(0, -0.42 * s, 0, 0.045 * s, 0.84 * s, 0.02, '#cfc2a0', false));
      b.rock(0, 0, 0.11, 0.12 * s, 0.12 * s, 0.09, '#b39a5e', 0, 1);
    } else {
      disc(0.36, 0.68, 0.08, '#8f9498', 0.03, 8); disc(0.3, 0.61, 0.09, '#3f5a78', 0.04, 8);
      disc(0.17, 0.17, 0.1, '#c08a3a', 0.045); disc(0.1, 0.1, 0.11, '#3f5a78', 0.045);
      b.box(0, -0.6 * s, 0.085, 0.05 * s, 1.2 * s, 0.02, '#c08a3a', false);
    }
  }));
}

// A soldier's helmet, open side down, its brim at height y.
export function helmet(b: Builder, x: number, y: number, z: number, army: Army) {
  const hex = army === 'empire' ? '#a58a4c' : '#82878a';
  b.limb([[x, y, z], [x, y + 0.12, z], [x, y + 0.22, z]], [0.15, 0.14, 0.07], hex, 10);
  if (army === 'empire') b.box(x, y + 0.2, z, 0.03, 0.1, 0.26, '#96382c', false); else b.limb([[x, y + 0.22, z], [x, y + 0.4, z]], [0.04, 0.008], hex, 5);
}

// One turned over and hung up, with embers in it, for a lamp. Its cords are tied at height y.
export function helmetLamp(b: Builder, x: number, y: number, z: number, army: Army) {
  const low = y - 0.62, hex = army === 'empire' ? '#a58a4c' : '#82878a';
  for (let i = 0; i < 3; i++) { const a = i * 2.1; beam(b, [x, y, z], [x + Math.cos(a) * 0.15, low + 0.2, z + Math.sin(a) * 0.15], 0.008, '#2f251d', 3); }
  b.limb([[x, low, z], [x, low + 0.1, z], [x, low + 0.22, z]], [0.06, 0.14, 0.16], hex, 10, 0, { cap: -0.4 });
  for (let i = 0; i < 5; i++) b.blob(x + Math.cos(i * 1.3) * 0.07, low + 0.2, z + Math.sin(i * 1.3) * 0.07, 0.06, 0.05, i % 2 ? '#ff9a3c' : '#e8622c', 0.9);
  b.limb([[x, low + 0.2, z], [x, low + 0.42, z]], [0.07, 0.01], '#ffc65a', 5, 0, { glow: 1 });
  b.light([x, low + 0.3, z], 2.4, '#ff9f4a');
}

// A bell hung by a cord tied at height y.
export function bell(b: Builder, x: number, y: number, z: number, drop: number, r: number) {
  const top = y - drop, BRONZE = '#9a8346';
  beam(b, [x, y, z], [x, top, z], 0.01, '#3f2f22', 3);
  b.limb([[x, top - r * 2.1, z], [x, top - r * 1.8, z], [x, top - r, z], [x, top - r * 0.25, z], [x, top, z]], [r * 1.12, r * 0.95, r * 0.7, r * 0.55, r * 0.2], BRONZE, 10);
  b.rock(x, top - r * 2.2, z, r * 0.2, r * 0.22, r * 0.2, '#4a4033', 0, 0);
}

// A hive made from a hollow length of trunk, with a bark lid and a stone to hold it on.
export function logHive(b: Builder, x: number, z: number, s = 1) {
  b.box(x, 0, z, 0.75 * s, 0.22, 0.75 * s, '#7d786c', false);
  b.limb([[x, 0.2, z], [x, 0.75 * s, z], [x, 1.3 * s, z]], [0.34 * s, 0.31 * s, 0.32 * s], '#75593d', 10, 0.06);
  b.posed([x, 1.3 * s, z], [0.12, 0, 0], () => b.drum(0, 0, 0, 0.5 * s, 0.46 * s, 0.1, '#4f3d2c', 9));
  b.rock(x, 1.45 * s, z, 0.16, 0.1, 0.14, '#8d887a', 0.2, 0).box(x, 0.55 * s, z + 0.31 * s, 0.16, 0.05, 0.05, '#1b1814', false);
  b.wall(x, z, 0.8 * s, 0.8 * s, 1.4);
}

// Wood burning slowly to charcoal under a mound of earth, `r` metres across the half.
export function charcoalMound(b: Builder, x: number, z: number, r: number) {
  b.rock(x, 0.05, z, r, r * 0.82, r, '#57493a', 0.07, 2);
  for (let i = 0; i < 11; i++) { const a = i / 11 * Math.PI * 2; b.rock(x + Math.cos(a) * r * 0.98, 0.1, z + Math.sin(a) * r * 0.98, 0.35, 0.22, 0.3, i % 3 ? '#66713f' : '#4a3f33', 0.2, 1); }
  for (let i = 0; i < 6; i++) { const a = i * 1.05 + 0.4; b.add(new THREE.IcosahedronGeometry(0.09, 0).translate(x + Math.cos(a) * r * 0.85, r * 0.42, z + Math.sin(a) * r * 0.85), '#ff7a2c', 0.1, 0.8); } // breathing holes
  b.drum(x, r * 0.78, z, 0.2, 0.14, 0.12, '#2b241d', 8).light([x, r * 0.8, z], 1.6, '#ff7a35').wall(x, z, r * 1.8, r * 1.8, r * 0.85);
}

// Pelts stretched to dry and rabbits hung up, with a table before them to work at.
export function peltRack(b: Builder, x: number, z: number) {
  for (const dx of [-1.3, 0, 1.3]) b.limb([[x + dx, 0, z], [x + dx, 2.0, z]], [0.055, 0.045], WOOD, 6);
  beam(b, [x - 1.5, 1.95, z], [x + 1.5, 1.95, z], 0.045, WOOD);
  for (const [dx, hex] of [[-0.95, '#8a6a4a'], [-0.35, '#a08562']] as const) b.loft([[0.2, 1.85], [0.24, 1.55], [0.17, 1.2], [0.25, 0.85], [0.08, 0.65]].map(([w, y]): Point[] => [[x + dx - w, y, z + 0.04], [x + dx, y, z + 0.08], [x + dx + w, y, z + 0.04]]), hex, 0.12);
  for (const dx of [0.4, 0.75, 1.05]) b.limb([[x + dx, 1.9, z + 0.05], [x + dx, 1.6, z + 0.07], [x + dx, 1.38, z + 0.06]], [0.02, 0.07, 0.05], '#9a8468', 6);
  b.box(x + 0.2, 0.62, z + 1.55, 1.5, 0.1, 0.65, WOOD).box(x - 0.4, 0, z + 1.55, 0.14, 0.62, 0.5, WOOD, false).box(x + 0.8, 0, z + 1.55, 0.14, 0.62, 0.5, WOOD, false);
  b.rock(x + 0.1, 0.8, z + 1.55, 0.3, 0.1, 0.18, '#8f4a3c', 0.15, 1);
}
