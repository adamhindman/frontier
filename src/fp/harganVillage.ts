// The Hargan village, for village.html. Their forebears were the cavalry that
// broke the empire, and they still camp as cavalry did: carts in two straight
// ranks, a riding way between, the chief's hall at its head. All of it is on
// wheels, and the grass grows back when they go. The riding way runs along z,
// coming in from +z. Laid out by hand for now.

import * as THREE from 'three';
import { beam, buildHome, jar } from './homeShapes';
import { buildHumbleHome, hearth, type Variation } from './humbleHomes';
import { Builder, type Point } from './modelBuilder';
import { treeShape } from './trees';
import { Village } from './village';
import { blanket, peltRack } from './villageProps';

const TIMBER = '#75583d', DARK = '#4d3826', ROPE = '#d8cba6', RED = '#8e3b2c', BLUE = '#3c5878', CREAM = '#d8cdb4', OCHRE = '#c08a3a', GILT = '#c9a13e', IRON = '#34302d';

const RANK = 13;                        // metres from the middle of the way to each rank
const HALL = -26, FIRE = -11.5;         // the chief's hall, and the fire before it
const RING = { x: 31, z: -5, r: 5.6, fence: 7.8 }; // where horses are schooled
const LINE = { z: 14.5, x0: 24.5, x1: 37.5 };      // the rope they're tied to
const WRIGHT = { x: -34, z: 14 };                  // where carts are mended

// Where riders go: up the way, out between the carts, and back behind them.
const RIDE = [{ x: 0, z: 36 }, { x: 0, z: 12 }, { x: 0, z: -1 }, { x: 7, z: -4.2 }, { x: 19, z: -4.2 }, { x: 20.6, z: 4 }, { x: 20.6, z: 23 }, { x: 14, z: 32 }, { x: 5, z: 39 }];

// Each family's cart: its felt, and its colours.
const PALE = ['#b9ae95', '#aca188', '#c4baa2', '#a0957c'], BROWN = ['#8f7a60', '#846f56', '#9a866c', '#77634c'], GREY = ['#8b8c88', '#7f807c', '#989993', '#73746f'];
const CARTS: { x: number; z: number; plan: Variation }[] = [
  { x: -RANK, z: -12, plan: {} },
  { x: -RANK, z: 1, plan: { seed: 'b', felt: BROWN, cloth: [OCHRE, '#e2d7bd', RED], awning: false } },
  { x: -RANK, z: 14, plan: { seed: 'c', felt: GREY, cloth: [BLUE, '#d9c9a0', OCHRE] } },
  { x: RANK, z: -12, plan: { seed: 'd', felt: PALE, cloth: ['#6d2f3c', '#d9c9a0', '#4d6b62'] } },
  { x: RANK, z: 1, plan: { seed: 'e', felt: GREY, cloth: ['#4d6b62', '#e2d7bd', OCHRE] } },
  { x: RANK, z: 14, plan: { seed: 'f', felt: BROWN, cloth: [RED, CREAM, BLUE], awning: false } },
];

// How far a point is from a path through points.
function fromPath(x: number, z: number, path: { x: number; z: number }[], closed = false) {
  let best = Infinity;
  for (let i = 0; i < path.length - (closed ? 0 : 1); i++) {
    const a = path[i], c = path[(i + 1) % path.length], dx = c.x - a.x, dz = c.z - a.z;
    const t = THREE.MathUtils.clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz), 0, 1);
    best = Math.min(best, Math.hypot(x - a.x - dx * t, z - a.z - dz * t));
  }
  return best;
}

export class HarganVillage extends Village {
  constructor(material: THREE.Material) {
    super(material, 'hargan');
    this.worn();
    this.house(buildHome('hargan'), 0, HALL, 0);
    // The far rank is the near one mirrored, so they stand eye to eye.
    CARTS.forEach(({ x, z, plan }, i) => {
      const home = buildHumbleHome('hargan', plan), facing = x < 0 ? Math.PI / 2 : -Math.PI / 2, mirror = x < 0;
      this.house(home, x, z, facing, mirror);
      if (i % 2 === 0) this.sitOutside(home, x, z, facing, mirror, { woman: i % 4 === 0 });
    });
    // The emperor, where their forebears pulled him down.
    this.ruin('toppled_statue', 'fallen', -12, 33, 0.9);
    this.furnish();
    this.settle();
  }

  // Grass trodden away where they ride, walk, tie horses and school them, and
  // the ruts of the carts that brought them.
  private worn() {
    const soft = THREE.MathUtils.smoothstep, ruts = [{ x: 0, z: 34 }, { x: -3, z: 44 }, { x: -12, z: 56 }, { x: -24, z: 66 }];
    this.turf(-44, -44, 46, 66, 0.03, 0.55, (x, z) => {
      const rough = Math.sin(x * 1.3 + z * 0.7) * Math.sin(z * 1.1 - x * 0.4) * 0.6 + Math.sin(x * 3.1) * Math.sin(z * 2.7) * 0.3;
      const way = z > FIRE ? (1 - soft(Math.abs(x) + rough, 1.6, 5.5)) * (1 - soft(z, 26, 42) * 0.6) : 0;
      const fire = 1 - soft(Math.hypot(x, z - FIRE) + rough, 3, 6.5), door = 1 - soft(Math.hypot(x / 1.4, z + 19) + rough, 1.5, 4.5);
      const track = 1 - soft(fromPath(x, z, RIDE, true) + rough * 0.5, 0.4, 1.7);
      const ring = 1 - soft(Math.abs(Math.hypot(x - RING.x, z - RING.z) - RING.r) + rough * 0.4, 0.5, 1.5);
      const line = 1 - soft(Math.hypot(Math.max(0, Math.abs(x - 31) - 5.5), (z - 13.5)) + rough, 1, 3);
      const rut = (1 - soft(Math.abs(fromPath(x, z, ruts) - 1.05), 0.15, 0.5)) * (z > 30 ? 0.8 : 0);
      const edge = soft(Math.min(x + 44, 46 - x, z + 44, 66 - z), 0, 5);
      return Math.min(1, Math.max(way, fire, door, track * 0.8, ring, line, rut)) * edge * 0.95;
    });
  }

  private furnish() {
    const b = new Builder('hargan-village');
    // Standards in pairs up the riding way: a lance as tall as a tree, a long banner each.
    const standard = (x: number, z: number, h: number, hexes: string[], torn = 0) => {
      const side = Math.sign(x), w = torn ? 1.7 : 1.05, long = h * 0.56, top = h - 0.9, y = (v: number) => top - 0.06 - v * long;
      b.limb([[x, -0.6, z], [x, h * 0.5, z], [x, h, z]], [0.1, 0.08, 0.05], DARK, 7);
      b.limb([[x, h, z], [x, h + 0.2, z], [x, h + 0.95, z]], [0.05, 0.13, 0.01], GILT, 4);
      for (const k of [0.3, 0.36]) b.drum(x, h * k, z, 0.13, 0.13, 0.12, GILT, 8);
      beam(b, [x - side * 0.15, top, z], [x + side * (w + 0.2), top, z], 0.04, DARK);
      // Bands of colour with a running border, the foot cut to two points, or in rags.
      const foot = (u: number) => torn ? 0.72 + 0.28 * Math.abs(Math.sin(u * 17 + 1) * Math.cos(u * 7)) : 1 - 0.14 * (1 - Math.abs(u - 0.5) * 2);
      const at = (u: number, v: number, out = 0): Point => [x + side * (0.1 + u * w), y(v * foot(u)), z + Math.sin(v * 5 + u) * 0.12 * v + out];
      const n = 10;
      for (let i = 0; i < n; i++) b.loft([i / n, (i + 1) / n].map(v => Array.from({ length: 9 }, (_, k) => at(k / 8, v))), hexes[[0, 0, 1, 0, 0, 0, 2, 0, 0, 0][i]], 0.05);
      for (const face of [0.03, -0.03]) for (const [v, r, hex] of [[0.4, 0.3, hexes[1]], [0.4, 0.17, hexes[2]]] as const) { // a wheel, sewn on both faces
        const ring = Array.from({ length: 13 }, (_, k): Point => { const a = k / 12 * Math.PI * 2, q = at(0.5, v, face * (r < 0.2 ? 1.6 : 1)); return [q[0] + Math.cos(a) * r * (w / 1.05), q[1] + Math.sin(a) * r * (w / 1.05), q[2]]; });
        b.loft([ring, ring.map(() => at(0.5, v, face * (r < 0.2 ? 1.6 : 1)))], hex, 0.04);
      }
      b.wall(x, z, 0.3, 0.3, 4);
    };
    for (const s of [1, -1]) { standard(s * 5.3, 33, 8.6, [RED, CREAM, OCHRE]); standard(s * 5.3, 7.6, 7.8, [BLUE, OCHRE, CREAM]); }
    // And the old army's own, kept by the hall: faded, and in rags.
    standard(-5.6, -18.2, 9.4, ['#48506b', '#a08c58', '#8b8168'], 1);
    for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2; b.rock(-5.6 + Math.cos(a) * 0.45, 0.12, -18.2 + Math.sin(a) * 0.45, 0.24, 0.22, 0.22, '#8f887a', 0.25, 0); }

    // The horn that sounded the charge, longer than a person, on its trestle.
    const hx = 5.4, hz = -17.6;
    b.limb([[hx - 0.9, 1.5, hz + 0.9], [hx - 0.5, 1.22, hz + 0.6], [hx + 0.1, 1.08, hz], [hx + 0.75, 1.22, hz - 0.55], [hx + 1.15, 1.75, hz - 0.8]], [0.035, 0.07, 0.13, 0.22, 0.36], '#d9cba8', 12, 0, { cap: -0.5 });
    for (const [x, y, z, r] of [[hx - 0.5, 1.22, hz + 0.6, 0.09], [hx + 0.1, 1.08, hz, 0.15], [hx + 0.75, 1.22, hz - 0.55, 0.24]]) b.rock(x, y, z, r, r, r * 0.9, GILT, 0, 1);
    for (const [x, z, y] of [[hx - 0.35, hz + 0.45, 1.1], [hx + 0.6, hz - 0.42, 1.0]]) for (const s of [1, -1]) beam(b, [x + s * 0.4, 0, z + s * 0.4], [x - s * 0.09, y + 0.1, z - s * 0.09], 0.05, DARK);
    b.wall(hx + 0.1, hz, 1.2, 1.2, 1.4);

    // The common fire: a bar on two forked posts, a cauldron and a joint over the flames.
    hearth(b, 0, FIRE); hearth(b, 0.75, FIRE); hearth(b, -0.75, FIRE);
    for (const s of [1, -1]) { b.limb([[s * 1.75, -0.3, FIRE], [s * 1.7, 1.75, FIRE]], [0.075, 0.06], TIMBER, 6); for (const t of [1, -1]) beam(b, [s * 1.7, 1.68, FIRE], [s * 1.7, 1.98, FIRE + t * 0.16], 0.045, TIMBER); }
    beam(b, [-2, 1.82, FIRE], [2, 1.82, FIRE], 0.05, DARK, 6);
    beam(b, [0.7, 1.8, FIRE], [0.7, 1.1, FIRE], 0.014, IRON, 3);
    b.limb([[0.7, 0.62, FIRE], [0.7, 0.76, FIRE], [0.7, 1.1, FIRE]], [0.18, 0.36, 0.32], IRON, 11, 0, { cap: 0 });
    b.rock(-0.7, 1.02, FIRE, 0.4, 0.19, 0.2, '#7d4630', 0.12, 1);
    for (const x of [-1.05, -0.35]) beam(b, [x, 1.8, FIRE], [x, 1.05, FIRE], 0.012, IRON, 3);
    // Round it, whatever's to hand to sit on: chests, and bales of felt.
    this.seats.forEach(({ a, chest }, i) => {
      const x = Math.sin(a) * 3.1, z = FIRE + Math.cos(a) * 3.1;
      b.posed([x, 0, z], [0, a, 0], () => {
        if (chest) b.box(0, 0, 0, 1.15, 0.43, 0.5, TIMBER, false).box(0, 0.43, 0, 1.2, 0.06, 0.56, [RED, BLUE, OCHRE][i % 3], false);
        else b.posed([0, 0.25, 0], [0, 0, Math.PI / 2], () => { b.drum(0, -0.6, 0, 0.25, 0.25, 1.2, [CREAM, '#998e77'][i % 2], 10); for (const y of [-0.35, 0.35]) b.drum(0, y, 0, 0.262, 0.262, 0.05, RED, 10); });
      });
      b.solid.push({ x, z, w: 1.2, d: 0.5, rot: a, y0: -1, y1: 0.5 });
    });

    // The trader's blanket, where you come in, with a bale behind it; and the hunter's rack.
    blanket(b, 5.9, 23.6, [BLUE, CREAM]);
    b.posed([6, 0.25, 21.85], [0, 0, Math.PI / 2], () => { b.drum(0, -0.6, 0, 0.25, 0.25, 1.2, CREAM, 10); for (const y of [-0.35, 0.35]) b.drum(0, y, 0, 0.262, 0.262, 0.05, RED, 10); });
    peltRack(b, -6.4, 22.5);

    this.horses(b);
    this.felt(b);
    this.wright(b);

    for (const [x, z, s] of [[40, -24, 1.2], [42.5, -20.5, 0.9], [-38, -30, 1.1]]) {
      b.posed([x, -0.1, z], [0, x, 0.06], () => b.addColored(treeShape('birch').scale(s, s, s)));
      b.solid.push({ x, z, w: 0.7, d: 0.7, y0: 0, y1: 4 });
    }
    this.put(b.build(), 0, 0, 0);
    this.smokeAt(0, 1.3, FIRE, 17);
  }

  // Where people sit about the fire, as angles round it from +z.
  private get seats() { return [{ a: 0.75, chest: true }, { a: 1.65, chest: false }, { a: 2.5, chest: true }, { a: -0.75, chest: false }, { a: -1.6, chest: true }, { a: -2.5, chest: false }]; }

  // The ring where horses are schooled, and the line where they're tied.
  private horses(b: Builder) {
    const { x, z, fence } = RING, n = 18, gate = 13; // its gap faces the carts
    const post = (i: number): [number, number] => [x + Math.sin(i / n * Math.PI * 2) * fence, z + Math.cos(i / n * Math.PI * 2) * fence];
    for (let i = 0; i < n; i++) {
      const [x0, z0] = post(i), [x1, z1] = post(i + 1);
      b.limb([[x0, -0.3, z0], [x0, 1.45, z0]], [0.07, 0.055], TIMBER, 6).rock(x0, 1.5, z0, 0.07, 0.08, 0.07, i % 2 ? RED : CREAM, 0, 0);
      if (i === gate) continue;
      for (const y of [0.6, 1.15]) b.limb([[x0, y, z0], [(x0 + x1) / 2, y - 0.07, (z0 + z1) / 2], [x1, y, z1]], [0.02, 0.02, 0.02], ROPE, 4);
      const rag = [0.35, 0.7];
      for (const t of rag) { const px = x0 + (x1 - x0) * t, pz = z0 + (z1 - z0) * t; b.loft([0, 1].map(v => [-0.09, 0.09].map((u): Point => [px + (x1 - x0) / 3 * u, 1.1 - v * 0.32, pz + (z1 - z0) / 3 * u + v * 0.04])), [RED, BLUE, OCHRE][(i + (t > 0.5 ? 1 : 0)) % 3], 0.05); }
      b.solid.push({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: Math.hypot(x1 - x0, z1 - z0), d: 0.15, rot: Math.atan2(-(z1 - z0), x1 - x0), y0: -1, y1: 1.2 });
    }
    const { x0, x1, z: lz } = LINE;
    for (let i = 0; i <= 4; i++) { const px = x0 + (x1 - x0) * i / 4; b.limb([[px, -0.4, lz], [px, 1.4, lz]], [0.085, 0.065], TIMBER, 6); b.wall(px, lz, 0.2, 0.2, 1.4); }
    beam(b, [x0, 1.2, lz], [x1, 1.2, lz], 0.03, ROPE, 5);
    // Hay along it, and a trough hollowed from a trunk.
    for (let i = 0; i < 26; i++) b.rock(x0 + 0.8 + i * 0.47, 0.1, lz + 0.35 + b.random(-0.2, 0.2), 0.42, b.random(0.14, 0.26), 0.35, ['#c2aa5e', '#b39a50', '#cdb86e'][i % 3], 0.3, 0);
    b.posed([LINE.x1 + 2.4, 0.32, lz - 2], [Math.PI / 2, 0, 0.2], () => b.drum(0, -1.3, 0, 0.36, 0.36, 2.6, TIMBER, 9));
    b.posed([LINE.x1 + 2.4, 0.62, lz - 2], [0, -0.2, 0], () => b.box(0, 0, 0, 0.5, 0.075, 2.3, '#4f7c94', false));
    b.wall(LINE.x1 + 2.4, lz - 2, 0.8, 2.6, 0.7);
    // Spare saddles, over a rail.
    beam(b, [x0 - 0.2, 0.95, lz + 3], [x0 + 3, 0.95, lz + 3], 0.06, TIMBER, 6);
    for (const px of [x0 - 0.1, x0 + 2.9]) for (const s of [1, -1]) beam(b, [px, 0.97, lz + 3], [px, 0, lz + 3 + s * 0.35], 0.045, DARK);
    for (const [i, hex] of [RED, OCHRE, BLUE].entries()) {
      const sx = x0 + 0.5 + i;
      b.loft([-0.3, 0.3].map(u => [[-0.22, 0.5], [-0.16, 0.95], [0, 1.06], [0.16, 0.95], [0.22, 0.5]].map(([w, y]): Point => [sx + u, y, lz + 3 + w])), hex, 0.05);
      b.rock(sx, 1.1, lz + 3, 0.24, 0.06, 0.17, '#5f4129', 0, 1).rock(sx + 0.25, 1.18, lz + 3, 0.05, 0.1, 0.1, DARK, 0, 1);
    }
  }

  // Felt, which everything's made of: rolled hard on a long table, then dyed and hung.
  private felt(b: Builder) {
    const tx = -24.5, tz = 11;
    b.box(tx, 0.68, tz, 1.7, 0.1, 5.4, TIMBER);
    for (const z of [-2.3, 0, 2.3]) for (const s of [1, -1]) b.box(tx + s * 0.65, 0, tz + z, 0.14, 0.68, 0.14, DARK, false);
    b.box(tx, 0.78, tz - 0.7, 1.45, 0.05, 3.6, CREAM, false);
    for (let i = 0; i < 5; i++) b.posed([tx, 0.835, tz - 2.1 + i * 0.62], [0, Math.PI / 4, 0], () => b.box(0, 0, 0, 0.36, 0.012, 0.36, i % 2 ? RED : BLUE, false)); // a pattern laid in
    b.posed([tx, 1.02, tz + 1.15], [0, 0, Math.PI / 2], () => b.drum(0, -0.85, 0, 0.24, 0.24, 1.7, CREAM, 12).drum(0, -1.1, 0, 0.05, 0.05, 2.2, DARK, 6));
    for (let i = 0; i < 9; i++) b.blob(tx - 1.9 + (i % 3) * 0.4, 0.2 + Math.floor(i / 6) * 0.25, tz - 1.6 + Math.floor(i / 3) * 0.35, 0.3, 0.22, i % 4 ? '#d9d0bb' : '#a3957e'); // wool
    // Three vats of dye, each over its own embers, and what came out of them.
    ([BLUE, OCHRE, RED] as const).forEach((hex, i) => {
      const x = -23.5 - i * 2.1, z = -1.5;
      b.drum(x, 0.12, z, 0.6, 0.68, 0.72, TIMBER, 14).drum(x, 0.3, z, 0.66, 0.67, 0.06, IRON, 14).drum(x, 0.66, z, 0.685, 0.69, 0.06, IRON, 14).drum(x, 0.79, z, 0.6, 0.6, 0.06, hex, 14);
      beam(b, [x + 0.3, 0.6, z], [x - 0.35, 1.6, z + 0.2], 0.025, DARK);
      b.wall(x, z, 1.1, 1.1, 0.9);
      for (let k = 0; k < 8; k++) b.rock(x + Math.cos(k * 0.8) * 0.72, 0.06, z + Math.sin(k * 0.8) * 0.72, 0.16, 0.12, 0.16, '#7f7a70', 0.25, 0);
    });
    for (const [row, z] of [-6.2, -9.4].entries()) {
      for (const x of [-21.8, -25.6, -29.4]) b.limb([[x, -0.4, z], [x, 2.5, z]], [0.07, 0.05], TIMBER, 6);
      for (const x of [-21.8, -25.6]) b.limb(Array.from({ length: 5 }, (_, i): Point => [x - i * 0.95, 2.4 - Math.sin(i / 4 * Math.PI) * 0.1, z]), Array(5).fill(0.018), ROPE, 4);
      for (let i = 0; i < 4; i++) {
        const x = -22.75 - i * 1.9 - (i > 1 ? 0.05 : 0), hex = [BLUE, OCHRE, RED, CREAM, '#4d6b62', RED, BLUE, OCHRE][row * 4 + i], low = 0.55 + ((i * 7 + row * 3) % 4) * 0.14;
        b.loft(Array.from({ length: 6 }, (_, v) => Array.from({ length: 6 }, (_, k): Point => [x + (k / 5 - 0.5) * 1.5, 2.33 - (2.33 - low) * v / 5, z + Math.sin(k * 1.4 + i) * 0.07 * v / 5 + Math.sin(v * 0.9 + i) * 0.05])), hex, 0.05);
        b.wall(x, z, 1.4, 0.15, 2.3);
      }
    }
  }

  // A cart with its wheel off, and the wheel being mended.
  private wright(b: Builder) {
    const { x, z } = WRIGHT;
    const wheel = (r: number) => { b.drum(0, -0.08, 0, r, r, 0.16, TIMBER, 14).drum(0, -0.17, 0, 0.14, 0.14, 0.34, DARK, 8); for (const q of [-0.24, 0.24]) b.box(q, -0.11, 0, 0.09, 0.22, r * 1.45, DARK, false); };
    b.posed([x, 0, z], [0, 0.35, 0], () => {
      for (let i = 0; i < 9; i++) b.box(0, 0.85, -1.75 + i * 0.43, 2.4, 0.1, 0.4, i % 3 ? TIMBER : '#68503a', false);
      for (const q of [-1.2, 1.2]) beam(b, [-1.4, 0.6, q], [1.4, 0.6, q], 0.08, DARK, 6);
      for (const [wx, wz] of [[-1.35, -1.2], [-1.35, 1.2], [1.35, -1.2]]) b.posed([wx, 0.62, wz], [0, 0, Math.PI / 2], () => wheel(0.62));
      b.box(1.0, 0, 1.2, 0.5, 0.24, 0.5, DARK, false).box(1.0, 0.24, 1.2, 0.42, 0.24, 0.44, TIMBER, false); // propped on blocks
      for (const s of [1, -1]) { b.box(s * 1.17, 0.95, 0, 0.07, 0.4, 3.8, DARK, false); beam(b, [s * 0.8, 0.8, -2], [s * 0.35, 0.1, -4.6], 0.07, TIMBER, 6); }
      for (const h of [-1.4, 0, 1.4]) b.limb(Array.from({ length: 9 }, (_, i): Point => { const a = i / 8 * Math.PI; return [Math.cos(a) * 1.15, 1.3 + Math.sin(a) * 1.15, h]; }), Array(9).fill(0.035), TIMBER, 5); // its bare hoops
    });
    b.solid.push({ x, z, w: 2.9, d: 4, rot: 0.35, y0: -1, y1: 1.3 });
    b.drum(x + 4, 0, z + 0.8, 0.4, 0.36, 0.62, DARK, 10);
    b.posed([x + 4, 0.71, z + 0.8], [0, 0.6, 0], () => wheel(0.62));
    b.posed([x + 2.6, 0.58, z - 2], [0.12, 0.8, Math.PI / 2], () => wheel(0.62));
    b.wall(x + 4, z + 0.8, 1.1, 1.1, 0.85);
    for (let i = 0; i < 6; i++) b.posed([x + 5.6 + (i % 3) * 0.2, 0.1 + Math.floor(i / 3) * 0.16, z - 1], [0, 0.05 * i, 0], () => b.box(0, -0.06, 0, 0.16, 0.12, 2.4, i % 2 ? '#a98a60' : '#947650', false)); // planks
    jar(b, x + 3.2, 0, z + 1.9, 0.5, '#4a3a30');
  }

  private settle() {
    // Those you'd come to see.
    this.add('the chief', 1.5, -18.6, -0.1, 'stand', { woman: true, as: 'chief', dye: 0 });
    this.add('the trader', 6, 22.2, 0, 'sit', { as: 'trader', dye: 1 });
    this.add('the hunter', -6.2, 24.9, Math.PI, 'work', { woman: true, as: 'hunter', dye: 2 });
    this.add('the horn-keeper', 4.2, -15.7, 0.1, 'stand', { as: 'keeper', dye: 2 });
    // On horseback: one at a trot, and a child on a pony keeping up behind.
    this.ride(RIDE, 0, 48, 3.3, { saddle: RED });
    this.ride(RIDE, 0.6, 55, 3.3, { child: true, woman: true, size: 0.72, saddle: OCHRE });
    this.ride(RIDE, 20.6, 8, 3.3, { woman: true, saddle: BLUE });
    this.school(RING.x, RING.z, RING.r, 3.7, { dye: 1 });
    // At the rope: some saddled, one being brushed, and mares and foals loose beyond.
    for (let i = 0; i < 5; i++) this.beast('horse', 25.9 + i * 2.5, LINE.z - 1.75, (i % 2 - 0.5) * 0.25, { saddle: [RED, undefined, OCHRE, undefined, BLUE][i] });
    this.add('a groom', 27.6, LINE.z - 1.9, Math.PI / 2, 'work', { woman: true });
    for (const [x, z, facing, size] of [[35, -24, 1.2, 1], [36.5, -22.2, 1.6, 0.6], [30, -29, -0.6, 1], [42, 27, 2.6, 1], [40.4, 28.6, 3, 0.62], [36, 33, 0.4, 1]]) this.beast('horse', x, z, facing, { size });
    // And everyone else.
    this.seats.forEach(({ a }, i) => { if (i !== 1 && i !== 4) this.add('someone at the fire', Math.sin(a) * 2.8, FIRE + Math.cos(a) * 2.8, a + Math.PI, 'sit', { woman: i % 2 === 0 }); });
    this.add('the cook', 0.75, FIRE + 0.95, Math.PI, 'work');
    this.add('a felt-maker', -22.9, 11.7, -Math.PI / 2, 'work', { woman: true }); this.add('a felt-maker', -22.9, 12.7, -Math.PI / 2, 'work'); this.add('a felt-maker', -26.1, 12.1, Math.PI / 2, 'work', { woman: true });
    this.add('the dyer', -25.6, -0.45, Math.PI, 'work');
    this.add('the wheelwright', WRIGHT.x + 4, WRIGHT.z + 1.75, Math.PI, 'work');
    this.add('a neighbour', -7.1, -4.6, 1.0, 'talk', { woman: true }); this.add('a neighbour', -6.1, -3.9, 4.1, 'stand');
    this.add('someone watching', 30.2, 3.9, Math.PI, 'talk'); this.add('a child', 31.4, 3.7, Math.PI, 'stand', { child: true });
    this.add('someone going about', -5, 18, 0, 'walk', { woman: true, route: [{ x: -4.3, z: 18 }, { x: -4.3, z: -6 }, { x: -3.6, z: -15.5 }, { x: 0.9, z: -16.7, wait: 8, act: 'talk', facing: 2.8 }, { x: -3.6, z: -15.5 }, { x: -4.3, z: 3 }] });
    this.add('someone going about', 5, 27, 0, 'walk', { route: [{ x: 5.4, z: 25.4, wait: 10, act: 'talk', facing: 2.9 }, { x: 3.9, z: 20 }, { x: 4.2, z: 2 }, { x: 4.6, z: -1, wait: 4 }, { x: 4.2, z: 3 }, { x: 3.9, z: 20 }] });
    this.add('someone carrying on', -19, 3, 0, 'walk', { woman: true, route: [{ x: -20, z: 9 }, { x: -20.5, z: -0.5 }, { x: -23.4, z: -4.4, wait: 7, act: 'work', facing: Math.PI }, { x: -20.5, z: -1 }, { x: -21.6, z: 11, wait: 5, act: 'talk', facing: -1.4 }] });
    for (let i = 0; i < 2; i++) this.add('a child', -5 - i, 0, 0, 'walk', { child: true, woman: i === 1, route: [{ x: -3.9, z: -5 + i }, { x: -3.8, z: 13 - i }, { x: -6.6, z: 13.5 }, { x: -6.5, z: 6 - i, wait: 1 + i * 0.6 }, { x: -6.4, z: -1.5 }] });
  }
}
