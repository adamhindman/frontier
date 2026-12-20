// A Lethmari village, for village.html. Their forebears were the empire's
// bargemen, who got away by water with everyone they could carry. Many barges
// did, and a village grew wherever one fetched up: this one's against the piers
// of a fallen bridge. The bridge is their street now, the barge their market and kitchen, and the
// houses stand in the water either side. Anything else goes by boat. The old
// road comes in from +z, where the shore is. Laid out by hand for now.

import * as THREE from 'three';
import { beam, buildHome, gable, jar, punt, roof } from './homeShapes';
import { buildHumbleHome, hearth, type Variation } from './humbleHomes';
import { OLD_PALE, OLD_STONES, fallenStones, masonry, stack } from './masonry';
import { Builder, type Point } from './modelBuilder';
import { GLASS } from './peopleShapes';
import { treeShape } from './trees';
import { fromPath } from './village';
import { blanket, eels, net, peltRack, traps } from './villageProps';
import { Waterside } from './waterside';

const CORAL = '#d9694a', TEAL = '#2f8a8c', CREAM = '#eadfc0', OCHRE = '#d9a441', POST = '#5d4c3a', BOARD = ['#8d8478', '#7d7468', '#9a9184'];
const STREET = 1;                                    // how high the walkways are
const PIERS = [12, 1, -10, -21];                     // what's left of the bridge, under the street
const ARCH = { near: -42, far: -53, last: -64 };     // and, past the chief's house, what's still up
const BARGE = { x: 6.3, bow: 8.5, stern: -16.5, half: 3.2, deck: 1.3 };
const GAPS = [[4.7, 6.5], [-10.4, -8.5]];            // in its side, where you come aboard
const ROAD = [{ x: 0, z: 30 }, { x: 0.8, z: 44 }, { x: -2, z: 64 }];
const YARD = { x: -14, z: 32.5 }, RACK = { x: 9, z: 32.5 };

const HOUSES: { x: number; z: number; facing: number; plan: Variation; mirror?: boolean; sitter?: boolean }[] = [
  { x: -8.4, z: 4.55, facing: 0.04, plan: {}, sitter: true },
  { x: -17, z: 4.2, facing: 0, plan: { seed: 'b', paint: [OCHRE, '#8f4a5c'], steep: 2.1, fish: false }, mirror: true },
  { x: -13, z: 11.35, facing: Math.PI + 0.04, plan: { seed: 'c', paint: [TEAL, OCHRE], reed: ['#a39a86', '#968d78', '#b0a792', '#877e6a'], net: false }, sitter: true },
  { x: -7.6, z: -16, facing: 0.1, plan: { seed: 'd', paint: ['#8f4a5c', CORAL], steep: 1.45 } },
  { x: -14.3, z: -9.7, facing: Math.PI + 0.1, plan: { seed: 'e', paint: [CORAL, '#4a6fa0'], steep: 2.2, reed: ['#c4ac77', '#b59d66', '#d0ba86', '#a68f58'] }, mirror: true, sitter: true },
  { x: -21.9, z: -13.5, facing: Math.PI / 2, plan: { seed: 'f', paint: ['#4a6fa0', TEAL], net: false } },
  { x: 9.3, z: 16.75, facing: Math.PI, plan: { seed: 'g', paint: [OCHRE, CORAL], steep: 1.5, net: false } },
  { x: 19.2, z: 7.5, facing: -Math.PI / 2, plan: { seed: 'h', paint: [TEAL, '#8f4a5c'], reed: ['#a39a86', '#968d78', '#b0a792', '#877e6a'], steep: 1.9 }, sitter: true },
];

// Round the outside of the village and back, for those poling boats.
const ROUND: [number, number][] = [[-28, 13], [-28.5, -12], [-20, -27], [-8, -34.2], [8, -34.2], [20, -27], [27, -10], [27, 7], [29.5, 11], [32, 7], [32, -12], [23, -30], [9, -38], [-9, -38], [-24, -30], [-33, -12], [-32.5, 11], [-30.5, 15]];

const soft = THREE.MathUtils.smoothstep;

export class LethmariVillage extends Waterside {
  constructor(material: THREE.Material) {
    super(material, 'lethmari', { z: -70, rx: 130, rz: 94 });
    const b = new Builder('lethmari-village');
    this.bridge(b);
    this.walkways(b);
    this.barge(b);
    const homes = HOUSES.map(({ x, z, facing, plan, mirror = false }) => {
      const home = buildHumbleHome('lethmari', plan);
      this.house(home, x, z, facing, mirror);
      return home;
    });
    this.house(buildHome('lethmari'), 0, -27.2, 0);
    this.glassworks(b);
    this.smokehouse(b);
    net(b, [-3.8, 9.5], [-8.8, 9.4], STREET);
    net(b, [17.1, -8.9], [17.4, -6], STREET);
    traps(b, -2.3, STREET, -10.2);
    for (const [x, z, s, hex] of [[-2.2, 0.6, 1.1, '#b86b45'], [-2.55, 1.3, 0.9, '#4a3a30'], [2.1, 12.2, 1.0, '#4a3a30'], [2.6, 12.6, 0.8, '#b86b45']] as const) jar(b, x, STREET, z, s, hex);
    this.shore(b);
    this.country((x, z) => {
      const rough = Math.sin(x * 1.3 + z * 0.7) * Math.sin(z * 1.1 - x * 0.4) * 0.5 + Math.sin(x * 3.1) * Math.sin(z * 2.7) * 0.25;
      const near = (px: number, pz: number, r: number) => 1 - soft(Math.hypot(x - px, z - pz) + rough, r * 0.5, r * 1.3);
      return Math.max(1 - soft(fromPath(x, z, ROAD) + rough * 0.5, 1.8, 3.4), near(YARD.x, YARD.z, 4.5), near(RACK.x, RACK.z + 1, 3), 1 - soft(fromPath(x, z, [YARD, { x: -1, z: 33 }, RACK]) + rough * 0.4, 0.5, 1.5)) * 0.9;
    });
    this.put(b.build(), 0, 0, 0, false, 0);
    HOUSES.forEach(({ x, z, facing, mirror = false, sitter }, i) => { if (sitter) this.sitOutside(homes[i], x, z, facing, mirror, { woman: i % 4 === 0 }); });
    this.settle();
    this.afloat();
  }

  // ── What the ancients left ──────────────────────────────────────────────────

  private bridge(b: Builder) {
    const stone = () => OLD_STONES[Math.floor(b.random(0, 6))];
    const pier = (z: number, top: number) => {
      stack(b, { z, w: 6, d: 3, y0: -0.5, y1: top, deep: -4, stone: 1.4 });
      // Pointed ends, to part the current, but for where the barge lies against them.
      for (const s of z < BARGE.bow && z > BARGE.stern ? [-1] : [1, -1]) for (let y = -0.5; y < Math.min(top, 3) - 0.1; y += 0.65) b.posed([s * 3, y, z], [0, Math.PI / 4, 0], () => b.add(new THREE.BoxGeometry(2.1, 0.63, 2.1).translate(0, 0.325, 0), stone(), 0.08));
    };
    for (const z of PIERS) { pier(z, STREET - 0.04); this.deck(0, z - 1.5, 0, z + 1.5, 6, STREET - 0.03); }
    // The end of it on the shore, its walls and lamp pillars, and the road beyond.
    stack(b, { z: 25.7, w: 6.4, d: 10.6, y0: -0.5, y1: STREET - 0.04, deep: -4, stone: 1.5 });
    this.deck(0, 20.4, 0, 31, 6.3, STREET - 0.03);
    for (const s of [1, -1]) {
      b.posed([s * 3, 0, 26], [0, Math.PI / 2, 0], () => masonry(b, { long: 9, thick: 0.45, base: 0.9, top: u => 1.75 + 0.35 * Math.sin(u * 1.3 + s) - Math.max(0, u * s) * 0.1, mossy: 0.5 }));
      b.wall(s * 3, 26, 0.45, 9, 1.8);
      const drums = s > 0 ? 4 : 2;
      stack(b, { x: s * 3, z: 30.6, w: 1.1, d: 1.1, y0: -0.2, y1: 1.5, stone: 1.1 });
      for (let k = 0; k < drums; k++) b.drum(s * 3, 1.5 + k * 0.8, 30.6, 0.4 - k * 0.01, 0.39 - k * 0.01, 0.78, k === 1 ? '#c9b59a' : OLD_PALE, 14);
      b.wall(s * 3, 30.6, 1.1, 1.1, 3);
    }
    b.box(3, 4.7, 30.6, 1.0, 0.3, 1.0, OLD_PALE, false);
    fallenStones(b, -5, 27, 12, 1.6, 1.3); fallenStones(b, 5.4, 22.5, 9, 1.6, 1.4);
    for (let z = 31; z < 62; z += 1.2) for (let x = -2.2; x < 2.2;) {
      const w = b.random(1, 1.7), off = z < 44 ? (z - 30) * 0.057 : 0.8 - (z - 44) * 0.14;
      if (b.random() > 0.15 + (z - 31) * 0.02) b.add(new THREE.BoxGeometry(w - 0.05, 0.3, 1.15).translate(x + w / 2 + off, this.groundAt(x + off, z) - 0.1 + b.random(-0.02, 0.02), z + 0.6), stone(), 0.08);
      x += w;
    }

    // Still standing: one whole arch, and the start of the next.
    const { near, far, last } = ARCH, SPRING = 4.4, TOP = 9.6, r = 4, WIDE = 5;
    for (const z of [near, far, last]) { pier(z, SPRING); b.box(0, SPRING, z, 6.3, 0.45, 3.4, OLD_PALE, false); }
    const columns = (from: number, to: number, ragged: number) => {
      for (let z = from; z > to; z -= 0.9) {
        const u = [near, far].map(p => z - (p - 5.5)).find(v => Math.abs(v) < r), low = u === undefined ? SPRING + 0.45 : SPRING + 0.45 + Math.sqrt(r * r - u * u);
        const high = TOP - Math.max(0, ragged - (z - to)) * b.random(0.7, 1.5), courses = Math.round((high - low) / 0.8);
        for (let i = 0; i < courses; i++) for (const [x, w] of i % 2 ? [[-1.25, 2.5], [1.25, 2.5]] : [[-1.7, 1.6], [0, 1.8], [1.7, 1.6]]) b.box(x, low + i * (high - low) / courses, z, w - 0.015, (high - low) / courses - 0.015, 0.885 + b.random(0, 0.04), stone(), false);
        if (high === TOP) for (const s of [1, -1]) if (b.random() < 0.8) b.box(s * (WIDE / 2 - 0.2), TOP, z, 0.4, 0.8 + b.random(-0.15, 0.1), 0.88, OLD_PALE, false);
      }
    };
    columns(near + 1.3, far - 1.6, 0); columns(far - 1.6, far - 4.2, 3); columns(last + 1.6, last - 1.6, 1.6);
    b.posed([1, TOP - 0.1, near - 0.4], [0, 1, 0.05], () => b.addColored(treeShape('birch').scale(0.5, 0.5, 0.5)));
    for (let i = 0; i < 26; i++) b.blob(b.random(-2.6, 2.6), TOP + b.random(-0.1, 0.1), b.random(far - 1, near + 1), b.random(0.2, 0.5), 0.12, i % 2 ? '#5c6b3f' : '#6b7a48');
    for (const s of [1, -1]) for (let i = 0; i < 9; i++) { const z = b.random(far - 1, near + 1), drop = b.random(0.8, 2.6); b.limb([[s * 2.6, TOP, z], [s * 2.66, TOP - drop * 0.6, z + 0.1], [s * 2.62, TOP - drop, z]], [0.22, 0.16, 0.03], i % 2 ? '#5f7a3a' : '#4f6a34', 5, 0.4); }
  }

  private walkways(b: Builder) {
    this.walkway(b, [[0, 21], [0, -19.8]], 2.6, STREET, STREET, true);
    this.walkway(b, [[0, -20.1], [0, -23.3]], 2.2, STREET, 1.72);
    this.walkway(b, [[-1.2, 8.5], [-9, 8.1], [-19.8, 7.6]], 1.8, STREET, STREET, true);
    this.walkway(b, [[-1.2, -12], [-10, -12.9], [-19.4, -13.5]], 1.8, STREET, STREET, true);
    this.walkway(b, [[1.2, 13.1], [13.2, 13.2], [15.7, 10.8], [16, -2], [16.2, -10.6]], 1.8, STREET, STREET, true);
  }

  // ── The barge ───────────────────────────────────────────────────────────────

  // One of those that carried grain, then people. Nobody could build one now.
  private barge(b: Builder) {
    const { x, bow, stern, half, deck } = BARGE, long = bow - stern, mid = (bow + stern) / 2;
    const u = (z: number) => (z - mid) / (long / 2), wide = (z: number) => half * (1 - 0.55 * Math.abs(u(z)) ** 5);
    const top = (z: number) => 1.85 + (u(z) > 0 ? 0.95 : 1.5) * u(z) ** 4, low = (z: number) => -1.2 + 1.4 * u(z) ** 6;
    const open = (z: number, s: number) => s < 0 && GAPS.some(([a, c]) => z > a && z < c);
    const SHARE = [1, 1.03, 1.03, 1.0, 0.95, 0.87, 0.72], HULL = ['#6f6a62', '#7a746a', '#67625b', '#746b5d', '#5f5b55', '#6b655c'], n = 28;
    const at = (z: number, s: number, row: number): Point => [x + s * SHARE[row] * wide(z), top(z) - (top(z) - low(z)) * row / 6, z];
    for (const s of [1, -1]) for (let i = 0; i < n; i++) {
      const z0 = stern + long * i / n, z1 = stern + long * (i + 1) / n, z = (z0 + z1) / 2, gap = open(z, s);
      for (let row = gap ? 1 : 0; row < 6; row++) b.loft([[at(z0, s, row), at(z0, s, row + 1)], [at(z1, s, row), at(z1, s, row + 1)]], row === 1 ? TEAL : HULL[(row * 2 + Math.floor((i + row * 3) / 5)) % 6], 0.06);
      if (gap) continue;
      beam(b, at(z0, s, 0), at(z1, s, 0), 0.085, '#8d8478', 6);
      b.solid.push({ x: x + s * wide(z), z, w: 0.25, d: long / n + 0.05, y0: -1, y1: Math.max(1.96, top(z)) });
      if (i % 2) b.box(x + s * (wide(z) - 0.08), deck, z, 0.12, top(z) - deck - 0.05, 0.14, '#5f5b55', false); // ribs
    }
    for (const z of [stern, bow]) b.loft(Array.from({ length: 7 }, (_, row) => [at(z, -1, row), at(z, 1, row)]), HULL[1], 0.08);
    for (let z = stern + 0.4; z < bow - 0.2; z += 0.36) b.box(x, deck - 0.08 + b.random(0, 0.02), z, wide(z) * (u(z) < -0.45 ? 1.84 : 1.96), 0.07, 0.33, ['#94897a', '#887d6e', '#a0957f'][Math.floor(b.random(0, 3))], false);
    const slices = 10;
    for (let i = 0; i < slices; i++) { const z0 = stern + 0.8 + (long - 1.2) * i / slices, z1 = stern + 0.8 + (long - 1.2) * (i + 1) / slices; this.deck(x, z0, x, z1, Math.min(wide(z0), wide(z1)) * 2 - 0.1, deck); }
    // A plank to each gap.
    for (const [from, to, z] of [[1.1, 3.95, 5.6], [2.5, 3.5, -9.45]]) {
      this.deck(from, z, to, z, 1.3, STREET, deck);
      for (const s of [-0.43, 0, 0.43]) b.posed([(from + to) / 2, (STREET + deck) / 2 + 0.02, z + s], [0, 0, Math.atan2(deck - STREET, to - from)], () => b.box(0, -0.06, 0, to - from + 0.4, 0.07, 0.4, BOARD[s ? 0 : 2], false));
    }
    // The sternpost, carved as a goose's neck, as the ancients' boatwrights did for luck.
    b.limb([[x, 1.6, stern + 0.5], [x, 3.4, stern - 0.7], [x, 5.1, stern - 1.0], [x, 6.3, stern - 0.35], [x, 6.5, stern + 0.35]], [0.45, 0.36, 0.25, 0.2, 0.25], '#b7ab92', 10);
    b.rock(x, 6.5, stern + 0.25, 0.25, 0.27, 0.45, '#b7ab92', 0, 1).posed([x, 6.4, stern + 0.6], [Math.PI / 2 + 0.3, 0, 0], () => b.limb([[0, 0, 0], [0, 0.4, 0], [0, 0.85, 0]], [0.19, 0.14, 0.05], '#c9a13e', 8));
    for (const y of [4.3, 4.6]) b.limb([[x, y, stern - 0.9], [x, y + 0.14, stern - 0.93]], [0.36, 0.34], '#c9a13e', 10);
    for (const s of [1, -1]) b.rock(x + s * 0.22, 6.6, stern + 0.4, 0.04, 0.06, 0.06, '#1b1814', 0, 0);
    b.limb([[x, 1.5, bow - 0.2], [x, 3.2, bow + 0.35], [x, 3.6, bow + 0.3]], [0.28, 0.2, 0.22], '#8d8478', 8);

    // Where the beads are kept: the old steersman's cabin.
    const cz = -13.3, front = cz + 1.75;
    b.box(x, deck, cz, 3.4, 2.15, 3.3, '#3b7f83');
    for (let i = 0; i <= 10; i++) for (const s of [1, -1]) b.box(x + s * 1.72, deck, cz - 1.6 + i * 0.32, 0.06, 2.15, 0.28, ['#3f8f95', '#39848c', '#4a9a9c'][i % 3], false);
    for (const s of [1, -1]) b.box(x + s * 1.68, deck, front - 0.05, 0.2, 2.2, 0.2, CREAM, false);
    b.box(x, deck + 2.1, front - 0.02, 3.6, 0.22, 0.2, CREAM, false);
    for (let i = 0; i < 9; i++) { const a = (i / 8 - 0.5) * 1.5; b.posed([x + Math.sin(a) * 2.75, deck + 1.0 + Math.cos(a) * 1.75, cz + 0.1], [0, 0, -a * 0.75], () => b.box(0, 0, 0, 0.58, 0.09, 4.2, i % 2 ? CORAL : '#c25c40', false)); }
    b.add(new THREE.BoxGeometry(3.1, 1.95, 0.06).translate(x, deck + 1.05, front - 0.1), '#e0a052', 0.05, 0.55);
    b.light([x, deck + 1.5, front + 0.1], 2.4, '#ffb35a');
    for (let i = 0; i < 17; i++) { // one for everyone this barge carried
      const bx = x - 1.5 + i * 0.1875, gap = Math.abs(i - 8) < 2, many = gap ? 6 : 20 - (i * 7) % 5;
      for (let k = 0; k < many; k++) b.rock(bx, deck + 2.02 - k * 0.088, front + 0.02 + (i % 2) * 0.05, 0.034, 0.038, 0.034, GLASS[(i * 3 + Math.floor(k / 2) * 2 + k) % 5], 0, 0);
    }

    // The mast's stump, an old sail for shade, and strings of glass floats from its head.
    const mast = -3, yard = 4.8, aft = -10.6, hung = (a: number, c: number): Point => [x + (a - 0.5) * 5.4, yard - c * 1.35 - Math.sin(c * Math.PI) * 0.25 - Math.sin(a * Math.PI) * 0.22 * (0.3 + c * 0.7), mast + c * (aft - mast)];
    b.limb([[x, deck, mast], [x, 4, mast], [x, 7.6, mast]], [0.24, 0.2, 0.14], '#7d7468', 10); b.wall(x, mast, 0.45, 0.45, 5);
    b.limb([[x - 3, yard + 0.02, mast], [x, yard + 0.08, mast], [x + 3, yard + 0.02, mast]], [0.07, 0.09, 0.07], POST, 7);
    const CLOTH = ['#e6dcc2', '#ddd1b3', '#e6dcc2', TEAL, '#ddd1b3', '#e6dcc2', CORAL, '#ddd1b3'];
    for (let i = 0; i < 6; i++) for (let k = 0; k < 4; k++) b.loft([0, 0.5, 1].map(c => [0, 0.5, 1].map(a => hung((i + a) / 6, (k + c) / 4))), CLOTH[(i * 3 + k * 5) % 8], 0.04);
    for (const a of [0, 1]) { const [px, py, pz] = hung(a, 1); b.limb([[px, deck - 0.2, pz], [px, py + 0.25, pz]], [0.07, 0.055], POST, 6); }
    const string = (from: Point, to: Point, sag: number) => {
      const along = Math.hypot(...from.map((v, i) => to[i] - v)), m = Math.round(along / 0.55), p = (t: number) => from.map((v, i) => v + (to[i] - v) * t - (i === 1 ? Math.sin(t * Math.PI) * sag : 0)) as Point;
      b.limb(Array.from({ length: 9 }, (_, i) => p(i / 8)), Array(9).fill(0.012), '#c9bd9a', 3);
      for (let i = 1; i < m; i++) { const [px, py, pz] = p(i / m); b.blob(px, py - 0.1, pz, 0.09, 0.09, GLASS[(i * 2) % 5], 0.3); }
    };
    string([x, 7.4, mast], [x, 3.6, bow + 0.3], 0.9); string([x, 7.4, mast], [x, 5.1, stern - 0.9], 0.9);
    string([x, 7.2, mast], [1.45, 3.1, 12.2], 0.8);

    // A long table under the sail, and the fire, on a bed of clay.
    b.box(x, deck + 0.7, -6.6, 0.95, 0.08, 4.4, BOARD[0]);
    for (const z of [-8.2, -5]) b.box(x, deck, z, 0.7, 0.7, 0.14, POST, false);
    for (const s of [1, -1]) b.box(x + s * 1.0, deck + 0.4, -6.6, 0.36, 0.08, 4.2, BOARD[1]).box(x + s * 1.0, deck, -8.2, 0.3, 0.4, 0.12, POST, false).box(x + s * 1.0, deck, -5, 0.3, 0.4, 0.12, POST, false);
    for (let i = 0; i < 6; i++) b.drum(x + (i % 2 ? 0.27 : -0.27), deck + 0.78, -8.3 + i * 0.68, 0.08, 0.13, 0.06, i % 3 ? '#c98a5c' : TEAL, 9);
    b.drum(x, deck + 0.78, -6.2, 0.22, 0.3, 0.08, '#a08450', 10); for (let i = 0; i < 4; i++) b.limb([[x - 0.2 + i * 0.12, deck + 0.89, -6.4], [x - 0.16 + i * 0.1, deck + 0.9, -6.2], [x - 0.2 + i * 0.12, deck + 0.89, -5.98]], [0.02, 0.04, 0.01], '#6b4c2e', 5);
    b.box(x, deck, 0.1, 1.7, 0.12, 1.6, '#a5765a');
    hearth(b, x, 0.1, deck + 0.12);
    for (const s of [1, -1]) { b.limb([[x + s * 0.95, deck, 0.1], [x + s * 0.95, deck + 1.35, 0.1]], [0.05, 0.04], POST, 6); }
    beam(b, [x - 1.1, deck + 1.28, 0.1], [x + 1.1, deck + 1.28, 0.1], 0.03, '#34302d');
    for (let i = 0; i < 6; i++) b.rock(x - 0.65 + i * 0.26, deck + 1.02, 0.1, 0.035, 0.2, 0.08, i % 2 ? '#b98a5a' : '#a3744a', 0.05, 1); // fish
    this.smokeAt(x, deck + 1.1, 0.1, 15);

    // The trader's pitch, in the bow, where you come aboard.
    b.posed([0, deck, 0], [0, 0, 0], () => blanket(b, x + 0.3, 4.5, [TEAL, CREAM]));
    b.box(x + 0.3, deck, 2.65, 1.1, 0.46, 0.5, '#8b7453');
    for (const [dx, dz, s, hex] of [[2.1, 3.2, 1.2, '#b86b45'], [2.2, 2.4, 1.0, '#4a3a30'], [1.7, 2.6, 0.8, '#c98a5c']] as const) jar(b, x + dx, deck, dz, s, hex);
    b.box(x + 2.35, deck, 1.3, 0.8, 0.6, 0.7, BOARD[1]).box(x + 2.3, deck + 0.6, 1.35, 0.6, 0.45, 0.55, BOARD[2]);
  }

  // ── What they make ──────────────────────────────────────────────────────────

  // Beads, from the ancients' windows: they can melt glass, but no longer make it.
  private glassworks(b: Builder) {
    const x = 19.4, z = -2.5, y = STREET - 0.03;
    stack(b, { x, z, w: 5.2, d: 5.2, y0: -0.6, y1: y, deep: -4, stone: 1.3 });
    this.deck(x, z - 2.6, x, z + 2.6, 5.2, y);
    const kx = 20.5, kz = -3.5;
    b.rock(kx, y + 0.1, kz, 1.15, 1.3, 1.1, '#b0805c', 0.06, 2).limb([[kx, y + 1.1, kz - 0.3], [kx, y + 2.1, kz - 0.35], [kx, y + 2.5, kz - 0.35]], [0.32, 0.22, 0.25], '#a5765a', 9, 0.06, { cap: -0.5 });
    b.add(new THREE.CylinderGeometry(0.34, 0.34, 0.3, 14).rotateX(Math.PI / 2).translate(kx, y + 0.62, kz + 0.95), '#8d6248').add(new THREE.CylinderGeometry(0.24, 0.24, 0.32, 14).rotateX(Math.PI / 2).translate(kx, y + 0.62, kz + 0.96), '#ff9a3c', 0.05, 1);
    b.light([kx, y + 0.65, kz + 1.3], 3, '#ff8a3a');
    b.wall(kx, kz, 2, 1.9, y + 1.4);
    this.smokeAt(kx, y + 2.5, kz - 0.35, 11);
    // A bench with rods and bowls of beads, and crates of broken panes.
    b.box(18.3, y + 0.72, -4.3, 1.9, 0.07, 0.7, BOARD[2]).box(17.6, y, -4.3, 0.1, 0.72, 0.6, POST, false).box(19.0, y, -4.3, 0.1, 0.72, 0.6, POST, false);
    GLASS.forEach((hex, i) => {
      b.drum(17.6 + i * 0.3, y + 0.79, -4.15, 0.07, 0.11, 0.06, '#a08450', 9);
      for (let k = 0; k < 6; k++) b.rock(17.6 + i * 0.3 + Math.cos(k * 1.05) * 0.055, y + 0.87, -4.15 + Math.sin(k * 1.05) * 0.055, 0.026, 0.026, 0.026, hex, 0, 0);
      beam(b, [17.5 + i * 0.05, y + 0.81 + i * 0.012, -4.5], [18.3 + i * 0.05, y + 0.81 + i * 0.012, -4.42], 0.012, hex, 4);
    });
    for (const [cx, cz, hexes] of [[21.4, -0.6, ['#9fc4b6', '#b7d3c4', '#86b3a8']], [21.3, -1.6, ['#c9b46a', '#a9c2c9', '#b98a9a']]] as const) {
      b.box(cx, y, cz, 0.8, 0.5, 0.7, BOARD[1]);
      for (let i = 0; i < 11; i++) b.posed([cx + b.random(-0.28, 0.28), y + 0.5 + b.random(0, 0.1), cz + b.random(-0.22, 0.22)], [b.random(-0.9, 0.9), b.random(0, 3), b.random(-0.6, 0.6)], () => b.box(0, 0, 0, b.random(0.15, 0.32), 0.015, b.random(0.12, 0.25), hexes[i % 3], false));
    }
    // Finished strings, hung up to sort.
    for (const s of [0, 1]) b.limb([[17.4 + s * 1.9, y, -0.3], [17.4 + s * 1.9, y + 1.8, -0.3]], [0.05, 0.04], POST, 6);
    beam(b, [17.3, y + 1.72, -0.3], [19.4, y + 1.72, -0.3], 0.03, POST);
    for (let i = 0; i < 9; i++) for (let k = 0; k < 11 - i % 3 * 2; k++) b.rock(17.6 + i * 0.2, y + 1.65 - k * 0.07, -0.3, 0.028, 0.03, 0.028, GLASS[(i + (k % 3 ? 0 : 2)) % 5], 0, 0);
  }

  private smokehouse(b: Builder) {
    const x = 16.8, z = -13.3, hx = 18.2, hz = -14.2, y = STREET, SOOT = ['#4a3f35', '#54483c', '#403730'];
    this.deck(x, z - 2.8, x, z + 2.8, 6.4, y);
    for (let i = 0; i < 19; i++) b.box(x + b.random(-0.08, 0.08), y - 0.08 + b.random(0, 0.02), z - 2.65 + i * 0.295, 6.4, 0.075, 0.265, BOARD[i % 3], false);
    for (const px of [-2.8, 0, 2.8]) for (const pz of [-2.4, 0, 2.4]) b.limb([[x + px * 1.05, -3.6, z + pz], [x + px, y - 0.05, z + pz]], [0.14, 0.1], POST, 7, 0.1);
    // Tall and dark, its door open on what's hanging inside.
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
    this.smokeAt(hx, y + 4.7, hz, 14); this.smokeAt(hx - 0.2, y + 4.3, hz + 1, 9);
    // More, out in the wind.
    for (const rx of [14.4, 15.5]) { for (const s of [-1, 1]) b.limb([[rx, y, hz + s * 1.2], [rx, y + 1.75, hz + s * 1.2]], [0.06, 0.05], POST, 6); eels(b, [rx, y + 1.65, hz - 1.2], [rx, y + 1.65, hz + 1.2], 11); b.wall(rx, hz, 0.2, 2.4, y + 1.7); }
    for (let i = 0; i < 3; i++) b.drum(19.3, y, -11.9 + i * 0.5, 0.2, 0.28, 0.34, '#a08450', 9);
  }

  // Boats being built, the hunter's rack, and reeds cut for roofs.
  private shore(b: Builder) {
    const yard = new Builder('lethmari-boatyard');
    yard.posed([0, 1.12, 0], [0, 0.35, Math.PI], () => punt(yard, 0, 0, 5.4, '#a98a60', CORAL)); // bottom up, only its stripe painted yet
    for (const s of [1, -1]) yard.posed([0, 0, 0], [0, 0.35, 0], () => { yard.box(0, 0.62, s * 1.5, 1.6, 0.1, 0.12, POST, false); for (const t of [1, -1]) beam(yard, [t * 0.6, 0.66, s * 1.5], [t * 0.75, -0.2, s * 1.5 + 0.1], 0.05, POST); });
    yard.solid.push({ x: 0, z: 0, w: 1.4, d: 5.2, rot: 0.35, y0: -1, y1: 1.3 });
    // The next, so far only ribs.
    yard.posed([-5, 0.35, 0.8], [0, -0.2, 0], () => {
      yard.box(0, -0.1, 0, 0.7, 0.08, 4.8, '#a98a60', false);
      for (let i = 0; i < 8; i++) yard.limb([[-0.55, 0.5, -2.1 + i * 0.6], [-0.4, 0, -2.1 + i * 0.6], [0, -0.02, -2.1 + i * 0.6], [0.4, 0, -2.1 + i * 0.6], [0.55, 0.5, -2.1 + i * 0.6]], [0.035, 0.045, 0.045, 0.045, 0.035], '#b89a66', 5);
      for (const z of [-1.5, 1.5]) yard.box(0, -0.5, z, 1.2, 0.36, 0.25, POST, false);
    });
    yard.solid.push({ x: -5, z: 0.8, w: 1.2, d: 4.8, rot: -0.2, y0: -1, y1: 0.8 });
    hearth(yard, 2.8, -1.4);
    yard.limb([[2.8, 0.42, -1.4], [2.8, 0.55, -1.4], [2.8, 0.85, -1.4]], [0.16, 0.3, 0.27], '#2b2622', 10, 0, { cap: -0.3 }); // tar
    for (let i = 0; i < 5; i++) { yard.drum(-8.6 + (i % 3) * 0.75, -0.1, -2 + Math.floor(i / 3) * 0.8, 0.36, 0.16, 1.2, '#b9a468', 9).drum(-8.6 + (i % 3) * 0.75, 1.1, -2 + Math.floor(i / 3) * 0.8, 0.16, 0.34, 0.6, '#c4b079', 9); }
    this.put(yard.build(), YARD.x, YARD.z, 0);
    this.smokeAt(YARD.x + 2.8, this.groundAt(YARD.x, YARD.z) + 0.9, YARD.z - 1.4, 8);
    const rack = new Builder('lethmari-rack');
    peltRack(rack, 0, 0);
    this.put(rack.build(), RACK.x, RACK.z, 0);
    for (const [x, z, s, kind] of [[-24, 31, 1.5, 'willow'], [19, 31.5, 1.4, 'willow'], [32, 37, 1.5, 'oak'], [-31, 42, 1.6, 'oak'], [14, 46, 1.1, 'birch']] as const) {
      b.posed([x, this.groundAt(x, z) - 0.1, z], [0, x, 0], () => b.addColored(treeShape(kind).scale(s, s, s)));
      b.solid.push({ x, z, w: 0.9 * s, d: 0.9 * s, y0: 0, y1: 4 });
    }
    for (const [x, z, spread, many] of [[-21, 20.5, 5, 130], [-32, 19, 5, 120], [23, 20, 5, 130], [34, 17, 6, 130], [14, 22.5, 3, 50], [-6.5, 22, 2, 35]]) this.reeds(b, x, z, spread, many);
  }

  // ── Those who live there ────────────────────────────────────────────────────

  private settle() {
    const { x } = BARGE;
    // Those you'd come to see.
    this.add('the chief', -1.4, -24.3, 0.25, 'stand', { as: 'chief', dye: 0 });
    this.add('the trader', x + 0.3, 2.8, 0, 'sit', { woman: true, as: 'trader', dye: 1 });
    this.add('the hunter', RACK.x + 0.2, RACK.z + 2.45, Math.PI, 'work', { as: 'hunter', dye: 0 });
    this.add('the bead-keeper', x + 0.4, -10.9, -0.2, 'stand', { woman: true, as: 'keeper', dye: 2 });
    // Aboard.
    this.add('the cook', x, 1.4, Math.PI, 'work', { woman: true });
    for (const [z, s, woman] of [[-5.4, 1, true], [-6.8, 1, false], [-7.5, -1, true], [-5.9, -1, false]] as const) this.add('someone eating', x + s * 0.93, z, s > 0 ? -Math.PI / 2 : Math.PI / 2, 'sit', { woman });
    // At work.
    this.add('a bead-maker', 20.5, -1.55, Math.PI, 'work', { woman: true, dye: 1 });
    this.add('a bead-sorter', 18.2, -3.3, Math.PI, 'work');
    this.add('the smoker of eels', 18.2, -11.6, Math.PI, 'work', { dye: 2 });
    this.add('a net-mender', -6.2, 8.6, 0, 'work');
    this.add('the boatwright', YARD.x + 1.6, YARD.z - 0.6, -1.3, 'work'); this.add('a boatwright', YARD.x - 3.8, YARD.z + 1.1, -1.7, 'work', { woman: true });
    // At the water's edge.
    this.dangle('a child fishing', -19.7, 7.75, -Math.PI / 2, { child: true, holds: 'rod' });
    this.dangle('someone fishing', -3 + 0.1, -21.2, -Math.PI / 2, { holds: 'rod' });
    // And about.
    this.add('a neighbour', -10.6, -12.7, -1.4, 'talk', { woman: true }); this.add('a neighbour', -11.8, -13.0, 1.6, 'stand');
    this.add('someone going about', 0.4, 26, 0, 'walk', { woman: true, route: [{ x: 0.6, z: 34, wait: 3 }, { x: 0.6, z: 10 }, { x: 0.5, z: -18 }, { x: -0.7, z: -22.7, wait: 9, act: 'talk', facing: -2.7 }, { x: -0.5, z: -18 }, { x: -0.5, z: 10 }] });
    this.add('someone going to market', 0, 5.6, 0, 'walk', { route: [{ x: 0, z: 5.6 }, { x: 4.3, z: 5.6 }, { x: 5.6, z: 5.75, wait: 9, act: 'talk', facing: 2.7 }, { x: 4.4, z: 4.6 }, { x: 4.4, z: 1.2 }, { x: 4.2, z: -2 }, { x: 4.1, z: -9.4 }, { x: 0, z: -9.4 }] });
    this.add('someone going about', 14, 12.5, 0, 'walk', { woman: true, route: [{ x: 13.1, z: 13.2 }, { x: 3.5, z: 13.2 }, { x: 0.8, z: 12.8, wait: 4 }, { x: 3.5, z: 13.2 }, { x: 13.1, z: 13.2 }, { x: 15.7, z: 10.6 }, { x: 16, z: -2 }, { x: 16.2, z: -11.3, wait: 7, act: 'talk', facing: 1.6 }, { x: 16, z: -2 }, { x: 15.7, z: 10.6 }] });
    for (let i = 0; i < 2; i++) this.add('a child', -4 - i, 8.2, 0, 'walk', { child: true, woman: i === 1, route: [{ x: -1.4, z: 8.4 + i * 0.3 }, { x: -9, z: 7.9 + i * 0.35 }, { x: -18, z: 7.5 + i * 0.35, wait: 1.5 + i }, { x: -9, z: 7.9 + i * 0.35 }] });
  }

  private afloat() {
    const crates = (b: Builder) => { b.box(0.05, 0.08, 0.1, 0.6, 0.42, 0.5, BOARD[1], false).box(-0.05, 0.08, 1.35, 0.62, 0.36, 0.55, BOARD[2], false); jar(b, 0.2, 0.08, -0.55, 0.8, '#b86b45'); };
    const sheaves = (b: Builder) => { for (let i = 0; i < 7; i++) b.posed([(i % 4 - 1.5) * 0.23 + (i > 3 ? 0.11 : 0), 0.3 + (i > 3 ? 0.24 : 0), 0.55], [Math.PI / 2, 0, 0], () => b.limb([[0, -1.4, 0], [0, 0, 0], [0, 1.5, 0]], [0.13, 0.1, 0.17], i % 2 ? '#b9a468' : '#a39a5c', 7)); };
    const poling = (z: number) => ({ act: 'pole', z, holds: 'pole' } as const);
    this.boat({ hex: CORAL, course: ROUND, start: 0.05, speed: 1.1, crew: [{ ...poling(-1.9), dye: 1 }, { act: 'sit', z: 0.86, woman: true }], load: b => jar(b, 0.2, 0.08, 0, 0.8, '#b86b45') });
    this.boat({ hex: TEAL, long: 6, course: ROUND, start: 0.38, speed: 1.1, crew: [{ ...poling(-2.1), woman: true, dye: 0 }], load: sheaves });
    this.boat({ hex: OCHRE, course: ROUND, start: 0.71, speed: 1.1, crew: [poling(-1.9)], load: crates });
    // A child learning, between the houses.
    this.boat({ hex: '#4a6fa0', long: 4.2, course: [[-6, -2.6], [-11, -4.4], [-18, -3.6], [-20.5, -1.6], [-16, -0.2], [-9, -0.2]], speed: 0.7, crew: [{ act: 'pole', holds: 'pole', z: -1.4, child: true, woman: true }] });
    // Out with a line, and tied up.
    this.boat({ hex: '#8f4a5c', x: -39, z: -20, facing: 0.8, crew: [{ act: 'sit', z: 0.86, holds: 'rod' }] });
    this.boat({ hex: OCHRE, x: 10.65, z: -4.5, facing: 0.04, long: 6, load: crates });
    this.boat({ hex: TEAL, x: 4.2, z: 16.9, facing: -0.08, long: 4.8 });
    this.boat({ hex: CORAL, x: -2.9, z: 17.2, facing: 0.1, long: 4.8 });
    this.flock([[12.4, 8], [13.4, 2], [13.2, -8], [12, -13], [11.4, -6], [11.6, 2]], 7);
    this.flock([[-5, 14.5], [-5.5, 19], [-9, 18], [-9.5, 15], [-7, 13.5]], 5);
  }
}
